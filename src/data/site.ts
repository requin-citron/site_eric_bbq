// Contenu du site : textes fournis dans img_src/text.md, photos du client.
import logo from '../assets/brand/logo.png';
import assiette from '../assets/photos/assiette-porc-oeuf.jpg';
import baton1 from '../assets/photos/baton-1.jpg';
import baton2 from '../assets/photos/baton-2.jpg';
import batonFumee from '../assets/photos/baton-fumee.jpg';
import clients from '../assets/photos/clients-boutique.jpg';
import epaule from '../assets/photos/epaule-grille.jpg';
import etal from '../assets/photos/etal.jpg';
import feu from '../assets/photos/feu-gros-plan.jpg';
import filet from '../assets/photos/filet-mignon-suspendu.jpg';
import filet2 from '../assets/photos/filet-mignon-suspendu-2.jpg';
import firebox from '../assets/photos/firebox.jpg';
import fumoirChambre from '../assets/photos/fumoir-chambre.jpg';
import fumoirFumee from '../assets/photos/fumoir-fumee.jpg';
import poitrine from '../assets/photos/poitrine-suspendue.jpg';
import saucisses from '../assets/photos/saucisses-suspendues.jpg';
import smokerAbri from '../assets/photos/smoker-abri.jpg';
import smokerRemorque from '../assets/photos/smoker-remorque.jpg';
import thermometre from '../assets/photos/thermometre.jpg';
import ericService from '../assets/photos/eric-service.jpg';

export const photos = {
  assiette, baton1, baton2, batonFumee, clients, epaule, etal, feu, filet, filet2,
  ericService, firebox, fumoirChambre, fumoirFumee, poitrine, saucisses, smokerAbri, smokerRemorque, thermometre,
};

export type Img = ImageMetadata;
export type Point = { title: string; text?: string };

export const brand = {
  name: 'Barbecue d’Éric',
  tagline: 'Low & slow · fumé au chêne',
  baseline: 'Artisan transformateur de viandes fumées au feu de bois de chêne',
  region: 'Côtes-d’Armor & Bretagne',
  services: 'Événements, rassemblements, marchés & vente directe',
  logo,
  nav: [
    { label: 'Éric', href: '/#eric' },
    { label: 'Les viandes', href: '/#viandes' },
    { label: 'À emporter', href: '/#emporter' },
    { label: 'Événements', href: '/evenements/' },
    { label: 'Le jeu', href: '/jeu/' },
  ],
  cta: { label: 'Contact', href: '/contact/' },
};

export const hero = {
  eyebrow: `${brand.region} · ${brand.services}`,
  title: brand.name,
  lede: `${brand.baseline}.`,
  text: 'Du porc local (élevé sur paille, filière labellisée), fumé lentement dans un offset smoker sur remorque. Servi chaud en barquettes sur site ou emporté sous vide.',
  image: batonFumee,
  imageAlt: 'Pièces de porc suspendues à un bâton dans la fumée du smoker',
  actions: [
    { label: 'Découvrir les viandes', href: '#viandes', variant: 'primary' },
    { label: 'À emporter', href: '#emporter', variant: 'ghost' },
  ],
};

// Page /evenements/ : en-tête pour les organisateurs
export const heroEvents = {
  eyebrow: 'Organisateurs · ' + brand.services,
  title: 'Le smoker sur votre événement',
  lede: '1,6 tonne d’acier, du chêne breton et du porc local : un repère pour le public, une file qui se forme, et de quoi nourrir 300 affamés.',
  text: 'Remorque autonome, préparation en atelier, barquettes servies chaudes sur site.',
  image: firebox,
  imageAlt: 'Bûches de chêne en flammes dans la firebox du smoker',
  actions: [
    { label: 'Ce que ça change pour vous', href: '#organisateurs', variant: 'primary' },
    { label: 'Fiche technique', href: '#technique', variant: 'ghost' },
  ],
};

// Encarts de liaison entre les deux pages
export const calloutEvents = {
  id: 'organiser',
  eyebrow: 'Organisateurs',
  title: 'Vous organisez un événement ?',
  text: 'Concert, course, rassemblement ou marché : le smoker s’installe en autonomie et nourrit votre public sans alourdir votre logistique.',
  image: smokerRemorque,
  imageAlt: 'Le smoker offset sur sa remorque',
  action: { label: 'Voir l’offre organisateurs', href: '/evenements/' },
};

