from types import SimpleNamespace
from urllib.parse import quote

import httpx
import pytest
from fastapi.testclient import TestClient
from huggingface_hub.errors import EntryNotFoundError

from api import admin, main, store
from api.words import compile_words, contains_word

PASSWORD = "ពាក្យសម្ងាត់ secret 100%"


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "API_KEY", "key")
    monkeypatch.setattr(admin, "ADMIN_PASSWORD", PASSWORD)
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    monkeypatch.delenv("DATA_REPO", raising=False)
    with TestClient(main.app) as test_client:
        main.app.state.model_client = httpx.AsyncClient(
            base_url="http://model",
            transport=httpx.MockTransport(
                lambda request: httpx.Response(200, json={"score": 0.1, "model_version": "test"})
            ),
        )
        yield test_client


def auth(password=PASSWORD):
    return {"X-Admin-Password": quote(password)}


def check(client, text):
    return client.post("/v1/check", json={"text": text}, headers={"X-API-Key": "key"}).json()


@pytest.mark.parametrize(
    ("word", "text", "expected"),
    [
        ("ass", "what an ASS!", True),
        ("ass", "see you in class", False),
        ("shut up", "please shut   up now", True),
        ("ល្ងង់", "ឯងល្ងង់ណាស់", True),
        ("ល្ងង់", "ឯងល្ង\u200bង់ណាស់", True),
        ("កា", "ការងារ", True),
        ("ក", "កាហ្វេ", False),
        ("a.b", "axb", False),
    ],
)
def test_word_matching(word, text, expected):
    assert contains_word(compile_words([word]), text) is expected


def test_no_words_match_nothing():
    assert not contains_word(compile_words([]), "anything")


@pytest.mark.parametrize("path", ["data", "examples.csv"])
def test_admin_needs_the_password(client, path):
    assert client.get(f"/admin/api/{path}").status_code == 401
    assert client.get(f"/admin/api/{path}", headers=auth("wrong")).status_code == 401
    assert client.get(f"/admin/api/{path}", headers=auth()).status_code == 200


def test_changes_need_the_password(client):
    assert client.post("/admin/api/words", json={"word": "x"}).status_code == 401
    assert client.post("/admin/api/words/remove", json={"value": "x"}).status_code == 401
    example = {"text": "x", "lang": "en", "label": 1}
    assert client.post("/admin/api/examples", json=example).status_code == 401


@pytest.mark.parametrize("password", ["", "short"])
def test_admin_is_off_without_a_strong_password(client, monkeypatch, password):
    monkeypatch.setattr(admin, "ADMIN_PASSWORD", password)
    assert client.get("/admin/api/data", headers=auth(password)).status_code == 503


def test_added_word_flags_at_once_until_removed(client):
    assert not check(client, "អាល្ងង់")["flagged"]
    reply = client.post("/admin/api/words", json={"word": " ល្ងង់ "}, headers=auth())
    assert reply.json()["words"] == ["ល្ងង់"]
    assert check(client, "អាល្ងង់") == {
        "score": 1.0,
        "flagged": True,
        "reason": "word_list",
        "model_version": None,
    }
    again = client.post("/admin/api/words", json={"word": "ល្ងង់"}, headers=auth())
    assert again.status_code == 409
    client.post("/admin/api/words/remove", json={"value": "ល្ងង់"}, headers=auth())
    assert not check(client, "អាល្ងង់")["flagged"]


def test_invisible_only_word_is_refused(client):
    # It would become an empty pattern, which flags every message.
    reply = client.post("/admin/api/words", json={"word": "\u200b"}, headers=auth())
    assert reply.status_code == 422


def test_examples_survive_a_restart_and_match_the_training_format(client, tmp_path):
    for text, label in [('say "hi", ok', 0), ("line one\nline two", 1)]:
        body = {"text": text, "lang": "en", "label": label}
        assert client.post("/admin/api/examples", json=body, headers=auth()).status_code == 200
    reopened = store.Store(store.LocalFiles(tmp_path))
    assert reopened.rows("examples") == [
        {"text": 'say "hi", ok', "lang": "en", "label": "0"},
        {"text": "line one line two", "lang": "en", "label": "1"},
    ]
    downloaded = client.get("/admin/api/examples.csv", headers=auth()).text
    assert downloaded.splitlines()[0] == "text,lang,label"


