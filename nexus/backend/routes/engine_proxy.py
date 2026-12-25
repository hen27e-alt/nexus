"""
Transparent reverse proxy for NEXUS-managed engines.

Routes  (no NEXUS auth required — each engine enforces its own auth):
  * → /leonidas/{path}  →  internal LEONIDAS port
  * → /alpha/{path}     →  internal ALPHA port
  * → /zula/{path}      →  internal ZULA port

Falls back to the config base URL when ServiceManager hasn't started
the engine (manual external launch on its original port).
"""
from __future__ import annotations

import logging

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response

from nexus.backend.config import get_settings
from nexus.backend.services.manager import get_live_url

logger = logging.getLogger(__name__)
router = APIRouter(tags=["engine-proxy"])

_PROXY_TIMEOUT = 60.0
_DROP_HEADERS = {"host", "content-length", "transfer-encoding", "connection"}
_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"]


def _resolve_base(service: str) -> str:
    """Return the best-known base URL for a service."""
    live = get_live_url(service)
    if live:
        return live
    s = get_settings()
    fallback = {
        "leonidas": s.leonidas_base_url,
        "alpha": s.alpha_base_url,
        "zula": s.zula_base_url,
    }
    url = fallback.get(service, "")
    if not url:
        raise HTTPException(status_code=503, detail=f"{service} is not configured.")
    return url


async def _proxy(request: Request, service: str, path: str) -> Response:
    base = _resolve_base(service)
    target = f"{base.rstrip('/')}/{path}" if path else base
    if request.url.query:
        target = f"{target}?{request.url.query}"

    headers = {k: v for k, v in request.headers.items() if k.lower() not in _DROP_HEADERS}
    body = await request.body()

    try:
        async with httpx.AsyncClient(timeout=_PROXY_TIMEOUT) as client:
            resp = await client.request(
                method=request.method,
                url=target,
                headers=headers,
                content=body,
            )
        resp_headers = {
            k: v for k, v in resp.headers.items()
            if k.lower() not in {"transfer-encoding", "connection"}
        }
        return Response(
            content=resp.content,
            status_code=resp.status_code,
            headers=resp_headers,
            media_type=resp.headers.get("content-type"),
        )
    except (httpx.ConnectError, httpx.TimeoutException) as exc:
        logger.warning("[engine-proxy] %s unreachable: %s", service, exc)
        html = f"""<!doctype html><html lang="he" dir="rtl">
<head><meta charset="utf-8"><title>{service.upper()} — לא פעיל</title>
<style>body{{font-family:system-ui,sans-serif;background:#0c0f16;color:#aab4c4;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;flex-direction:column;gap:16px}}
h1{{color:#fff;font-size:22px;margin:0}}.icon{{font-size:52px}}.hint{{font-size:13px;color:#647084;text-align:center;max-width:340px;line-height:1.6}}
.cmd{{background:#111720;border:1px solid #274454;border-radius:10px;padding:12px 18px;font-family:monospace;font-size:12px;color:#9cecff;margin-top:4px}}</style>
</head><body>
<div class="icon">⚡</div>
<h1>{service.upper()} לא מחובר</h1>
<p class="hint">המנוע לא רץ כרגע. הפעל אותו ואז רענן.</p>
<div class="cmd">cd C:\\Users\\Admin\\{service}<br>{"pnpm --filter @zula/api start" if service=="zula" else "uvicorn " + service + "_engine.main:app --reload"}</div>
</body></html>"""
        from fastapi.responses import HTMLResponse
        return HTMLResponse(content=html, status_code=503)


@router.api_route("/leonidas", methods=_METHODS, include_in_schema=False)
async def leonidas_proxy_root(request: Request):
    return await _proxy(request, "leonidas", "")

@router.api_route("/leonidas/{path:path}", methods=_METHODS, include_in_schema=False)
async def leonidas_proxy(request: Request, path: str):
    return await _proxy(request, "leonidas", path)


@router.api_route("/alpha", methods=_METHODS, include_in_schema=False)
async def alpha_proxy_root(request: Request):
    return await _proxy(request, "alpha", "")

@router.api_route("/alpha/{path:path}", methods=_METHODS, include_in_schema=False)
async def alpha_proxy(request: Request, path: str):
    return await _proxy(request, "alpha", path)


@router.api_route("/zula", methods=_METHODS, include_in_schema=False)
async def zula_proxy_root(request: Request):
    return await _proxy(request, "zula", "")

@router.api_route("/zula/{path:path}", methods=_METHODS, include_in_schema=False)
async def zula_proxy(request: Request, path: str):
    return await _proxy(request, "zula", path)
