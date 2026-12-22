// L'écran du dojo : choix du cours, cours façon jeu de rythme (notes qui approchent, combo, précision),
// cinématique et résultats. 3D : dojo.ts · règles : dojo-lessons.ts · son : dojo-audio.ts
import { COMBAT, MAX_LEVEL, PASS_RATIO, fightPower, finishLesson, lessonCost, levelName, payLesson, type CombatId, type State } from './game';
import { KEY_GLYPH, SCORE, accuracy, gradeLetter, judge, keyFromCode, makeChart, type Chart, type Judgement, type Key, type Note } from './dojo-lessons';
import { DojoAudio } from './dojo-audio';
import { BELTS } from './dojo';
import type { SmokerScene } from './scene';

export interface DojoHost {
  root: HTMLElement;
  scene: SmokerScene;
  state(): State;
  pause(): number;
  resume(speed: number): void;
  refresh(): void;
  save(): void;
}

const QUOTES_PASS = [
  'Ossu ! Les voleurs n’ont qu’à bien se tenir.',
  'Tu cognes comme tu fumes : lentement, mais sûrement.',
  'Même la poitrine de porc a peur de toi maintenant.',
  'Le sensei hoche la tête. C’est rare.',
];
const QUOTES_FAIL = [
  'Le sensei soupire. Reviens quand tu auras digéré tes ribs.',
  'Trop lent. Ton épaule de porc cuit plus vite que tes réflexes.',
  'Le tatami a gagné ce round. Réessaie.',
  '« La patience du low & slow, oui. Au combat, non. »',
];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const COLORS: Record<CombatId, [string, string]> = { bjj: ['#3b6fd8', '#1b3a7a'], muay: ['#e0402a', '#7a1a10'], mma: ['#ff6300', '#7a2f00'] };
const JUDGE_TXT: Record<Judgement, [string, string]> = { perfect: ['PARFAIT', '#ffd34d'], good: ['BIEN', '#8fe07a'], ok: ['OK', '#7ab8ff'], miss: ['RATÉ', '#ff5a3c'] };

interface Live {
  chart: Chart;
  id: CombatId;
  results: (Judgement | null)[];
  started: boolean[];
  hit: number[];            // instant du jugement (pour l'animation d'éclatement)
  holding: { i: number; src: string } | null;
  combo: number; maxCombo: number; score: number;
  pops: { x: number; y: number; t: number; j: Judgement }[];
  lastMove: number;
  ended: boolean;
}

