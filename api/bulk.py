"""Turning a pasted list or a CSV file into rows for the store."""

import csv
import io
from dataclasses import dataclass, field
from typing import Literal, get_args

from model_service.normalize import clean, normalize

# km-latn is Khmer typed in Latin letters.
Lang = Literal["en", "km", "km-latn"]
MAX_WORD, MAX_TEXT, MAX_ROWS = 100, 2000, 5000
COLUMNS = ["text", "lang", "label"]


class BadFile(Exception):
    """The whole file is unusable; the message is shown to the admin."""


@dataclass
class Parsed:
    rows: list[dict] = field(default_factory=list)
    blank: int = 0
    # Line or spreadsheet row numbers, counted from 1, that could not be used.
    invalid: list[int] = field(default_factory=list)


def word_row(word: str) -> dict:
    return {"word": normalize(word)}


def example_row(text: str, lang: str, label: int | str) -> dict:
    return {"text": clean(text), "lang": lang, "label": str(label)}


def _parse_lines(lines: str, limit: int, make_row) -> Parsed:
    parsed = Parsed()
    for number, line in enumerate(lines.splitlines(), start=1):
        text = clean(line)
        if not text:
            parsed.blank += 1
        elif len(text) > limit or len(parsed.rows) >= MAX_ROWS:
            parsed.invalid.append(number)
        else:
            parsed.rows.append(make_row(text))
    return parsed


def parse_words(lines: str) -> Parsed:
    return _parse_lines(lines, MAX_WORD, word_row)


def parse_examples(lines: str, lang: str, label: int) -> Parsed:
    return _parse_lines(lines, MAX_TEXT, lambda text: example_row(text, lang, label))


def parse_csv(content: str) -> Parsed:
    if "\ufffd" in content:
        raise BadFile('The file is not UTF-8. In Excel, save it as "CSV UTF-8"')
    try:
        table = list(csv.reader(io.StringIO(content.removeprefix("\ufeff"), newline="")))
    except csv.Error:
        raise BadFile("The file is not a valid CSV") from None
    header = [name.strip().lower() for name in table[0]] if table else []
    if sorted(header) != sorted(COLUMNS):
        raise BadFile("The first row must be: text,lang,label")

    parsed = Parsed()
    for number, cells in enumerate(table[1:], start=2):
        if not any(clean(cell) for cell in cells):
            parsed.blank += 1
            continue
        # A comma inside unquoted text makes an extra cell, so the row cannot be trusted.
        row = dict(zip(header, cells)) if len(cells) == len(header) else {}
        text = clean(row.get("text", ""))
        lang, label = row.get("lang", "").strip().lower(), row.get("label", "").strip()
        usable = text and len(text) <= MAX_TEXT and lang in get_args(Lang) and label in ("0", "1")
        if usable and len(parsed.rows) < MAX_ROWS:
            parsed.rows.append(example_row(text, lang, label))
        else:
            parsed.invalid.append(number)
    return parsed
