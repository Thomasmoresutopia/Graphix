// Inscrit Graphix dans la configuration d'un autre logiciel. On ajoute une seule entrée, et on garde une copie du fichier d'avant.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { PONT } from './acp.js';
const H = os.homedir(), P = process.platform, conf = (...a) => P === 'darwin' ? path.join(H, 'Library/Application Support', ...a) : P === 'win32' ? path.join(process.env.APPDATA || path.join(H, 'AppData/Roaming'), ...a) : path.join(H, '.config', ...a);
const std = u => ({ command: process.execPath, args: [PONT, u] }), S = ['mcpServers'];
export const CLIENTS = {
  'claude-desktop': ['Claude Desktop', conf('Claude/claude_desktop_config.json'), S, std], cursor: ['Cursor', path.join(H, '.cursor/mcp.json'), S, u => ({ url: u })], copilot: ['GitHub Copilot', path.join(H, '.copilot/mcp-config.json'), S, u => ({ type: 'local', ...std(u), tools: ['*'] })], gemini: ['Gemini CLI', path.join(H, '.gemini/settings.json'), S, u => ({ httpUrl: u })],
  opencode: ['OpenCode', path.join(H, '.config/opencode/opencode.json'), ['mcp'], u => ({ type: 'remote', url: u, enabled: true })], antigravity: ['Antigravity', path.join(H, '.gemini/antigravity/mcp_config.json'), S, std], cline: ['Cline (VS Code)', conf('Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json'), S, std], kiro: ['Kiro', path.join(H, '.kiro/settings/mcp.json'), S, std], trae: ['Trae', conf('Trae/User/mcp.json'), S, std], openclaw: ['OpenClaw', path.join(H, '.openclaw/openclaw.json'), ['mcp', 'servers'], std], vscode: ['VS Code', conf('Code/User/mcp.json'), ['servers'], u => ({ type: 'http', url: u })], windsurf: ['Windsurf', path.join(H, '.codeium/windsurf/mcp_config.json'), S, std],
};
export const listClients = () => Object.entries(CLIENTS).map(([key, [name, f]]) => ({ key, name, there: fs.existsSync(path.dirname(f)) || fs.existsSync(f), done: (() => { try { return /"graphix"/.test(fs.readFileSync(f, 'utf8')); } catch { return false; } })() }));
export function plug(key, url) {
  const c = CLIENTS[key]; if (!c) throw new Error('Logiciel inconnu.'); const [name, f, keys, make] = c; let j = {}, src = null; try { src = fs.readFileSync(f, 'utf8'); } catch { }
  const entry = make(url), show = () => JSON.stringify(keys.reduceRight((o, k) => ({ [k]: o }), { graphix: entry }), null, 2); if (src?.trim()) try { j = JSON.parse(src); } catch { return { ok: false, file: f, message: `Le fichier de ${name} contient des commentaires ou une erreur, je n’y touche pas. À ajouter à la main dans ${f} :`, snippet: show() }; } // un fichier qu'on ne sait pas relire, on n'y touche pas
  if (typeof j !== 'object' || Array.isArray(j)) return { ok: false, file: f, message: 'Ce fichier de configuration n’a pas la forme attendue.', snippet: show() }; let o = j; for (const k of keys) o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {}; o.graphix = entry;
  fs.mkdirSync(path.dirname(f), { recursive: true }); if (src != null) fs.writeFileSync(f + '.avant-graphix', src); fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n'); return { ok: true, file: f, message: `Graphix est relié à ${name}. Relancez ${name} pour voir ses outils.` };
}
