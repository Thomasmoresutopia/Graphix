#!/usr/bin/env node
// Relie un logiciel qui ne connaît que les serveurs MCP « stdio » à Graphix, qui tourne à côté.
import readline from 'node:readline';
const url = process.argv.slice(2).find(a => /^http/.test(a)) || `http://127.0.0.1:${process.env.GRAPHIX_PORT || 4747}/mcp`; let sid = '', chain = Promise.resolve(), left = 0;
const out = m => process.stdout.write(JSON.stringify(m) + '\n');
async function send(m) {
  const call = () => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(sid ? { 'mcp-session-id': sid } : {}) }, body: JSON.stringify(m) });
  try { const r = await call(); sid = r.headers.get('mcp-session-id') || sid; if (r.status === 202) return; out(await r.json()); }
  catch { if (m.id !== undefined) out({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'Graphix n’est pas ouvert. Lancez l’application, puis réessayez.' } }); }
}
const rl = readline.createInterface({ input: process.stdin }); const end = () => { if (rl.closed && !left) process.exit(0); };
rl.on('line', l => { l = l.trim(); if (!l) return; let m; try { m = JSON.parse(l); } catch { return out({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); } left++; const go = () => send(m).finally(() => { left--; end(); }); if (m.method === 'initialize' || m.id === undefined) chain = chain.then(go); else chain.then(go); }); rl.on('close', () => { rl.closed = true; end(); });
