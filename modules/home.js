// Module « Accueil » : ce qu'il y a à travailler aujourd'hui, où reprendre, la progression, les
// dernières parties et l'accès aux modules. Les calculs sont dans core/accueil.js.
import { $, esc, local } from '../core/ui.js';
import { fmtAgo, fmtGameDate, fmtInt, fmtPct } from '../core/format.js';
import * as store from '../core/store.js';
import { cfg, onSync, state as syncState } from '../core/sync.js';
import { lichessCfg } from '../core/lichess.js';
import { getStats } from '../core/puzzle-stats.js';
import { allCards } from '../core/puzzle-cards.js';
import { DELAIS, NB_CYCLES, bilanJeu, jeuActif, lireWoodpecker } from '../core/woodpecker.js';
import { erreursReglages } from '../core/manu/erreurs.js';
import { grouperStrategie, periodeStrategie } from '../core/manu/strategie.js';
import { JOURS_RECENTS, aAnalyser, dernieresParties, dureeTotale, puzzlesDus, taches, tendances } from '../core/accueil.js';
import { listRepertoires, listEvents, reachableEdges, computeMastery, masterySummary } from './openings.js';
import { buildDueTargets } from './openings-train.js';
import { listStudies } from './study-model.js';
import { MINIMUM } from '../core/stats.js';
import { BOOK, getGames, getUser, isLoadingGames, ouvrirAnalyseStrategique } from './analyse.js';
import { miniBoard } from './setup.js';
import { chargerFile } from '../core/revision-store.js';
import { TITRES } from '../core/axes.js';
import { aUnPseudo, nomsJoueur, nomCadence } from '../core/joueur.js';
import { actionAxe, axesActuels, constatAxe } from './stats.js';
import { svg } from '../core/nav-model.js';
import { frOpening } from './opening-names.js';
import { CLE_PARTIE, relirePartie } from '../core/play-reprise.js';

const ISSUES = { win: 'Victoire', draw: 'Nulle', loss: 'Défaite' };
const plural = (n, s) => `${n} ${s}${n > 1 ? 's' : ''}`;

// revision : nombre d'erreurs à rejouer. Le calcul peut être long la première fois : la page ne l'attend pas.
const H = { el: null, seq: 0, timer: null, offStore: null, offSync: null, revision: 0, axes: null, axesSeq: 0 };

async function compterRevision(user) {
  const n = aUnPseudo(user) ? await lire(async () => { const f = await chargerFile(user, BOOK); return f.dues.length + f.nouvelles.length; }, 0) : 0;
  if (n === H.revision) return;
  H.revision = n;
  if (H.el) rafraichir();
}

// Comme la révision : le premier calcul des axes peut être long, la page s'affiche sans l'attendre.
async function calculerAxes(user, jeux) {
  const seq = ++H.axesSeq;
  const axes = aUnPseudo(user) && jeux.length ? await lire(() => axesActuels(user, jeux), null) : null;
  if (seq !== H.axesSeq || JSON.stringify(axes) === JSON.stringify(H.axes)) return;
  H.axes = axes;
  if (H.el) rafraichir();
}

// Une donnée illisible ne doit pas vider la page : le bloc concerné est simplement omis.
const lire = async (f, defaut) => { try { return await f(); } catch (e) { console.warn('Accueil', e); return defaut; } };

async function ouverturesResume() {
  const [reps, events] = await Promise.all([listRepertoires(), listEvents()]);
  const cibles = buildDueTargets(reps, events);
  let positions = 0, maitrisees = 0;
  for (const r of reps) {
    const s = masterySummary(computeMastery(r, events, reps));
    positions += s.positions - s.shared;
    maitrisees += s.mastered;
  }
  return {
    repertoires: reps.length,
    coups: reps.reduce((n, r) => n + reachableEdges(r).length, 0),
    dus: cibles.filter((c) => c.status === 'due').length,
    nouveaux: cibles.filter((c) => c.status === 'fresh').length,
    maitrise: positions ? Math.round((100 * maitrisees) / positions) : null,
  };
}

async function woodpeckerResume() {
  const { jeux, essais } = await lireWoodpecker();
  const jeu = jeuActif(jeux, essais);
  if (!jeu) return null;
  const c = bilanJeu(jeu, essais).courant;
  return { cycle: c.n, cycles: NB_CYCLES, faits: c.faits, total: c.total, delai: DELAIS[c.n - 1] };
}

async function erreursStrategiques(jeux, user, periode) {
  if (!aUnPseudo(user)) return null;
  const [analyses, travaux] = await Promise.all([store.all('analysis'), store.all('strategyWork')]);
  const { groupes } = grouperStrategie(analyses, jeux, travaux, user, BOOK, erreursReglages(local.get), periode);
  return Object.values(groupes).reduce((n, l) => n + l.length, 0);
}

