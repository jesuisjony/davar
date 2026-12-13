import argparse
from collections import Counter
from pathlib import Path
import re


SHAUL_BOOKS = {
    "bereshit": "gen", "shemot": "exod", "vayikra": "lev", "bamidbar": "num",
    "devarim": "deut", "yehoshua": "josh", "shoftim": "judg",
    "shemuel_alef": "1sam", "shemuel_bet": "2sam", "melajim_alef": "1kgs",
    "melajim_bet": "2kgs", "yeshayahu": "isa", "yirmeyahu": "jer",
    "yejezkel": "ezek", "yejezqel": "ezek", "hoshea": "hos", "yoel": "joel",
    "amos": "amos", "ovadiah": "obad", "yonah": "jonah", "mijah": "mic",
    "najum": "nah", "habakuk": "hab", "tsefaniah": "zeph", "jaggai": "hag",
    "zejariah": "zech", "zecaryah": "zech", "zacarías": "zech", "malaji": "mal",
    "tehilim": "ps", "mishlei": "prov", "iyov": "job", "shir_hashirim": "song",
    "rut": "ruth", "eijah": "lam", "qohelet": "eccl", "ester": "esth",
    "daniel": "dan", "ezra": "ezra", "nejemiah": "neh",
    "divrei_hayamim_alef": "1chr", "divrei_hayamim_bet": "2chr",
    "mateo": "matt", "marcos": "mark", "lucas": "luke", "juan": "john",
    "hechos": "acts", "romanos": "rom", "1_corintios": "1cor", "2_corintios": "2cor",
    "galatas": "gal", "efesios": "eph", "filipenses": "phil", "colosenses": "col",
    "1_tesalonicenses": "1thess", "2_tesalonicenses": "2thess",
    "1_timoteo": "1tim", "2_timoteo": "2tim", "tito": "titus", "filemon": "phlm",
    "hebreos": "heb", "santiago": "jas", "1_pedro": "1pet", "2_pedro": "2pet",
    "1_juan": "1john", "2_juan": "2john", "3_juan": "3john",
    "judas": "jude", "apocalipsis": "rev",
}


def prominence(path: Path) -> Counter:
    votes = Counter()
    with path.open(encoding="utf-8") as lines:
        next(lines)
        for line in lines:
            start, end, weight = line.split("\t")[:3]
            if int(weight) > 0:
                for ref in (start, end):
                    votes[ref.partition("-")[0].lower()] += int(weight)
    return votes


def citations(content: Path) -> Counter:
    counts = Counter()
    for path in content.rglob("*.md"):
        if "templates" in path.relative_to(content).parts:
            continue
        header = re.match(r"---\n(.*?)\n---", path.read_text(encoding="utf-8"), re.S)
        if not header:
            continue
        refs = re.search(r"^references:[ \t]*(.*(?:\n[ \t]+- .*)*)", header[1], re.M)
        if refs:
            for slug, chapter, verse in re.findall(r"#(\w+?)_(\d+)_(\d+)", refs[1]):
                if slug in SHAUL_BOOKS:
                    counts[f"{SHAUL_BOOKS[slug]}.{int(chapter)}.{int(verse)}"] += 1
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("openbible", type=Path)
    parser.add_argument("shaul_content", type=Path)
    args = parser.parse_args()
    votes = prominence(args.openbible)
    notes = citations(args.shaul_content)
    if not votes or not notes:
        parser.error("Both sources must contain verse references")
    with Path(__file__).with_name("instance_signals.tsv").open("w", encoding="utf-8") as out:
        out.write("verse\topenbible_votes\tshaul_citations\n")
        for ref in sorted(votes.keys() | notes.keys()):
            out.write(f"{ref}\t{votes[ref]}\t{notes[ref]}\n")
