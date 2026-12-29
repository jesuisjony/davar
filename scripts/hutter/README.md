# Hutter Hebrew Pipeline

This package contains Davar-side tooling for the Elias Hutter Hebrew extraction work.

## Current State

- Migrated Shafan assets live under `data/hutter/staging/`.
- Existing JSON output is page-oriented: each verse includes `source_files`, usually one cropped page image like `000002.png`.
- The new experiment starts from that JSON and divides each page image into verse-level image candidates.

## Verse Image Experiment

Create a manifest only:

```bash
python -m scripts.hutter.verse_images matthew --manifest-only
```

Audit source mappings and structural edge cases without reading image pixels:

```bash
python -m scripts.hutter.verse_images all --audit-only
```

Create verse crops and a manifest:

```bash
python -m scripts.hutter.verse_images matthew
```

Preview one source page:

```bash
python -m scripts.hutter.verse_images matthew --source-files 000002.png
```

Compute crop boxes without writing cropped image files:

```bash
python -m scripts.hutter.verse_images all --crop-plan-only
```

Process every Hutter book that has both images and JSON:

```bash
python -m scripts.hutter.verse_images all
```

Outputs:

```text
data/hutter/verse_images/<book>/*.png
data/hutter/manifests/<book>_verse_images.json
```

Build the repeatable review report and local contact sheets:

```bash
python -m scripts.hutter.review_verse_images
```

Review outputs:

```text
data/hutter/review_reports/verse_image_review.json
data/hutter/review_reports/sheets/shortest_crops.png
data/hutter/review_reports/sheets/highest_edge_crops.png
data/hutter/review_reports/sheets/first_last_by_book.png
```

The review report also records source availability. As of this pass, the only
books processable by the verse-image pipeline are the books that have both
`staging/output/<book>.json` and `staging/data/images/hebrew_images/<book>/`.
The Old Testament JSON files currently have no local Hutter image folders in
this staging tree, and `laodikim` currently has local images but no matching
JSON source mapping.

The cropper currently uses the existing transcription JSON as the verse/page assignment source of truth. It does not call external OCR. It reads PNG pixels locally, detects the Hebrew column's vertical ruling lines, detects horizontal whitespace gaps in that Hebrew column area, and cuts column-width verse bands with padding so Hebrew content is not clipped. Pages that begin at verse 1 get extra header handling; pages that begin mid-chapter keep the top scan permissive so early verse text is preserved. Crop manifests also record structural notes for first verses, last verses, chapter-transition pages, and basic scan-quality metrics when pixel analysis is enabled.

Important limitation: this removes neighboring side columns, but some Hutter pages also include a Latin/Spanish gloss directly inside the Hebrew column under the Hebrew text. Those in-column gloss lines are still present in the current crops. Do not treat these as strict Hebrew-only crops until a second pass trims each verse band down to the Hebrew glyph block itself.

Use `--manifest-only` when reviewing source mappings without checking file existence. Use `--audit-only` when reviewing source mappings, missing images, first/last verse cases, and chapter transitions without reading image pixels. Use `--crop-plan-only` when validating segmentation on targeted pages before generating cropped PNGs.

## API OCR Pilot

Run a small dry run before spending API tokens:

```bash
.venv/bin/python -m scripts.hutter.process_verses_api colossians --limit 6 --batch-size 3 --dry-run
```

Process a small batch with checkpointing:

```bash
.venv/bin/python -m scripts.hutter.process_verses_api colossians --limit 6 --batch-size 3
```

The runner loads `OPENAI_API_KEY` from the environment or repo `.env`, compresses verse crops before upload, writes raw batch responses plus normalized per-verse rows, and skips already completed verse ids on later runs. Use `--ocr-preprocess --scale 2 --image-format png` only for targeted retries where niqqud fidelity is poor; it can cost materially more tokens per image.

Review the API output:

```bash
.venv/bin/python -m scripts.hutter.review_api_results colossians
```

Summarize all processed GPT OCR books and compare them to their manifests:

```bash
.venv/bin/python -m scripts.hutter.summarize_api_results --results-root data/hutter/api_results_gpt55
```

Outputs:

```text
data/hutter/api_results/<book>/batches.jsonl
data/hutter/api_results/<book>/results.jsonl
data/hutter/api_results/<book>/review.json
data/hutter/api_results_gpt55/summary.json
```

## Image-authoritative transcription QA (#155)

The transcription audit scans every verse, including words already assigned a
Strong number. It does not use Strong candidates to change Hebrew spelling.

```bash
.venv/bin/python -m scripts.hutter.audit_transcription --output data/hutter/review_reports/transcription_audit.json.gz
.venv/bin/python -m scripts.hutter.audit_transcription --apply-reviewed --output data/hutter/review_reports/transcription_audit.json.gz
.venv/bin/python -m scripts.hutter.map_strongs --write
bun run --cwd web generate-data
.venv/bin/python -m scripts.hutter.verify_transcription
.venv/bin/python -m pytest -q tests/test_hutter_transcription.py tests/test_hutter_map_strongs.py tests/test_hutter_verse_images.py
```

