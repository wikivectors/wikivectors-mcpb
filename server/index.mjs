#!/usr/bin/env node
// WikiVectors Desktop Extension (.mcpb) stdio MCP bridge.
// Zero dependencies: forwards one JSON-RPC 2.0 line at a time over stdin/stdout
// to https://wikivectors.com/mcp on Claude Desktop's built-in Node.js runtime.
import { createInterface } from "node:readline";

const VERSION = "0.2.1";

function unquote(v) {
  v = v.trim();
  return v.length >= 2 && (v[0] === '"' || v[0] === "'") && v.at(-1) === v[0]
    ? v.slice(1, -1).trim()
    : v;
}

function resolveKey(raw) {
  const cleaned = unquote(unquote(raw || "").replace(/^bearer\s+/i, ""));
  // Some MCPB hosts leave optional ${user_config.api_key} literal when unset.
  if (!cleaned || /^\$\{user_config\.[^}]+\}$/.test(cleaned)) return "";
  return cleaned;
}

function netReason(e) {
  const c = e && e.cause;
  const code =
    (c && c.code) ||
    (c && Array.isArray(c.errors) && c.errors[0] && c.errors[0].code) ||
    (e && e.code) ||
    "";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "could not resolve wikivectors.com (DNS lookup failed)";
  if (code === "ECONNREFUSED") return "connection refused";
  if (code === "ECONNRESET") return "connection reset";
  if (code === "ETIMEDOUT") return "connection timed out";
  if (code) return `network error (${code})`;
  return (e && e.message) || "network error";
}

const key = resolveKey(process.env.WIKIVECTORS_KEY) || resolveKey(process.env.WIKIVECTORS_API_KEY);
const url = (process.env.WIKIVECTORS_BASE_URL || "https://wikivectors.com").replace(/\/+$/, "") + "/mcp";

const cleanWhy = (why) => (why || "").replace(/\s*Check or make a key at \S+/i, "").trim();
const badKey = (raw, why = cleanWhy(raw)) =>
  "The WikiVectors API key in your extension settings was not accepted" +
  (why ? ": " + why.replace(/[.!]?$/, ".") : ".") +
  (key.startsWith("wv_live_") ? "" : " It does not start with wv_live_, so it may be another service's key.") +
  " Copy your key again from https://wikivectors.com/account (free key, 1,000 searches a month) into Claude Desktop's WikiVectors extension settings," +
  " or call the get_key tool with your email to get one by email. Clear the API key field to use keyless free tries (search and page lookup, 500 an hour).";

const netWhy = (e) => {
  if (e && (e.name === "TimeoutError" || e.name === "AbortError")) {
    return "no answer in 120 seconds. Try again in a minute.";
  }
  return netReason(e) + ". Check this computer's internet connection, proxy or firewall, then try again. Status: https://wikivectors.com/health";
};

const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");
const fail = (id, code, message) => send({ jsonrpc: "2.0", id, error: { code, message } });

let protocolVersion = "";
let initPending = Promise.resolve();

function metaProto(msg) {
  const v = msg && msg.params && msg.params._meta && msg.params._meta["io.modelcontextprotocol/protocolVersion"];
  return typeof v === "string" ? v.trim() : "";
}

async function forward(line, parsed) {
  let msg = parsed;
  if (!msg) {
    try {
      msg = JSON.parse(line);
    } catch {
      return fail(null, -32700, "Expected one JSON-RPC 2.0 message per line.");
    }
  }
  const id = msg && msg.id !== undefined ? msg.id : null;
  if (msg.method !== "initialize" && msg.method !== "server/discover") {
    await initPending;
  }
  try {
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "User-Agent": `wikivectors-mcpb/${VERSION}`,
    };
    const proto = metaProto(msg) || (msg.method !== "initialize" ? protocolVersion : "");
    if (proto) headers["MCP-Protocol-Version"] = proto;
    if (key) headers.Authorization = `Bearer ${key}`;
    else headers["X-WikiVectors-Keyless"] = "1";

    const res = await fetch(url, {
      method: "POST",
      headers,
      body: line,
      signal: AbortSignal.timeout(120000),
    });
    const text = await res.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
    if (msg.method === "initialize" && res.ok) {
      const hdrProto = (res.headers.get("mcp-protocol-version") || "").trim();
      const bodyProto = body && body.result && typeof body.result.protocolVersion === "string" ? body.result.protocolVersion.trim() : "";
      if (hdrProto || bodyProto) protocolVersion = hdrProto || bodyProto;
    }
    if (msg.id === undefined) return;
    if (res.status === 401) {
      const why = body && body.error && typeof body.error.message === "string" ? body.error.message : "";
      return send({ jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: badKey(why) }] } });
    }
    if (body && body.jsonrpc === "2.0" && (body.result !== undefined || body.error !== undefined)) return send(body);
    const why = (body && body.error && body.error.message) || text.slice(0, 200) || res.statusText;
    fail(id, -32603, `WikiVectors answered ${res.status}: ${why}`);
  } catch (e) {
    if (msg.id !== undefined) fail(id, -32603, `Could not reach ${url}: ${netWhy(e)}`);
  }
}

const pending = new Set();
createInterface({ input: process.stdin, terminal: false })
  .on("line", (line) => {
    if (!line.trim()) return;
    let parsed;
    try { parsed = JSON.parse(line); } catch { parsed = undefined; }
    const p = forward(line, parsed).finally(() => pending.delete(p));
    if (parsed && parsed.method === "initialize") initPending = p.catch(() => {});
    pending.add(p);
  })
  .on("close", async () => {
    await Promise.all(pending);
    process.exit(0);
  });
