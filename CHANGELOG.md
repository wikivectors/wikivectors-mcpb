# Changelog

## 0.2.1 (2026-12-15)

- Added `WIKIVECTORS_API_KEY` fallback alongside `WIKIVECTORS_KEY` in `server/index.mjs` while keeping `WIKIVECTORS_KEY` primary and trimming surrounding quotes and optional `Bearer ` prefixes.

## 0.2.0 (2026-12-15)

- Added MCP `2026-07-28` + `2025-11-25` parity: tracks the negotiated `MCP-Protocol-Version` from `initialize` and forwards it on every subsequent request, serializing pipelined calls behind any in-flight `initialize`.
- Sends Streamable HTTP `Accept: application/json, text/event-stream`, supports `server/discover`, and preserves server JSON-RPC error codes such as `-32022` (`UnsupportedProtocolVersionError`) on HTTP 400.

## 0.1.0 (2026-12-15)

- Initial MCPB v0.3 Desktop Extension for Claude Desktop and MCPB-compatible hosts.
- Bundles zero-dependency stdio bridge (`server/index.mjs`) forwarding all 11 WikiVectors MCP tools to `https://wikivectors.com/mcp`.
- Supports OS Keychain storage for optional `api_key` (`sensitive: true`, `required: false`) with automatic keyless fallback (`search_wikipedia`, `get_pages`, `get_key`).
- Includes 5 curated Wikipedia workflow prompts (`ask-wikipedia`, `search-wikipedia`, `check-wikipedia-claims`, `wikipedia-facts`, `wikipedia-changes`).
