// "@Helm ..." in Slack: Claude answers using the same tools as the connector,
// acting as the person who asked.
import { anthropicTools, runTool } from './tools.js';
import { HelmError } from './helm.js';

export async function askClaude({ apiKey, model, helm, ctx, who, question, today, fetchFn = fetch, maxTurns = 8 }) {
  const system = `You are LCX Helm's assistant inside Slack. You act for ${who.name} (role: ${who.role}) in LCX Helm, LCX's work tracker.
Today is ${today}. Use the tools to look things up or make changes; never invent item keys, people or numbers.
Find before you create, to avoid duplicates. If a request is unclear or could change many items, ask one short question instead of guessing.
Reply in Slack mrkdwn, briefly: a sentence or a short list. Link items as <url|KEY>.`;
  const messages = [{ role: 'user', content: question }];
  for (let turn = 0; turn < maxTurns; turn++) {
    const res = await fetchFn('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 1500, system, tools: anthropicTools(), messages }),
    });
    if (!res.ok) throw new Error(`Claude API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    messages.push({ role: 'assistant', content: data.content });
    const calls = (data.content || []).filter((b) => b.type === 'tool_use');
    if (data.stop_reason !== 'tool_use' || !calls.length) {
      return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim() || 'Done.';
    }
    const results = [];
    for (const c of calls) {
      try {
        const out = await runTool(helm, ctx, c.name, c.input);
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out) });
      } catch (e) {
        results.push({ type: 'tool_result', tool_use_id: c.id, is_error: true, content: e instanceof HelmError ? e.message : 'Error: ' + (e?.message || e) });
      }
    }
    messages.push({ role: 'user', content: results });
  }
  return 'That took too many steps. Try asking for one thing at a time.';
}
