// A small Model Context Protocol server (streamable HTTP, stateless, JSON replies).
// Claude calls it with JSON-RPC; tools run as the signed-in person.
import { TOOLS } from './tools.js';
import { HelmError } from './helm.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const INSTRUCTIONS = `LCX Helm is LCX's work tracker (workspaces, items, sprints, releases).
Item keys look like LIB-12. Use find_items before creating, to avoid duplicates.
When assigning, use people's names from list_people, or "me".
Share item links (the url field) in your answers.`;

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export async function handleMcp(body, { helm, ctx, version = '1.0.0' }) {
  const batch = Array.isArray(body);
  const msgs = batch ? body : [body];
  const out = [];
  for (const m of msgs) {
    if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') { out.push(err(m?.id, -32600, 'Invalid request')); continue; }
    if (m.id === undefined || m.id === null) continue;   // notifications need no reply
    out.push(await one(m, { helm, ctx, version }));
  }
  if (!out.length) return { status: 202, json: null };
  return { status: 200, json: batch ? out : out[0] };
}

async function one(m, { helm, ctx, version }) {
  const p = m.params || {};
  switch (m.method) {
    case 'initialize':
      return ok(m.id, {
        protocolVersion: VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : VERSIONS[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'lcx-helm', title: 'LCX Helm', version },
        instructions: INSTRUCTIONS,
      });
    case 'ping':
      return ok(m.id, {});
    case 'tools/list':
      return ok(m.id, {
        tools: TOOLS.map((t) => ({
          name: t.name,
          title: t.name.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()),
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: { readOnlyHint: !!t.readOnly, destructiveHint: false, idempotentHint: !!t.readOnly, openWorldHint: false },
        })),
      });
    case 'tools/call': {
      const t = TOOLS.find((x) => x.name === p.name);
      if (!t) return err(m.id, -32602, `Unknown tool: ${p.name}`);
      try {
        const result = await t.run(helm, ctx, p.arguments || {});
        return ok(m.id, {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          structuredContent: Array.isArray(result) ? { items: result } : result,
        });
      } catch (e) {
        // problems the person can fix (wrong key, no access) go back to Claude as a tool error
        const msg = e instanceof HelmError ? e.message : 'LCX Helm had a problem: ' + (e?.message || e);
        return ok(m.id, { content: [{ type: 'text', text: msg }], isError: true });
      }
    }
    case 'resources/list': return ok(m.id, { resources: [] });
    case 'prompts/list': return ok(m.id, { prompts: [] });
    default:
      return err(m.id, -32601, `Method not found: ${m.method}`);
  }
}
