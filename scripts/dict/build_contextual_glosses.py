import argparse
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

from scripts.books import load_books
from scripts.greek.parse_tagnt import parse_tagnt_line

DATA = Path(__file__).resolve().parents[2] / "data"
INTERLINEAR = DATA / "dict/interlinear"
REVISION = "5de0a47f35f0fc13dfe1430d104e5db8a4285f9c"
BASE = f"https://raw.githubusercontent.com/STEPBible/STEPBible-Data/{REVISION}"
GREEK = "TAGNT {} - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt"
HEBREW = "TAHOT {} - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt"
HEBREW_REF = re.compile(r"(\w{3})\.(\d+)\.(\d+)(?:\((\d+)\.(\d+)\))?#(\d+)=[LQ]")
CONSONANTS = re.compile("[^א-ת]")

REVIEWED_EN = {
    ("genesis", 1, 1, 1): "In the beginning",
    ("genesis", 1, 1, 2): "created",
}
REVIEWED_FR_ES = {
    ("genesis", 1, 1, 1): ("Au commencement", "En el principio"),
    ("john", 1, 1, 1): ("Dans", "En"),
    ("john", 1, 1, 5): ("Parole", "Palabra"),
    ("john", 1, 1, 8): ("Parole", "Palabra"),
    ("john", 1, 1, 17): ("Parole", "Palabra"),
}
VERBS = {
    ("G1510", "V-IAI-3S", "was"): ("était", "era"),
    ("G1510", "V-IAI-3P", "were"): ("étaient", "eran"),
    ("G1510", "V-PAI-1S", "am"): ("suis", "soy"),
    ("G1510", "V-PAI-2S", "are"): ("es", "eres"),
    ("G1510", "V-PAI-3S", "is"): ("est", "es"),
    ("G1510", "V-PAI-1P", "are"): ("sommes", "somos"),
    ("G1510", "V-PAI-2P", "are"): ("êtes", "sois"),
    ("G1510", "V-PAI-3P", "are"): ("sont", "son"),
    ("G1510", "V-FDI-3S", "will be"): ("sera", "será"),
    ("G1510", "V-FDI-3P", "will be"): ("seront", "serán"),
    ("G1510", "V-PAI-3S", "there is"): ("il y a", "hay"),
    ("G1510", "V-IAI-3S", "there was"): ("il y avait", "había"),
    ("G1510", "V-PAI-3P", "there are"): ("il y a", "hay"),
    ("G1325", "V-API-3S", "was given"): ("fut donné", "fue dado"),
    ("G2046", "V-API-3S", "it was said"): ("il fut dit", "se dijo"),
    ("H1254", "HVqp3ms", "he created"): ("créa", "creó"),
    ("H559", "HVqp3ms", "he said"): ("dit", "dijo"),
    ("H559", "HVqp3ms", "he says"): ("dit", "dice"),
    ("H559", "HC/Vqw3ms", "and he said"): ("et il dit", "y dijo"),
    ("H559", "HC/Vqw3mp", "and they said"): ("et ils dirent", "y dijeron"),
    ("H1961", "HC/Vqw3ms", "and there was"): ("et il y eut", "y hubo"),
    ("H1961", "HVqp3fs", "it was"): ("était", "era"),
}
SENSES = {
    ("G1722", "in"): ("dans", "en"),
    ("G1722", "with"): ("avec", "con"),
    ("G1722", "among"): ("parmi", "entre"),
    ("G4314", "with"): ("auprès de", "con"),
    ("G4314", "to"): ("vers", "a"),
    ("G4314", "for"): ("pour", "para"),
    ("G2532", "also"): ("aussi", "también"),
    ("G1161", "however"): ("cependant", "sin embargo"),
    ("G1161", "then"): ("alors", "entonces"),
    ("G1063", "for"): ("car", "pues"),
    ("G3756", "not"): ("pas", "no"),
    ("H3389", "in jerusalem"): ("à Jérusalem", "en Jerusalén"),
    ("H776", "in land of"): ("dans le pays de", "en la tierra de"),
    ("H776", "in the land"): ("dans le pays", "en la tierra"),
    ("H4057", "in the wilderness"): ("dans le désert", "en el desierto"),
    ("H5892", "in the city"): ("dans la ville", "en la ciudad"),
    ("H1004", "in house of"): ("dans la maison de", "en la casa de"),
    ("H3027", "in hand of"): ("dans la main de", "en la mano de"),
    ("H3117", "in days of"): ("aux jours de", "en los días de"),
    ("H5869", "in eyes of"): ("aux yeux de", "a los ojos de"),
    ("H8064", "the heavens"): ("les cieux", "los cielos"),
    ("H776", "the earth"): ("la terre", "la tierra"),
    ("H776", "the land"): ("le pays", "la tierra"),
    ("H4325", "the waters"): ("les eaux", "las aguas"),
    ("H5921", "over"): ("au-dessus de", "sobre"),
    ("H853", "and"): ("et", "y"),
}
ARTICLES = {
    "the": [("le", "el"), ("la", "la"), ("les", "los"), ("les", "las")],
    "of the": [("du", "del"), ("de la", "de la"), ("des", "de los"), ("des", "de las")],
    "to the": [("au", "al"), ("à la", "a la"), ("aux", "a los"), ("aux", "a las")],
}


def sources(source_dir, template, spans):
    for span in spans.split():
        name = template.format(span)
        url = BASE + "/" + quote("Translators Amalgamated OT+NT/" + name)
        source = (source_dir / name).open("rb") if source_dir else urlopen(url, timeout=90)
        with source as stream:
            for line in stream:
                yield line.decode("utf-8").rstrip("\r\n")


