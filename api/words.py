"""The admin's word list: messages containing one of these are always flagged."""

import re

from model_service.normalize import normalize

_KHMER = re.compile("[\u1780-\u17ff]")


def compile_words(words: list[str]) -> re.Pattern | None:
    parts = []
    for word in words:
        escaped = re.escape(normalize(word))
        if _KHMER.search(word):
            # No spaces between Khmer words, so match anywhere, but not when the next
            # character is a vowel or sign that makes it a different syllable.
            parts.append(escaped + "(?![\u17b6-\u17d3\u17dd])")
        else:
            # Whole words only, so "ass" does not match "class".
            parts.append(rf"(?<!\w){escaped}(?!\w)")
    return re.compile("|".join(parts)) if parts else None


def contains_word(pattern: re.Pattern | None, text: str) -> bool:
    return bool(pattern and pattern.search(normalize(text)))
