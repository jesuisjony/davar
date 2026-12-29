import { expect, test } from "bun:test";
import { serveDevData } from "./dev-hot-gateway";

test("the development reader can load French Genesis from the built site's URL", async () => {
	const response = await serveDevData(
		new Request("http://localhost/data/bym/genesis.json"),
	);
	expect(response?.status).toBe(200);
	const book = await response?.json();
	expect(book.chapters[0].verses[0].bym).toContain("Au commencement");
});
