"""Internal model service: text in, score out. Only the API should call it."""

import os
from contextlib import asynccontextmanager

import joblib
from fastapi import FastAPI, Request
from pydantic import BaseModel


@asynccontextmanager
async def lifespan(app: FastAPI):
    # joblib files can run code when loaded: only load models you trained.
    app.state.model = joblib.load(os.getenv("MODEL_PATH", "artifacts/model.joblib"))
    yield


app = FastAPI(title="Model service", lifespan=lifespan)


class PredictRequest(BaseModel):
    text: str


class PredictResponse(BaseModel):
    score: float
    model_version: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/predict")
def predict(body: PredictRequest, request: Request) -> PredictResponse:
    model = request.app.state.model
    score = float(model["pipeline"].predict_proba([body.text])[0, 1])
    return PredictResponse(score=score, model_version=model["version"])
