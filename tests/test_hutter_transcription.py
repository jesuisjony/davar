import copy
import hashlib
import json
import re

import pytest

from scripts.hutter import dispositions as disp
from scripts.hutter.audit_transcription import LEDGER, SOURCE, ROOT, apply_ledger, audit, read, write, verses

PAGE = "hebrew/john/000002.png"
PAGE_SHA = hashlib.sha256(b"fixture page evidence").hexdigest()


def fixture(root, review_status="image_confirmed"):
    write(root / disp.IMAGE_INDEX, {"schema_version": 1, "files": {PAGE: {"sha256": PAGE_SHA, "size": 21}}})
    row = {"book": "john", "chapter": 1, "verse": 1, "source_image": disp.local_path(PAGE),
           "source_image_sha256": PAGE_SHA, "before": "אב", "after": "אבא",
           "review_status": review_status, "evidence": "fixture"}
    write(root / LEDGER, {"corrections": [row]})
    write(root / SOURCE / "john.json", {"chapters": [{"number": 1, "verses": [
        {"number": 1, "text_nikud": "אב", "source_files": ["000002.png"]},
        {"number": 2, "text_nikud": "שמור", "source_files": ["000002.png"]}]}]})
    write(root / "data/hutter/strong_mappings/john.json", {})
    return row


def pointing_flags(root):
    return [(f["verse"], f["status"]) for f in audit(root)["findings"] if f["error_class"] == "pointing_unverified"]


def test_apply_is_selective_and_idempotent(tmp_path):
    fixture(tmp_path)
    assert apply_ledger(tmp_path) == 1
    path = tmp_path / SOURCE / "john.json"
    first = path.read_bytes()
    assert apply_ledger(tmp_path) == 0
    assert path.read_bytes() == first
    assert read(path)["chapters"][0]["verses"][1]["text_nikud"] == "שמור"


def test_stale_text_or_changed_image_blocks_all_writes(tmp_path):
    row = fixture(tmp_path)
    second = copy.deepcopy(row)
    second.update(verse=2, before="stale", after="replacement")
    write(tmp_path / LEDGER, {"corrections": [row, second]})
    path = tmp_path / SOURCE / "john.json"
    original = path.read_bytes()
    with pytest.raises(ValueError, match="Stale transcription"):
        apply_ledger(tmp_path)
    assert path.read_bytes() == original
    write(tmp_path / disp.IMAGE_INDEX, {"schema_version": 1, "files": {PAGE: {"sha256": "0" * 64, "size": 7}}})
    with pytest.raises(ValueError, match="Source image changed"):
        apply_ledger(tmp_path)
    assert path.read_bytes() == original


def test_unreviewed_ocr_cannot_change_transcription(tmp_path):
    row = fixture(tmp_path)
    row["review_status"] = "ocr_suggestion"
    write(tmp_path / LEDGER, {"corrections": [row]})
    with pytest.raises(ValueError, match="image-reviewed"):
        apply_ledger(tmp_path)
    assert read(tmp_path / SOURCE / "john.json")["chapters"][0]["verses"][0]["text_nikud"] == "אב"


@pytest.mark.parametrize(("review_status", "flags"), [("image_confirmed", []),
                                                       ("letters_confirmed", [(1, "requires_review")])])
def test_letters_confirmed_correction_applies_and_stays_queued_for_pointing_review(tmp_path, review_status, flags):
    fixture(tmp_path, review_status)
    assert pointing_flags(tmp_path) == []
    assert apply_ledger(tmp_path) == 1
    assert read(tmp_path / SOURCE / "john.json")["chapters"][0]["verses"][0]["text_nikud"] == "אבא"
    assert pointing_flags(tmp_path) == flags


