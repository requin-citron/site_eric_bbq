// L'écran du dojo : choix du cours, cours façon jeu de rythme (notes qui approchent, combo, précision),
// cinématique et résultats. 3D : dojo.ts · règles : dojo-lessons.ts · son : dojo-audio.ts
import { BOSSES, COMBAT, MAX_FIGHT_POWER, MAX_LEVEL, PASS_RATIO, fighterLevel, fightPower, fightSetup, finishLesson, lessonCost, levelName, payLesson, resolveFight, type CombatId, type State } from './game';
import { PLAYFIELD, SCORE, accuracy, gradeLetter, judge, keyFromCode, makeChart, type Chart, type Judgement, type Key, type Note } from './dojo-lessons';
import { DojoAudio } from './dojo-audio';
import { BELTS, BOSS_LOOKS } from './dojo';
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
  fight: { required: number; thief: string; boss?: number } | null; // combat contre un voleur (sinon : cours au dojo)
}

export function setupDojo(host: DojoHost) {
  let vsOn = false; // écran VS affiché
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

  let fighting = false;
  /** L'arène active : le dojo pour les cours, la place des fêtes pour les combats contre les voleurs. */
  const dojo3d = () => (fighting ? host.scene.brawl! : host.scene.dojo!);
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
    fighting = false;
    $('[data-dojo-title]').textContent = 'Dojo du Cochon Fumé';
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
      fighting = false;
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
      holding: null, combo: 0, maxCombo: 0, score: 0, pops: [], lastMove: -1, ended: false, fight: null,
    };
    const d = dojo3d();
    d.setDiscipline(id, s.martial[id].level);
    d.onSfx = (k) => audio.sfx(k);
    d.onFlash = () => { hud.flash.classList.remove('is-on'); void hud.flash.offsetWidth; hud.flash.classList.add('is-on'); };
    menu.hidden = true; result.hidden = true;
    audio.warm();
    const c = COMBAT.find((x) => x.id === id)!;
    versus(
      'lesson',
      meSide(s, `Leçon ${s.martial[id].level + 1}`),
      { tag: 'Partenaire', name: c.name, sub: `${levelName(s, id)} → ${c.levels[s.martial[id].level + 1]} · ${Math.round(PASS_RATIO * 100)} % pour valider` },
      'HAJIME !',
      () => {
        d.beginLesson(chart);
        lesson.hidden = false;
        box.classList.add('is-lesson');
        hud.move.textContent = '';
        resize();
        audio.start(chart.bpm);
        host.refresh();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(loop);
      },
    );
    host.refresh();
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
      const r = noteRadius(n) * 1.3;
      const sp = toScreen(n);
      if (Math.hypot(px - sp.x, py - sp.y) > r) return;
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
  // Aire de jeu (4:3, ou 3:4 en portrait) placée entre les bandes cinéma
  const pf = { x: 0, y: 0, w: 0, h: 0, portrait: false };
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const top = H * 0.11 + 8, bottom = H * 0.11 + 8;
    const availW = W - 24, availH = H - top - bottom;
    pf.portrait = availH > availW;
    const ar = pf.portrait ? 1 / PLAYFIELD.aspect : PLAYFIELD.aspect; // largeur / hauteur
    pf.h = Math.min(availH, availW / ar); pf.w = pf.h * ar;
    pf.x = (W - pf.w) / 2; pf.y = top + (availH - pf.h) / 2;
  }
  new ResizeObserver(() => { if (live) resize(); }).observe(canvas);
  /** Position écran d'une note. En portrait, l'aire est tournée d'un quart de tour (les distances sont conservées). */
  const toScreen = (n: { x: number; y: number }) => pf.portrait
    ? { x: pf.x + n.y * pf.w, y: pf.y + n.x * pf.h }
    : { x: pf.x + n.x * pf.w, y: pf.y + n.y * pf.h };
  /** Unité de distance : la hauteur de l'aire en paysage, sa largeur en portrait. */
  const unit = () => (pf.portrait ? pf.w : pf.h);
  const noteRadius = (n: Note) => live!.chart.radius * unit() * (n.kind === 'finisher' ? 1.18 : 1);

  /** Flèche vectorielle centrée, orientée selon la touche. */
  function arrow(x: number, y: number, size: number, key: Key) {
    const rot = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[key];
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.17;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.42); ctx.lineTo(0, -size * 0.36);
    ctx.moveTo(-size * 0.32, -size * 0.06); ctx.lineTo(0, -size * 0.4); ctx.lineTo(size * 0.32, -size * 0.06);
    ctx.stroke();
    ctx.restore();
  }
  const circle = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); };
  const ease = (t: number) => 1 - (1 - t) ** 3;

  function draw(t: number) {
    const L = live!;
    const ch = L.chart;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const [col, dark] = COLORS[L.id];
    const visible = ch.notes.filter((n) => t >= n.time - ch.approach && (!L.results[n.i] || L.holding?.i === n.i) && t <= n.end + ch.windows.ok);
    const current = visible.find((n) => !L.results[n.i] || L.holding?.i === n.i);

    // Points de liaison : de petits chevrons qui mènent vers la note suivante
    for (const n of visible) {
      const next = ch.notes[n.i + 1];
      if (!next || t < next.time - ch.approach) continue;
      const a = toScreen(n), b2 = toScreen(next);
      const dist = Math.hypot(b2.x - a.x, b2.y - a.y);
      const r1 = noteRadius(n) * 1.15, r2 = noteRadius(next) * 1.15;
      const ang = Math.atan2(b2.y - a.y, b2.x - a.x);
      const span = dist - r1 - r2;
      if (span < 20) continue;
      const steps = Math.floor(span / 26);
      const appear = Math.min(1, (t - (next.time - ch.approach)) / 0.3);
      for (let k = 1; k <= steps; k++) {
        const f = (r1 + (k * span) / (steps + 1)) / dist;
        const px = a.x + (b2.x - a.x) * f, py = a.y + (b2.y - a.y) * f;
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
        ctx.globalAlpha = appear * 0.55;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-3, -4); ctx.lineTo(2, 0); ctx.lineTo(-3, 4); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    // Notes : la plus proche est dessinée en dernier (au-dessus), les suivantes sont estompées
    for (const n of [...visible].reverse()) {
      const { x, y } = toScreen(n);
      const r = noteRadius(n);
      const k = Math.min(1, Math.max(0, (t - (n.time - ch.approach)) / ch.approach)); // 0 → 1 à l'instant de frappe
      const fade = ease(Math.min(1, k / 0.25));
      const isCurrent = n === current;
      const holdingThis = L.holding?.i === n.i;
      const finisher = n.kind === 'finisher';
      const c1 = finisher ? '#ffc93d' : col, c2 = finisher ? '#7a4d00' : dark;
      const scale = 0.92 + 0.08 * fade + (holdingThis ? Math.sin(t * 18) * 0.02 : 0);
      const rr = r * scale;
      ctx.globalAlpha = fade * (isCurrent ? 1 : 0.72);

      // Ombre portée douce + corps en dégradé
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = rr * 0.35; ctx.shadowOffsetY = rr * 0.08;
      const body = ctx.createLinearGradient(x, y - rr, x, y + rr);
      body.addColorStop(0, c1); body.addColorStop(1, c2);
      ctx.fillStyle = body; circle(x, y, rr); ctx.fill();
      ctx.restore();
      // Double contour net
      ctx.lineWidth = Math.max(2.5, rr * 0.085); ctx.strokeStyle = '#fff'; circle(x, y, rr - ctx.lineWidth / 2); ctx.stroke();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.35)'; circle(x, y, rr * 0.74); ctx.stroke();
      // Reflet
      const gloss = ctx.createRadialGradient(x - rr * 0.35, y - rr * 0.45, 0, x - rr * 0.35, y - rr * 0.45, rr * 0.8);
      gloss.addColorStop(0, 'rgba(255,255,255,.28)'); gloss.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gloss; circle(x, y, rr * 0.9); ctx.fill();
      // Flèche
      ctx.strokeStyle = '#fff';
      arrow(x, y, rr * 0.95, n.key);

      // Note tenue : anneau de progression
      if (n.kind === 'hold') {
        const p = holdingThis ? Math.min(1, (t - n.time) / (n.end - n.time)) : 0;
        const hr = rr * 1.2;
        ctx.lineWidth = rr * 0.12; ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255,255,255,.18)'; circle(x, y, hr); ctx.stroke();
        if (p > 0) { ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, hr, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke(); }
        label(holdingThis ? 'TIENS' : 'MAINTIENS', x, y + hr + rr * 0.42, rr * 0.3, '#fff');
      }
      if (finisher) label('FINISHER', x, y + rr * 1.42, rr * 0.3, '#ffc93d');

      // Anneau d'approche : fin, il se referme pile sur le bord du cercle au bon moment
      if (!L.results[n.i]) {
        const ar = rr * (1 + 2.1 * (1 - k));
        ctx.globalAlpha = fade * (isCurrent ? 0.95 : 0.5);
        ctx.lineWidth = Math.max(2, rr * 0.06); ctx.strokeStyle = c1;
        circle(x, y, ar); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Validation : l'anneau s'élargit et s'efface ; le texte apparaît sous le cercle
    L.pops = L.pops.filter((p) => t - p.t < 0.55);
    for (const p of L.pops) {
      const f = (t - p.t) / 0.55;
      const { x, y } = toScreen(p);
      const r = ch.radius * unit();
      const [txt, color] = JUDGE_TXT[p.j];
      if (p.j !== 'miss') {
        ctx.globalAlpha = Math.max(0, 1 - f * 1.8);
        ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, r * 0.08) * (1 - f);
        circle(x, y, r * (1 + ease(f) * 0.6)); ctx.stroke();
      } else {
        ctx.globalAlpha = Math.max(0, 1 - f);
        ctx.strokeStyle = color; ctx.lineWidth = r * 0.12; ctx.lineCap = 'round';
        const s2 = r * 0.4;
        ctx.beginPath(); ctx.moveTo(x - s2, y - s2); ctx.lineTo(x + s2, y + s2); ctx.moveTo(x + s2, y - s2); ctx.lineTo(x - s2, y + s2); ctx.stroke();
      }
      ctx.globalAlpha = Math.max(0, 1 - f);
      label(txt, x, y + r * 1.35 + f * 10, r * 0.36, color);
      ctx.globalAlpha = 1;
    }
  }

  function label(text: string, x: number, y: number, size: number, color: string) {
    ctx.font = `800 ${Math.round(Math.max(11, size))}px "Barlow Condensed", Arial Narrow, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  /* ---------- Fin du cours ---------- */

  /* ---------- Combat contre un voleur, sur la place ---------- */

  function startFight() {
    const s = host.state();
    const t = s.thief;
    if (!t || live) return;
    const setup = fightSetup(s);
    const id = setup.style;
    const chart = makeChart(id, setup.chartLevel, Math.random, setup.notes);
    open = true; fighting = true;
    $('[data-dojo-title]').textContent = 'Bagarre sur la place';
    $('[data-dojo-money]').textContent = '';
    prevSpeed = host.pause();
    live = {
      chart, id, results: chart.notes.map(() => null), started: chart.notes.map(() => false), hit: chart.notes.map(() => -1),
      holding: null, combo: 0, maxCombo: 0, score: 0, pops: [], lastMove: -1, ended: false,
      fight: { required: setup.required, thief: t.name, boss: t.boss },
    };
    audio.warm(); // geste du joueur : on peut jouer les bruitages de l'écran VS
    vsOn = true; // la musique de bagarre attend la fin de l'écran VS (téléportation comprise)
    teleport(() => {
      host.scene.setMode('brawl');
      const d = dojo3d();
      d.setOpponent('thief', t.boss ? BOSS_LOOKS[t.boss] : null);
      d.setDiscipline(id, s.martial[id].unlocked ? s.martial[id].level : 0);
      d.onSfx = (k) => audio.sfx(k);
      d.onFlash = () => { hud.flash.classList.remove('is-on'); void hud.flash.offsetWidth; hud.flash.classList.add('is-on'); };
      const pct = Math.round(setup.required * 100);
      versus(
        t.boss ? String(t.boss) : 'thief',
        meSide(s),
        t.boss
          ? { tag: 'Boss', name: t.name, sub: `${BOSSES[t.boss].subtitle.split(' · ')[0]} · précision exigée ${pct} %` }
          : { tag: 'Voleur', name: t.name, sub: `Niveau ${t.level} · précision exigée ${pct} %` },
        'BAGARRE !',
        () => go(d),
      );
    });

    const go = (d: ReturnType<typeof dojo3d>) => {
      d.beginLesson(chart);
      host.root.classList.add('is-dojo');
      box.hidden = false;
      menu.hidden = true; result.hidden = true; lesson.hidden = false;
      box.classList.add('is-lesson');
      const power = fighterLevel(s) < 0 ? 'à mains nues' : `puissance ${String(fightPower(s)).replace('.', ',')} / ${String(MAX_FIGHT_POWER).replace(".", ",")}`;
      hud.title.innerHTML = t.boss
        ? `<span class="is-boss">${BOSSES[t.boss].subtitle}</span><strong>${t.name}</strong><em>Série de ${s.streak} · il faut ${Math.round(setup.required * 100)} % de précision · ${power}</em>`
        : `<span>Bagarre ! · ${power}</span><strong>${t.name}</strong><em>Niveau ${t.level}${s.streak ? ` · série de ${s.streak}` : ''} · il faut ${Math.round(setup.required * 100)} % de précision pour le mettre KO</em>`;
      // L'écran VS a déjà tout présenté : pas de carton titre
      hud.move.textContent = '';
      resize();
      audio.start(chart.bpm, false); // pas de musique générée : la musique de bagarre (ambiance) la remplace
      host.refresh();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    };
  }

  interface VsSide { tag: string; name: string; sub: string }
  /**
   * Écran « VS » avant chaque combat (cours du dojo, voleur, boss) : deux bandeaux en biais avec les
   * portraits 3D, un grand « VS », puis « PRÊT ? » et « BAGARRE ! » (ou « HAJIME ! » au dojo). ~3,7 s, puis `then()`.
   */
  function versus(theme: string, left: VsSide, right: VsSide, goWord: string, then: () => void) {
    const vs = $('[data-vs]');
    const d = dojo3d();
    const r = host.scene.renderer;
    $<HTMLImageElement>('[data-vs-img="l"]').src = d.portrait(r, 'player');
    $<HTMLImageElement>('[data-vs-img="r"]').src = d.portrait(r, 'partner');
    for (const [k, side] of [['l', left], ['r', right]] as const) {
      $(`.vs-${k} .vs-tag`).textContent = side.tag;
      $(`[data-vs-name="${k}"]`).textContent = side.name;
      $(`[data-vs-sub="${k}"]`).textContent = side.sub;
    }
    vs.dataset.boss = theme;
    const go = $('[data-vs-go]');
    go.textContent = '';
    vs.hidden = false;
    vs.classList.remove('is-on', 'is-out'); void vs.offsetWidth; vs.classList.add('is-on');
    vsOn = true;
    host.root.dispatchEvent(new CustomEvent('game:vs')); // la musique de présentation (ambiance)
    audio.sfx('whoosh');
    setTimeout(() => { audio.sfx('heavy'); audio.sfx('slam'); }, 650);      // le « VS » claque
    setTimeout(() => { go.textContent = 'PRÊT ?'; go.className = 'vs-go is-ready'; }, 1900);
    setTimeout(() => { go.textContent = goWord; go.className = 'vs-go is-go'; audio.sfx('gong'); }, 2800);
    setTimeout(() => { vs.classList.add('is-out'); }, 3400);
    setTimeout(() => { vs.hidden = true; vs.classList.remove('is-on', 'is-out'); vsOn = false; then(); }, 3750);
  }

  /** Bandeau de gauche : toi, avec ta puissance de combat. */
  const meSide = (s: State, tag = 'Challenger'): VsSide => ({
    tag, name: 'Le roi du barbecue',
    sub: `${fighterLevel(s) < 0 ? 'À mains nues' : `Puissance ${String(fightPower(s)).replace('.', ',')}`}${s.streak ? ` · série de ${s.streak}` : ''}`,
  });

  function endFight(L: Live, abandoned: boolean, acc: number, grade: string) {
    const s = host.state();
    const { won, bounty, label } = resolveFight(s, abandoned ? 0 : acc);
    dojo3d().endLesson(won, false);
    setTimeout(() => {
      lesson.hidden = true; result.hidden = false;
      result.innerHTML = `
        <div class="res-grade" data-grade="${won ? grade : 'D'}">${won ? grade : 'D'}</div>
        <div class="res-body">
          <p class="eyebrow">${L.fight!.thief} · ${(acc * 100).toFixed(2).replace('.', ',')} % (il fallait ${Math.round(L.fight!.required * 100)} %)</p>
          <h3>${won ? 'KO ! Le voleur est à terre' : abandoned ? 'Tu as lâché l’affaire' : 'Il s’échappe…'}</h3>
          <p>${won ? `La mairie te verse une récompense de <strong>${bounty} €</strong>. Ta réputation grimpe : le roi du barbecue protège son stand.` : `Il file avec ${label}. Entraîne-toi au dojo pour le prochain.`}</p>
          <p class="res-streak">${won ? `🔥 Série : <strong>${s.streak}</strong> victoire${s.streak > 1 ? 's' : ''} d’affilée${s.nukeReady ? ' · <strong>☢ La bombe est prête !</strong>' : ''}` : 'Série remise à zéro.'}</p>
          <div class="game-actions"><button type="button" class="btn btn-primary" data-dojo-exit>Retour au fumoir</button></div>
        </div>`;
    }, abandoned ? 300 : 2200);
    host.save();
    host.refresh();
  }

  function endLesson(abandoned = false) {
    const L = live;
    if (!L) return;
    if (L.fight) {
      cancelAnimationFrame(raf);
      audio.stop(abandoned ? 0.2 : 1.2);
      const js = L.results.map((r) => r ?? 'miss');
      const acc = abandoned ? 0 : accuracy(js);
      ctx.clearRect(0, 0, W, H);
      live = null;
      box.classList.remove('is-lesson');
      endFight(L, abandoned, acc, gradeLetter(acc, js.filter((j) => j === 'miss').length));
      return;
    }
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
    /** Son coupé ou non (partagé par tout le jeu : dojo, chamboule-tout, bombe). */
    isMuted: () => audio.muted,
    /** Musique de fond du combat en cours : celle du boss final (U.R.S.S.A.F.), celle des autres combats, ou rien. */
    // (pas pendant l'écran VS, qui a sa propre petite musique)
    /** Un cours est en train de se jouer (sa musique rythmée tourne) : la musique de fond du dojo se tait. */
    inLesson: () => !!live && !live.fight,
    fightTrack: (): 'boss' | 'fight' | null => (live?.fight && !vsOn ? (live.fight.boss === 10 ? 'boss' : 'fight') : null),
    setMuted: (m: boolean) => { audio.setMuted(m); syncMute(); },
    /** Affronter le voleur en cours avec la discipline choisie. */
    fight: startFight,
    close: () => { if (live) endLesson(true); setTimeout(hide, 400); },
    isOpen: () => open,
    /** Banc de test : joue tout seul (parfait ou raté), ou rend la main. */
    setAutoplay(mode: 'perfect' | 'miss' | null) { autoplay = mode; },
    get playing() { return !!live; },
  };
}
