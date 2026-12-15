import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const EXPECTED_TOOLS = [
  "search_wikipedia",
  "answer_question",
  "get_pages",
  "get_page_facts",
  "get_page_tables",
  "identify",
  "find_titles",
  "find_similar",
  "changes_since",
  "watch_page",
  "get_key",
];

const EXPECTED_PROMPTS = [
  "ask-wikipedia",
  "search-wikipedia",
  "check-wikipedia-claims",
  "wikipedia-facts",
  "wikipedia-changes",
];

function startMockServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((res) => server.close(res)),
      });
    });
  });
}

function runServer(lines, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, "server", "index.mjs")], {
      env: { ...process.env, ...env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", (code) => {
      const messages = stdout
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line));
      resolve({ code, messages, stdout, stderr });
    });
    for (const line of lines) {
      child.stdin.write((typeof line === "string" ? line : JSON.stringify(line)) + "\n");
    }
    child.stdin.end();
  });
}

test("manifest.json conforms to MCPB 0.3 and declares all 11 tools and 5 prompts", () => {
  const raw = fs.readFileSync(path.join(root, "manifest.json"), "utf8");
  const manifest = JSON.parse(raw);

  assert.equal(manifest.manifest_version, "0.3");
  assert.equal(manifest.name, "wikivectors");
  assert.equal(manifest.display_name, "WikiVectors");
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.server.type, "node");
  assert.equal(manifest.server.entry_point, "server/index.mjs");
  assert.equal(manifest.server.mcp_config.command, "node");
  assert.deepEqual(manifest.server.mcp_config.args, ["${__dirname}/server/index.mjs"]);
  assert.equal(manifest.server.mcp_config.env.WIKIVECTORS_KEY, "${user_config.api_key}");
  assert.equal(manifest.user_config.api_key.type, "string");
  assert.equal(manifest.user_config.api_key.sensitive, true);
  assert.equal(manifest.user_config.api_key.required, false);
  assert.ok(manifest.privacy_policies.includes("https://wikivectors.com/privacy"));
  assert.ok(fs.existsSync(path.join(root, manifest.icon)));
  assert.ok(fs.existsSync(path.join(root, manifest.server.entry_point)));

  const toolNames = manifest.tools.map((t) => t.name);
  assert.deepEqual([...toolNames].sort(), [...EXPECTED_TOOLS].sort());

  const promptNames = manifest.prompts.map((p) => p.name);
  assert.deepEqual(promptNames, EXPECTED_PROMPTS);
});

test("server forwards JSON-RPC with cleaned Bearer token and handles notifications", async () => {
  const seen = [];
  const mock = await startMockServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const msg = JSON.parse(body);
      seen.push({ url: req.url, headers: req.headers, msg });
      if (msg.id === undefined) {
        res.writeHead(202);
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { ok: true } }));
    });
  });

  try {
    const res = await runServer(
      [
        { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
        { jsonrpc: "2.0", method: "notifications/initialized" },
      ],
      {
        WIKIVECTORS_BASE_URL: mock.url,
        WIKIVECTORS_KEY: '  "Bearer wv_live_fakekey123"  ',
      }
    );
    assert.equal(res.code, 0);
    assert.equal(res.messages.length, 1);
    assert.deepEqual(res.messages[0], { jsonrpc: "2.0", id: 1, result: { ok: true } });
    assert.equal(seen.length, 2);
    assert.equal(seen[0].url, "/mcp");
    assert.equal(seen[0].headers.authorization, "Bearer wv_live_fakekey123");
    assert.equal(seen[0].headers["x-wikivectors-keyless"], undefined);
  } finally {
    await mock.close();
  }
});

test("server treats empty or unsubstituted ${user_config.api_key} as keyless mode", async () => {
  const seen = [];
  const mock = await startMockServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const msg = JSON.parse(body);
      seen.push({ headers: req.headers });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { tools: [] } }));
    });
  });

  try {
    for (const rawKey of ["", "   ", "${user_config.api_key}"]) {
      seen.length = 0;
      const res = await runServer(
        [{ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }],
        { WIKIVECTORS_BASE_URL: mock.url, WIKIVECTORS_KEY: rawKey }
      );
      assert.equal(res.code, 0);
      assert.equal(res.messages.length, 1);
      assert.equal(seen[0].headers.authorization, undefined);
      assert.equal(seen[0].headers["x-wikivectors-keyless"], "1");
    }
  } finally {
    await mock.close();
  }
});

