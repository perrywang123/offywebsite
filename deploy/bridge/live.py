"""One-way, private SQLite warm replica. No serving, promotion or app credentials.

The sender reads a consistent online backup. The receiver verifies an entire
candidate in memory before acknowledging. Only encrypted blocks are durable.
"""

import argparse
import contextlib
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import socket
import sqlite3
import ssl
import struct
import subprocess
import tempfile
import time

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

BLOCK = 16384
MAX = 128 * 1024 * 1024
HEADER_LIMIT = 1024 * 1024
PORT = 49361
CLOCK = "offy_live_clock"
CLOCK_SQL = Path(__file__).resolve().parents[2] / "db/migrations/bridge/clock.sql"


def check(value, reason="bridge_check_failed"):
    if not value:
        raise ValueError(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode()


def atomic(path, data):
    fd, name = tempfile.mkstemp(prefix=".pending-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(name, path)
        fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    finally:
        Path(name).unlink(missing_ok=True)


def triggers(db):
    names = db.execute(
        "select name from sqlite_schema where type='table' and name not glob 'sqlite_*' and name<>? order by name",
        (CLOCK,),
    )
    result = {}
    for (name,) in names:
        check(re.fullmatch(r"[a-zA-Z_][a-zA-Z_0-9]*", name), "invalid_schema")
        for action in ("insert", "update", "delete"):
            t = f"offy_live_{name}_{action}"
            result[t] = (
                f'CREATE TRIGGER "{t}" AFTER {action} ON "{name}" BEGIN '
                "UPDATE offy_live_clock SET seq=seq+1 WHERE id=1; END"
            )
    check(result, "empty_source")
    return result


def clock(db):
    got = dict(
        db.execute(
            "select name,sql from sqlite_schema where type='trigger' and name glob 'offy_live_*'"
        )
    )
    check(got == triggers(db), "tracking_mismatch")
    rows = db.execute("select source,seq from offy_live_clock where id=1").fetchall()
    check(len(rows) == 1, "missing_source")
    source, seq = rows[0]
    check(re.fullmatch("[0-9a-f]{32}", source) and type(seq) is int and seq >= 0)
    return source, seq


def schema_identity(db):
    schema = db.execute(
        "select type,name,sql from sqlite_schema where name not glob 'sqlite_*' order by type,name"
    ).fetchall()
    migrations = db.execute("select * from __drizzle_migrations order by id").fetchall()
    check(migrations, "empty_migrations")
    return schema, migrations


def prepare(db, expected=None):
    with db:
        db.execute("begin immediate")
        if expected is not None:
            check(schema_identity(db) == expected, "backup_schema_mismatch")
        if not db.execute(
            "select 1 from sqlite_schema where name=?", (CLOCK,)
        ).fetchone():
            statements = triggers(db)
            db.execute(CLOCK_SQL.read_text())
            db.execute(
                "insert into offy_live_clock values(1,?,0)", (secrets.token_hex(16),)
            )
            for sql in statements.values():
                db.execute(sql)
        return clock(db)[0]


def install(path, expected=None):
    # Only transactional DDL and identity verification run under the write lock.
    with contextlib.closing(
        sqlite3.connect(
            path.resolve(strict=True).as_uri() + "?mode=rw", uri=True, timeout=1
        )
    ) as db:
        return prepare(db, expected)


def activate(path, backup):
    source = path.resolve(strict=True)
    check(
        not backup.is_symlink() and backup.is_file() and not source.samefile(backup),
        "invalid_backup",
    )
    check(
        backup.resolve().parent == source.parent / "deploy-backups"
        and not backup.stat().st_mode & 0o077,
        "unsafe_backup",
    )
    check(
        0 <= time.time() - backup.stat().st_mtime < 900
        and 0 < backup.stat().st_size <= MAX,
        "expired_backup",
    )
    key = source.parent / "checkout-diagnostics.key"
    if key.exists():
        saved = Path(str(backup) + ".checkout-diagnostics.key")
        check(
            not saved.is_symlink()
            and saved.is_file()
            and not saved.stat().st_mode & 0o077
            and not saved.samefile(key)
            and saved.read_bytes() == key.read_bytes(),
            "key_backup_missing",
        )
    # Only a completed SQLite online backup is immutable. Rehearse against an
    # in-memory copy, never the restore point. Live SQL still uses mode=rw.
    check(
        not any(
            Path(str(backup) + suffix).exists()
            and Path(str(backup) + suffix).stat().st_size
            for suffix in ("-wal", "-journal")
        ),
        "pending_backup",
    )
    with contextlib.closing(
        sqlite3.connect(backup.resolve().as_uri() + "?mode=ro&immutable=1", uri=True)
    ) as db:
        db.execute("pragma trusted_schema=off")
        check(
            db.execute("pragma integrity_check(1)").fetchone() == ("ok",)
            and db.execute("pragma foreign_key_check").fetchone() is None,
            "bad_backup",
        )
        expected = schema_identity(db)
        with contextlib.closing(sqlite3.connect(":memory:")) as trial:
            db.backup(trial)
            trial_id = prepare(trial, expected)
            inspect(memory_image(trial), trial_id)
    return install(source, expected)


def memory_image(db):
    raw = db.serialize()
    # An online backup is complete without any WAL sidecar. Only change the
    # disposable image's journal-mode bytes for SQLite's memory-only VFS.
    if raw[18:20] == b"\x02\x02":
        raw = raw[:18] + b"\x01\x01" + raw[20:]
    return raw


def inspect(raw, source):
    check(0 < len(raw) <= MAX and raw.startswith(b"SQLite format 3\0"))
    with contextlib.closing(sqlite3.connect(":memory:")) as db:
        db.deserialize(raw)
        db.execute("pragma trusted_schema=off")
        db.execute("pragma query_only=on")
        actual, seq = clock(db)
        check(actual == source, "wrong_source")
        check(
            db.execute("pragma integrity_check(1)").fetchone() == ("ok",),
            "bad_integrity",
        )
        check(db.execute("pragma foreign_key_check").fetchone() is None, "bad_fk")
        return seq


def snapshot(path, source):
    until = time.monotonic() + 25

    def limit(status, remaining, total):
        check(time.monotonic() < until and total * page <= MAX, "snapshot_bound")

    with contextlib.closing(
        sqlite3.connect(
            path.resolve(strict=True).as_uri() + "?mode=ro", uri=True, timeout=1
        )
    ) as db:
        db.execute("pragma query_only=on")
        page = db.execute("pragma page_size").fetchone()[0]
        check(db.execute("pragma page_count").fetchone()[0] * page <= MAX)
        with contextlib.closing(sqlite3.connect(":memory:")) as copy:
            db.backup(copy, pages=128, progress=limit, sleep=0.05)
            raw = memory_image(copy)
    inspect(raw, source)
    return raw


def chunks(raw):
    for pos in range(0, len(raw), BLOCK):
        yield raw[pos : pos + BLOCK]


def describe(raw, source):
    return dict(
        source=source,
        seq=inspect(raw, source),
        size=len(raw),
        digest=sha(raw),
        blocks=[sha(block) for block in chunks(raw)],
    )


def valid(desc, source):
    check(
        isinstance(desc, dict)
        and set(desc) == {"source", "seq", "size", "digest", "blocks"}
    )
    check(desc["source"] == source and type(desc["seq"]) is int and desc["seq"] >= 0)
    size, blocks = desc["size"], desc["blocks"]
    check(type(size) is int and 0 < size <= MAX and isinstance(blocks, list))
    check(len(blocks) == (size + BLOCK - 1) // BLOCK)
    check(
        all(
            isinstance(x, str) and re.fullmatch("[0-9a-f]{64}", x)
            for x in [desc["digest"], *blocks]
        )
    )


def parts(raw):
    return {sha(block): block for block in chunks(raw)}


def needed(desc, base):
    previous = set(base["blocks"]) if base else set()
    return sorted(set(desc["blocks"]) - previous)


def diff(raw, base):
    previous = set(base["blocks"]) if base else set()
    return {k: block for k, block in parts(raw).items() if k not in previous}


def save_head(path, data):
    atomic(path, data)


class Replica:
    def __init__(self, root, key, source):
        self.root, self.source = root, source
        self.cipher = AESGCM(key)
        self.index = root / "checkpoint.enc"
        self.pool = root / "blocks"
        self.pool.mkdir(mode=0o700, exist_ok=True)

    def seal(self, name, raw):
        nonce = os.urandom(12)
        return nonce + self.cipher.encrypt(
            nonce, raw, (self.source + "/" + name).encode()
        )

    def opened(self, name, path):
        raw = path.read_bytes()
        return self.cipher.decrypt(
            raw[:12], raw[12:], (self.source + "/" + name).encode()
        )

    def head(self, previous=False):
        if not self.index.exists():
            return None
        data = json.loads(self.opened("head", self.index))[
            "previous" if previous else "current"
        ]
        if data is not None:
            valid(data, self.source)
        return data

    def restore(self, previous=False):
        desc = self.head(previous)
        check(desc is not None, "missing_checkpoint")
        return self.assemble(desc)

    def assemble(self, desc):
        raw = b"".join(self.opened(k, self.pool / k) for k in desc["blocks"])
        check(describe(raw, self.source) == desc, "checkpoint_mismatch")
        return raw

    def commit(self, desc, delta, expected):
        valid(desc, self.source)
        base = self.head()
        check(base == expected, "changed_base")
        check(not base or desc["seq"] > base["seq"], "stale_position")
        check(set(delta) == set(needed(desc, base)), "incomplete_delta")
        for k, block in delta.items():
            check(0 < len(block) <= BLOCK and sha(block) == k, "bad_block")
            atomic(self.pool / k, self.seal(k, block))
        self.assemble(desc)
        save_head(
            self.index, self.seal("head", canonical(dict(previous=base, current=desc)))
        )
        # Do not touch a checkpoint in use or any non-protocol files.
        keep = set(desc["blocks"]) | (set(base["blocks"]) if base else set())
        for path in self.pool.iterdir():
            if re.fullmatch("[0-9a-f]{64}", path.name) and path.name not in keep:
                path.unlink()


def private(local, remote):
    networks = [
        ipaddress.ip_network(n)
        for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
    ]
    check(
        local != remote
        and all(
            any(ipaddress.IPv4Address(v) in n for n in networks)
            for v in (local, remote)
        ),
        "private_route_required",
    )


def exact(conn, size):
    data = bytearray()
    while len(data) < size:
        block = conn.recv(min(65536, size - len(data)))
        if not block:
            raise EOFError()
        data.extend(block)
    return bytes(data)


def send(conn, data):
    check(0 < len(data) <= HEADER_LIMIT)
    conn.sendall(struct.pack("!I", len(data)) + data)


def receive(conn, maximum=HEADER_LIMIT):
    (size,) = struct.unpack("!I", exact(conn, 4))
    check(0 < size <= maximum)
    return exact(conn, size)


def fingerprint(pem):
    return sha(ssl.PEM_cert_to_DER_cert(pem.decode("ascii")))


def identity(folder, role):
    check(role in ("a", "b"))
    cert, key = folder / "public.pem", folder / "private.pem"
    check(
        not cert.exists() and not key.exists() and not (folder / "store.key").exists()
    )
    name = "offy-bridge-" + role + ".invalid"
    subprocess.run(
        [
            "openssl",
            "req",
            "-x509",
            "-newkey",
            "rsa:3072",
            "-nodes",
            "-days",
            "365",
            "-subj",
            "/CN=" + name,
            "-addext",
            "subjectAltName=DNS:" + name,
            "-addext",
            "extendedKeyUsage=serverAuth,clientAuth",
            "-keyout",
            str(key),
            "-out",
            str(cert),
        ],
        check=True,
        timeout=45,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    key.chmod(0o600)
    if role == "b":
        atomic(folder / "store.key", os.urandom(32))
    return fingerprint(cert.read_bytes())


def tls(conn, folder, pin, server):
    conn.settimeout(35)
    # Only the public certificates are exchanged before mutual authentication.
    local = (folder / "public.pem").read_bytes()
    send(conn, local)
    peer = receive(conn, 8192)
    check(fingerprint(peer) == pin, "untrusted_certificate")
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER if server else ssl.PROTOCOL_TLS_CLIENT)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_3
    ctx.verify_mode = ssl.CERT_REQUIRED
    ctx.load_cert_chain(str(folder / "public.pem"), str(folder / "private.pem"))
    ctx.load_verify_locations(cadata=peer.decode("ascii"))
    channel = ctx.wrap_socket(
        conn,
        server_side=server,
        server_hostname=None if server else "offy-bridge-b.invalid",
    )
    check(sha(channel.getpeercert(binary_form=True)) == pin, "wrong_peer")
    return channel


def receipt(desc):
    return {k: desc[k] for k in ("source", "seq", "digest", "size")}


def last_ack(folder):
    ack = folder / "ack.json"
    return json.loads(ack.read_bytes()) if ack.exists() else None


def accept(conn, replica, drop_ack=False):
    base = replica.head()
    send(conn, canonical(dict(source=replica.source, base=base)))
    packet = json.loads(receive(conn))
    check(packet["base"] == (receipt(base) if base else None), "wrong_base")
    desc = packet["next"]
    valid(desc, replica.source)
    if base != desc:
        check(base is None or desc["seq"] > base["seq"], "wrong_cursor")
        changed = {k: receive(conn, BLOCK) for k in needed(desc, base)}
        replica.commit(desc, changed, base)
    else:
        replica.restore()
    if not drop_ack:
        send(conn, canonical(receipt(desc)))
    return receipt(desc)


def push(conn, path, source, folder):
    data = json.loads(receive(conn))
    check(data["source"] == source, "wrong_registry")
    base = data["base"]
    if base is not None:
        valid(base, source)
    confirmed = last_ack(folder)
    if confirmed:
        check(
            base is not None
            and (
                receipt(base) == confirmed
                or (base["seq"] > confirmed["seq"] and confirmed["source"] == source)
            ),
            "replica_rollback",
        )
    raw = snapshot(path, source)
    desc = describe(raw, source)
    check(base is None or desc == base or desc["seq"] > base["seq"], "source_rollback")
    send(conn, canonical(dict(base=receipt(base) if base else None, next=desc)))
    delta = diff(raw, base)
    for k in sorted(delta):
        send(conn, delta[k])
    ack = json.loads(receive(conn, 1024))
    check(ack == receipt(desc), "receipt_mismatch")
    if confirmed != ack:
        atomic(folder / "ack.json", canonical(ack))
    return dict(**ack, bytes=sum(map(len, delta.values())))


def log(folder, status, **fields):
    result = dict(status=status, timestamp=int(time.time()), **fields)
    atomic(folder / "status.json", canonical(result))
    print(json.dumps(result), flush=True)


def run(config, folder, secrets_dir, once=False):
    role, local, peer, pin, source = (
        config[k] for k in ("role", "local", "peer", "pin", "source")
    )
    private(local, peer)
    check(re.fullmatch("[a-f0-9]{64}", pin) and re.fullmatch("[a-f0-9]{32}", source))
    if role == "a":
        path = Path(config["database"])
        while True:
            try:
                with socket.create_connection(
                    (peer, PORT), timeout=5, source_address=(local, 0)
                ) as raw:
                    with tls(raw, secrets_dir, pin, False) as stream:
                        result = push(stream, path, source, folder)
                log(folder, "acknowledged", **result)
            except Exception as exc:
                log(folder, "retry_pending", failure=type(exc).__name__)
                if once:
                    raise
            if once:
                return
            time.sleep(60)
    check(role == "b")
    replica = Replica(folder, (secrets_dir / "store.key").read_bytes(), source)
    with socket.socket() as listener:
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        listener.bind((local, PORT))
        listener.listen(2)
        while True:
            raw, addr = listener.accept()
            try:
                with raw:
                    if addr[0] != peer:
                        continue
                    with tls(raw, secrets_dir, pin, True) as stream:
                        result = accept(stream, replica)
                log(folder, "verified", **result)
            except Exception as exc:
                log(folder, "rejected", failure=type(exc).__name__)
                if once:
                    raise
            if once:
                return


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "action",
        choices=["keys", "install", "bind", "run", "verify", "check-source", "status"],
    )
    parser.add_argument("--role", choices=["a", "b"])
    parser.add_argument("--db", type=Path)
    parser.add_argument("--backup", type=Path)
    parser.add_argument("--local")
    parser.add_argument("--peer")
    parser.add_argument("--pin")
    parser.add_argument("--source")
    parser.add_argument("--previous", action="store_true")
    parser.add_argument("--once", action="store_true")
    parser.add_argument("--etc", type=Path, default=Path("/etc/offy-bridge"))
    parser.add_argument("--state", type=Path, default=Path("/var/lib/offy-bridge"))
    args = parser.parse_args()
    etc, state = args.etc, args.state
    cfg = etc / "config.json"
    if args.action == "keys":
        etc.mkdir(mode=0o700)
        print("public-pin", identity(etc, args.role))
    elif args.action == "install":
        check(args.db and args.backup, "db_and_backup_required")
        print("source", activate(args.db, args.backup))
    elif args.action == "bind":
        check(not cfg.exists() and args.role and (etc / "private.pem").is_file())
        check((etc / "store.key").is_file() == (args.role == "b"))
        check(
            re.fullmatch("[a-f0-9]{64}", args.pin)
            and re.fullmatch("[a-f0-9]{32}", args.source)
        )
        private(args.local, args.peer)
        config = dict(
            role=args.role,
            local=args.local,
            peer=args.peer,
            pin=args.pin,
            source=args.source,
        )
        if args.role == "a":
            config["database"] = str(args.db.resolve(strict=True))
            snapshot(args.db, args.source)
        state.mkdir(mode=0o700, exist_ok=True)
        check(not any(state.iterdir()))
        atomic(cfg, canonical(config))
        print("bound", args.role)
    elif args.action == "status":
        print((state / "status.json").read_text())
        if last_ack(state):
            print("last_ack", last_ack(state))
    else:
        config = json.loads(cfg.read_bytes())
        if args.action == "run":
            run(config, state, etc, args.once)
        elif args.action == "verify":
            checkpoint = Replica(
                state, (etc / "store.key").read_bytes(), config["source"]
            )
            raw = checkpoint.restore(previous=args.previous)
            print("restored in memory", receipt(describe(raw, config["source"])))
        else:
            raw = snapshot(Path(config["database"]), config["source"])
            print(
                "source",
                receipt(describe(raw, config["source"])),
                "ack",
                last_ack(state),
            )


if __name__ == "__main__":
    main()
