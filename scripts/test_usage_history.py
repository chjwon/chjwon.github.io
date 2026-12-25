import csv
from datetime import date
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from usage_history import aggregate, combine, export_claude, refresh


def key(text):
    return sha256(text.encode()).hexdigest()


class HistoryTest(unittest.TestCase):
    def test_same_count_different_requests_and_replayed_history(self):
        mac = [[key("a"), 1700000000, 110], [key("b"), 1700000000, 110]]
        remote = [[key("a"), 1700000000, 100], [key("c"), 1700000000, 110]]
        records = combine([], mac, remote)
        self.assertEqual(aggregate(records)[1], dict(mac=2, ssh=2, overlap=1, unique=3, tokens=330))
        self.assertEqual(combine(records, mac, remote), records)
        self.assertEqual(combine(records, [], []), records)

    def test_alias_can_join_previously_unlinked_requests(self):
        saved = combine([], [[key("a"), 1700000000, 20]], [[key("b"), 1700000000, 50]])
        linked = combine(saved, [], [[key("c"), 1700000000, 40, [key("a"), key("b")]]])
        self.assertEqual(aggregate(linked)[1], dict(mac=1, ssh=1, overlap=1, unique=1, tokens=50))
        self.assertEqual(combine(linked, [], []), linked)

    def test_update_over_pacific_midnight_replaces_old_day(self):
        before = combine([], [[key("a"), 1767254399, 25]], [])
        after = combine(before, [], [[key("a"), 1767254400, 26]])
        self.assertEqual(aggregate(before)[0], {"2025-12-31": 25})
        self.assertEqual(aggregate(after)[0], {"2026-01-01": 26})

    def test_csv_and_history_include_only_private_local_counts(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            export_claude(folder, {"2025-11-01": 77, "2026-05-03": 23}, date(2026, 5, 3))
            with (folder / "claude-90d.csv").open() as f:
                rows = list(csv.DictReader(f))
            self.assertEqual(len(rows), 90)
            self.assertEqual(rows[0], {"date_pt": "2026-02-03", "claude_code_tokens": "0"})
            self.assertEqual(rows[-1], {"date_pt": "2026-05-03", "claude_code_tokens": "23"})
            self.assertIn("2025-11-01,77", (folder / "claude-history.csv").read_text())

    def test_ssh_offline_reuses_ledger_without_losing_new_local_requests(self):
        def offline(tool, host=None):
            if host:
                raise RuntimeError()
            return [[key("new"), 1700000010, 2]]

        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "activity-ssh-host").write_text("example")
            with self.assertRaises(RuntimeError):
                refresh(folder, offline)
            start = refresh(folder, lambda tool, host=None: [[key(host or "mac"), 1700000000, 20]])
            since = refresh(folder, offline)
            self.assertFalse(start["sshCached"])
            self.assertTrue(since["sshCached"])
            self.assertEqual(start["sshUpdatedAt"], since["sshUpdatedAt"])
            self.assertEqual(since["claude"][0]["totalTokens"], 42)
            self.assertNotIn(key("example"), str(since))
            again = refresh(folder, lambda tool, host=None: [[key(host or "mac"), 1700000000, 20]])
            self.assertEqual(again["claude"], since["claude"])
            self.assertFalse(again["sshCached"])