async function charger() {
  const user = getUser(), jeux = getGames();
  const periode = periodeStrategie(local.get('strategyPeriod'));
  const [index, ouvertures, cartes, woodpecker, stats, etudes, erreurs] = await Promise.all([
    lire(async () => Object.fromEntries((await store.all('analysisIndex')).map((r) => [r.id, r.data])), {}),
    lire(ouverturesResume, null),
    lire(allCards, new Map()),
    lire(woodpeckerResume, null),
    lire(getStats, null),
    lire(listStudies, []),
    lire(() => erreursStrategiques(jeux, user, periode), null),
  ]);
  return { user, joueur: aUnPseudo(user), jeux, index, ouvertures, cartes, woodpecker, stats, etudes, erreurs, periode, chargement: isLoadingGames() };
}

// Rien d'enregistré et aucun pseudo : on accueille au lieu d'afficher des compteurs vides.
const premiereFois = (d) => !d.joueur && !d.etudes.length && !d.ouvertures?.repertoires && !d.cartes.size && !d.woodpecker;

function ligneSync() {
  if (!cfg.configured) return 'Données enregistrées sur cet appareil';
  if (syncState.running) return 'Synchronisation en cours';
  if (syncState.error) return 'Synchronisation en échec';
  return syncState.lastSync ? `Synchronisé ${fmtAgo(new Date(syncState.lastSync))}` : 'Synchronisation en attente';
}

// ------------------------------------------------------------------ première utilisation
function bienvenue() {
  const etapes = [
    { titre: 'Indiquer votre pseudo chess.com', detail: 'Pour récupérer vos parties terminées et les analyser.', fait: false, action: 'Ajouter', href: '#/settings/profile' },
    { titre: 'Connecter GitHub', detail: 'Facultatif : retrouver vos données sur le PC et le téléphone.', fait: cfg.configured, action: 'Configurer', href: '#/settings/connection' },
    { titre: 'Ajouter un jeton Lichess', detail: 'Facultatif : nécessaire pour l’explorateur d’ouvertures.', fait: lichessCfg.connected, action: 'Configurer', href: '#/settings/connection' },
  ];
  const libres = [
    ['#/study', 'Études', 'Créer une étude ou importer un PGN'],
    ['#/endgames', 'Finales', '120 études commentées'],
    ['#/puzzles', 'Puzzles', 'Par thème ou en cycles Woodpecker'],
    ['#/play', 'Contre Maia', 'Une partie contre un adversaire humain'],
  ];
  return `
    <header class="ac-head"><div><h1 class="page-title">Bienvenue sur Chess Journey</h1>
      <p class="muted">Analysez vos parties, travaillez vos ouvertures, vos tactiques et vos finales.</p></div></header>
    <section class="ac-bloc" aria-labelledby="ac-config">
      <div class="ac-titre"><h2 id="ac-config">Préparer l’application</h2></div>
      <ol class="ac-lignes">${etapes.map((e, i) => `
        <li class="ac-ligne"><b class="ac-num" aria-hidden="true">${i + 1}</b>
          <span class="ac-texte"><b>${e.titre}</b><span class="muted small">${e.detail}</span></span>
          ${e.fait ? '<span class="ac-fait">✓ Fait</span>' : `<a class="ac-action${i === 0 ? ' primaire' : ''}" href="${e.href}"><span>${e.action}</span></a>`}</li>`).join('')}
      </ol>
    </section>
    <section aria-labelledby="ac-libres"><h2 id="ac-libres" class="ac-h2">Utilisable tout de suite</h2>
      <div class="ac-modules">${libres.map(([href, nom, desc]) => `<a class="ac-module" href="${href}"><span><b>${nom}</b><span class="muted small">${desc}</span></span></a>`).join('')}</div>
    </section>`;
}

// ------------------------------------------------------------------ blocs
const titreBloc = (id, titre, droite = '') => `<div class="ac-titre"><h2 id="${id}">${titre}</h2>${droite}</div>`;

function listeTaches(d) {
  return taches({
    ouvertures: d.ouvertures,
    puzzles: puzzlesDus(d.cartes),
    woodpecker: d.woodpecker,
    erreurs: d.joueur ? H.revision : 0,
    parties: d.joueur && !d.chargement ? aAnalyser(d.jeux, d.index) : 0,
  });
}

