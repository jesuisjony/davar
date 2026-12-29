import argparse
import csv
import json
import re
import sys

from scripts.dict.ai_regloss import reviewed
from scripts.dict.build_contextual_glosses import (
    ADJECTIVES, INTERLINEAR, NOUN_GENDERS, adjective_form, load_books, verses,
)

BARE = re.compile(r"(?:dans|avec|sur|sous|vers|parmi|à|contre|selon) (\w+)(?: de)?$")
DETERMINERS = set("le la les un une des mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs ce cette ces tout toute tous toutes chaque".split())


def suspicion(words, row, i):
    en, fr, es = (value.lower() for value in row[i])
    _, french, spanish = row[i]
    morph = words[i]["morph"]
    previous = row[i - 1] if i else None
    following = row[i + 1] if i + 1 < len(row) else None
    prior = previous[0].lower() if previous else ""
    after = words[i + 1]["morph"] if following else ""
    if (
        len(previous or []) == 3
        and previous[2] in {"el que", "la que", "los que", "las que", "al que", "del que", "a los que", "de los que"}
        and es.endswith(("ando", "iendo", "yendo"))
        and morph.startswith("V-")
    ):
        return 0, (
            f"Keep FR {french}. ES must be a finite verb after {previous[2]}, present indicative, "
            f"not {spanish}. Return verb alone."
        )
    if en in ADJECTIVES and morph.startswith("A-"):
        for j in (i - 1, i + 1):
            if 0 <= j < len(row) and words[j]["morph"] == "N-" + morph[2:] and row[j]:
                genders = NOUN_GENDERS.get(tuple(row[j][1:]))
                if genders and (fr, es) != tuple(adjective_form(en, morph[3] == "P", g == "f")[k] for k, g in enumerate(genders)):
                    return 0, (
                        "Check adjective agreement with the translated noun"
                        f" near {(previous or [])[1:]} and {(following or [])[1:]}. Current {french}, {spanish}."
                    )
    if fr == "sois béni" and after == "HNp":
        return 0, "Use third person benediction béni soit and bendito sea if appropriate."
    if fr.endswith(("ceci", "cela", "celui-ci", "celui-là", "ceux-ci", "ceux-là", "celles-ci", "celles-là", "quoi")) and (
        after.startswith(("N-", "A-", "HNc", "HTd/N", "T-"))
    ):
        return 1, "Check modifier versus standalone pronoun"
    if re.match(r"(?:and )?it ", en) and re.match(r"(?:et )?il ", fr) and "3fs" in morph:
        return 1, "Check French subject and participle gender against translated antecedent"
    if match := BARE.fullmatch(fr.removeprefix("et ")):
        if (
            match[1] not in DETERMINERS
            and fr.removeprefix("et ") not in {"à cause de", "à partir de", "à perpétuité", "à jamais"}
            and not french.removeprefix("et ").split()[1][0].isupper()
            and re.search("Nc|^N-", morph)
        ):
            return 1, (
                f"Check missing article after preposition. Insert the natural determiner in {french} and {spanish}"
                " where necessary. Preserve original sense and preposition."
            )
    if re.match(r"de (?:[aeioué]|homme)", fr) and morph.startswith("N-"):
        return 1, "Check French elision or missing determiner"
    if es.endswith(("cualquiera", "cualquier cosa")) and any(c and c[0].lower() in ("not", "and not", "no", "never") for c in row[:i]):
        return 1, "Check negative polarity in Spanish"
    if fr.endswith("de moi") and i and words[i - 1]["morph"].startswith("N-"):
        return 1, "Check possessive versus personal pronoun"
    if es.endswith(("preguntar", "preguntó", "preguntaron")):
        return 2, "Check request versus question in Spanish"
    if en in {"to you", "to him", "to them", "to me"} and any(
        c and re.search(r"\b(?:sin|sins|sinned|like|as)\b", c[0].lower()) for c in row[max(0, i - 4):i + 3]
    ):
        return 2, "Check recipient versus comparison or person wronged"
    if en == "in it" and any(c and re.search(r"day|month|year", c[0].lower()) for c in row):
        return 2, "Check temporal versus spatial reference"
    if en in {"them", "him", "her"} and after.startswith("V-") and after[4:5] == "N":
        return 2, "Check subject of infinitive versus object"
    if en == "which" and fr == "qui" and following and re.match(r"(?:he|she|they) ", following[0].lower()):
        return 2, "Check relative pronoun role before explicit subject"
    if en.startswith("was a ") and any(c and c[0].lower() in {"no", "not", "there was no"} for c in row[:i]):
        return 2, "Check existential versus copular verb"
    if en in ("from after", "from outside", "for the head", "about the time", "face of", "in face of", "to foot of"):
        return 2, "Check literal rendering against idiomatic sense"
    if fr in ("vers", "et vers") and re.search(r"said|spoke|say|told|cried|answered", prior):
        return 2, "Check addressee versus direction"
    if (es == "para" and after.startswith(("T-", "N-", "P-"))) or (
        es.startswith("para ") and "Nc" in morph
    ):
        return 3, "Check purpose versus cause, exchange or distribution"
    if morph.startswith("P-") and fr in ("lui", "eux", "elle", "elles", "toi", "moi"):
        return 3, "Check subject, object or disjunctive role"
    if en.startswith(("you will ", "and you will ")) and morph.endswith(("2mp", "2fp", "-2P")) and fr.startswith(("tu ", "et tu ")):
        return 1, "Check second-person plural"
    if en.startswith(("he will ", "you will ", "it will ")) and prior in ("that", "so that", "until", "lest"):
        return 2, "Check future versus subjunctive in subordinate clause"


def targets(focused=False):
    approvals = reviewed()
    groups = []
    for book in load_books():
        name = book["id"]
        rows = json.loads((INTERLINEAR / "books" / f"{name}.json").read_bytes())
        for verse in verses(book):
            key = f"{verse['chapter']}:{verse['verse']}"
            words = verse["words"]
            row = rows.get(key, [])
            if any("H3731" in (word.get("strong") or "") for word in words):
                continue
            items = []
            for i, cell in enumerate(row):
                if len(cell or []) != 3 or (key, i) in approvals.get(name, {}):
                    continue
                if hit := suspicion(words, row, i):
                    rank, focus = hit
                    items.append((rank, (name, key, i, *cell, "flag", focus)))
            if items:
                groups.append((min(rank for rank, _ in items), -len(items), items))
    for _, _, items in sorted(groups):
        for rank, item in items:
            if not focused or rank == 0 or item[-1].startswith("Check missing article"):
                yield item


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--focused", action="store_true", help="Limit to gerunds, adjective agreement, blessings and articles")
    args = parser.parse_args()
    writer = csv.writer(sys.stdout, delimiter="\t", lineterminator="\n")
    writer.writerow("book verse index en fr es verdict focus".split())
    writer.writerows(targets(args.focused))
