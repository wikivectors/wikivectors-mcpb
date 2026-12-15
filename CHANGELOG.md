# Changelog

## 0.1.0 (2026-12-15)

- Initial MCPB v0.3 Desktop Extension for Claude Desktop and MCPB-compatible hosts.
- Bundles zero-dependency stdio bridge (`server/index.mjs`) forwarding all 11 WikiVectors MCP tools to `https://wikivectors.com/mcp`.
- Supports OS Keychain storage for optional `api_key` (`sensitive: true`, `required: false`) with automatic keyless fallback (`search_wikipedia`, `get_pages`, `get_key`).
- Includes 5 curated Wikipedia workflow prompts (`ask-wikipedia`, `search-wikipedia`, `check-wikipedia-claims`, `wikipedia-facts`, `wikipedia-changes`).
