// Low & Slow Tycoon : boucle de jeu et interface HTML.
import {
  BRANCHES, BURN, cookFill, LOG_PACKS, PRODUCTS, PRODUCT_IDS, UPGRADES, ZONE,
  addLog, buyLogs, buyMeat, buyUpgrade, canServe, clockLabel, isPrep, isSellable, SMOKE_UNTIL, smokeColor, smokeOf, tookNoSmoke, createState, dayOf, isOpen, loadMeat, nodeState, pullMeat,
  qualityOf, serve, setVent, slotCount, stars, statusOf, step, toggleLid,
  type MeatStatus, type ProductId, type State, type UpgradeId,
} from './game';
import { SmokerScene, type Pick } from './scene';
import { setupDojo } from './dojo-ui';
import { setupTutorial } from './tutorial';
import { setupFair } from './fair-ui';
import { Ambience, sizzleHeat, type FairLine } from './ambience';
import { getBackground, getVolume, setBackground, setVolume } from './volume';
import { BOSSES, BOSS_POWER_BONUS, COMBAT, INSTA, buyInsta, callThief, canCallThief, fightSetup, MAX_FIGHT_POWER, NUKE_STREAK, STREAK_REWARDS, TARGET_LABEL, launchNuke, nextBoss, buyCombat, combatState, fightPower, fighterLevel, inPhase2, letThiefGo, lootOf, treeMaxed, type CombatId } from './game';
import { DEFAULT_KEY, SNAP_EVERY, clone, load, pushSnapshot, save, snapLabel, type Snapshot } from './save';

export type GameApi = ReturnType<typeof start>;

const root = document.querySelector<HTMLElement>('[data-game]');
if (root) {
  const api = start(root);
  if (api) {
    (root as HTMLElement & { game?: GameApi }).game = api;
    root.dispatchEvent(new CustomEvent('game:ready', { detail: api }));
  }
}

