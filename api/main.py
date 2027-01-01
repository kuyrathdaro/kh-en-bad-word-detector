"""Public API: checks the key and input, asks the model service, applies the threshold."""

import logging
import os
import secrets
import time
from collections import deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, StringConstraints

from api import admin
from api.store import HubFiles, LocalFiles, Store
from api.words import contains_word

MODEL_URL = os.getenv("MODEL_URL", "http://localhost:8001")
API_KEY = os.getenv("API_KEY", "")
THRESHOLD = float(os.getenv("THRESHOLD", "0.5"))
PAGE_CHECKS_PER_MINUTE = int(os.getenv("PAGE_CHECKS_PER_MINUTE", "60"))
# Where the pages are hosted, if not here: "https://my-site.netlify.app", comma-separated.
WEB_ORIGINS = [o.strip().rstrip("/") for o in os.getenv("WEB_ORIGINS", "").split(",") if o.strip()]
WEB_DIR = Path(__file__).parent.parent / "web" / "dist"

# app.py sets this to run the model in the same process instead of at MODEL_URL.
model_transport: httpx.AsyncBaseTransport | None = None

log = logging.getLogger("uvicorn.error")


def open_store() -> Store:
    repo = os.getenv("DATA_REPO")
    if repo:
        allow_public = os.getenv("ALLOW_PUBLIC_DATA_REPO", "").strip().lower() in ("1", "true", "yes")
        if allow_public:
            log.warning(
                "ALLOW_PUBLIC_DATA_REPO is enabled: do not save real private messages in %s", repo
            )
        return Store(HubFiles(repo, os.environ["HF_TOKEN"], allow_public=allow_public))
    log.warning("DATA_REPO is not set: admin changes stay on this machine's disk only")
    return Store(LocalFiles(Path(os.getenv("DATA_DIR", "data/private/admin"))))


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not API_KEY:
        log.warning("API_KEY is not set: /v1/check is off, only the web page works")
    app.state.store = open_store()
    app.state.page_checks = deque()
    async with httpx.AsyncClient(
        base_url=MODEL_URL, timeout=10, transport=model_transport
    ) as client:
        app.state.model_client = client
        yield


app = FastAPI(title="Khmer/English Wish Moderator", lifespan=lifespan)
# Only the pages' own address may call this from a browser. Servers are not affected.
app.add_middleware(
    CORSMiddleware,
    allow_origins=WEB_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Admin-Password"],
)


def require_key(x_api_key: Annotated[str, Header()] = "") -> None:
    if not API_KEY:
        raise HTTPException(503, "API_KEY is not set on the server")
    if not secrets.compare_digest(x_api_key.encode(), API_KEY.encode()):
        raise HTTPException(401, "Missing or wrong X-API-Key")


def limit_page(request: Request) -> None:
    """The page needs no key, so cap its total use: it must not starve real callers."""
    recent, now = request.app.state.page_checks, time.monotonic()
    while recent and now - recent[0] > 60:
        recent.popleft()
    if len(recent) >= PAGE_CHECKS_PER_MINUTE:
        raise HTTPException(429, "Too many checks, try again in a minute")
    recent.append(now)


class CheckRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class CheckResponse(BaseModel):
    score: float
    flagged: bool
    reason: Literal["word_list", "model"]
    model_version: str | None


@app.get("/health")
async def health(request: Request) -> dict:
    model_version = None
    try:
        reply = await request.app.state.model_client.get("/health", timeout=2)
        if reply.is_success:
            model_version = reply.json().get("model_version")
    except httpx.HTTPError:
        pass
    return {"status": "ok", "model_version": model_version}


@app.post("/web/check", dependencies=[Depends(limit_page)], include_in_schema=False)
@app.post("/v1/check", dependencies=[Depends(require_key)])
async def check(body: CheckRequest, request: Request) -> CheckResponse:
    state = request.app.state
    if contains_word(state.store.pattern, body.text):
        return CheckResponse(score=1.0, flagged=True, reason="word_list", model_version=None)
    try:
        reply = await state.model_client.post("/predict", json={"text": body.text})
        reply.raise_for_status()
    except httpx.HTTPError as error:
        # Log the kind of failure only, never the message being checked.
        log.error("model service failed: %s", type(error).__name__)
        raise HTTPException(503, "Model unavailable, it may still be starting") from None
    result = reply.json()
    return CheckResponse(
        score=round(result["score"], 4),
        flagged=result["score"] >= THRESHOLD,
        reason="model",
        model_version=result["model_version"],
    )


app.include_router(admin.router)

# Last, so the routes above win over files. Missing until the page is built.
if WEB_DIR.is_dir():

    @app.get("/admin", include_in_schema=False)
    @app.get("/admin/", include_in_schema=False)
    def admin_page() -> FileResponse:
        return FileResponse(WEB_DIR / "index.html")

    app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
