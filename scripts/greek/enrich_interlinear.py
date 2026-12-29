from scripts.greek.publish import DEFAULT_PUBLIC_DIR, checksum, publish_lexicon, write_published_json
from scripts.greek.sources import STEPBIBLE_COMMIT
from scripts.greek.stable_json import read_json


def main() -> None:
    greek = DEFAULT_PUBLIC_DIR / "greek"
    release = greek / "releases" / "sblgnt" / STEPBIBLE_COMMIT
    lexicon = read_json(release / "lexicon.json")
    shards = publish_lexicon(release, lexicon)
    digest = checksum(lexicon)
    for path in (release / "manifest.json", greek / "manifest.json"):
        manifest = read_json(path)
        manifest["lexicon_shards"] = shards
        manifest["lexicon_checksum"] = digest
        write_published_json(path, manifest)


if __name__ == "__main__":
    main()
