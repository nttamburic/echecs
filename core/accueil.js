// Page d'accueil : calculs à partir des données déjà enregistrées (sans DOM, testable).
// jeux : parties chess.com ({ id, end (s), timeClass, white, black }) ; index : analyses résumées par
// identifiant de partie ({ complete, accW, accB }).
import { DRAWS } from '../modules/openings.js';
import { couleurDe, cleCadence } from './joueur.js';

const JOUR = 86400000;
export const JOURS_RECENTS = 7;

const estBlanc = (jeu, user) => couleurDe(jeu, user) === 'w';
const recentes = (jeux, jours, maintenant) => jeux.filter((g) => g.end * 1000 >= maintenant - jours * JOUR && g.end * 1000 <= maintenant);
const parDate = (jeux) => [...jeux].sort((a, b) => b.end - a.end);

// 'win' | 'draw' | 'loss' du point de vue du joueur.
export function issue(jeu, user) {
  const r = jeu[estBlanc(jeu, user) ? 'white' : 'black'].result;
  return r === 'win' ? 'win' : DRAWS.includes(r) ? 'draw' : 'loss';
}

export function resultatsRecents(jeux, user, maintenant = Date.now(), jours = JOURS_RECENTS) {
  const s = { win: 0, draw: 0, loss: 0, total: 0 };
  for (const g of recentes(jeux, jours, maintenant)) { s[issue(g, user)]++; s.total++; }
  return s;
}

// Classement après la partie la plus récente, avec sa cadence.
export function dernierElo(jeux, user) {
  const g = parDate(jeux)[0];
  if (!g) return null;
  return { cadence: cleCadence(g), elo: g[estBlanc(g, user) ? 'white' : 'black'].rating };
}

export const aAnalyser = (jeux, index, maintenant = Date.now(), jours = JOURS_RECENTS) =>
  recentes(jeux, jours, maintenant).filter((g) => !index[g.id]?.complete).length;

export function dernieresParties(jeux, index, user, n = 5) {
  return parDate(jeux).slice(0, n).map((g) => {
    const blanc = estBlanc(g, user);
    const a = index[g.id];
    return {
      id: g.id, end: g.end, cadence: cleCadence(g), camp: blanc ? 'w' : 'b',
      adversaire: (blanc ? g.black : g.white).name, eloAdversaire: (blanc ? g.black : g.white).rating ?? null, issue: issue(g, user),
      precision: a?.complete ? (blanc ? a.accW : a.accB) : null, ouverture: a?.opening || null,
    };
  });
}

// Puzzles recommandés déjà tentés et arrivés à échéance : { n, source } où source est la série à lancer.
export function puzzlesDus(cartes, maintenant = Date.now()) {
  const dus = [...cartes.values()].filter((r) => r.card.due <= maintenant);
  const sources = new Set(dus.map((r) => r.puzzle.source));
  const source = sources.size > 1 ? 'mix' : sources.has('opening') ? 'opening' : 'mistake';
  return { n: dus.length, source };
}

const pluriel = (n, un, plusieurs) => (n > 1 ? plusieurs : un);

// Durée estimée d'une tâche (minutes, arrondie, au moins 1) ; l'analyse des parties se fait seule : null.
const minutes = (n, parUnite) => Math.max(1, Math.round(n * parUnite));
export const dureeTotale = (liste) => liste.reduce((s, t) => s + (t.minutes || 0), 0);

