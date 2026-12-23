// Ambiance sonore de la place : brouhaha de fête au fond, annonces du forain au micro quand le
// manège tourne, grésillement de la viande quand le couvercle du fumoir est ouvert.
// Les fichiers (public/sounds) ne sont chargés qu'au premier geste du joueur (règle des navigateurs).

import { getVolume, onVolume } from './volume';

export type UiSound = 'tap' | 'open' | 'close' | 'toggle-on' | 'toggle-off' | 'buy';
export type BedId = 'foule' | 'fete' | 'calme' | 'rabatteur' | 'combat' | 'boss' | 'dojo' | 'chamboule';
export interface AmbienceInput {
  open: boolean;      // stand ouvert : la fête bat son plein, le manège tourne
  mode: string;       // 'square' (place), 'dojo', 'brawl', 'fair', 'nuke'
  paused: boolean;    // jeu en pause (écran d'accueil, menus)
  sizzle: boolean | number; // couvercle ouvert avec de la viande sur la grille (nombre : intensité 0–1 selon la chaleur)
  muted: boolean;
  rabatteur?: boolean; // récompense de série : le rabatteur harangue la foule en continu
  background?: boolean; // bruits de fond activés (Réglages) ; absent = oui
  fight?: 'fight' | 'boss' | null; // combat en cours : musique de fond (U.R.S.S.A.F. ou autres combats)
  lesson?: boolean; // cours du dojo en cours (il a sa propre musique rythmée)
}

/** Volume visé de chaque couche, selon la situation (fonction pure, testée). */
/** Grésillement selon la chaleur du fumoir : rien sous 70 °C, plein à partir de 110 °C. */
export const sizzleHeat = (chamber: number) => Math.min(1, Math.max(0, (chamber - 70) / 40));

export function ambienceTargets(i: AmbienceInput) {
  // Ambiance de la place : elle reste pendant les combats (ils ont lieu sur la place),
  // coupée au dojo, au chamboule-tout et pendant la bombe
  const onSquare = i.mode === 'square' || i.mode === 'brawl';
  const duck = i.muted || !onSquare ? 0 : i.paused && i.mode === 'square' ? 0.55 : 1;
  const bg = i.background === false ? 0 : 1;
  return {
    beds: {
      // Fond volontairement discret (ça lasse vite) ; coupable dans les Réglages
      foule: (i.open ? 0.45 : 0) * duck * bg, // la foule seulement quand l'échoppe est ouverte
      fete: (i.open ? 0.28 : 0) * duck * bg,
      // Échoppe fermée : un murmure lointain, nettement plus bas (≈ −11 dB sous la foule)
      calme: (i.open ? 0 : 0.13) * duck * bg,
      rabatteur: (i.rabatteur ? (i.mode === 'brawl' ? 0.3 : 0.6) : 0) * duck, // plus discret pendant un combat
      // Musique de bagarre : au niveau du fond sonore, pour s'y mêler (les bruitages des cercles passent par-dessus)
      combat: i.fight === 'fight' && !i.muted ? FIGHT_LEVEL : 0,
      boss: i.fight === 'boss' && !i.muted ? FIGHT_LEVEL : 0,
      // Dojo : musique de fond (menu des cours, résultats), coupée pendant un cours pour ne pas brouiller le rythme
      dojo: i.mode === 'dojo' && !i.lesson && !i.muted ? DOJO_LEVEL : 0,
      // Chamboule-tout : son propre fond, au même niveau (le forain parle par-dessus)
      chamboule: i.mode === 'fair' && !i.muted ? DOJO_LEVEL : 0,
    } as Record<BedId, number>,
    sizzle: i.mode === 'square' && !i.muted ? 0.55 * (typeof i.sizzle === 'number' ? i.sizzle : i.sizzle ? 1 : 0) : 0,
    // Le forain n'annonce que pendant que le manège tourne, sur la place, jeu en marche
    // (pas d'annonce du forain pendant que le rabatteur crie : on ne les entendrait pas l'un l'autre)
    announcer: i.open && i.mode === 'square' && !i.paused && !i.muted && !i.rabatteur && i.background !== false,
  };
}

