// Tutoriel guidé : un projecteur sur un élément (interface ou objet 3D) et une carte d'explication.
// Phase 1 : le fumoir. Phase 2 : voleurs, dojo, série. Affiché une seule fois (mémorisé dans le navigateur),
// rejouable à volonté depuis Réglages.
import { BOSSES, STREAK_REWARDS, INSTA } from './game';
import type { SmokerScene } from './scene';

export interface TutoStep {
  title: string;
  text: string;
  /** Sélecteurs CSS (le premier visible gagne) ou objet 3D (`3d:firebox`, `3d:lid`…). Sans cible : carte centrée. */
  target?: string;
}

export type TutoId = 'base' | 'phase2';
const SEEN_KEY = (id: TutoId) => `low-slow-tuto-${id}`;
/** Le tuto a-t-il déjà été vu sur ce navigateur ? (localStorage : survit aux rechargements et aux nouvelles parties) */
export const tutoSeen = (id: TutoId) => { try { return localStorage.getItem(SEEN_KEY(id)) === '1'; } catch { return false; } };
const markSeen = (id: TutoId) => { try { localStorage.setItem(SEEN_KEY(id), '1'); } catch { /* sans importance */ } };

export const TUTO_BASE: TutoStep[] = [
  { title: 'Bienvenue au fumoir', text: 'Tu reprends le smoker d’Éric pour la fête du village. Une minute de visite, et tu sais tout. <em>Le temps est en pause pendant le tuto.</em>' },
  { title: 'La température', target: '.game-gauge', text: 'Garde la chambre entre <strong>105 et 140 °C</strong>. Trop froid, la cuisson n’avance presque plus ; trop chaud, la viande brûle. Le fumoir est lourd : il chauffe et refroidit lentement, anticipe. En dessous, la <strong>fumée</strong> : bleue c’est bon, blanche elle rend la viande amère et coûte des étoiles (chaque pièce affiche sa qualité de fumée : elle pulse tant que la viande en prend, jusqu’à 60 °C à cœur ; cuite couvercle ouvert, sans fumée, c’est 1 étoile max).' },
  { title: 'Le foyer', target: '3d:firebox', text: '<strong>Clique (ou tape) sur le foyer</strong> pour remettre une bûche. Sans bois, le feu meurt. Touche <kbd>B</kbd> au clavier.' },
  { title: 'Le tas de bois', target: '3d:woodpile', text: 'Les bûches empilées à côté du fumoir (tourne la caméra si tu ne les vois pas), c’est ton stock : un clic dessus met aussi une bûche au feu. Quand il fond, rachète des bûches dans <strong>Acheter</strong>.' },
  { title: 'Le clapet d’air', target: '3d:damper', text: '<strong>Fais glisser la manette rouge.</strong> À gauche (fermé) : le bois dure plus, mais la fumée s’encrasse. À droite (ouvert) : plus chaud, plus propre, plus gourmand en bois.' },
  { title: 'Le couvercle', target: '3d:lid', text: '<strong>Clique sur le fût</strong> pour l’ouvrir ou le fermer : c’est là que tu poses et sors les pièces. Ouvert, la chaleur s’échappe : referme vite.' },
  { title: 'Acheter', target: '[data-act="open"][data-arg="shop"]', text: 'La viande crue part au <strong>frigo</strong>, le bois au tas. Plus la pièce est grosse, plus la cuisson est longue… et plus elle rapporte.' },
  { title: 'La grille', target: '.gp-sheet[data-sheet="grid"], [data-msheet="grid"]', text: 'Couvercle ouvert, clique une pièce du frigo pour la poser. La barre montre la cuisson : sors la pièce quand elle passe le <strong>repère</strong> (à point), qui n’est pas au même endroit selon la viande. Avant 45 % de la barre, elle est trop crue : le bouton devient « Jeter ». Oubliée, la barre file vers le <strong>rouge</strong> : au bout, la pièce est brûlée et part à la poubelle. Une <strong>barre rayée noir et rouge</strong> veut dire que le fumoir dépasse 140 °C : si elle rejoint la barre de cuisson, la pièce est brûlée.' },
  { title: 'Le stand', target: '.gp-sheet[data-sheet="stand"], [data-msheet="stand"]', text: 'Les clients font la queue au stand. <strong>Sers-les</strong> (bouton « Servir » ou clic sur le client en 3D) avant que leur patience ne s’épuise. Le jour 0 est une journée de <strong>préparation</strong> : pas de clients, le stand ouvre le jour 1 à 11 h.' },
  { title: 'Les améliorations', target: '[data-act="open"][data-arg="tree"]', text: 'L’arbre de compétences : plus de place sur la grille, sondes, meilleur bois… et en fin de jeu, une <strong>équipe</strong> qui travaille pour toi.' },
  { title: 'Le temps', target: '.game-speed', text: 'Pause, ×1, ×2, ×4. Le bouton <strong>? Aide</strong> rappelle tous les gestes et raccourcis, et <strong>Réglages</strong> permet de revoir ce tuto.' },
  { title: 'Ton fil rouge', target: '.gp-coach', text: 'Perdu ? La ligne <strong>« À faire »</strong> te dit toujours la prochaine chose utile. À toi de jouer !' },
];

