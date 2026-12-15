import { expect, test } from "bun:test";
import en from "../../../../locales/en.json";
import fr from "../../../../locales/fr.json";
import { translate } from "../hooks/useTranslation";

function check(source: unknown, target: unknown, path: string) {
	if (typeof source === "string") {
		expect(typeof target, path).toBe("string");
		expect(String(target).trim().length, path).toBeGreaterThan(0);
		const slots = (value: string) => (value.match(/\{[^}]+\}/g) ?? []).sort();
		expect(slots(String(target)), path).toEqual(slots(source));
		return;
	}
	if (!source || typeof source !== "object") return;
	for (const [key, value] of Object.entries(source)) {
		check(value, (target as Record<string, unknown>)?.[key], `${path}.${key}`);
	}
}

test("French covers every UI message and preserves interpolation", () => {
	check(en, fr, "fr");
	expect(translate("fr", "calendar.title")).toBe("Calendrier biblique");
});
