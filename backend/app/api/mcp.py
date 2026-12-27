"""OAuth endpoints and the MCP server (Streamable HTTP, stateless JSON-RPC). Mounted at the root, not under /api."""
import json
import logging
from html import escape
from urllib.parse import parse_qs, urlencode

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import verify_password
from app.services import oauth_service as oauth
from app.services.mcp_tools import TOOLS, call_tool
from app.services.user_service import get_user_by_email

router = APIRouter(include_in_schema=False)
log = logging.getLogger(__name__)

PROTOCOLS = ("2025-11-25", "2025-06-18", "2025-03-26")
AUTH_PARAMS = ("client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state")


def _error(e: oauth.OAuthError) -> JSONResponse:
    return JSONResponse({"error": e.error, "error_description": e.description}, status_code=e.status)


def _ip(request: Request) -> str:
    # set by our nginx; the backend port is not published in production
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "?")


async def _form(request: Request) -> dict:
    return {k: v[0] for k, v in parse_qs((await request.body())[:10_000].decode(errors="ignore")).items()}


@router.get("/.well-known/oauth-protected-resource")
@router.get("/.well-known/oauth-protected-resource/mcp")
def protected_resource():
    return {"resource": f"{oauth.BASE_URL}/mcp", "authorization_servers": [oauth.BASE_URL],
            "bearer_methods_supported": ["header"], "scopes_supported": ["friday"]}


@router.get("/.well-known/oauth-authorization-server")
@router.get("/.well-known/oauth-authorization-server/mcp")
def authorization_server():
    base = oauth.BASE_URL
    return {"issuer": base, "authorization_endpoint": f"{base}/oauth/authorize",
            "token_endpoint": f"{base}/oauth/token", "registration_endpoint": f"{base}/oauth/register",
            "response_types_supported": ["code"], "grant_types_supported": ["authorization_code", "refresh_token"],
            "code_challenge_methods_supported": ["S256"], "token_endpoint_auth_methods_supported": ["none"],
            "scopes_supported": ["friday"]}


@router.post("/oauth/register")
async def register(request: Request, db: Session = Depends(get_db)):
    try:
        oauth.rate_limit(f"register:{_ip(request)}", 20, 3600)
        try:
            body = json.loads((await request.body())[:10_000])
            name, uris = str(body.get("client_name") or ""), list(body.get("redirect_uris") or [])
            if not all(isinstance(u, str) for u in uris):
                raise ValueError
        except (ValueError, AttributeError, TypeError):
            raise oauth.OAuthError("invalid_client_metadata", "JSON inválido")
        client = oauth.register_client(db, name, uris)
    except oauth.OAuthError as e:
        return _error(e)
    return JSONResponse({"client_id": client.id, "client_name": client.name, "redirect_uris": client.redirect_uris,
                         "grant_types": ["authorization_code", "refresh_token"], "response_types": ["code"],
                         "token_endpoint_auth_method": "none"}, status_code=201)