export const TUTO_PHASE2: TutoStep[] = [
  { title: 'Phase 2 : défendre la couronne', text: 'Te voilà roi du barbecue, et ça attire les convoitises. Cette phase est une <strong>parodie</strong> : des voleurs, un dojo, des boss… Voici comment ça marche.' },
  { title: 'Les voleurs', target: '.game-stage', text: 'Toutes les 8 à 16 heures de jeu, un voleur vise ta caisse. Une alerte affiche son niveau, <strong>ta puissance</strong> et la <strong>précision exigée</strong>. Choisis <strong>« Bagarre ! »</strong> ou <strong>« Laisser filer »</strong> (il part avec une partie de la caisse). Chaque victoire d’affilée rend le suivant <strong>plus fort</strong> ; une défaite remet la série, et les voleurs, à zéro.' },
  { title: 'La bagarre', text: 'Un combat, c’est un <strong>jeu de rythme</strong> : touche la flèche indiquée (ou le cercle) quand l’anneau se referme. Atteins la précision exigée pour mettre le voleur KO. Rate, et il file avec le butin.' },
  { title: 'Le dojo', target: '[data-f="dojoBtn"]', text: 'Inscris-toi dans l’arbre <strong>Combat</strong> (jiu-jitsu, boxe thaï, puis MMA), puis passe tes ceintures au dojo : même jeu de rythme, <strong>70 %</strong> pour valider. Chaque ceinture augmente ta <strong>puissance</strong> (max 17,5), et les combats deviennent bien plus faciles.' },
  { title: 'La série', target: '.ks-hud', text: `Chaque victoire d’affilée fait monter ta série ; une défaite ou un voleur qu’on laisse filer la remet à zéro. Récompenses automatiques : ${STREAK_REWARDS.map((r) => `<strong>${r.at}</strong> ${r.name}`).join(', ')}.` },
  { title: 'Les boss', text: `Aux victoires 8, 9 et 10, ce sont des boss : ${[8, 9, 10].map((b) => `<strong>${BOSSES[b].name}</strong>`).join(', ')}. Plus durs, mais ta puissance fait baisser la précision exigée.` },
  { title: 'Accélérer la série', target: '[data-act="open"][data-arg="tree"]', text: `Dans l’arbre, onglet <strong>Série</strong> : la <strong>${INSTA.name}</strong> (${INSTA.cost.toLocaleString('fr-FR')} €) débloque « Appeler un voleur », pour enchaîner les combats sans attendre.` },
  { title: 'Et au bout…', text: 'À la 10<sup>e</sup> victoire, la <strong>bombe atomique au fumé</strong> est prête. La lancer termine la partie (nouvelle partie obligatoire). D’ici là, le fumoir et le chamboule-tout tournent toujours. Bonne chance !' },
];

export interface TutoHost { root: HTMLElement; scene: SmokerScene; pause(): number; resume(speed: number): void }

