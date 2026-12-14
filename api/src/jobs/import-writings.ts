import { dbFromEnv } from "../db/client.js";
import { importWritings, readWritings } from "../services/knowledge/corpus.js";

const dir = process.env.WRITINGS_DIR;
if (!dir) throw new Error("WRITINGS_DIR is required");
const writings = await readWritings(dir);

const { sql, db } = dbFromEnv();
try {
	const outcome = await importWritings(db, writings, { apply: process.env.APPLY === "1" });
	console.log(JSON.stringify(outcome, null, 2));
} finally {
	await sql.end();
}
