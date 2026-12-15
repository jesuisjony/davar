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
