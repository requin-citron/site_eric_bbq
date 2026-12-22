// L'écran du dojo : choix du cours, QTE, résultat. La 3D est dans dojo.ts, les règles dans dojo-lessons.ts.
import { COMBAT, MAX_LEVEL, PASS_RATIO, fightPower, finishLesson, lessonCost, levelName, payLesson, type CombatId, type State } from './game';
import { KEYS, KEY_GLYPH, grade, keyFromCode, makeLesson, type Key, type Prompt } from './dojo-lessons';
import type { SmokerScene } from './scene';

export interface DojoHost {
  root: HTMLElement;
  scene: SmokerScene;
  state(): State;
  /** Met le jeu en pause et renvoie la vitesse d'avant. */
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

export function setupDojo(host: DojoHost) {
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => host.root.querySelector<T>(sel)!;
  const box = $('[data-dojo]');
  const menu = $('[data-dojo-menu]');
  const qte = $('[data-dojo-qte]');
  const result = $('[data-dojo-result]');
  const flash = $('[data-tp]');
  const moveEl = $('[data-qte-move]');
  const keyEl = $('[data-qte-key]');
  const fbEl = $('[data-qte-feedback]');
  const dotsEl = $('[data-qte-dots]');

  let open = false;
  let prevSpeed = 0;
  let phase: 'menu' | 'countdown' | 'prompt' | 'gap' | 'result' = 'menu';
  let lesson: { id: CombatId; prompts: Prompt[]; i: number; hits: boolean[]; start: number } | null = null;
  let raf = 0;

  /* ---------- Téléportation ---------- */

  function teleport(then: () => void) {
    flash.classList.remove('is-on');
    void flash.offsetWidth; // relance l'animation
    flash.classList.add('is-on');
    setTimeout(then, 280); // on change de décor au plus blanc du flash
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
    if (!open || phase === 'countdown' || phase === 'prompt' || phase === 'gap') return;
    teleport(() => {
      open = false;
      host.scene.setMode('square');
      host.root.classList.remove('is-dojo');
      box.hidden = true;
      host.resume(prevSpeed);
      host.refresh();
    });
  }

  /* ---------- Menu des cours ---------- */

  function showMenu() {
    phase = 'menu';
    qte.hidden = true; result.hidden = true; menu.hidden = false;
    const s = host.state();
    menu.innerHTML = `
      <p class="dojo-intro">Le sensei t’attend sur le tatami. Un cours réussi (${Math.round(PASS_RATIO * 100)} % des techniques) fait monter d’un niveau. Puissance de combat : <strong>${fightPower(s)}</strong>.</p>
      <div class="dojo-cards">${COMBAT.map((c) => {
        const m = s.martial[c.id];
        if (!m.unlocked) return `<article class="dojo-card is-locked"><h3>${c.name}</h3><p>Pas encore inscrit. Débloque-le dans l’arbre « Voie du combattant ».</p></article>`;
        const max = m.level >= MAX_LEVEL;
        const cost = lessonCost(s, c.id);
        return `<article class="dojo-card">
          <h3>${c.name}</h3>
          <p class="dojo-level">${levelName(s, c.id)}</p>
          <p class="dojo-pips" aria-label="Niveau ${m.level} sur ${MAX_LEVEL}">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < m.level ? 'on' : ''}"></i>`).join('')}</p>
          ${max ? '<p class="dojo-max">Maîtrisé</p>' : `<button type="button" class="btn btn-primary btn-sm" data-dojo-start="${c.id}" ${s.money < cost ? 'disabled' : ''}>Prendre un cours · ${cost} €</button>`}
        </article>`;
      }).join('')}</div>`;
    set('[data-dojo-money]', `${Math.floor(s.money)} €`);
  }

  const set = (sel: string, text: string) => { const el = host.root.querySelector(sel); if (el) el.textContent = text; };

  /* ---------- Le cours (QTE) ---------- */

  function startLesson(id: CombatId) {
    const s = host.state();
    if (!payLesson(s, id)) return;
    host.scene.dojo?.setDiscipline(id, s.martial[id].level);
    lesson = { id, prompts: makeLesson(id, s.martial[id].level), i: 0, hits: [], start: 0 };
    menu.hidden = true; result.hidden = true; qte.hidden = false;
    dotsEl.innerHTML = lesson.prompts.map(() => '<i></i>').join('');
    moveEl.textContent = '';
    keyEl.textContent = '';
    keyEl.style.setProperty('--p', '1');
    phase = 'countdown';
    const steps = ['3', '2', '1', 'Hajime !'];
    steps.forEach((t, k) => setTimeout(() => { if (lesson) feedback(t, 'count'); }, k * 450));
    setTimeout(nextPrompt, steps.length * 450);
    set('[data-dojo-money]', `${Math.floor(s.money)} €`);
    host.refresh();
  }

