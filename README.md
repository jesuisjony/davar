# French and Spanish contextual gloss review

The baseline is c72c243f8 (#747). The first revision is 232a736a4. The comparison checks each book, verse key, row length, null, English value and existing language slot. It counts only stored three-language cells. The denominator includes unmatched source words. No dictionary fallback contributes to the numerator.

The original D60 Codex audit is in 20261229141. Its corrections table is a regression check. Each later directory is a new draw named for its seed. The sampling frame is all paired contextual positions in reader order, OT then NT, excluding positions from earlier draws. Indices are zero-based. Count a defect in either language once. Four flags out of 200 meet the limit. Each draw measures its own build and has sampling uncertainty.

Run the following from the source checkout with the evidence directory outside it. To reproduce a draw, include only earlier sample directories in the evidence copy.

```sh
PYTHONPATH=. python3 "$EVIDENCE/audit.py" "$SEED"
PYTHONPATH=. python3 "$EVIDENCE/sheet.py" "$EVIDENCE/$SEED/sample" /tmp/verse-context.txt
```

The review uses the marked word in the original verse and the surrounding interlinear glosses. Missing translations or defects confined to neighbors do not count. Ordinary contractions, word order and valid stylistic variants are acceptable.

English glosses derive from STEPBible TAGNT and TAHOT. See [attribution and licensing](https://github.com/jesuisjony/davar/blob/c72c243f8/docs/interlinear-source-licenses.md). French and Spanish use rules and Codex-reviewed forms under D60.
