"""Isolated journal tests. All clock injection is internal, never a CLI option."""
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from uuid import uuid4

sys.dont_write_bytecode = True
from study_tracker import MARKER, Tracker, TrackerError, main, resolve_timezone


class TrackerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.workspace = Path(self.temp.name)
        self.instant = datetime(2026, 12, 13, 14, tzinfo=timezone(timedelta(hours=8)))
        self.tracker = Tracker(self.workspace, clock=lambda zone: self.instant.astimezone(zone))

    def tearDown(self):
        self.temp.cleanup()

    def move(self, days):
        self.instant += timedelta(days=days)

    def record(self, kind="学习", actor="user", **extra):
        entry = {"kind": kind, "actor": actor, "summary": "跟踪一次输入到输出并解释结果",
                 "evidence": ["测试书库中的截图"], **extra}
        return self.tracker.operate("record", entry=entry)

    def events(self):
        return [json.loads(line) for line in (self.tracker.root / "events.jsonl").read_text(encoding="utf-8").splitlines()]

    def snapshot(self):
        return {str(path.relative_to(self.workspace)): path.read_bytes()
                for path in self.workspace.rglob("*") if path.is_file()}

    def test_init_does_not_start_and_status_without_init_does_not_write(self):
        state = self.tracker.operate("status")
        self.assertEqual(state["status"], "not_initialized")
        self.assertFalse(self.tracker.root.exists())
        state = self.tracker.operate("init")
        self.assertEqual(state["status"], "not_started")
        self.assertIsNone(state["start_date"])
        self.assertIsNone(state["deadline"])
        self.assertEqual([event["event"] for event in self.events()], ["init"])
        self.assertTrue((self.tracker.root / "progress.md").exists())

    def test_first_open_starts_and_same_day_does_not_advance(self):
        first = self.tracker.operate("open")
        second = self.tracker.operate("open")
        self.assertEqual(first["start_date"], "2026-12-13")
        self.assertEqual(first["deadline"], "2027-01-11")
        self.assertEqual(second["natural_day"], 1)
        self.assertEqual(second["learning_date_count"], 0)
        self.assertEqual(len(self.events()), 2)

    def test_cross_day_uses_real_calendar_not_session_count(self):
        self.tracker.operate("open")
        self.record()
        self.move(1)
        state = self.tracker.operate("open")
        self.assertEqual(state["natural_day"], 2)
        self.assertEqual(state["learning_date_count"], 1)
        self.assertEqual(state["opened_dates"], ["2026-12-13", "2026-12-14"])

    def test_missing_days_unknown_status_does_not_add_learning(self):
        self.tracker.operate("open")
        self.record()
        count = len(self.events())
        self.move(3)
        state = self.tracker.operate("status")
        self.assertEqual(state["natural_day"], 4)
        self.assertEqual(state["gap_dates_unknown"], ["2026-12-14", "2026-12-15", "2026-12-16"])
        self.assertEqual(len(self.events()), count)
        self.assertIn("情况未知", (self.tracker.root / "overview.md").read_text(encoding="utf-8"))

    def test_record_before_open_never_starts(self):
        state = self.record()
        self.assertEqual(state["status"], "not_started")
        self.assertEqual(state["learning_date_count"], 1)
        self.assertEqual(state["course_learning_date_count"], 0)
        self.move(2)
        state = self.tracker.operate("open")
        self.assertEqual(state["start_date"], "2026-12-15")

    def test_backfill_keeps_today_and_actual_timestamp(self):
        self.tracker.operate("open")
        self.move(2)
        state = self.record("历史补录", "user_reported", occurred_on="2026-12-14")
        event = self.events()[-1]
        self.assertEqual(state["current_date"], "2026-12-15")
        self.assertEqual(event["on_date"], "2026-12-15")
        self.assertEqual(event["occurred_on"], "2026-12-14")
        self.assertTrue(event["recorded_at"].startswith("2026-12-15T"))
        self.assertEqual(event["source"], "user_self_report")
        self.assertEqual(state["learning_dates"], ["2026-12-14"])
        self.assertFalse((self.tracker.root / "daily" / "2026-12-14.md").exists())
        self.assertIn("发生于 2026-12-14", (self.tracker.root / "daily" / "2026-12-15.md").read_text(encoding="utf-8"))

    def test_future_backfill_and_normal_record_override_rejected_without_writes(self):
        self.tracker.operate("init")
        before = self.snapshot()
        with self.assertRaises(TrackerError):
            self.record("backfill", "user_reported", occurred_on="2026-12-14")
        with self.assertRaises(TrackerError):
            self.record(occurred_on="2026-12-12")
        self.assertEqual(self.snapshot(), before)

    def test_expiry_is_not_reset_or_completed_and_late_work_is_retained(self):
        self.tracker.operate("open")
        self.move(29)
        self.assertEqual(self.tracker.operate("status")["status"], "active")
        self.move(1)
        state = self.record("practice", "joint")
        self.assertEqual(state["status"], "expired")
        self.assertEqual(state["natural_day"], 31)
        self.assertEqual(state["start_date"], "2026-12-13")
        self.assertEqual(state["deadline"], "2027-01-11")
        self.assertEqual(state["learning_date_count"], 1)
        self.assertEqual(state["course_learning_date_count"], 0)
        self.assertEqual(self.tracker.operate("open")["status"], "expired")

    def test_actor_and_kind_do_not_turn_assistant_work_or_plans_into_learning(self):
        for kind in ("learning", "practice", "validation", "reflection", "backfill"):
            self.record(kind, "assistant")
        self.record("plan", "user_reported")
        state = self.record("admin", "joint")
        self.assertEqual(state["learning_date_count"], 0)
        state = self.record("validation", "user_reported")
        self.assertEqual(state["learning_date_count"], 1)
        self.assertEqual(self.events()[-1]["source"], "user_self_report")

    def test_observed_user_and_joint_validation_count_as_activity(self):
        state = self.record("validation", "user")
        self.assertEqual(state["learning_dates"], ["2026-12-13"])
        self.move(1)
        state = self.record("validation", "joint")
        self.assertEqual(state["learning_dates"], ["2026-12-13", "2026-12-14"])
        overview = (self.tracker.root / "overview.md").read_text(encoding="utf-8")
        self.assertIn("user、joint 或 user_reported", overview)
        self.assertIn("掌握程度仍需观察或自述证据", overview)

    def test_observed_backfill_across_midnight_preserves_activity_date(self):
        self.tracker.operate("open")
        self.move(1)
        state = self.record("backfill", "user", occurred_on="2026-12-13")
        self.assertEqual(state["learning_dates"], ["2026-12-13"])
        self.assertEqual(self.events()[-1]["on_date"], "2026-12-14")
        self.move(1)
        state = self.record("backfill", "joint", occurred_on="2026-12-14")
        self.assertEqual(state["learning_dates"], ["2026-12-13", "2026-12-14"])
        self.assertEqual(self.events()[-1]["source"], "joint_activity")

    def test_multiple_real_entries_are_preserved_but_learning_dates_distinct(self):
        self.record("学习")
        self.record("练习", "joint")
        state = self.record("复盘", "user_reported")
        self.assertEqual(len([item for item in self.events() if item["event"] == "record"]), 3)
        self.assertEqual(state["learning_date_count"], 1)

    def test_source_date_conflict_does_not_write_even_on_first_use(self):
        with self.assertRaises(TrackerError):
            self.tracker.operate("open", expected_date="2026-12-12")
        self.assertFalse(self.tracker.root.exists())
        self.tracker.operate("init", expected_date="2026-12-13")
        before = self.snapshot()
        with self.assertRaises(TrackerError):
            self.tracker.operate("status", expected_date="2026-12-16")
        self.assertEqual(self.snapshot(), before)

    def test_uuid_retry_is_idempotent_even_next_day_and_reuse_rejected(self):
        entry_id = str(uuid4())
        self.record(entry_id=entry_id)
        self.move(1)
        retried = self.record(entry_id=entry_id)
        self.assertTrue(retried["duplicate"])
        self.assertEqual(len(self.events()), 2)
        self.assertEqual(retried["learning_dates"], ["2026-12-13"])
        before = self.snapshot()
        with self.assertRaises(TrackerError):
            self.record(entry_id=entry_id, summary="不同内容")
        self.assertEqual(self.snapshot(), before)

    def test_progress_is_never_overwritten_and_generated_views_recover_from_log(self):
        self.tracker.operate("init")
        path = self.tracker.root / "progress.md"
        path.write_text("用户手动维护的下一步", encoding="utf-8")
        self.record()
        (self.tracker.root / "metadata" / "state.json").unlink()
        state = self.tracker.operate("status")
        self.assertEqual(state["learning_date_count"], 1)
        self.assertEqual(path.read_text(encoding="utf-8"), "用户手动维护的下一步")
        self.assertTrue((self.tracker.root / "overview.md").read_text(encoding="utf-8").startswith(MARKER))

    def test_refuses_overwriting_unrelated_file_before_committing_event(self):
        self.tracker.root.mkdir(parents=True)
        (self.tracker.root / "overview.md").write_text("原有用户文件", encoding="utf-8")
        with self.assertRaises(TrackerError):
            self.tracker.operate("init")
        self.assertFalse((self.tracker.root / "events.jsonl").exists())
        self.assertEqual((self.tracker.root / "overview.md").read_text(encoding="utf-8"), "原有用户文件")

    def test_timezone_is_preserved_and_clock_converted(self):
        self.tracker.operate("init")
        self.instant = datetime(2026, 12, 13, 17, tzinfo=timezone.utc)
        state = self.tracker.operate("status")
        self.assertEqual(state["current_date"], "2026-12-14")
        before = self.snapshot()
        with self.assertRaises(TrackerError):
            self.tracker.operate("init", timezone_name="UTC")
        self.assertEqual(self.snapshot(), before)

    def test_timezone_failure_does_not_use_host_timezone(self):
        from zoneinfo import ZoneInfoNotFoundError
        with patch("study_tracker.ZoneInfo", side_effect=ZoneInfoNotFoundError):
            with self.assertRaises(TrackerError):
                resolve_timezone("Invalid/Example")
            with patch("study_tracker.os.name", "nt"):
                self.assertEqual(resolve_timezone("Asia/Singapore").utcoffset(None), timedelta(hours=8))

    def test_cli_init_and_status_use_real_clock_in_isolated_workspace(self):
        import contextlib
        import io
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(main(["init", "--workspace", str(self.workspace)]), 0)
        state = json.loads(output.getvalue())
        self.assertEqual(state["status"], "not_started")
        self.assertEqual(state["current_date"], datetime.now(resolve_timezone("Asia/Singapore")).date().isoformat())
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            self.assertEqual(main(["--workspace", str(self.workspace), "status"]), 0)
        self.assertEqual(json.loads(output.getvalue())["status"], "not_started")

    def test_record_help_documents_json_schema_without_writing(self):
        import contextlib
        import io
        output = io.StringIO()
        with contextlib.redirect_stdout(output), self.assertRaises(SystemExit) as caught:
            main(["record", "--help"])
        self.assertEqual(caught.exception.code, 0)
        help_text = output.getvalue()
        for field in ("kind", "summary", "actor", "entry_id", "evidence", "next_action", "occurred_on",
                      "learning/practice/validation/reflection/plan/backfill/admin", "user/assistant/joint/user_reported"):
            self.assertIn(field, help_text)
        self.assertFalse(self.tracker.root.exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
