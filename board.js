// Échiquier : affichage, déplacement à la souris (clic ou glisser), promotion, flèches,
// et annotation du coup joué façon chess.com (cases coloriées + pastille Brillant, Gaffe…).
import { Chess } from './vendor/chess.js';

const FILES = 'abcdefgh';
const PIECE_FR = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' };
const PIECE_NOM = { p: 'Pion', n: 'Cavalier', b: 'Fou', r: 'Tour', q: 'Dame', k: 'Roi' };
const PROMO_KEYS = { q: 'q', d: 'q', r: 'r', t: 'r', b: 'b', f: 'b', n: 'n', c: 'n' };
let boardUid = 0;
// Les études contiennent des positions pédagogiques sans roi : l'échiquier les affiche sans les contrôler.
const chessAt = (fen) => new Chess(fen, { skipValidation: true });
// Couleur d'un dessin selon les touches tenues (comme sur Lichess).
const brushOf = (e) => (e.altKey && (e.shiftKey || e.ctrlKey) ? 'Y' : e.altKey ? 'B' : e.shiftKey || e.ctrlKey ? 'R' : 'G');

// Annonce pour les lecteurs d'écran (région aria-live="polite" de index.html).
export function announce(text) {
  const live = document.getElementById('sr-live');
  if (!live) return;
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 30);
}

// Préférences d'apparence (par appareil) : modèle d'échiquier et coordonnées.
export function applyBoardPrefs() {
  let theme = '', coords = '1';
  try { theme = localStorage.getItem('cj-board') || ''; coords = localStorage.getItem('cj-coords') || '1'; } catch { /* stockage indisponible */ }
  const h = document.documentElement;
  if (theme && theme !== 'brume') h.dataset.board = theme; else delete h.dataset.board;
  h.classList.toggle('no-coords', coords === '0');
}

export class Board {
  // onShape(couleur 'G'|'R'|'B'|'Y', de, vers) : flèches et cercles dessinés au clic droit (ou au doigt
  // quand drawBrush est défini). Sans onShape, le clic droit surligne la case.
  // freePlay : on continue de jouer après une nulle (matériel insuffisant, 50 coups), comme dans une étude.
  constructor(el, { onMove, onShape, freePlay = false } = {}) {
    this.freePlay = freePlay;
    this.el = el;
    this.onMove = onMove;
    this.onShape = onShape;
    this.drawBrush = null;
    this.circles = [];
    this.orientation = 'w';
    this.fen = new Chess().fen();
    this.lastMove = null;
    this.arrows = [];
    this.highlights = [];
    this.mark = null;
    this.selected = null;
    this.interactive = true;
    this.hl = new Set();
    this.kbSq = null;
    this.uid = 'bd' + (++boardUid);
    this.pieceEls = new Map(); // case → <img> : les pièces sont gardées d'un rendu à l'autre pour pouvoir glisser
    this.lastSet = 0;
    this.quick = false;
    el.classList.add('board');
    el.setAttribute('role', 'grid');
    el.setAttribute('aria-label', 'Échiquier');
    el.tabIndex = 0;
    el.innerHTML = '<div class="squares" role="presentation"></div><div class="pieces" aria-hidden="true"></div><svg class="arrows" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="promo hidden"></div>';
    this.sqLayer = el.querySelector('.squares');
    this.pcLayer = el.querySelector('.pieces');
    this.svg = el.querySelector('.arrows');
    this.promoEl = el.querySelector('.promo');
    el.addEventListener('pointerdown', (e) => this.pointerDown(e));
    window.addEventListener('pointermove', (e) => this.pointerMove(e));
    window.addEventListener('pointerup', (e) => this.pointerUp(e));
    window.addEventListener('pointercancel', () => this.pointerCancel());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('keydown', (e) => this.keyDown(e));
    el.addEventListener('blur', () => { this.kbSq = null; this.render(); });
    this.render();
  }

