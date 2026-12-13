import { buildShaulArticles, shaulRevision } from "../services/knowledge/corpus.js";

const dir = process.env.SHAUL_DIR;
if (!dir) throw new Error("SHAUL_DIR is required");
const payload = await buildShaulArticles(dir, shaulRevision(dir));
const json = `${JSON.stringify(payload, null, 2)}\n`;
const output = process.env.OUTPUT;
if (output) await Bun.write(output, json);
else process.stdout.write(json);
const references = payload.articles.reduce((sum, article) => sum + article.references.length, 0);
console.error(JSON.stringify({ source_revision: payload.source_revision, articles: payload.articles.length, references }));
