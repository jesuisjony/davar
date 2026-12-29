# French and Spanish contextual gloss audit

The comparison uses a559167e5 as the baseline. Each language count includes only three-language cells and uses all source words as its denominator. The audit compares every row, null, English value and language slot.

The seed directory records the build and a uniform sample without replacement from all 403,197 paired positions in OT then NT reader order. Prior samples are eligible. Indices start at zero. Each pair counts once if either language fails the D60 rubric. Four flags out of 200 meet the limit.

To reproduce the sample, check out the recorded build and copy audit.py and sheet.py to an empty directory outside the checkout. Run these commands from the checkout with EVIDENCE set to that directory and SEED set to the directory name of the draw.

```sh
PYTHONPATH=. python3 "$EVIDENCE/audit.py" "$SEED"
PYTHONPATH=. python3 "$EVIDENCE/sheet.py" "$EVIDENCE/$SEED/sample" /tmp/verse-context.txt
```

## Results

| PR | Merge | Seed | D60 flags |
| --- | --- | --- | --- |
| [#757](https://github.com/jesuisjony/davar/pull/757) | ed4d27178 | [72381432](https://github.com/jesuisjony/davar/tree/evidence/issue-723-coverage8/72381432) | 22/200 (11%) |
| [#760](https://github.com/jesuisjony/davar/pull/760) | a559167e5 | [72391433](https://github.com/jesuisjony/davar/tree/evidence/issue-723-coverage9/72391433) | 19/200 (9.5%) |
| [#765](https://github.com/jesuisjony/davar/pull/765) | a7425825d | [723101434](723101434) | 23/200 (11.5%) |

All three rounds passed full verification on PostgreSQL port 55723. The final independent sample exceeded the four-flag limit. Keep #723 open. The three samples do not establish a sustained reduction.

[Release #766](https://github.com/jesuisjony/davar/pull/766) merged automatically as b27261be4. [GitHub production status](https://github.com/jesuisjony/davar/actions/runs/52599296914) recorded success. The [separate comparison](production.txt) found matching live and origin/main bytes for John, Mark, Genesis and Romans.
