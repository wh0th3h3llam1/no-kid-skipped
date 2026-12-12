#!/usr/bin/env node
// Proves the xAI key works: lists models and makes one tiny completion. Prints model + request id, never the key.
// Run: op run --environment "$OP_ENVIRONMENT_ID" -- node scripts/xai-check.mjs
import OpenAI from 'openai';
if (!process.env.XAI_API_KEY) { console.log('XAI_API_KEY not set. Run this through op run with the no-kid-skipped Environment.'); process.exit(2); }
const c = new OpenAI({ apiKey: process.env.XAI_API_KEY, baseURL: process.env.XAI_BASE_URL || 'https://api.x.ai/v1', timeout: 20000, maxRetries: 1 });
try {
  const ids = []; for await (const m of c.models.list()) ids.push(m.id);
  const wanted = process.env.XAI_MODEL;
  const pick = (wanted && ids.includes(wanted)) ? wanted : (ids.filter((i) => /^grok-4/.test(i) && !/image|vision|imagine|embed/i.test(i)).sort().reverse()[0] ?? ids.filter((i) => /^grok/.test(i)).sort().reverse()[0]);
  console.log(`models available: ${ids.join(', ')}`);
  if (wanted && !ids.includes(wanted)) console.log(`XAI_MODEL "${wanted}" is NOT listed; using ${pick}`);
  const { data, response } = await c.chat.completions.create({ model: pick, temperature: 0, max_tokens: 10, messages: [{ role: 'user', content: 'Reply with the word ok.' }] }).withResponse();
  console.log(`model used: ${data.model}`);
  console.log(`request id: ${response.headers.get('x-request-id') || data.id}`);
  console.log(`reply: ${data.choices[0]?.message?.content}`);
} catch (e) {
  console.log(`xAI check FAILED: ${e?.status ? `HTTP ${e.status} ` : ''}${String(e?.message || e).replace(/xai-[A-Za-z0-9]+/g, 'xai-***').slice(0, 200)}`);
  process.exit(1);
}