export function setupDojo(host: DojoHost) {
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => host.root.querySelector<T>(sel)!;
  const box = $('[data-dojo]');
  const menu = $('[data-dojo-menu]');
  const lesson = $('[data-dojo-lesson]');
  const result = $('[data-dojo-result]');
  const flash = $('[data-tp]');
  const canvas = $<HTMLCanvasElement>('[data-dojo-canvas]');
  const ctx = canvas.getContext('2d')!;
  const hud = {
    score: $('[data-hud-score]'), acc: $('[data-hud-acc]'), combo: $('[data-hud-combo]'), move: $('[data-hud-move]'),
    title: $('[data-hud-title]'), count: $('[data-hud-count]'), progress: $('[data-hud-progress]'), flash: $('[data-hud-flash]'),
    mute: $('[data-dojo-mute]'),
  };
  const audio = new DojoAudio();
  let open = false;
  let prevSpeed = 0;
  let live: Live | null = null;
  let raf = 0;
  let autoplay: 'perfect' | 'miss' | null = null;

  const dojo3d = () => host.scene.dojo!;
  const syncMute = () => { hud.mute.textContent = audio.muted ? '🔇' : '🔊'; hud.mute.setAttribute('aria-pressed', String(audio.muted)); };
  syncMute();

  /* ---------- Téléportation ---------- */

  function teleport(then: () => void) {
    flash.classList.remove('is-on'); void flash.offsetWidth; flash.classList.add('is-on');
    setTimeout(then, 280);
  }
  function show() {
    if (open) return;
    open = true;
    prevSpeed = host.pause();
    teleport(() => {
      host.scene.setMode('dojo');
      host.root.classList.add('is-dojo');
      box.hidden = false;
      showMenu();
    });
  }
  function hide() {
    if (!open || live) return;
    teleport(() => {
      open = false;
      host.scene.setMode('square');
      host.root.classList.remove('is-dojo');
      box.hidden = true;
      host.resume(prevSpeed);
      host.refresh();
    });
  }

  /* ---------- Menu ---------- */

  function showMenu() {
    lesson.hidden = true; result.hidden = true; menu.hidden = false;
    box.classList.remove('is-lesson');
    const s = host.state();
    menu.innerHTML = `
      <p class="dojo-intro">Frappe les cercles au rythme : flèche indiquée (ou ZQSD/WASD) au moment où l’anneau se referme, ou clic / tape sur le cercle. Il faut <strong>${Math.round(PASS_RATIO * 100)} % de précision</strong> pour monter d’un niveau. Puissance de combat : <strong>${fightPower(s)}</strong>.</p>
      <div class="dojo-cards">${COMBAT.map((c) => {
        const m = s.martial[c.id];
        if (!m.unlocked) return `<article class="dojo-card is-locked"><h3>${c.name}</h3><p>Pas encore inscrit. Débloque-le dans l’arbre « Voie du combattant ».</p></article>`;
        const max = m.level >= MAX_LEVEL;
        const cost = lessonCost(s, c.id);
        const diff = '●'.repeat(Math.min(5, m.level + 1)) + '○'.repeat(Math.max(0, 4 - m.level));
        return `<article class="dojo-card">
          <h3>${c.name}</h3>
          <p class="dojo-level">${levelName(s, c.id)}</p>
          <p class="dojo-pips" aria-label="Niveau ${m.level} sur ${MAX_LEVEL}">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < m.level ? 'on' : ''}"></i>`).join('')}</p>
          ${max ? '<p class="dojo-max">Maîtrisé</p>' : `<p class="dojo-diff">Difficulté <span>${diff}</span></p>
          <button type="button" class="btn btn-primary btn-sm" data-dojo-start="${c.id}" ${s.money < cost ? 'disabled' : ''}>Prendre un cours · ${cost} €</button>`}
        </article>`;
      }).join('')}</div>`;
    $('[data-dojo-money]').textContent = `${Math.floor(s.money)} €`;
  }

  /* ---------- Le cours ---------- */

  function startLesson(id: CombatId) {
    const s = host.state();
    if (!payLesson(s, id)) return;
    const chart = makeChart(id, s.martial[id].level);
    live = {
      chart, id, results: chart.notes.map(() => null), started: chart.notes.map(() => false), hit: chart.notes.map(() => -1),
      holding: null, combo: 0, maxCombo: 0, score: 0, pops: [], lastMove: -1, ended: false,
    };
    const d = dojo3d();
    d.setDiscipline(id, s.martial[id].level);
    d.onSfx = (k) => audio.sfx(k);
    d.onFlash = () => { hud.flash.classList.remove('is-on'); void hud.flash.offsetWidth; hud.flash.classList.add('is-on'); };
    d.beginLesson(chart);
    menu.hidden = true; result.hidden = true; lesson.hidden = false;
    box.classList.add('is-lesson');
    const c = COMBAT.find((x) => x.id === id)!;
    hud.title.innerHTML = `<span>Leçon ${s.martial[id].level + 1}</span><strong>${c.name}</strong><em>${levelName(s, id)} → ${c.levels[s.martial[id].level + 1]}</em>`;
    hud.title.classList.remove('is-on'); void hud.title.offsetWidth; hud.title.classList.add('is-on');
    hud.move.textContent = '';
    resize();
    audio.start(chart.bpm);
    host.refresh();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  /** Jugement d'une note (touche, clic, ou fin de temps). */
  function settle(i: number, j: Judgement) {
    const L = live!;
    if (L.results[i]) return;
    const n = L.chart.notes[i];
    L.results[i] = j;
    L.hit[i] = audio.time();
    if (j === 'miss') { L.combo = 0; }
    else { L.combo += 1; L.maxCombo = Math.max(L.maxCombo, L.combo); L.score += SCORE[j] * (1 + Math.min(L.combo, 50) / 25); }
    L.pops.push({ x: n.x, y: n.y, t: audio.time(), j });
    audio.judge(j);
    dojo3d().resolve(n, j);
    hud.combo.classList.remove('bump'); void hud.combo.offsetWidth; hud.combo.classList.add('bump');
  }

  /** La note que le joueur doit frapper maintenant (on impose l'ordre, comme osu). */
  function pending(t: number) {
    const L = live!;
    for (let i = 0; i < L.chart.notes.length; i++) {
      if (L.results[i]) continue;
      const n = L.chart.notes[i];
      if (t < n.time - L.chart.approach) return -1;
      return i;
    }
    return -1;
  }

  function press(src: string, key: Key | null, px?: number, py?: number) {
    const L = live;
    if (!L || L.ended || autoplay) return;
    const t = audio.time();
    const i = pending(t);
    if (i < 0) return;
    const n = L.chart.notes[i];
    const off = t - n.time;
    if (off < -L.chart.windows.ok * 1.6) return; // trop tôt : on ignore (pas de pénalité)
    if (px !== undefined && py !== undefined) {
      const r = noteRadius(n) * 1.25;
      if (Math.hypot(px - n.x * W, py - n.y * H) > r) return;
    } else if (key !== n.key) { settle(i, 'miss'); return; }
    const j = judge(off, L.chart.windows);
    settle(i, j);
    if (n.kind === 'hold' && j !== 'miss') L.holding = { i, src };
  }

  function release(src: string) {
    const L = live;
    if (!L?.holding || L.holding.src !== src) return;
    const n = L.chart.notes[L.holding.i];
    const t = audio.time();
    // Relâché trop tôt : la note est dégradée
    if (t < n.end - L.chart.windows.ok) {
      const done = (t - n.time) / Math.max(0.01, n.end - n.time);
      const prev = L.results[n.i]!;
      L.results[n.i] = done >= 0.5 ? (prev === 'perfect' ? 'good' : 'ok') : 'miss';
      if (L.results[n.i] === 'miss') L.combo = 0;
      L.pops.push({ x: n.x, y: n.y, t, j: L.results[n.i]! });
    }
    L.holding = null;
  }

  /* ---------- Boucle ---------- */

  function loop() {
    const L = live;
    if (!L) return;
    const t = audio.time();
    const ch = L.chart;
    // Décompte sur la mesure d'intro
    const beatN = Math.floor(t / ch.beat);
    hud.count.textContent = t >= 0 && beatN < 4 ? ['3', '2', '1', 'HAJIME !'][beatN] : '';
    hud.count.dataset.beat = String(beatN);
    ch.notes.forEach((n, i) => {
      // Lancer l'animation juste avant la note
      if (!L.started[i] && t >= n.time - 0.32) {
        L.started[i] = true;
        dojo3d().startMove(n, n.end - n.time);
        hud.move.textContent = n.move.name;
        hud.move.classList.remove('is-on'); void hud.move.offsetWidth; hud.move.classList.add('is-on');
      }
      // Pilote automatique (banc de test)
      if (autoplay && !L.results[i] && t >= n.time) settle(i, autoplay === 'perfect' ? 'perfect' : 'miss');
      // Trop tard
      if (!L.results[i] && t > n.time + ch.windows.ok) settle(i, 'miss');
    });
    // Fin d'une note tenue jusqu'au bout
    if (L.holding && t >= ch.notes[L.holding.i].end) { audio.judge('perfect'); L.holding = null; }

    draw(t);
    const js = L.results.filter(Boolean) as Judgement[];
    hud.score.textContent = Math.round(L.score).toLocaleString('fr-FR');
    hud.acc.textContent = `${(accuracy(js) * 100).toFixed(2).replace('.', ',')} %`;
    hud.combo.textContent = L.combo > 1 ? `${L.combo}×` : '';
    hud.progress.style.width = `${Math.min(100, Math.max(0, (t / ch.duration) * 100))}%`;

    if (!L.ended && L.results.every(Boolean) && t > ch.notes.at(-1)!.end + 0.6) { L.ended = true; setTimeout(endLesson, 900); }
    raf = requestAnimationFrame(loop);
  }

  /* ---------- Dessin des notes (canvas) ---------- */

  let W = 0, H = 0, dpr = 1;
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  new ResizeObserver(() => { if (live) resize(); }).observe(canvas);
  const noteRadius = (n: Note) => live!.chart.radius * Math.min(W, H) * (n.kind === 'finisher' ? 1.3 : 1);

  function draw(t: number) {
    const L = live!;
    const ch = L.chart;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const [col, dark] = COLORS[L.id];
    const visible = ch.notes.filter((n) => t >= n.time - ch.approach && (!L.results[n.i] || (L.holding?.i === n.i)) && t <= n.end + ch.windows.ok);

    // Points de liaison vers la note suivante
    for (const n of visible) {
      const next = ch.notes[n.i + 1];
      if (!next || L.results[n.i] || t < next.time - ch.approach * 1.4) continue;
      const a = { x: n.x * W, y: n.y * H }, b = { x: next.x * W, y: next.y * H };
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const r = noteRadius(n);
      const steps = Math.floor((dist - 2 * r) / 22);
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      for (let s = 1; s < steps; s++) {
        const f = (r + s * 22) / dist;
        const appear = Math.min(1, (t - (next.time - ch.approach * 1.4)) / 0.25);
        ctx.globalAlpha = appear * 0.7;
        ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, 2.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Notes, de la plus lointaine à la plus proche
    for (const n of [...visible].reverse()) {
      const x = n.x * W, y = n.y * H, r = noteRadius(n);
      const k = Math.min(1, Math.max(0, (t - (n.time - ch.approach)) / ch.approach));
      const alpha = Math.min(1, k / 0.3);
      ctx.globalAlpha = alpha;
      const holdingThis = L.holding?.i === n.i;
      const c1 = n.kind === 'finisher' ? '#ffd34d' : col, c2 = n.kind === 'finisher' ? '#8a5a00' : dark;
      // Halo
      const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 1.8);
      glow.addColorStop(0, c1 + '66'); glow.addColorStop(1, c1 + '00');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, Math.PI * 2); ctx.fill();
      // Corps
      const body = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      body.addColorStop(0, c1); body.addColorStop(1, c2);
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = Math.max(3, r * 0.09); ctx.strokeStyle = '#fff'; ctx.stroke();
      // Flèche et numéro
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(r * 0.95)}px "Barlow Condensed", Arial Narrow, sans-serif`;
      ctx.fillText(KEY_GLYPH[n.key], x, y + r * 0.04);
      ctx.font = `700 ${Math.round(r * 0.34)}px "Barlow Condensed", Arial Narrow, sans-serif`;
      ctx.fillText(String(n.combo), x + r * 0.62, y - r * 0.62);
      if (n.kind === 'finisher') { ctx.font = `800 ${Math.round(r * 0.3)}px "Barlow Condensed", sans-serif`; ctx.fillStyle = '#ffd34d'; ctx.fillText('FINISHER', x, y + r * 1.35); }
      // Note tenue : arc de progression
      if (n.kind === 'hold') {
        const p = holdingThis ? Math.min(1, (t - n.time) / (n.end - n.time)) : 0;
        ctx.lineWidth = r * 0.16; ctx.strokeStyle = 'rgba(255,255,255,.25)';
        ctx.beginPath(); ctx.arc(x, y, r * 1.22, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 1.22, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
        ctx.font = `700 ${Math.round(r * 0.3)}px "Barlow Condensed", sans-serif`; ctx.fillStyle = '#fff';
        ctx.fillText(holdingThis ? 'TIENS !' : 'MAINTIENS', x, y + r * 1.6);
      }
      // Anneau d'approche : se referme pile au bon moment
      if (!L.results[n.i]) {
        const ar = r * (1 + 2.4 * (1 - k));
        ctx.lineWidth = Math.max(2.5, r * 0.07); ctx.strokeStyle = c1;
        ctx.beginPath(); ctx.arc(x, y, ar, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Éclats et textes de jugement
    L.pops = L.pops.filter((p) => t - p.t < 0.6);
    for (const p of L.pops) {
      const f = (t - p.t) / 0.6;
      const x = p.x * W, y = p.y * H, r = ch.radius * Math.min(W, H);
      if (p.j !== 'miss') {
        ctx.globalAlpha = Math.max(0, 1 - f * 2.2);
        ctx.strokeStyle = JUDGE_TXT[p.j][1]; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(x, y, r * (1 + f * 1.4), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = Math.max(0, 1 - f);
      ctx.fillStyle = JUDGE_TXT[p.j][1];
      ctx.font = `800 ${Math.round(r * 0.55)}px "Barlow Condensed", Arial Narrow, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(p.j === 'miss' ? '✕ RATÉ' : JUDGE_TXT[p.j][0], x, y - r * 1.25 - f * 22);
      ctx.globalAlpha = 1;
    }
  }

  /* ---------- Fin du cours ---------- */

  function endLesson(abandoned = false) {
    const L = live;
    if (!L) return;
    cancelAnimationFrame(raf);
    audio.stop(abandoned ? 0.2 : 1.2);
    const js = L.results.map((r) => r ?? 'miss');
    const acc = accuracy(js);
    const misses = js.filter((j) => j === 'miss').length;
    const s = host.state();
    const before = s.martial[L.id].level;
    const { passed } = abandoned ? { passed: false } : finishLesson(s, L.id, acc);
    const c = COMBAT.find((x) => x.id === L.id)!;
    const grade = abandoned ? 'D' : gradeLetter(acc, misses);
    dojo3d().endLesson(passed);
    ctx.clearRect(0, 0, W, H);
    live = null;
    box.classList.remove('is-lesson');
    setTimeout(() => {
      lesson.hidden = true; result.hidden = false;
      const counts = (['perfect', 'good', 'ok', 'miss'] as Judgement[]).map((j) => `<li><span style="color:${JUDGE_TXT[j][1]}">${JUDGE_TXT[j][0]}</span><strong>${js.filter((x) => x === j).length}</strong></li>`).join('');
      const belt = L.id === 'bjj' && passed ? `<i class="dojo-belt" style="background:#${BELTS[s.martial.bjj.level].toString(16).padStart(6, '0')}"></i>` : '';
      result.innerHTML = `
        <div class="res-grade" data-grade="${grade}">${grade}</div>
        <div class="res-body">
          <p class="eyebrow">${c.name} · ${abandoned ? 'abandon' : `${(acc * 100).toFixed(2).replace('.', ',')} % · combo max ${L.maxCombo}`}</p>
          <h3>${passed ? `${belt}${levelName(s, c.id)} !` : abandoned ? 'Cours abandonné' : 'Cours raté'}</h3>
          <p>${passed ? pick(QUOTES_PASS) : pick(QUOTES_FAIL)}${!passed && !abandoned ? ` (il fallait ${Math.round(PASS_RATIO * 100)} %)` : ''}</p>
          <ul class="res-counts">${counts}</ul>
          <div class="game-actions">
            ${s.martial[c.id].level < MAX_LEVEL ? `<button type="button" class="btn btn-primary" data-dojo-start="${c.id}" ${s.money < lessonCost(s, c.id) ? 'disabled' : ''}>${passed ? 'Cours suivant' : 'Réessayer'} · ${lessonCost(s, c.id)} €</button>` : ''}
            <button type="button" class="btn btn-ghost" data-dojo-menu-back>Autres cours</button>
            <button type="button" class="btn btn-ghost" data-dojo-exit>Retour au fumoir</button>
          </div>
        </div>`;
      void before;
      $('[data-dojo-money]').textContent = `${Math.floor(s.money)} €`;
    }, abandoned ? 300 : 2400);
    host.save();
    host.refresh();
  }

  /* ---------- Entrées ---------- */

  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const start = t.closest<HTMLButtonElement>('[data-dojo-start]');
    if (start && !start.disabled) return startLesson(start.dataset.dojoStart as CombatId);
    if (t.closest('[data-dojo-exit]')) return hide();
    if (t.closest('[data-dojo-menu-back]')) return showMenu();
    if (t.closest('[data-dojo-mute]')) { audio.setMuted(!audio.muted); syncMute(); }
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!live) return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    press(`p${e.pointerId}`, null, e.clientX - r.left, e.clientY - r.top);
  });
  addEventListener('pointerup', (e) => release(`p${e.pointerId}`));
  addEventListener('pointercancel', (e) => release(`p${e.pointerId}`));
  addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); if (live) endLesson(true); else hide(); return; }
    const k = keyFromCode(e.code);
    if (k) { e.preventDefault(); if (!e.repeat) press(e.code, k); }
  });
  addEventListener('keyup', (e) => { if (open) release(e.code); });

  return {
    open: show,
    close: () => { if (live) endLesson(true); setTimeout(hide, 400); },
    isOpen: () => open,
    /** Banc de test : joue tout seul (parfait ou raté), ou rend la main. */
    setAutoplay(mode: 'perfect' | 'miss' | null) { autoplay = mode; },
    get playing() { return !!live; },
  };
}