export const calloutContact = {
  id: 'reserver',
  eyebrow: 'Réserver',
  title: 'Une date en tête ?',
  text: 'Parlez-moi de votre événement : date, lieu, nombre de personnes attendues. Je reviens vers vous avec une proposition.',
  image: feu,
  imageAlt: 'Bûches de chêne en flammes',
  action: { label: 'Me contacter', href: '/contact/' },
};

export const ribbon = [
  'Fumé au chêne breton',
  'Porc local élevé sur paille',
  'Poitrine fumée 12 h',
  'Low & slow',
  'Côtes-d’Armor & Bretagne',
];

export const badges = ['Chêne breton', 'Porc élevé sur paille', 'Fumé 12 h', 'Sous vide', 'Low & slow'];

// Présentation d'Éric (bio détaillée à compléter avec lui)
export const eric = {
  id: 'eric',
  eyebrow: 'Derrière le smoker',
  title: 'Éric, artisan du feu de bois',
  quote: 'Vous gérez le public, je gère la braise.',
  text: 'Du porc local, du chêne breton et du temps. Pas de sauce qui noie le produit — juste le bois et la matière.',
  facts: [
    { label: 'Métier', value: 'Artisan transformateur de viandes fumées' },
    { label: 'Bois', value: 'Chêne breton' },
    { label: 'Viande', value: 'Porc local élevé sur paille' },
    { label: 'Zone', value: 'Côtes-d’Armor & Bretagne' },
  ],
  image: ericService,
  imageAlt: 'Éric sert du porc effiloché aux clients, à côté de son smoker',
  caption: 'Au service, à côté du smoker',
};

// 1. Le Totem visuel
export const totem = {
  id: 'totem',
  eyebrow: 'Le totem visuel',
  title: '1,6 tonne d’acier au cœur du site',
  image: smokerRemorque,
  imageAlt: 'Le smoker offset sur sa remorque',
  points: [
    { title: 'Un repère immédiat.', text: 'Avant même d’ouvrir le programme, tout le monde sait où bat le cœur de l’événement.' },
    { title: 'Des flux apaisés.', text: 'Là où d’autres stands se ressemblent, le smoker pose un repère net entre deux temps forts.' },
    { title: 'Un aimant à objectifs.', text: 'Les visiteurs cadrent la bête, partagent, en parlent : le bouche-à-oreille démarre avant la première bouchée.' },
    { title: 'Un feu tenu.', text: 'Tirage maîtrisé, chaleur propre, pas de nuage envahissant pour les voisins : le spectacle reste dans l’assiette.' },
  ] as Point[],
};

// 2. L'appel
export const appel = {
  id: 'appel',
  eyebrow: 'L’appel',
  title: 'L’appel qui fait tourner les têtes (et les talons)',
  image: feu,
  imageAlt: 'Bûches de chêne en flammes dans la firebox',
  items: [
    { title: 'La pub qui flotte avant l’enseigne.', text: 'Le chêne breton et la viande qui caramélise font le tour du site en dix minutes. Les curieux s’approchent, la file se forme.' },
    { title: 'Après l’effort, le vrai.', text: 'Debout depuis des heures, le public veut du chaud, du franc, du consistant. Une assiette dont on reparle sur la route du retour.' },
  ] as Point[],
};

// 3. Le porc
export type Product = { name: string; desc?: string; badge?: string; image: Img; alt: string };

export const viandes = {
  id: 'viandes',
  eyebrow: 'Le porc',
  title: 'Le porc, pris au sérieux jusqu’à la fibre',
  intro: 'Poitrine 12 h, porc effiloché à la main, ribs, filet mignon, saucisses artisanales : chaque pièce a son temps et sa tenue. Pas de sauce qui noie le produit — juste le bois et la matière.',
  products: [
    { name: 'Poitrine fumée', badge: '12 h', image: poitrine, alt: 'Poitrines de porc fumées suspendues' },
    { name: 'Porc effiloché', badge: 'À la main', image: epaule, alt: 'Épaules de porc épicées sur la grille du smoker' },
    { name: 'Ribs', image: fumoirChambre, alt: 'Pièces de porc suspendues dans la chambre de fumage' },
    { name: 'Filet mignon', image: filet, alt: 'Filets mignons fumés suspendus' },
    { name: 'Saucisses artisanales', image: saucisses, alt: 'Saucisses fumées suspendues en arceaux' },
  ] as Product[],
};

export const methode = {
  id: 'methode',
  eyebrow: 'La méthode',
  title: 'Préparé en amont, impeccable au coup de feu',
  intro: 'Le jour J, zéro improvisation : le smoker assure la scène, la méthode assure la cadence.',
  steps: [
    { title: 'Cuisson & fumage en atelier' },
    { title: 'Refroidissement rapide' },
    { title: 'Mise sous vide' },
    { title: 'Le jour J, zéro improvisation' },
  ] as Point[],
};