  // mark : { sq, color, sym, label } — classification du dernier coup, affichée sur sa case d'arrivée.
  setPosition(fen, { lastMove = null, arrows = [], mark = null, highlights = [], circles = [] } = {}) {
    this.circles = circles;
    this.fen = fen;
    this.lastMove = lastMove;
    this.arrows = arrows;
    this.highlights = highlights;
    this.mark = mark;
    this.selected = null;
    this.hl.clear();
    // Positions enchaînées très vite (flèche du clavier maintenue) : pas d'animation, l'affichage suit la touche.
    const now = performance.now();
    this.quick = now - this.lastSet < 100;
    this.lastSet = now;
    this.render();
    this.quick = false;
    if (lastMove) this.announceMove(lastMove[1], mark);
  }
  announceMove(sq, mark) {
    const chess = chessAt(this.fen);
    const p = chess.get(sq);
    if (!p) return;
    let t = `${PIECE_NOM[p.type]} en ${sq}.`;
    if (mark && mark.label) t += ` ${mark.label}.`;
    if (chess.isCheckmate()) t += ' Échec et mat.'; else if (chess.inCheck()) t += ' Échec.';
    announce(t);
  }
  setArrows(arrows) { this.arrows = arrows; this.renderArrows(); }
  setOrientation(c) { this.orientation = c; this.render(); }
  flip() { this.setOrientation(this.orientation === 'w' ? 'b' : 'w'); }

