import { describe, expect, test } from "bun:test";
import { operatorDatabaseUrl } from "../src/lib/operatorDatabase.js";

const proxy = "postgresql://proxy.example.test/davar";
const internal = "postgresql://db.Railway.Internal:5432/davar";
const local = "postgresql://davar:local-development-only@127.0.0.1:5432/davar_v2_development";

describe("operatorDatabaseUrl", () => {
	test("uses the proxy for a private Railway host", () => {
		expect(operatorDatabaseUrl({ DATABASE_URL: internal, DATABASE_PUBLIC_URL: proxy })).toBe(proxy);
	});

	test("keeps explicit local and public hosts even when the path mentions Railway", () => {
		for (const url of ["postgresql://localhost/test", "postgresql://db.example.test/db.railway.internal"]) {
			expect(operatorDatabaseUrl({ DATABASE_URL: url, DATABASE_PUBLIC_URL: proxy })).toBe(url);
		}
	});

	test("keeps the private host without a proxy", () => {
		for (const value of [undefined, "", "  "]) {
			expect(operatorDatabaseUrl({ DATABASE_URL: internal, DATABASE_PUBLIC_URL: value })).toBe(internal);
		}
	});

	test("uses the proxy or local default when the primary URL is missing", () => {
		for (const value of [undefined, "", "  "]) {
			expect(operatorDatabaseUrl({ DATABASE_URL: value, DATABASE_PUBLIC_URL: proxy })).toBe(proxy);
			expect(operatorDatabaseUrl({ DATABASE_URL: value, DATABASE_PUBLIC_URL: value })).toBe(local);
		}
	});
});
