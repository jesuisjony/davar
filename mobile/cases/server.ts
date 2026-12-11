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
    if (pathname.endsWith("/auth/guest") && request.method === "POST")
      return Response.json({ token: "case-guest-token" });
    if (pathname.endsWith("/account"))
      return Response.json({ id: "case-guest", providers: [] });
    if (pathname.endsWith("/conversations") && request.method === "POST")
      return Response.json({ id: "case-1" });
    if (pathname.endsWith("/conversations") && request.method === "GET")
      return Response.json({
        conversations: [{ id: "case-1", title: "What is the Son of Man?" }],
      });
    if (pathname.endsWith("/conversations/case-1/messages"))
      return new Response(
        'event: delta\ndata: {"text":"Grounded mock commentary answer [1]."}\n\nevent: done\ndata: {}\n\n',
        { headers: { "Content-Type": "text/event-stream" } },
      );
    if (pathname.endsWith("/conversations/case-1"))
      return Response.json({
        id: "case-1",
        title: "What is the Son of Man?",
        messages: [
          {
            id: "u1",
            role: "user",
            content: "What is the Son of Man?",
            state: "complete",
          },
          {
            id: "a1",
            role: "assistant",
            content: "Grounded mock commentary answer [1].",
            state: "complete",
            citations: [
              {
                source_id: "shaul:case-note",
                source_url: "https://example.test/case-note",
                revision: "case-v1",
                title: "Case note on Son of Man",
                section_labels: ["Meaning"],
                attribution: "Shaul test fixture",
                excerpt: "Mock excerpt from the cited passage.",
              },
            ],
          },
        ],
      });
    if (pathname.endsWith("/articles/case-article"))
      return Response.json({
        id: "case-article",
        title: "Case study article",
        attribution: "Shaul test fixture",
        source_url: "https://example.test/case-article",
        locale: "en",
        body: "## Study note\n\nMock article body for Lynkeus verification.",
      });
    if (pathname.endsWith("/articles"))
      return Response.json({
        articles: [
          {
            id: "case-article",
            title: "Case study article",
            attribution: "Shaul test fixture",
            source_url: "https://example.test/case-article",
            locale: "en",
          },
        ],
        next_offset: null,
      });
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
