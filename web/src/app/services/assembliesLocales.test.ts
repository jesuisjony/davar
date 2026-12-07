import { expect, test } from "bun:test";
import en from "../../../../locales/en.json" with { type: "json" };
import es from "../../../../locales/es.json" with { type: "json" };
import he from "../../../../locales/he.json" with { type: "json" };

type Tree = { [key: string]: string | Tree };

function leaves(node: Tree, prefix: string): [string, string][] {
	return Object.entries(node).flatMap(([key, value]) =>
		typeof value === "string"
			? [[`${prefix}.${key}`, value] as [string, string]]
			: leaves(value, `${prefix}.${key}`),
	);
}

const assemblies = {
	en: new Map(leaves(en.assemblies, "assemblies")),
	es: new Map(leaves(es.assemblies, "assemblies")),
	he: new Map(leaves(he.assemblies, "assemblies")),
};
const placeholders = (text: string) => text.match(/\{\w+\}/g)?.sort() ?? [];

test("English, Spanish and Hebrew define the same assemblies keys", () => {
	const english = [...assemblies.en.keys()].sort();
	expect([...assemblies.es.keys()].sort()).toEqual(english);
	expect([...assemblies.he.keys()].sort()).toEqual(english);
});

test("every assemblies string has text and keeps the English placeholders", () => {
	for (const locale of Object.values(assemblies)) {
		expect([...locale].filter(([, text]) => !text.trim())).toEqual([]);
		expect(
			[...locale].filter(
				([key, text]) =>
					placeholders(text).join() !==
					placeholders(assemblies.en.get(key) ?? "").join(),
			),
		).toEqual([]);
	}
});
