// npm run check:chat
// The DeepSeek backup in lib/groq.js. Offline: fetch is stubbed before the
// Groq SDK loads, so no model is called.
import assert from "node:assert/strict";

let groqStatus = 429;
let deepseek = [];
let sent = [];
const reply = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-should-retry": "false" },
  });
const message = (m) => ({ choices: [{ message: m }] });
globalThis.fetch = async (url, init) => {
  if (!String(url).includes("deepseek")) {
    return groqStatus === 200 ? reply(200, message({ content: "groq" })) : reply(groqStatus, { error: { message: "no" } });
  }
  sent.push(JSON.parse(init.body));
  return reply(...deepseek[Math.min(sent.length, deepseek.length) - 1]);
};
console.warn = console.error = () => {};
process.env.GROQ_API_KEY = "test";
process.env.DEEPSEEK_API_KEY = "test";
const { chat, MODEL_FAST, FALLBACK_MODEL } = await import("../lib/groq.js");

const ask = (extra) => chat({ model: MODEL_FAST, messages: [], max_tokens: 100, ...extra });
const reset = (status, ...replies) => {
  groqStatus = status;
  deepseek = replies;
  sent = [];
};
const ok = [200, message({ content: "deepseek" })];

reset(200, ok);
assert.equal((await ask()).choices[0].message.content, "groq");
assert.equal(sent.length, 0, "the backup stays idle while Groq answers");

reset(429, ok);
assert.equal((await ask({ reasoning_effort: "low" })).choices[0].message.content, "deepseek");
assert.equal(sent[0].model, FALLBACK_MODEL);
assert.deepEqual(sent[0].thinking, { type: "disabled" });
assert.equal(sent[0].max_tokens, 100, "no reasoning headroom");
assert.ok(!("reasoning_effort" in sent[0]) && !("fallback" in sent[0]));

reset(429, ok);
await assert.rejects(ask({ fallback: false }), { status: 429 });
assert.equal(sent.length, 0, "Groq-only content never reaches DeepSeek");

reset(429, [200, message({ content: "   " })], ok);
assert.equal((await ask()).choices[0].message.content, "deepseek", "blank JSON reply retried once");
reset(429, [200, message({ content: "", tool_calls: [{ id: "1" }] })]);
await ask();
assert.equal(sent.length, 1, "a tool call is not a blank reply");

reset(429, [402, { error: { message: "Insufficient Balance" } }]);
await assert.rejects(ask(), { status: 429 }, "callers see the rate limit, not the billing error");
reset(400, ok);
await assert.rejects(ask(), { status: 400 });
assert.equal(sent.length, 0, "only a rate limit triggers the backup");

process.stdout.write("All chat fallback checks passed.\n");
