// ─────────────────────────────────────────────────────────────
// TANDEM — contenu du jeu : joueurs, parcours, quêtes, saison, badges
// Coordonnées des parcours : kilomètres depuis la Grand-Place
// (x = est, z = sud). Approximations stylisées de vrais tracés.
// ─────────────────────────────────────────────────────────────

export const PLAYERS = {
  isaac:   { id: 'isaac',   name: 'Isaac',   color: '#2D3BFF', soft: '#DCE0FF', blob: '#4B5BFF' },
  justine: { id: 'justine', name: 'Justine', color: '#FF5B2E', soft: '#FFE1D6', blob: '#FF7A45' },
};

export const other = (id) => (id === 'isaac' ? 'justine' : 'isaac');

// Repère : Grand-Place (50.8467 N, 4.3525 E)
export const ORIGIN = { lat: 50.8467, lng: 4.3525 };
export const toKm = (lat, lng) => ({
  x: (lng - ORIGIN.lng) * 70.1,
  z: (ORIGIN.lat - lat) * 111.2,
});

const ellipse = (cx, cz, rx, rz, n = 28, rot = 0) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx, z = Math.sin(a) * rz;
    return [cx + x * Math.cos(rot) - z * Math.sin(rot), cz + x * Math.sin(rot) + z * Math.cos(rot)];
  });

// Parcs (pour la carte 3D) — formes simplifiées
export const PARKS = [
  { name: 'Parc de Bruxelles', shape: [[0.62, 0.1], [1.0, 0.1], [1.0, 0.42], [0.62, 0.42]] },
  { name: 'Cinquantenaire',    shape: [[2.45, 0.55], [3.25, 0.45], [3.3, 0.95], [2.5, 1.05]] },
  { name: 'Parc Léopold',      shape: [[1.75, 0.85], [2.15, 0.8], [2.2, 1.15], [1.8, 1.2]] },
  { name: "Étangs d'Ixelles",  shape: [[1.25, 2.1], [1.5, 2.1], [1.55, 2.85], [1.3, 2.85]], water: true },
  { name: 'Bois de la Cambre', shape: ellipse(1.8, 4.1, 0.65, 1.0, 22, 0.25) },
  { name: 'Forêt de Soignes',  shape: [[2.6, 5.0], [5.6, 4.4], [6.2, 7.2], [2.4, 7.4]], forest: true },
  { name: 'Parc Josaphat',     shape: ellipse(1.95, -1.95, 0.45, 0.32, 18) },
  { name: 'Parc de Laeken',    shape: [[-0.6, -4.2], [0.6, -4.4], [0.7, -5.4], [-0.5, -5.6]] },
  { name: 'Parc de Forest',    shape: ellipse(-1.6, 3.2, 0.45, 0.35, 16) },
  { name: 'Parc Elisabeth',    shape: [[-2.45, -1.35], [-1.75, -1.75], [-1.62, -1.52], [-2.32, -1.12]] },
];

// Lacs / eau
export const WATER = [
  { name: 'Lac du Bois de la Cambre', shape: ellipse(1.82, 4.05, 0.18, 0.42, 18, 0.25) },
  { name: "Étangs d'Ixelles", shape: ellipse(1.4, 2.45, 0.08, 0.32, 14) },
];
// Canal (polyligne, largeur ~ 60 m)
export const CANAL = [[-3.2, 3.8], [-2.2, 2.0], [-1.3, 0.3], [-0.85, -0.9], [-0.4, -2.4], [0.1, -3.6], [0.6, -6.5]];
// Petite ceinture (le « pentagone »)
export const PENTAGON = [[-0.95, -0.15], [-0.2, -0.95], [0.75, -0.65], [1.05, 0.55], [0.45, 1.25], [-0.6, 0.95], [-0.95, -0.15]];

