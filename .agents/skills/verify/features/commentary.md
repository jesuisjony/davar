# Commentary

The commentary screen answers a question from the Shaul articles and the video lessons, with numbered `[k]` citations. It is behind the `commentary` product flag and needs the API, a corpus in the database, and a free OpenRouter model.

## Sub-features

- `commentary-open` opens `/commentary` with the current verse as context.
- `commentary-consult` sends a consultation and shows the answer with its citations.

## How to get to it (user POV)

- Open `/commentary` directly.
- Use the Commentary tab.

## Preconditions

1. A database with the corpus. The command is idempotent:

   ```bash
   cd api && DATABASE_URL=<db> SHAUL_DIR=<shaul checkout> bun run setup:commentary
   ```

   It prints `"status": "activated"` with 732 articles and 1102 transcripts at Shaul revision `8c94b0fe`. A second run prints `"already_active"`.
2. The API, with the flags and the model forced for development. Export the OpenRouter key without printing it:

   ```bash
   export OPENROUTER_API_KEY=... OPENROUTER_MODEL=baidu/ernie-5.5-flash-preview:free
   export DAVAR_DEV_FLAGS=commentary,ai_shared_openrouter,account_sign_in
   DATABASE_URL=<db> bun scripts/control/api.ts start
   ```

   `GET /api/v1/capabilities` then shows `"commentary":true` and `"ai":{"available":true,"shared_openrouter":true}`.
3. The web harness: `bun scripts/control/web.ts start`.

## Driving it with scripts/control

- **Open.** `bun scripts/control/web.ts drive open /commentary`. Signed out, the text shows `What do you want to understand today?` and the starter questions. No note shows under the composer unless a provider is connected. No sign-in panel shows until it is needed.
- **Ask.** `drive type "Ask" "What is the Son of Man?"`, then `drive click Send`. The first send starts a guest session on its own. The text shows `You: <question>` and a study phrase such as `Searching in Shaul…`, which changes every 2.4 s until the first streamed text arrives, and the send button is named `Stop` while the answer streams.
- **Wait for the answer.** `drive wait "Sources ("` prints `ms` until the collapsed source list appears under the finished answer.
- **Proof.** `bun scripts/control/web.ts evidence`. The thread reads `You: <question>`, then the answer as plain Markdown with numbered citation chips (buttons named `Source <k>: <label>`), `Sources (<n>)`, the copy and regenerate buttons, and suggested follow-ups. `drive click "Source 1: <label>"` opens a sheet with the cited passage and `Open source`.
- **Menu.** `drive click More options` lists `Shaul’s articles`, and for an open conversation `Reset memory` and `Delete conversation`.
- **History.** At the phone width, `drive click History` opens the conversation list in a sheet, and clicking a title reopens it. On a wide window the list sits beside the chat.
- **Language.** `drive open /settings`, then `drive select Language Español` (or `drive select Language עברית`, `drive select Idioma Inglés`). The chat labels follow the language, for example `Preguntar` and `Enviar`, or `שאלו` and `שליחה`. Reopening `/commentary` drops the guest session, so start a new one.

## Mobile

`scripts/control/mobile.ts` cannot tap. Start Metro with the local API (`EXPO_PUBLIC_API_URL=http://127.0.0.1:3000 bun scripts/control/mobile.ts start`), open the dev client with `xcrun simctl openurl <udid> "exp+davar://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081"`, and tap by hand or with a CGEvent click. Metro runs with `CI=1`, so a source change needs `mobile.ts stop` and `start`.

## Gotchas

- With the flag off, `/commentary` shows the articles only. Without the API, it shows its offline state.
- Free OpenRouter models change. `openai/gpt-oss-120b:free` now returns 404 "unavailable for free". Check `https://openrouter.ai/api/v1/models` for `:free` ids.
- The free tier rate-limits bursts. A burst of questions returns `provider_unavailable` within a second, and the thread shows `AI is unavailable right now. You can keep reading Shaul’s articles.` with `Retry` and `Read Shaul’s articles`. Space questions out.
- An answer with a missing citation fails as `invalid_grounded_response` and shows the same message.
- Each guest costs one of three `auth/guest` calls per address per window. Reopening `/commentary` drops the web guest session.
- The answer language follows the question, not the UI: an English question in the Hebrew UI gets an English answer.