test("server falls back to WIKIVECTORS_API_KEY, prioritizes WIKIVECTORS_KEY, and trims quotes/Bearer", async () => {
  const seen = [];
  const mock = await startMockServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const msg = JSON.parse(body);
      seen.push({ headers: req.headers });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { ok: true } }));
    });
  });

  try {
    // Fallback to WIKIVECTORS_API_KEY when WIKIVECTORS_KEY is literal ${user_config.api_key} or whitespace
    for (const rawPrimary of ["", "   ", "${user_config.api_key}"]) {
      seen.length = 0;
      const res = await runServer(
        [{ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }],
        {
          WIKIVECTORS_BASE_URL: mock.url,
          WIKIVECTORS_KEY: rawPrimary,
          WIKIVECTORS_API_KEY: 'Bearer "wv_live_alias123"',
        }
      );
      assert.equal(res.code, 0);
      assert.equal(seen[0].headers.authorization, "Bearer wv_live_alias123");
      assert.equal(seen[0].headers["x-wikivectors-keyless"], undefined);
    }

    // Precedence: WIKIVECTORS_KEY wins over WIKIVECTORS_API_KEY
    seen.length = 0;
    const res2 = await runServer(
      [{ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }],
      {
        WIKIVECTORS_BASE_URL: mock.url,
        WIKIVECTORS_KEY: '  "Bearer wv_live_primary123"  ',
        WIKIVECTORS_API_KEY: "wv_live_alias123",
      }
    );
    assert.equal(res2.code, 0);
    assert.equal(seen[0].headers.authorization, "Bearer wv_live_primary123");
  } finally {
    await mock.close();
  }
});

test("server returns clear non-leaking error on 401 and -32700 on invalid JSON", async () => {
  const mock = await startMockServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: "Invalid key. Check or make a key at https://wikivectors.com/account" } }));
    });
  });

  try {
    const res = await runServer(
      [
        "not-json",
        { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "search_wikipedia", arguments: { query: "Ada" } } },
      ],
      { WIKIVECTORS_BASE_URL: mock.url, WIKIVECTORS_KEY: "secret_wrong_value_999" }
    );
    assert.equal(res.code, 0);
    assert.equal(res.messages.length, 2);
    assert.equal(res.messages[0].error.code, -32700);
    assert.equal(res.messages[1].result.isError, true);
    const text = res.messages[1].result.content[0].text;
    assert.match(text, /https:\/\/wikivectors\.com\/account/);
    assert.match(text, /does not start with wv_live_/);
    assert.ok(!text.includes("secret_wrong_value_999"), "must never echo the API key");
  } finally {
    await mock.close();
  }
});

test("server negotiates MCP 2026-07-28 protocolVersion across pipelined calls and preserves -32022 errors", async () => {
  const seen = [];
  const mock = await startMockServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const msg = JSON.parse(body);
      seen.push({ headers: req.headers, msg });
      if (msg.id === undefined) {
        res.writeHead(202);
        res.end();
        return;
      }
      if (msg.method === "initialize") {
        setTimeout(() => {
          res.writeHead(200, { "Content-Type": "application/json", "MCP-Protocol-Version": "2026-07-28" });
          res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2026-07-28", resultType: "complete" } }));
        }, 30);
        return;
      }
      if (msg.params && msg.params._meta && msg.params._meta["io.modelcontextprotocol/protocolVersion"] === "2099-01-01") {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32022, message: "Unsupported protocol version" } }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { ok: true } }));
    });
  });

  try {
    const res = await runServer(
      [
        { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2026-07-28" } },
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
        { jsonrpc: "2.0", id: 3, method: "tools/list", params: { _meta: { "io.modelcontextprotocol/protocolVersion": "2099-01-01" } } },
      ],
      { WIKIVECTORS_BASE_URL: mock.url, WIKIVECTORS_KEY: "wv_live_test" }
    );
    assert.equal(res.code, 0);
    assert.equal(seen.length, 4);
    assert.match(seen[0].headers.accept, /text\/event-stream/);
    assert.equal(seen[1].headers["mcp-protocol-version"], "2026-07-28");
    assert.equal(seen[2].headers["mcp-protocol-version"], "2026-07-28");
    const byId = Object.fromEntries(res.messages.map((m) => [m.id, m]));
    assert.equal(byId[3].error.code, -32022);
  } finally {
    await mock.close();
  }
});
