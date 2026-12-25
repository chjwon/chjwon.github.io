"""Run with python3 -B -m unittest discover -s scripts -p test_claude_reader.py."""

import io
import json
import unittest
from pathlib import Path
from unittest.mock import patch

from claude_reader import parse_usage, read_requests


def event(count, timestamp="2026-12-25T00:00:00.999Z"):
    return {
        "type": "assistant", "requestId": "private-req", "timestamp": timestamp,
        "message": {
            "id": "private-msg", "content": "private-text",
            "usage": {
                "input_tokens": 1, "output_tokens": count,
                "cache_creation_input_tokens": 20, "cache_read_input_tokens": 300,
                "cache_creation": {"ephemeral_1h_input_tokens": 20},
            },
        },
    }


class ClaudeReaderTests(unittest.TestCase):
    def test_identity_and_cache(self):
        row = parse_usage(event(4))
        self.assertRegex(row[0], r"^[a-f0-9]{64}$")
        self.assertEqual(row[1:], (1798156800, 325))
        self.assertNotIn("private", str(row))
        self.assertEqual(row, parse_usage(event(4, "2026-12-24T16:00:00-08:00")))
        self.assertNotEqual(row[0], parse_usage(dict(event(4), requestId="other"))[0])

    def test_duplicate_subagent_and_partial_rows(self):
        paths = [("root", [], ["one.jsonl"]), ("root/subagents", [], ["two.jsonl"])]
        logs = [
            io.BytesIO((json.dumps(event(2)) + '\n{"usage":').encode()),
            io.BytesIO(json.dumps(event(3)).encode()),
        ]
        with patch("os.walk", return_value=paths), patch.object(Path, "exists", return_value=True), \
                patch.object(Path, "is_file", return_value=True), patch.object(Path, "is_symlink", return_value=False), \
                patch.object(Path, "open", side_effect=logs):
            self.assertEqual(read_requests([Path("root")]), [list(parse_usage(event(3)))])

    def test_nonbillable_or_corrupt_rows(self):
        self.assertIsNone(parse_usage(None))
        self.assertIsNone(parse_usage(dict(event(3), type="user")))
        self.assertIsNone(parse_usage({"type": "assistant", "message": {"usage": {}}}))
        for value in (-1, True, 1.5, "4"):
            with self.assertRaises(ValueError):
                parse_usage(event(value))
