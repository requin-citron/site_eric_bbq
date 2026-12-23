# Barbecue d’Éric — site vitrine

Site statique construit avec [Astro](https://astro.build). Il ne contient ni base de données ni serveur : le build produit des fichiers HTML, CSS et images à héberger tels quels.

## Prérequis

- Node.js ≥ 22.23.4 (voir `engines` dans `package.json`)
- npm

## Build de production (release)

```sh
npm ci            # installe les dépendances exactes du package-lock.json
npm run build     # vérifie les types (astro check), puis génère le site dans ./dist/
```

Le build **s'arrête si la vérification des types TypeScript trouve une erreur** : rien de cassé ne part en ligne. Pour lancer cette vérification seule : `npm run check`.

Le dossier **`dist/`** contient le site complet, prêt à être mis en ligne. Les images sont redimensionnées et converties en WebP pendant le build.

Pour vérifier le résultat avant de le mettre en ligne :

```sh
npm run preview   # sert ./dist/ sur http://localhost:4321
```

### Hébergement

Il suffit d’envoyer le contenu de `dist/` sur n’importe quel hébergement statique : Cloudflare Pages, Netlify, GitHub Pages, OVH, etc. Sur Cloudflare Pages ou Netlify, configurer :

| Paramètre        | Valeur          |
| :--------------- | :-------------- |
| Build command    | `npm run build` |
| Output directory | `dist`          |

## Développement

```sh
npm install
npm run dev       # http://localhost:4321, rechargement automatique
```

| Page          | URL            |
| :------------ | :------------- |
| Grand public  | `/`            |
| Organisateurs | `/evenements/` |
| Contact       | `/contact/`    |
| Jeu 3D (Low & Slow Tycoon) | `/jeu/` |

Pages de travail, **seulement avec `npm run dev`** (jamais générées par le build, donc jamais en ligne) :

| Page                              | URL          |
| :-------------------------------- | :----------- |
| Banc de test du jeu (voir plus bas) | `/dev/`      |
| Catalogue des widgets             | `/widgets/`  |

## Tests

```sh
npm test              # lance tous les tests une fois (≈ 1 s, 314 tests)
npm run check         # vérifie les types TypeScript (aussi lancé par npm run build)
npm run test:watch    # relance les tests à chaque modification
npm run test:update   # met à jour les références figées après un changement VOULU
```

Les tests ([Vitest](https://vitest.dev)) sont dans `tests/` :

| Fichier                     | Ce qu’il vérifie                                                                 |
| :-------------------------- | :------------------------------------------------------------------------------- |
| `tests/game.test.ts`        | Tests unitaires de la simulation : feu, inertie, fumée (poids dans la note, plafond à 1 étoile sans fumée), cuisson (lente sous la zone, brûlure au-dessus de 140 °C, surcuisson si on oublie la viande, repère selon la viande, pièce brûlée ou trop crue jetée), jour 0 de préparation, clients, achats, arbre de compétences, faillite |
| `tests/save.test.ts`        | Sauvegarde localStorage, anciennes sauvegardes, historique pour remonter le temps |
| `tests/regression.test.ts`  | Non-régression : un joueur automatique doit encaisser 2 500 € en moins d’une heure, l’automatisation reste de la fin de jeu, ne rien faire ne rapporte rien ; constantes d’équilibrage et déroulé d’une journée de référence figés dans `tests/__snapshots__/` |
| `tests/dev-tools.test.ts`   | Chaque outil et chaque scénario du banc de test `/dev/` fonctionne |
| `tests/thieves.test.ts`     | Phase 2 : arrivée des voleurs, niveau selon la série seulement (pas de montée passive), butin (plafonné), vol, combat (difficulté selon ton niveau), récompense |
| `tests/streak.test.ts`      | Série de victoires : récompenses automatiques (3 tournée, 5 rabatteur, 7 pluie de billets), +1 niveau de voleur par victoire, boss (8, 9, 10) plus exigeants et plus longs que le pire voleur, bombe et fin de partie, compétence « Story Insta » (appeler un voleur) |
| `tests/fair.test.ts`        | Chamboule-tout : pyramide, chute des boîtes (cascade, ricochets), précision du lancer, gains, mises, espérance de gain défavorable au joueur moyen, code secret (20 000 €, une fois par partie) |
| `tests/tutorial.test.ts`    | Tutos guidés : étapes complètes, cibles existantes (interface et objets 3D), la phase 2 couvre voleurs, dojo, série, boss et bombe |
| `tests/ambience.test.ts`    | Ambiance sonore : fond selon l’échoppe ouverte ou fermée, forain, grésillement selon la chaleur, musiques du dojo, du chamboule-tout et des combats, réglage « Bruits de fond », son coupé |
| `tests/volume.test.ts`      | Volume général : borné entre 0 et 1, appliqué aux sons en cours |
| `tests/dojo.test.ts`        | Voie du combattant : second arbre, inscriptions, cours, niveaux ; partitions de rythme (tempo, densité, difficulté croissante, finisher), jugement, précision, lettres, animations de chaque technique |

Si un test de `regression.test.ts` casse après un changement d’équilibrage voulu, relis le diff affiché, puis lance `npm run test:update` et commite les fichiers `.snap` mis à jour.

## Banc de test du jeu (`/dev/`, privé)

Avec `npm run dev`, la page **http://localhost:4321/dev/** affiche le jeu avec un menu de test à gauche (touche `²` pour l’ouvrir ou le fermer) : scénarios prêts à l’emploi, vitesse ×16/×32, saut d’heure, argent, feu, viande, clients, compétences, écrans de fin, import/export de l’état JSON, inspecteur d’état, journal.

- Cette page n’existe **qu’en dev** : elle est injectée par `astro.config.mjs` uniquement avec `astro dev`, et `npm run build` ne la génère jamais.
- Elle utilise sa propre sauvegarde (`low-slow-tycoon-save-dev`) : tester ne touche pas à ta vraie partie.
- Le tuto ne s’y ouvre pas tout seul (pour ne pas gêner les essais) : on le lance depuis ⚙ Réglages.
- Pour ajouter un outil, ajoute une entrée dans `src/dev/tools.ts` (`action`, `number` ou `toggle`). Les tests de `tests/dev-tools.test.ts` le vérifient automatiquement.

## Le jeu (`/jeu/`) en bref

- **Phase 1** : tenir le feu du fumoir, cuire, servir, débloquer l’arbre de compétences puis une équipe automatique. Tout se fait directement en 3D ; le bouton **? Aide** (touche `H`) liste gestes et raccourcis.
  - **Jour 0** d’une nouvelle partie : journée de préparation, sans clients (`prepUntil`, `isPrep`). Le stand ouvre ensuite de 11 h à 22 h.
  - **Zone low & slow (105–140 °C)** : en dessous, la cuisson n’avance presque plus (`cookSpeed`) ; au-dessus, une barre de brûlure rayée grignote la barre de cuisson (`BURN`, `burnRate`).
  - **Barre de cuisson** : dégradé bleu → orange au repère « à point » → rouge. Le repère dépend de la viande (`mark` dans `PRODUCTS`) : plus il est à droite, moins il y a de marge. Oubliée après le repère, la pièce file dans le rouge (`OVERCOOK`).
  - **Poubelle** : si la brûlure rejoint la barre de cuisson, ou si la cuisson arrive au bout du rouge, la pièce est brûlée. Avant 45 % de la barre, elle est trop crue (`isSellable`, `MIN_SELL_FILL`). Dans les deux cas, on ne peut que la jeter.
  - **Fumée** : celle que la viande prend sous 60 °C à cœur pèse 60 % de la note (`SMOKE_WEIGHT`). Chaque pièce affiche sa « qualité fumée » (qui pulse tant qu’elle en prend). Cuite sans fumée (couvercle ouvert), elle plafonne à 1 étoile (`NO_SMOKE`).
- **Phase 2** (parodie, une fois l’arbre complété) : voleurs, dojo (jeu de rythme), série de victoires, 3 boss, bombe de fin de partie. Le chamboule-tout est ouvert dans les deux phases.
  - **Niveau des voleurs** : il ne dépend que de la série en cours (+1 par victoire d’affilée). Ta puissance de combat rend seulement le combat plus facile.
  - **Récompenses de série** : tournée générale (3), rabatteur (5 : stand ouvert jour et nuit, clients en continu et patience infinie, jusqu’au prochain combat perdu), pluie de billets (7), bombe (10).
- **Code de triche** (à garder secret, absent de l’aide) : dans le chamboule-tout, 10 clics rapprochés (moins de 2,5 s entre deux) sur le cochon en peluche de l’étagère de droite, rangée du haut, le plus proche du centre. Il ne réagit pas avant le 10ᵉ clic, puis explose ; un forain apporte 20 000 €. Une fois par partie (`fairCheat` dans `game.ts`).
- **Tutos guidés** : celui du fumoir et celui de la phase 2, affichés une seule fois (mémorisé dans le navigateur), rejouables à volonté dans ⚙ Réglages.
- **Réglages** : nouvelle partie, son (activé, volume, bruits de fond), qualité graphique, tutos, remonter le temps.
- **Son** : ambiance de la place (foule si l’échoppe est ouverte, murmure sinon, forain au micro), grésillement de la viande selon la chaleur, caisse à chaque vente, rabatteur, musiques du dojo, du chamboule-tout et des combats (une pour l’U.R.S.S.A.F.), musique de l’écran VS, répliques du forain du chamboule-tout, sons d’interface. Les fichiers ne sont chargés qu’au premier clic, sur la page du jeu.
- **Téléphone** : tout tient sur un écran ; la grille et le stand s’ouvrent en tiroirs, sans texte d’explication pour garder la vue sur le décor.
- **Accessibilité** : avec le réglage système « réduire les animations », pas de secousses ni de flashs plein écran.
- **Données stockées dans le navigateur** (rien n’est envoyé à un serveur) :

| Clé                          | Contenu                                         |
| :--------------------------- | :---------------------------------------------- |
| `low-slow-tycoon-save`       | La partie et l’historique (localStorage)        |
| `low-slow-tycoon-save-dev`   | La partie du banc de test `/dev/`               |
| `low-slow-tycoon-best`       | Record d’argent gagné au total (affiché en cas de faillite), gardé même après une nouvelle partie |
| `low-slow-tycoon-quality`    | Qualité graphique choisie                       |
| `dojo-muted`                 | Son coupé ou non (tout le jeu)                  |
| `low-slow-volume`            | Volume général, de 0 à 1 (tout le jeu)          |
| `low-slow-ambiance`          | Bruits de fond (foule, forain) activés ou non   |
| `vent-hint-done`             | Manette du clapet déjà utilisée (fin de l’indice qui clignote) |
| `low-slow-tuto-base`, `low-slow-tuto-phase2` | Tutos déjà vus (localStorage) : ils ne se relancent plus tout seuls |

## Où modifier quoi

| Quoi                                  | Fichier                                     |
| :------------------------------------ | :------------------------------------------ |
| Textes, liens, e-mail, menu           | `src/data/site.ts`                          |
| Jeu : sons (ambiance, musiques, voix, interface) | `ambience.ts` (quels sons, volumes, quand ils jouent), `volume.ts` (volume général, bruits de fond) ; fichiers dans `public/sounds/` |
| Photos                                | `src/assets/photos/`                        |
| Logo                                  | `src/assets/brand/logo.png`                 |
| Couleurs, polices, style « Fumoir »   | `src/styles/theme.css`                      |
| Mise en page commune des widgets      | `src/styles/base.css`                       |
| Widgets (composants)                  | `src/components/widgets/`                   |
| Pages                                 | `src/pages/`                                |
| Jeu : composant de page              | `src/components/game/Game.astro`            |
| Jeu : style (PC et téléphone)         | `src/styles/game.css`                       |
| Jeu : règles et équilibrage           | `src/scripts/smoker-game/game.ts` (feu, cuisson, clients, arbres, voleurs, série, boss, bombe) |
| Jeu : place du village en 3D          | `scene.ts` (scène, fumoir, manette du clapet, caméra), `decor.ts` (décor), `particles.ts` (fumée) |
| Jeu : interface et commandes          | `main.ts` (panneau, menus, raccourcis, réglages), `tutorial.ts` (tutos phase 1 et 2), `motion.ts` (animations réduites) |
| Jeu : sauvegarde                      | `save.ts` (localStorage, historique pour remonter le temps) |
| Jeu : dojo et combats                 | `dojo-lessons.ts` (partitions, jugement), `dojo-rig.ts` (combattants), `dojo-clips.ts` (techniques), `dojo.ts` (mise en scène), `dojo-audio.ts` (musique rythmée des cours, bruitages des cercles), `dojo-ui.ts` (écrans, écran VS) |
| Jeu : chamboule-tout                  | `fair-rules.ts` (règles, gains), `fair.ts` (3D, sons), `fair-ui.ts` (écran) |
| Jeu : bombe de fin de partie          | `nuke.ts`                                   |
| Banc de test `/dev/`                  | `src/dev/` (`tools.ts` outils et scénarios, `devtools.ts` menu, `DevPage.astro`) |

Tous les fichiers du jeu sont dans `src/scripts/smoker-game/`.

> ⚠ L’e-mail de contact est provisoire (`eric@exemple.fr`). Il faut le remplacer dans `src/data/site.ts` (constante `email`) avant la mise en ligne.

## Sons du jeu et licences

Tous les sons sont dans `public/sounds/`. **Avant la mise en ligne, vérifier les droits de ceux marqués « à vérifier »** et ajouter les crédits demandés par leur licence (par exemple dans l’aide du jeu).

| Fichier(s) dans `public/sounds/` | Source | Licence |
| :-- | :-- | :-- |
| `ui/*.wav` | Kenney, « Interface Sounds » | CC0 (crédit facultatif), voir `ui/LICENSE-kenney.txt` |
| `boss-urssaf.mp3` | Juhani Junkala, « Epic Boss Battle » | CC0 a priori, à vérifier |
| `viande-grille.mp3` | Freesound, tonitobe (n° 233294) | à vérifier (souvent CC-BY : crédit obligatoire) |
| `ambiance-fete.mp3` | Freesound, heckfricker (n° 635159) | à vérifier (souvent CC-BY : crédit obligatoire) |
| `caisse.mp3` | Freesound, capslok (n° 184438) | à vérifier (souvent CC-BY : crédit obligatoire) |
| `forain-cb/*.mp3` | Voix enregistrées pour le projet | — |
| `ambiance-foule`, `ambiance-calme`, `forain-1/2/3`, `rabatteur`, `combat`, `vs`, `dojo-fond`, `chamboule-fond` | Fournis sans source connue | à vérifier |

Les fichiers sources fournis par le client (photos originales, `text.md`) sont dans `img_src/`. Ils ne sont pas utilisés par le build.
