// Carte de navigation : 5 espaces plus Paramètres, chacun avec ses sous-pages (données pures, testables).
// Un « onglet » (tab) est l'identifiant de module utilisé par showView() ; chaque onglet appartient à un espace.

export const ICONES = {
  today: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5zM3.5 10h17M8 3v4M16 3v4',
  games: 'M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4v4.5H8M12 7.5V12l3 2',
  train: 'M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 1 1 0-17zM12 7.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9zM12 11.2v1.6',
  rep: 'M2.5 5h6A3.5 3.5 0 0 1 12 8.5V20a2.5 2.5 0 0 0-2.5-2.5h-7zM21.5 5h-6A3.5 3.5 0 0 0 12 8.5V20a2.5 2.5 0 0 1 2.5-2.5h7z',
  play: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18zM10 8.4l5.6 3.6-5.6 3.6z',
  settings: 'M12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1',
  search: 'M11 4.5a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13zM16 16l4.5 4.5',
  go: 'M5 12h14M13 6l6 6-6 6',
  // icônes des sous-pages (cartes « Tous les modules » de l'accueil, palette)
  stats: 'M4 3.5V20h16.5M7.5 15l4-4.5 3 3L20 7',
  strategy: 'M12 2.5a9.5 9.5 0 1 1 0 19a9.5 9.5 0 1 1 0-19zM15.5 8.5l-2 5-5 2 2-5z',
  revision: 'M20.5 12a8.5 8.5 0 1 1-2.6-6.1M20.5 3.5V8H16M8.5 12.2l2.4 2.4 4.6-4.8',
  puzzles: 'M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4z',
  endgames: 'M5 21V3.5M5 4h13l-2.5 4.5L18 13H5',
  study: 'M2 9.5L12 5l10 4.5-10 4.5zM6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9.5V15',
  free: 'M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13zM15.5 15.5L21 21M8 13l2-3 2 2 2-3',
};
ICONES.accueil = ICONES.today;
ICONES.openings = ICONES.rep;

export const svg = (d, size = 22) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

// key : touche après « G » ; desc : ligne de la palette.
export const ESPACES = [
  { k: 'today', t: 'Aujourd’hui', key: 'a', subs: [{ tab: 'accueil', t: 'Aujourd’hui', href: '#/accueil', desc: 'Tâches du jour, reprendre, progression' }] },
  { k: 'games', t: 'Mes parties', key: 'p', subs: [
    { tab: 'games', t: 'Historique', href: '#/games', desc: 'Parties chess.com et Lichess, analyse en lot' },
    { tab: 'stats', t: 'Statistiques', href: '#/stats', desc: 'Elo, résultats, phases, temps' },
    { tab: 'strategy', t: 'Erreurs', href: '#/strategy', desc: 'Erreurs stratégiques par phase' },
  ] },
  { k: 'train', t: 'S’entraîner', key: 'e', subs: [
    { tab: 'revision', t: 'Révision', href: '#/revision', desc: 'Trouvez mieux, convertir l’avantage' },
    { tab: 'puzzles', t: 'Puzzles', href: '#/puzzles', desc: 'Woodpecker, thèmes, recommandés' },
    { tab: 'endgames', t: 'Finales', href: '#/endgames', desc: 'Cours, puzzles, mes finales' },
  ] },
  { k: 'rep', t: 'Répertoire', key: 'r', subs: [
    { tab: 'openings', t: 'Ouvertures', href: '#/openings', desc: 'Répertoires, éditeur, explorateur' },
    { tab: 'study', t: 'Études', href: '#/study', desc: 'Chapitres, commentaires, PGN' },
  ] },
  { k: 'play', t: 'Jouer', key: 'j', subs: [
    { tab: 'play', t: 'Contre Maia', href: '#/play', desc: 'Un adversaire humain de 600 à 2 800 Elo' },
    { tab: 'free', t: 'Analyse libre', href: '#/free', desc: 'Position libre, éditeur, FEN' },
  ] },
];
export const PARAMETRES = { k: 'settings', t: 'Paramètres', key: ',', subs: [{ tab: 'settings', t: 'Paramètres', href: '#/settings', desc: 'Profil, connexions, moteur, interface, sauvegarde' }] };

const TOUS = [...ESPACES, PARAMETRES];

// Espace et sous-page d'un onglet ; null si inconnu.
export function situer(tab) {
  for (const e of TOUS) {
    const s = e.subs.find((x) => x.tab === tab);
    if (s) return { espace: e, sub: s };
  }
  return null;
}

export const espaceParTouche = (key) => TOUS.find((e) => e.key === String(key).toLowerCase()) || null;

// Recherche tolérante : sans accents ni casse, chaque mot de la requête doit apparaître.
export const normaliser = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').toLowerCase();
export function correspond(texte, requete) {
  const mots = normaliser(requete).split(/\s+/).filter(Boolean);
  if (!mots.length) return true;
  const t = normaliser(texte);
  return mots.every((m) => t.includes(m));
}
