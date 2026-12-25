"""Store private request counts, then export only date-level aggregates."""
import csv
from datetime import datetime, timedelta, timezone
import gzip
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
LOCAL = ROOT.parent / ".local"
PACIFIC = ZoneInfo("America/Los_Angeles")
SOURCES = ("claude", "antigravity")
DIGEST = re.compile(r"[0-9a-f]{64}")
MAC, SSH = 1, 2


def read_host(tool, host=None):
    source = (ROOT / (tool + "_reader.py")).read_bytes()
    command = [sys.executable, "-I", "-B", "-"]
    if host:
        if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.-]*", host):
            raise ValueError("Invalid SSH alias")
        command = ["ssh", "-T", "-oBatchMode=yes", "-oStrictHostKeyChecking=yes",
                   "-oClearAllForwardings=yes", "-oForwardAgent=no", "-oConnectTimeout=12",
                   host, "python3 -I -B -"]
    # Only the reader travels over stdin. No files or packages are installed on the server.
    try:
        proc = subprocess.run(command, input=source, capture_output=True, timeout=180, check=True)
        rows = json.loads(proc.stdout)
        if not isinstance(rows, list):
            raise ValueError()
        if proc.stderr:
            print("A reader reported a warning. Some requests may be pending.", file=sys.stderr)
        return rows
    except (OSError, ValueError, subprocess.SubprocessError):
        raise RuntimeError("Could not read " + tool + " usage") from None


def combine(history, mac, remote):
    """Resolve mirrored requests, including overlapping Antigravity aliases."""
    index = {}
    for group, origin in ((history, None), (mac, MAC), (remote, SSH)):
        for row in group:
            primary, timestamp, tokens = row[:3]
            aliases = row[3] if len(row) > 3 else []
            mask = row[4] if origin is None else origin
            if (type(timestamp) is not int or timestamp <= 0 or
                    type(tokens) is not int or not 0 < tokens < 2**53 or
                    mask not in (MAC, SSH, MAC | SSH) or not isinstance(aliases, list)):
                raise ValueError("Invalid request")
            keys = {primary, *aliases}
            if not all(DIGEST.fullmatch(key) for key in keys):
                raise ValueError("Invalid request key")
            # A new record can bridge two previously distinct sets of identifiers.
            for key in list(keys):
                old = index.get(key)
                if old is None:
                    continue
                keys.update(old[0])
                mask |= old[3]
                # Streaming snapshots are cumulative. Resolve before assigning the day.
                if (old[2], -old[1]) > (tokens, -timestamp):
                    timestamp, tokens = old[1:3]
            record = (keys, timestamp, tokens, mask)
            for key in keys:
                index[key] = record
    return [[key, ts, n, sorted(keys - {key}), mask]
            for key, (keys, ts, n, mask) in index.items() if key == min(keys)]


def aggregate(records):
    totals = {}
    counts = {"mac": 0, "ssh": 0, "overlap": 0, "unique": len(records), "tokens": 0}
    for _, timestamp, tokens, _, mask in records:
        day = datetime.fromtimestamp(timestamp, PACIFIC).date().isoformat()
        totals[day] = totals.get(day, 0) + tokens
        counts["mac"] += int(bool(mask & MAC))
        counts["ssh"] += int(bool(mask & SSH))
        counts["overlap"] += int(mask == (MAC | SSH))
        counts["tokens"] += tokens
    return totals, counts


def replace_file(path, write):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        temporary = Path(f.name)
    try:
        write(temporary)
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def export_claude(folder, totals, today):
    def write(path, start):
        with path.open("w", encoding="utf-8", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(["date_pt", "claude_code_tokens"])
            day = start
            while day <= today:
                writer.writerow([day.isoformat(), totals.get(day.isoformat(), 0)])
                day += timedelta(days=1)
    first = min([today] + [datetime.fromisoformat(d).date() for d in totals])
    replace_file(folder / "claude-90d.csv", lambda p: write(p, today - timedelta(days=89)))
    replace_file(folder / "claude-history.csv", lambda p: write(p, first))


def refresh(folder, reader=read_host):
    folder.mkdir(mode=0o700, exist_ok=True)
    path = folder / "usage-history.json.gz"
    history = {"version": 1, "claude": [], "antigravity": []}
    if path.exists():
        with gzip.open(path, "rt", encoding="utf-8") as f:
            history = json.load(f)
        if history["version"] != 1:
            raise ValueError("Unknown history format")
    host_path = folder / "activity-ssh-host"
    host = host_path.read_text().strip() if host_path.exists() else None
    remote = {}
    if host:
        try:
            remote = {tool: reader(tool, host) for tool in SOURCES}
            if any(not remote[tool] and any(r[4] & SSH for r in history[tool]) for tool in SOURCES):
                raise RuntimeError("Previously available SSH records missing")
        except RuntimeError:
            if not history.get("sshUpdatedAt"):
                raise
            remote = {}
    report = {"audit": {}}
    for tool in SOURCES:
        records = combine(history[tool], reader(tool), remote.get(tool, []))
        history[tool] = records
        totals, report["audit"][tool] = aggregate(records)
        report[tool] = [{"date": d, "totalTokens": n} for d, n in sorted(totals.items())]
        if tool == "claude":
            claude = totals
    now = datetime.now(timezone.utc)
    if remote:
        history["sshUpdatedAt"] = now.isoformat(timespec="seconds").replace("+00:00", "Z")
    if history.get("sshUpdatedAt"):
        report["sshUpdatedAt"] = history["sshUpdatedAt"]
        report["sshCached"] = not bool(remote)

    def save(target):
        with gzip.open(target, "wt", encoding="utf-8", compresslevel=3) as f:
            json.dump(history, f, separators=(",", ":"))
    replace_file(path, save)
    export_claude(folder, claude, now.astimezone(PACIFIC).date())
    return report


if __name__ == "__main__":
    try:
        print(json.dumps(refresh(LOCAL), separators=(",", ":")))
    except Exception as exc:
        # Never surface raw input, paths, SSH replies or request identifiers.
        print("Activity collection failed:", type(exc).__name__, file=sys.stderr)
        sys.exit(1)
