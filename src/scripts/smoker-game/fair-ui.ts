// Chamboule-tout : l'écran (mise, visée, jauge de puissance, résultat). 3D : fair.ts · règles : fair-rules.ts
import { FAIR_CHEAT, fairBet, fairCheat, fairSettle, type State } from './game';
import { BALLS, BETS, GAUGE_PERIOD, MIN_POWER, PAYOUT, STACK, SWEET, payout, swayAt, throwError } from './fair-rules';
import type { SmokerScene } from './scene';

export interface FairHost {
  root: HTMLElement;
  scene: SmokerScene;
  state(): State;
  pause(): number;
  resume(speed: number): void;
  refresh(): void;
  save(): void;
}

export function setupFair(host: FairHost) {
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => host.root.querySelector<T>(sel)!;
  const box = $('[data-fair]');
  const betPanel = $('[data-fair-bet]');
  const hud = $('[data-fair-hud]');
  const result = $('[data-fair-result]');
  const cross = $('[data-fair-cross]');
  const gauge = $('[data-fair-power]');
  const flash = $('[data-tp]');

  let open = false;
  let prevSpeed = 0;
  let bet = 0;
  let lastBet = BETS[0];
  let balls = 0;
  let charging = false;
  let chargeT = 0;
  let power = 0;
  let playing = false;
  let settled = false;
  const aim = { x: 0, y: 0.25 };   // point visé sur la pyramide (mètres)
  let raf = 0;
  let last = 0;

  const fair = () => host.scene.fair!;
  let visitNet = 0; // gains − mises depuis l'arrivée au stand (pour la réplique de départ)
  /** Le forain parle (l'ambiance joue la réplique). Plusieurs choix : une au hasard. */
  const say = (...lines: string[]) => host.root.dispatchEvent(new CustomEvent('game:fair-voice', { detail: lines[Math.floor(Math.random() * lines.length)] }));
  const money = () => { $('[data-fair-money]').textContent = `${Math.floor(host.state().money)} €`; };
  const knocked = () => fair().standing.filter((st) => !st).length;

  function teleport(then: () => void) {
    flash.classList.remove('is-on'); void flash.offsetWidth; flash.classList.add('is-on');
    setTimeout(then, 280);
  }

  function show() {
    if (open) return;
    open = true;
    prevSpeed = host.pause();
    teleport(() => {
      host.scene.setMode('fair'); // crée le stand 3D à la première visite
      fair().setSecretUsed(host.state().fair.cheat);
      host.root.classList.add('is-fair');
      box.hidden = false;
      showBet();
      visitNet = 0;
      // Accueil : « Salut mon copain » la première fois, ensuite il te reconnaît
      setTimeout(() => (host.state().fair.played ? say('toi', 'salut', 'tout-le-monde-gagne') : say('salut')), 400);
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    });
  }

  function hide() {
    if (!open || playing) return;
    say(visitNet > 0 ? 'mes-sous' : 'tu-reviens-pas');
    teleport(() => {
      open = false;
      cancelAnimationFrame(raf);
      host.scene.setMode('square');
      host.root.classList.remove('is-fair');
      box.hidden = true;
      host.resume(prevSpeed);
      host.refresh();
    });
  }

  /* ---------- Mise ---------- */

  function showBet() {
    playing = false;
    hud.hidden = true; result.hidden = true; betPanel.hidden = false;
    fair().reset();
    const s = host.state();
    const all = Math.floor(s.money);
    betPanel.querySelector<HTMLElement>('[data-fair-bets]')!.innerHTML =
      BETS.map((b) => `<button type="button" class="btn btn-ghost btn-sm" data-fair-play="${b}" ${s.money < b ? 'disabled' : ''}>${b} €</button>`).join('') +
      `<button type="button" class="btn btn-primary btn-sm" data-fair-play="all" ${all < BETS[0] ? 'disabled' : ''}>Tout miser · ${all} €</button>`;
    const f = s.fair;
    betPanel.querySelector<HTMLElement>('[data-fair-stats]')!.textContent = f.played
      ? `${f.played} partie${f.played > 1 ? 's' : ''}, ${f.won} gagnée${f.won > 1 ? 's' : ''}, bilan ${f.net >= 0 ? '+' : ''}${f.net} €`
      : 'Première fois ? Vise le bas de la pyramide.';
    money();
  }

  function start(b: number) {
    const s = host.state();
    if (!Number.isFinite(b)) b = Math.floor(s.money); // « Tout miser » : calculé au moment du clic
    if (!fairBet(s, b)) return;
    const allIn = b >= Math.floor(s.money) - 1;
    bet = b; lastBet = b; balls = BALLS; playing = true; settled = false;
    if (b >= 500 || (allIn && b >= 100)) say('tirelire');
    else if (Math.random() < 0.5) say('tout-le-monde-gagne');
    fair().reset();
    betPanel.hidden = true; result.hidden = true; hud.hidden = false;
    $('[data-fair-bet-label]').textContent = `Mise : ${b} €`;
    updateHud();
    money();
    host.save();
  }

  function updateHud() {
    $('[data-fair-balls]').innerHTML = Array.from({ length: BALLS }, (_, i) => `<i class="${i < balls ? 'on' : ''}"></i>`).join('');
    $('[data-fair-down]').textContent = `${knocked()} / ${STACK.length}`;
    const m = payout(knocked());
    $('[data-fair-gain]').textContent = m ? `gain actuel : ×${String(m).replace('.', ',')}` : 'rien pour l’instant';
  }

  /* ---------- Lancer ---------- */

  function release() {
    if (!charging) return;
    charging = false;
    if (!playing || balls <= 0 || fair().busy) return;
    balls -= 1;
    const t = performance.now() / 1000;
    const err = throwError(power);
    const sway = swayAt(t);
    fair().throw(aim.x + sway.x + err.dx, aim.y + sway.y + err.dy, power, () => { setTimeout(() => { updateHud(); maybeEnd(); }, 900); });
    updateHud();
    $('[data-fair-hint]').textContent = power < MIN_POWER ? 'Trop mou : la balle tombe avant !' : power >= SWEET.from && power <= SWEET.to ? 'Lancer parfait !' : 'Pas tout à fait dans la zone verte…';
  }

  function maybeEnd() {
    if (!playing || settled) return;
    if (knocked() < STACK.length && balls > 0) return;
    settled = true;
    const s = host.state();
    const k = knocked();
    const mult = payout(k);
    const gain = fairSettle(s, bet, k, mult);
    fair().sfx(mult > 1 ? 'win' : mult > 0 ? 'clang' : 'lose');
    visitNet += gain - bet;
    setTimeout(() => (mult > 1 ? say('peluche') : mult > 0 ? say('cest-tout') : say('truquees', 'repete')), 700);
    playing = false;
    setTimeout(() => {
      hud.hidden = true; result.hidden = false;
      result.innerHTML = `
        <p class="eyebrow">${k} boîte${k > 1 ? 's' : ''} sur ${STACK.length} · mise ${bet} €</p>
        <h3>${mult > 1 ? `Gagné : +${gain} € !` : mult > 0 ? `${gain} € récupérés` : 'Perdu !'}</h3>
        <p>${mult >= 2 ? 'Tout est par terre. Le forain te regarde de travers.' : mult > 0 ? 'Une boîte résiste : le forain te rend la moitié. On remet ça ?' : 'Le forain empoche ta mise avec un grand sourire.'}</p>
        <div class="game-actions">
          <button type="button" class="btn btn-primary" data-fair-play="${lastBet}" ${s.money < lastBet ? 'disabled' : ''}>Rejouer · ${lastBet} €</button>
          <button type="button" class="btn btn-ghost" data-fair-change>Changer la mise</button>
          <button type="button" class="btn btn-ghost" data-fair-exit>Retour au fumoir</button>
        </div>`;
      money();
      host.save();
      host.refresh();
    }, 500);
  }

  /* ---------- Boucle : visée qui tangue, jauge qui oscille ---------- */

  function loop(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (charging) {
      chargeT += dt;
      const k = (chargeT / GAUGE_PERIOD) % 2;
      power = k < 1 ? k : 2 - k; // monte puis redescend
    }
    gauge.style.setProperty('--p', String(power));
    if (playing) {
      const t = now / 1000;
      const sway = swayAt(t);
      const p = fair().project(aim.x + sway.x, aim.y + sway.y);
      cross.style.left = `${p.x * 100}%`;
      cross.style.top = `${p.y * 100}%`;
      cross.hidden = false;
    } else cross.hidden = true;
    raf = requestAnimationFrame(loop);
  }

  /* ---------- Entrées ---------- */

  const stage = $('[data-fair-stage]');
  const setAim = (e: PointerEvent) => {
    const r = stage.getBoundingClientRect();
    const p = fair().unproject((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    aim.x = Math.max(-0.4, Math.min(0.4, p.x));
    aim.y = Math.max(-0.05, Math.min(0.7, p.y));
  };
  stage.addEventListener('pointermove', (e) => { if (playing) setAim(e); });
  // Code secret : 10 clics rapprochés sur le cochon en peluche secret
  let pigClicks = 0, pigLast = 0;
  const trySecretPig = (e: PointerEvent): boolean => {
    const r = stage.getBoundingClientRect();
    if (!fair().hitSecretPig((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)) return false;
    const now = performance.now();
    if (now - pigLast > 2500) pigClicks = 0; // trop lent : on recommence
    pigLast = now;
    pigClicks += 1;
    if (pigClicks < FAIR_CHEAT.clicks) return true; // aucune réaction visible : c'est un code secret
    pigClicks = 0;
    fair().explodePig(() => {
      if (!fairCheat(host.state())) return;
      money(); host.save(); host.refresh();
      // La phrase du forain, affichée par l'interface (toujours lisible, PC comme téléphone)
      const secret = $('[data-fair-secret]');
      secret.hidden = false;
      setTimeout(() => { secret.hidden = true; }, 3800);
    });
    return true;
  };

  stage.addEventListener('pointerdown', (e) => {
    if (open && trySecretPig(e)) { e.preventDefault(); return; }
    if (!playing || balls <= 0 || fair().busy) return;
    e.preventDefault();
    setAim(e);
    charging = true; chargeT = 0; power = 0;
    $('[data-fair-hint]').textContent = 'Relâche dans la zone verte !';
  });
  addEventListener('pointerup', () => { if (open) release(); });
  addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); hide(); return; }
    if (!playing) return;
    const step = 0.03;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') aim.x = Math.max(-0.4, aim.x - step);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') aim.x = Math.min(0.4, aim.x + step);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') aim.y = Math.min(0.7, aim.y + step);
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') aim.y = Math.max(-0.05, aim.y - step);
    else if (e.code === 'Space' && !e.repeat && balls > 0 && !fair().busy) { charging = true; chargeT = 0; power = 0; }
    else return;
    e.preventDefault();
  });
  addEventListener('keyup', (e) => { if (open && e.code === 'Space') { e.preventDefault(); release(); } });
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const play = t.closest<HTMLButtonElement>('[data-fair-play]');
    if (play && !play.disabled) return start(play.dataset.fairPlay === 'all' ? NaN : Number(play.dataset.fairPlay));
    if (t.closest('[data-fair-change]')) return showBet();
    if (t.closest('[data-fair-exit]')) return hide();
  });

  // Règles affichées une fois pour toutes
  $('[data-fair-rules]').innerHTML = `${BALLS} balles pour faire tomber les ${STACK.length} boîtes. ` +
    Object.entries(PAYOUT).sort((a, b) => Number(b[0]) - Number(a[0])).map(([n, m]) => `${n} boîtes : ${m === 1 ? 'mise remboursée' : m === 0.5 ? 'moitié de la mise' : `×${String(m).replace('.', ',')}`}`).join(' · ') +
    ' · moins : perdu. Vise, <strong>maintiens</strong> pour la puissance, <strong>relâche dans la zone verte</strong>.';

  return { open: show, close: hide, isOpen: () => open };
}
