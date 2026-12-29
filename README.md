# Contextual interlinear coverage, batch 4

Compared 277b7ea9d with ef7f0e773. The denominator includes all 443,669 reader words. Dictionary fallback contributes zero slots. The generator uses STEPBible revision 5de0a47f35f0fc13dfe1430d104e5db8a4285f9c.

| Corpus | EN | FR | ES |
| --- | --- | --- | --- |
| Hebrew OT | 98.40% → 98.40% | 73.92% → 76.93% | 73.92% → 76.93% |
| Greek NT | 100% → 100% | 75.98% → 80.89% | 75.98% → 80.89% |
| Overall | 98.89% → 98.89% | 74.55% → 78.15% | 74.55% → 78.15% |

The comparison matched every book, verse key, row length, English value and null position. All 330,775 existing FR/ES pairs remain populated. Agreement and wording corrections changed 2,151 pairs in place. Added 15,949 pairs. Each target language has 227,909 rule-derived and 118,815 Codex-reviewed glosses under D60.

## Codex review

The audit samples paired slots without replacement in registry, verse and word order using Python random.Random(seed).sample. Indices are zero-based. A defect in either language flags the pair. Word glosses can be fragments. Review included nearby words for agreement, sense and idiom.

- audit.tsv uses seed 72341229 after an exploratory pass on the earlier vocabulary. It contains 141 OT and 59 NT pairs. Ten flags before corrections, two after rechecking the same positions. The two unresolved time demonstratives are in Deuteronomy 3:8 and Isaiah 27:12.
- holdout.tsv uses a fresh seed 47231229 and a separate Codex review of 122 OT and 78 NT pairs. Eight flags before corrections, zero after rechecking those positions. The final two columns record the corrected output.

Rechecks measure the remaining defects in those samples. They do not estimate corpus accuracy. No human review is claimed.

## Reader

The web directory contains Chrome screenshots with Interlinear enabled and the corresponding word cards. Hutter remains plain. The header directory documents ordinary word-card navigation to Proverbs 1:7 on Expo web and web, plus a French deep link. Private translations were unavailable locally.
