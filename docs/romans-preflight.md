# Romans pilot preflight · Spanish

**Hold at the offline fixture.** This inventory measures structural coverage. Numeric agreement alone cannot establish equivalence. No provider received a passage. No reviewer has assessed adequacy, terminology, morphology, fluency or theological meaning. Review time and error rates are unknown.

## Replay

From the checkout root run the following with a fresh private output directory.

```sh
python3 -m scripts.romans_inventory
python3 -m scripts.translation_review ../romans-offline > ../first.json
python3 -m scripts.translation_review ../romans-offline > ../replay.json
cmp ../first.json ../replay.json
```

The inventory hashes the ordered JSON content of the 16 SBLGNT chapter files, preview lexicon and TTH book using canonical serialization. The test pins the combined digest. The [alignment fixture](romans-evidence.md) separately pins raw input bytes. At bf70c1f0 the Romans 6:14 fixture yielded two queued fields, four cached simulated runs, no published records, zero provider spend and identical output on replay. Placeholder text cannot serve as a quality baseline.

## Alignment findings

| Check | Result | Disposition |
| --- | --- | --- |
| Numeric source records | 430, including 428 with exactly one nonempty numeric baseline match | Verify span equivalence before scoring |
| Compound references | Rom.1.10[1.9], Rom.3.25(3.26), Rom.7.10[7.9], Rom.9.12[9.11] | Excluded from numeric token counts and listed separately in `tthSpans` |
| Missing numeric TTH matches | Rom.3.16 and Rom.9.28 | Both occur inside the preceding TTH record |
| TTH-only numeric references | Rom.16.25–27 | Require edition review before alignment |
| Numeric source tokens | 7,029 with matching lexical IDs, lemmas and populated morphology | Independently check sense and inflection |
| Distinct lexical entries | 1,065 with Spanish definition content and attribution fields, including 426 drafts and 639 imported | Review separately from verse text. Metadata presence does not grant transmission rights |

The inventory preserves raw discrepancies. For each exception, `tthSpans` links the ordered Greek token IDs to a TTH record and a zero-based, half-open range in `tth.split()`. Use only that range for the mapped source row. Exclude it from the numeric neighbor and omit the embedded verse number in 3:15. The mappings locate text without approving equivalence. A change to TTH or a mapped Greek chapter requires a new span review before updating `SPAN_INPUTS`.

## Proposed comparison for reviewer sign-off

Start with Romans 6:14 (G5485, grace, and the law contrast) and 6:15 (repetition and rhetorical question). Add 6:1 as a control for the repeated term. Assemble and pin the two additional packets before use. Reviewers should record each rendering of G5485, G3551 and G0266 and justify contextual variation. Keep TTH unchanged. Compare the baseline, proposed human edits and any needed generated alternatives under randomized labels. Withhold attribution from raters while retaining it in the audit record.

Two independent Greek–Spanish reviewers should score meaning, morphology, names, theological implications, terminology and fluency per eligible unit as adequate, minor issue or critical error. Require a reason for exclusions and an adjudicator for disagreements. Record active minutes, edits, escalations, accepted units, token usage, latency and replay matches per field. Require full identity and replay coverage, zero unresolved critical errors, disposition of every disagreement, reviewer sign-off against baseline, documented external rights and an approved budget before expansion. No publication follows from pilot success.

For planning only, six candidate/evaluation pairs at 2,000 input tokens and 256 output tokens per stage cost about USD 0.027 at the observed Claude and GPT rates of USD 1/5 and 0.40/1.60 per million input/output tokens respectively. Three billable attempts per stage would be about USD 0.081. Reprice actual cleared prompts and obtain approval before starting. Larger inputs, more fields and reviewer time are excluded.

Keep both Peter letters on hold until Romans has a signed decision and cross-book terminology guidance. Carry those findings into John pt-BR before proposing generalization.