function blocTaches(liste) {
  const corps = liste.length ? `<ol class="ac-lignes">${liste.map((t, i) => {
    const nom = `aria-label="${esc(`${t.action} : ${t.titre}, ${t.n}`)}"`;
    const action = t.href ? `<a class="ac-action" href="${t.href}" ${nom}><span>${t.action}</span></a>`
      : `<button type="button" class="ac-action" data-analyser ${nom}><span>${t.action}</span></button>`;
    return `<li class="ac-ligne" data-tache="${t.cle}"><span class="ac-num" aria-hidden="true">${i + 1}</span>
      <span class="ac-texte"><b>${t.n} ${t.titre.charAt(0).toLowerCase() + t.titre.slice(1)}</b><span class="muted small">${t.detail}</span></span>
      <span class="ac-duree mono muted">${t.minutes ? `≈ ${t.minutes} min` : ''}</span>${action}</li>`;
  }).join('')}</ol>`
    : '<p class="ac-vide"><b>Tout est à jour.</b> <span class="muted">Pour continuer : <a href="#/puzzles/theme">des puzzles par thème</a> ou <a href="#/play">une partie contre Maia</a>.</span></p>';
  const droite = liste.length ? `<span class="mono muted small">${plural(liste.length, 'tâche')}</span>` : '';
  return `<section class="ac-bloc ac-faire" aria-labelledby="ac-faire-t">${titreBloc('ac-faire-t', 'À faire aujourd’hui', droite)}${corps}</section>`;
}

// Résumé des axes de la page Statistiques, avec l'exercice qui y répond.
function blocAxes() {
  const r = H.axes;
  if (!r || !r.parties) return '';
  const corps = r.axes.length ? `<ol class="ac-lignes">${r.axes.map((a, i) => {
    const [href, lien] = actionAxe(a.cle);
    return `<li class="ac-axe"><span class="ac-num" aria-hidden="true">${i + 1}</span>
        <span class="ac-texte"><b>${TITRES[a.cle]}</b><span class="muted small">${esc(constatAxe(a))}</span><a class="ac-lien-axe small" href="${href}">${esc(lien)} ›</a></span></li>`;
  }).join('')}</ol>`
    : `<p class="ac-vide muted">${r.assez ? 'Aucun point faible ne se détache assez.' : `Analysez au moins ${MINIMUM} parties pour les voir (${r.analysees} pour l’instant).`}</p>`;
  return `<section class="ac-bloc ac-axes" aria-labelledby="ac-axes-t">${titreBloc('ac-axes-t', 'Mes axes de travail', `<span class="muted small">${esc(r.cadence)} · ${r.jours} jours</span>`)}${corps}</section>`;
}

function blocParties(d) {
  let corps;
  if (!d.joueur) corps = '<p class="ac-vide muted">Indiquez votre pseudo chess.com dans <a href="#/settings/profile">Paramètres → Profil</a> pour voir vos parties.</p>';
  else if (!d.jeux.length || d.chargement) {
    corps = `<p class="ac-vide muted" role="status">${d.chargement ? 'Récupération de vos parties…' : 'Aucune partie récupérée pour le moment. <a href="#/games">Ouvrir l’historique</a>'}</p>`;
  } else {
    corps = `<ul class="ac-lignes">${dernieresParties(d.jeux, d.index, d.user, 4).map((p) => `
      <li><a class="ac-partie" href="#/game/${encodeURIComponent(p.id)}">
        <b class="ac-res ac-${p.issue}" aria-label="${ISSUES[p.issue]}">${ISSUES[p.issue][0]}</b>
        <span class="ac-texte"><b class="ac-adv">${esc(p.adversaire)}${p.eloAdversaire ? ` <span class="mono">(${esc(fmtInt(p.eloAdversaire))})</span>` : ''}</b>
          ${p.ouverture ? `<span class="small ac-ouv">${esc(frOpening(p.ouverture) || p.ouverture)}</span>` : `<span class="small ac-ouv muted">${esc(nomCadence(p.cadence))} · ${fmtGameDate(p.end * 1000)}</span>`}</span>
        <span class="small mono muted ac-prec">${p.precision == null ? '<span class="ac-todo">à analyser</span>' : fmtPct(p.precision)}</span></a></li>`).join('')}</ul>`;
  }
  return `<section class="ac-bloc ac-parties" aria-labelledby="ac-parties-t">${titreBloc('ac-parties-t', 'Dernières parties', '<a class="small" href="#/games">Tout l’historique</a>')}${corps}</section>`;
}

