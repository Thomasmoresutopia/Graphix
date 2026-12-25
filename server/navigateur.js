// Le navigateur de l'ordinateur : il affiche l'éditeur, et rend en arrière-plan les images et les PDF des pages web.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { which } from './agents.js';

export function findBrowser() {
  const P = process.platform, said = process.env.GRAPHIX_BROWSER, pf = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const c = P === 'win32' ? pf.flatMap(d => [path.join(d, 'Google/Chrome/Application/chrome.exe')]).concat(pf.map(d => path.join(d, 'Microsoft/Edge/Application/msedge.exe'))) : P === 'darwin' ? ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'].flatMap(n => [`/Applications/${n}.app/Contents/MacOS/${n}`, path.join(os.homedir(), `Applications/${n}.app/Contents/MacOS/${n}`)]) : ['google-chrome', 'google-chrome-stable', 'microsoft-edge', 'microsoft-edge-stable', 'chromium', 'chromium-browser', 'brave-browser', 'vivaldi-stable', ...['/var/lib/flatpak/exports/bin', path.join(os.homedir(), '.local/share/flatpak/exports/bin')].flatMap(d => ['com.google.Chrome', 'com.microsoft.Edge', 'org.chromium.Chromium', 'com.brave.Browser'].map(n => path.join(d, n)))].map(which).filter(Boolean);
  return [said, ...c].filter(Boolean).find(f => fs.existsSync(f)) || null;
}
export function openWindow(url) {
  const P = process.platform, bin = findBrowser(), run = (b, a) => { const p = spawn(b, a, { detached: true, stdio: 'ignore' }); p.on('error', () => { }); p.unref(); };
  if (bin) run(bin, [`--app=${url}`, '--window-size=1500,950']); else P === 'win32' ? run('cmd.exe', ['/c', 'start', '', url]) : run(P === 'darwin' ? 'open' : 'xdg-open', [url]);
}

// Les pages à photographier sont servies un court instant sous une adresse secrète, dans un bac à sable
export const shelf = new Map(); let queue = Promise.resolve();
const once = (url, args, out, keep) => new Promise((ok, ko) => {
  const bin = findBrowser(); if (!bin) return ko(new Error('Il faut Chrome, Edge, Brave ou Chromium sur cet ordinateur pour créer cette image ou ce PDF.'));
  const dir = fs.mkdtempSync(path.join(keep, 'rendu-')), file = path.join(dir, out), p = spawn(bin, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', `--user-data-dir=${path.join(dir, 'profil')}`, ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), ...args(file), url], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true }); let er = '', done = false;
  const end = e => { if (done) return; done = true; clearTimeout(t); clearInterval(w); try { p.kill('SIGKILL'); } catch { } let b = null; try { b = fs.readFileSync(file); } catch { } setTimeout(() => fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }, () => { }), 400); b?.length ? ok(b) : ko(e || new Error('Le navigateur n’a rien rendu. ' + er.trim().split('\n').pop().slice(0, 200))); }, t = setTimeout(() => end(new Error('Le rendu de la page a pris trop de temps.')), 60000);
  let size = -1; const w = setInterval(() => { const s = fs.statSync(file, { throwIfNoEntry: false })?.size || 0; if (s && s === size) end(); size = s; }, 500); // certaines versions écrivent le fichier mais tardent à se fermer
  p.stderr.on('data', d => { er = (er + d).slice(-2000); }); p.on('error', end); p.on('exit', () => setTimeout(end, 60));
});
export function capture(app, html, { width = 1440, height = 900, scale = 1, pdf = false } = {}) {
  const key = crypto.randomBytes(16).toString('hex'), url = `${app.url}/rendu/${key}`, W = Math.round(Math.min(4000, Math.max(200, width))), H = Math.round(Math.min(16000, Math.max(200, height))); shelf.set(key, html);
  const job = () => once(url, f => pdf ? [`--print-to-pdf=${f}`, '--no-pdf-header-footer', '--virtual-time-budget=5000'] : [`--screenshot=${f}`, `--window-size=${W},${H}`, `--force-device-scale-factor=${scale}`, '--virtual-time-budget=5000'], pdf ? 'page.pdf' : 'page.png', app.agents.files).finally(() => shelf.delete(key));
  const r = queue.then(job, job); queue = r.catch(() => { }); return r;
}