// ─── Parcours de course ──────────────────────────────────────
// level : niveau requis pour débloquer ; boss = parcours spécial de saison
export const ROUTES = [
  {
    id: 'cambre', name: 'Boucle du Lac', area: 'Bois de la Cambre', km: 3.2, dplus: 18,
    diff: 1, xp: 120, level: 1, tag: 'Classique',
    desc: 'Le tour du lac, plat et ombragé. Parfait pour un footing à deux en parlant.',
    path: ellipse(1.82, 4.05, 0.33, 0.6, 30, 0.25),
  },
  {
    id: 'campus', name: 'Campus Run', area: 'ULB Solbosch · VUB/ULB Plaine', km: 3.9, dplus: 35,
    diff: 1, xp: 130, level: 1, tag: 'Entre deux cours',
    desc: "Du campus de la Plaine au Solbosch, puis un crochet par l'entrée du Bois de la Cambre. Le footing parfait entre deux cours.",
    path: [[3.0, 2.7], [2.5, 3.2], [2.07, 3.75], [2.15, 4.3], [2.6, 3.9], [3.0, 3.3], [3.0, 2.7]],
  },
  {
    id: 'etangs', name: 'Les Étangs', area: 'Ixelles · Flagey', km: 2.4, dplus: 12,
    diff: 1, xp: 90, level: 1, tag: 'Récup',
    desc: "Aller-retour le long des étangs d'Ixelles, finish devant Flagey. Idéal récup.",
    path: [[1.32, 2.05], [1.28, 2.4], [1.33, 2.85], [1.5, 2.9], [1.52, 2.45], [1.48, 2.05], [1.32, 2.05]],
  },
  {
    id: 'cinquante', name: 'Arcades & Ambiorix', area: 'Cinquantenaire', km: 5.1, dplus: 34,
    diff: 2, xp: 200, level: 2, tag: 'Urbain',
    desc: "Du Parc Léopold aux arcades du Cinquantenaire, puis les squares Ambiorix et Marie-Louise.",
    path: [[1.85, 1.0], [2.2, 0.75], [2.6, 0.6], [3.2, 0.55], [3.25, 0.95], [2.55, 1.0], [2.3, 0.3], [1.9, -0.1], [1.6, 0.25], [1.85, 1.0]],
  },
  {
    id: 'josaphat', name: 'Josaphat Hills', area: 'Schaerbeek', km: 4.0, dplus: 46,
    diff: 2, xp: 180, level: 2, tag: 'Côtes',
    desc: 'Deux tours du parc Josaphat et ses petites bosses. Ça pique gentiment les mollets.',
    path: ellipse(1.95, -1.95, 0.38, 0.26, 24),
  },
  {
    id: 'canal', name: 'Le Fil du Canal', area: 'Canal · Molenbeek', km: 6.5, dplus: 8,
    diff: 2, xp: 240, level: 3, tag: 'Tempo',
    desc: 'Tout plat le long du canal, de la porte de Ninove à Tour & Taxis. Fais péter le chrono.',
    path: [[-1.5, 0.7], [-1.3, 0.3], [-1.05, -0.4], [-0.85, -0.9], [-0.6, -1.7], [-0.4, -2.4], [-0.15, -2.9]],
  },
  {
    id: 'pentagone', name: 'Le Pentagone', area: 'Petite ceinture', km: 7.8, dplus: 62,
    diff: 3, xp: 320, level: 4, tag: 'Tour de ville',
    desc: "Le tour complet du centre-ville par la petite ceinture. Bruxelles en un seul footing.",
    path: PENTAGON,
  },
  {
    id: 'atomium', name: 'Run to the Atomium', area: 'Laeken', km: 8.6, dplus: 70,
    diff: 3, xp: 360, level: 5, tag: 'Mythique',
    desc: "Du canal jusqu'aux boules de l'Atomium par le parc de Laeken. Photo obligatoire au sommet.",
    path: [[-0.15, -2.9], [0.1, -3.6], [0.3, -4.2], [0.1, -4.8], [-0.3, -5.2], [-0.75, -5.35]],
  },
  {
    id: 'forest', name: 'Duden Trail', area: 'Forest · Saint-Gilles', km: 5.6, dplus: 88,
    diff: 3, xp: 260, level: 4, tag: 'Trail',
    desc: 'Parc Duden et parc de Forest : sentiers, racines et la grosse côte finale.',
    path: [[-0.4, 1.6], [-0.9, 2.3], [-1.4, 2.9], [-1.95, 3.25], [-1.6, 3.55], [-1.2, 3.1], [-0.4, 1.6]],
  },
  {
    id: 'soignes', name: 'La Forêt Interdite', area: 'Forêt de Soignes', km: 12.0, dplus: 140,
    diff: 4, xp: 600, level: 6, tag: 'BOSS', boss: true,
    desc: "Le boss de la saison : 12 km sous les hêtres de la forêt de Soignes. À faire ensemble.",
    path: [[2.3, 4.7], [2.9, 5.2], [3.6, 5.3], [4.4, 5.0], [5.2, 5.4], [5.4, 6.2], [4.6, 6.8], [3.6, 6.6], [2.9, 6.0], [2.3, 4.7]],
  },
  {
    id: 'grandplace', name: 'Sunrise Grand-Place', area: 'Centre', km: 3.0, dplus: 22,
    diff: 1, xp: 150, level: 2, tag: 'Lever de soleil',
    desc: "Bonus : boucler avant 8h du matin, Grand-Place – Mont des Arts – Sablon, quand la ville dort encore.",
    path: [[0, 0], [0.4, 0.2], [0.6, 0.35], [0.4, 0.6], [0.1, 0.65], [-0.15, 0.35], [0, 0]],
  },
];