class FakeHub:
    """Stands in for huggingface_hub, which cannot be reached in tests."""

    def __init__(self, folder, private=True):
        self.folder, self.private, self.down = folder, private, False

    def install(self, monkeypatch):
        monkeypatch.setattr(store, "HfApi", lambda token: self)
        monkeypatch.setattr(store, "hf_hub_download", self.download)

    def dataset_info(self, repo):
        return SimpleNamespace(private=self.private)

    def download(self, repo, name, repo_type, token):
        assert repo_type == "dataset"
        if not (self.folder / name).exists():
            raise EntryNotFoundError("missing")
        return str(self.folder / name)

    def upload_file(self, *, path_or_fileobj, path_in_repo, repo_id, repo_type, commit_message):
        assert repo_type == "dataset"
        if self.down:
            raise OSError("down")
        (self.folder / path_in_repo).write_bytes(path_or_fileobj)


def test_hub_storage_survives_a_restart(monkeypatch, tmp_path):
    FakeHub(tmp_path).install(monkeypatch)
    store.Store(store.HubFiles("me/data", "token")).add("words", {"word": "ល្ងង់"})
    assert store.Store(store.HubFiles("me/data", "token")).rows("words") == [{"word": "ល្ងង់"}]


def test_hub_storage_refuses_a_public_dataset(monkeypatch, tmp_path):
    FakeHub(tmp_path, private=False).install(monkeypatch)
    with pytest.raises(RuntimeError, match="public"):
        store.HubFiles("me/data", "token")


def test_hub_storage_allows_public_dataset_when_opted_in(monkeypatch, tmp_path):
    FakeHub(tmp_path, private=False).install(monkeypatch)
    store.Store(store.HubFiles("me/data", "token", allow_public=True)).add("words", {"word": "ល្ងង់"})
    monkeypatch.setenv("DATA_REPO", "me/data")
    monkeypatch.setenv("HF_TOKEN", "token")
    monkeypatch.setenv("ALLOW_PUBLIC_DATA_REPO", "true")
    assert main.open_store().rows("words") == [{"word": "ល្ងង់"}]


def test_failed_save_is_reported_and_changes_nothing(client, monkeypatch, tmp_path):
    hub = FakeHub(tmp_path)
    hub.install(monkeypatch)
    main.app.state.store = store.Store(store.HubFiles("me/data", "token"))
    hub.down = True
    reply = client.post("/admin/api/words", json={"word": "ល្ងង់"}, headers=auth())
    assert reply.status_code == 502
    assert client.get("/admin/api/data", headers=auth()).json()["words"] == []


def test_model_metrics_requires_admin_and_returns_metrics(client):
    assert client.get("/admin/api/model-metrics").status_code == 401

    sample = {
        "model_version": "kuyrathdaro/xlmr-kh-en-wish-moderator@main",
        "metrics": {
            "trained_on": 520,
            "epochs": 10,
            "best_epoch": 3,
            "xlmr_train": {"km": {"n": 180, "accuracy": 0.98, "precision": 0.97, "recall": 0.99, "f1": 0.98}},
            "xlmr_after": {"km": {"n": 40, "accuracy": 0.95, "precision": 0.95, "recall": 0.95, "f1": 0.95}},
        },
    }
    main.app.state.model_client = httpx.AsyncClient(
        base_url="http://model",
        transport=httpx.MockTransport(lambda req: httpx.Response(200, json=sample)),
    )
    reply = client.get("/admin/api/model-metrics", headers=auth())
    assert reply.status_code == 200
    assert reply.json() == sample

    def fail(req):
        raise httpx.ConnectError("offline", request=req)

    main.app.state.model_client = httpx.AsyncClient(
        base_url="http://model",
        transport=httpx.MockTransport(fail),
    )
    fallback = client.get("/admin/api/model-metrics", headers=auth())
    assert fallback.status_code == 200
    assert fallback.json() == {"model_version": None, "metrics": None}