// Jusqu'à 3 choses à reprendre, chacune avec sa position : la partie contre Maia interrompue,
// la dernière étude ouverte (à défaut, la dernière modifiée) et la dernière finale consultée.
function blocReprendre(d) {
  const cartes = [];
  const carte = (href, type, titre, detail, fen, orient = 'w', dernier) => `<a class="ac-carte" href="${href}">
      ${miniBoard(fen.split(' ')[0], 168, { orient, lastMove: dernier })}
      <span class="ac-texte"><span class="lbl-up">${type}</span><b>${esc(titre)}</b><span class="muted small">${esc(detail)}</span></span></a>`;
  const partie = lire0(() => relirePartie(local.get(CLE_PARTIE)));
  if (partie) {
    const m = partie.moves.at(-1);
    cartes.push(carte('#/play', 'Partie', `Contre Maia ${fmtInt(partie.elo)}`, `Arrêtée au coup ${Math.ceil(partie.ply / 2) || 1} · à vous de jouer`, partie.chess.fen(), partie.user, m ? [m.from, m.to] : undefined));
  }
  const etude = d.etudes.find((s) => s.id === local.get('studyLastOpened')) || d.etudes[0];
  if (etude?.chapters.length) {
    const i = Math.max(0, etude.chapters.findIndex((c) => c.id === local.get('studyLast:' + etude.id)));
    const c = etude.chapters[i];
    const fen = (/\[FEN "([^"]+)"\]/.exec(c.pgn) || [])[1] || DEPART;
    cartes.push(carte(`#/study/${encodeURIComponent(etude.id)}/${encodeURIComponent(c.id)}`, 'Étude', etude.name, `Chapitre ${i + 1} sur ${etude.chapters.length} · ${c.name}`, fen, c.orientation));
  }
  const finale = lire0(() => JSON.parse(local.get('finaleDerniere', 'null')));
  if (finale?.id && finale.titre) {
    cartes.push(carte(`#/endgames/cours/${encodeURIComponent(finale.id)}`, 'Finale', finale.titre, 'Dernière finale consultée', finale.fen || '8/8/8/8/8/8/8/8', finale.orientation));
  }
  const corps = cartes.length ? `<div class="ac-cartes">${cartes.join('')}</div>`
    : '<p class="muted small">Ouvrez une <a href="#/study">étude</a> ou un <a href="#/endgames">cours de finales</a> : vous pourrez le reprendre d’ici.</p>';
  return `<section class="ac-bloc ac-reprendre" aria-labelledby="ac-reprendre-t">${titreBloc('ac-reprendre-t', 'Reprendre')}<div class="ac-corps">${corps}</div></section>`;
}
const DEPART = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const lire0 = (f) => { try { return f(); } catch { return null; } };

// Courbe de 100 × 28 (unités du viewBox) ; rien sous deux points.
function courbe(serie, label) {
  if (!serie || serie.length < 2) return '';
  const mn = Math.min(...serie), mx = Math.max(...serie);
  const pts = serie.map((y, i) => `${((i / (serie.length - 1)) * 96 + 2).toFixed(1)},${(26 - ((y - mn) / (mx - mn || 1)) * 22).toFixed(1)}`).join(' ');
  return `<svg class="ac-courbe" viewBox="0 0 100 28" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><polyline points="${pts}"/></svg>`;
}
const ecart = (v, unite, sens = '') => (v == null ? '' : v === 0 ? `= stable${sens}` : `${v > 0 ? '▲ +' : '▼ −'}${fmtInt(Math.abs(Math.round(v)))}${unite}${sens}`);