def test_a_later_row_supersedes_an_earlier_correction_of_the_same_verse(tmp_path):
    row = fixture(tmp_path)
    later = {**row, "before": "אבא", "after": "אבאב", "review_status": "letters_confirmed"}
    write(tmp_path / LEDGER, {"corrections": [row, later]})
    assert apply_ledger(tmp_path) == 2
    assert apply_ledger(tmp_path) == 0
    assert read(tmp_path / SOURCE / "john.json")["chapters"][0]["verses"][0]["text_nikud"] == "אבאב"
    assert pointing_flags(tmp_path) == [(1, "requires_review")]
    final = {**later, "before": "אבאב", "after": "אבאבא", "review_status": "image_confirmed"}
    write(tmp_path / LEDGER, {"corrections": [row, later, final]})
    assert apply_ledger(tmp_path) == 1
    assert pointing_flags(tmp_path) == []


def test_audit_covers_mapped_words_and_is_deterministic(tmp_path):
    fixture(tmp_path)
    write(tmp_path / "data/hutter/strong_mappings/john.json", {"strong": "H1"})
    first = audit(tmp_path)
    assert first == audit(tmp_path)
    assert first["totals"]["verses"] == 2
    assert first["finding_counts"]["missing_niqqud"] == 2
    assert "missing_page_evidence" not in first["finding_counts"]


def test_review_ledger_spans_all_27_books_and_keeps_verifiable_provenance():
    ledger = read(ROOT / LEDGER)
    assert len({r["book"] for r in ledger["representative_reviews"]}) == 27
    governing = {(r["book"], r["chapter"], r["verse"]): r for r in ledger["corrections"]}
    for row in ledger["corrections"]:
        assert row["before"] != row["after"]
        assert len(row["source_image_sha256"]) == 64
        assert row["evidence"] and row["review_status"] in disp.LEDGER_REVIEWS
    for (book, chapter, verse), row in governing.items():
        source = dict(verses(read(ROOT / SOURCE / f"{book}.json")))
        assert source[(chapter, verse)]["text_nikud"] == row["after"]
    flagged = {(f["book"], f["chapter"], f["verse"]) for f in audit(ROOT)["findings"]
               if f["error_class"] == "pointing_unverified"}
    assert flagged == {key for key, row in governing.items() if row["review_status"] == "letters_confirmed"}


def test_review_comparison_preserves_final_forms_and_separates_marks():
    from scripts.hutter.review_queue import differences

    assert differences("מלך", "מלכ") == ["consonants"]
    assert differences("אָב", "אב") == ["marks"]
    assert differences("א ב", "אב") == ["boundaries", "punctuation_or_spacing"]
    assert differences("אב׃", "אב") == ["punctuation_or_spacing"]
    assert differences("בָּ", "בָּ") == []
    assert differences("אב", None) == []


def test_duplicate_page_decision_requires_both_hashes():
    from scripts.hutter import dispositions as disp

    pages = ["hebrew/example/1.png", "hebrew/example/2.png"]
    finding = dict(finding_id="id", book="example", chapter=1, verse=1, error_class="multi_page_extraction_review",
                   crops=[], page_images=[disp.local_path(p) for p in pages])
    row = dict(finding, disposition="verified_current", reviewer="reviewer", rationale="same page",
               image={"path": pages[0], "sha256": "a"}, identical_pages=pages, text_sha256=disp.sha256_text("v"))
    index = {p: {"sha256": "a"} for p in pages}
    args = ([row], [finding], {("example", 1, 1): "v"}, [], index)
    assert not disp.validate(*args)
    index[pages[1]]["sha256"] = "b"
    assert "duplicate page evidence changed" in disp.validate(*args)[0]


