from scripts.romans_inventory import inventory


def test_romans_inventory_keeps_unresolved_passages_separate():
    report = inventory()
    assert report["inputs"] == "8fcf4337bc664fe5ae56ee2bd11787bfe745a99e08e613d0c88c5a8a493bfeb5"
    assert report["verses"] == 430 and report["tokens"] == 7029
    assert report["identities"] == sum(report["definitionStates"].values()) == 1065
    assert report["definitionStates"] == {"imported": 639, "draft": 426}
    assert report["discrepancies"] == {"non_numeric_reference": 4, "baseline_count": 2}
    assert report["references"]["baseline_count"] == ["Rom.3.16", "Rom.9.28"]
    assert report["references"]["non_numeric_reference"] == [
        "Rom.1.10[1.9]", "Rom.3.25(3.26)", "Rom.7.10[7.9]", "Rom.9.12[9.11]"]
    assert report["baselineOnly"] == [(16, 25), (16, 26), (16, 27)]