function start(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const field = (name: string) => root.querySelector<HTMLElement>(`[data-f="${name}"]`)!;
  // Par défaut on reprend la partie sauvegardée (si elle n'est pas finie).
  const saveKey = root.dataset.saveKey || undefined; // la page /dev/ a sa propre sauvegarde
  const saved = load(saveKey);
  let history: Snapshot[] = saved?.history ?? [];
  let s: State = saved && !saved.current.over ? saved.current : createState();
  let snapSlot = Math.floor(s.clock / SNAP_EVERY);
  if (!history.length) pushSnapshot(history, s);
  let speed = 0;           // 0 = pause (écran d'accueil)
  let lastSpeed = 1;
  const BEST_KEY = 'low-slow-tycoon-best';

  const stage = $('[data-canvas]');
  const tip = $('[data-tip]');
  let scene: SmokerScene;
  try {
    scene = new SmokerScene(stage, (p) => onPick(p), (label, x, y) => {
      tip.hidden = !label;
      if (label) { tip.textContent = label; tip.style.transform = `translate(${x + 14}px, ${y + 14}px)`; }
    });
  } catch {
    $('[data-nogl]').hidden = false;
    return;
  }

  const dojo = setupDojo({
    root, scene,
    state: () => s,
    pause: () => { const v = speed; setSpeed(0); return v; },
    resume: (v) => setSpeed(v),
    refresh: () => refresh(true),
    save: () => save(s, history, saveKey),
  });
  let treeTab: 'base' | 'combat' | 'streak' = 'base';
  const tuto = setupTutorial({
    root, scene,
    pause: () => { const v = speed; setSpeed(0); return v; },
    resume: (v) => setSpeed(v),
  });
  /** Le bon tuto au bon moment : phase 2 si on y est, sinon le fumoir (une seule fois, puis via Réglages). */
  // (pas d'ouverture automatique sur le banc de test /dev/ : il se relance depuis Réglages)
  const autoTuto = () => { if (!saveKey || saveKey === DEFAULT_KEY) setTimeout(() => tuto.maybe(inPhase2(s) && s.phase2Seen ? 'phase2' : 'base'), 350); };

  const fair = setupFair({
    root, scene,
    state: () => s,
    pause: () => { const v = speed; setSpeed(0); return v; },
    resume: (v) => setSpeed(v),
    refresh: () => refresh(true),
    save: () => save(s, history, saveKey),
  });

  /* ---------- Actions ---------- */

  function onPick(p: Pick) {
    if (speed === 0 && !$('[data-intro]').hidden) return;
    if (p.action === 'log') addLog(s);
    else if (p.action === 'lid') toggleLid(s);
    else if (p.action === 'meat') pullMeat(s, p.slot);
    else if (p.action === 'customer') serve(s, p.id);
    else if (p.action === 'thief' && s.thief) dojo.fight();
    else if (p.action === 'fair') fair.open();
    refresh(true);
  }

  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el || (el as HTMLButtonElement).disabled) return;
    const arg = el.dataset.arg ?? '';
    switch (el.dataset.act) {
      case 'log': addLog(s); break;
      case 'lid': toggleLid(s); break;
      case 'load': {
        const slot = s.slots.findIndex((m, i) => !m && i < slotCount(s));
        if (slot < 0) s.messages.push({ text: 'La grille est pleine.', tone: 'warn' });
        else loadMeat(s, slot, arg as ProductId);
        break;
      }
      case 'pull': pullMeat(s, Number(arg)); break;
      case 'serve': serve(s, Number(arg)); break;
      case 'buy-logs': buyLogs(s, Number(arg)); break;
      case 'buy-meat': buyMeat(s, arg as ProductId); break;
      case 'upgrade': buyUpgrade(s, arg as UpgradeId); break;
      case 'combat': buyCombat(s, arg as CombatId); break;
      case 'open-dojo': if (inPhase2(s)) dojo.open(); break;
      case 'fight': if (s.thief) dojo.fight(); break;
      case 'let-go': letThiefGo(s); break;
      case 'open': openDialog(arg); break;
      case 'close': (el.closest('dialog') as HTMLDialogElement).close(); break;
      case 'speed': setSpeed(Number(arg)); break;
      case 'gl-reload': location.reload(); break;
      case 'start': $('[data-intro]').hidden = true; setSpeed(1); autoTuto(); break;
      case 'tuto': {
        root.querySelector<HTMLDialogElement>('dialog[open]')?.close();
        const which = arg as 'base' | 'phase2';
        setTimeout(() => tuto.start(which), 150);
        break;
      }
      case 'buy-insta': buyInsta(s); break;
      case 'call-thief': callThief(s); break;
      case 'open-fair': if (!dojo.isOpen() && !s.nuked) fair.open(); break;
      case 'open-streak': treeTab = 'streak'; for (const k of ['tree', 'ctree', 'streakTree']) delete keys[k]; openDialog('tree'); break;
      case 'nuke':
        if (!s.nukeReady) break;
        if (!confirm('Lancer la bombe atomique au fumé ? La partie sera terminée (nouvelle partie obligatoire).')) break;
        doNuke();
        break;
      case 'nuke-new-game':
        newGame();
        location.reload(); // la place a été atomisée : on recharge une scène toute neuve
        break;
      case 'phase2':
        s.phase2Seen = true;
        $('[data-phase2]').hidden = true;
        save(s, history, saveKey);
        setSpeed(lastSpeed || 1);
        setTimeout(() => tuto.maybe('phase2'), 350); // première entrée en phase 2 (s'il n'a jamais été vu)
        break;
      case 'new-game':
        if (!s.over && history.length > 1 && !confirm('Effacer la partie en cours et recommencer à zéro ?')) break;
        newGame();
        autoTuto();
        break;
      case 'rewind': restore(Number(arg)); break;
      case 'clean-history':
        if (history.length <= 1 || !confirm(`Effacer les ${history.length} points de retour ? Ta partie en cours est conservée.`)) break;
        history = [];
        pushSnapshot(history, s);
        save(s, history, saveKey);
        renderSettings();
        s.messages.push({ text: 'Historique nettoyé : il ne reste que le point de retour actuel.', tone: 'info' });
        break;
    }
    refresh(true);
  });

  root.querySelectorAll<HTMLElement>('[data-tree-tab]').forEach((b) => b.addEventListener('click', () => {
    treeTab = b.dataset.treeTab as typeof treeTab;
    for (const k of ['tree', 'ctree', 'streakTree']) delete keys[k];
    refresh(true);
  }));

  // Téléphone : tiroirs « Grille » / « Stand » (sur PC, les sections restent dans le panneau)
  let sheet: 'grid' | 'stand' | null = null;
  let lastLid = s.lid;
  function setSheet(name: typeof sheet) {
    sheet = name;
    root.dataset.sheet = name ?? '';
    root.querySelectorAll<HTMLElement>('[data-msheet]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.msheet === name)));
  }
  root.querySelectorAll<HTMLElement>('[data-msheet]').forEach((b) => b.addEventListener('click', () => {
    setSheet(sheet === b.dataset.msheet ? null : (b.dataset.msheet as 'grid' | 'stand'));
  }));

  $<HTMLInputElement>('[data-sound]').addEventListener('change', (e) => { dojo.setMuted(!(e.target as HTMLInputElement).checked); syncVolumeUi(); });
  // Volume général : glissière à côté de « Son activé »
  const volumeInput = $<HTMLInputElement>('[data-volume]');
  const syncVolumeUi = () => {
    volumeInput.value = String(Math.round(getVolume() * 100));
    volumeInput.disabled = dojo.isMuted();
    $<HTMLInputElement>('[data-background]').checked = getBackground();
    set(field('volumeOut'), `${Math.round(getVolume() * 100)} %`);
  };
  volumeInput.addEventListener('input', () => { setVolume(Number(volumeInput.value) / 100); syncVolumeUi(); });
  $<HTMLInputElement>('[data-background]').addEventListener('change', (e) => setBackground((e.target as HTMLInputElement).checked));

  // Le clapet se règle en faisant glisser la manette sur le foyer (3D)
  scene.onVent = (v) => { setVent(s, v); refresh(true); };

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!$('[data-intro]').hidden || !$('[data-over]').hidden || !$('[data-phase2]').hidden || !$('[data-nuke-end]').hidden || !$('[data-gllost]').hidden || scene.mode === 'nuke') return;
    const k = e.key.toLowerCase();
    if (root.querySelector('dialog[open]') || dojo.isOpen() || fair.isOpen() || tuto.isOpen()) return;
    if (k === 't') { fair.open(); return; }
    if (k === '-' || k === '+' || k === '=') { setVent(s, s.vent + (k === '-' ? -0.05 : 0.05)); refresh(true); return; }
    if (k === 'v' && canCallThief(s)) { callThief(s); refresh(true); return; }
    if (k === 'a') { openDialog('shop'); return; }
    if (k === 'u') { openDialog('tree'); return; }
    if (k === 's') { openDialog('settings'); return; }
    if (k === 'h' || k === '?') { openDialog('help'); return; }
    if (k === 'd' && inPhase2(s)) { dojo.open(); return; }
    if (k === 'k' && inPhase2(s)) { treeTab = 'streak'; for (const key of ['tree', 'ctree', 'streakTree']) delete keys[key]; openDialog('tree'); return; }
    if (k === 'b') addLog(s);
    else if (k === 'c') toggleLid(s);
    else if (k === ' ') { e.preventDefault(); setSpeed(speed ? 0 : lastSpeed); }
    else if (['1', '2', '3'].includes(k)) setSpeed([1, 2, 4][Number(k) - 1]);
    else return;
    refresh(true);
  });

  // Les menus mettent le jeu en pause et le relancent à la fermeture.
  let speedBeforeDialog = 0;
  function openDialog(name: string) {
    const dlg = root.querySelector<HTMLDialogElement>(`[data-dlg="${name}"]`);
    if (!dlg || dlg.open) return;
    root.querySelector<HTMLDialogElement>('dialog[open]')?.close();
    speedBeforeDialog = speed;
    setSpeed(0);
    if (name === 'settings') renderSettings();
    refresh(true);
    dlg.showModal();
    save(s, history, saveKey);
  }

  /* ---------- Sauvegarde et retour en arrière ---------- */

  function resetTo(next: State) {
    s = next;
    for (const k of Object.keys(keys)) delete keys[k];
    scene.reset();
    snapSlot = Math.floor(s.clock / SNAP_EVERY);
    $('[data-intro]').hidden = true;
    $('[data-over]').hidden = true;
    $('[data-phase2]').hidden = true;
    $('[data-nuke-end]').hidden = true;
    root.classList.remove('is-nuke');
  }
  function resume() {
    speedBeforeDialog = lastSpeed;
    const open = root.querySelector<HTMLDialogElement>('dialog[open]');
    if (open) open.close(); else setSpeed(lastSpeed);
  }
  function newGame() {
    history = [];
    resetTo(createState());
    pushSnapshot(history, s);
    save(s, history, saveKey);
    lastSpeed = 1;
    resume();
  }
  function restore(i: number) {
    const h = history[i];
    if (!h) return;
    history = history.slice(0, i + 1); // le « futur » abandonné disparaît
    resetTo(clone(h.state));
    s.messages.push({ text: `Retour au ${snapLabel(h).toLowerCase()}.`, tone: 'info' });
    save(s, history, saveKey);
    resume();
  }
  function renderSettings() {
    $<HTMLInputElement>('[data-sound]').checked = !dojo.isMuted();
    syncVolumeUi();
    field('tutoP2').hidden = !inPhase2(s);
    syncQualityUi();
    set(field('historyCount'), `${history.length} point${history.length > 1 ? 's' : ''} de retour enregistré${history.length > 1 ? 's' : ''}`);
    root.querySelector<HTMLButtonElement>('[data-act="clean-history"]')!.disabled = history.length <= 1;
    const stars5 = (r: number) => '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r));
    $('[data-current]').innerHTML = `
      <p class="gd-now"><span>Partie en cours</span> <strong>Jour ${dayOf(s)} · ${clockLabel(s)}</strong> · ${euro(s.money)} · ${s.served} clients servis</p>`;
    $('[data-rewind]').innerHTML = `
      <ol class="gd-list gd-history">${history.map((h, i) => ({ h, i })).reverse().map(({ h, i }) => `
        <li><div><strong>${snapLabel(h)}</strong><span>${euro(h.money)} · ${stars5(h.rep)} · ${h.served} clients servis</span></div>
        <button type="button" class="btn btn-ghost btn-sm" data-act="rewind" data-arg="${i}">Revenir ici</button></li>`).join('')}
      </ol>`;
  }
  root.querySelectorAll<HTMLDialogElement>('dialog').forEach((d) => {
    d.addEventListener('close', () => {
      // Ne pas relancer le temps si un écran (phase 2, faillite) s'est ouvert entre-temps
      const overlay = !$('[data-phase2]').hidden || !$('[data-over]').hidden;
      if (!root.querySelector('dialog[open]') && !overlay) setSpeed(speedBeforeDialog);
    });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // clic sur le fond
  });

  function setSpeed(v: number) {
    speed = v;
    if (v) lastSpeed = v;
    root.querySelectorAll<HTMLButtonElement>('[data-act="speed"]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.arg) === v)));
  }

  /* ---------- Rendu de l'interface ---------- */

  const keys: Record<string, string> = {};
  const rebuild = (name: string, key: string, el: HTMLElement, html: () => string) => {
    if (keys[name] === key) return false;
    keys[name] = key;
    el.innerHTML = html();
    return true;
  };
  const set = (el: Element | null, text: string) => { if (el && el.textContent !== text) el.textContent = text; };
  const euro = (n: number) => `${Math.floor(n)} €`;
  const SMOKE_TAG = { none: '', blue: 'bleue, parfait', grey: 'moyenne, des étoiles en moins', white: 'blanche, goût amer' } as const;
  const STATUS: Record<MeatStatus, string> = { raw: 'Cru', cooking: 'Cuisson', stall: 'Plateau (stall)', ready: 'À point !', dry: 'Trop cuit', burnt: 'Brûlé !' };

  function refresh(force = false) {
    if (force) uiTimer = 1;
    // Barre du haut
    set(field('day'), `Jour ${dayOf(s)}`);
    set(field('clock'), clockLabel(s));
    set(field('open'), isOpen(s) ? 'Stand ouvert' : isPrep(s) ? 'Préparation' : 'Stand fermé');
    field('open').classList.toggle('is-open', isOpen(s));
    set(field('money'), euro(s.money));
    set(field('rep'), '★'.repeat(Math.round(s.rep)) + '☆'.repeat(5 - Math.round(s.rep)));
    field('rep').title = `Réputation ${s.rep.toFixed(1)} / 5`;

    // Jauge du fumoir
    const pct = (v: number) => `${Math.min(100, Math.max(0, (v / 220) * 100))}%`;
    field('gaugeFill').style.height = pct(s.temp);
    const zone = field('gaugeZone');
    zone.style.bottom = pct(ZONE.min);
    zone.style.height = `${((ZONE.max - ZONE.min) / 220) * 100}%`;
    set(field('temp'), `${Math.round(s.temp)}°C`);
    const tz = s.temp < ZONE.min - 5 ? 'cold' : s.temp > 170 ? 'hot' : s.temp > BURN.hotFrom ? 'warm' : 'ok';
    field('gauge').dataset.zone = tz;
    set(field('tempHint'), { cold: 'Trop froid', ok: 'Low & slow', warm: 'Un peu chaud', hot: 'Ça brûle !' }[tz]);
    field('fuel').style.width = `${s.fuel}%`;
    const smoke = smokeColor(s.smokeQ);
    field('smoke').dataset.smoke = smoke;
    set(field('smokeLabel'), { none: 'Pas de fumée', blue: 'Fumée bleue', grey: 'Fumée grise', white: 'Fumée blanche' }[smoke]);

    // Le feu

    if (!force && (uiTimer -= 1) > 0) return;
    uiTimer = 6;

    // La grille
    const n = slotCount(s);
    const used = s.slots.filter(Boolean).length;
    set(field('gridCount'), `${used} / ${n}`);
    set(field('gridCountM'), `${used}/${n}`);
    set(field('gridHint'), s.lid ? 'Couvercle ouvert : clique une pièce du frigo pour la poser. La chaleur s’échappe !' : 'Clique sur le fût pour ouvrir le couvercle, puis pose ou sors une pièce.');
    field('gridHint').classList.toggle('is-warn', s.lid);
    const see = s.lid || s.upg.probe;
    const inFridge = PRODUCT_IDS.filter((id) => s.fridge[id] > 0);
    rebuild('chips', inFridge.join(','), $('[data-chips]'), () => inFridge.length
      ? inFridge.map((id) => `<button type="button" class="gp-chip" data-act="load" data-arg="${id}">
          <span>${PRODUCTS[id].short}</span><span class="gp-chip-cost" data-s="n"></span></button>`).join('')
      : '<p class="gp-empty">Frigo vide. <button type="button" class="btn-link" data-act="open" data-arg="shop">Acheter de la viande →</button></p>');
    const chipLock = !s.lid ? 'Ouvre le couvercle pour poser' : used >= n ? 'Grille pleine' : '';
    $('[data-chips]').querySelectorAll<HTMLButtonElement>('[data-act="load"]').forEach((b) => {
      b.disabled = !!chipLock;
      b.title = chipLock || `Poser ${PRODUCTS[b.dataset.arg as ProductId].name.toLowerCase()} sur la grille`;
      set(b.querySelector('[data-s="n"]'), `×${s.fridge[b.dataset.arg as ProductId]}`);
    });

    const slotsEl = $('[data-slots]');
    rebuild('slots', s.slots.map((m) => m?.uid ?? 0).join(',') + `|${n}`, slotsEl, () => s.slots.slice(0, n).map((m, i) => m ? `
      <li class="gp-slot" data-slot="${i}">
        <div class="gp-slot-head"><strong>${PRODUCTS[m.product].name}</strong><span class="gp-status" data-s="status"></span></div>
        <div class="gp-bar"><span data-s="bar"></span><b data-s="burn" title="Brûlure"></b><i data-s="target"></i></div>
        <div class="gp-slot-foot"><span class="gp-slot-info"><span data-s="temp"></span><span class="gp-msmoke" data-s="msmoke"></span></span><span data-s="q"></span>
          <button type="button" class="btn btn-ghost btn-sm" data-act="pull" data-arg="${i}">Sortir</button></div>
      </li>` : `<li class="gp-slot gp-slot--empty">Emplacement ${i + 1} · vide</li>`).join(''));
    s.slots.forEach((m, i) => {
      if (!m) return;
      const li = slotsEl.querySelector(`[data-slot="${i}"]`);
      if (!li) return;
      const p = PRODUCTS[m.product];
      const st = statusOf(m);
      (li as HTMLElement).dataset.status = see ? st : 'hidden';
      set(li.querySelector('[data-s="status"]'), see ? STATUS[st] : 'Couvercle fermé');
      set(li.querySelector('[data-s="temp"]'), see ? `${Math.round(m.temp)}°C / ${p.target}°C à cœur` : `?? °C / ${p.target}°C à cœur`);
      set(li.querySelector('[data-s="q"]'), see && isSellable(m) ? '★'.repeat(stars(qualityOf(m))) : '');
      // Pastille de fumée : ce que la pièce a pris (la fumée compte pour 60 % de la note)
      const ms = li.querySelector<HTMLElement>('[data-s="msmoke"]')!;
      const sq = smokeOf(m);
      const locked = m.temp >= SMOKE_UNTIL;
      const none = tookNoSmoke(m) && (locked || isSellable(m));
      const sc = !see || (sq < 0 && !none) ? 'none' : none ? 'white' : sq >= 0.8 ? 'blue' : sq > 0.35 ? 'grey' : 'white';
      ms.dataset.smoke = sc;
      ms.dataset.live = !locked && !s.lid && s.smokeQ >= 0 ? '1' : '0';
      set(ms, sc === 'none' ? '' : none ? 'Aucune fumée · 1★ max' : `Qualité fumée ${Math.round(sq * 100)} %`);
      ms.title = sc === 'none' ? '' : none ? 'Cuite sans fumée (couvercle ouvert ?) : 1 étoile au mieux.'
        : `Fumée prise : ${SMOKE_TAG[sc]}${locked ? '. Cœur au-dessus de 60 °C : elle n’en prend plus, c’est figé.' : '. Elle prend la fumée jusqu’à 60 °C à cœur.'}`;
      const bar = li.querySelector<HTMLElement>('[data-s="bar"]')!;
      // Jusqu'au repère : la cuisson. Après le repère : la surcuisson, qui file vers le rouge (au bout : poubelle).
      // Le dégradé (bleu → orange au repère → rouge) couvre toute la barre ; on n'en dévoile que la partie cuite.
      bar.style.setProperty('--fill', see ? `${cookFill(m) * 100}%` : '0%');
      // Barre de brûlure (chaleur au-dessus de la zone) : elle mange la barre de cuisson par la droite
      li.querySelector<HTMLElement>('[data-s="burn"]')!.style.width = see ? `${Math.round(m.burn * 100)}%` : '0%';
      li.querySelector<HTMLElement>('[data-s="target"]')!.style.left = `${p.mark * 100}%`;
      li.querySelector<HTMLElement>('.gp-bar')!.style.setProperty('--mark', `${p.mark * 100}%`);
      const pull = li.querySelector<HTMLButtonElement>('[data-act="pull"]')!;
      pull.disabled = !s.lid;
      set(pull, isSellable(m) ? 'Sortir' : 'Jeter');
    });

    // Le stand
    const custEl = $('[data-customers]');
    set(field('custCount'), s.customers.length ? `${s.customers.length} en attente` : '');
    set(field('custCountM'), s.customers.length ? String(s.customers.length) : '');
    field('custCountM').classList.toggle('is-hot', s.customers.some((c) => canServe(s, c)));
    // Téléphone : le tiroir de la grille s'ouvre tout seul avec le couvercle, et se referme avec lui
    if (s.lid !== lastLid) { lastLid = s.lid; setSheet(s.lid ? 'grid' : sheet === 'grid' ? null : sheet); }
    rebuild('customers', s.customers.map((c) => c.id).join(',') || (isOpen(s) ? 'empty-open' : isPrep(s) ? 'empty-prep' : 'empty-closed'), custEl, () => s.customers.length
      ? s.customers.map((c) => `
        <li class="gp-cust" data-cust="${c.id}">
          <span class="gp-cust-name">${PRODUCTS[c.product].name}</span>
          <span class="gp-patience"><span data-s="patience"></span></span>
          <button type="button" class="btn btn-primary btn-sm" data-act="serve" data-arg="${c.id}">Servir</button>
        </li>`).join('')
      : `<li class="gp-empty">${isOpen(s) ? 'Personne pour l’instant.' : isPrep(s) ? 'Jour 0, journée de préparation : pas de clients aujourd’hui. Le stand ouvre demain à 11 h, lance tes premières pièces.' : 'Le stand ouvre de 11 h à 22 h. Profites-en pour lancer les grosses pièces.'}</li>`);
    for (const c of s.customers) {
      const li = custEl.querySelector(`[data-cust="${c.id}"]`);
      if (!li) continue;
      const bar = li.querySelector<HTMLElement>('[data-s="patience"]')!;
      bar.style.width = `${(c.patience / c.max) * 100}%`;
      bar.classList.toggle('is-low', c.patience / c.max < 0.3);
      bar.classList.toggle('is-mid', c.patience / c.max >= 0.3 && c.patience / c.max <= 0.5);
      li.querySelector<HTMLButtonElement>('[data-act="serve"]')!.disabled = !canServe(s, c);
    }
    // Au chaud : une tuile par viande. Nombre, une pastille par pièce (couleur = étoiles), et la demande des clients.
    const stockEl = $('[data-stock]');
    const tiles = PRODUCT_IDS.map((id) => {
      const pieces = s.stock.filter((x) => x.product === id).map((x) => stars(x.quality)).sort((a, b) => b - a);
      const wanted = s.customers.filter((c) => c.product === id).length;
      return { id, pieces, wanted };
    });
    set(field('stockTotal'), s.stock.length ? `${s.stock.length} pièce${s.stock.length > 1 ? 's' : ''}` : '');
    rebuild('stock', JSON.stringify(tiles), stockEl, () => tiles.map(({ id, pieces, wanted }) => {
      const state = !pieces.length ? (wanted ? 'missing' : 'empty') : wanted ? 'wanted' : 'ok';
      // Trois lignes : combien de pièces à 3, 2 et 1 étoile(s)
      const rows = [3, 2, 1].map((n) => {
        const k = pieces.filter((x) => x === n).length;
        return `<span class="gp-tile-row" data-stars="${n}"${k ? '' : ' data-zero'}><b>${'★'.repeat(n)}</b><span>${k}</span></span>`;
      }).join('');
      const tip = `${PRODUCTS[id].name} : ${pieces.length || 'aucune'} au chaud`
        + (pieces.length ? ` (${[3, 2, 1].map((n) => [n, pieces.filter((x) => x === n).length]).filter(([, k]) => k).map(([n, k]) => `${k}× ${'★'.repeat(n)}`).join(', ')})` : '')
        + (wanted ? ` · ${wanted} client${wanted > 1 ? 's' : ''} en attente` : '');
      return `<li class="gp-tile" data-state="${state}" title="${tip}">
        <span class="gp-tile-name">${PRODUCTS[id].short}</span>
        <span class="gp-tile-n">${pieces.length}</span>
        <span class="gp-tile-rows">${rows}</span>
        ${wanted ? `<span class="gp-tile-want">${wanted}</span>` : ''}
      </li>`;
    }).join(''));

    renderMenus();
    set(field('coach'), coach());
    // Le dojo n'existe qu'en phase 2 (arbre complet + écran de transition validé)
    field('dojoBtn').hidden = !inPhase2(s);
    // Voleur en approche : carte d'alerte au-dessus de la scène
    const th = s.thief;
    const alertBox = $('[data-thief]');
    alertBox.hidden = !th || dojo.isOpen() || fair.isOpen() || scene.mode === 'nuke';
    alertBox.classList.toggle('is-boss', !!th?.boss);
    field('nukeBtn').hidden = !s.nukeReady || s.nuked;
    // Story Insta : bouton pour appeler un voleur (désactivé tant qu'un voleur est déjà là)
    for (const name of ['callBtn', 'ksCall']) {
      const b = field(name) as HTMLButtonElement;
      b.hidden = !s.insta || !inPhase2(s) || s.nuked;
      b.disabled = !canCallThief(s);
      b.title = s.thief ? 'Un voleur est déjà sur la place' : 'Faire venir un voleur tout de suite (V)';
    }
    // Panneau de série, toujours visible en phase 2 : on voit la bombe arriver
    const ks = $('[data-ks]');
    ks.hidden = !inPhase2(s) || dojo.isOpen() || scene.mode === 'nuke' || s.nuked;
    if (!ks.hidden) {
      set(field('ksCount'), String(s.streak));
      set(field('ksBest'), `record ${s.bestStreak}`);
      const ICONS: Record<string, string> = { tournee: '🍻', rabatteur: '📣', billets: '💸', bombe: '☢️' };
      const next = STREAK_REWARDS.find((r) => r.at > s.streak);
      rebuild('ks', `${s.streak}|${s.nukeReady}|${s.rabatteur}|${s.billets}|${s.clock < s.tourneeUntil}`, $('[data-ks-list]'), () => [...STREAK_REWARDS].reverse().map((r) => {
        const got = s.streak >= r.at || (r.id === 'bombe' && s.nukeReady);
        const active = (r.id === 'tournee' && s.clock < s.tourneeUntil) || (r.id === 'rabatteur' && s.rabatteur) || (r.id === 'billets' && s.billets);
        const isNext = next?.id === r.id;
        const left = r.at - s.streak;
        const pct = Math.min(100, (s.streak / r.at) * 100);
        const status = r.id === 'bombe' && s.nukeReady ? 'PRÊTE'
          : active ? 'actif' : got ? '✓' : `encore ${left}`;
        const pips = r.id === 'bombe' ? `<span class="ks-pips">${Array.from({ length: NUKE_STREAK }, (_, i) => `<i class="${i < s.streak ? 'on' : ''}${i >= 7 ? ' boss' : ''}"></i>`).join('')}</span>` : '';
        return `<li class="ks-item${got ? ' is-got' : ''}${isNext ? ' is-next' : ''}${active ? ' is-active' : ''}${r.id === 'bombe' ? ' is-bomb' : ''}" title="${r.desc}">
          <span class="ks-icon" aria-hidden="true">${ICONS[r.id]}</span>
          <span class="ks-body"><span class="ks-name">${r.name}</span>
            ${pips || `<span class="ks-bar"><span style="width:${pct}%"></span></span>`}</span>
          <span class="ks-at">${status}</span>
          ${r.id === 'bombe' && s.nukeReady ? '<button type="button" class="btn btn-primary btn-sm ks-launch" data-act="nuke">☢ Lancer</button>' : ''}
        </li>`;
      }).join(''));
    }
    if (th) {
      set(field('thiefName'), th.name);
      set(field('thiefLevel'), th.boss ? BOSSES[th.boss].subtitle.split(' · ')[0] : `niveau ${th.level}${s.streak ? ` · série ${s.streak}` : ''}`);
      set(field('thiefText'), `Il vise ${TARGET_LABEL[th.target]} et partirait avec ${lootOf(s, th).label}.`);
      const left = th.time / th.max;
      field('thiefTime').style.width = `${left * 100}%`;
      field('thiefTime').classList.toggle('is-low', left < 0.35);
      // Tes chances, en haut de l'alerte : puissance de combat et précision exigée
      const bare = fighterLevel(s) < 0;
      const fmt = (n: number) => String(n).replace('.', ',');
      set(field('thiefOdds'), `${bare ? 'À mains nues' : `Ta puissance : ${fmt(fightPower(s))} / ${fmt(MAX_FIGHT_POWER)}`} · Précision exigée : ${Math.round(fightSetup(s).required * 100)} %`);
      rebuild('thief', String(th.id), $('[data-thief-actions]'), () =>
        '<button type="button" class="btn btn-primary btn-sm" data-act="fight">Bagarre !</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="let-go">Laisser filer</button>');
    }
    // Entrée en phase 2 : un écran, une seule fois par partie
    if (treeMaxed(s) && !s.phase2Seen && $('[data-phase2]').hidden && $('[data-intro]').hidden && !root.querySelector('dialog[open]') && !dojo.isOpen()) {
      $('[data-phase2]').hidden = false;
      setSpeed(0);
    }
    set(field('treeCount'), `${Object.values(s.upg).filter(Boolean).length}/${UPGRADES.length}`);
  }

  /* ---------- Menus : achats et arbre de compétences ---------- */

  function renderMenus() {
    root.querySelectorAll('[data-f="dlgMoney"]').forEach((el) => set(el, euro(s.money)));
    const shop = $('[data-shop]');
    if (shop.closest('dialog')!.open) {
      rebuild('shop', 'static', shop, () => `
        <h3>Bois de chêne <small>stock : <span data-s="logs"></span> bûches</small></h3>
        <ul class="gd-list">${LOG_PACKS.map((p, i) => `
          <li><div><strong>${p.qty} bûches</strong><span>${(p.cost / p.qty).toFixed(2).replace('.', ',')} € la bûche</span></div>
          <button type="button" class="btn btn-primary btn-sm" data-act="buy-logs" data-arg="${i}" data-cost="${p.cost}">Acheter · ${p.cost} €</button></li>`).join('')}
        </ul>
        <h3>Viande crue <small>elle part au frigo, tu la poses ensuite sur la grille</small></h3>
        <ul class="gd-list gd-meat">
          <li class="gd-meat-head" aria-hidden="true"><div></div><span class="gd-col">Frigo</span><span class="gd-col">Au chaud</span><span class="gd-col-btn"></span></li>${PRODUCT_IDS.map((id) => {
          const p = PRODUCTS[id];
          return `<li><div><strong>${p.name}</strong><span>À cœur ${p.target} °C${p.stall ? ' · plateau vers 65 °C' : ''} · se vend jusqu’à ~${Math.round(p.price * 1.2)} €</span></div>
            <span class="gd-stock gd-col" title="Frigo">×<span data-s="fridge-${id}"></span></span>
            <span class="gd-stock gd-col gd-warm" title="Au chaud">×<span data-s="warm-${id}"></span></span>
            <button type="button" class="btn btn-primary btn-sm" data-act="buy-meat" data-arg="${id}" data-cost="${p.cost}">+1 · ${p.cost} €</button></li>`;
        }).join('')}</ul>`);
      set(shop.querySelector('[data-s="logs"]'), String(s.logs));
      for (const id of PRODUCT_IDS) {
        set(shop.querySelector(`[data-s="fridge-${id}"]`), String(s.fridge[id]));
        set(shop.querySelector(`[data-s="warm-${id}"]`), String(s.stock.filter((x) => x.product === id).length));
      }
      shop.querySelectorAll<HTMLButtonElement>('[data-cost]').forEach((b) => { b.disabled = s.money < Number(b.dataset.cost); });
    }
    const tree = $('[data-tree]');
    const ctree = $('[data-tree-combat]');
    const maxed = treeMaxed(s);
    // La voie du combattant (phase 2) reste invisible tant que le premier arbre n'est pas complet
    field('combatTab').closest<HTMLElement>('.tree-tabs')!.hidden = !inPhase2(s);
    if (!inPhase2(s) && treeTab !== 'base') treeTab = 'base';
    tree.hidden = treeTab !== 'base';
    ctree.hidden = treeTab !== 'combat';
    const stree = $('[data-tree-streak]');
    stree.hidden = treeTab !== 'streak';
    if (stree.closest('dialog')!.open && treeTab === 'streak') {
      const boss = nextBoss(s);
      rebuild('streakTree', `${s.streak}|${s.bestStreak}|${s.nukeReady}|${s.rabatteur}|${s.billets}|${s.clock < s.tourneeUntil}|${s.insta}|${!!s.thief}`, stree, () => `
        <div class="tree-node insta-node" data-state="${s.insta ? 'owned' : 'available'}">
          <span class="tree-tier" aria-hidden="true">${s.insta ? '✓' : '★'}</span>
          <div class="tree-body"><strong>${INSTA.name}</strong><p>${INSTA.desc}</p>
          ${s.insta
            ? `<button type="button" class="btn btn-primary btn-sm" data-act="call-thief" ${canCallThief(s) ? '' : 'disabled'}>${s.thief ? 'Un voleur est déjà là' : 'Appeler un voleur'}</button>`
            : `<button type="button" class="btn btn-primary btn-sm" data-act="buy-insta" data-cost="${INSTA.cost}">Poster la story · ${INSTA.cost.toLocaleString('fr-FR')} €</button>`}
          </div></div>
        <p class="ctree-intro">Récompenses automatiques à chaque palier de victoires <strong>d’affilée</strong> contre les voleurs. Une défaite, un voleur laissé filer ou un temps écoulé, et la série retombe à zéro. Chaque victoire rend le voleur suivant plus coriace, et les trois derniers sont des boss.</p>
        <p class="streak-now">🔥 Série actuelle : <strong>${s.streak}</strong> · record : <strong>${s.bestStreak}</strong>${boss ? ` · prochain adversaire : <strong class="is-boss">${BOSSES[boss].name}</strong>` : ''}</p>
        <ol class="streak-track">${STREAK_REWARDS.map((r) => {
          const got = s.streak >= r.at || (r.id === 'bombe' && s.nukeReady);
          const active = (r.id === 'tournee' && s.clock < s.tourneeUntil) || (r.id === 'rabatteur' && s.rabatteur) || (r.id === 'billets' && s.billets) || (r.id === 'bombe' && s.nukeReady);
          return `<li class="tree-node" data-state="${got ? 'owned' : 'locked'}">
            <span class="tree-tier" aria-hidden="true">${r.id === 'bombe' ? '☢' : r.at}</span>
            <div class="tree-body"><strong>${r.name}</strong><p>${r.desc}</p>
            <span class="tree-state">${active ? 'Actif' : got ? 'Obtenu' : `${r.at} victoires d’affilée`}</span>
            ${r.id === 'bombe' && s.nukeReady ? '<button type="button" class="btn btn-primary btn-sm" data-act="nuke">☢ Lancer la bombe</button>' : ''}
            </div></li>`;
        }).join('')}</ol>
        <p class="ctree-intro">Les boss : ${[8, 9, 10].map((b) => `<strong>${BOSSES[b].name}</strong> (${b}ᵉ victoire, ${Math.round((BOSSES[b].required - BOSS_POWER_BONUS) * 100)} à ${Math.round(BOSSES[b].required * 100)} % de précision selon ta puissance)`).join(', ')}.</p>`);
      stree.querySelectorAll<HTMLButtonElement>('[data-cost]').forEach((b) => { b.disabled = s.money < Number(b.dataset.cost); });
    }
    root.querySelectorAll<HTMLElement>('[data-tree-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.treeTab === treeTab)));
    if (ctree.closest('dialog')!.open && treeTab === 'combat') {
      const node = (id: CombatId) => {
        const c = COMBAT.find((x) => x.id === id)!;
        const st = combatState(s, c);
        const req = c.requires.map((r) => COMBAT.find((x) => x.id === r)!.name).join(' et ');
        return `<div class="tree-node ctree-node" data-state="${st}">
          <span class="tree-tier" aria-hidden="true">${st === 'owned' ? '✓' : st === 'locked' ? '🔒' : '🥋'}</span>
          <div class="tree-body"><strong>${c.name}</strong><p>${c.desc}</p>
          ${st === 'owned' ? `<span class="tree-state">Inscrit · ${c.levels[s.martial[id].level]}</span>`
            : st === 'locked' ? `<span class="tree-state">${maxed ? `Nécessite ${req}` : 'Complète d’abord l’arbre du fumoir'}</span>`
            : `<button type="button" class="btn btn-primary btn-sm" data-act="combat" data-arg="${id}" data-cost="${c.cost}">S’inscrire · ${c.cost} €</button>`}
          </div></div>`;
      };
      rebuild('ctree', COMBAT.map((c) => combatState(s, c) + s.martial[c.id].level).join(',') + maxed, ctree, () => `
        <p class="ctree-intro">${maxed
          ? 'Ton barbecue est devenu une légende, et les légendes attirent les voleurs. Il est temps d’apprendre à défendre ta poitrine de porc.'
          : `Complète l’arbre du fumoir (${Object.values(s.upg).filter(Boolean).length}/${UPGRADES.length}) pour ouvrir cette voie.`}</p>
        <div class="ctree">
          <div class="ctree-row">${node('bjj')}${node('muay')}</div>
          <div class="ctree-join" aria-hidden="true"><i></i><i></i></div>
          <div class="ctree-row ctree-row--center">${node('mma')}</div>
        </div>
        ${COMBAT.some((c) => s.martial[c.id].unlocked) ? '<p class="ctree-intro">Les cours se prennent au <strong>dojo</strong> : bouton « Dojo » ou touche <kbd>D</kbd>.</p>' : ''}`);
      ctree.querySelectorAll<HTMLButtonElement>('[data-cost]').forEach((b) => { b.disabled = s.money < Number(b.dataset.cost); });
    }
    if (tree.closest('dialog')!.open && treeTab === 'base') {
      rebuild('tree', UPGRADES.map((u) => nodeState(s, u)).join(','), tree, () => BRANCHES.map((b) => `
        <section class="tree-branch">
          <header><h3>${b.name}</h3><p>${b.desc}</p></header>
          <ol>${UPGRADES.filter((u) => u.branch === b.id).sort((x, y) => x.tier - y.tier).map((u) => {
            const st = nodeState(s, u);
            const req = u.requires ? UPGRADES.find((x) => x.id === u.requires)!.name : '';
            return `<li class="tree-node" data-state="${st}">
              <span class="tree-tier" aria-hidden="true">${st === 'owned' ? '✓' : st === 'locked' ? '🔒' : u.tier}</span>
              <div class="tree-body"><strong>${u.name}</strong><p>${u.desc}</p>
              ${st === 'owned' ? '<span class="tree-state">Débloqué</span>'
                : st === 'locked' ? `<span class="tree-state">Nécessite « ${req} »</span>`
                : `<button type="button" class="btn btn-primary btn-sm" data-act="upgrade" data-arg="${u.id}" data-cost="${u.cost}">Débloquer · ${u.cost} €</button>`}
              </div></li>`;
          }).join('')}</ol>
        </section>`).join(''));
      tree.querySelectorAll<HTMLButtonElement>('[data-cost]').forEach((b) => { b.disabled = s.money < Number(b.dataset.cost); });
    }
  }

  /** Le conseil du moment, pour savoir quoi faire ensuite. */
  function coach(): string {
    if (s.thief) return `Un voleur vise ${TARGET_LABEL[s.thief.target]} ! Affronte-le avant qu’il file (clic sur lui ou bouton « Bagarre ! »).`;
    const ready = s.slots.find((m) => m && statusOf(m) === 'ready');
    const servable = s.customers.find((c) => canServe(s, c));
    const hasFridge = PRODUCT_IDS.some((id) => s.fridge[id] > 0);
    const freeSlot = s.slots.some((m, i) => !m && i < slotCount(s));
    if (s.fuel <= 0 && s.logs > 0) return 'Allume le feu : clique sur le foyer pour mettre une bûche.';
    if (s.fuel <= 0) return 'Plus de bois : « Acheter » → bûches de chêne.';
    const burnt = s.slots.find((m) => m && statusOf(m) === 'burnt');
    if (burnt) return `Pièce brûlée (${PRODUCTS[burnt.product].short.toLowerCase()}) : ouvre le couvercle et jette-la, elle prend une place pour rien.`;
    if (s.temp > BURN.hotFrom && s.slots.some(Boolean) && !s.lid) return 'Trop chaud : la viande brûle ! Tire la manette rouge vers la gauche.';
    if (ready && (s.upg.probe || s.lid)) return `${PRODUCTS[ready.product].short} est à point : clique sur le fût pour ouvrir le couvercle, puis « Sortir ».`;
    if (servable) return `Un client veut ${PRODUCTS[servable.product].short.toLowerCase()} et tu en as : clique « Servir ».`;
    if (s.smokeQ >= 0 && s.smokeQ <= 0.35 && !s.lid) return 'Fumée blanche : tire la manette rouge du foyer vers la droite.';
    if (s.temp > BURN.hotFrom && !s.lid) return 'Trop chaud : tire la manette rouge du foyer vers la gauche.';
    if (s.lid && !(freeSlot && hasFridge)) return 'Referme le couvercle (clic sur le fût), la chaleur s’échappe.';
    if (s.temp < ZONE.min - 5 && !s.lid) return s.fuel < 25 ? 'Trop froid, la cuisson n’avance presque plus : clique sur le foyer pour une bûche.' : `Ça chauffe… sous ${ZONE.min} °C la cuisson avance à peine.`;
    if (s.fuel < 20 && s.logs > 0) return 'Le feu faiblit : clique sur le foyer pour une bûche.';
    if (s.logs < 3) return 'Bois presque épuisé : « Acheter » → bûches.';
    if (freeSlot && hasFridge) return s.lid ? 'Clique une pièce du frigo pour la poser sur la grille.' : 'Place libre sur la grille : clique sur le fût pour ouvrir, puis pose une pièce.';
    if (freeSlot && !hasFridge) return 'Frigo vide : « Acheter » → viande crue.';
    if (!s.upg.probe && s.money >= 60) return 'Astuce : les sondes (Améliorations) montrent la cuisson sans ouvrir.';
    return 'Tout roule : surveille la température et la fumée.';
  }
  let uiTimer = 0;

  /* ---------- Messages ---------- */

  const toasts = $('[data-toasts]');
  function flushMessages() {
    for (const m of s.messages.splice(0)) {
      const el = document.createElement('p');
      el.className = `gt gt--${m.tone}`;
      el.textContent = m.text;
      toasts.prepend(el);
      while (toasts.children.length > 4) toasts.lastElementChild!.remove();
      setTimeout(() => el.classList.add('is-out'), 3800);
      setTimeout(() => el.remove(), 4300);
    }
  }

  function gameOver() {
    let best = 0;
    try { best = Number(localStorage.getItem(BEST_KEY) ?? 0); } catch { /* stockage indisponible */ }
    if (s.totalEarned > best) { best = s.totalEarned; try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* idem */ } }
    set(field('overStats'), `${dayOf(s)} jour(s) tenus, ${s.served} clients servis, ${s.totalEarned} € encaissés. Record : ${best} €.`);
    $('[data-over]').hidden = false;
    setSpeed(0);
    save(s, history, saveKey);
  }

  /* ---------- Boucle ---------- */

  let saveTimer = 0;
  addEventListener('pagehide', () => save(s, history, saveKey));
  // Perte du contexte WebGL (téléphone en arrière-plan, pilote graphique qui redémarre…) : on sauvegarde,
  // puis on propose de relancer. Si le navigateur rend le contexte tout seul, on relance directement.
  const glCanvas = scene.renderer.domElement;
  glCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // autorise le navigateur à rendre le contexte plus tard
    save(s, history, saveKey);
    setSpeed(0);
    $('[data-gllost]').hidden = false;
  });
  glCanvas.addEventListener('webglcontextrestored', () => { save(s, history, saveKey); location.reload(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(s, history, saveKey); });

  // Écran d'accueil : « Continuer » si une partie existe.
  if (saved) {
    $('[data-intro] [data-act="open"][data-arg="settings"]').hidden = false;
    if (!saved.current.over) {
      const startBtn = $('[data-intro] [data-act="start"]');
      startBtn.textContent = 'Continuer la partie';
      $('[data-intro] [data-act="new-game"]').hidden = false;
      const info = field('resume');
      info.hidden = false;
      info.textContent = `Partie en cours : jour ${dayOf(s)}, ${clockLabel(s)} · ${Math.floor(s.money)} € · ${s.served} clients servis.`;
      startBtn.focus();
    }
  }

  /* ---------- Qualité graphique ---------- */
  const QUALITY_KEY = 'low-slow-tycoon-quality';
  let qualityPref: 'auto' | 'high' | 'low' = 'auto';
  try { qualityPref = (localStorage.getItem(QUALITY_KEY) as typeof qualityPref) || 'auto'; } catch { /* défaut */ }
  if (qualityPref !== 'auto') scene.setQuality(qualityPref);
  // Mode auto : on mesure la fluidité pendant les premières secondes de jeu
  const probe = { frames: 0, time: 0, done: qualityPref !== 'auto' };
  const syncQualityUi = () => {
    root.querySelectorAll<HTMLInputElement>('[data-quality]').forEach((r) => { r.checked = r.value === qualityPref; });
    set(field('qualityNote'), qualityPref === 'auto' ? `Actuellement : ${scene.quality === 'high' ? 'élevée' : 'économie'}.` : '');
  };
  root.querySelectorAll<HTMLInputElement>('[data-quality]').forEach((r) => r.addEventListener('change', () => {
    qualityPref = r.value as typeof qualityPref;
    try { localStorage.setItem(QUALITY_KEY, qualityPref); } catch { /* idem */ }
    if (qualityPref === 'auto') { scene.setQuality('high'); Object.assign(probe, { frames: 0, time: 0, done: false }); }
    else { scene.setQuality(qualityPref); probe.done = true; }
    syncQualityUi();
  }));
  syncQualityUi();

  /* ---------- La bombe ---------- */

  function showNukeEnd() {
    const h = Math.floor(s.playSeconds / 3600), m = Math.floor((s.playSeconds % 3600) / 60);
    field('nukeStats').innerHTML = [
      ['Jours tenus', String(dayOf(s))],
      ['Chiffre d’affaires', euro(s.totalEarned)],
      ['Clients servis', String(s.served)],
      ['Voleurs mis KO', String(s.thievesBeaten)],
      ['Meilleure série', String(s.bestStreak)],
      ['Temps de jeu', h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`],
    ].map(([k, v]) => `<li><span>${k}</span><strong>${v}</strong></li>`).join('');
    $('[data-nuke-end]').hidden = false;
    root.classList.add('is-nuke'); // le panneau est verrouillé : seule « Nouvelle partie » reste possible
    setSpeed(0);
  }

  function doNuke() {
    root.querySelector<HTMLDialogElement>('dialog[open]')?.close();
    if (!launchNuke(s)) return;
    setSpeed(0);
    save(s, history, saveKey);
    root.classList.add('is-nuke');
    const flash = $('[data-nuke-flash]');
    scene.launchNuke(
      () => { flash.classList.remove('is-on'); void flash.offsetWidth; flash.classList.add('is-on'); },
      () => showNukeEnd(),
    );
  }

  // Une partie atomisée ne peut que recommencer
  if (s.nuked) { $('[data-intro]').hidden = true; showNukeEnd(); }

  // Ambiance sonore : démarre au premier geste du joueur (les navigateurs l'exigent)
  const ambience = new Ambience();
  const wakeSound = () => ambience.start();
  let soldSeen = s.served; // ventes déjà comptées (pour le bruit de caisse)
  for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, wakeSound, { capture: true, passive: true });
  // Sons d'interface sur tous les boutons du jeu (menus, achats, réglages…)
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest?.('button');
    if (!b || b.disabled || !root.contains(b) && !b.closest('dialog, .dev')) return;
    if (b.dataset.act === 'serve') return; // la vente a déjà son « ding » de caisse
    const act = b.dataset.act ?? '';
    const kind = act === 'close' ? 'close' : act.startsWith('open') || act === 'tuto' ? 'open' : act.startsWith('buy') ? 'buy' : 'tap';
    ambience.ui(kind, dojo.isMuted());
  }, true);
  // Écran VS (combat ou cours) : sa petite musique de présentation
  root.addEventListener('game:vs', () => ambience.vs(dojo.isMuted()));
  // Chamboule-tout : les répliques du forain
  root.addEventListener('game:fair-voice', (e) => ambience.fairVoice((e as CustomEvent<FairLine>).detail, dojo.isMuted()));
  // Fermeture d'un menu au clavier (Échap) : même son que le bouton ✕ (le doublon est filtré)
  root.querySelectorAll('dialog').forEach((d) => d.addEventListener('close', () => ambience.ui('close', dojo.isMuted())));
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.type === 'checkbox' && root.contains(t)) ambience.ui(t.checked ? 'toggle-on' : 'toggle-off', dojo.isMuted() && !t.matches('[data-sound]'));
  }, true);

  let prev = performance.now();
  function frame(now: number) {
    const raw = (now - prev) / 1000;
    const dt = Math.min(0.1, raw);
    prev = now;
    if (!probe.done && !document.hidden && raw < 0.5) {
      probe.frames++; probe.time += raw;
      if (probe.time > 4) {
        probe.done = true;
        if (probe.frames / probe.time < 40 && scene.quality === 'high') {
          scene.setQuality('low');
          s.messages.push({ text: 'Graphismes passés en mode économie pour plus de fluidité (⚙ Réglages pour changer).', tone: 'info' });
        }
        syncQualityUi();
      }
    }
    if (speed > 0) {
      // 1 s réelle = 5 min de jeu en ×1 ; sous-pas pour garder une simulation stable.
      let dh = (dt * 5 * speed) / 60;
      while (dh > 0) { const d = Math.min(dh, 0.02); step(s, d); dh -= d; }
      const slot = Math.floor(s.clock / SNAP_EVERY);
      if (slot !== snapSlot) { snapSlot = slot; pushSnapshot(history, s); }
      if ((saveTimer += dt) > 2) { saveTimer = 0; save(s, history, saveKey); }
      s.playSeconds += dt;
      if (s.over && $('[data-over]').hidden) gameOver();
    }
    flushMessages();
    refresh();
    scene.update(s, dt, now / 1000, speed);
    // Une vente (par toi ou par le serveur) : ding de la caisse
    if (s.served > soldSeen) ambience.cash({ mode: scene.mode, muted: dojo.isMuted() });
    soldSeen = s.served;
    ambience.update(dt, {
      open: isOpen(s), mode: scene.mode, paused: speed === 0, muted: dojo.isMuted(),
      sizzle: s.lid && s.slots.some(Boolean) ? sizzleHeat(s.temp) : 0, // fumoir froid : la viande ne grésille pas
      rabatteur: s.rabatteur, background: getBackground(), fight: dojo.fightTrack(), lesson: dojo.inLesson(),
    });
    requestAnimationFrame(frame);
  }
  refresh(true);
  requestAnimationFrame(frame);

  // API de pilotage, utilisée par le menu de test (/dev/).
  return {
    get state() { return s; },
    get history() { return history; },
    get speed() { return speed; },
    scene,
    ambience,
    /** Modifie l'état en direct puis rafraîchit l'interface. */
    mutate(fn: (st: State) => void) { fn(s); refresh(true); },
    /** Remplace tout l'état (scénario, import JSON…). */
    load(next: State) { resetTo(next); pushSnapshot(history, s); refresh(true); },
    setSpeed(v: number) { setSpeed(v); },
    newGame,
    restore,
    gameOver,
    openDialog,
    hideOverlays() { resetTo(s); refresh(true); },
    saveNow() { save(s, history, saveKey); },
    saveKey: saveKey ?? 'low-slow-tycoon-save',
    dojo,
    fair,
  };
}