def test_page_queue_mapping_tracks_reviewed_text_and_pointing_status():
    ledger = read(ROOT / LEDGER)["corrections"]
    rows = [r for r in ledger if r.get("issue") in (157, 622)]
    assert {(r["book"], r["chapter"], r["verse"]) for r in rows} >= {
        ("acts", 2, 42), ("acts", 8, 32), ("acts", 19, 33), ("acts", 24, 22),
        ("ephesians", 5, 6), ("galatians", 4, 19),
        ("john3", 1, 4), ("john3", 1, 7), ("john3", 1, 14), ("john3", 1, 15),
        ("philemon", 1, 10), ("philemon", 1, 11), ("philemon", 1, 24),
        ("titus", 2, 11), ("thessalonians2", 3, 16), ("peter2", 2, 13),
    }
    for row in rows:
        mapping = read(ROOT / f"data/hutter/strong_mappings/{row['book']}.json")
        verse = next(v for c in mapping["chapters"] if c["chapter"] == row["chapter"]
                     for v in c["verses"] if v["verse"] == row["verse"])
        assert verse["hebrew"] == row["after"]
        assert verse["transcription_review"]["status"] == row["review_status"]
        assert verse["transcription_review"]["source_image_sha256"] == row["source_image_sha256"]


def test_titus_2_11_keeps_the_printed_lines_separate_from_verse_13():
    source = dict(verses(read(ROOT / SOURCE / "titus.json")))
    points = re.compile(r"[\u05b0-\u05bc\u05c1\u05c2]")
    assert points.sub("", source[2, 11]["text_nikud"]) == "כי־נגלתה תחנת אלהים להושיע כל־בני־אדם׃"
    assert "כבוד" in points.sub("", source[2, 13]["text_nikud"])


def test_page_queue_repairs_locate_the_reviewed_verse_in_the_manifest():
    rows = read(ROOT / LEDGER)["corrections"]
    governing = {(r["book"], r["chapter"], r["verse"]): r for r in rows}
    crops = {}
    for (book, chapter, verse), row in governing.items():
        if row.get("issue") != 157:
            continue
        if book not in crops:
            entries = read(ROOT / f"data/hutter/manifests/{book}_verse_images.json")["entries"]
            crops[book] = {(e["chapter"], e["verse"], e["source_image"]): e for e in entries}
        crop = crops[book][chapter, verse, row["source_image"]]
        assert crop["output_image"] == row["output_image"]
        assert crop["crop_box"] == row["crop_box"]


def test_colossians_preserves_printed_repetitions_only():
    source = dict(verses(read(ROOT / SOURCE / "colossians.json")))
    points = re.compile(r"[\u05b0-\u05bc\u05c1\u05c2]")
    assert points.sub("", source[1, 1]["text_nikud"]).split().count("שליח") == 1
    assert "מוסד מוסד" in points.sub("", source[1, 23]["text_nikud"])


def test_four_letters_preserve_printed_repetitions_and_verse_boundaries():
    points = re.compile(r"[\u05b0-\u05bc\u05c1\u05c2]")

    def text(book, chapter, verse):
        source = dict(verses(read(ROOT / SOURCE / f"{book}.json")))
        return points.sub("", source[chapter, verse]["text_nikud"])

    assert "עמו ובחשך נתהלך נכזב" in text("john1", 1, 6)
    assert text("philippians", 4, 15).endswith("כי־אם אתם לבדכם׃")
    assert text("philippians", 4, 16).startswith("כי־גם בתסלוניקי")
    assert "איש איש" in text("philippians", 2, 4)
    assert "כן כן ואין אין" in text("james", 5, 12)
    assert "ומטר ומטר" in text("james", 5, 17)
    assert "אבן אבן" in text("peter1", 2, 6)
    assert "מוסד מוסד" in text("peter1", 2, 6)


def test_batch_five_distinguishes_printed_repetitions_from_ocr_duplicates():
    def text(book, chapter, verse):
        source = dict(verses(read(ROOT / SOURCE / f"{book}.json")))
        return re.sub(r"[\u05b0-\u05bc\u05c1\u05c2]", "", source[chapter, verse]["text_nikud"])

    assert "לא בצע בצע כי־אם" in text("timothy1", 3, 3)
    assert "גם אתם נבניתם" in text("ephesians", 2, 22)
    assert "כלכם איש איש" in text("ephesians", 5, 33)
    assert "איש איש באהבה" in text("galatians", 5, 13)
    assert "והזורע ברוח מרוח" in text("galatians", 6, 8)
    assert "לא ניגע ולא ניעף" in text("galatians", 6, 9)


