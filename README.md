# Graphix

Des films d'animation 2D, des présentations, des graphiques animés, des sites, des applications, des tableaux de bord et des documents, pilotés à la voix, au texte, à la souris ou par un agent IA, y compris une IA locale. Graphix fonctionne sur votre ordinateur, dans une fenêtre Chrome ou Edge.

![L'éditeur de Graphix](captures/interface.png)

## Lancer

Avec Node 20 ou plus récent, clonez ce dépôt puis lancez `node server/index.js` : il n'y a rien d'autre à installer. Pour un logiciel prêt à double-cliquer, avec Node inclus, prenez le paquet de votre système dans les [versions publiées](https://github.com/Thomasmoresutopia/Graphix/releases) s'il y en a, ou fabriquez-les avec `scripts/paquets.sh`.

**Windows** : décompressez le dossier, puis double-cliquez sur `Graphix.cmd`. Si Windows affiche « Windows a protégé votre ordinateur », cliquez sur « Informations complémentaires », puis « Exécuter quand même » : le logiciel n'est pas signé.

**Linux** (toutes distributions, processeurs Intel, AMD ou ARM 64 bits) :

- Partout (Fedora, Arch, openSUSE, Ubuntu…) : décompressez `Graphix-Linux.tar.gz`, puis lancez `./installer.sh` dans le dossier, sans `sudo`. `./installer.sh --desinstaller` l'enlève.
- Ubuntu, Debian et Mint sur Intel ou AMD, si vous préférez un paquet : `sudo apt install ./graphix_amd64.deb`.
- Alpine, NixOS ou une distribution antérieure à 2018 : installez d'abord Node.js 20 ou plus récent, le Node fourni n'y fonctionne pas.

Graphix apparaît ensuite dans le menu des applications, et s'arrête tout seul après la fermeture de sa fenêtre. La commande `graphix` marche aussi dans un terminal. Pour la voix, préférez Google Chrome ou Edge : Chromium et Brave n'ont souvent pas la reconnaissance vocale en ligne.

**Mac** : décompressez le dossier, puis double-cliquez sur `Graphix.command`. Au premier lancement, macOS le bloque car il n'est pas signé : ouvrez Réglages Système, Confidentialité et sécurité, puis « Ouvrir quand même ».

Il faut Chrome ou Edge. Sous Windows et Mac, gardez la fenêtre noire ouverte pendant que vous travaillez. Vos projets et vos exports sont dans le dossier `Graphix` de votre dossier personnel, et tout s'enregistre au fur et à mesure.

## L'écran

Trois choses seulement : l'image, la timeline, et une ligne qui montre le but de l'agent et ce qu'il fait. Cette ligne sert aussi à lui parler. Le reste vient quand on le demande :

- **Voix** : cliquez sur le micro jaune pour l'écoute continue, ou maintenez la touche V.
- **Texte** : cliquez dans la ligne ou appuyez sur `/`. Les actions utiles s'affichent, filtrées par ce que vous écrivez : « présenter », « exporter », « charte », « projets »…
- **Souris** : clic droit sur l'image ou sur une scène de la timeline.
- **Clavier** : A ajouter, Entrée régler, E ajouter une étape, F5 présenter, Ctrl+O projets, Ctrl+E exporter, `?` toute la liste.

Les ordres simples s'exécutent tout de suite, sans agent : « mets le titre en rouge », « plus grand », « format vertical », « annule ». Le reste part chez l'agent choisi. Il voit la scène, la modifie sous vos yeux et vérifie son rendu. Ctrl+Z annule toute sa réponse d'un coup.

## Présenter

Une présentation est une suite de scènes. F5 la joue en plein écran : elle s'arrête à la fin de chaque scène, ou aux étapes que vous avez posées (gouttes jaunes de la timeline), et reprend au clic, à l'espace ou aux flèches. Maj+F5 ouvre en plus la fenêtre de l'orateur, avec vos notes, la suite et le chronomètre.

- **Reprendre un PowerPoint** : déposez un fichier `.pptx` dans la fenêtre. Textes, images, formes, tableaux, graphiques, notes et ordre des clics deviennent des scènes modifiables. Les effets propres à PowerPoint (3D, SmartArt sans aperçu, nuages de points) sont signalés s'ils manquent.
- **Charte de l'entreprise** : couleurs, polices, logo et consignes, saisis une fois ou lus dans un PowerPoint, puis appliqués à chaque nouvelle scène.
- **Rendre un PowerPoint** : l'export `.pptx` garde de vrais textes, formes, images et graphiques modifiables. Une scène devient une diapositive ; les animations ne suivent pas, et ce que PowerPoint ne sait pas dessiner devient une image.
- **Partager** : un fichier HTML autonome qui se présente dans n'importe quel navigateur, sans Graphix ni internet ; un PDF ; ou une vidéo.

## Films d'animation

Donnez une idée : « Fais un dessin animé sur un renard qui cherche sa maison ». L'agent écrit l'histoire, choisit les personnages et tourne les plans. Graphix s'occupe du reste : décors, gestes, regards, cadrages, sous-titres, voix, musique et bruitages. Le modèle « Film d'animation » montre un exemple complet d'une minute.

![Un film dans Graphix](captures/film.png)

- **Personnages** : humains de tout âge et animaux, robot, monstre, fantôme. Visage, vêtements et couleurs se règlent, avec 12 humeurs et une trentaine d'actions.
- **Lieux** : 34 décors, à l'aube, le jour, au coucher du soleil ou la nuit, sous la pluie, la neige, l'orage… et 78 objets.
- **Scénario** : cliquez sur un plan dans la timeline, puis Entrée. Chaque ligne dit qui parle, ce qu'il fait et comment il se sent. Le plan se recale tout seul sur vos changements.
- **Voix** : 10 voix en français et dans d'autres langues, installées une seule fois à votre demande (400 Mo), puis utilisées sans internet. Vous pouvez aussi enregistrer la vôtre, réplique par réplique, avec le micro. Sans voix, les lèvres bougent et les sous-titres suivent.
- **Ordres immédiats** : « Léa est triste », « fais sauter Milo », « mets la nuit », « fais pleuvoir », « mets une musique joyeuse », « cache les sous-titres ».
- **Export** : MP4, WebM, GIF ou fichier HTML autonome, en format large, carré ou vertical.

Pas encore : dessiner image par image avec pelure d'oignon, ou animer un personnage que vous avez dessiné vous-même.

## Pages, applications et documents

« Fais un site pour mon café », « une facture pour la mairie », « un tableau de bord des ventes », « une newsletter » : Graphix crée de vraies pages web, adaptées au téléphone, que vous retouchez à la souris.

![Un site dans Graphix](captures/site.png)

- **Cinq sortes de projets** : site, application mobile, tableau de bord, document A4 (devis, facture, rapport, CV) et e-mail. Une quarantaine de blocs, et l'agent peut aussi écrire sa propre page HTML.
- **Retoucher** : cliquez un élément pour le régler, double-cliquez un texte pour l'écrire. Épinglez un commentaire et confiez-le à l'agent.
- **Style** : 152 styles prêts, ou votre charte, lue sur votre site, dans un PowerPoint ou dans un fichier `DESIGN.md`.
- **Reprendre** : une page web par son adresse, un fichier HTML, un site en ZIP, une maquette Figma (avec votre clé Figma).
- **Données vivantes** : reliez un graphique, un tableau ou des chiffres à un CSV, un JSON ou une feuille Google Sheets publiée. Ils se mettent à jour tout seuls.
- **Vérifier** : liens cassés, contrastes, textes trop petits, débordements sur téléphone.
- **Exporter** : HTML autonome, site en ZIP, projet React, Next.js ou Vue, PDF, PNG, Markdown, e-mail prêt à envoyer.
- **Mettre en ligne** chez Vercel ou Netlify avec votre propre clé. Rien n'est publié sans votre clic.

## Et aussi

- **Images et vidéos générées** avec votre clé OpenAI ou fal, ou un Stable Diffusion installé chez vous. Ces services sont payants, à leurs tarifs.
- **Versions** : Graphix garde l'état du projet avant chaque passage de l'agent. Vous revenez en arrière quand vous voulez.
- **Savoir-faire** : des consignes de métier au format `SKILL.md`, celui de Claude, Codex et Open Design, ajoutées depuis GitHub, un dossier ou un ZIP.
- **Mémoire** et **tâches programmées**, qui tournent tant que Graphix est ouvert.
- **Travailler à plusieurs** sur le même réseau : « Travailler à plusieurs » donne un lien secret. Les invités modifient et commentent, sans accès à vos réglages, à vos autres projets ni à votre agent.
- **Crayon** : touche D, puis dessinez sur la scène.

## IA locale

Rien à payer, rien ne sort de l'ordinateur, et cela marche sans internet.

1. Installez [Ollama](https://ollama.com/download) et lancez-le.
2. Dans Graphix, ouvrez « Agent et voix » et cliquez sur « Télécharger » : le modèle conseillé dépend de la mémoire de votre ordinateur (4 Go à télécharger pour le plus petit).

LM Studio, llama.cpp, Jan et vLLM sont aussi reconnus dès qu'ils sont lancés. Une entreprise peut indiquer l'adresse d'un serveur commun, compatible Ollama ou OpenAI : une seule machine sert alors toute l'équipe.

Le modèle ne décide que du contenu. La mise en page, l'animation et le contrôle des chiffres sont faits par Graphix, ce qui permet d'utiliser un petit modèle. Mesuré avec Qwen3.5 4B sur 4 cœurs, sans carte graphique : environ 50 secondes pour une présentation de cinq scènes, et un peu plus d'une minute pour un film de quatre plans. Pour les pages, compté sur la même machine : 40 à 60 secondes pour une facture, une à deux minutes pour un site de trois pages. Relisez toujours : un petit modèle peut inventer un détail, et Graphix signale les chiffres qui ne viennent pas de vous. Un petit modèle écrit des histoires simples ; un modèle plus grand les raconte mieux.

## Autres agents

Graphix utilise l'agent installé et connecté sur votre ordinateur, avec votre propre abonnement ou votre clé. Choisissez-le dans « Agent et voix ». Claude Code, Codex, OpenCode et Hermes sont pris en charge directement, 25 autres (Gemini, Copilot, Cursor, Goose, Qwen…) par le protocole ACP. Sans agent installé, une clé d'API suffit : Claude, OpenAI ou tout service compatible.

« Relier au terminal » inscrit Graphix chez l'agent, pour le piloter depuis sa fenêtre habituelle :

| Agent | Commande équivalente |
|---|---|
| Claude Code | `claude mcp add --transport http --scope user graphix http://127.0.0.1:4747/mcp` |
| Codex | `codex mcp add graphix --url http://127.0.0.1:4747/mcp` |
| Hermes | `hermes config set mcp_servers.graphix.url http://127.0.0.1:4747/mcp` |
| OpenCode | dans `opencode.json` : `{"mcp":{"graphix":{"type":"remote","url":"http://127.0.0.1:4747/mcp","enabled":true}}}` |
| Autre | tout client MCP à l'adresse `http://127.0.0.1:4747/mcp`, ou une commande libre avec `{prompt}` |

Lancés depuis Graphix, Claude n'a accès qu'aux outils de Graphix, Codex est en lecture seule sur vos fichiers, et OpenCode ne peut ni modifier de fichier ni lancer de commande. Une commande libre garde tous ses droits.

## Ce qu'il sait faire

Textes, compteurs, formes, tracés, 2 200 icônes, images, vidéos, sons, 9 graphiques, 8 fonds animés, groupes, masques, modes de fusion, ombres, flous et dégradés. 20 animations d'entrée et de sortie (par lettre, mot ou ligne), boucles, images clés avec courbes, trajectoires, caméra. Onze sortes de scènes prêtes à remplir, six thèmes, tous les formats d'écran. Export HTML autonome, PDF, PowerPoint, MP4, WebM (dont fond transparent), GIF, PNG, suite de PNG et SVG.

Pas encore : travailler à plusieurs par internet, 3D, effets vidéo avancés, import de projets After Effects ou Illustrator.

## Vie privée

Le serveur n'écoute que sur cet ordinateur (127.0.0.1) et refuse les demandes venant d'autres sites, sauf pendant un partage que vous ouvrez vous-même, limité au réseau local et à ceux qui ont le lien. Ce lien n'est pas chiffré : réservez-le à un réseau de confiance. Vos clés restent dans un fichier lisible par vous seul et ne sont jamais montrées à l'agent. Sans service en ligne relié, deux choses sortent de l'ordinateur : la voix, que le navigateur transcrit en général en ligne (sauf si vous installez la version hors ligne dans Réglages), et vos demandes à l'agent, avec la description du projet et des aperçus. Avec une IA locale, vos demandes ne sortent pas. Les voix des personnages sont téléchargées une fois depuis Hugging Face, puis fabriquées sur votre ordinateur.

## Fichiers

`server/` : serveur local, outils MCP (`mcp.js`), IA locale (`local.js`, `local-web.js`), clés d'API (`api.js`), agents ACP (`acp.js`), versions, savoir-faire, imports et mise en ligne (`atelier.js`), médias générés (`media.js`), exports de pages (`sorties.js`), lancement des autres agents (`agents.js`), mode d'emploi des agents (`guide.js`), modèles (`templates.js`), voix (`voix.js`), musiques et bruitages (`sons.js`). `public/js/` : `core.js` (document), `render.js` et `charts.js` (rendu), `scenes.js` (mise en page automatique), `film.js` (plans et scénario), `people.js`, `props.js` et `sets.js` (personnages, objets, décors), `studio.js` (panneaux du film), `present.js` (lecture), `pptx.js` (import), `pptx-out.js` (export), `web.js`, `web-style.js` et `site.js` (pages), `commands.js` (ordres instantanés), `voice.js`, `export.js`, et l'interface. Aucune dépendance à installer. Tests : `npm test`. `scripts/paquets.sh` refabrique les paquets Windows, Mac et Linux.

Composants inclus : Mediabunny (MPL 2.0) et son encodeur AAC tiré de FFmpeg (LGPL 2.1), gifenc (MIT), styles tirés d'[Open Design](https://github.com/nexu-io/open-design) (Apache 2.0, les noms de marques n'indiquent qu'une inspiration), icônes Lucide (ISC), ONNX Runtime (MIT), polices sous licence OFL ou Apache 2.0, Node.js (MIT) dans les paquets.

Voix, téléchargées à la demande : [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) de Supertone, licence BigScience OpenRAIL-M. Elle permet l'usage commercial, avec des interdictions : par exemple, ne pas imiter quelqu'un sans son accord ni tromper en faisant passer la voix pour humaine.
