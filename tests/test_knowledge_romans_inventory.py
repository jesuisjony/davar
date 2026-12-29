from scripts.romans_inventory import inventory


def test_romans_inventory_keeps_unresolved_passages_separate():
    report = inventory()
    assert report["inputs"] == "f724ddb81313f2dc3df74d369d65ed65c528cfcbeae27fc34a3ce9d00fa436f3"
    assert report["verses"] == 430 and report["tokens"] == 7029
    assert report["identities"] == sum(report["definitionStates"].values()) == 1065
    assert report["definitionStates"] == {"imported": 639, "draft": 426}
    assert report["discrepancies"] == {"non_numeric_reference": 4, "baseline_count": 2}
    assert report["references"]["baseline_count"] == ["Rom.3.16", "Rom.9.28"]
    assert report["references"]["non_numeric_reference"] == [
        "Rom.1.10[1.9]", "Rom.3.25(3.26)", "Rom.7.10[7.9]", "Rom.9.12[9.11]"]
    assert report["baselineOnly"] == [(16, 25), (16, 26), (16, 27)]


def test_manual_spans_cover_each_exception_without_exporting_text():
    report = inventory()
    spans = report["tthSpans"]
    assert set(spans) == {ref for refs in report["references"].values() for ref in refs}
    assert {ref: (row["target"], row["start"], row["stop"]) for ref, row in spans.items()} == {
        "Rom.1.10[1.9]": ("Rom.1.10", 0, 4),
        "Rom.3.16": ("Rom.3.15", 8, 15),
        "Rom.3.25(3.26)": ("Rom.3.26", 0, 5),
        "Rom.7.10[7.9]": ("Rom.7.10", 0, 3),
        "Rom.9.12[9.11]": ("Rom.9.11", 25, 33),
        "Rom.9.28": ("Rom.9.27", 28, 43),
    }
    assert sum(len(row["tokens"]) for row in spans.values()) == 37
    for ref, row in spans.items():
        assert set(row) == {"target", "start", "stop", "tokens"}
        assert row["tokens"] and all(token.startswith(ref + "#") for token in row["tokens"])