def test_batch_six_preserves_printed_repetitions_and_restores_titus_passage():
    def text(book, chapter, verse):
        source = dict(verses(read(ROOT / SOURCE / f"{book}.json")))
        return re.sub(r"[\u05b0-\u05bc\u05c1\u05c2]", "", source[chapter, verse]["text_nikud"])

    assert text("corinthians2", 9, 7).startswith("איש איש כעצת לבו")
    assert "מעט מעט בדברי" in text("corinthians2", 11, 1)
    assert text("corinthians2", 12, 17).endswith("שלחתיו אליכם בצעתי אתכם׃")
    assert text("corinthians2", 12, 18).startswith("שאלתי מטיטוס ושלחתי עמו את־האח")
    assert "איברים" not in text("corinthians2", 12, 20)
    assert text("hebrews", 7, 9).endswith("את־מעשר מעשר הוא׃")
    assert "צמח איש צמח" in text("hebrews", 7, 14)
    assert "מעט מעט קטון" in text("hebrews", 10, 37)
    assert text("hebrews", 13, 25) == "התחנה עם כלכם אמן׃"


def test_batch_seven_preserves_printed_repetitions_and_distinct_forms():
    def text(book, chapter, verse):
        source = dict(verses(read(ROOT / SOURCE / f"{book}.json")))
        return re.sub(r"[\u05b0-\u05bc\u05c1\u05c2]", "", source[chapter, verse]["text_nikud"])

    assert text("corinthians1", 3, 13).count("איש איש") == 2
    assert "איש איש ידבק באשתו ואשה אשה" in text("corinthians1", 7, 2)
    assert text("corinthians1", 15, 31).startswith("יום יום מת אנכי")
    assert "פועל פעל יהוה" in text("corinthians1", 16, 10)
    assert "קדוש קדוש קדוש" in text("revelation", 4, 8)
    assert "אוי אוי אוי" in text("revelation", 8, 13)
    assert "לך לך קח" in text("revelation", 10, 8)
    assert "מספר שמה׃ ופה היא חכמה" in text("revelation", 13, 18)
    assert text("revelation", 13, 18).endswith("שש מאות ששים ושש׃")
    assert "נפלה נפלה בבל" in text("revelation", 14, 8)
    assert "נפלה נפלה בבל" in text("revelation", 18, 2)
    assert "וישפטו איש איש כמעשיהם" in text("revelation", 20, 13)


def test_batch_eight_preserves_printed_repetitions_and_excludes_the_colophon():
    source = dict(verses(read(ROOT / SOURCE / "romans.json")))

    def text(chapter, verse):
        return re.sub(r"[\u0591-\u05bd\u05c1\u05c2]", "", source[chapter, verse]["text_nikud"])

    assert "איש איש" in text(6, 13)
    assert "חטאת חטאת" in text(7, 13)
    assert "לא לבשר לחיות כבשר" in text(8, 12)
    assert "אלהים ויהוה הוא המצדיק" in text(8, 33)
    assert "איש איש" in text(12, 3)
    assert "ואיש איש" in text(12, 5)
    assert "איש איש" in text(14, 5)
    assert "איש איש" in text(15, 2)
    assert "סביב סביב" in text(15, 19)
    assert text(16, 27).endswith("לעולם ועד אמן׃")


