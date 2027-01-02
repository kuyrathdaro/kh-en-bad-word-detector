"""Where admin changes are kept: words.csv and examples.csv.

Free hosts lose files on their own disk at each restart, so in production these live
in a private Hugging Face dataset. A local folder is used when none is configured.
"""

import csv
import hashlib
import io
import secrets
import threading
from datetime import UTC, datetime
from pathlib import Path

from huggingface_hub import HfApi, hf_hub_download
from huggingface_hub.errors import EntryNotFoundError

from api.words import compile_words
from model_service.normalize import normalize

FIELDS = {
    "words": ["word"],
    "examples": ["text", "lang", "label"],
    "api_keys": ["id", "name", "prefix", "key_hash", "created_at"],
}


class LocalFiles:
    permanent = False

    def __init__(self, folder: Path):
        self.folder = folder

    def read(self, name: str) -> str | None:
        path = self.folder / name
        return path.read_text(encoding="utf-8") if path.exists() else None

    def write(self, name: str, content: str) -> None:
        self.folder.mkdir(parents=True, exist_ok=True)
        (self.folder / name).write_text(content, encoding="utf-8")


class HubFiles:
    permanent = True

    def __init__(self, repo: str, token: str, *, allow_public: bool = False):
        self.repo, self.token = repo, token
        self.api = HfApi(token=token)
        if not allow_public and not self.api.dataset_info(repo).private:
            raise RuntimeError(
                f"{repo} is public: make it private, or set ALLOW_PUBLIC_DATA_REPO=true if it holds only public data"
            )

    def read(self, name: str) -> str | None:
        try:
            path = hf_hub_download(self.repo, name, repo_type="dataset", token=self.token)
        except EntryNotFoundError:
            return None
        return Path(path).read_text(encoding="utf-8")

    def write(self, name: str, content: str) -> None:
        self.api.upload_file(
            path_or_fileobj=content.encode(),
            path_in_repo=name,
            repo_id=self.repo,
            repo_type="dataset",
            commit_message=f"Update {name}",
        )


class AlreadyExists(Exception):
    pass


class Store:
    def __init__(self, files):
        self.files = files
        self.permanent = files.permanent
        self._lock = threading.Lock()
        self._rows = {name: self._load(name) for name in FIELDS}
        self._refresh()

    def _load(self, name: str) -> list[dict]:
        content = self.files.read(f"{name}.csv")
        return list(csv.DictReader(io.StringIO(content, newline=""))) if content else []

    def _refresh(self) -> None:
        self.pattern = compile_words([r["word"] for r in self._rows["words"]])
        self._key_hashes = tuple(
            r["key_hash"] for r in self._rows["api_keys"] if r.get("key_hash")
        )

    def to_csv(self, name: str, rows: list[dict] | None = None) -> str:
        out = io.StringIO(newline="")
        writer = csv.DictWriter(out, FIELDS[name], lineterminator="\n")
        writer.writeheader()
        writer.writerows(self._rows[name] if rows is None else rows)
        return out.getvalue()

    def rows(self, name: str) -> list[dict]:
        return list(self._rows[name])

    def _save(self, name: str, rows: list[dict]) -> None:
        # Save first: if that fails, memory still matches what is stored.
        self.files.write(f"{name}.csv", self.to_csv(name, rows))
        self._rows[name] = rows
        self._refresh()

    def add_many(self, name: str, rows: list[dict]) -> int:
        """Add the rows not there yet, in one save. Returns how many were added."""
        key = FIELDS[name][0]
        with self._lock:
            seen = {normalize(r[key]) for r in self._rows[name]}
            new = []
            for row in rows:
                if normalize(row[key]) not in seen:
                    seen.add(normalize(row[key]))
                    new.append(row)
            if new:
                self._save(name, [*self._rows[name], *new])
            return len(new)

    def add(self, name: str, row: dict) -> None:
        if not self.add_many(name, [row]):
            raise AlreadyExists

    def remove(self, name: str, value: str) -> bool:
        key = FIELDS[name][0]
        with self._lock:
            kept = [r for r in self._rows[name] if r[key] != value]
            if len(kept) == len(self._rows[name]):
                return False
            self._save(name, kept)
            return True

    def has_api_keys(self) -> bool:
        return bool(self._key_hashes)

    def verify_api_key(self, raw_key: str) -> bool:
        if not raw_key or not self._key_hashes:
            return False
        digest = hashlib.sha256(raw_key.encode()).hexdigest()
        return any(secrets.compare_digest(digest, saved) for saved in self._key_hashes)

    def list_api_keys(self) -> list[dict]:
        return [
            {
                "id": r["id"],
                "name": r["name"],
                "prefix": r["prefix"],
                "created_at": r["created_at"],
            }
            for r in self._rows["api_keys"]
        ]

    def create_api_key(self, name: str) -> tuple[str, dict]:
        raw_key = f"wm_{secrets.token_urlsafe(32)}"
        row = {
            "id": secrets.token_hex(6),
            "name": name,
            "prefix": f"{raw_key[:10]}…",
            "key_hash": hashlib.sha256(raw_key.encode()).hexdigest(),
            "created_at": datetime.now(UTC).strftime("%Y-%m-%d"),
        }
        with self._lock:
            self._save("api_keys", [*self._rows["api_keys"], row])
        public = {k: row[k] for k in ("id", "name", "prefix", "created_at")}
        return raw_key, public

    def revoke_api_key(self, key_id: str) -> bool:
        return self.remove("api_keys", key_id)
