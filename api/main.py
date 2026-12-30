"""Public API: checks the key and input, asks the model service, applies the threshold."""

import logging
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, StringConstraints

MODEL_URL = os.getenv("MODEL_URL", "http://localhost:8001")
API_KEY = os.getenv("API_KEY", "")
THRESHOLD = float(os.getenv("THRESHOLD", "0.5"))
WEB_DIR = Path(__file__).parent.parent / "web"

log = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not API_KEY:
        log.warning("API_KEY is not set: anyone who can reach this API can use it")
    async with httpx.AsyncClient(base_url=MODEL_URL, timeout=10) as client:
        app.state.model_client = client
        yield


app = FastAPI(title="Khmer/English bad word detector", lifespan=lifespan)


def require_key(x_api_key: Annotated[str, Header()] = "") -> None:
    if API_KEY and not secrets.compare_digest(x_api_key.encode(), API_KEY.encode()):
        raise HTTPException(401, "Missing or wrong X-API-Key")


class CheckRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class CheckResponse(BaseModel):
    score: float
    flagged: bool
    model_version: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/v1/check", dependencies=[Depends(require_key)])
async def check(body: CheckRequest, request: Request) -> CheckResponse:
    try:
        reply = await request.app.state.model_client.post("/predict", json={"text": body.text})
        reply.raise_for_status()
    except httpx.HTTPError as error:
        # Log the kind of failure only, never the message being checked.
        log.error("model service failed: %s", type(error).__name__)
        raise HTTPException(503, "Model service unavailable") from None
    result = reply.json()
    return CheckResponse(
        score=round(result["score"], 4),
        flagged=result["score"] >= THRESHOLD,
        model_version=result["model_version"],
    )


# Last, so the routes above win over files.
app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