def test_batch_nine_preserves_printed_repetitions_and_verse_boundaries_in_mark():
    source = dict(verses(read(ROOT / SOURCE / "mark.json")))

    def text(chapter, verse):
        return re.sub(r"[\u0591-\u05bd\u05c1\u05c2]", "", source[chapter, verse]["text_nikud"])

    assert text(3, 26).endswith("ויפרד׃")
    assert text(3, 27).startswith("לא יוכל לקום")
    assert "סביב סביב" in text(3, 34)
    assert text(5, 36).split().count("ויאמר") == 1
    assert "ערוגות ערוגות" in text(6, 40)
    assert text(8, 17).split().count("ישוע") == 1
    assert [text(9, v).split()[5] for v in (44, 46, 48)] == ["ואשם", "והאש", "ואש"]
    assert "תחסר לך לך לך ומכרה" in text(10, 21)
    assert "חנני חנני" in text(10, 48)
    assert "יהיה יהיה" in text(11, 23)
    assert "רבי רבי" in text(14, 45)
    assert "אלוהי אלוהי" in text(15, 34)
    assert "אלי אלי" in text(15, 34)
    assert text(16, 20).endswith("באותות הבאות אמן׃")


def test_batch_ten_preserves_printed_repetitions_and_page_boundaries_in_john():
    source = dict(verses(read(ROOT / SOURCE / "john.json")))

    def text(chapter, verse):
        return re.sub(r"[\u0591-\u05bd\u05c1\u05c2]", "", source[chapter, verse]["text_nikud"])

    assert "אשה אשה" in text(2, 6)
    assert "איש איש מהם מעט מעט" in text(6, 7)
    assert text(6, 64).startswith("אבל הוים ממכם אנשים אשר אינם מאמינים")
    assert text(7, 26).split().count("הוא") == 1
    assert source[8, 1]["source_files"] == ["000094.png"]
    assert source[8, 2]["source_files"] == ["000096.png"]
    assert "לך לך" in text(9, 7)
    assert "לך לך" in text(9, 11)
    assert "וישב וישב" in text(13, 12)
    assert "הוה הוא" in text(14, 10)
    assert "הוקיע הוקיע" in text(19, 6)
    assert text(19, 15).startswith("ויזעקו שא נשא הוקיענו")
    assert source[19, 33]["source_files"] == ["000236.png"]
    assert source[19, 34]["source_files"] == ["000238.png"]
    assert "כי אם אם ארצה" in text(21, 23)
    assert text(21, 25).endswith("להכתב אמן׃")


def test_batch_eleven_preserves_printed_repetitions_and_verse_boundaries_in_acts():
    source = dict(verses(read(ROOT / SOURCE / "acts.json")))

    def text(chapter, verse):
        return re.sub(r"[\u0591-\u05bd\u05c1\u05c2]", "", source[chapter, verse]["text_nikud"])

    assert "שמעו איש איש" in text(2, 6)
    assert "בר־נבא זה הוא מתרגם" in text(4, 36)
    assert "לך־לך מארצך" in text(7, 3)
    assert text(8, 28).startswith("וישב וישב על־מרכבתו")
    assert "קראו זה הוא כשה" in text(8, 32)
    assert "לפני־גוזזיה" in text(8, 32)
    assert text(11, 3).endswith("באת ואכלת אתם׃")
    assert text(11, 6).startswith("ואביטנו להשכיל")
    assert "על־על־צואר" in text(15, 10)
    assert "הגרים הגרים" in text(17, 21)
    assert text(18, 18).endswith("כי נדר נדר׃")
    assert text(19, 40).endswith("ובדברו את־האלה התיר את־הקהל׃")
    assert "שאול שאול" in text(22, 7)
    assert "שאול שאול" in text(26, 14)
    assert text(28, 31).endswith("בכל בטחון ולא יכלא׃")


