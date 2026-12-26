import { createDb } from "../db/client.js";
import { operatorDatabaseUrl } from "../lib/operatorDatabase.js";
import { issueInvitation } from "../services/operators.js";

async function main() {
	const { DATABASE_URL, DATABASE_PUBLIC_URL, DATABASE_POOL_SIZE } = process.env;
	const url = operatorDatabaseUrl({ DATABASE_URL, DATABASE_PUBLIC_URL });
	const poolSize = DATABASE_POOL_SIZE && /^[1-9]\d*$/.test(DATABASE_POOL_SIZE)
		? Number(DATABASE_POOL_SIZE)
		: undefined;
	const { sql, db } = createDb(url, poolSize);
	try {
		console.log(await issueInvitation(db));
	} finally {
		await sql.end();
	}
}

await main().catch(() => {
	console.error("Failed to issue invitation. Check the database configuration and connection.");
	process.exitCode = 1;
});
