import json
import pytest
from scripts.translation_review import Fixture, OpenRouter, evidence, pilot, run


def test_offline_resume_does_not_reinvoke_or_publish(tmp_path, monkeypatch):
    fixture = Fixture()
    rows = run(tmp_path, pilot(), fixture, fixture)
    assert {row["field"] for row in rows} == {"text", "definition"}
    assert len({row["candidate"] for row in rows}) == 2
    assert all(row["state"] == "queued" and row["publication"] == "unpublished" for row in rows)
    monkeypatch.setattr(fixture, "generate", lambda _: pytest.fail("unexpected repeat"))
    monkeypatch.setattr(fixture, "decide", lambda _: pytest.fail("unexpected repeat"))
    assert run(tmp_path, pilot(), fixture, fixture) == rows
    assert len(list((tmp_path / "runs").glob("*.json"))) == 4


def test_stale_dependency_and_malformed_selection_fail_closed(tmp_path):
    packet = pilot()
    packet["records"][0]["tokens"][0].pop("strong")
    with pytest.raises(ValueError):
        evidence(packet)
    packet = pilot()
    packet["passage"] = "other"
    with pytest.raises(ValueError):
        evidence(packet)
    class Invalid(Fixture):
        def decide(self, request):
            return {"action": "select", "candidate": "foreign", "support": "supported"}
    rows = run(tmp_path, pilot(), Fixture(), Invalid())
    assert all(row["reason"] == "unverified stage" for row in rows)
    assert len(list((tmp_path / "runs").glob("*.json"))) == 2


def test_adapter_resume_and_retry(tmp_path):
    waits = []
    calls = []
    def send(payload):
        calls.append(payload)
        if len(calls) == 1:
            return 429, {}
        request = json.loads(payload["messages"][0]["content"])
        output = Fixture().generate(request)
        return 200, {"model": payload["model"], "choices": [{"message": {"content": json.dumps(output)}}]}
    adapter = OpenRouter("fixture@revision", send)
    first = run(tmp_path, pilot(), adapter, wait=waits.append)
    assert waits == [1] and len(calls) == 3
    assert run(tmp_path, pilot(), adapter) == first and len(calls) == 3
    record = next((tmp_path / "runs").glob("*.json"))
    record.write_text("{}")
    assert any(row["reason"] == "unverified stage" for row in run(tmp_path, pilot(), adapter))


def test_human_review_is_bound_to_one_field_and_cannot_publish(tmp_path):
    from scripts.translation_review import record_review
    text, definition = run(tmp_path, pilot(), Fixture())
    review = dict(candidate=text["candidate"], evidenceDigest=text["evidenceDigest"], reviewer="fixture",
                  rationale="test only", reviewedAt="2026-01-01T00:00:00Z", state="approved")
    approved = record_review(tmp_path, text, review)
    assert approved["state"] == "reviewed" and approved["publication"] == "unpublished"
    assert record_review(tmp_path, text, {**review, "state": "rejected"})["state"] == "rejected"
    with pytest.raises(ValueError):
        record_review(tmp_path, definition, review)
    with pytest.raises(ValueError):
        record_review(tmp_path, text, {**review, "reviewer": ""})
