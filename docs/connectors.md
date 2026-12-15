# Connect a chat client to Davar

Copy the server URL from **Connect Davar** in the reader. It ends in `/mcp`. Use the full public HTTPS URL for Streamable HTTP and select no authentication. A hosted client cannot reach a local development address. Your search terms go to Davar. Check citations against the sources before relying on an answer.

## Claude

On the [connectors page](https://claude.ai/customize/connectors), choose **+ Add → Add custom connector**, name it Davar, paste the URL and add it. On managed plans an owner must first add the connector for the organization. Connect it and enable it in the chat. [Claude setup and plan requirements](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

## ChatGPT

On ChatGPT web, use **Settings → Apps → Advanced settings** to enable developer mode where available. Create an app from the Apps settings, supply the Davar name, description and MCP URL, and choose **No authentication**. Review the tools before selecting the app in a conversation. Managed workspaces may require an administrator to publish it. [ChatGPT availability](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) and [custom MCP server setup](https://developers.openai.com/api/docs/guides/custom-mcp-server)

For a GPT Action instead, import the OpenAPI schema from the same API origin at `/openapi.json`. That schema describes the REST tools.

## Grok

Open **Connectors → New Connector → Custom**. Enter Davar and the copied server URL, save the connector and select it for the conversation. See [Grok connectors](https://docs.grok.com/grok/connectors) for access requirements.

## Gemini CLI

Merge this entry into the project’s `.gemini/settings.json`, replacing the example URL with the copied URL. Keep any existing server entries.

```json
{
  "mcpServers": {
    "davar": { "httpUrl": "https://example.org/mcp" }
  }
}
```

Restart Gemini CLI and use `/mcp` to check discovery. This configuration applies to [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/). It does not configure the Gemini consumer app.

## Check discovery and citations

In MCP Inspector, connect with Streamable HTTP and list tools. Expect `search_knowledge`, `get_source`, `get_calendar`, `search_locations`, `get_scripture` and `search_verses`. Call `search_knowledge` with `{"query":"bajo la gracia"}` on a populated instance and inspect the evidence and source identifiers. Ask the host to show citations and use `get_source` to check them. Missing coverage should be reported explicitly.

The repository gate runs `api/tests/mcp.test.ts` against local fixtures. It checks discovery, cited evidence and parity with REST. Both interfaces share the tool definitions, input validation and rate limiter.