export function setupTutorial(host: TutoHost) {
  const el = document.createElement('div');
  el.className = 'tuto';
  el.hidden = true;
  el.innerHTML = `
    <div class="tuto-hole" data-tuto-hole></div>
    <div class="tuto-card" role="dialog" aria-modal="true" aria-labelledby="tuto-title">
      <p class="tuto-step" data-tuto-step></p>
      <h3 id="tuto-title" data-tuto-title></h3>
      <p class="tuto-text" data-tuto-text></p>
      <div class="tuto-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-tuto="skip">Passer</button>
        <span class="tuto-sp"></span>
        <button type="button" class="btn btn-ghost btn-sm" data-tuto="prev">Précédent</button>
        <button type="button" class="btn btn-primary btn-sm" data-tuto="next">Suivant</button>
      </div>
    </div>`;
  host.root.appendChild(el);
  const hole = el.querySelector<HTMLElement>('[data-tuto-hole]')!;
  const card = el.querySelector<HTMLElement>('.tuto-card')!;
  const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;

  let steps: TutoStep[] = [];
  let i = 0;
  let id: TutoId = 'base';
  let speed = 0;
  let raf = 0;
  let open = false;

  const visible = (e: HTMLElement) => {
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(e);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  function targetRect(t?: string): { x: number; y: number; w: number; h: number } | null {
    if (!t) return null;
    if (t.startsWith('3d:')) return host.scene.screenRect(t.slice(3));
    for (const sel of t.split(',')) {
      const e = host.root.querySelector<HTMLElement>(sel.trim());
      if (e && visible(e)) { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
    }
    return null;
  }

  function place() {
    const r = targetRect(steps[i]?.target);
    const vw = innerWidth, vh = innerHeight, pad = 6;
    if (!r) {
      hole.classList.add('is-none');
      card.style.left = `${Math.max(12, (vw - card.offsetWidth) / 2)}px`;
      card.style.top = `${Math.max(12, (vh - card.offsetHeight) / 2)}px`;
    } else {
      hole.classList.remove('is-none');
      Object.assign(hole.style, { left: `${r.x - pad}px`, top: `${r.y - pad}px`, width: `${r.w + pad * 2}px`, height: `${r.h + pad * 2}px` });
      // La carte se place sous la cible, ou au-dessus, ou à côté ; toujours dans l'écran
      const cw = card.offsetWidth, ch = card.offsetHeight, m = 14;
      let top: number;
      if (r.y + r.h + pad + m + ch < vh) top = r.y + r.h + pad + m;
      else if (r.y - pad - m - ch > 0) top = r.y - pad - m - ch;
      else top = r.y + r.h / 2 > vh / 2 ? 12 : vh - ch - 12; // cible très haute : carte en haut ou en bas
      let left = r.x + r.w / 2 - cw / 2;
      // Cible haute qui prend tout l'écran (scène) : on met la carte à côté si on a la place
      if (r.h > vh * 0.6 && r.x + r.w + m + cw < vw) { left = r.x + r.w + m; top = (vh - ch) / 2; }
      card.style.left = `${Math.min(vw - cw - 12, Math.max(12, left))}px`;
      card.style.top = `${Math.min(vh - ch - 12, Math.max(12, top))}px`;
    }
    raf = requestAnimationFrame(place); // suit la caméra et les changements de mise en page
  }

  function show() {
    const st = steps[i];
    q('[data-tuto-step]').textContent = `${id === 'phase2' ? 'Phase 2 · ' : ''}Étape ${i + 1} / ${steps.length}`;
    q('[data-tuto-title]').textContent = st.title;
    q('[data-tuto-text]').innerHTML = st.text;
    q<HTMLButtonElement>('[data-tuto="prev"]').disabled = i === 0;
    q('[data-tuto="next"]').textContent = i === steps.length - 1 ? 'C’est parti !' : 'Suivant';
    card.classList.remove('is-in'); void card.offsetWidth; card.classList.add('is-in');
  }

  function start(which: TutoId) {
    if (open) return;
    id = which;
    steps = which === 'phase2' ? TUTO_PHASE2 : TUTO_BASE;
    i = 0;
    open = true;
    speed = host.pause();
    el.hidden = false;
    show();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(place);
    q<HTMLButtonElement>('[data-tuto="next"]').focus();
  }
  function end() {
    if (!open) return;
    open = false;
    markSeen(id);
    el.hidden = true;
    cancelAnimationFrame(raf);
    host.resume(speed || 1);
  }
  const go = (d: number) => { const n = i + d; if (n < 0) return; if (n >= steps.length) return end(); i = n; show(); };

  el.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-tuto]')?.dataset.tuto;
    if (a === 'next') go(1); else if (a === 'prev') go(-1); else if (a === 'skip') end();
  });
  addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') end();
    else if (e.key === 'ArrowRight' || e.key === 'Enter') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, { capture: true });

  return {
    start,
    /** Lance le tuto s'il n'a encore jamais été vu sur ce navigateur. */
    maybe(which: TutoId) { if (!tutoSeen(which)) start(which); },
    isOpen: () => open,
  };
}
