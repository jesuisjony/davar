import urllib.request
from urllib.error import HTTPError

from scripts.greek import upstream
from scripts.greek.__main__ import main
from scripts.greek.sources import ALL_SOURCES, UBS_COMMIT, UBS_ES_BLOB_SHA, UBS_ES_PATH


def _fake_upstream(monkeypatch, ubs_es_blob):
    heads = {
        "STEPBible/STEPBible-Data": ("master", "step-new-head"),
        "ubsicap/ubs-open-license": ("main", "ubs-new-head"),
    }
    recorded_step_blobs = {source.relative_path: source.blob_sha for source in ALL_SOURCES}

    def blob_sha(repository, path, commit):
        if repository == "ubsicap/ubs-open-license":
            assert path == "dictionaries/greek/JSON/UBSGreekNTDic-v1.1-es.JSON"
            assert commit == "ubs-new-head"
            return ubs_es_blob
        return recorded_step_blobs[path]

    monkeypatch.setattr(upstream, "_repository_head", heads.__getitem__)
    monkeypatch.setattr(upstream, "_blob_sha", blob_sha)


def test_ubs_commit_without_spanish_file_change_is_not_reported(monkeypatch):
    _fake_upstream(monkeypatch, UBS_ES_BLOB_SHA)

    report = upstream.check_upstream()

    assert report["changed"] == []
    assert report["has_changes"] is False
    assert report["repositories"]["ubsicap/ubs-open-license"]["recorded"] == UBS_COMMIT


def test_spanish_file_change_is_reported(monkeypatch):
    _fake_upstream(monkeypatch, "0" * 40)

    report = upstream.check_upstream()

    assert report["changed"] == ["ubs-es"]
    ubs = next(source for source in report["sources"] if source["key"] == "ubs-es")
    assert ubs["recorded_blob_sha"] == UBS_ES_BLOB_SHA
    assert UBS_ES_PATH == "dictionaries/greek/JSON/UBSGreekNTDic-v1.0-es.JSON"
    assert ubs["relative_path"] == "dictionaries/greek/JSON/UBSGreekNTDic-v1.1-es.JSON"


def test_upstream_http_failure_reports_status_and_url(monkeypatch, capsys, tmp_path):
    def missing(request, timeout):
        raise HTTPError(request.full_url, 404, "Not Found", {}, None)

    monkeypatch.setattr(urllib.request, "urlopen", missing)
    assert main(["upstream", "--output", str(tmp_path / "report.json")]) == 1
    assert capsys.readouterr().err == (
        "HTTP 404 Not Found for https://api.github.com/repos/STEPBible/STEPBible-Data\n"
    )
