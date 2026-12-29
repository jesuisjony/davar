# Contextual interlinear coverage, batch 5

Compared 82ddb0d4b with e845f332e across all 443,669 reader words. English, nulls, row lengths and positions are unchanged. Dictionary fallback contributes zero. Every one of the 346,724 previous FR/ES pairs remains at the same index. Added 21,848 pairs and revised 723 in place. Each language has 247,695 rule-derived and 120,877 Codex-reviewed slots.

| Corpus | EN | FR | ES |
| --- | --- | --- | --- |
| Hebrew OT | 98.40% → 98.40% | 76.93% → 82.29% | 76.93% → 82.29% |
| Greek NT | 100% → 100% | 80.89% → 84.83% | 80.89% → 84.83% |
| Overall | 98.89% → 98.89% | 78.15% → 83.07% | 78.15% → 83.07% |

## Audit

Codex reviewed 200 randomly selected pairs in verse context, 140 OT and 60 NT. The sample uses Python random.Random(72351229).sample without replacement over translated slots in registry, verse and word order before audit corrections. The index is zero-based. A defect in either language counts once. There were 18 flags (9%, FR 17 and ES 12). All 18 also occurred in the previous build. Corrections include target-language adjective agreement, plural days, verbal gender and contextual phrases. See audit.tsv for original values and rechecked values. No flags remained in these 200 positions. Same-sample results measure regression fixes and cannot establish a corpus-wide rate. No human review is claimed.

## Reader

Chrome captured John 1:1, Genesis 1:1 and Hutter John 1:1 with Interlinear enabled in English, French and Spanish. Word cards were opened. Hutter retained plain text. Available verse translations depend on local data.

Lynkeus timed out on initial host attachment. Its automatic retry passed all 45 Interlinear steps. The word-card case passed all 12 steps. The title behavior is unchanged since the [batch 4 header check](https://github.com/jesuisjony/davar/tree/evidence/issue-723-coverage4/header).
