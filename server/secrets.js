// Les clés d'accès de l'utilisateur : dans un fichier à part, lisible par lui seul, jamais renvoyées à l'écran ni aux agents.
import fs from 'node:fs';
import path from 'node:path';
export class Secrets {
  constructor(home) { this.f = path.join(home, 'cles.json'); try { this.k = JSON.parse(fs.readFileSync(this.f, 'utf8')); } catch { this.k = {}; } }
  get(n) { return this.k[n] || ''; }
  set(n, v) { v = String(v || '').trim(); if (v) this.k[n] = v; else delete this.k[n]; fs.writeFileSync(this.f + '.tmp', JSON.stringify(this.k), { mode: 0o600 }); fs.renameSync(this.f + '.tmp', this.f); }
  names() { return Object.keys(this.k); }
}
