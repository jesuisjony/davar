# French and Spanish interlinear review

[PR #772](https://github.com/jesuisjony/davar/pull/772) merged as dfe2384c379365547bd888781436bbbf3aec4ae5. Refs #723.

## Estimate and selection

The preceding independent review (seed 3797664979) flagged 13 of 200 contextual pairs. Extrapolating to the 403,197 pairs on 524711496 gives roughly 26,200 potentially incorrect pairs. A 95% Wilson interval spans about 15,500 to 43,600, assuming consistent review and uniform sampling. This interval does not account for reviewer error.

The final detector on 524711496 flagged 9,253 positions in 7,304 verses. In the design sample it caught all 13 flagged pairs and marked five passes. In seed 723101434 it caught four of 13 flags whose triplets still matched the build. Prior corrections affect this comparison. Detector matches are candidates, not an estimate of the error rate.

## Generation and review

The run cached 2,445 new proposals for 2,232 distinct positions, including retries with different hints or models. It retained the 155 pilot entries. Targets included prior flags, relative clauses, agreement, missing articles, blessings, negative polarity and verb gender. The detector changed during selection to exclude fixed phrases and names. The generator rejected malformed batches. Different batch sizes reused completed targets.

Codex reviewed model output for contextual meaning, inflection, alignment and duplication of neighboring glosses. Many rejected proposals dropped prepositions or repeated the relative pronoun. Gemini 2.5 Flash Lite supplied 652 accepted changes and Qwen 3.8 Flash supplied 18. These 670 model-generated pairs across 56 books received D60 Codex review. No human review is claimed.

Coverage remained 279,178/306,784 in Hebrew OT and 124,019/136,885 in Greek NT. Only three-language contextual cells count. English, null positions and row lengths were unchanged. The offline rebuild reproduced all 66 books byte for byte.

## Reproduction

Check out dfe2384c379365547bd888781436bbbf3aec4ae5. Copy audit.py and sheet.py from this evidence branch into an empty directory outside the repository. Set EVIDENCE to that directory. Run from the repository root.

```sh
PYTHONPATH=. python3 "$EVIDENCE/audit.py" 1165729930
PYTHONPATH=. python3 "$EVIDENCE/sheet.py" "$EVIDENCE/1165729930/sample" "$EVIDENCE/context.txt"
```

The audit compares each cell with 524711496 and draws 200 pairs uniformly without replacement in OT then NT reader order. It does not exclude earlier samples. Indices start at zero. A fresh Codex reviewer inspected each target and its verse. Either language can flag a pair. Normal interlinear order, valid alternate readings and neighboring errors alone do not count.

## Fresh result

[Review results](1165729930/review-summary.md) for seed 1165729930 show 15 flags in 200 pairs (7.5%). This exceeds the target of at most four flags. The OT contributed nine flags in 134 pairs and the NT six in 66. Only item 62, Judges 10:9 at index 9, differed from the starting build. It passed.

A perfect correction of 670 errors would reduce the corpus rate by at most 0.17 percentage points. The difference between the two samples cannot establish a regression or an improvement. At the baseline point estimate, reaching 2% would require roughly 18,100 net corrections. Two more rounds at this size would still fall well short. A wider pass would need to validate agreement against translated nouns, including nonadjacent modifiers, and evaluate preposition and pronoun roles across the corpus.

## Production

[Release 1.92.3](https://github.com/jesuisjony/davar/pull/773) merged automatically as 223350d72c1898e35f1df7cd45a5afcb5cca5868. [GitHub recorded success](https://github.com/jesuisjony/davar/actions/runs/52620374422) for deployment 8943079801. The [live comparison](production.txt) confirms byte-identical John, Mark, Genesis and Romans JSON on davar.bible and origin/main. French and Spanish interlinear glosses rendered at 1280×900 and 390×844 for John 1:1, Mark 11:2, Genesis 1:10 and Romans 8:28.