function blocProgression(d) {
  const t = d.joueur && !d.chargement ? tendances(d.jeux, d.index, d.user) : { elo: null, precision: null };
  const tuiles = [];
  const tuile = (nom, valeur, delta, cls, svg) => `<div class="ac-tuile"><span class="small muted">${nom}</span><b class="mono">${valeur}</b><span class="mono small ${cls}">${delta || '&nbsp;'}</span>${svg}</div>`;
  if (t.elo) {
    const { valeur, delta, serie, cadence } = t.elo;
    tuiles.push(tuile(`Elo ${esc(nomCadence(cadence).toLowerCase())}`, fmtInt(valeur), ecart(delta, '', ' en 30 j'), delta < 0 ? 'ac-baisse' : 'ac-hausse',
      courbe(serie, `Elo ${nomCadence(cadence)} : ${delta == null ? valeur : delta >= 0 ? 'en hausse' : 'en baisse'} sur 30 jours`)));
  }
  if (d.stats) tuiles.push(tuile('Puzzles', fmtInt(d.stats.elo), 'niveau actuel', 'muted', ''));
  if (t.precision) {
    const { valeur, delta, serie } = t.precision;
    tuiles.push(tuile('Précision', fmtPct(valeur), ecart(delta, ' pt', ''), delta < 0 ? 'ac-baisse' : 'ac-hausse',
      courbe(serie, `Précision de vos ${serie.length} dernières parties analysées`)));
  }
  let html = tuiles.length ? `<div class="ac-tuiles">${tuiles.join('')}</div>` : '';
  const m = d.ouvertures?.maitrise;
  if (m != null) html += jauge('Répertoires maîtrisés', `${m} %`, m, `${m} % des positions maîtrisées`);
  const w = d.woodpecker;
  if (w) html += jauge(`Woodpecker, cycle ${w.cycle} sur ${w.cycles}`, `${w.faits} / ${w.total}`, w.total ? Math.round((100 * w.faits) / w.total) : 0, `${w.faits} puzzles faits sur ${w.total}`, 'bleu');
  return `<section class="ac-bloc ac-progres" aria-labelledby="ac-progres-t">${titreBloc('ac-progres-t', 'Progression', '<a class="small" href="#/stats">Statistiques</a>')}<div class="ac-corps">${html || '<p class="muted small">Vos résultats apparaîtront ici.</p>'}</div></section>`;
}
const jauge = (titre, droite, pct, label, cls = '') => `<div><div class="ac-mesure"><span>${titre}</span><span class="muted mono">${droite}</span></div>
  <div class="ac-jauge ${cls}" role="img" aria-label="${label}"><span style="width:${pct}%"></span></div></div>`;

function page(d) {
  if (premiereFois(d)) return bienvenue();
  const liste = listeTaches(d);
  // Même compteur dans la navigation (pastille d’« Aujourd’hui ») que sur la page.
  window.dispatchEvent(new CustomEvent('cj:taches', { detail: liste.length }));
  const duree = dureeTotale(liste);
  const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const resume = liste.length ? `${plural(liste.length, 'tâche')}${duree ? `, environ ${duree} minute${duree > 1 ? 's' : ''}` : ''}.` : 'Rien d’urgent aujourd’hui.';
  const premiere = liste[0];
  const cta = !premiere ? '' : premiere.href
    ? `<a class="btn primary ac-cta" href="${premiere.href}">${svg('M8 5.5v13l10.5-6.5z', 18)}Commencer</a>`
    : `<button type="button" class="btn primary ac-cta" data-analyser>${svg('M8 5.5v13l10.5-6.5z', 18)}Commencer</button>`;
  return `
    <header class="ac-head">
      <div><p class="lbl-up ac-date">${date}${d.joueur ? ` · ${esc(nomsJoueur(d.user))}` : ''}</p><h1 class="page-title">Aujourd’hui</h1>
        <p class="muted">${resume} <span id="ac-sync" class="small">${ligneSync()}</span></p></div>
      ${cta}
    </header>
    <div class="ac-colonnes">
      <div class="ac-gauche">${blocTaches(liste)}${blocReprendre(d)}</div>
      <div class="ac-droite">${d.joueur && !d.chargement ? blocAxes() : ''}${blocProgression(d)}${blocParties(d)}</div>
    </div>`;
}

// ------------------------------------------------------------------ affichage
async function rendre() {
  const seq = ++H.seq;
  const d = await charger();
  if (seq !== H.seq || !H.el) return;
  const focus = H.el.contains(document.activeElement) ? document.activeElement.getAttribute('href') : null;
  H.el.innerHTML = `<div class="ac">${page(d)}</div>`;
  if (!d.chargement) { compterRevision(d.user); calculerAxes(d.user, d.jeux); }
  for (const b of H.el.querySelectorAll('[data-analyser]')) b.onclick = () => ouvrirAnalyseStrategique(JOURS_RECENTS);
  if (focus) H.el.querySelector(`[href="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}

// Les enregistrements arrivent souvent en rafale (synchronisation, analyse multiple).
const rafraichir = () => { clearTimeout(H.timer); H.timer = setTimeout(rendre, 500); };

export function show(el) {
  $('#topbar-soon').textContent = 'Aujourd’hui';
  if (!H.el) {
    H.el = el;
    H.offStore = store.onChange(rafraichir);
    H.offSync = onSync(() => { const s = $('#ac-sync'); if (s) s.textContent = ligneSync(); });
    window.addEventListener('cj:games', rafraichir);
  }
  if (!el.firstChild) el.innerHTML = '<h1 class="page-title">Aujourd’hui</h1><p class="muted" role="status">Chargement…</p>';
  return rendre();
}

export function leave() {
  if (!H.el) return;
  H.el = null;
  H.seq++;
  clearTimeout(H.timer);
  H.offStore?.();
  H.offSync?.();
  window.removeEventListener('cj:games', rafraichir);
}
