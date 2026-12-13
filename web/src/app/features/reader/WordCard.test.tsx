import { afterEach, expect, mock, test } from "bun:test";
import { installTestDom } from "../../testDom";
import { WordCard } from "./WordCard";

installTestDom("http://localhost:5300/genesis/1/1");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
afterEach(cleanup);

for (const [language, tab, counts, label] of [
	["en", "Instances", "Total 81 · Tanaj 51 · Besorah 30", "Gen 1:1"],
	["es", "Instancias", "Total 81 · Tanaj 51 · Besorah 30", "Gén 1:1"],
	["he", "מופעים", "סה״כ 81 · תנ״ך 51 · בשורה 30", "בראשית 1:1"],
] as const) {
	test(`word card shows token totals and opens the original reference in ${language}`, () => {
		const open = mock();
		const view = render(
			<WordCard
				word="ראשית"
				strongNumber="H7225"
				language={language}
				meanings={[]}
				instances={[{ verse: "gen 1:1", text: "" }]}
				onInstanceClick={open}
			/>,
		);
		fireEvent.click(view.getByText(tab));
		expect(view.getByText(counts)).toBeTruthy();
		fireEvent.click(view.getByRole("button", { name: label }));
		expect(open).toHaveBeenCalledWith("gen 1:1");
	});
}
