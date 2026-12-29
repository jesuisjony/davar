# Contextual interlinear coverage, batch 6

Compared cda02ea54 with 38b46e044 across 443,669 reader words. Every verse key, row length, empty position and English gloss was preserved. All 368,572 existing FR/ES pairs remain populated in their original positions. Added 34,623 pairs and revised 2,837 in place. Each language has 271,944 rule-derived and 131,251 Codex-reviewed slots. Dictionary fallback contributes zero.

| Corpus | EN | FR | ES |
| --- | --- | --- | --- |
| Hebrew OT | 98.40% → 98.40% | 82.29% → 91.00% | 82.29% → 91.00% |
| Greek NT | 100% → 100% | 84.83% → 90.60% | 84.83% → 90.60% |
| Overall | 98.89% → 98.89% | 83.07% → 90.88% | 83.07% → 90.88% |

## Audit

Codex reviewed 200 random pairs in verse context, 146 OT and 54 NT. Python random.Random(72361229).sample selected slots without replacement in registry, verse and word order before the corrections. The index is zero-based. An error in either language flags the pair. There were 16 flags (8%, 14 French and 15 Spanish). Corrections included the preposition after believing, dependent villages, time demonstratives and accusative reflexives. The final columns of audit.tsv record the recheck. Zero flags remained on the same 200 positions. This measures fixes to the sample and cannot establish a corpus-wide error rate. No human review is claimed.

## Reader

Chrome captured John 1:1, Genesis 1:1 and Hutter John 1:1 with Interlinear enabled in EN, FR and ES. The web folder includes word cards. Some licensed verse translations were unavailable locally. See the [batch 4 header check](https://github.com/jesuisjony/davar/tree/evidence/issue-723-coverage4/header) for ordinary navigation on Expo web and web.

Lynkeus passed all 45 Interlinear and 12 word-card steps. The word-card case navigated from Genesis 1:1 through Instances to Proverbs 1:7 and found the Proverbs location chip.