const FILES = {
  foule: 'ambiance-foule.mp3',
  fete: 'ambiance-fete.mp3',
  calme: 'ambiance-calme.mp3',
  sizzle: 'viande-grille.mp3',
  forain1: 'forain-1.mp3',
  forain2: 'forain-2.mp3',
  forain3: 'forain-3.mp3',
  caisse: 'caisse.mp3',
  rabatteur: 'rabatteur.mp3',
  combat: 'combat.mp3',
  boss: 'boss-urssaf.mp3',
  dojo: 'dojo-fond.mp3',
  chamboule: 'chamboule-fond.mp3',
  vs: 'vs.mp3',
  // Interface : sons Kenney « Interface Sounds » (CC0), voir public/sounds/ui/LICENSE-kenney.txt
  uiClic1: 'ui/clic-1.wav',
  uiClic2: 'ui/clic-2.wav',
  uiOuvrir: 'ui/ouvrir.wav',
  uiFermer: 'ui/fermer.wav',
  uiCocheOn: 'ui/coche-on.wav',
  uiCocheOff: 'ui/coche-off.wav',
  uiAchat: 'ui/achat.wav',
} as const;
type FileId = keyof typeof FILES;
/** Niveau des musiques de combat (≈ celui de la foule, pour qu'elles se fondent dans le fond). */
export const FIGHT_LEVEL = 0.55;
/** Niveau de la musique de fond du dojo. */
export const DOJO_LEVEL = 0.45;
/** Répliques du forain du chamboule-tout (enregistrées au mégaphone). */
export const FAIR_LINES = ['salut', 'toi', 'tout-le-monde-gagne', 'tirelire', 'peluche', 'cest-tout', 'truquees', 'repete', 'mes-sous', 'tu-reviens-pas'] as const;
export type FairLine = (typeof FAIR_LINES)[number];
const VOICES: FileId[] = ['forain1', 'forain2', 'forain3'];
const BASE = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}sounds/`;

export class Ambience {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buffers: Partial<Record<FileId, AudioBuffer>> = {};
  private layers = new Map<BedId | 'sizzle', GainNode>();
  private voiceGain!: GainNode;
  private nextVoice = 15 + Math.random() * 12; // première annonce peu après l'ouverture
  private lastVoice: FileId | null = null;
  private voicePlaying = false;
  private started = false;
  private lastCash = -1;
  private lastUi = -1;
  private music = new Map<'combat' | 'boss', { buf: AudioBuffer; g: GainNode; src: AudioBufferSourceNode }>();
  private lastFight: AmbienceInput['fight'] = null;
  private clicAlt = false;

  /** À appeler depuis un geste du joueur (clic, touche) : crée le contexte audio et charge les sons. */
  start() {
    if (this.started) { void this.ctx?.resume(); return; }
    this.started = true;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.voiceGain = ctx.createGain();
    this.voiceGain.gain.value = 0.5;
    this.voiceGain.connect(this.master);
    this.master.gain.setTargetAtTime(getVolume(), ctx.currentTime, 1.2); // arrivée en douceur
    onVolume((v) => this.master.gain.setTargetAtTime(v, ctx.currentTime, 0.05));
    void ctx.resume();
    document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx.suspend(); else void ctx.resume(); });
    for (const id of Object.keys(FILES) as FileId[]) void this.load(id);
    for (const line of FAIR_LINES) void this.loadFair(line);
  }

  private fairBuffers = new Map<FairLine, AudioBuffer>();
  private fairSrc: AudioBufferSourceNode | null = null;

  private async loadFair(line: FairLine) {
    try {
      const res = await fetch(`${BASE}forain-cb/${line}.mp3`);
      this.fairBuffers.set(line, await this.ctx!.decodeAudioData(await res.arrayBuffer()));
    } catch { /* réplique manquante : le forain se tait */ }
  }

  /** Le forain du chamboule-tout lance une réplique (la précédente est coupée s'il parlait encore). */
  fairVoice(line: FairLine, muted: boolean) {
    const ctx = this.ctx;
    const buf = this.fairBuffers.get(line);
    if (!ctx || !buf || ctx.state !== 'running' || muted) return;
    try { this.fairSrc?.stop(); } catch { /* déjà fini */ }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 0.75;
    src.connect(g).connect(this.master);
    src.start();
    this.fairSrc = src;
  }

  private async load(id: FileId) {
    try {
      const res = await fetch(BASE + FILES[id]);
      const buf = await this.ctx!.decodeAudioData(await res.arrayBuffer());
      this.buffers[id] = buf;
      if (id === 'foule' || id === 'fete' || id === 'calme' || id === 'rabatteur' || id === 'dojo' || id === 'chamboule' || id === 'sizzle') this.loop(id, buf);
      if (id === 'combat' || id === 'boss') this.loop(id, buf, true);
    } catch { /* son manquant ou navigateur sans décodeur : le jeu reste muet, sans erreur */ }
  }

  /** Couche en boucle (volume réglé ensuite par `update`). Marges pour éviter le blanc de l'encodeur MP3. */
  private loop(id: BedId | 'sizzle', buf: AudioBuffer, music = false) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(this.master);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(g);
    if (music) {
      // Musiques déjà bouclées par leur auteur : boucle complète, on les relance du début à chaque combat
      this.music.set(id as 'combat' | 'boss', { buf, g, src });
      src.start(0);
    } else {
      src.loopStart = 0.06;
      src.loopEnd = buf.duration - 0.06;
      // Les fonds démarrent à un endroit au hasard, pour ne pas entendre toujours le même début
      src.start(0, id === 'sizzle' ? 0.06 : 0.06 + Math.random() * (buf.duration - 0.2));
    }
    this.layers.set(id, g);
  }

  private playVoice() {
    const ctx = this.ctx!;
    const choices = VOICES.filter((v) => this.buffers[v] && v !== this.lastVoice);
    if (!choices.length) return;
    const id = choices[Math.floor(Math.random() * choices.length)];
    this.lastVoice = id;
    const src = ctx.createBufferSource();
    src.buffer = this.buffers[id]!;
    // Haut-parleur du manège : un peu sur le côté, un peu lointain
    const pan = ctx.createStereoPanner?.();
    const tone = ctx.createBiquadFilter();
    tone.type = 'highpass';
    tone.frequency.value = 180;
    if (pan) { pan.pan.value = 0.35; src.connect(tone).connect(pan).connect(this.voiceGain); } else src.connect(tone).connect(this.voiceGain);
    this.voicePlaying = true;
    src.onended = () => { this.voicePlaying = false; };
    src.start();
  }

  /** Bruit de caisse : un produit vient d'être vendu (seulement sur la place, son activé). */
  cash(input: Pick<AmbienceInput, 'mode' | 'muted'>) {
    const ctx = this.ctx;
    const buf = this.buffers.caisse;
    if (!ctx || !buf || ctx.state !== 'running' || input.muted || input.mode !== 'square') return;
    if (ctx.currentTime - this.lastCash < 0.25) return; // deux ventes d'un coup : un seul « ding »
    this.lastCash = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.96 + Math.random() * 0.08; // jamais tout à fait le même
    const g = ctx.createGain();
    g.gain.value = 0.55;
    src.connect(g).connect(this.master);
    src.start();
  }

  /**
   * Sons d'interface (Kenney, CC0) : clic sur un bouton, ouverture et fermeture d'un menu,
   * case cochée ou décochée, achat. Ils suivent le volume général ; si un fichier manque,
   * un petit « tic » synthétisé le remplace.
   */
  ui(kind: UiSound, muted: boolean) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || muted) return;
    const now = ctx.currentTime;
    if (now - this.lastUi < 0.04) return; // double déclenchement (clic + fermeture) : un seul son
    this.lastUi = now;
    const file: FileId = kind === 'open' ? 'uiOuvrir' : kind === 'close' ? 'uiFermer' : kind === 'toggle-on' ? 'uiCocheOn'
      : kind === 'toggle-off' ? 'uiCocheOff' : kind === 'buy' ? 'uiAchat' : (this.clicAlt = !this.clicAlt) ? 'uiClic1' : 'uiClic2';
    const buf = this.buffers[file];
    const g = ctx.createGain();
    g.connect(this.master);
    if (buf) {
      g.gain.value = kind === 'buy' ? 0.3 : 0.4;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(g);
      src.start();
      return;
    }
    // Repli : « tic » synthétisé
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1400, now);
    o.frequency.exponentialRampToValueAtTime(1100, now + 0.06);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.06, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    o.connect(g);
    o.start(now);
    o.stop(now + 0.1);
  }

  /** Petite musique de l'écran VS, au lancement de chaque combat ou cours (≈ 3 s). */
  vs(muted: boolean) {
    const ctx = this.ctx;
    const buf = this.buffers.vs;
    if (!ctx || !buf || ctx.state !== 'running' || muted) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    src.connect(g).connect(this.master);
    src.start();
  }

  /** Repart du début de la musique au lancement d'un combat (le volume monte ensuite en fondu). */
  private restartMusic(id: 'combat' | 'boss') {
    const m = this.music.get(id);
    if (!m || !this.ctx) return;
    try { m.src.stop(); } catch { /* déjà arrêtée */ }
    const src = this.ctx.createBufferSource();
    src.buffer = m.buf;
    src.loop = true;
    src.connect(m.g);
    src.start(0);
    m.src = src;
  }

  /** Chaque image : règle les volumes en fondu et déclenche les annonces du forain. */
  update(dt: number, input: AmbienceInput) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ambienceTargets(input);
    const now = ctx.currentTime;
    if (input.fight && input.fight !== this.lastFight) this.restartMusic(input.fight === 'boss' ? 'boss' : 'combat');
    this.lastFight = input.fight ?? null;
    for (const [id, g] of this.layers) {
      let v = id === 'sizzle' ? t.sizzle : t.beds[id];
      if ((id === 'foule' || id === 'fete' || id === 'calme') && this.voicePlaying) v *= 0.7; // la foule baisse un peu quand le forain parle
      g.gain.setTargetAtTime(v, now, id === 'combat' || id === 'boss' || id === 'dojo' || id === 'chamboule' ? 0.5 : input.muted || input.mode !== 'square' ? 0.08 : id === 'sizzle' ? 0.12 : 0.8);
    }
    // Son coupé : le forain se tait aussi, tout de suite
    this.voiceGain.gain.setTargetAtTime(input.muted || input.mode !== 'square' ? 0 : 0.5, now, 0.05);
    if (!t.announcer) return;
    this.nextVoice -= dt;
    if (this.nextVoice <= 0 && !this.voicePlaying) {
      this.playVoice();
      this.nextVoice = 35 + Math.random() * 40; // une annonce toutes les 35 à 75 s
    }
  }
}
