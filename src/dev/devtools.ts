// Banc de test : affichage du menu (tiroir latéral). Les outils sont dans tools.ts.
import { SECTIONS, type Api, type Tool } from './tools';
import { clockLabel, dayOf } from '../scripts/smoker-game/game';

const root = document.querySelector<HTMLElement & { game?: Api }>('[data-game]');
const drawer = document.querySelector<HTMLElement>('[data-dev]');
if (root && drawer) {
  if (root.game) mount(root.game, drawer);
  else root.addEventListener('game:ready', (e) => mount((e as CustomEvent<Api>).detail, drawer), { once: true });
}

function mount(api: Api, drawer: HTMLElement) {
  const body = drawer.querySelector<HTMLElement>('[data-dev-body]')!;
  const log = drawer.querySelector<HTMLElement>('[data-dev-log]')!;
  const inspect = drawer.querySelector<HTMLElement>('[data-dev-state]')!;
  const search = drawer.querySelector<HTMLInputElement>('[data-dev-search]')!;
  const status = drawer.querySelector<HTMLElement>('[data-dev-status]')!;
  const tools: { tool: Tool; el: HTMLElement; input?: HTMLInputElement }[] = [];

  const note = (text: string) => {
    const p = document.createElement('p');
    p.textContent = `${clockLabel(api.state)} · ${text}`;
    log.prepend(p);
    while (log.children.length > 30) log.lastElementChild!.remove();
  };

  // Construction des sections
  let open: string[] = [];
  try { open = JSON.parse(localStorage.getItem('dev-open-sections') ?? '["scenarios","temps"]'); } catch { /* défaut */ }
  for (const sec of SECTIONS) {
    const det = document.createElement('details');
    det.className = 'dev-sec';
    det.open = open.includes(sec.id);
    det.innerHTML = `<summary>${sec.title} <span>${sec.tools.length}</span></summary><div class="dev-tools"></div>`;
    det.addEventListener('toggle', () => {
      const ids = [...body.querySelectorAll<HTMLDetailsElement>('details')].filter((d) => d.open).map((d) => d.dataset.id);
      try { localStorage.setItem('dev-open-sections', JSON.stringify(ids)); } catch { /* sans importance */ }
    });
    det.dataset.id = sec.id;
    const box = det.querySelector<HTMLElement>('.dev-tools')!;
    for (const tool of sec.tools) {
      const el = document.createElement('div');
      el.className = `dev-tool dev-tool--${tool.kind}`;
      el.dataset.search = `${sec.title} ${tool.label}`.toLowerCase();
      if (tool.kind === 'action') {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = tool.label;
        if (tool.hint) b.title = tool.hint;
        b.addEventListener('click', () => {
          try { const msg = tool.run(api); note(typeof msg === 'string' ? msg : tool.label); }
          catch (err) { note(`Erreur : ${(err as Error).message}`); console.error(err); }
        });
        el.append(b);
        tools.push({ tool, el });
      } else {
        const label = document.createElement('label');
        const input = document.createElement('input');
        if (tool.kind === 'number') {
          input.type = 'number';
          if (tool.min !== undefined) input.min = String(tool.min);
          if (tool.max !== undefined) input.max = String(tool.max);
          input.step = String(tool.step ?? 1);
          input.addEventListener('change', () => {
            const v = Number(input.value);
            if (Number.isFinite(v)) { api.mutate((s) => tool.set(s, v)); note(`${tool.label} = ${v}`); }
          });
        } else {
          input.type = 'checkbox';
          input.addEventListener('change', () => { api.mutate((s) => tool.set(s, input.checked)); note(`${tool.label} : ${input.checked ? 'oui' : 'non'}`); });
        }
        label.append(document.createTextNode(tool.label), input);
        el.append(label);
        tools.push({ tool, el, input });
      }
      box.append(el);
    }
    body.append(det);
  }

  // Recherche
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    for (const { el } of tools) el.hidden = !!q && !el.dataset.search!.includes(q);
    for (const det of body.querySelectorAll<HTMLDetailsElement>('details')) {
      const any = [...det.querySelectorAll<HTMLElement>('.dev-tool')].some((t) => !t.hidden);
      det.hidden = !any;
      if (q && any) det.open = true;
    }
  });

  // Ouvrir / fermer le tiroir avec le bouton ou la touche ²/`
  const toggle = () => drawer.classList.toggle('is-closed');
  drawer.querySelector('[data-dev-toggle]')!.addEventListener('click', toggle);
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === '²' || e.key === '`') { e.preventDefault(); toggle(); }
  });

  // Rafraîchissement des champs, du statut et de l'inspecteur
  let fps = 0, frames = 0, last = performance.now();
  const loop = (now: number) => { frames++; if (now - last > 1000) { fps = frames; frames = 0; last = now; } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  setInterval(() => {
    const s = api.state;
    for (const { tool, input } of tools) {
      if (!input || document.activeElement === input) continue;
      if (tool.kind === 'number') input.value = String(tool.get(s));
      if (tool.kind === 'toggle') input.checked = tool.get(s);
    }
    status.textContent = `Jour ${dayOf(s)} ${clockLabel(s)} · ×${api.speed} · ${Math.round(s.temp)} °C · ${Math.floor(s.money)} € · ${fps} i/s · ${api.history.length} points de retour`;
    const det = inspect.closest('details')!;
    if (det.open) inspect.textContent = JSON.stringify(s, (_k, v) => (typeof v === 'number' ? +v.toFixed(3) : v), 2);
  }, 250);

  note('Banc de test prêt');
}
