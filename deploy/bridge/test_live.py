"""Standalone integration tests. No network outside loopback or production files."""

import contextlib
import os
import socket
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

import live


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.db = self.root / "example.db"
        self.a, self.b = self.root / "A", self.root / "B"
        self.a.mkdir()
        self.b.mkdir()
        self.writer = sqlite3.connect(self.db)
        self.addCleanup(self.writer.close)
        self.writer.executescript("""
            pragma journal_mode=wal;
            create table example(k integer primary key, v text);
            create table audit(id integer primary key, k integer references example(k));
            create table hero(id integer primary key, image blob);
            insert into hero values(1,randomblob(450000));
            insert into example values(1,'sensitive synthetic record');
        """)
        self.ident = live.install(self.db)
        self.key = os.urandom(32)
        self.replica = live.Replica(self.b, self.key, self.ident)

    def test_activation_requires_fresh_matching_private_backup_and_trial_run(self):
        source = self.root / "offy.db"
        key = self.root / "checkout-diagnostics.key"
        key.write_bytes(os.urandom(32))
        folder = self.root / "deploy-backups"
        folder.mkdir()
        backup = folder / "offy-safe.db"
        key_copy = Path(str(backup) + ".checkout-diagnostics.key")
        with contextlib.closing(sqlite3.connect(source)) as prod:
            prod.executescript(
                "create table __drizzle_migrations(id integer primary key, hash text); insert into __drizzle_migrations values(1,'test'); create table data(id integer primary key);"
            )
            with contextlib.closing(sqlite3.connect(backup)) as cp:
                prod.backup(cp)
            backup.chmod(0o600)
            for bad in (source, self.db, backup):
                with self.assertRaises(ValueError):
                    live.activate(source, bad)
            key_copy.write_bytes(key.read_bytes())
            key_copy.chmod(0o600)
            backup.chmod(0o644)
            with self.assertRaises(ValueError):
                live.activate(source, backup)
            backup.chmod(0o600)
            os.utime(backup, (1, 1))
            with self.assertRaises(ValueError):
                live.activate(source, backup)
            os.utime(backup, None)
            prod.execute("create table drift(k text)")
            with self.assertRaises(ValueError):
                live.activate(source, backup)
            prod.execute("drop table drift")
            self.assertIsNone(
                prod.execute(
                    'select name from sqlite_master where name="offy_live_clock"'
                ).fetchone()
            )
            name = live.activate(source, backup)
            self.assertEqual(live.clock(prod), (name, 0))
            prod.executescript("insert into data values(1);")
            self.assertEqual(live.clock(prod), (name, 1))
            with contextlib.closing(sqlite3.connect(backup)) as cp:
                self.assertIsNone(
                    cp.execute(
                        'select name from sqlite_master where name="offy_live_clock"'
                    ).fetchone()
                )

    def test_old_writers_and_rollback_and_schema_guards(self):
        self.assertEqual(live.install(self.db), self.ident)
        initial = live.snapshot(self.db, self.ident)
        self.writer.execute("delete from example")
        self.writer.rollback()
        self.assertEqual(initial, live.snapshot(self.db, self.ident))
        self.writer.execute("update example set v='change'")
        self.writer.commit()
        self.assertEqual(
            1, live.inspect(live.snapshot(self.db, self.ident), self.ident)
        )
        with self.assertRaises(ValueError):
            live.snapshot(self.db, "1" * 32)
        self.writer.execute("create table newer(id int)")
        with self.assertRaises(ValueError):
            live.snapshot(self.db, self.ident)
        with self.assertRaises(ValueError):
            live.install(self.db)

    def test_incremental_restore_without_source(self):
        initial = live.snapshot(self.db, self.ident)
        first = live.describe(initial, self.ident)
        self.replica.commit(first, live.parts(initial), None)
        self.writer.executescript(
            "update example set v='ok'; insert into example values(2,'catch up'); delete from example where k=1;"
        )
        raw = live.snapshot(self.db, self.ident)
        before = self.replica.head()
        update = live.describe(raw, self.ident)
        delta = live.diff(raw, before)
        self.assertLess(sum(map(len, delta.values())), len(raw) // 2)
        self.replica.commit(update, delta, before)
        self.writer.close()
        self.db.unlink()
        restart = live.Replica(self.b, self.key, self.ident)
        self.assertEqual(restart.restore(), raw)
        self.assertEqual(restart.restore(previous=True), initial)
        self.assertEqual(update["seq"], 3)
        for file in self.b.rglob("*"):
            if file.is_file():
                self.assertNotIn(b"sensitive synthetic record", file.read_bytes())
        with self.assertRaises(Exception):
            live.Replica(self.b, os.urandom(32), self.ident).restore()

    def test_rejects_corruption_stale_base_foreign_source_and_regression(self):
        raw = live.snapshot(self.db, self.ident)
        desc = live.describe(raw, self.ident)
        self.replica.commit(desc, live.parts(raw), None)
        self.writer.executescript("update example set v='new';")
        second = live.snapshot(self.db, self.ident)
        update = live.describe(second, self.ident)
        delta = live.diff(second, desc)
        for invalid in [
            {**update, "source": "a" * 32},
            {**update, "seq": 0},
            {**update, "digest": "0" * 64},
        ]:
            with self.assertRaises(ValueError):
                self.replica.commit(invalid, delta, desc)
        with self.assertRaises(ValueError):
            self.replica.commit(update, delta, None)
        with self.assertRaises(ValueError):
            self.replica.commit(update, {}, desc)
        with self.assertRaises(ValueError):
            self.replica.commit(update, {**delta, next(iter(delta)): b"bad"}, desc)
        with mock.patch.object(live, "save_head", side_effect=OSError()):
            with self.assertRaises(OSError):
                self.replica.commit(update, delta, desc)
        self.assertEqual(self.replica.restore(), raw)
        self.replica.commit(update, delta, desc)
        with self.assertRaises(ValueError):
            self.replica.commit(desc, live.parts(raw), update)
        self.assertEqual(self.replica.restore(), second)
        self.writer.executescript("insert into audit values(1,4)")
        with self.assertRaises(ValueError):
            live.snapshot(self.db, self.ident)

    def test_private_tls_disconnect_lost_ack_and_repeat(self):
        a_pin = live.identity(self.a, "a")
        b_pin = live.identity(self.b, "b")

        def roundtrip(fail=False, bad_cert=False):
            errors = []
            with socket.socket() as listener:
                listener.bind(("127.0.0.1", 0))
                listener.listen()
                listener.settimeout(4)

                def serve():
                    try:
                        with (
                            listener.accept()[0] as raw,
                            live.tls(raw, self.b, a_pin, True) as peer,
                        ):
                            live.accept(peer, self.replica, drop_ack=fail)
                    except Exception as exc:
                        errors.append(exc)

                t = threading.Thread(target=serve, daemon=True)
                t.start()
                try:
                    with (
                        socket.create_connection(
                            listener.getsockname(), timeout=3
                        ) as raw,
                        live.tls(
                            raw, self.a, "a" * 64 if bad_cert else b_pin, False
                        ) as peer,
                    ):
                        return live.push(peer, self.db, self.ident, self.a)
                finally:
                    t.join(timeout=5)
                    self.assertFalse(t.is_alive())
                    if not (fail or bad_cert):
                        self.assertEqual(errors, [])

        with self.assertRaises((ValueError, OSError)):
            roundtrip(bad_cert=True)
        self.assertIsNone(self.replica.head())
        first = roundtrip()
        self.assertGreater(first["bytes"], 0)
        with socket.socket() as offline:
            offline.bind(("127.0.0.1", 0))
            with self.assertRaises(OSError):
                socket.create_connection(offline.getsockname(), timeout=1)
        self.writer.executescript(
            "insert into example values(2,'offline');update example set v='new';delete from example where k=1;"
        )
        self.assertEqual(self.replica.head()["seq"], 0)
        with self.assertRaises((OSError, EOFError)):
            roundtrip(fail=True)
        self.assertEqual(self.replica.head()["seq"], 4)
        self.assertEqual(live.last_ack(self.a)["seq"], 0)
        self.assertEqual(roundtrip()["bytes"], 0)
        self.assertEqual(live.last_ack(self.a)["seq"], 4)
        self.assertEqual(self.replica.restore(), live.snapshot(self.db, self.ident))
        self.assertEqual(roundtrip()["bytes"], 0)
        self.writer.executescript("update example set v='delta';")
        self.assertLess(roundtrip()["bytes"], first["bytes"] // 2)

    def test_non_private_peers_rejected(self):
        for local, remote in [
            ("0.0.0.0", "10.0.0.1"),
            ("10.0.0.1", "8.8.8.8"),
            ("10.0.0.1", "10.0.0.1"),
        ]:
            with self.assertRaises(ValueError):
                live.private(local, remote)


if __name__ == "__main__":
    unittest.main()
