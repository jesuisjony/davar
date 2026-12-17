# Page review before lexical assignment

This review covers the eight unresolved occurrences without a pending finding on the same verse in the #595 queue at 87a37488. The absence of a flag does not establish an accurate transcript. All six source PNGs matched their full SHA-256 entries in `data/hutter/image_index.json` before visual comparison. The abbreviations below are lookup aids.

Use the [pinned dataset](https://huggingface.co/datasets/jhonnyisaacc/hutter/tree/0448fc8161a2f612f19264569061679a06c34397/hebrew) and the book's verse manifest under `data/hutter/manifests/`. Check the numbered Hebrew block against the staging JSON. Word positions refer to the current mapping, starting at one. Review the entire verse before reusing a position after edits.

| Passage | Positions | Page under hebrew/ | SHA-256 prefix | Visual comparison and next decision |
| --- | --- | --- | --- | --- |
| Acts 2:42 | 5 | acts/000022.png | 87e17eeb40a8 | The opening verb differs from staging. The target consonants near the bread phrase appear plausible. Recheck the first line and the pointing of the target before selecting a sense. |
| Acts 8:32 | 1 | acts/000096.png | 3eb7e7c4329a | The opening form appears consistent. Recheck the initial letter of the sheep comparison on the following line. A parallel translation cannot settle the opening lemma. |
| Acts 19:33 | 1, 7, 9 | acts/000230.png | 53a0bd28dbcf | The opening verb and the word before the reference to the Jews differ visibly. Recheck both spellings of Alexander and the closing clause. Hold all three assignments together until the verse has been resegmented. |
| Acts 24:22 | 7 | acts/000288.png | 3c460ec6b868 | The printed block opens with the name Felix. Staging separates the opening and places a name later. Reconstruct word boundaries and name location before attempting an identity match. |
| Ephesians 5:6 | 16 | ephesians/000032.png | c04f23ce9d3a | The final consonantal form appears consistent. Review article segmentation and the noun sense independently. |
| Galatians 4:19 | 4 | galatians/000030.png | fa9b9f1386e5 | The target consonants at the end of the first line appear consistent. Check pointing, verb stem and prefixed preposition before lexical selection. |

Return Acts to transcription review first. For the other two passages, verify the printed reading before testing lexical candidates. Record a second reading and a page-bound disposition for disputed words. If a correction changes the token sequence, rebuild the mapping and rerun the identity checks before attaching a definition. No row here is a disposition, correction, verified lemma or authorization to publish.

## Second visual reading (#622)

Codex inspected the numbered Hebrew text on each of the six full source pages listed above on Dec 17, 2026. The original PNG bytes matched the pinned SHA-256 values before magnification. The [ledger](../data/hutter/transcription_corrections.json) records exact text, crop, reviewer, hash and rationale. This supersedes the preliminary readings and positions above.

| Passage | Decision | Confidence and remaining evidence |
| --- | --- | --- |
| Acts 2:42 | Restore the opening verb and revise the bread phrase | High for letters. Obtain a sharper impression of the dots below waw and shin. |
| Acts 8:32 | Restore kaf in the comparison and revise vowels | High for letters. Resolve pe dots in the last word. |
| Acts 19:33 | Restore the verbs, both names and the closing clause | High for letters. Check overlapping marks under het and waw on line two. |
| Acts 24:22 | Reconstruct the five lines starting with Felix | High for letters. Resolve crowded marks on the name. |
| Ephesians 5:6 | Restore maqaf placement and the final noun | High for text and marks. The final noun ends with dalet, waw and taw. |
| Galatians 4:19 | Restore the opening vowels and full spelling of the third word | High for text and marks. The fourth word retains its prefixed lamed. |

The [finding dispositions](../data/hutter/dispositions/) distinguish image-confirmed corrections from the four Acts readings that remain blocked for pointing. Automatic remapping after resegmentation does not establish reviewed lexical identity. This sample cannot establish accuracy elsewhere.

## Lexical decisions (#623)

The [occurrence records](../data/hutter/page_lexical_reviews.json) carry the full page and verse hashes. The mapper requires a confirmed correction, a unique exact form in that verse and a matching lexicon entry. A changed reading requires renewed adjudication.

- Ephesians 5:6. The article and abstract noun complete the construct chain. Retain the [H4780 rebellion sense](../data/dict/lexicon/words/H4780.json) as a reviewed decision.
- Galatians 4:19. The prefixed Polel infinitive governs the children and describes labor until formation. Use [H2342, BDB “bring forth”](../data/dict/lexicon/roots/H2342.json). The final preposition with suffix in this verse remains unresolved in the mapping report.
- Acts. The four page readings still lack confirmed pointing. Old positions were invalidated by retokenization. No inferred identity in these passages counts as reviewed.

Run the reviewed-only regeneration and static generation described in the [pipeline notes](../scripts/hutter/README.md), then run `python -m scripts.hutter.verify_transcription` to compare exact word identities and dictionary definitions between the generated site and offline bundles.

## Adjacent findings on Galatians page 000030 (#626)

Codex also read the other six numbered blocks on the same pinned page. Galatians 4:16 puts truth before the addressee. Galatians 4:18 uses a single word for “alone” and the longer spelling of the following verb. Both are high-confidence corrections. Their former OCR findings and the remaining pointing disagreements share the same correction references.

The letters of 4:14, 15, 17 and 20 are clear enough to restore the text. The [dispositions](../data/hutter/dispositions/galatians.json) identify crowded or obscured marks that still need a clearer impression. The ledger records best readings of those marks with the status `letters_confirmed`.

The mapper initially stopped because the count of mapped tokens fell by three. Comparing the old and new verses showed that the corrected readings leave seven unresolved words in these six verses, up from four. In particular, a false split in 4:14 had given the detached suffix an unrelated lexical assignment. The changed words in 4:15, 17 and 20 must also stand on their own evidence. After reviewing the six diffs, the first regeneration used the mapper’s explicit coverage-review option for those replacements. Subsequent runs use the usual reviewed-only command. No identity was copied to keep the count unchanged.

## Reusing printed evidence for six OCR findings (#636)

The [ledger](../data/hutter/transcription_corrections.json) records the original before and after text, numbered verse crop, page hash and inspection notes. This pass reused those high-confidence readings from [#156](https://github.com/jesuisjony/davar/pull/156) and [the later pair of repairs](https://github.com/jesuisjony/davar/commit/456e9e24a9437ee9cf8c84f2da02b98d83353b1c). It did not inspect new scans or change the Hebrew. The [dispositions](../data/hutter/dispositions/) refer to zero-based ledger entries 19 through 24. The current text, crop path, crop box and indexed page digest match each entry.

| Verse | Page | Evidence that resolves the OCR disagreement |
| --- | --- | --- |
| Acts 13:13 | 000150 | The clause names the city and describes John separating from the group. |
| John 8:28 | 000104 | The printed form הוה differs from the alternate הוא. |
| John 10:31 | 000134 | A finite verb precedes the object marker and plural stones. |
| Mark 3:8 | 000024 | The list joins Sidon to Tyre without repeating the preposition. |
| 2 Corinthians 11:27 | 000072 | Both the second and third lines repeat the frequency phrase. |
| Revelation 17:3 | 000104 | The third line gives the color as purple. |

The earlier evidence for 1 Corinthians 6:1 and Hebrews 12:20 settles narrower questions. It does not resolve the conflicting verbs. Check the line after the opening repetition in 1 Corinthians and the touching clause in Hebrews before accepting either alternate reading.

Two separate [lexical reviews](../data/hutter/page_lexical_reviews.json) use the existing confirmed text. Only the two corresponding ledger entries explicitly carry their original issue number, #155, for reviewed regeneration.

- Acts 13:13. The singular subject John and the following separation phrase support the Niphal perfect of [H6504](../data/dict/lexicon/roots/H6504.json).
- 1 Corinthians 10:17. The plural participle agrees with the pronoun following it. The shared loaf supports the reciprocal sense of [H2266](../data/dict/lexicon/roots/H2266.json). The [prior disposition](../data/hutter/dispositions/corinthians1.json) already covers this verse on page 000070.

Regenerating Acts 13:13 also changed two automatic name matches. The departure clause starts from Paphos (Hm/D0334) and the named person who separates is John (D0708). Both match the [custom definitions](../data/dict/lexicon/custom_definitions.json). Their methods remain an attested pointed form and an aligned name, respectively. Neither contributes to the count of manually reviewed verbs.
