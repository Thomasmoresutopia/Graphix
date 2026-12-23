# Volubile

Un logiciel d'infographie et de motion design qu'on pilote à la voix, au texte, à la souris ou par un agent IA. Il fonctionne sur votre ordinateur, dans une fenêtre Chrome ou Edge.

![L'éditeur de Volubile](captures/interface.png)

## Lancer

Avec Node 20 ou plus récent, clonez ce dépôt puis lancez `node server/index.js` : il n'y a rien d'autre à installer. Pour un logiciel prêt à double-cliquer, avec Node inclus, prenez le paquet de votre système dans les [versions publiées](https://github.com/Thomasmoresutopia/Graphix/releases) s'il y en a, ou fabriquez-les avec `scripts/paquets.sh`.

**Windows** : décompressez le dossier, puis double-cliquez sur `Volubile.cmd`. Si Windows affiche « Windows a protégé votre ordinateur », cliquez sur « Informations complémentaires », puis « Exécuter quand même » : le logiciel n'est pas signé.

**Linux** (toutes distributions, processeurs Intel, AMD ou ARM 64 bits) :

- Partout (Fedora, Arch, openSUSE, Ubuntu…) : décompressez `Volubile-Linux.tar.gz`, puis lancez `./installer.sh` dans le dossier, sans `sudo`. `./installer.sh --desinstaller` l'enlève.
- Ubuntu, Debian et Mint sur Intel ou AMD, si vous préférez un paquet : `sudo apt install ./volubile_amd64.deb`.
- Alpine, NixOS ou une distribution antérieure à 2018 : installez d'abord Node.js 20 ou plus récent, le Node fourni n'y fonctionne pas.

Volubile apparaît ensuite dans le menu des applications, et s'arrête tout seul après la fermeture de sa fenêtre. La commande `volubile` marche aussi dans un terminal. Pour la voix, préférez Google Chrome ou Edge : Chromium et Brave n'ont souvent pas la reconnaissance vocale en ligne.

**Mac** : décompressez le dossier, puis double-cliquez sur `Volubile.command`. Au premier lancement, macOS le bloque car il n'est pas signé : ouvrez Réglages Système, Confidentialité et sécurité, puis « Ouvrir quand même ».

Il faut Chrome ou Edge. Sous Windows et Mac, gardez la fenêtre noire ouverte pendant que vous travaillez. Vos projets et vos exports sont dans le dossier `Volubile` de votre dossier personnel, et tout s'enregistre au fur et à mesure.

## Commander

- **Voix** : cliquez sur le micro jaune pour l'écoute continue, ou maintenez la touche V.
- **Texte** : écrivez dans la barre du bas (touche `/`).
- Les ordres simples s'exécutent tout de suite, sans agent : « mets le titre en rouge », « plus grand », « format vertical », « annule ». La liste est dans l'aide (`?`).
- Le reste part chez l'agent choisi. Il voit la scène, la modifie sous vos yeux et vérifie son rendu. Ctrl+Z annule toute sa réponse d'un coup.

## Agents IA

Volubile utilise l'agent installé et connecté sur votre ordinateur, avec votre propre abonnement ou votre clé. Choisissez-le dans Réglages, « Utiliser ici ».

« Relier au terminal » inscrit Volubile chez l'agent, pour le piloter depuis sa fenêtre habituelle :

| Agent | Commande équivalente |
|---|---|
| Claude Code | `claude mcp add --transport http --scope user volubile http://127.0.0.1:4747/mcp` |
| Codex | `codex mcp add volubile --url http://127.0.0.1:4747/mcp` |
| Hermes | `hermes config set mcp_servers.volubile.url http://127.0.0.1:4747/mcp` |
| OpenCode | dans `opencode.json` : `{"mcp":{"volubile":{"type":"remote","url":"http://127.0.0.1:4747/mcp","enabled":true}}}` |
| Autre | tout client MCP à l'adresse `http://127.0.0.1:4747/mcp`, ou une commande libre avec `{prompt}` |

Lancés depuis Volubile, Claude n'a accès qu'aux outils de Volubile, Codex est en lecture seule sur vos fichiers, et OpenCode ne peut ni modifier de fichier ni lancer de commande. Une commande libre garde tous ses droits.

## Ce qu'il sait faire

Textes, compteurs, formes, tracés, 2 200 icônes, images, vidéos, sons, 9 graphiques, 8 fonds animés, groupes, masques, modes de fusion, ombres, flous et dégradés. 20 animations d'entrée et de sortie (par lettre, mot ou ligne), boucles, images clés avec courbes, trajectoires, caméra. Export MP4, WebM (dont fond transparent), GIF, PNG, suite de PNG, SVG et PDF.

Pas encore : 3D, effets vidéo avancés, import de projets After Effects ou Illustrator.

## Vie privée

Le serveur n'écoute que sur cet ordinateur (127.0.0.1) et refuse les demandes venant d'autres sites. Deux choses en sortent : la voix, que le navigateur transcrit en général en ligne (sauf si vous installez la version hors ligne dans Réglages), et vos demandes à l'agent, avec la description du projet et des aperçus.

## Fichiers

`server/` : serveur local, outils MCP (`mcp.js`), lancement des agents (`agents.js`), mode d'emploi des agents (`guide.js`), modèles (`templates.js`). `public/js/` : `core.js` (document), `render.js` et `charts.js` (rendu), `commands.js` (ordres instantanés), `voice.js`, `export.js`, et l'interface. Aucune dépendance à installer. Tests : `npm test`. `scripts/paquets.sh` refabrique les paquets Windows, Mac et Linux.

Composants inclus : Mediabunny (MPL 2.0) et son encodeur AAC tiré de FFmpeg (LGPL 2.1), gifenc (MIT), icônes Lucide (ISC), polices sous licence OFL ou Apache 2.0, Node.js (MIT) dans les paquets.