  function nextPrompt() {
    if (!lesson) return;
    if (lesson.i >= lesson.prompts.length) return endLesson();
    const p = lesson.prompts[lesson.i];
    moveEl.textContent = p.move.name;
    keyEl.textContent = KEY_GLYPH[p.key];
    keyEl.dataset.key = p.key;
    feedback('', '');
    lesson.start = performance.now();
    phase = 'prompt';
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    if (!lesson || phase !== 'prompt') return;
    const p = lesson.prompts[lesson.i];
    const elapsed = (now - lesson.start) / 1000;
    keyEl.style.setProperty('--p', String(Math.max(0, 1 - elapsed / p.window)));
    if (elapsed > p.window) { resolve(false, 'Trop tard !'); return; }
    raf = requestAnimationFrame(tick);
  }

  function press(key: Key) {
    if (!lesson || phase !== 'prompt') return;
    const p = lesson.prompts[lesson.i];
    const g = grade((performance.now() - lesson.start) / 1000, p.window);
    if (key !== p.key) resolve(false, 'Raté !');
    else resolve(g !== 'miss', g === 'perfect' ? 'Parfait !' : g === 'good' ? 'Bien !' : 'Trop tard !');
  }

  function resolve(ok: boolean, text: string) {
    if (!lesson) return;
    phase = 'gap';
    cancelAnimationFrame(raf);
    const p = lesson.prompts[lesson.i];
    lesson.hits.push(ok);
    (dotsEl.children[lesson.i] as HTMLElement).className = ok ? 'ok' : 'ko';
    feedback(text, ok ? 'ok' : 'ko');
    host.scene.dojo?.playMove(p.move.anim, p.move.reaction, ok);
    lesson.i += 1;
    setTimeout(nextPrompt, ok && p.move.reaction !== 'hit' ? 1300 : 850);
  }

  function feedback(text: string, tone: string) {
    fbEl.textContent = text;
    fbEl.dataset.tone = tone;
    fbEl.classList.remove('pop'); void fbEl.offsetWidth; fbEl.classList.add('pop');
  }

  function endLesson() {
    if (!lesson) return;
    const s = host.state();
    const ok = lesson.hits.filter(Boolean).length;
    const total = lesson.prompts.length;
    const { passed } = finishLesson(s, lesson.id, ok / total);
    const c = COMBAT.find((x) => x.id === lesson!.id)!;
    phase = 'result';
    qte.hidden = true; result.hidden = false;
    result.innerHTML = `
      <p class="eyebrow">${c.name} · ${ok}/${total} techniques</p>
      <h3>${passed ? levelName(s, c.id) + ' !' : 'Cours raté'}</h3>
      <p>${passed ? pick(QUOTES_PASS) : pick(QUOTES_FAIL)}</p>
      <div class="game-actions">
        ${s.martial[c.id].level < MAX_LEVEL ? `<button type="button" class="btn btn-primary" data-dojo-start="${c.id}" ${s.money < lessonCost(s, c.id) ? 'disabled' : ''}>${passed ? 'Cours suivant' : 'Réessayer'} · ${lessonCost(s, c.id)} €</button>` : ''}
        <button type="button" class="btn btn-ghost" data-dojo-menu-back>Autres cours</button>
        <button type="button" class="btn btn-ghost" data-dojo-exit>Retour au fumoir</button>
      </div>`;
    lesson = null;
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
    const pad = t.closest<HTMLElement>('[data-pad]');
    if (pad) press(pad.dataset.pad as Key);
  });
  // Pavé tactile : on réagit dès l'appui pour ne pas perdre de temps
  box.addEventListener('pointerdown', (e) => {
    const pad = (e.target as HTMLElement).closest<HTMLElement>('[data-pad]');
    if (pad && e.pointerType !== 'mouse') { e.preventDefault(); press(pad.dataset.pad as Key); }
  });
  addEventListener('keydown', (e) => {
    if (!open) return;
    const k = keyFromCode(e.code);
    if (k) { e.preventDefault(); press(k); return; }
    if (e.key === 'Escape') hide();
  });

  // Le pavé suit l'ordre des touches
  $('[data-qte-pad]').innerHTML = KEYS.map((k) => `<button type="button" data-pad="${k}" aria-label="${k}">${KEY_GLYPH[k]}</button>`).join('');

  return {
    open: show,
    close: hide,
    isOpen: () => open,
    /** Pour le banc de test : réussit (ou rate) la technique en cours. */
    autoPress(success = true) {
      if (!lesson || phase !== 'prompt') return false;
      const p = lesson.prompts[lesson.i];
      press(success ? p.key : KEYS[(KEYS.indexOf(p.key) + 1) % KEYS.length]);
      return true;
    },
  };
}
