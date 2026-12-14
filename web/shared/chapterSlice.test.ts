import { expect, test } from "bun:test";
import { sliceTs2009Chapter, sliceTthChapter } from "../../shared/chapterSlice";

test("slices one chapter out of a translation book", () => {
	const english = sliceTs2009Chapter(
		{
			chapters: [
				{ number: 1, verses: [{ number: 1, text: "In the beginning" }] },
				{ number: 2, verses: [{ number: 1, text: "Finished" }] },
			],
		},
		1,
	);
	expect(english).toEqual({
		chapter: 1,
		verses: { "1": "In the beginning" },
	});

	const spanish = sliceTthChapter(
		{
			chapters: [
				{ chapter: 1, verses: [{ verse: 1, tth: "En el principio" }] },
			],
		},
		1,
	);
	expect(spanish?.verses).toEqual([{ verse: 1, tth: "En el principio" }]);
	expect(sliceTthChapter({ chapters: [] }, 3)).toBeNull();
});