// 4. La barquette
export const barquette = {
  id: 'barquette',
  eyebrow: 'Sur site',
  title: 'La Barquette « Totem »',
  items: [
    { qty: '180 g', name: 'Poitrine fumée 12 h' },
    { qty: '50 g', name: 'Saucisse ancienne artisanale' },
    { qty: '200 g', name: 'Potatoes maison' },
    { qty: '1', name: 'Sauce BBQ maison' },
  ],
  note: 'Calibrée pour caler un public affamé après un concert, une course ou une journée dehors.',
};

// 5. Organisateurs
export const organisateurs = {
  id: 'organisateurs',
  eyebrow: 'Pour l’organisateur',
  title: 'Ce que ça change pour l’organisateur',
  steps: [
    { title: '300 affamés d’un coup ?', text: 'Le gros du travail est déjà fait : le débit suit sans casser la qualité.' },
    { title: 'Régie soulagée.', text: 'Remorque autonome, installation carrée : vous gérez le public, je gère la braise.' },
    { title: 'Montée en gamme.', text: 'Une cuisine visible et locale rehausse l’affiche sans alourdir votre logistique.' },
    { title: 'Carré côté hygiène.', text: 'Chaîne du froid, traçabilité, propreté : zéro risque pour le site.' },
  ] as Point[],
};

// 6. Fiche technique
export const technique = {
  id: 'technique',
  eyebrow: 'Fiche technique · à copier tel quel',
  title: 'Emplacement, déchets & sécurité',
  headers: ['Poste', 'Besoin / Dispositif'],
  rows: [
    ['Remorque + smoker', '5 m de long, accès praticable'],
    ['Barnum', '3 m × 3 m'],
    ['Énergie', '220 V'],
    ['Déchets', 'Gérés sur place : poubelle et sacs dédiés'],
    ['Sécurité incendie', 'Extincteur contrôlé chaque année à moins de 3 m de la firebox'],
  ],
};

// 7. À emporter
export const emporter = {
  id: 'emporter',
  eyebrow: 'À emporter',
  title: 'Le feu à la maison',
  text: 'Pas d’événement ce week-end ? Une sélection de pièces fumées et mises sous vide permet de retrouver la signature du smoker chez soi, selon les disponibilités.',
  image: baton1,
  imageAlt: 'Poitrine, filet et saucisses fumés suspendus à un bâton',
  action: { label: 'Connaître les disponibilités', href: '/contact/#emporter' },
};

export const gallery = [
  { image: smokerAbri, caption: 'Le smoker' },
  { image: firebox, caption: 'La firebox' },
  { image: thermometre, caption: 'Low & slow' },
  { image: fumoirFumee, caption: 'Dans la fumée' },
  { image: etal, caption: 'La boutique' },
];

// Contact. ⚠ E-mail provisoire : remplacer par la vraie adresse d'Éric.
const email = 'eric@exemple.fr';
const mailto = (subject: string, body = '') =>
  `mailto:${email}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}`;

export const contact = {
  email,
  mailto: mailto('Contact · Barbecue d’Éric'),
  eyebrow: 'Contact',
  title: 'Écrire à Éric',
  intro: 'Une date d’événement, une question ou des pièces à emporter : un e-mail suffit, je réponds directement.',
  image: ericService,
  imageAlt: 'Éric au service, à côté de son smoker',
  cards: [
    {
      id: 'evenement',
      eyebrow: 'Organisateurs',
      title: 'Réserver une date',
      text: 'Pour une proposition rapide, indiquez :',
      list: ['La date et les horaires', 'Le lieu (commune, accès pour la remorque)', 'Le nombre de personnes attendues', 'Le type d’événement'],
      action: {
        label: 'Demander une date',
        href: mailto('Demande de date · Barbecue d’Éric',
          'Bonjour Éric,\n\nDate et horaires :\nLieu :\nNombre de personnes attendues :\nType d’événement :\n\nMerci !'),
      },
    },
    {
      id: 'emporter',
      eyebrow: 'Particuliers',
      title: 'À emporter',
      text: 'Pièces fumées et mises sous vide, selon les disponibilités. Demandez ce qui sort du smoker en ce moment.',
      list: [],
      action: { label: 'Demander les disponibilités', href: mailto('À emporter · Barbecue d’Éric') },
    },
  ],
};
