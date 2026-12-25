"""
NEXUS ServiceManager — starts LEONIDAS, ALPHA and ZULA as internal
sub-processes on random loopback ports. The user only ever sees port 7700.

Usage:
    settings.leonidas_app_dir = "C:\\Users\\Admin\\leonidas"
    settings.alpha_app_dir    = "C:\\Users\\Admin\\alpha"
    settings.zula_app_dir     = "C:\\Users\\Admin\\zula"
"""
from __future__ import annotations

import asyncio
import logging
import os
import socket
import sys
from pathlib import Path
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Live URL registry — updated after each service becomes ready.
# Clients call get_live_url(name) BEFORE reading cached Settings.
# ---------------------------------------------------------------------------
_live_urls: dict[str, str] = {}


def get_live_url(name: str) -> Optional[str]:
    return _live_urls.get(name)


def _set_live_url(name: str, url: str) -> None:
    _live_urls[name] = url
    logger.info("[ServiceManager] %s live at %s", name, url)


# ---------------------------------------------------------------------------
# Port allocation
# ---------------------------------------------------------------------------
def _find_free_port(start: int = 17700, count: int = 100) -> int:
    for port in range(start, start + count):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError(f"No free port in {start}–{start + count - 1}")


# ---------------------------------------------------------------------------
# Single managed process
# ---------------------------------------------------------------------------
class ManagedService:
    def __init__(self, name: str):
        self.name = name
        self.port: Optional[int] = None
        self._proc: Optional[asyncio.subprocess.Process] = None

    @property
    def running(self) -> bool:
        return self._proc is not None and self._proc.returncode is None

    async def start_python_uvicorn(
        self,
        module_app: str,
        cwd: str,
        start_port: int = 17700,
        extra_env: Optional[dict] = None,
    ) -> int:
        self.port = _find_free_port(start_port)
        env = {**os.environ, **(extra_env or {})}
        cmd = [
            sys.executable, "-m", "uvicorn", module_app,
            "--host", "127.0.0.1",
            "--port", str(self.port),
            "--log-level", "warning",
        ]
        self._proc = await asyncio.create_subprocess_exec(
            *cmd, cwd=cwd, env=env,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        logger.info("[%s] uvicorn %s → port %d (pid %d)",
                    self.name, module_app, self.port, self._proc.pid)
        await self._wait_ready(self.port)
        return self.port

    async def start_node(
        self,
        script_path: str,
        cwd: str,
        start_port: int = 17800,
        extra_env: Optional[dict] = None,
    ) -> int:
        self.port = _find_free_port(start_port)
        env = {
            **os.environ,
            "API_HOST": "127.0.0.1",
            "API_PORT": str(self.port),
            **(extra_env or {}),
        }
        self._proc = await asyncio.create_subprocess_exec(
            "node", script_path, cwd=cwd, env=env,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        logger.info("[%s] node %s → port %d (pid %d)",
                    self.name, script_path, self.port, self._proc.pid)
        await self._wait_ready(self.port)
        return self.port

    async def _wait_ready(self, port: int, timeout: float = 25.0, interval: float = 0.5) -> None:
        url = f"http://127.0.0.1:{port}/health"
        loop = asyncio.get_event_loop()
        deadline = loop.time() + timeout
        while loop.time() < deadline:
            if self._proc is not None and self._proc.returncode is not None:
                raise RuntimeError(
                    f"[{self.name}] process exited early (rc={self._proc.returncode})"
                )
            try:
                async with httpx.AsyncClient(timeout=1.0) as c:
                    r = await c.get(url)
                    if r.status_code < 500:
                        logger.info("[%s] ready on port %d", self.name, port)
                        return
            except (httpx.ConnectError, httpx.TimeoutException):
                pass
            await asyncio.sleep(interval)
        logger.warning("[%s] did not become ready in %.0fs — continuing", self.name, timeout)

    async def stop(self) -> None:
        if self._proc and self._proc.returncode is None:
            logger.info("[%s] terminating pid %d", self.name, self._proc.pid)
            self._proc.terminate()
            try:
                await asyncio.wait_for(self._proc.wait(), timeout=5.0)
            except asyncio.TimeoutError:
                self._proc.kill()


# ---------------------------------------------------------------------------
# ServiceManager
# ---------------------------------------------------------------------------
class ServiceManager:
    def __init__(self):
        self.leonidas = ManagedService("LEONIDAS")
        self.alpha = ManagedService("ALPHA")
        self.zula = ManagedService("ZULA")

    async def start_all(self, settings) -> None:
        tasks = []
        if getattr(settings, "leonidas_app_dir", "") and Path(settings.leonidas_app_dir).exists():
            tasks.append(self._start_leonidas(Path(settings.leonidas_app_dir), settings))
        elif getattr(settings, "leonidas_app_dir", ""):
            logger.warning("[ServiceManager] LEONIDAS_APP_DIR=%s not found", settings.leonidas_app_dir)

        if getattr(settings, "alpha_app_dir", "") and Path(settings.alpha_app_dir).exists():
            tasks.append(self._start_alpha(Path(settings.alpha_app_dir), settings))
        elif getattr(settings, "alpha_app_dir", ""):
            logger.warning("[ServiceManager] ALPHA_APP_DIR=%s not found", settings.alpha_app_dir)

        if getattr(settings, "zula_app_dir", "") and Path(settings.zula_app_dir).exists():
            tasks.append(self._start_zula(Path(settings.zula_app_dir), settings))
        elif getattr(settings, "zula_app_dir", ""):
            logger.warning("[ServiceManager] ZULA_APP_DIR=%s not found", settings.zula_app_dir)

        if not tasks:
            logger.info("[ServiceManager] No app dirs configured — engines use external URLs.")
            return

        results = await asyncio.gather(*tasks, return_exceptions=True)
        for r in results:
            if isinstance(r, Exception):
                logger.error("[ServiceManager] startup error: %s", r)

    async def _start_leonidas(self, leo_dir: Path, settings) -> None:
        try:
            port = await self.leonidas.start_python_uvicorn(
                module_app="leonidas.api.app:app",
                cwd=str(leo_dir),
                start_port=17700,
            )
            _set_live_url("leonidas", f"http://127.0.0.1:{port}")
        except Exception as exc:
            logger.error("[ServiceManager] LEONIDAS failed: %s", exc)

    async def _start_alpha(self, alpha_dir: Path, settings) -> None:
        token = getattr(settings, "alpha_api_token", "")
        extra = {"ALPHA_API_TOKEN": token} if token else {}
        try:
            port = await self.alpha.start_python_uvicorn(
                module_app="alpha_engine.main:app",
                cwd=str(alpha_dir),
                start_port=17750,
                extra_env=extra,
            )
            _set_live_url("alpha", f"http://127.0.0.1:{port}")
        except Exception as exc:
            logger.error("[ServiceManager] ALPHA failed: %s", exc)

    async def _start_zula(self, zula_dir: Path, settings) -> None:
        server_js = zula_dir / "apps" / "api" / "dist" / "server.js"
        if not server_js.exists():
            logger.warning(
                "[ServiceManager] ZULA server.js not found at %s — run: pnpm build", server_js
            )
            return
        token = getattr(settings, "zula_engine_token", "")
        extra = {"ZULA_API_SECRET": token} if token else {}
        try:
            port = await self.zula.start_node(
                script_path=str(server_js),
                cwd=str(zula_dir / "apps" / "api"),
                start_port=17800,
                extra_env=extra,
            )
            _set_live_url("zula", f"http://127.0.0.1:{port}")
        except Exception as exc:
            logger.error("[ServiceManager] ZULA failed: %s", exc)

    async def stop_all(self) -> None:
        await asyncio.gather(
            self.leonidas.stop(),
            self.alpha.stop(),
            self.zula.stop(),
            return_exceptions=True,
        )


# ---------------------------------------------------------------------------
# Singleton
# ---------------------------------------------------------------------------
_manager: Optional[ServiceManager] = None


def get_manager() -> Optional[ServiceManager]:
    return _manager


def init_manager() -> ServiceManager:
    global _manager
    _manager = ServiceManager()
    return _manager
