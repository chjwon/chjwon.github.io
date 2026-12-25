"""Read usage as [opaque request ID, UTC seconds, tokens, optional alias IDs].

This file is self-contained for execution over SSH. Field numbers and accounting
conventions follow https://github.com/ccusage/ccusage/tree/v20.1.4/rust/adapters/antigravity.
Only usage metadata is decoded. No message contents, DB paths or raw identifiers
are emitted, even on errors.
"""

import hashlib
import json
import os
import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from typing import NamedTuple


def varint(buf, start):
    value = 0
    for i in range(10):
        b = buf[start + i]
        if i == 9 and b > 1:
            break
        value |= (b & 127) << (7 * i)
        if b < 128:
            return value, start + i + 1
    raise ValueError("Invalid varint")


def fields(buf, keep):
    """Read only the selected protobuf fields and skip unrelated payloads."""
    result = {}
    buf = memoryview(buf)
    pos = 0
    while pos < len(buf):
        tag, pos = varint(buf, pos)
        number, wire = divmod(tag, 8)
        if not number:
            raise ValueError("Invalid field")
        if wire == 0:
            value, pos = varint(buf, pos)
        elif wire == 2:
            size, pos = varint(buf, pos)
            value = buf[pos:pos + size]
            pos += size
        elif wire in (1, 5):
            pos += 8 if wire == 1 else 4
            value = None
        else:
            raise ValueError("Unsupported field")
        if pos > len(buf):
            raise ValueError("Truncated field")
        if number in keep and value is not None:
            result.setdefault(number, []).append(value)
    return result


def nested(buf, *path):
    for number in path:
        buf = fields(buf, (number,)).get(number, [b""])[0]
    return buf


class Usage(NamedTuple):
    model: int
    counts: tuple
    keys: tuple


def usage(blob):
    data = fields(blob, (1, 2, 3, 4, 5, 7, 9, 10, 11, 12))
    # Keep the types distinct. Prefer the response ID, then the provider's
    # message ID, then the client message ID for a stable cross-host key.
    keys = tuple((rank, data[n][-1].tobytes()) for rank, n in enumerate((11, 12, 7))
                 if n in data and isinstance(data[n][-1], memoryview) and data[n][-1])
    counts = tuple(data.get(n, [0])[-1] for n in (2, 4, 5, 3, 9, 10))
    if not all(isinstance(n, int) for n in counts):
        raise ValueError("Invalid token count")
    return Usage(data.get(1, [0])[-1], counts, keys)


def attempts(data, primary_field, retry_field):
    primary = usage(data[primary_field][0]) if primary_field in data else None
    if primary:
        yield 0, primary
    # Antigravity often repeats the primary attempt in the retry list.
    # Remove one mirror, retaining distinct attempts with equal counts.
    for i, retry in enumerate(data.get(retry_field, []), 1):
        payload = nested(retry, 2)
        if not payload:
            continue
        item = usage(payload)
        if (primary and item.model == primary.model and item.counts == primary.counts
                and set(item.keys).issubset(primary.keys)):
            primary = None
        else:
            yield i, item


def step_indices(values):
    for value in values:
        if isinstance(value, int):
            yield value
        else:
            pos = 0
            while pos < len(value):
                index, pos = varint(value, pos)
                yield index


def metadata(db, tables, session):
    def step_key(i):
        return (3, f"step:{session}:{i}".encode())

    if "steps" in tables:
        for idx, blob in db.execute("SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL"):
            step = fields(blob, (1, 8, 9, 28))
            stamp = nested(step.get(8, step.get(1, [b""]))[0], 1)
            yield stamp, (step_key(idx),), list(attempts(step, 9, 28)), f"s:{session}:{idx}"

    for idx, blob in db.execute("SELECT idx, data FROM gen_metadata"):
        gen = fields(blob, (1, 2))
        info = fields(gen[1][0], (4, 9, 17))
        stamp = nested(info.get(9, [b""])[0], 4, 1)
        keys = tuple(step_key(i) for i in step_indices(gen.get(2, [])))
        keys = keys or ((4, f"gen:{session}:{idx}".encode()),)
        yield stamp, keys, list(attempts(info, 4, 17)), f"g:{session}:{idx}"