def _page(body: str, status: int = 200) -> HTMLResponse:
    html = f"""<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Conectar FRIDAY</title><style>
body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#0A0A0A;color:#eee;font:16px system-ui,sans-serif}}
main{{width:min(360px,90vw)}}h1{{font-size:22px}}p,li{{color:#aaa;line-height:1.5}}.e{{color:#ff6b6b}}
input,button{{box-sizing:border-box;width:100%;padding:14px;margin-top:10px;border-radius:12px;border:1px solid #333;background:#161616;color:#eee;font:inherit}}
button{{background:#fff;color:#000;font-weight:600;cursor:pointer}}</style></head><body><main>{body}</main></body></html>"""
    return HTMLResponse(html, status_code=status, headers={
        "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    })


def _consent(params: dict, client_name: str, error: str = "", status: int = 200) -> HTMLResponse:
    hidden = "".join(f'<input type="hidden" name="{k}" value="{escape(params.get(k, ""))}">' for k in AUTH_PARAMS)
    return _page(f"""<h1>Conectar con FRIDAY</h1>
<p><b>{escape(client_name)}</b> quiere acceder a tu cuenta para:</p>
<ul><li>Ver, crear y editar recordatorios, eventos, notas y listas</li><li>Ver, marcar y editar hábitos</li><li>Ver tus finanzas y editar gastos e ingresos</li>
<li>Mandar mensajes al asistente, que puede registrar gastos y más</li></ul>
<p>Autoriza solo si <b>tú</b> acabas de agregar este conector.</p>
{f'<p class="e">{escape(error)}</p>' if error else ''}
<form method="post" action="/oauth/authorize">{hidden}
<input name="email" type="email" placeholder="Correo" autocomplete="username" required>
<input name="password" type="password" placeholder="Contraseña" autocomplete="current-password" required>
<button>Autorizar</button></form>""", status)


def _validate(db: Session, p: dict):
    return oauth.check_authorization_request(
        db, p.get("client_id", ""), p.get("redirect_uri", ""), p.get("response_type", ""),
        p.get("code_challenge", ""), p.get("code_challenge_method", ""))


@router.get("/oauth/authorize")
def authorize_page(request: Request, db: Session = Depends(get_db)):
    params = dict(request.query_params)
    try:
        client = _validate(db, params)
    except oauth.OAuthError as e:
        # never redirect to an unverified address
        return _page(f"<h1>No se pudo conectar</h1><p>{escape(e.description)}</p>", e.status)
    return _consent(params, client.name)


@router.post("/oauth/authorize")
async def authorize(request: Request, db: Session = Depends(get_db)):
    form = await _form(request)
    try:
        client = _validate(db, form)
    except oauth.OAuthError as e:
        return _page(f"<h1>No se pudo conectar</h1><p>{escape(e.description)}</p>", e.status)
    email = form.get("email", "").strip()
    try:
        oauth.rate_limit(f"login-ip:{_ip(request)}", 10, 900)
        oauth.rate_limit(f"login:{email.lower()}", 10, 900)
    except oauth.OAuthError as e:
        return _consent(form, client.name, e.description, e.status)
    user = await run_in_threadpool(get_user_by_email, db, email)
    ok = user and user.is_active and await run_in_threadpool(verify_password, form.get("password", ""), user.hashed_password)
    if not ok:
        return _consent(form, client.name, "Correo o contraseña incorrectos", 401)
    code = oauth.create_code(db, user.id, client.id, form["redirect_uri"], form["code_challenge"])
    query = {"code": code}
    if form.get("state"):
        query["state"] = form["state"]
    return RedirectResponse(f"{form['redirect_uri']}?{urlencode(query)}", status_code=303)


@router.post("/oauth/token")
async def token(request: Request, db: Session = Depends(get_db)):
    form = await _form(request)
    try:
        oauth.rate_limit(f"token:{_ip(request)}", 120, 60)
        grant_type = form.get("grant_type")
        if grant_type == "authorization_code":
            data = oauth.exchange_code(db, form.get("code", ""), form.get("client_id", ""),
                                       form.get("redirect_uri", ""), form.get("code_verifier", ""))
        elif grant_type == "refresh_token":
            data = oauth.refresh(db, form.get("refresh_token", ""), form.get("client_id", ""))
        else:
            raise oauth.OAuthError("unsupported_grant_type")
    except oauth.OAuthError as e:
        return _error(e)
    return JSONResponse(data, headers={"Cache-Control": "no-store"})


def _run_tool(db: Session, user_id, name: str, args: dict) -> dict:
    try:
        result = call_tool(db, user_id, name, args)
        return {"content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}],
                "structuredContent": result, "isError": False}
    except ValueError as e:
        db.rollback()
        message = str(e)
    except Exception:
        db.rollback()
        log.exception("MCP tool %s failed", name)
        message = "Algo falló en FRIDAY"
    return {"content": [{"type": "text", "text": message}], "isError": True}


@router.post("/mcp")
async def mcp(request: Request, db: Session = Depends(get_db)):
    scheme, _, value = request.headers.get("authorization", "").partition(" ")
    user = oauth.user_for_token(db, value) if scheme.lower() == "bearer" and value else None
    if not user:
        return JSONResponse({"error": "invalid_token"}, status_code=401, headers={
            "WWW-Authenticate": f'Bearer resource_metadata="{oauth.BASE_URL}/.well-known/oauth-protected-resource"'})
    try:
        msg = json.loads((await request.body())[:60_000])
        method, msg_id = msg.get("method"), msg.get("id")
        params = msg.get("params") or {}
        if not isinstance(params, dict):
            raise ValueError
    except (ValueError, AttributeError):
        return JSONResponse({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}, 400)
    if msg_id is None or method is None:  # notifications and client responses
        return Response(status_code=202)

    if method == "initialize":
        wanted = params.get("protocolVersion")
        result = {"protocolVersion": wanted if wanted in PROTOCOLS else PROTOCOLS[0],
                  "capabilities": {"tools": {}}, "serverInfo": {"name": "FRIDAY", "version": "1.0.0"}}
    elif method == "ping":
        result = {}
    elif method == "tools/list":
        result = {"tools": TOOLS}
    elif method == "tools/call":
        args = params.get("arguments") or {}
        if not isinstance(args, dict):
            args = {}
        result = await run_in_threadpool(_run_tool, db, user.id, str(params.get("name", "")), args)
    else:
        return JSONResponse({"jsonrpc": "2.0", "id": msg_id, "error": {"code": -32601, "message": "Method not found"}})
    return JSONResponse({"jsonrpc": "2.0", "id": msg_id, "result": result})


@router.get("/mcp")
@router.delete("/mcp")
def mcp_no_stream():
    return Response(status_code=405, headers={"Allow": "POST"})
