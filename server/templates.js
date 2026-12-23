// Modèles de départ. Les chiffres et les noms y sont fictifs et signalés comme tels.
import { applyOp, newDoc } from '../public/js/core.js';
const build = (doc, layers) => { const d = newDoc(doc); for (const l of layers) applyOp(d, { op: 'add', layer: l }); return d; };
const T = (id, text, o) => ({ id, type: 'text', text, ...o });

export const TEMPLATES = [
  { id: 'bienvenue', name: 'Bienvenue', desc: 'Une démo animée à modifier', make: () => build({ name: 'Bienvenue', width: 1920, height: 1080, duration: 7, background: '#17324d', palette: ['#ffd23f', '#f6f3ec', '#ff6b4a', '#5fb3f0'] }, [
    { id: 'soleil', name: 'Soleil', type: 'ellipse', w: 640, h: 640, x: 1420, y: 560, fill: '#ffd23f', enter: { preset: 'pop', dur: 1, ease: 'outExpo' }, loop: { preset: 'float', amount: 10 } },
    { id: 'rayons', name: 'Rayons', type: 'star', w: 880, h: 880, sides: 24, inner: .86, x: 1420, y: 560, stroke: '#ffd23f', strokeWidth: 5, fill: 'transparent', start: .25, enter: { preset: 'draw', dur: 1.6 }, loop: { preset: 'spin', amount: 8 } },
    { id: 'tige', name: 'Tige', type: 'line', points: [[-330, 170], [-200, 60], [-70, 130], [30, -50], [170, 0], [290, -200]], curve: true, stroke: '#17324d', strokeWidth: 20, x: 1420, y: 600, start: .7, enter: { preset: 'draw', dur: 1.7, ease: 'inOut' } },
    { id: 'fleur', name: 'Fleur', type: 'star', w: 220, h: 220, sides: 6, inner: .6, radius: 34, x: 1715, y: 390, fill: '#ff6b4a', start: 2, enter: { preset: 'spin', dur: .9 }, loop: { preset: 'sway', amount: 8 } },
    T('titre', 'Dites-le.\n*Ça bouge.*', { name: 'Titre', accent: true, accentFill: '#ffd23f', fill: '#f6f3ec', font: 'Bricolage Grotesque', weight: 800, size: 180, tracking: -.035, lineHeight: .98, align: 'left', w: 900, x: 580, y: 440, start: .2, enter: { preset: 'mask', by: 'line', stagger: .16, dur: .95 } }),
    T('aide', 'Essayez : «\u00a0mets le soleil en rouge\u00a0»\nou «\u00a0titre plus grand\u00a0»', { name: 'Aide', fill: '#f6f3ec', font: 'Figtree', weight: 500, size: 44, lineHeight: 1.3, align: 'left', w: 820, x: 540, y: 755, start: 1.4, enter: { preset: 'up', dur: .7, distance: 40 } }),
  ]) },
  { id: 'vierge', name: 'Page blanche', desc: 'Paysage, 6 secondes', make: () => newDoc({ background: '#ffffff' }) },
  { id: 'chiffres', name: 'Chiffres clés', desc: 'Trois compteurs et un titre', make: () => build({ name: 'Chiffres clés', duration: 6, background: '#f4f1e8', palette: ['#d1401f', '#1f3d36', '#e8b23a'] }, [
    T('titre', 'L’année en\ntrois chiffres', { fill: '#1f3d36', font: 'Fraunces', weight: 600, size: 140, tracking: -.03, lineHeight: 1, align: 'left', w: 1100, x: 690, y: 270, enter: { preset: 'mask', by: 'line', stagger: .12 } }),
    ...[[48, ' %', 'de clients fidèles', '#d1401f', 370], [1250, '', 'commandes livrées', '#1f3d36', 960], [36, ' h', 'de délai moyen', '#1f3d36', 1550]].flatMap(([to, suffix, t, c, x], i) => [
      { id: 'trait' + (i + 1), type: 'line', points: [[-230, 0], [230, 0]], stroke: c, strokeWidth: 8, cap: 'butt', x, y: 530, start: .5 + i * .18, enter: { preset: 'draw', dur: .7, ease: 'outExpo' } },
      { id: 'chiffre' + (i + 1), type: 'counter', to, suffix, fill: c, font: 'Bricolage Grotesque', weight: 800, size: 170, align: 'left', w: 520, x: x + 30, y: 660, start: .6 + i * .18, enter: { preset: 'fade', dur: .3 } },
      T('texte' + (i + 1), t, { fill: '#1f3d36', font: 'Figtree', weight: 500, size: 44, align: 'left', w: 460, x, y: 800, start: .8 + i * .18, enter: { preset: 'up', dur: .5, distance: 30 } })]),
    T('note', 'Chiffres d’exemple, à remplacer par les vôtres', { fill: '#5c6f69', font: 'Figtree', weight: 400, size: 30, align: 'left', w: 1640, x: 960, y: 980, start: 1.6, enter: 'fade' }),
  ]) },
  { id: 'graphique', name: 'Graphique animé', desc: 'Colonnes avec une valeur mise en avant', make: () => build({ name: 'Graphique animé', duration: 6, background: '#ffffff', palette: ['#257de0', '#f47230', '#00b894', '#f2a600'] }, [
    T('titre', 'Le vélo passe\n*devant la voiture*', { accent: true, accentFill: '#257de0', fill: '#191919', font: 'Bricolage Grotesque', weight: 800, size: 100, tracking: -.03, lineHeight: 1.02, align: 'left', w: 1640, x: 960, y: 190, enter: { preset: 'mask', by: 'line', stagger: .12 } }),
    { id: 'graphique', type: 'chart', chart: 'column', w: 1640, h: 580, x: 960, y: 640, data: [{ label: 'Avion', value: 6 }, { label: 'Bus', value: 14 }, { label: 'Marche', value: 21 }, { label: 'Voiture', value: 27 }, { label: 'Vélo', value: 32 }], suffix: ' %', highlight: 4, size: 38, start: .5, growStagger: .12 },
    T('source', 'Données d’exemple', { fill: '#666666', font: 'Figtree', weight: 400, size: 28, align: 'left', w: 1640, x: 960, y: 1000, start: 1.4, enter: 'fade' }),
  ]) },
  { id: 'story', name: 'Story promo', desc: 'Vertical, trois temps', make: () => build({ name: 'Story promo', width: 1080, height: 1920, duration: 8, background: '#ff5a36', palette: ['#ff5a36', '#141414', '#ffe9d6'] }, [
    { id: 'motif', type: 'pattern', pattern: 'burst', amount: 42, fill: '#ff7350', speed: .6 },
    { id: 's1', name: 'Temps 1', type: 'group', start: 0, dur: 3, x: 540, y: 960, exit: { preset: 'up', dur: .4 } }, 
    T('t1', 'Trois\njours.', { parent: 's1', fill: '#141414', font: 'Anton', weight: 400, size: 350, upper: true, lineHeight: .95, tracking: -.01, enter: { preset: 'mask', by: 'line', stagger: .14, dur: .7 } }),
    { id: 's2', name: 'Temps 2', type: 'group', start: 2.8, dur: 3, x: 540, y: 960, exit: { preset: 'up', dur: .4 } },
    { id: 'pastille', type: 'star', parent: 's2', sides: 16, inner: .88, radius: 20, w: 940, h: 940, fill: '#141414', enter: { preset: 'spin', dur: .8 }, loop: { preset: 'spin', amount: 10 } },
    { id: 'remise', type: 'counter', parent: 's2', from: 0, to: 40, prefix: '−', suffix: ' %', countDur: 1.1, fill: '#ffe9d6', font: 'Anton', weight: 400, size: 300, start: .2, enter: { preset: 'pop', dur: .6 } },
    { id: 's3', name: 'Temps 3', type: 'group', start: 5.6, dur: 2.4, x: 540, y: 960 },
    T('t3', 'À partir\nde samedi', { parent: 's3', y: -130, fill: '#141414', font: 'Anton', weight: 400, size: 230, upper: true, lineHeight: 1, enter: { preset: 'mask', by: 'line', stagger: .12, dur: .7 } }),
    T('t4', 'votre-site.fr', { parent: 's3', y: 260, fill: '#ffe9d6', font: 'Figtree', weight: 700, size: 64, box: { fill: '#141414', padX: 48, padY: 26, radius: 70 }, start: .5, enter: { preset: 'pop', dur: .5 } }),
  ]) },
  { id: 'logo', name: 'Apparition de logo', desc: 'Symbole dessiné puis nom', make: () => build({ name: 'Apparition de logo', duration: 4, background: '#101418', palette: ['#f3efe4', '#78c6a3'] }, [
    { id: 'symbole', type: 'path', d: 'M50 6 C76 6 94 26 94 50 C94 74 76 94 50 94 C24 94 6 74 6 50 C6 30 20 18 38 18 C58 18 72 32 72 50 C72 66 62 74 50 74 C38 74 30 66 30 54 C30 46 36 40 44 40', w: 260, h: 260, x: 960, y: 420, stroke: '#78c6a3', strokeWidth: 20, enter: { preset: 'draw', dur: 1.5 }, keys: { rotation: [{ t: 0, v: -90, ease: 'out' }, { t: 1.6, v: 0 }] } },
    T('nom', 'Votre marque', { fill: '#f3efe4', font: 'Outfit', weight: 600, size: 130, y: 690, tracking: -.02, start: 1, enter: { preset: 'mask', by: 'char', stagger: .035, dur: .7 } }),
    T('devise', 'Une phrase qui dit l’essentiel', { fill: '#a9b3b0', font: 'Outfit', weight: 400, size: 44, y: 810, start: 1.7, enter: { preset: 'fade', dur: .6 } }),
  ]) },
  { id: 'bandeau', name: 'Bandeau de nom', desc: 'Fond transparent, à poser sur une vidéo', make: () => build({ name: 'Bandeau de nom', duration: 5, background: null, palette: ['#ffcf33', '#141414', '#ffffff'] }, [
    { id: 'barre', type: 'rect', w: 14, h: 170, x: 137, y: 865, fill: '#ffcf33', enter: { preset: 'wipeUp', dur: .4 }, exit: { preset: 'wipeUp', dur: .3 } },
    T('nom', 'Prénom Nom', { fill: '#ffffff', font: 'Bricolage Grotesque', weight: 700, size: 78, align: 'left', w: 900, x: 640, y: 825, box: { fill: '#141414', perLine: true, padX: 30, padY: 14 }, start: .2, enter: { preset: 'wipe', dur: .6, ease: 'outExpo' }, exit: { preset: 'wipe', dur: .35 }, dur: 4.6 }),
    T('role', 'Fonction ou lieu', { fill: '#141414', font: 'Figtree', weight: 600, size: 42, align: 'left', w: 900, x: 640, y: 918, box: { fill: '#ffcf33', perLine: true, padX: 30, padY: 14 }, start: .35, enter: { preset: 'wipe', dur: .6, ease: 'outExpo' }, exit: { preset: 'wipe', dur: .35 }, dur: 4.4 }),
  ]) },
  { id: 'affiche', name: 'Affiche', desc: 'A4, image fixe à exporter en PNG, SVG ou PDF', make: () => build({ name: 'Affiche', width: 1240, height: 1754, duration: 3, background: '#e9e4d6', palette: ['#1b4dd8', '#e9e4d6', '#101010', '#f04e23'] }, [
    { id: 'rond', type: 'ellipse', w: 900, h: 900, x: 790, y: 720, fill: '#1b4dd8' },
    { id: 'demi', type: 'rect', w: 560, h: 560, x: 370, y: 890, radius: [280, 280, 0, 0], fill: '#f04e23', blend: 'multiply' },
    T('titre', 'Nuit\nblanche', { fill: '#101010', font: 'Syne', weight: 800, size: 196, tracking: -.04, lineHeight: .95, align: 'left', w: 1080, x: 620, y: 1400 }),
    T('infos', 'Samedi 14 mars, 20 h\nLa Halle, entrée libre', { fill: '#101010', font: 'Figtree', weight: 600, size: 42, lineHeight: 1.3, align: 'left', w: 1080, x: 620, y: 150 }),
  ]) },
];