def test_batch_twelve_preserves_printed_repetitions_and_verse_boundaries_in_matthew():
    source = dict(verses(read(ROOT / SOURCE / "matthew.json")))

    def text(chapter, verse):
        return re.sub(r"[\u0591-\u05bd\u05c1\u05c2]", "", source[chapter, verse]["text_nikud"])

    assert "לך לך אחרי השטן" in text(4, 10)
    assert text(5, 18).startswith("אמן אמן")
    assert "כן כן אין אין" in text(5, 37)
    assert "אדני אדני" in text(7, 21)
    assert "אדני אדני" in text(7, 22)
    assert text(8, 1).endswith("הלכו אחריו עם רב׃")
    assert text(8, 2).startswith("והנה מצורע")
    assert "כי־לא נראתה ולא נראתה" in text(9, 33)
    assert text(9, 34).startswith("והמפרשים אמרו בשר")
    assert text(11, 2).count("שלח") == 1
    assert text(15, 31).startswith("וירפא אותם")
    assert "לך־לך" in text(19, 21)
    assert "איש איש" in text(20, 9)
    assert "איש איש" not in text(20, 10)
    assert text(23, 7).endswith("רבי רבי׃")
    assert text(23, 37).startswith("ירושלים ירושלים")
    assert "לכן לכן" in text(25, 9)
    assert text(25, 27).endswith("את־אשר לי בתרבית׃")
    assert "(בזכריהו)" in text(27, 9)
    assert text(27, 46).count("אלי אלי") == 2
    assert "הנה הנה" in text(28, 11)
    assert text(28, 15).endswith("עד־היום הזה׃")
    assert "(וכאשר שלחני אבי" in text(28, 18)
    assert text(28, 20).endswith("עד־תכלית העולם אמן׃")


def test_batch_thirteen_preserves_printed_repetitions_and_verse_boundaries_in_luke():
    source = dict(verses(read(ROOT / SOURCE / "luke.json")))

    def text(chapter, verse):
        return re.sub(r"[\u0591-\u05bd\u05c1\u05c2]", "", source[chapter, verse]["text_nikud"])

    assert text(1, 1).startswith("כי־רבים הואילו להכין")
    assert "סביב סביב" in text(1, 65)
    assert text(1, 73).endswith("(לתת לנו)׃")
    assert "איש איש" in text(2, 3)
    assert "סביב סביב" in text(2, 9)
    assert "פנטיוס פילטוס" in text(3, 1)
    assert "לך לך אחרי השטן" in text(4, 8)
    assert "ויעלו על־הגג" in text(5, 19)
    assert text(5, 39).startswith("ואיש איש")
    assert "שבר אנכי כי זה" in text(7, 43)
    assert text(7, 45).startswith("נשיקה לא נתת לי")
    assert text(8, 24).count("רבינו") == 1
    assert "שנים שנים" in text(10, 1)
    assert "מרתא מרתא" in text(10, 41)
    assert "אדוננו אדוננו" in text(13, 25)
    assert text(13, 34).startswith("ירושלים ירושלים")
    assert text(14, 5).endswith("יפול בבור׃")
    assert text(14, 6).startswith("ולא כרגע ימשה אותו בו")
    assert text(17, 36) == "(שנים יהיו בשדה אחד ילקח ואחד יעזב)׃"
    assert "ולך לך" in text(18, 22)
    assert "יום יום" in text(19, 47)
    assert "שמעון שמעון" in text(22, 31)
    assert "וינשקהו (כי את־האות" in text(22, 47)
    assert text(24, 53).endswith("את־אלהים אמן׃")


