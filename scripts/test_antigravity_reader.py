"""Run with python3 -B -m unittest discover -s scripts -p test_antigravity_reader.py."""

import sqlite3
import unittest
from pathlib import Path
from unittest.mock import patch

from antigravity_reader import collect, fields


def varint(value):
    if value < 128:
        return bytes([value])
    return bytes([128 | (value & 127)]) + varint(value >> 7)


def field(n, value):
    if isinstance(value, bytes):
        return varint(8 * n + 2) + varint(len(value)) + value
    return varint(8 * n) + varint(value)


def snapshot(generations, steps=(), fallback=0):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE gen_metadata(idx INTEGER, data BLOB)")
    db.executemany("INSERT INTO gen_metadata VALUES(?,?)", enumerate(generations))
    if steps:
        db.execute("CREATE TABLE steps(idx INTEGER, metadata BLOB)")
        db.executemany("INSERT INTO steps VALUES(?,?)", enumerate(steps))
    if fallback:
        db.execute("CREATE TABLE trajectory_metadata_blob(data BLOB)")
        db.execute("INSERT INTO trajectory_metadata_blob VALUES(?)", (field(2, field(1, fallback)),))
    return db


def read(*snapshots):
    with patch("sqlite3.connect", side_effect=snapshots) as connect:
        rows = collect([Path(f"/private/{i}/session.db") for i in range(len(snapshots))])
        for call in connect.call_args_list:
            assert call.args[0].endswith("?mode=ro&immutable=1") and call.kwargs["uri"]
        return rows


class AntigravityReaderTests(unittest.TestCase):
    def test_alias_bridge_and_timestamp_preference(self):
        # The third record links two partial records from different snapshots.
        response, message = field(11, b"private-response"), field(7, b"private-message")
        first = field(1, field(4, response + field(2, 100)) + field(9, field(4, field(1, 500))))
        second = field(1, field(4, message + field(5, 300)))
        step = field(8, field(1, 600)) + field(9, message + response + field(4, 20))
        rows = read(snapshot([first]), snapshot([second], fallback=100), snapshot([], [step]))
        self.assertEqual(len(rows), 1)
        key, stamp, count, aliases = rows[0]
        self.assertEqual((stamp, count), (500, 420))
        self.assertEqual(len(aliases), 1)
        self.assertNotIn("private", str(rows))
        for opaque in [key] + aliases:
            self.assertRegex(opaque, r"^[0-9a-f]{64}$")

    def test_remove_one_mirror_and_keep_distinct_retries(self):
        usage = field(2, 120) + field(3, 60) + field(9, 40) + field(10, 25)
        retry = field(17, field(2, usage))
        row = field(1, field(4, usage) + retry + retry)
        records = read(snapshot([row], fallback=500))
        self.assertEqual([r[2] for r in records], [185, 185])
        self.assertNotEqual(records[0][0], records[1][0])

    def test_step_and_generation_overlap_with_packed_links(self):
        item = field(3, 30) + field(9, 15)
        gen = field(1, field(4, item)) + field(2, varint(0) + varint(257))
        step = field(1, field(1, 800)) + field(9, item) + field(28, field(2, item))
        records = read(snapshot([gen], [step]), snapshot([gen], [step]))
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0][1:3], [800, 30])

    def test_incomplete_or_undated_requests_are_not_published(self):
        with self.assertRaises((IndexError, ValueError)):
            fields(bytes([10, 100]), (1,))
        with self.assertRaises(ValueError):
            read(snapshot([field(1, field(4, field(2, 1)))]))