`transcription_corrections.json` stores exact before/after verses, reviewed spans,
page/crop locations, image SHA-256 hashes and evidence. Apply validates all image
and text preconditions before writing; repeat application changes nothing.
Each row has a `review_status`. `image_confirmed` means the letters and the
pointing were checked against the page. `letters_confirmed` means the letters,
word order and punctuation were checked, and the pointing is an unverified best
reading. The audit keeps every verse whose text comes from a `letters_confirmed`
row in the queue as a `pointing_unverified` finding. Rows apply in order, so a
later row for the same verse supersedes an earlier one; its `before` is the
earlier row's `after`. Apply and `map_strongs` check each page hash against
`data/hutter/image_index.json`, so no local page images are needed.
The report is gzip-compressed with a fixed timestamp for deterministic bytes;
inspect it using `gzip -dc data/hutter/review_reports/transcription_audit.json.gz`.
`transcription_summary.json` records the before/after metrics and export checks.

This pass inspected representative images in all 27 books, repaired 23 verses,
and corrected crop boundaries on four source pages. It does **not** establish
corpus-wide character accuracy. The remaining OCR disagreements, repeated-word
candidates and multi-page cases are explicitly queued for image review.
Alternate OCR sometimes contradicts the printed page: Galatians 3:9, Matthew
6:4, Revelation 12:8 and 2 Thessalonians 3:4 retain the printed Hutter forms.
NFC-equivalent sequences are counted separately from transcription errors.
Historical defective spellings are not normalized to Delitzsch.

The verifier compares the pre-pass snapshot `2fdb23cad` with this ledger, checks
that other verses are unchanged, and checks all repaired verses in mappings,
web chapter JSON and the mobile offline Hutter bundle. Generated bundles are
not tracked; regenerate them before running the verifier.

`map_strongs --write` regenerates every book and refuses a coverage drop. To
replace only verses explicitly tagged with issues 127, 155, 157, 411, 622 and 626 and keep every other
published mapping, run
`.venv/bin/python -m scripts.hutter.map_strongs --reviewed-transcriptions-only --write`.

### Finding dispositions (#157)

The page images live in the Hugging Face dataset `jhonnyisaacc/hutter` at a
pinned revision. `data/hutter/image_index.json` records the SHA-256 and size of
every page and verse crop there. The audit checks page evidence against this
index, not against the local disk. Rebuild the index from metadata only with
`--build-index`.

Every finding has a `finding_id` that does not depend on verse text, so it
survives a correction, and a `text_sha256` of the current verse. Reviews go in
`data/hutter/dispositions/<book>.json`, one file per book. A disposition is
`verified_current`, `historical_variant`, `corrected` or `blocked`. Each row
records the verse text hash, the image path and hash, a rationale and the
reviewer. A `corrected` row also gives the index of an image-confirmed entry in
`transcription_corrections.json`. The audit fails when a row is stale: the
finding is gone (only a `corrected` row may outlive its finding), the verse text
or image hash changed, or the correction is not applied. Each finding's
`status` is its disposition, or `requires_review`. The audit also writes
`review_reports/disposition_summary.json` with finding and distinct-verse
counts per class and status.

```bash
.venv/bin/python -m scripts.hutter.audit_transcription --fetch philemon
.venv/bin/python -m scripts.hutter.audit_transcription --fetch philemon --finding hutter:6d78c612ca4dde61
```

`--fetch` downloads only the verse crops of findings that still require review
into the ignored `data/hutter/verse_images/`. It skips files that already match
the index and fails when a download does not match it.
The 2 John crops on Hugging Face predate the #411 crop overrides. Until they
are regenerated and the index revision moves, `--fetch john2` replaces the local
crops cut from the current manifest with the old ones.

### Sharper scans for #157