def test_page_lexical_reviews_require_confirmed_unique_readings():
    from scripts.hutter.map_strongs import apply_page_reviews, normalize_hebrew

    rows = read(ROOT / "data/hutter/page_lexical_reviews.json")
    corrections = read(ROOT / LEDGER)["corrections"]
    index = disp.load_index(ROOT)
    decisions = {}
    apply_page_reviews(decisions, rows, corrections, index)
    assert decisions["ephesians", 5, 6, "המרדות"]["strong"] == "Hd/H4780"
    assert decisions["galatians", 4, 19, "לחולל"]["strong"] == "Hl/H2342"
    assert decisions["acts", 13, 13, "נפרד"]["strong"] == "H6504"
    assert decisions["corinthians1", 10, 17, normalize_hebrew("מתחברים")]["strong"] == "H2266"
    for row in rows:
        mapping = read(ROOT / f"data/hutter/strong_mappings/{row['book']}.json")
        verse = next(v for c in mapping["chapters"] if c["chapter"] == row["chapter"]
                     for v in c["verses"] if v["verse"] == row["verse"])
        word, = (w for w in verse["words"] if w["text"] == row["form"])
        assert word["strong"] == row["strong"]
        assert word["mapping_method"] == "manual_override"
        assert word["mapping_parse"] == row["morphology"]
        assert row["definition"] in word["mapping_evidence"]
        for changed in (dict(text_sha256="0" * 64), dict(source_image_sha256="0" * 64),
                        dict(form="א"), dict(strong="H1"), dict(prefixes=[] if row["prefixes"] else ["Hb"])):
            with pytest.raises(ValueError):
                apply_page_reviews({}, [{**row, **changed}], corrections, index)
        with pytest.raises(ValueError, match="Ambiguous"):
            apply_page_reviews({}, [row, row], corrections, index)
        pending = {**row, "review_status": "letters_confirmed"}
        with pytest.raises(ValueError, match="unconfirmed"):
            apply_page_reviews({}, [row], [pending], index)


def test_adjacent_galatians_readings_keep_original_dispositions_and_word_order():
    rows = read(ROOT / "data/hutter/dispositions/galatians.json")["dispositions"]
    original = {r["verse"]: r["disposition"] for r in rows
                if r["chapter"] == 4 and r["error_class"] == "ocr_disagreement"}
    assert {v: original[v] for v in range(14, 21)} == {
        14: "blocked", 15: "blocked", 16: "corrected", 17: "blocked",
        18: "corrected", 19: "corrected", 20: "blocked",
    }
    current = dict(verses(read(ROOT / SOURCE / "galatians.json")))
    assert current[(4, 16)]["text_nikud"].endswith("אֱמֶת אֲלֵיכֶם׃")
    assert "קִבַּלְתּוּנִי" in current[(4, 14)]["text_nikud"].split()


def test_galatians_plural_preposition_has_a_published_context_only_definition():
    from scripts.delitzsch.entry_publication import load_ledger, publication

    entry = read(ROOT / "data/dict/lexicon/custom_definitions.json")["D0946"]
    assert entry["mapping_scope"] == "instances_only"
    assert entry["publication"] == publication("D0946", entry, load_ledger())
    assert entry["publication"]["status"] == "approved"
    assert entry["definitions"][0]["text_en"] == "in you (plural)"
    assert entry["definitions"][0]["text_es"] == "en ustedes (plural)"


def test_caphtor_has_a_sourced_place_definition_in_both_lexicons():
    lexicon = ROOT / "data/dict/lexicon"
    entry = read(lexicon / "words/H3731.json")
    assert entry["definitions"] == read(lexicon / "words.json")["H3731"]["definitions"]
    definition, = entry["definitions"]
    assert "Caphtor" in definition["text_en"] and "Caftor" in definition["text_es"]
    assert "HebrewStrong.xml#H3731" in definition["review_reason"]


def test_blocked_finding_prevents_even_an_image_confirmed_assignment(monkeypatch):
    from scripts.hutter import map_strongs

    rows = read(ROOT / "data/hutter/page_lexical_reviews.json")
    row = next(r for r in rows if r["strong"] == "D0946")
    blocked = dict(book="galatians", chapter=4, verse=19, disposition="blocked")
    monkeypatch.setattr(map_strongs, "load_dispositions", lambda root: ([blocked], []))
    with pytest.raises(ValueError, match="unconfirmed"):
        map_strongs.apply_page_reviews({}, [row], read(ROOT / LEDGER)["corrections"], disp.load_index(ROOT))
