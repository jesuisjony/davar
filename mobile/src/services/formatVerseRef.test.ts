import { describe, expect, test } from "bun:test";
import {
  formatVerseRef,
  parseVerseReference,
} from "@davar/shared/formatVerseRef";

describe("lexicon instance labels and tap destinations", () => {
  const cases = [
    ["gen.1.2", "Gen 1:2", "Gén 1:2", "בראשית 1:2", "genesis-1-2"],
    ["gen 1:2", "Gen 1:2", "Gén 1:2", "בראשית 1:2", "genesis-1-2"],
    ["1chr 24:6", "1 Chr 24:6", "1 Cró 24:6", "דברי הימים א 24:6", "chronicles1-24-6"],
    ["matthew 4:18", "Matt 4:18", "Mt 4:18", "מתתיהו 4:18", "matthew-4-18"],
    ["corinthians1 1:1", "1 Cor 1:1", "1 Cor 1:1", "קורינתים א 1:1", "corinthians1-1-1"],
    ["john1 1:1", "1 John 1:1", "1 Jn 1:1", "יוחנן א 1:1", "john1-1-1"],
    ["ichronicles 1:1", "1 Chr 1:1", "1 Cró 1:1", "דברי הימים א 1:1", "chronicles1-1-1"],
    ["isamuel 17:28", "1 Sam 17:28", "1 Sam 17:28", "שמואל א 17:28", "samuel1-17-28"],
    ["iikings 1:2", "2 Kgs 1:2", "2 Re 1:2", "מלכים ב 1:2", "kings2-1-2"],
    ["Ex. 3:15", "Exod 3:15", "Éx 3:15", "שמות 3:15", "exodus-3-15"],
    ["1 Kgs. 10:5", "1 Kgs 10:5", "1 Re 10:5", "מלכים א 10:5", "kings1-10-5"],
    ["Num. 6:1-21", "Num 6:1-21", "Núm 6:1-21", "במדבר 6:1-21", "numbers-6-1"],
    ["gen.1.2-4", "Gen 1:2-4", "Gén 1:2-4", "בראשית 1:2-4", "genesis-1-2"],
    ["acts 6:11 גִּדּוּפִים", "Acts 6:11", "Hch 6:11", "מעשי השליחים 6:11", "acts-6-11"],
    ["Hutter Romans 1:20; 2:15", "Hutter Rom 1:20; 2:15", "Hutter Rom 1:20; 2:15", "Hutter רומים 1:20; 2:15", "romans-1-20"],
  ];

  for (const [raw, en, es, he, destination] of cases) {
    test(raw, () => {
      expect(formatVerseRef(raw, "en")).toBe(en);
      expect(formatVerseRef(raw, "es")).toBe(es);
      expect(formatVerseRef(raw, "he")).toBe(he);
      expect(parseVerseReference(raw)).toBe(destination);
    });
  }

  test("invalid references stay visible without a destination", () => {
    for (const raw of ["", "unknown 1:2", "Gen 0:1", "Gen 1:0", "Gen 1"]) {
      expect(parseVerseReference(raw)).toBeNull();
      expect(formatVerseRef(raw)).toBe(raw);
    }
  });
});