export const DIFF_LABEL = ['', 'Facile', 'Moyen', 'Costaud', 'Boss'];

// ─── Quêtes du jour (évaluées à partir des données) ─────────
export const QUEST_POOL = [
  { id: 'steps',   label: 'Faire 9 000 pas',              metric: 'steps',   goal: 9000,  xp: 40,  icon: 'foot' },
  { id: 'sleep',   label: 'Dormir 7 h 30',                metric: 'sleepMin', goal: 450,  xp: 40,  icon: 'moon' },
  { id: 'azm',     label: '30 min en zone active',        metric: 'azm',     goal: 30,    xp: 40,  icon: 'bolt' },
  { id: 'bed',     label: 'Au lit avant minuit',          metric: 'bedOk',   goal: 1,     xp: 30,  icon: 'bed' },
  { id: 'run',     label: 'Courir au moins 3 km',         metric: 'runKm',   goal: 3,     xp: 60,  icon: 'run' },
  { id: 'rhr',     label: 'Fréquence au repos sous 60',   metric: 'rhrOk',   goal: 1,     xp: 30,  icon: 'heart' },
];

// ─── Saison 1 : le parcours gamifié (Journey) ───────────────
// type : xp | chest | route | boss | gift | finale
export const SEASON = {
  name: 'Saison 1 — Bruxelles',
  subtitle: 'Conquérir la ville avant le grand départ pour Paris',
  nodes: [
    { type: 'start', label: 'Départ' },
    { type: 'xp', xp: 50 },
    { type: 'route', route: 'campus' },
    { type: 'route', route: 'etangs' },
    { type: 'xp', xp: 50 },
    { type: 'chest', reward: 'skin:lime', label: 'Coffre' },
    { type: 'route', route: 'cambre' },
    { type: 'xp', xp: 75 },
    { type: 'route', route: 'josaphat' },
    { type: 'gift', reward: 'duo', label: 'Mission duo' },
    { type: 'route', route: 'cinquante' },
    { type: 'xp', xp: 75 },
    { type: 'chest', reward: 'skin:violet', label: 'Coffre' },
    { type: 'route', route: 'canal' },
    { type: 'route', route: 'pentagone' },
    { type: 'xp', xp: 100 },
    { type: 'route', route: 'forest' },
    { type: 'chest', reward: 'skin:gold', label: 'Coffre' },
    { type: 'route', route: 'atomium' },
    { type: 'boss', route: 'soignes', label: 'Boss' },
    { type: 'finale', label: 'Direction Paris' },
  ],
};

