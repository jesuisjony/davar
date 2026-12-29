# French and Spanish contextual gloss audit

The comparison uses a559167e5 as the baseline. Each language count includes only three-language cells and uses all source words as its denominator. The audit compares every row, null, English value and language slot.

The seed directory records the build and a uniform sample without replacement from all 403,197 paired positions in OT then NT reader order. Prior samples are eligible. Indices start at zero. Each pair counts once if either language fails the D60 rubric. Four flags out of 200 meet the limit.

To reproduce the sample, check out the recorded build and copy audit.py and sheet.py to an empty directory outside the checkout. Run these commands from the checkout with EVIDENCE set to that directory and SEED set to the directory name of the draw.

```sh
PYTHONPATH=. python3 "$EVIDENCE/audit.py" "$SEED"
PYTHONPATH=. python3 "$EVIDENCE/sheet.py" "$EVIDENCE/$SEED/sample" /tmp/verse-context.txt
```
