"""Build normalized, attributed BYM books from ANJC's published chapter pages."""

import argparse
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import time
from urllib.request import urlopen

BASE = "https://www.bibledeyehoshouahamashiah.org/content/texts/BYM/"
CREDIT = "Bible de Yéhoshoua ha Mashiah, ANJC Production"
BOOKS = """genesis exodus leviticus numbers deuteronomy joshua judges samuel1 samuel2
kings1 kings2 isaiah jeremiah ezekiel hosea joel amos obadiah jonah micah nahum
habakkuk zephaniah haggai zechariah malachi psalms proverbs job songofsolomon
ruth lamentations ecclesiastes esther daniel ezra nehemiah chronicles1 chronicles2
matthew mark luke john acts james galatians thessalonians1 thessalonians2
corinthians1 corinthians2 romans ephesians philippians colossians philemon
timothy1 titus peter1 peter2 timothy2 jude hebrews john1 john2 john3 revelation""".split()
CODES = """GN EX LV NU DT JS JG S1 S2 K1 K2 IS JR EK HS JL AM OB JH MC NM HK ZP HG ZC ML
PS PR JB SS RT LM EC ET DN ER NH R1 R2 MT MK LK JN AC JM GL H1 H2 C1 C2 RM EP PP CL PM
T1 TT P1 P2 T2 JD HB J1 J2 J3 RV""".split()


class Verses(HTMLParser):
    def __init__(self, section):
        super().__init__()
        self.section = section
        self.parts = {}
        self.current = None
        self.spans = []

    def handle_starttag(self, tag, attrs):
        if tag == "br" and self.current:
            self.parts[self.current].append(" ")
        if tag != "span":
            return
        self.spans.append(self.current)
        attr = dict(attrs)
        classes = attr.get("class", "").split()
        if "note" in classes or "v-num" in classes:
            self.current = None
        if "v" in classes:
            match = re.fullmatch(self.section + r"_(\d+)", attr["data-id"])
            if not match:
                raise ValueError((self.section, attr["data-id"]))
            self.current = int(match[1])
            self.parts.setdefault(self.current, [])

    def handle_endtag(self, tag):
        if tag == "span" and self.spans:
            self.current = self.spans.pop()

    def handle_data(self, data):
        if self.current:
            self.parts[self.current].append(data)

    def verses(self):
        rows = [{"verse": n, "bym": " ".join("".join(parts).split())}
                for n, parts in self.parts.items()]
        if not rows or any(not row["bym"] for row in rows):
            raise ValueError(f"Missing verse text in {self.section}")
        return rows


def cached(root, name):
    path = root / name
    if not path.exists():
        time.sleep(1)
        with urlopen(BASE + name, timeout=30) as response:
            payload = response.read()
        if name.endswith(".html") and f'data-id="{path.stem}"'.encode() not in payload:
            raise ValueError(f"Invalid page for {name}")
        path.write_bytes(payload)
    return path.read_text(encoding="utf-8")


def main(cache, output):
    cache.mkdir(parents=True, exist_ok=True)
    info = json.loads(cached(cache, "info.json"))
    if info["divisions"] != CODES or len(info["sections"]) != 1189:
        raise ValueError("Review changed ANJC book order or chapter coverage")
    books = []
    for code, book, name in zip(CODES, BOOKS, info["divisionNames"], strict=True):
        chapters = []
        for section in info["sections"]:
            if not re.fullmatch(code + r"\d+", section):
                continue
            number = int(section[len(code):])
            if number != len(chapters) + 1:
                raise ValueError(section)
            parser = Verses(section)
            parser.feed(cached(cache, section + ".html"))
            parser.close()
            chapters.append({"chapter": number, "verses": parser.verses()})
        if not chapters:
            raise ValueError(book)
        books.append({"book_info": {"book_id": book, "bym_name": name,
                                    "credit": CREDIT, "url": "https://bym.bible",
                                    "total_chapters": len(chapters),
                                    "total_verses": sum(len(c["verses"]) for c in chapters)},
                      "chapters": chapters})
    output.mkdir(parents=True, exist_ok=True)
    index = [book["book_info"] for book in books]
    (output.parent / "books.json").write_text(
        json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for book in books:
        path = output / (book["book_info"]["book_id"] + ".json")
        path.write_text(json.dumps(book, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("cache", type=Path)
    cli.add_argument("--output", type=Path, default=Path("data/bym/json"))
    args = cli.parse_args()
    main(args.cache, args.output)
