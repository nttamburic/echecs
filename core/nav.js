// Coque de navigation : barre latérale en arbre (≥ 1280 px), rail avec sous-menus (761–1279 px en paysage),
// barre d'onglets et contrôle segmenté sur téléphone, palette « Ctrl K » et raccourcis « G + lettre ».
import { $, $$, esc } from './ui.js';
import * as store from './store.js';
import { fmtGameDate } from './format.js';
import { couleurDe, aUnPseudo } from './joueur.js';
import { ESPACES, PARAMETRES, ICONES, svg, situer, espaceParTouche, correspond } from './nav-model.js';
import { chargerFile } from './revision-store.js';
import { cfg } from './sync.js';
import { BOOK, getGames, getIndex, getUser } from '../modules/analyse.js';
import { listRepertoires, listEvents, DRAWS } from '../modules/openings.js';
import { frOpening } from '../modules/opening-names.js';
import { buildDueTargets } from '../modules/openings-train.js';
import { listStudies } from '../modules/study-model.js';

const N = { tab: null, view: null, badges: { accueil: 0, revision: 0, openings: 0 }, timer: null, gameBack: null, lastList: '#/accueil', derniere: {} };
const DERNIERE = 'cj-nav-derniere';
try { N.derniere = JSON.parse(sessionStorage.getItem(DERNIERE) || '{}') || {}; } catch { N.derniere = {}; }

// Vues « à échiquier » : plein écran sur téléphone, sans barre d'onglets (la barre des coups prend sa place).
const PROFONDES = new Set(['game', 'play', 'setup', 'study', 'rep', 'train', 'model', 'puzzle', 'puzzletheme', 'puzzlerec', 'exercice', 'endgame', 'endgamepz']);

// Lien d'un espace : la dernière sous-page ouverte dans la session, sinon la première.
const lienEspace = (e) => {
  const h = N.derniere[e.k];
  return h && e.subs.some((s) => s.href === h) ? h : e.subs[0].href;
};

// ------------------------------------------------------------------ construction
const badge = (cle) => `<b class="nv-badge" data-badge="${cle}" hidden></b>`;

function barreLaterale() {
  const groupes = ESPACES.map((e) => {
    const seul = e.subs.length === 1;
    const subs = seul ? '' : `<ul class="nv-subs" role="list" aria-label="${esc(e.t)}"><li class="nv-fly-t" aria-hidden="true">${esc(e.t)}</li>${e.subs.map((s) =>
      `<li><a href="${s.href}" data-tab="${s.tab}"><span class="nv-l">${esc(s.t)}</span>${badge(s.tab)}</a></li>`).join('')}</ul>`;
    return `<li class="nv-g" data-space="${e.k}">
      <a class="nv-top" href="${e.subs[0].href}" data-space="${e.k}"${seul ? ` data-tab="${e.subs[0].tab}"` : ' aria-haspopup="true"'} aria-keyshortcuts="G ${e.key.toUpperCase()}">${svg(ICONES[e.k])}<span class="nv-l">${esc(e.t)}</span>${badge('space-' + e.k)}</a>
      ${subs}</li>`;
  }).join('');
  return `<a href="#/accueil" class="brand" aria-label="Chess Journey, aujourd’hui"><i class="kn" aria-hidden="true">&#x265E;&#xFE0E;</i><span>Chess Journey</span></a>
    <nav id="tabs" aria-label="Navigation principale"><ul class="nv" role="list">${groupes}</ul></nav>
    <div class="nv-bas">
      <button type="button" class="nv-search" data-palette aria-keyshortcuts="Control+K" aria-label="Rechercher, aller à (Ctrl K)">${svg(ICONES.search, 16)}<span class="nv-l">Rechercher…</span><kbd>Ctrl K</kbd></button>
      <nav id="tabs-bottom" aria-label="Paramètres">
        <a href="#/settings" data-tab="settings" data-space="settings" aria-keyshortcuts="G ,">${svg(ICONES.settings)}<span class="nv-l">Paramètres</span><span class="nv-sync"><i></i><span class="nv-sync-t">synchro</span></span></a>
      </nav>
    </div>`;
}

function barreOnglets() {
  return ESPACES.map((e) =>
    `<a href="${e.subs[0].href}" data-space="${e.k}"><span class="tb-ic">${svg(ICONES[e.k], 24)}${badge('space-' + e.k)}</span><span>${esc(e.t)}</span></a>`).join('');
}

