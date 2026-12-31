#!/usr/bin/env bash
# Runs the internal model service and the public API in one container.
# If either stops, the container stops too, so the host restarts it.
uvicorn model_service.app:app --host 127.0.0.1 --port 8001 --no-access-log &
MODEL_URL=http://127.0.0.1:8001 uvicorn api.main:app --host 0.0.0.0 --port "${PORT:-7860}" &
trap 'kill $(jobs -p)' TERM INT
wait -n
kill $(jobs -p) 2>/dev/null
exit 1