// ─── Badges ─────────────────────────────────────────────────
export const BADGES = [
  { id: 'first',    name: 'Premier pas',     desc: 'Enregistrer une première course',        color: '#D7F542' },
  { id: 'duo',      name: 'Tandem',          desc: 'Courir le même parcours le même jour',   color: '#FF8FC8' },
  { id: 'streak7',  name: 'Inarrêtable',     desc: '7 jours de série',                       color: '#FF5B2E' },
  { id: 'sleep7',   name: 'Marmotte',        desc: '7 nuits à 7 h 30 ou plus',               color: '#9B7BFF' },
  { id: 'k10',      name: 'Dix bornes',      desc: 'Une course de 10 km ou plus',            color: '#2D3BFF' },
  { id: 'early',    name: 'Lève-tôt',        desc: 'Une course avant 7 h',                   color: '#FFC83D' },
  { id: 'atomium',  name: 'Atomique',        desc: 'Terminer « Run to the Atomium »',        color: '#3EF2A8' },
  { id: 'boss',     name: 'Roi de la forêt', desc: 'Battre le boss de la forêt de Soignes',  color: '#0E0E12' },
  { id: 'conquer',  name: 'Conquérant',      desc: 'Terminer 5 parcours différents',         color: '#2D3BFF' },
  { id: 'cheer',    name: 'Supporter',       desc: 'Envoyer 10 encouragements',              color: '#FF5B2E' },
  { id: 'team',     name: 'Équipe de choc',  desc: 'Réussir toutes les missions duo d\'une semaine', color: '#C8EE2C' },
];

export const SKINS = {
  base:   { name: 'Classique', from: null },
  lime:   { name: 'Citron',    color: '#C8EE2C' },
  violet: { name: 'Lavande',   color: '#9B7BFF' },
  gold:   { name: 'Or',        color: '#FFC83D' },
};

// ─── Esprit d'équipe ────────────────────────────────────────
// Pas de classement entre eux : chacun se compare à lui-même,
// et tout ce qui est « à deux » se gagne ensemble.

// Missions duo de la semaine (progression commune, XP pour les deux)
export const MISSIONS = [
  { id: 'together', text: 'Courir ensemble 2 fois',                 kind: 'together',  goal: 2,      xp: 150, icon: 'duo' },
  { id: 'km',       text: '25 km à deux',                           kind: 'kmSum',     goal: 25,     xp: 120, icon: 'run' },
  { id: 'sleep',    text: '3 nuits de 7 h+ pour tous les deux',     kind: 'sleepBoth', goal: 3,      xp: 100, icon: 'moon' },
  { id: 'steps',    text: '120 000 pas à deux',                     kind: 'stepsSum',  goal: 120000, xp: 80,  icon: 'foot' },
];

// Objectifs qu'on peut proposer à l'autre (pour l'encourager, pas pour le battre)
export const CHALLENGE_IDEAS = [
  { text: 'Un footing de 5 km cette semaine',      kind: 'runKm', goal: 5,     days: 7 },
  { text: '10 000 pas sur 3 jours',                kind: 'steps', goal: 10000, days: 5 },
  { text: 'Au lit avant 23 h 30 trois soirs',      kind: 'bed',   goal: 3,     days: 5 },
  { text: 'Un footing au lever du soleil',         kind: 'early', goal: 1,     days: 7 },
  { text: 'Une vraie nuit de 8 h',                 kind: 'sleep8', goal: 1,    days: 4 },
];

// Ce que celui qui propose offre si l'autre réussit
export const REWARDS = [
  'je prépare le brunch',
  'massage de 15 minutes',
  "je t'offre des gaufres",
  'tu choisis le film',
  'je fais la vaisselle 3 jours',
];

// Encouragements rapides (le texte dépend de qui l'envoie)
export const CHEERS = (from) => [
  'Bravo ! 👏',
  'Tu gères 🔥',
  from === 'justine' ? 'Fière de toi 💛' : 'Fier de toi 💛',
  'On court ensemble demain ? 🏃',
  'Repose-toi bien 😴',
];

export const LEVEL_NAMES = ['Échauffement', 'Joggeur', 'Coureur', 'Tempo', 'Fractionneur', 'Semi-pro', 'Machine', 'Légende de Bruxelles'];
