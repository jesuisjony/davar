# French and Spanish contextual gloss review

Refs #723

## Model selection

We matched ten prior Codex draws to the English, French and Spanish still present at a149b7640. The 1,808 distinct matches included 45 flagged positions. The models saw the same target markers, source words, morphology and contextual glosses. The prompts omitted prior verdicts and reasons.

One response had an invalid index, one was filtered and one was truncated. We excluded the same three batches for all models. On 1,760 common positions, 43 were flagged. A detection means a changed pair at the target position. It does not imply that the replacement is correct.

| Model | True positives | False positives | Recall | Precision |
| --- | ---: | ---: | ---: | ---: |
| Claude Haiku 5.5 | 24 | 736 | 55.81% | 3.16% |
| GPT-5 mini | 17 | 747 | 39.53% | 2.23% |
| Gemini 3.8 Flash | 11 | 109 | 25.58% | 9.17% |

Haiku detected the most errors. This was a single comparison on previously reviewed positions. The calibration rate is not an estimate of the residual error rate. The corpus pass grouped multiple targets per verse and explicitly requested changes only.

## Corpus review

The sweep covered 398,929 contextual pairs in 2,702 batches. It omitted prior approvals and excluded verses containing the protected entry. The queue put detector candidates and prior error patterns first. Checks rejected malformed output, repeated or invalid indices, unchanged pairs and obvious neighbor copies. Codex reviewed proposals in verse context under D60. Only accepted replacements that replayed against the source entered the build.

## Reproduction

Run the scripts from the release checkout with PYTHONPATH set to the repository root. Copy audit.py to an empty directory and run it with a seed as its argument. It checks positional invariants against a149b7640, counts contextual pairs without fallback and draws 200 pairs without replacement. Run sheet.py with the sample file and an output path to view the target and its neighbors. Each review flags a pair when either language has a substantive error. Different seeds are independent draws and can overlap.

Codex reviewed 17,850 of 21,412 screened proposals in 22 batches. The remaining proposals failed additional checks for formatting-only changes, lost conjunctions, object markers or excessive expansion. Of 4,140 provisional approvals, we withheld nine after further review and three because source definitions were unavailable for replay. The result was 2,758 OT and 1,370 NT corrections. The comparison file records coverage and counts by replacement.

An independent check of 120 provisional approvals identified three problematic changes and three neutral edits. All six were withheld. These checks were separate from the post-release samples.

## Release 1.92.6

[PR #780](https://github.com/jesuisjony/davar/pull/780) merged as f9ce962f34f167f14a41ff84ee8dfe2ec0e2a7ce. [Release #781](https://github.com/jesuisjony/davar/pull/781) merged automatically as e0315500dbccd27837c6d7cfd2751fa7e80e5a92. Both samples were drawn after the release merged.

| Seed | Hebrew OT flags | Greek NT flags | Pairs flagged |
| --- | ---: | ---: | ---: |
| [7218263553](7218263553/review.tsv) | 18/144 | 8/56 | 26/200 (13%) |
| [6375069469](6375069469/review.tsv) | 12/136 | 8/64 | 20/200 (10%) |

Both draws exceeded the 2% target. Three sampled positions changed in this round. Two passed. In Matthew 12:10, position 16, Spanish changed from él to lo. The reviewer flagged the unchanged French lui as the direct object of accuser. These samples measure remaining errors across all contextual pairs. They contain too few edited positions to estimate the accuracy of the corrections.

All four production books matched origin/main. Each line in production.txt gives the book, repository SHA-256, live SHA-256 and JSON equality. The production record reports workflow status. The file comparison independently checks hosted data. We viewed all 16 French and Spanish captures of John 1:1, Mark 11:2, Genesis 1:10 and Romans 8:28 at 1280×900 and 390×844 with Interlinear enabled. Long verses extend below the mobile viewport.
