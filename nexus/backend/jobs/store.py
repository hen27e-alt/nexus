"""SQLite-backed durable store for NEXUS-orchestrated engine jobs."""

from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from typing import Iterator
from pathlib import Path
from typing import Any
from uuid import uuid4


class JobStore:
    """Small local-first durable store; engine databases remain independent."""

    def __init__(self, path: str) -> None:
        self.path = path if path == ":memory:" else str(Path(path).expanduser().resolve())
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.path, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout = 10000")
        conn.execute("PRAGMA foreign_keys = ON")
        if self.path != ":memory:":
            conn.execute("PRAGMA journal_mode = WAL")
        return conn

    @contextmanager
    def _connection(self) -> Iterator[sqlite3.Connection]:
        conn = self._connect()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _initialize(self) -> None:
        with self._connection() as conn:
            conn.executescript("""
                CREATE TABLE IF NOT EXISTS orchestration_jobs (
                    job_id TEXT PRIMARY KEY,
                    engine_id TEXT NOT NULL,
                    job_type TEXT NOT NULL,
                    status TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    priority TEXT NOT NULL,
                    correlation_id TEXT NOT NULL,
                    idempotency_key TEXT UNIQUE,
                    engine_job_id TEXT,
                    progress INTEGER NOT NULL DEFAULT 0,
                    progress_message TEXT,
                    result_ref TEXT,
                    result_metadata_json TEXT,
                    error_code TEXT,
                    error_message TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    dispatched_at TEXT,
                    completed_at TEXT
                );
                CREATE INDEX IF NOT EXISTS idx_orchestration_jobs_status_created
                    ON orchestration_jobs(status, created_at DESC);
                CREATE INDEX IF NOT EXISTS idx_orchestration_jobs_engine_created
                    ON orchestration_jobs(engine_id, created_at DESC);
                CREATE TABLE IF NOT EXISTS orchestration_job_events (
                    event_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    job_id TEXT NOT NULL REFERENCES orchestration_jobs(job_id) ON DELETE CASCADE,
                    event_type TEXT NOT NULL,
                    from_status TEXT,
                    to_status TEXT,
                    message TEXT,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_orchestration_events_job
                    ON orchestration_job_events(job_id, event_id);
            """)

    @staticmethod
    def _decode(row: sqlite3.Row | None) -> dict[str, Any] | None:
        if row is None:
            return None
        item = dict(row)
        item["payload"] = json.loads(item.pop("payload_json"))
        raw_result = item.pop("result_metadata_json")
        item["result_metadata"] = json.loads(raw_result) if raw_result else None
        return item

    def create(
        self,
        *,
        engine_id: str,
        job_type: str,
        payload: dict[str, Any],
        priority: str,
        correlation_id: str,
        idempotency_key: str | None,
        now: str,
    ) -> tuple[dict[str, Any], bool]:
        job_id = str(uuid4())
        with self._connection() as conn:
            cursor = conn.execute(
                """INSERT OR IGNORE INTO orchestration_jobs
                   (job_id, engine_id, job_type, status, payload_json, priority,
                    correlation_id, idempotency_key, created_at, updated_at)
                   VALUES (?, ?, ?, 'awaiting_approval', ?, ?, ?, ?, ?, ?)""",
                (job_id, engine_id, job_type, json.dumps(payload, ensure_ascii=False),
                 priority, correlation_id, idempotency_key, now, now),
            )
            created = cursor.rowcount == 1
            if created:
                conn.execute(
                    """INSERT INTO orchestration_job_events
                       (job_id, event_type, from_status, to_status, message, created_at)
                       VALUES (?, 'job.created', NULL, 'awaiting_approval',
                               'Job created; explicit approval is required before dispatch.', ?)""",
                    (job_id, now),
                )
                row = conn.execute(
                    "SELECT * FROM orchestration_jobs WHERE job_id=?", (job_id,)
                ).fetchone()
            else:
                row = conn.execute(
                    "SELECT * FROM orchestration_jobs WHERE idempotency_key=?",
                    (idempotency_key,),
                ).fetchone()
        decoded = self._decode(row)
        if decoded is None:
            raise RuntimeError("Job persistence failed.")
        return decoded, created

    def claim_for_dispatch(self, job_id: str, now: str) -> dict[str, Any] | None:
        """Atomically claim an awaiting-approval job so concurrent approvals cannot double-dispatch."""
        with self._connection() as conn:
            cursor = conn.execute(
                """UPDATE orchestration_jobs SET status='dispatching', updated_at=?, dispatched_at=?
                   WHERE job_id=? AND status='awaiting_approval'""",
                (now, now, job_id),
            )
            if cursor.rowcount != 1:
                return None
            conn.execute(
                """INSERT INTO orchestration_job_events
                   (job_id, event_type, from_status, to_status, message, created_at)
                   VALUES (?, 'job.approval_granted', 'awaiting_approval', 'dispatching',
                           'Explicit approval received; dispatching to ZULA.', ?)""",
                (job_id, now),
            )
            row = conn.execute(
                "SELECT * FROM orchestration_jobs WHERE job_id=?", (job_id,)
            ).fetchone()
        return self._decode(row)

    def get(self, job_id: str) -> dict[str, Any] | None:
        with self._connection() as conn:
            row = conn.execute(
                "SELECT * FROM orchestration_jobs WHERE job_id=?", (job_id,)
            ).fetchone()
        return self._decode(row)

    def list(
        self, *, status: str | None = None, engine_id: str | None = None,
        limit: int = 50, offset: int = 0,
    ) -> dict[str, Any]:
        clauses: list[str] = []
        params: list[Any] = []
        if status:
            clauses.append("status=?")
            params.append(status)
        if engine_id:
            clauses.append("engine_id=?")
            params.append(engine_id)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with self._connection() as conn:
            total = conn.execute(
                f"SELECT COUNT(*) FROM orchestration_jobs {where}", params
            ).fetchone()[0]
            rows = conn.execute(
                f"""SELECT * FROM orchestration_jobs {where}
                    ORDER BY created_at DESC LIMIT ? OFFSET ?""",
                [*params, limit, offset],
            ).fetchall()
        return {"jobs": [self._decode(row) for row in rows], "total": total}

    def transition(
        self,
        job_id: str,
        *,
        status: str,
        now: str,
        event_type: str,
        message: str,
        engine_job_id: str | None = None,
        progress: int | None = None,
        progress_message: str | None = None,
        result_ref: str | None = None,
        result_metadata: dict[str, Any] | None = None,
        error_code: str | None = None,
        error_message: str | None = None,
        dispatched_at: str | None = None,
        completed_at: str | None = None,
    ) -> dict[str, Any] | None:
        with self._connection() as conn:
            current = conn.execute(
                "SELECT status FROM orchestration_jobs WHERE job_id=?", (job_id,)
            ).fetchone()
            if current is None:
                return None
            old_status = str(current["status"])
            conn.execute(
                """UPDATE orchestration_jobs SET
                   status=?, updated_at=?,
                   engine_job_id=COALESCE(?, engine_job_id),
                   progress=COALESCE(?, progress),
                   progress_message=COALESCE(?, progress_message),
                   result_ref=COALESCE(?, result_ref),
                   result_metadata_json=COALESCE(?, result_metadata_json),
                   error_code=?, error_message=?,
                   dispatched_at=COALESCE(?, dispatched_at),
                   completed_at=COALESCE(?, completed_at)
                   WHERE job_id=?""",
                (status, now, engine_job_id, progress, progress_message, result_ref,
                 json.dumps(result_metadata, ensure_ascii=False) if result_metadata is not None else None,
                 error_code, error_message, dispatched_at, completed_at, job_id),
            )
            conn.execute(
                """INSERT INTO orchestration_job_events
                   (job_id, event_type, from_status, to_status, message, created_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (job_id, event_type, old_status, status, message, now),
            )
            row = conn.execute(
                "SELECT * FROM orchestration_jobs WHERE job_id=?", (job_id,)
            ).fetchone()
        return self._decode(row)

    def events(self, job_id: str) -> list[dict[str, Any]]:
        with self._connection() as conn:
            rows = conn.execute(
                """SELECT event_id, event_type, from_status, to_status, message, created_at
                   FROM orchestration_job_events WHERE job_id=? ORDER BY event_id""",
                (job_id,),
            ).fetchall()
        return [dict(row) for row in rows]


_store: JobStore | None = None
_store_path: str | None = None


def get_job_store() -> JobStore:
    global _store, _store_path
    path = os.getenv("NEXUS_JOBS_DB_PATH", "./data/nexus-jobs.sqlite3")
    if _store is None or _store_path != path:
        _store = JobStore(path)
        _store_path = path
    return _store


def reset_job_store() -> None:
    """Test helper; production processes should keep one shared store instance."""
    global _store, _store_path
    _store = None
    _store_path = None