function construire() {
  $('#sidebar').innerHTML = barreLaterale();
  // Téléphone : en-tête (titre + recherche + réglages), contrôle segmenté, barre d'onglets.
  $('#topbar').insertAdjacentHTML('beforeend', `<span id="tb-title" aria-hidden="true"></span>
    <button type="button" class="icon-btn tb-act" data-palette aria-label="Rechercher">${svg(ICONES.search, 20)}</button>
    <a href="#/settings" class="icon-btn tb-act" id="tb-settings" aria-label="Paramètres">${svg(ICONES.settings, 20)}</a>`);
  $('#topbar').insertAdjacentHTML('afterend', '<nav id="subnav" aria-label="Sous-pages" hidden></nav>');
  document.body.insertAdjacentHTML('beforeend', `<nav id="tabbar" aria-label="Espaces">${barreOnglets()}</nav>${paletteHtml()}${aideHtml()}`);
  // La sous-page choisie dans un espace est mémorisée : l'espace y ramène.
  for (const a of $$('#sidebar a.nv-top[aria-haspopup], #tabbar a[data-space]')) {
    a.addEventListener('click', (ev) => {
      const e = ESPACES.find((x) => x.k === a.dataset.space);
      if (!e || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      const h = lienEspace(e);
      if (h !== a.getAttribute('href')) { ev.preventDefault(); location.hash = h; }
    });
  }
  // Rail : flèche droite ouvre le sous-menu, flèche gauche / Échap y revient.
  $('#sidebar').addEventListener('keydown', (ev) => {
    const top = ev.target.closest('.nv-top');
    const g = ev.target.closest('.nv-g');
    if (!g) return;
    if (top && ev.key === 'ArrowRight') { const s = $('.nv-subs a', g); if (s) { ev.preventDefault(); s.focus(); } }
    else if (!top && (ev.key === 'ArrowLeft' || ev.key === 'Escape')) { ev.preventDefault(); $('.nv-top', g).focus(); }
    else if (!top && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) {
      const l = $$('.nv-subs a', g); const i = l.indexOf(ev.target);
      const n = l[(i + (ev.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]; if (n) { ev.preventDefault(); n.focus(); }
    }
  });
  $$('[data-palette]').forEach((b) => { b.onclick = ouvrirPalette; });
}

// ------------------------------------------------------------------ état courant
export function marquer(view, tab) {
  N.view = view; N.tab = tab;
  const pos = situer(tab);
  const k = pos?.espace.k;
  const profond = PROFONDES.has(view);
  if (!profond) N.lastList = location.hash || '#/accueil';
  if (pos && !profond && pos.espace.subs.length > 1) {
    N.derniere[k] = pos.sub.href;
    try { sessionStorage.setItem(DERNIERE, JSON.stringify(N.derniere)); } catch { /* stockage refusé : sans mémoire */ }
  }
  for (const a of $$('#sidebar a[data-tab]')) {
    const on = a.dataset.tab === tab;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  for (const g of $$('#sidebar .nv-g')) g.classList.toggle('on', g.dataset.space === k);
  for (const a of $$('#tabbar a')) {
    const on = a.dataset.space === k;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    const e = ESPACES.find((x) => x.k === a.dataset.space);
    if (e) a.setAttribute('href', lienEspace(e));
  }
  document.body.classList.toggle('deep', profond);
  // Contrôle segmenté des sous-pages (téléphone)
  const sn = $('#subnav');
  if (pos && !profond && pos.espace.subs.length > 1) {
    sn.innerHTML = `<div class="seg-nav">${pos.espace.subs.map((s) =>
      `<a href="${s.href}" data-tab="${s.tab}"${s.tab === tab ? ' aria-current="page"' : ''}>${esc(s.t)}${badge(s.tab)}</a>`).join('')}</div>`;
    sn.setAttribute('aria-label', pos.espace.t);
    sn.hidden = false;
  } else { sn.hidden = true; sn.innerHTML = ''; }
  $('#tb-settings')?.toggleAttribute('hidden', k === 'settings');
  titre();
  // Retour (téléphone, vues à échiquier) : la vue partie garde le sien.
  const back = $('#tb-back');
  if (back) back.onclick = view === 'game' && N.gameBack ? N.gameBack : retour;
  peindreBadges();
}

function retour() {
  const pos = situer(N.tab);
  const parent = pos?.sub.href;
  location.hash = parent && parent !== location.hash ? parent : (N.lastList !== location.hash ? N.lastList : '#/accueil');
}

function titre() {
  const pos = situer(N.tab);
  const t = $('#tb-title');
  if (!t) return;
  const module = ($('#topbar-soon')?.textContent || '').trim();
  t.textContent = PROFONDES.has(N.view) ? (module || pos?.sub.t || '') : (pos?.espace.t || module || 'Chess Journey');
}

// État de la synchronisation, en texte à côté de « Paramètres » (et pastille sur téléphone).
export function marquerSync(kind) {
  const T = { '': 'synchro', running: 'en cours', error: 'erreur', conflict: 'conflit', offline: 'hors ligne', none: '' };
  // Sans dépôt GitHub configuré, rien n'est synchronisé : pas d'état affiché.
  const k = !cfg.configured && !kind ? 'none' : (kind ?? '');
  for (const el of $$('.nv-sync, #tb-settings')) el.dataset.state = k || 'ok';
  const t = $('.nv-sync-t'); if (t) t.textContent = T[k] ?? '';
}

// ------------------------------------------------------------------ compteurs
function peindreBadges() {
  const b = N.badges;
  const val = { accueil: b.accueil, revision: b.revision, openings: b.openings, 'space-today': b.accueil, 'space-train': b.revision };
  const LBL = { accueil: (n) => `${n} tâche${n > 1 ? 's' : ''} à faire`, revision: (n) => `${n} position${n > 1 ? 's' : ''} à rejouer`, openings: (n) => `${n} coup${n > 1 ? 's' : ''} à revoir` };
  for (const el of $$('[data-badge]')) {
    const key = el.dataset.badge;
    const n = val[key] || 0;
    el.hidden = !n;
    el.textContent = n > 99 ? '99+' : n ? String(n) : '';
    const base = key.startsWith('space-') ? (key === 'space-today' ? 'accueil' : 'revision') : key;
    if (n && LBL[base]) el.setAttribute('aria-label', LBL[base](n)); else el.removeAttribute('aria-label');
  }
}

export function definirTaches(n) { N.badges.accueil = n | 0; peindreBadges(); }

async function compter() {
  try {
    const [reps, events] = await Promise.all([listRepertoires(), listEvents()]);
    N.badges.openings = buildDueTargets(reps, events).filter((c) => c.status === 'due').length;
  } catch (e) { console.warn('Navigation : ouvertures', e); }
  peindreBadges();
  try {
    const user = getUser();
    if (aUnPseudo(user)) { const f = await chargerFile(user, BOOK); N.badges.revision = f.dues.length + f.nouvelles.length; }
    else N.badges.revision = 0;
  } catch (e) { console.warn('Navigation : révision', e); }
  peindreBadges();
}
// Les enregistrements arrivent en rafale (synchronisation, analyse en lot) : on attend le calme.
const recompter = () => { clearTimeout(N.timer); N.timer = setTimeout(() => (window.requestIdleCallback || setTimeout)(compter), 6000); };

// ------------------------------------------------------------------ palette (Ctrl K)
function paletteHtml() {
  return `<dialog id="palette" class="palette-dlg" aria-label="Palette de commandes">
    <div class="pal-q">${svg(ICONES.search, 20)}
      <label for="pal-q" class="sr-only">Rechercher un écran, une partie, un répertoire, une étude</label>
      <input id="pal-q" type="text" role="combobox" aria-expanded="true" aria-controls="pal-res" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Écran, partie, répertoire…">
      <kbd>Échap</kbd></div>
    <div id="pal-res" role="listbox" aria-label="Résultats"></div>
    <div class="pal-pied"><span><kbd>↑</kbd><kbd>↓</kbd> choisir</span><span><kbd>Entrée</kbd> ouvrir</span><span class="pal-aide"><kbd>?</kbd> tous les raccourcis</span></div>
  </dialog>`;
}

const P = { items: [], sel: 0, donnees: null, seq: 0, retour: null };

function ecrans() {
  const out = [];
  for (const e of [...ESPACES, PARAMETRES]) for (const s of e.subs) {
    out.push({ ic: ICONES[s.tab] || ICONES[e.k], t: e.subs.length > 1 ? `${e.t} › ${s.t}` : s.t, s: s.desc, meta: `G ${e.key.toUpperCase()}`, href: s.href });
  }
  return out;
}
const ACTIONS = [
  { ic: ICONES.revision, t: 'Rejouer mes erreurs', s: 'Séance de révision « Trouvez mieux »', href: '#/revision/seance', mots: 'revision seance trouvez mieux' },
  { ic: ICONES.rep, t: 'Réviser mes ouvertures', s: 'Les coups de répertoire dus aujourd’hui', href: '#/openings/train/due', mots: 'repertoire entrainement' },
  { ic: ICONES.puzzles, t: 'Continuer le cycle Woodpecker', s: 'Puzzles · méthode Woodpecker', href: '#/puzzles/woodpecker/jouer', mots: 'puzzle' },
  { ic: ICONES.play, t: 'Nouvelle partie contre Maia', s: 'Jouer', href: '#/play', mots: 'jouer bot' },
  { ic: ICONES.free, t: 'Analyser une position', s: 'Analyse libre depuis la position de départ', href: '#/free/new', mots: 'fen moteur stockfish' },
  { ic: ICONES.free, t: 'Éditeur de position', s: 'Placer les pièces, coller une FEN', href: '#/free/setup', mots: 'fen' },
];

async function chargerDonnees() {
  const [reps, etudes] = await Promise.all([listRepertoires().catch(() => []), listStudies().catch(() => [])]);
  const user = getUser();
  const index = getIndex();
  const parties = [...(getGames() || [])].sort((a, b) => b.end - a.end).map((g) => {
    const blanc = couleurDe(g, user) === 'w';
    const moi = blanc ? g.white : g.black, adv = blanc ? g.black : g.white;
    const res = moi.result === 'win' ? 'Victoire' : DRAWS.includes(moi.result) ? 'Nulle' : 'Défaite';
    const a = index[g.id];
    const ouv = a?.opening ? frOpening(a.opening) || a.opening : '';
    return { ic: ICONES.games, t: `${adv.name}${adv.rating ? ` (${adv.rating})` : ''} · ${res}`, s: [ouv, fmtGameDate(new Date(g.end * 1000))].filter(Boolean).join(' · '),
      meta: g.timeClass === 'rapid' ? 'Rapide' : g.timeClass === 'blitz' ? 'Blitz' : g.timeClass === 'bullet' ? 'Bullet' : g.timeClass === 'daily' ? 'Par jour' : '', href: '#/game/' + encodeURIComponent(g.id), mots: ouv };
  });
  return {
    reps: [
      ...reps.map((r) => ({ ic: ICONES.rep, t: r.name, s: `Répertoire ${r.color === 'b' ? 'des Noirs' : 'des Blancs'} · ${r.edges.length} coups`, meta: 'Ouvertures', href: '#/openings/' + encodeURIComponent(r.id) })),
      ...etudes.map((s) => ({ ic: ICONES.study, t: s.name, s: `Étude · ${(s.chapters || []).length} chapitre${(s.chapters || []).length > 1 ? 's' : ''}`, meta: 'Études', href: '#/study/' + encodeURIComponent(s.id) })),
    ],
    parties,
  };
}

function rendrePalette() {
  const q = $('#pal-q').value.trim();
  const groupes = [];
  const filtre = (l, n) => l.filter((x) => correspond(`${x.t} ${x.s || ''} ${x.meta || ''} ${x.mots || ''}`, q)).slice(0, n);
  const d = P.donnees;
  if (!q) {
    groupes.push(['Aller à', ecrans()]);
    groupes.push(['Actions', ACTIONS.slice(0, 4)]);
    if (d?.parties.length) groupes.push(['Dernières parties', d.parties.slice(0, 3)]);
  } else {
    if (d) groupes.push(['Répertoire', filtre(d.reps, 5)]);
    groupes.push(['Actions', filtre(ACTIONS, 4)]);
    if (d) groupes.push(['Parties', filtre(d.parties, 6)]);
    groupes.push(['Aller à', filtre(ecrans(), 5)]);
  }
  P.items = [];
  const html = groupes.filter(([, l]) => l.length).map(([t, l]) => `<div role="group" aria-label="${esc(t)}"><div class="pal-g lbl-up" aria-hidden="true">${esc(t)}</div>${l.map((it) => {
    const i = P.items.push(it) - 1;
    return `<div role="option" id="pal-${i}" data-i="${i}" aria-selected="false"><span class="pal-ic">${svg(it.ic, 18)}</span><span class="pal-tx"><b>${esc(it.t)}</b>${it.s ? `<span>${esc(it.s)}</span>` : ''}</span>${it.meta ? `<span class="pal-meta mono">${esc(it.meta)}</span>` : ''}</div>`;
  }).join('')}</div>`).join('');
  $('#pal-res').innerHTML = html || `<p class="pal-vide muted">Aucun résultat pour « ${esc(q)} ». Essayez un nom d’adversaire, d’ouverture ou d’écran.</p>`;
  choisir(0);
}

function choisir(i) {
  if (!P.items.length) { $('#pal-q').removeAttribute('aria-activedescendant'); return; }
  P.sel = (i + P.items.length) % P.items.length;
  for (const o of $$('#pal-res [role="option"]')) o.setAttribute('aria-selected', String(+o.dataset.i === P.sel));
  const o = $(`#pal-${P.sel}`);
  $('#pal-q').setAttribute('aria-activedescendant', o.id);
  o.scrollIntoView({ block: 'nearest' });
}

function ouvrirItem(it) {
  if (!it) return;
  $('#palette').close();
  if (location.hash === it.href) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = it.href;
}

export function ouvrirPalette() {
  const dlg = $('#palette');
  if (dlg.open) return;
  P.retour = document.activeElement;
  $('#pal-q').value = '';
  P.donnees = null;
  rendrePalette();
  dlg.showModal();
  $('#pal-q').focus();
  const seq = ++P.seq;
  chargerDonnees().then((d) => { if (seq === P.seq && dlg.open) { P.donnees = d; rendrePalette(); } }).catch((e) => console.warn('Palette', e));
}

function brancherPalette() {
  const dlg = $('#palette');
  $('#pal-q').addEventListener('input', rendrePalette);
  $('#pal-q').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); choisir(P.sel + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); choisir(P.sel - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); ouvrirItem(P.items[P.sel]); }
  });
  $('#pal-res').addEventListener('click', (e) => { const o = e.target.closest('[role="option"]'); if (o) ouvrirItem(P.items[+o.dataset.i]); });
  $('#pal-res').addEventListener('mousemove', (e) => { const o = e.target.closest('[role="option"]'); if (o && +o.dataset.i !== P.sel) choisir(+o.dataset.i); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { P.seq++; if (P.retour?.isConnected && !location.hash.startsWith('#/game/')) P.retour.focus?.({ preventScroll: true }); });
  $('.pal-aide', dlg).onclick = () => { dlg.close(); ouvrirAide(); };
}

// ------------------------------------------------------------------ raccourcis
const RACCOURCIS = [
  ['Palette : aller à, rechercher', ['Ctrl', 'K']],
  ['Aujourd’hui', ['G', 'A']], ['Mes parties', ['G', 'P']], ['S’entraîner', ['G', 'E']], ['Répertoire', ['G', 'R']], ['Jouer', ['G', 'J']], ['Paramètres', ['G', ',']],
  ['Coup précédent, suivant', ['←', '→']],
  ['Retourner l’échiquier', ['F']],
  ['Indice (puzzles, entraînement)', ['H']],
  ['Liste des raccourcis', ['?']],
  ['Fermer, revenir', ['Échap']],
];
function aideHtml() {
  return `<dialog id="kbd-dlg" class="dlg" aria-labelledby="kbd-t"><h2 id="kbd-t">Raccourcis clavier</h2>
    <ul class="kbd-list">${RACCOURCIS.map(([t, k]) => `<li><span>${esc(t)}</span><span>${k.map((x) => `<kbd>${esc(x)}</kbd>`).join('')}</span></li>`).join('')}</ul>
    <form method="dialog" class="row end"><button class="btn">Fermer</button></form></dialog>`;
}
export function ouvrirAide() { const d = $('#kbd-dlg'); if (!d.open) d.showModal(); }

const editable = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
let attenteG = 0;
function clavier(e) {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
    e.preventDefault(); e.stopImmediatePropagation();
    if ($('#palette').open) $('#palette').close(); else ouvrirPalette();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey || editable(e.target) || document.querySelector('dialog[open]')) return;
  if (attenteG && Date.now() - attenteG < 1500) {
    attenteG = 0;
    const esp = espaceParTouche(e.key);
    if (esp) {
      e.preventDefault(); e.stopImmediatePropagation();
      location.hash = esp.subs.length > 1 ? lienEspace(esp) : esp.subs[0].href;
    }
    return;
  }
  if (e.key === 'g' || e.key === 'G') { attenteG = Date.now(); e.stopImmediatePropagation(); return; }
  if (e.key === '?') { e.preventDefault(); e.stopImmediatePropagation(); ouvrirAide(); }
}

// ------------------------------------------------------------------ démarrage
// Le bouton retour de la vue partie est défini par analyse.init() : on le garde pour cette vue.
export function brancherRetourPartie() {
  N.gameBack = $('#tb-back').onclick;
  if (N.view && N.view !== 'game') $('#tb-back').onclick = retour;
}

export function init() {
  construire();
  brancherPalette();
  document.addEventListener('keydown', clavier, true);
  new MutationObserver(titre).observe($('#topbar-soon'), { childList: true, characterData: true, subtree: true });
  store.onChange(recompter);
  window.addEventListener('cj:games', recompter);
  window.addEventListener('cj:taches', (e) => definirTaches(e.detail));
  marquerSync('');
  setTimeout(compter, 1500);
}
