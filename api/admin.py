"""Admin routes. The password is sent with every request, so there is no session to steal."""

import logging
import os
import secrets
from typing import Annotated, Literal
from urllib.parse import unquote

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import AfterValidator, BaseModel, StringConstraints

from api.store import AlreadyExists, Store
from model_service.normalize import clean

ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
MIN_PASSWORD = 12

log = logging.getLogger("uvicorn.error")


# Not the Authorization header: Hugging Face reads that one as a Hugging Face token.
def require_admin(x_admin_password: Annotated[str, Header()] = "") -> None:
    # A short password could be guessed by trying many, so it counts as unset.
    if len(ADMIN_PASSWORD) < MIN_PASSWORD:
        raise HTTPException(503, f"Set ADMIN_PASSWORD to at least {MIN_PASSWORD} characters")
    # The page percent-encodes the password, because headers only carry Latin text.
    given = unquote(x_admin_password)
    if not secrets.compare_digest(given.encode(), ADMIN_PASSWORD.encode()):
        raise HTTPException(401, "Wrong password")


def visible(text: str) -> str:
    text = clean(text)
    if not text:
        raise ValueError("empty text")
    return text


Word = Annotated[str, StringConstraints(max_length=100), AfterValidator(visible)]
Text = Annotated[str, StringConstraints(max_length=2000), AfterValidator(visible)]


class NewWord(BaseModel):
    word: Word


class NewExample(BaseModel):
    text: Text
    lang: Literal["en", "km"]
    label: Literal[0, 1]


class Remove(BaseModel):
    value: str


router = APIRouter(prefix="/admin/api", dependencies=[Depends(require_admin)])


def get_store(request: Request) -> Store:
    return request.app.state.store


StoreDep = Annotated[Store, Depends(get_store)]


def saving(action, *args):
    try:
        return action(*args)
    except AlreadyExists:
        raise HTTPException(409, "Already in the list") from None
    except Exception as error:
        log.error("saving failed: %s", type(error).__name__)
        raise HTTPException(502, "Not saved: storage is unavailable") from None


def everything(store: Store) -> dict:
    return {
        "permanent": store.permanent,
        "words": [r["word"] for r in store.rows("words")],
        "examples": [{**r, "label": int(r["label"])} for r in store.rows("examples")],
    }


@router.get("/data")
def data(store: StoreDep) -> dict:
    return everything(store)


@router.post("/words")
def add_word(body: NewWord, store: StoreDep) -> dict:
    saving(store.add_word, body.word)
    return everything(store)


@router.post("/examples")
def add_example(body: NewExample, store: StoreDep) -> dict:
    saving(store.add_example, body.text, body.lang, body.label)
    return everything(store)


@router.post("/{name}/remove")
def remove(name: Literal["words", "examples"], body: Remove, store: StoreDep) -> dict:
    if not saving(store.remove, name, body.value):
        raise HTTPException(404, "Not in the list")
    return everything(store)


@router.get("/examples.csv")
def download_examples(store: StoreDep) -> Response:
    return Response(store.to_csv("examples"), media_type="text/csv; charset=utf-8")