def english(text):
    text = re.sub(r"\{[\d.]+\}|\[([Tt]he|[Aa]n?|[\d.]+)\]", "", text)
    text = re.sub(r"^\s*\(?[\d.]+[ab]?\)? ", "", text)
    visible = re.sub(r"<[^>]+>", "", text)
    if visible.strip(" /"):
        text = visible
    text = text.replace("<obj.>", "direct object marker")
    text = text.translate(str.maketrans("", "", "<>[]¿"))
    possessive = re.fullmatch(r"(.*?/ )?([^/]+)/ (my|your|his|her|its|our|their)", text)
    if possessive:
        text = f"{possessive[1] or ''}{possessive[3]} {possessive[2]}"
    return " ".join(text.replace("/", " ").split()).strip(" .,;:?!—‘’") or None


def step_index(source_dir):
    index = {}
    for line in sources(source_dir, GREEK, "Mat-Jhn Act-Rev"):
        token = parse_tagnt_line(line)
        if token:
            index[token.ref] = english(line.split("\t")[2])
    for line in sources(source_dir, HEBREW, "Gen-Deu Jos-Est Job-Sng Isa-Mal"):
        ref = HEBREW_REF.match(line)
        if ref:
            book, ch, vs, heb_ch, heb_vs, pos = ref.groups()
            _, text, _, gloss, *_ = line.split("\t")
            key = book.upper(), int(heb_ch or ch), int(heb_vs or vs), int(pos)
            index[key, CONSONANTS.sub("", text)] = english(gloss)
    return index


def verses(book):
    if book.get("tagnt"):
        path = DATA / "greek/preview/greek-sblgnt" / REVISION / f"{book['id']}.json"
        for chapter in json.loads(path.read_bytes())["chapters"].values():
            yield from {v["verse"]: v for v in chapter if v["verse"] is not None}.values()
    else:
        for path in sorted((DATA / "oe" / book["oe"]).glob("*.json")):
            yield from json.loads(path.read_bytes())


def translate(word, en, entries):
    strong = word["strong"].split("/")[-1]
    morph = word["morph"]
    sense = en.lower()
    if strong == "G3588" and morph.startswith("T-") and sense in ARTICLES:
        case, number, gender = morph[2:5]
        if (sense == "of the" and case != "G") or (sense == "to the" and case != "D"):
            return
        forms = ARTICLES[sense]
        masculine, feminine = forms[2:] if number == "P" else forms[:2]
        return feminine if gender == "F" else masculine
    if strong == "G1510":
        sense = re.sub(r"^(i|you|he|she|it|we|they) ", "", sense)
    if (strong, morph, sense) in VERBS:
        return VERBS[strong, morph, sense]
    if (strong, sense) in SENSES:
        return SENSES[strong, sense]
    if sense.startswith("and ") and word["strong"].startswith("Hc/"):
        root = {
            "strong": word["strong"].removeprefix("Hc/"),
            "morph": "H" + morph.partition("/")[2],
        }
        pair = translate(root, sense.removeprefix("and "), entries)
        if pair:
            return "et " + pair[0], "y " + pair[1]
    gloss = entries.get(strong, {}).get("gloss", {})
    if not all(gloss.get(lang) for lang in ("en", "fr", "es")):
        return
    fr, es = gloss["fr"], gloss["es"]
    if re.search(r"[,;/()]", fr + es):
        return
    lemma = gloss["en"].lower()
    if sense == lemma and (morph.startswith(("N-", "HN", "HTo")) or morph == "CONJ"):
        return fr, es
    if morph.endswith(("sc", "pc")) and sense == lemma + " of":
        return fr + " de", es + " de"
    if morph.startswith("HTd/N") and sense == "the " + lemma:
        if strong in {"H4428", "H5971", "H3117", "H3548"}:
            return "le " + fr, "el " + es
        if strong in {"H1004", "H216", "H3027"}:
            return "la " + fr, "la " + es


def build_book(book, index, entries, counts):
    result = {}
    for verse in verses(book):
        ch, vs = verse["chapter"], verse["verse"]
        row = []
        for pos, word in enumerate(verse["words"], start=1):
            counts["total"] += 1
            if book.get("tagnt"):
                en = index.get(word["ref"])
            else:
                key = book["usfx"], ch, vs, pos
                en = index.get((key, CONSONANTS.sub("", word["text"])))
            if not en:
                row.append(None)
                continue
            ref = book["id"], ch, vs, pos
            pair = REVIEWED_FR_ES.get(ref) or translate(word, en, entries)
            en = REVIEWED_EN.get(ref, en)
            counts["reviewed_en" if ref in REVIEWED_EN else "step"] += 1
            if pair:
                counts["reviewed_pair" if ref in REVIEWED_FR_ES else "rules"] += 1
            row.append([en, *pair] if pair else [en])
        if any(row):
            result[f"{ch}:{vs}"] = row
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path)
    index = step_index(parser.parse_args().source_dir)
    entries = json.loads((INTERLINEAR / "entries.json").read_bytes())
    counts = Counter()
    output = INTERLINEAR / "books"
    output.mkdir(exist_ok=True)
    for book in load_books():
        result = build_book(book, index, entries, counts)
        path = output / f"{book['id']}.json"
        path.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    for source, count in sorted(counts.items()):
        print(f"{source} {count} ({count/counts['total']:.4%})")


if __name__ == "__main__":
    main()
