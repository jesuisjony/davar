import { join } from "node:path";

const dataRoot = join(import.meta.dir, "..", "..", "web", "public", "data");
const capabilities = {
  flags: {
    ai_provider_connections: false,
    ai_shared_openrouter: true,
    assemblies: true,
    commentary: true,
    account_sign_in: false,
  },
  ai: { available: true, shared_openrouter: true, providers: [] },
};

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.CASES_PORT ?? 8130),
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith("/capabilities")) return Response.json(capabilities);
    if (pathname.endsWith("/articles"))
      return Response.json({ articles: [], next_offset: null });
    if (pathname.startsWith("/data/")) {
      const file = Bun.file(join(dataRoot, pathname.slice(6)));
      if (await file.exists()) return new Response(file);
    }
    console.log(`cases server: 404 ${request.method} ${pathname}`);
    return new Response("not found", { status: 404 });
  },
});

const owner = Number(process.env.CASES_OWNER);
if (owner)
  setInterval(() => {
    try {
      process.kill(owner, 0);
    } catch {
      server.stop(true);
      process.exit(0);
    }
  }, 500);

if (process.env.CASES_READY)
  await Bun.write(process.env.CASES_READY, `${process.pid}\n`);
console.log(`cases server: ${server.url}`);
