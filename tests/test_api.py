import httpx
import pytest
from fastapi.testclient import TestClient

from api import main


@pytest.fixture
def make_client(monkeypatch):
    """A client whose model service is replaced by the given handler."""
    clients = []

    def make(handler, api_key=""):
        monkeypatch.setattr(main, "API_KEY", api_key)
        client = TestClient(main.app)
        client.__enter__()
        clients.append(client)
        main.app.state.model_client = httpx.AsyncClient(
            base_url="http://model", transport=httpx.MockTransport(handler)
        )
        return client

    yield make
    for client in clients:
        client.__exit__(None, None, None)


def scores(value):
    return lambda request: httpx.Response(200, json={"score": value, "model_version": "test"})


@pytest.mark.parametrize(("value", "flagged"), [(0.9, True), (0.5, True), (0.1, False)])
def test_flags_at_or_above_threshold(make_client, value, flagged):
    reply = make_client(scores(value)).post("/v1/check", json={"text": "hi"})
    assert reply.status_code == 200
    assert reply.json() == {"score": value, "flagged": flagged, "model_version": "test"}


@pytest.mark.parametrize("text", ["", "   ", "a" * 2001])
def test_rejects_empty_or_too_long_text(make_client, text):
    assert make_client(scores(0.1)).post("/v1/check", json={"text": text}).status_code == 422


def test_requires_the_key_when_one_is_set(make_client):
    client = make_client(scores(0.1), api_key="right")
    body = {"text": "hi"}
    assert client.post("/v1/check", json=body).status_code == 401
    assert client.post("/v1/check", json=body, headers={"X-API-Key": "wrong"}).status_code == 401
    assert client.post("/v1/check", json=body, headers={"X-API-Key": "right"}).status_code == 200


def test_model_failure_becomes_503(make_client):
    client = make_client(lambda request: httpx.Response(500))
    assert client.post("/v1/check", json={"text": "hi"}).status_code == 503


def test_serves_the_web_page(make_client):
    reply = make_client(scores(0.1)).get("/")
    assert reply.status_code == 200
    assert "Bad word detector" in reply.text
