"""Read Claude Code request totals locally or from Python's stdin over SSH.

Only an opaque request key, timestamp (UTC seconds) and token count leave
this process. Do not print JSONL records, file paths or parse exceptions.
"""

import hashlib
import json
import os
import sys
from datetime import datetime
from pathlib import Path


TOKEN_FIELDS = (
    "input_tokens", "output_tokens",
    "cache_creation_input_tokens", "cache_read_input_tokens",
)


def project_roots():
    home = Path.home()
    configs = [home / ".claude", home / ".config" / "claude"]
    if os.getenv("XDG_CONFIG_HOME"):
        configs.append(Path(os.environ["XDG_CONFIG_HOME"]) / "claude")
    for entry in os.getenv("CLAUDE_CONFIG_DIR", "").split(","):
        if entry.strip():
            configs.append(Path(entry.strip()).expanduser())
    return {config / "projects" for config in configs if config.is_absolute()}


def parse_usage(record):
    if not isinstance(record, dict) or record.get("type") != "assistant":
        return None
    message = record.get("message")
    if not isinstance(message, dict) or message.get("model") == "<synthetic>":
        return None
    usage = message.get("usage")
    if not isinstance(usage, dict):
        return None

    # Nested cache_creation and output_tokens_details repeat these totals.
    counts = [usage.get(key) for key in TOKEN_FIELDS if usage.get(key) is not None]
    if any(type(n) is not int or n < 0 for n in counts):
        raise ValueError("Invalid token count")
    total = sum(counts)
    if not total:
        return None
    request_id, message_id = record.get("requestId"), message.get("id")
    if request_id or message_id:
        ids = [request_id, message_id]
    elif record.get("uuid"):
        ids = ["event", record["uuid"], None]
    else:
        # Without any stable identity a copied event cannot be deduplicated.
        raise ValueError("Missing event identity")
    encoded = json.dumps(ids, separators=(",", ":")).encode()
    key = hashlib.sha256(encoded).hexdigest()
    timestamp = datetime.fromisoformat(record["timestamp"].replace("Z", "+00:00"))
    if timestamp.tzinfo is None:
        raise ValueError("Missing time zone")
    return key, int(timestamp.timestamp()), total


def fail_walk(error):
    raise error


def read_requests(roots):
    requests = {}
    for root in roots:
        if not root.exists():
            continue
        # Nested subagent logs can contain copies of their parent requests.
        for directory, _, names in os.walk(root, onerror=fail_walk):
            for name in names:
                if not name.endswith(".jsonl"):
                    continue
                path = Path(directory) / name
                if path.is_symlink() or not path.is_file():
                    continue
                with path.open("rb") as stream:
                    for line in stream:
                        if b'"usage"' not in line:
                            continue
                        try:
                            row = json.loads(line)
                        except (ValueError, UnicodeError):
                            if not line.endswith(b"\n"):
                                # An active session can be appending this final row.
                                continue
                            raise
                        item = parse_usage(row)
                        if item is None:
                            continue
                        key, when, total = item
                        # Streaming snapshots of one request are cumulative.
                        previous = requests.get(key)
                        if previous is None or (total, -when) > (previous[1], -previous[0]):
                            requests[key] = (when, total)
    return [[key, when, total] for key, (when, total) in sorted(requests.items())]


if __name__ == "__main__":
    try:
        print(json.dumps(read_requests(project_roots()), separators=(",", ":")))
    except Exception:
        print("Could not read Claude Code usage records.", file=sys.stderr)
        sys.exit(1)
