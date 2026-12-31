"""Text clean-up shared by training and serving, so both see the same input."""

import re
import unicodedata

# Khmer text often carries invisible break characters (such as U+200B) between
# words. Whether they are there depends on the keyboard, so drop them all.
_INVISIBLE = re.compile("[\u200b\u200c\u200d\u2060\ufeff\u00ad]")
_SPACES = re.compile(r"\s+")


def clean(text: str) -> str:
    """For XLM-R, which was trained on text with its capitals kept."""
    text = unicodedata.normalize("NFKC", text)
    text = _INVISIBLE.sub("", text)
    return _SPACES.sub(" ", text).strip()


def normalize(text: str) -> str:
    """For the baseline, which treats capitals as noise."""
    return clean(text).lower()
