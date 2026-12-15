# WikiVectors Desktop Extension (`.mcpb`)

One-click MCP Bundle (`.mcpb`) for **Claude Desktop** and other MCPB-compatible desktop apps. Connects directly to [WikiVectors](https://wikivectors.com) — fresh English Wikipedia updated within the hour, with exact revision permalinks and CC BY-SA 4.0 attribution.

- **Zero JSON editing**: download `wikivectors.mcpb`, open it in Claude Desktop (**Settings → Extensions → Advanced settings → Install Extension…** or drag and drop), and you're connected.
- **Zero npm dependencies**: runs on Claude Desktop's built-in Node.js runtime (`node:readline` + `fetch`).
- **OS Keychain storage**: your optional WikiVectors API key is marked `sensitive: true` so macOS Keychain / Windows Credential Manager stores it securely instead of plaintext JSON.
- **Works with or without a key**: leave the API key blank for keyless free tries (`search_wikipedia` and `get_pages`, 500/hour), or paste a free key from [wikivectors.com/account](https://wikivectors.com/account) (1,000 free searches/month, no card) — or ask Claude to run `get_key` with your email.

## Download & Install

1. Download [`wikivectors.mcpb`](https://wikivectors.com/files/wikivectors.mcpb) (or from the latest [GitHub Release](https://github.com/wikivectors/wikivectors-mcpb/releases/latest)).
2. Open **Claude Desktop** → **Settings** → **Extensions** → **Advanced settings** → **Install Extension…** and pick `wikivectors.mcpb` (or drag and drop it onto Claude Desktop).
3. Optional: paste your free `wv_live_…` API key from [wikivectors.com/account](https://wikivectors.com/account) into the **WikiVectors API Key** field.

## Included Tools (11)

- `search_wikipedia` — hybrid keyword + semantic search over current English Wikipedia
- `answer_question` — short cited answer or batch claim verification (`checks`, up to 10 typed claims per call)
- `get_pages` — fetch up to 20 pages by title, Wikidata ID, page ID, or Wikipedia URL (optional `full` or `as_of`)
- `get_page_facts` — structured infobox facts with machine dates and links
- `get_page_tables` — structured wikitables with merged cells expanded
- `identify` — disambiguate a person, place, or organization name
- `find_titles` — list real Wikipedia titles by prefix or wildcard pattern
- `find_similar` — find the closest Wikipedia pages by meaning
- `changes_since` — paragraph-level Wikipedia edit history and diff URLs
- `watch_page` — register a webhook for page or title-family edits
- `get_key` — request a free API key by email approval without leaving the chat

## Included Workflow Prompts (5)

- `ask-wikipedia` — cited answer from current Wikipedia
- `search-wikipedia` — ranked passages with revision links and inline warning flags
- `check-wikipedia-claims` — batch fact-check claims against Wikipedia
- `wikipedia-facts` — structured infobox facts with revision link
- `wikipedia-changes` — paragraph-level summary of recent Wikipedia edits

## Build & Verify Locally

```bash
node --test tests/mcpb.test.mjs
npx -y @anthropic-ai/mcpb validate manifest.json
npx -y @anthropic-ai/mcpb pack . wikivectors.mcpb
```

## Links

- Documentation: https://wikivectors.com/docs/mcp#claude-desktop-extension
- Privacy policy: https://wikivectors.com/privacy
- License: MIT (Wikipedia text is CC BY-SA 4.0)