The [Bayerische Staatsbibliothek manifest](https://api.digitale-sammlungen.de/iiif/presentation/v2/bsb10621608/manifest)
identifies Elias Hutter’s 1599 polyglot, volume 1. It covers Matthew through
Acts. The Hebrew column sits above the Spanish text for each verse.

`data/hutter/mdz_bsb10621608.json` pairs HF page hashes with MDZ JPEG names
and hashes. The page number in the JPEG name is the IIIF scan number. For
example, HF Matthew pages 2, 4 and 40 match scans 22, 24 and 66. The offsets
change within books. The first pass matched local image features with SIFT
and retained page transforms with at least 20 RANSAC inliers. Six HF pages
with blocked findings lacked a reliable match. They are Matthew 64, John
84, 242, 244 and 252, and Acts 18.

The [volume 2 manifest](https://api.digitale-sammlungen.de/iiif/presentation/v2/bsb11203031/manifest)
dates the second volume to **[1600]**. The [Ulm City Library catalogue](https://stadtbibliothek.ulm.de/-/media/bibliothek/downloads/buch-des-monats/2013/novum-testamentum.pdf)
describes the two-volume edition as 1599/1600. The Munich copy opens with
Acts. The [Romans title leaf](https://api.digitale-sammlungen.de/iiif/image/v2/bsb11203031_00341/full/full/0/default.jpg)
names Elias Hutter on scan 341.

`data/hutter/mdz_bsb11203031.json` uses the same format and inlier threshold
for the epistles and Revelation. Its 524 HF pages map to 523 scans. HF
Revelation pages 150 and 152 both match scan 1438. Use the manifest in the
index that contains the HF path to identify the volume. The audit rejects
a path listed in both indexes.

An index entry records page alignment only. An `mdz` field on a disposition
records a visual check of that finding. A verified repetition or consonant
reading leaves the separate pointing decision intact. When a repair removes
an OCR disagreement, the ledger keeps its original finding ID in the
evidence. A remaining disagreement about marks gets its own ID.

To check a local copy, run these commands in the directory containing the
1,470 volume 1 JPEGs or the 1,444 volume 2 JPEGs. The list digest must match `sha256_list` in the index.

```bash
LC_ALL=C sha256sum [0-9][0-9][0-9][0-9][0-9].jpg | sha256sum
```

Fetch individual scans using the five-digit number in the IIIF URL, for
example [scan 00022](https://api.digitale-sammlungen.de/iiif/image/v2/bsb10621608_00022/full/full/0/default.jpg).
Keep the images outside Git.

## API morphology review (audit-only)

The deterministic queue can be sent to an OpenAI-compatible endpoint for a
closed-set second opinion. The model may select only a candidate already in
`morphology_review_queue.json`, or abstain. The runner never writes Hutter
mappings and records raw responses in a checkpoint JSONL file.

Inspect the first request without network access:

```bash
python -m scripts.hutter.review_morphology_api --limit 8 --dry-run
```

Run a small OpenRouter pilot with the cost-conscious DeepSeek model:

```bash
OPENROUTER_API_KEY=... \\
python -m scripts.hutter.review_morphology_api \\
  --model deepseek/deepseek-v4-flash-0731 --limit 100 --batch-size 8
```

Use MiMo as a second opinion on disagreements rather than on the whole queue:

```bash
OPENROUTER_API_KEY=... \\
python -m scripts.hutter.review_morphology_api \\
  --model xiaomi/mimo-v2.5 --limit 100 --batch-size 4 \\
  --output data/hutter/review_reports/morphology_mimo_proposals.jsonl \\
  --summary data/hutter/review_reports/morphology_mimo_summary.json
```

`proposed` rows are suggestions for a later validation step; `abstain` and
`error` rows must not be treated as mappings. Evaluate proposals against a
held-out reviewed set before applying anything to the corpus. The prompt and
parser enforce the closed candidate set, JSON shape, and explicit abstention.

### Read-only review queue for #157 and #125

Run `python -m scripts.hutter.review_queue > /tmp/hutter.json`. Add
`--cache /path/to/dataset` for a local snapshot containing `hebrew/<book>/*.png`.
Missing files stay outside verified_files. A hash mismatch aborts generation.
The queue rebuilds the audit, lists structural and pointing flags before
consonant disagreements, and retains crop coordinates, page hashes and stable
finding IDs. Look up the two readings by ID in the transcription audit. An
empty difference list can mean no whole-verse comparison is possible.
A page hash authenticates bytes against the index only. Adjudicate in the
existing disposition workflow. Never infer a historical variant from OCR.

The separate mapping snapshot counts methods, including provisional assignments.
Unresolved rows use one-based word positions and consonantal search forms.
Each unresolved occurrence lists `pending_findings` awaiting review and
`blocked_findings` that a reviewer could not clear. Both lists refer to the
whole verse. Empty lists alone do not establish a reviewed reading or definition.

Page reviews require an image-confirmed correction with no blocked finding
on that verse. For a custom whole form, use `custom_definitions.json#D…` in
`page_lexical_reviews.json` and record the publication decision in
`data/delitzsch/review/decisions/lexicon.jsonl`. Keep occurrence-specific
forms out of global matching with `mapping_scope` set to `instances_only`.
Galatians 4:19 uses D0946 for the plural prepositional form בָּכֶם׃.

The [archive item](https://archive.org/details/hutter-polyglot) identifies
the 1599 Nuremberg printed New Testament. Page 3 of its original
`0.1 - Nuremburg cover page.pdf` (catalog SHA-1
`c473bcfa1f67be4a35bc139fb83bec5c1fbf2b1e`) names Hutter and dates the
twelve-language printing to 1599. Page 1 carries a Bristol Baptist College
library stamp. This does not establish the full custody history or prove the
identity of every derived crop. The historical printing is public domain.
The archive metadata supplies no explicit scan license. The public
[dataset](https://huggingface.co/datasets/jhonnyisaacc/hutter/tree/0448fc8161a2f612f19264569061679a06c34397)
declares CC0-1.0 for its contribution. Do not extend that declaration to
third-party material. The queue contains references and hashes without scans.