def read_db(path):
    # Immutable snapshots avoid creating sidecars on the remote host. If a
    # WAL is active, newly committed rows may appear on a later sync.
    uri = path.as_uri() + "?mode=ro&immutable=1"
    wal = Path(str(path) + "-wal")
    if wal.is_file() and wal.stat().st_size > 32:
        print("Antigravity has pending updates. A later sync may include more tokens.", file=sys.stderr)
    with closing(sqlite3.connect(uri, uri=True)) as db:
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA temp_store=MEMORY")
        tables = {name for name, in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if "gen_metadata" not in tables:
            if "steps" in tables:
                raise ValueError("Unsupported database")
            return
        fallback = None
        if "trajectory_metadata_blob" in tables:
            for blob, in db.execute("SELECT data FROM trajectory_metadata_blob"):
                fallback = nested(blob, 2, 1)
                if fallback:
                    break
        rows = list(metadata(db, tables, path.stem))

    # Steps may supply the only timestamp for a generation, or vice versa.
    times = {}
    for stamp, links, items, _ in rows:
        if stamp:
            keys = list(links) + [key for _, item in items for key in item.keys]
            for key in keys:
                times[key] = min(stamp, times.get(key, stamp))
    for stamp, links, items, source in rows:
        for attempt, item in items:
            if not any(item.counts):
                continue
            secondary = ((5, f"retry:{source}:{attempt}".encode()),) if attempt else links
            keys = item.keys or secondary
            when = stamp or next((times[k] for k in keys + secondary if k in times), None)
            if not when and not fallback:
                raise ValueError("Undated usage")
            yield keys, (not when, when or fallback), item.counts


class Event:
    def __init__(self, keys, time, counts):
        self.keys = set(keys)
        self.time = time
        fresh, writes, reads, output, thinking, visible = counts
        self.tokens = (fresh, writes, reads, max(output - thinking, visible), thinking)

    def merge(self, other):
        self.keys.update(other.keys)
        self.time = min(self.time, other.time)
        self.tokens = tuple(map(max, self.tokens, other.tokens))

    def record(self):
        key, *aliases = [hashlib.sha256(b"antigravity:" + bytes([rank]) + value).hexdigest()
                         for rank, value in sorted(self.keys)]
        row = [key, self.time[1], sum(self.tokens)]
        if aliases:
            row.append(aliases)
        return row


def collect(paths):
    # Any shared identifier joins the events, including transitive matches
    # when one record links a response ID to a provider or client message ID.
    aliases = {}
    for path in paths:
        for keys, time, counts in read_db(path):
            event = Event(keys, time, counts)
            for old in {aliases[k] for k in keys if k in aliases}:
                event.merge(old)
            for key in event.keys:
                aliases[key] = event
    return sorted((event.record() for event in set(aliases.values())), key=lambda r: (r[1], r[0]))


def databases():
    home = Path.home()
    roots = [home / ".gemini" / ("antigravity" + suffix)
             for suffix in ("", "-cli", "-ide", "-backup", "-acp")]
    roots.append(home / ".config" / "antigravity")
    if os.getenv("XDG_CONFIG_HOME") and Path(os.environ["XDG_CONFIG_HOME"]).is_absolute():
        roots.append(Path(os.environ["XDG_CONFIG_HOME"]) / "antigravity")
    return sorted({path for root in roots for path in (root / "conversations").glob("*.db")
                   if path.is_file() and not path.is_symlink()})


if __name__ == "__main__":
    try:
        print(json.dumps(collect(databases()), separators=(",", ":")))
    except Exception:
        sys.exit("Antigravity usage metadata could not be read.")
