import { createDb } from "../db/client.js";
import { loadConfig } from "../lib/config.js";
import { importKnowledge, readShaulCheckout, readWritings, shaulRevision } from "../services/knowledge/corpus.js";

const dir = process.env.SHAUL_DIR;
if (!dir) throw new Error("SHAUL_DIR is required");
const revision = shaulRevision(dir);
const snapshot = await readShaulCheckout(dir);
const writings = process.env.WRITINGS_DIR ? await readWritings(process.env.WRITINGS_DIR) : undefined;

const config = loadConfig();
const { sql, db } = createDb(config.databaseUrl, config.poolSize);
try {
	const outcome = await importKnowledge(db, snapshot, { apply: process.env.APPLY === "1", revision, writings });
	console.log(JSON.stringify({ revision, ...outcome }, null, 2));
} finally {
	await sql.end();
}
