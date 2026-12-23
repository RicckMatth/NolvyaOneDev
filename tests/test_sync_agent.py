import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("sync_agent", Path(__file__).resolve().parents[1] / "public/sync-agent.py")
agent = importlib.util.module_from_spec(spec)
spec.loader.exec_module(agent)


class AgentTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.git("init", "-b", "main")
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.org")
        (self.root / "src").mkdir()
        (self.root / "src/index.html").write_text("old", encoding="utf-8")
        self.git("add", ".")
        self.git("commit", "-m", "initial")
        self.git("remote", "add", "origin", "https://github.com/owner/repo.git")
        self.initial = self.git("rev-parse", "HEAD")
        self.item = {"path": "src/index.html", "content": "novo", "expectedHash": agent.digest(b"old")}

    def tearDown(self):
        self.tmp.cleanup()

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.root), *args], stderr=subprocess.DEVNULL, text=True).strip()

    def test_apply_and_idempotence_without_commit(self):
        self.assertEqual(agent.apply_file(self.root, self.item), "applied")
        self.assertEqual((self.root / "src/index.html").read_text(), "novo")
        self.assertEqual(agent.apply_file(self.root, self.item), "applied")
        self.assertEqual(self.git("rev-parse", "HEAD"), self.initial)

    def test_conflict_preserves_local_work(self):
        (self.root / "src/index.html").write_text("other")
        self.assertEqual(agent.apply_file(self.root, self.item), "conflict")
        self.assertEqual((self.root / "src/index.html").read_text(), "other")

    def test_symlink_untracked_and_secrets(self):
        (self.root / "src/index.html").unlink()
        (self.root / "outside").write_text("old")
        (self.root / "src/index.html").symlink_to("../outside")
        self.assertEqual(agent.apply_file(self.root, self.item), "error")
        self.assertEqual((self.root / "outside").read_text(), "old")
        for path in ["../outside", ".env", ".github/workflows/test.yml", "new.txt", "private.pem"]:
            self.assertEqual(agent.apply_file(self.root, {**self.item, "path": path}), "error")
        self.assertEqual(agent.apply_file(self.root, {**self.item, "content": "-----BEGIN PRIVATE KEY-----"}), "error")

    def test_incoming_only_tracked_safe_text(self):
        self.assertEqual(agent.read_tracked(self.root, "src/index.html"), "old")
        self.assertEqual(agent.head_hash(self.root, "src/index.html"), agent.digest(b"old"))
        (self.root / "src/index.html").write_text("novo")
        self.assertIn("src/index.html", agent.changed_paths(self.root, {}))
        self.assertEqual(agent.read_tracked(self.root, "src/index.html"), "novo")
        (self.root / "secret.txt").write_text("not tracked")
        self.assertIsNone(agent.read_tracked(self.root, "secret.txt"))
        (self.root / "src/index.html").write_text("-----BEGIN PRIVATE KEY-----")
        self.assertIsNone(agent.read_tracked(self.root, "src/index.html"))

    def test_idle_delay_is_bounded(self):
        self.assertEqual([agent.idle_delay(i) for i in range(6)], [8, 16, 30, 45, 45, 45])

    def test_identity(self):
        old = os.environ.get("CODESPACE_NAME")
        os.environ["CODESPACE_NAME"] = "test-space"
        try:
            self.assertEqual(agent.identity(str(self.root)), {"repo": "owner/repo", "branch": "main", "baseSha": self.initial, "codespace": "test-space"})
        finally:
            if old is None:
                os.environ.pop("CODESPACE_NAME", None)
            else:
                os.environ["CODESPACE_NAME"] = old


if __name__ == "__main__":
    unittest.main()