  coords(sq) {
    const f = FILES.indexOf(sq[0]);
    const r = +sq[1] - 1;
    return this.orientation === 'w' ? { x: f, y: 7 - r } : { x: 7 - f, y: r };
  }
  squareAt(clientX, clientY) {
    const rect = this.el.getBoundingClientRect();
    const x = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const y = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return this.orientation === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1);
  }

  render() {
    const chess = chessAt(this.fen);
    const check = chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null;
    let sq = '';
    const kbName = this.kbSq;
    const legalTargets = new Set();
    if (this.selected) {
      for (const m of chess.moves({ square: this.selected, verbose: true })) legalTargets.add(m.to + (m.captured ? 'x' : ''));
    }
    for (let y = 0; y < 8; y++) {
      sq += '<div role="row" class="rowc">';
      for (let x = 0; x < 8; x++) {
        const name = this.orientation === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1);
        const dark = (x + y) % 2 === 1;
        const cls = ['sq', dark ? 'dark' : 'light'];
        const onLast = this.lastMove && (this.lastMove[0] === name || this.lastMove[1] === name);
        if (onLast && !this.mark) cls.push('last');
        if (this.selected === name) cls.push('sel');
        if (check === name) cls.push('check');
        if (this.hl.has(name)) cls.push('hl');
        if (kbName === name) cls.push('kb');
        const pc0 = chess.get(name);
        const label = pc0 ? `${name}, ${PIECE_FR[pc0.type]} ${pc0.color === 'w' ? 'blanc' : 'noir'}` : `${name}, vide`;
        let inner = '';
        if (onLast && this.mark) inner += `<span class="tint" style="background:${this.mark.color}"></span>`;
        if (legalTargets.has(name)) inner += '<span class="dot"></span>';
        if (legalTargets.has(name + 'x')) inner += '<span class="ring"></span>';
        if (x === 0) inner += `<span class="coord rank" aria-hidden="true" data-t="${name[1]}"></span>`;
        if (y === 7) inner += `<span class="coord file" aria-hidden="true" data-t="${name[0]}"></span>`;
        sq += `<div role="gridcell" id="${this.uid}-${name}" aria-label="${label}" aria-selected="${this.selected === name}" class="${cls.join(' ')}" style="left:${x * 12.5}%;top:${y * 12.5}%">${inner}</div>`;
      }
      sq += '</div>';
    }
    this.sqLayer.innerHTML = sq;
    if (kbName) this.el.setAttribute('aria-activedescendant', `${this.uid}-${kbName}`); else this.el.removeAttribute('aria-activedescendant');
    this.renderPieces(chess);
    for (const old of this.pcLayer.querySelectorAll('.mark')) old.remove();
    if (this.mark) {
      const m = this.mark;
      const { x, y } = this.coords(m.sq);
      const left = Math.min((x + 1) * 12.5 - 3.9, 94.2), top = Math.max(y * 12.5 - 1.9, 0.3);
      this.pcLayer.insertAdjacentHTML('beforeend', `<span class="mark" title="${m.label}" aria-hidden="true" style="left:${left}%;top:${top}%;background:${m.color}">${m.sym}</span>`);
    }
    this.renderArrows();
  }

  // Pièces : on garde les <img> d'un rendu à l'autre. Une pièce restée sur sa case ne bouge pas ;
  // une pièce déplacée glisse depuis l'endroit où elle est affichée (même en pleine animation) ;
  // une pièce prise s'efface en fondu.
  renderPieces(chess) {
    const old = this.pieceEls;
    const next = new Map();
    const moved = [];
    for (const row of chess.board()) {
      for (const p of row) {
        if (!p) continue;
        const code = p.color + p.type.toUpperCase();
        const img = old.get(p.square);
        if (img && img.dataset.code === code) {
          old.delete(p.square);
          next.set(p.square, img);
          this.placePiece(img, p.square);
        } else moved.push({ sq: p.square, code });
      }
    }
    const boardRect = this.el.getBoundingClientRect();
    // Trop de pièces à déplacer d'un coup (nouvelle partie, saut lointain) : on pose sans animer.
    const animate = moved.length > 0 && moved.length <= 4 && !this.quick && boardRect.width > 0
      && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const { sq, code } of moved) {
      const t = this.coords(sq);
      let best = null, bestD = Infinity;
      for (const [s, img] of old) {
        if (img.dataset.code !== code) continue;
        const c = this.coords(s);
        const dd = (c.x - t.x) ** 2 + (c.y - t.y) ** 2;
        if (dd < bestD) { bestD = dd; best = s; }
      }
      let img;
      if (best) {
        img = old.get(best);
        old.delete(best);
        if (animate) this.slidePiece(img, sq, boardRect); else this.placePiece(img, sq, true);
      } else {
        img = document.createElement('img');
        img.className = 'piece';
        img.alt = '';
        img.draggable = false;
        img.dataset.code = code;
        img.src = `pieces/${code}.svg`;
        this.placePiece(img, sq, true);
        this.pcLayer.append(img);
      }
      img.dataset.sq = sq;
      next.set(sq, img);
    }
    for (const img of old.values()) {
      delete img.dataset.sq;
      if (animate) {
        img.classList.add('gone');
        setTimeout(() => img.remove(), 260);
      } else img.remove();
    }
    this.pieceEls = next;
  }

  // Pose une pièce sur sa case. Si elle y est déjà, on ne touche à rien (une glissade en cours continue).
  placePiece(img, sq, reset = false) {
    const { x, y } = this.coords(sq);
    const left = x * 12.5 + '%', top = y * 12.5 + '%';
    if (img.style.left === left && img.style.top === top && !reset) return;
    img.style.left = left;
    img.style.top = top;
    img.style.transition = 'none';
    img.style.transform = '';
    img.classList.remove('moving');
  }

  // Glissade vers une case, depuis la position affichée : une nouvelle position arrivée pendant
  // l'animation repart donc d'où la pièce se trouve vraiment, sans saut.
  slidePiece(img, sq, boardRect) {
    const size = boardRect.width / 8;
    const r = img.getBoundingClientRect();
    const fx = (r.left - boardRect.left) / size, fy = (r.top - boardRect.top) / size;
    const t = this.coords(sq);
    img.style.transition = 'none';
    img.style.left = t.x * 12.5 + '%';
    img.style.top = t.y * 12.5 + '%';
    img.style.transform = `translate(${(fx - t.x) * 100}%, ${(fy - t.y) * 100}%)`;
    img.classList.add('moving');
    void img.offsetWidth; // fixe le point de départ avant de lancer la transition
    img.style.transition = 'transform var(--dur-move) var(--ease-out)';
    img.style.transform = '';
    clearTimeout(img.movingTimer);
    img.movingTimer = setTimeout(() => img.classList.remove('moving'), 260);
  }

  renderArrows() {
    let s = '<defs>';
    const colors = [...new Set(this.arrows.map((a) => a.color))];
    colors.forEach((c, i) => { s += `<marker id="${this.uid}-ah${i}" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" style="fill:${c}"/></marker>`; });
    s += '</defs>';
    for (const { sq, color } of this.highlights) {
      const { x, y } = this.coords(sq);
      s += `<rect x="${x}" y="${y}" width="1" height="1" fill="${color}" opacity=".29"/>`;
    }
    for (const { sq, color } of this.circles) {
      const { x, y } = this.coords(sq);
      s += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.45" fill="none" style="stroke:${color}" stroke-width="0.08" opacity="0.9"/>`;
    }
    for (const a of this.arrows) {
      const f = this.coords(a.from);
      const t = this.coords(a.to);
      const x1 = f.x + 0.5, y1 = f.y + 0.5, x2 = t.x + 0.5, y2 = t.y + 0.5;
      const len = Math.hypot(x2 - x1, y2 - y1);
      const k = (len - 0.45) / len;
      const i = colors.indexOf(a.color);
      s += `<line x1="${x1}" y1="${y1}" x2="${x1 + (x2 - x1) * k}" y2="${y1 + (y2 - y1) * k}" style="stroke:${a.color}" stroke-width="0.17" stroke-linecap="round" opacity="${a.opacity || 0.85}" marker-end="url(#${this.uid}-ah${i})"/>`;
    }
    this.svg.innerHTML = s;
  }

  canMoveFrom(sq) {
    if (!this.interactive) return false;
    const chess = chessAt(this.fen);
    const p = chess.get(sq);
    return p && p.color === chess.turn() && (this.freePlay || !chess.isGameOver());
  }

  pointerDown(e) {
    if (!this.promoEl.classList.contains('hidden')) return;
    if (this.onShape && (e.button === 2 || (e.button === 0 && this.drawBrush))) {
      const from = this.squareAt(e.clientX, e.clientY);
      if (from) this.drawing = { from, brush: e.button === 0 ? this.drawBrush : brushOf(e) };
      e.preventDefault();
      return;
    }
    if (e.button === 2) { // clic droit : surligne la case
      const s2 = this.squareAt(e.clientX, e.clientY);
      if (s2) { if (this.hl.has(s2)) this.hl.delete(s2); else this.hl.add(s2); this.render(); }
      return;
    }
    if (e.button !== 0) return;
    this.kbSq = null;
    if (this.hl.size) { this.hl.clear(); }
    const sq = this.squareAt(e.clientX, e.clientY);
    if (!sq) return;
    if (this.selected && sq !== this.selected && this.tryMove(this.selected, sq)) return;
    if (this.canMoveFrom(sq)) {
      this.selected = sq;
      this.render();
      const img = this.pieceEls.get(sq);
      if (img) {
        const size = this.el.getBoundingClientRect().width / 8;
        // Au doigt, la pièce glissée grossit et passe au-dessus du doigt : on voit ce qu'on déplace et où.
        const touch = e.pointerType === 'touch';
        this.drag = { from: sq, img, startX: e.clientX, startY: e.clientY, moved: false, lift: touch ? size * 0.55 : 0, scale: touch ? 1.45 : 1 };
        img.style.transition = 'none';
        img.classList.remove('moving');
        img.classList.add('dragging');
        try { this.el.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
      }
      e.preventDefault();
    } else if (this.selected) {
      this.selected = null;
      this.render();
    }
  }
  pointerMove(e) {
    if (!this.drag) return;
    const d = this.drag;
    const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (!d.moved) return;
    d.img.style.transform = d.scale === 1 ? `translate(${dx}px, ${dy}px)` : `translate(${dx}px, ${dy - d.lift}px) scale(${d.scale})`;
  }
  // Le navigateur reprend le geste (défilement, notification) : la pièce revient à sa case.
  pointerCancel() {
    this.drawing = null;
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    this.returnPiece(d.img);
  }
  // Retour en glissant vers la case de départ (coup refusé ou geste annulé), au lieu d'un saut.
  returnPiece(img) {
    img.classList.remove('dragging');
    img.style.transition = 'transform var(--dur-move) var(--ease-out)';
    img.style.transform = '';
  }
  isLegal(from, to) {
    return chessAt(this.fen).moves({ square: from, verbose: true }).some((m) => m.to === to);
  }
  // Pièce lâchée sur une case légale : elle y reste tout de suite (pas d'aller-retour en attendant
  // la nouvelle position). Si le coup est ensuite refusé, le rendu suivant la fait revenir en glissant.
  dropAt(img, from, to) {
    const victim = this.pieceEls.get(to);
    if (victim && victim !== img) victim.remove();
    img.classList.remove('dragging');
    this.pieceEls.delete(from);
    this.pieceEls.set(to, img);
    img.dataset.sq = to;
    this.placePiece(img, to, true);
  }
  pointerUp(e) {
    if (this.drawing) {
      const { from, brush } = this.drawing;
      this.drawing = null;
      const to = this.squareAt(e.clientX, e.clientY);
      if (to) this.onShape(brush, from, to);
      return;
    }
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    const sq = this.squareAt(e.clientX, e.clientY);
    if (d.moved && sq && sq !== d.from && this.isLegal(d.from, sq)) {
      this.dropAt(d.img, d.from, sq);
      this.tryMove(d.from, sq);
      return;
    }
    this.returnPiece(d.img);
    if (d.moved && sq && sq !== d.from) { this.selected = null; this.render(); }
  }

  tryMove(from, to) {
    const chess = chessAt(this.fen);
    const moves = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!moves.length) return false;
    if (moves.some((m) => m.promotion)) {
      this.askPromotion(chess.turn(), to, (promo) => this.onMove && this.onMove(from, to, promo));
      return true;
    }
    this.selected = null;
    if (this.onMove) this.onMove(from, to, undefined);
    return true;
  }

  askPromotion(color, to, cb) {
    const { x } = this.coords(to);
    this.promoEl.innerHTML = ['q', 'r', 'b', 'n'].map((p) => `<img data-p="${p}" alt="${PIECE_NOM[p]}" src="pieces/${color}${p.toUpperCase()}.svg">`).join('');
    this.promoEl.style.left = x * 12.5 + '%';
    this.promoEl.classList.remove('hidden');
    announce('Promotion : choisissez dame (D), tour (T), fou (F) ou cavalier (C). Échap pour annuler.');
    this.promoDone = (p) => {
      this.promoEl.classList.add('hidden');
      this.promoEl.removeEventListener('pointerdown', handler);
      this.promoDone = null;
      this.selected = null;
      if (p) cb(p); else this.render();
    };
    const handler = (e) => {
      e.stopPropagation();
      this.promoDone && this.promoDone(e.target.dataset && e.target.dataset.p);
    };
    this.promoEl.addEventListener('pointerdown', handler);
  }

  // Clavier : flèches = case active, Entrée = prendre / poser, Échap = annuler.
  keyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.promoDone) {
      if (e.key === 'Escape') { this.promoDone(null); e.preventDefault(); e.stopPropagation(); return; }
      const p = PROMO_KEYS[e.key.toLowerCase()];
      if (p) { this.promoDone(p); e.preventDefault(); }
      return;
    }
    // Après un clic souris, les flèches gardent leur rôle global (naviguer dans les coups).
    let kbMode = false;
    try { kbMode = this.el.matches(':focus-visible'); } catch { kbMode = true; }
    if (!kbMode && !this.kbSq) return;
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      e.preventDefault(); e.stopPropagation();
      const cur = this.kbSq || this.selected || (this.orientation === 'w' ? 'e2' : 'e7');
      if (!this.kbSq) { this.kbSq = cur; this.render(); return; }
      const c = this.coords(cur);
      const nx = Math.min(7, Math.max(0, c.x + d[0])), ny = Math.min(7, Math.max(0, c.y + d[1]));
      this.kbSq = this.orientation === 'w' ? FILES[nx] + (8 - ny) : FILES[7 - nx] + (ny + 1);
      this.render();
      return;
    }
    if (e.key === 'Escape') {
      if (this.selected || this.kbSq) { this.selected = null; this.render(); announce('Sélection annulée.'); e.stopPropagation(); }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && this.kbSq) {
      e.preventDefault(); e.stopPropagation();
      const sq = this.kbSq;
      if (this.selected === sq) { this.selected = null; this.render(); announce('Pièce reposée.'); return; }
      if (this.selected && this.tryMove(this.selected, sq)) return;
      if (this.canMoveFrom(sq)) {
        this.selected = sq; this.render();
        const n = chessAt(this.fen).moves({ square: sq }).length;
        announce(`${PIECE_NOM[chessAt(this.fen).get(sq).type]} en ${sq} sélectionné. ${n} coup${n > 1 ? 's' : ''} possible${n > 1 ? 's' : ''}.`);
      } else { announce(this.selected ? 'Coup illégal.' : 'Aucune pièce jouable sur cette case.'); }
    }
  }
}