// « À faire aujourd'hui », dans l'ordre d'importance ; les activités sans rien à faire sont omises.
export function taches({ ouvertures, puzzles, woodpecker, parties, erreurs }) {
  const out = [];
  if (ouvertures && ouvertures.dus + ouvertures.nouveaux > 0) {
    const { dus, nouveaux, repertoires } = ouvertures;
    const detail = [dus && `${dus} à revoir`, nouveaux && `${nouveaux} ${pluriel(nouveaux, 'nouveau', 'nouveaux')}`].filter(Boolean).join(' · ');
    out.push({ cle: 'ouvertures', n: dus + nouveaux, titre: pluriel(dus + nouveaux, 'Coup d’ouverture à travailler', 'Coups d’ouverture à travailler'),
      detail: `${detail} · ${repertoires} ${pluriel(repertoires, 'répertoire', 'répertoires')}`, action: 'Réviser', href: '#/openings/train/due', minutes: minutes(dus + nouveaux, 0.5) });
  }
  if (puzzles?.n) {
    out.push({ cle: 'puzzles', n: puzzles.n, titre: pluriel(puzzles.n, 'Puzzle à revoir', 'Puzzles à revoir'),
      detail: 'Répétition espacée des puzzles recommandés', action: 'S’entraîner', href: `#/puzzles/recommend/${puzzles.source}`, minutes: minutes(puzzles.n, 1) });
  }
  if (erreurs) {
    out.push({ cle: 'erreurs', n: erreurs, titre: pluriel(erreurs, 'Erreur à rejouer', 'Erreurs à rejouer'),
      detail: 'Trouvez mieux : vos erreurs stratégiques et de finales', action: 'Réviser', href: '#/revision/seance', minutes: minutes(erreurs, 1) });
  }
  if (woodpecker) {
    const reste = woodpecker.total - woodpecker.faits;
    if (reste > 0) {
      out.push({ cle: 'woodpecker', n: reste, titre: pluriel(reste, 'Puzzle pour finir le cycle Woodpecker', 'Puzzles pour finir le cycle Woodpecker'),
        detail: `Cycle ${woodpecker.cycle} sur ${woodpecker.cycles} · durée visée : ${woodpecker.delai} ${pluriel(woodpecker.delai, 'jour', 'jours')}`, action: 'Continuer', href: '#/puzzles/woodpecker/jouer', minutes: minutes(reste, 0.75) });
    }
  }
  if (parties) {
    // Pas de lien : l'accueil ouvre la fenêtre d'analyse multiple sur la période.
    out.push({ cle: 'parties', n: parties, titre: pluriel(parties, 'Partie récente à analyser', 'Parties récentes à analyser'),
      detail: `Jouées depuis ${JOURS_RECENTS} jours · met à jour vos erreurs à travailler`, action: 'Analyser', href: null, minutes: null });
  }
  return out;
}

// Tendances de la carte « Progression » : Elo de la cadence la plus récente et précision moyenne,
// sur une fenêtre (30 jours) comparée à ce qu'il y avait avant. serie : valeurs dans l'ordre du temps.
export function tendances(jeux, index, user, maintenant = Date.now(), jours = 30) {
  const debut = maintenant - jours * JOUR;
  const tri = [...jeux].filter((g) => g.end * 1000 <= maintenant).sort((a, b) => a.end - b.end);
  const dernier = tri.at(-1);
  let elo = null;
  if (dernier) {
    const cadence = cleCadence(dernier);
    const memes = tri.filter((g) => cleCadence(g) === cadence);
    const note = (g) => g[estBlanc(g, user) ? 'white' : 'black'].rating;
    const fenetre = memes.filter((g) => g.end * 1000 >= debut).map(note).filter((r) => r > 0);
    const avant = memes.filter((g) => g.end * 1000 < debut).map(note).filter((r) => r > 0).at(-1);
    const valeur = note(dernier);
    const ref = avant ?? fenetre[0];
    elo = { cadence, valeur, delta: ref != null && fenetre.length > 1 ? valeur - ref : null, serie: (avant != null ? [avant, ...fenetre] : fenetre).slice(-20) };
  }
  const prec = (g) => { const a = index[g.id]; return a?.complete ? (estBlanc(g, user) ? a.accW : a.accB) : null; };
  const moyenne = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
  const recentes = tri.filter((g) => g.end * 1000 >= debut).map(prec).filter((x) => x != null);
  const anciennes = tri.filter((g) => g.end * 1000 < debut && g.end * 1000 >= debut - jours * JOUR).map(prec).filter((x) => x != null);
  const m = moyenne(recentes), mAvant = moyenne(anciennes);
  const precision = m == null ? null : { valeur: m, delta: mAvant == null ? null : m - mAvant, serie: recentes.slice(-12), n: recentes.length };
  return { elo, precision };
}
