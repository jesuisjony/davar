# French and Spanish interlinear model pilot

[PR #769](https://github.com/jesuisjony/davar/pull/769) merged as 4811555b086785f4dc947499aff08824b068714e. Refs #723.

## Generation and selection

The pilot used the same ten previously flagged positions for each model. Codex selected four Qwen 3.8 Flash proposals and one Gemini 2.5 Flash Lite proposal for publication. Qwen 3.5 Flash returned ten empty answers. These counts describe which proposal won each position, including cases with multiple plausible answers. The prompts differed slightly in target formatting.

For example, Qwen 3.8 Flash kept the definite plural in Isaiah 36:12 and translated just the verb in Luke 1:15. Gemini supplied the familial sense of the Spanish noun in 2 Timothy 1:2. Both models could absorb neighboring words or follow misleading English. Codex rejected those proposals.

The expanded run included article, object-marker, demonstrative and preposition candidates. Some requests included short editorial hints. Across all runs, the cache contains 155 responses at 92 unique positions. Codex D60 review accepted 26 model-generated pairs, 22 from Gemini and four from Qwen. Ten replace pairs flagged in seed 723101434. Sixteen address similar problems elsewhere. No human review is claimed.

## Reproduction

Check out the merge above and copy audit.py and sheet.py to an empty directory outside the checkout. Set EVIDENCE to that directory. Run the following commands at the repository root.

```sh
PYTHONPATH=. python3 "$EVIDENCE/audit.py" 3797664979
PYTHONPATH=. python3 "$EVIDENCE/sheet.py" "$EVIDENCE/3797664979/sample" "$EVIDENCE/context.txt"
```

The audit compares every English gloss, row length, null and slot against df5a243b5. Coverage counts only three-language cells over all source words. It stayed at 279,178/306,784 OT and 124,019/136,885 NT. The sample draws uniformly without replacement across all 403,197 paired cells in OT then NT reader order. Previous draws do not affect eligibility. Indices start at zero.

## Independent D60 review

Seed 3797664979 was drawn after merge. A fresh Codex reviewer read 134 OT and 66 NT targets in verse context. A pair fails if either language is wrong, misleading, ungrammatical or missing a required inflection. Interlinear word order, contractions, explicit articles, minor stylistic differences and correct alternate readings are allowed. Errors confined to neighboring slots do not count. The target allows at most four flags.

Codex flagged [13 of 200 pairs](3797664979/review-summary.md) (6.5%), including nine OT and four NT. The sample missed the 2% target. None of the 26 edited positions appeared in the draw. The difference from 23/200 in the preceding sample cannot be attributed to these edits.

## Release

[Release #770](https://github.com/jesuisjony/davar/pull/770) merged automatically as 52471149605f57d632810d7953950f8ffe91b210. GitHub recorded [production status](https://github.com/jesuisjony/davar/actions/runs/52608225786) for deployment 8941571733. The workflow records status only. A separate [live comparison](production.txt) confirmed matching bytes for John, Mark, Genesis and Romans against that revision of origin/main.
