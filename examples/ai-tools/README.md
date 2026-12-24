# Use it from an AI tool (MCP)

The API is also a remote MCP server: `https://api.usaddress.dev/mcp` (Streamable HTTP). It has two read-only tools, `autocomplete_address` and `validate_address`. It works with no key. For more calls, add your key as an `Authorization: Bearer tk_…` header.

## Claude Code

Install the plugin, which adds the tools and a skill for building address forms:

```sh
claude plugin marketplace add MomentsInTheCloud/us-address-api
claude plugin install us-address-api@usaddress
```

Or add the tools alone:

```sh
claude mcp add --transport http us-address-api https://api.usaddress.dev/mcp
# with a key:
claude mcp add --transport http us-address-api https://api.usaddress.dev/mcp \
  --header "Authorization: Bearer $US_ADDRESS_API_KEY"
```

## Cursor

[Add to Cursor](https://cursor.com/en/install-mcp?name=us-address-api&config=eyJ1cmwiOiJodHRwczovL2FwaS51c2FkZHJlc3MuZGV2L21jcCJ9), or put this in `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "us-address-api": { "url": "https://api.usaddress.dev/mcp" }
  }
}
```

## VS Code (Copilot agent mode)

[Install in VS Code](https://insiders.vscode.dev/redirect/mcp/install?name=us-address-api&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fapi.usaddress.dev%2Fmcp%22%7D), or put this in `.vscode/mcp.json`:

```json
{
  "servers": {
    "us-address-api": { "type": "http", "url": "https://api.usaddress.dev/mcp" }
  }
}
```

## Any other client

Point it at `https://api.usaddress.dev/mcp`. The server is stateless: no session id and no SSE stream. Machine-readable docs are at `https://api.usaddress.dev/llms.txt` and `https://api.usaddress.dev/openapi.json`.
