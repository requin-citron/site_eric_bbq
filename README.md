# Barbecue d’Éric — site vitrine

Site statique construit avec [Astro](https://astro.build). Il ne contient ni base de données ni serveur : le build produit des fichiers HTML, CSS et images à héberger tels quels.

## Prérequis

- Node.js ≥ 22.23.4 (voir `engines` dans `package.json`)
- npm

## Build de production (release)

```sh
npm ci            # installe les dépendances exactes du package-lock.json
npm run build     # génère le site dans ./dist/
```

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
| Widgets (catalogue, seulement avec `astro dev`) | `/widgets/` |

## Tests

```sh
npm test              # lance tous les tests une fois (≈ 2 s)
npm run test:watch    # relance les tests à chaque modification
npm run test:update   # met à jour les références figées après un changement VOULU
```

Les tests ([Vitest](https://vitest.dev)) sont dans `tests/` :

| Fichier                     | Ce qu’il vérifie                                                                 |
| :-------------------------- | :------------------------------------------------------------------------------- |
| `tests/game.test.ts`        | Tests unitaires de la simulation : feu, inertie, fumée, cuisson, clients, achats, arbre de compétences, faillite |
| `tests/save.test.ts`        | Sauvegarde localStorage, anciennes sauvegardes, historique pour remonter le temps |
| `tests/regression.test.ts`  | Non-régression : des joueurs automatiques doivent finir la partie en moins d’une heure ; constantes d’équilibrage et déroulé d’une journée de référence figés dans `tests/__snapshots__/` |
| `tests/dev-tools.test.ts`   | Chaque outil et chaque scénario du banc de test `/dev/` fonctionne |
| `tests/thieves.test.ts`     | Phase 2 : arrivée des voleurs, butin (plafonné), vol, combat (difficulté selon ton niveau), récompense |
| `tests/streak.test.ts`      | Série de victoires : récompenses automatiques (3, 5, 7), durcissement, boss (8, 9, 10), bombe et fin de partie |
| `npm run check`             | Vérification des types TypeScript (`astro check`), lancée aussi automatiquement par `npm run build` |
| `tests/tutorial.test.ts`    | Tutos guidés : étapes complètes, cibles existantes (interface et objets 3D), la phase 2 couvre voleurs, dojo, série, boss et bombe |
| `tests/dojo.test.ts`        | Voie du combattant : second arbre, inscriptions, cours, niveaux ; partitions de rythme (tempo, densité, difficulté croissante, finisher), jugement, précision, lettres, animations de chaque technique |

Si un test de `regression.test.ts` casse après un changement d’équilibrage voulu, relis le diff affiché, puis lance `npm run test:update` et commite les fichiers `.snap` mis à jour.

## Banc de test du jeu (`/dev/`, privé)

Avec `npm run dev`, la page **http://localhost:4321/dev/** affiche le jeu avec un menu de test à gauche (touche `²` pour l’ouvrir ou le fermer) : scénarios prêts à l’emploi, vitesse ×16/×32, saut d’heure, argent, feu, viande, clients, compétences, écrans de fin, import/export de l’état JSON, inspecteur d’état, journal.

- Cette page n’existe **qu’en dev** : elle est injectée par `astro.config.mjs` uniquement avec `astro dev`, et `npm run build` ne la génère jamais.
- Elle utilise sa propre sauvegarde (`low-slow-tycoon-save-dev`) : tester ne touche pas à ta vraie partie.
- Pour ajouter un outil, ajoute une entrée dans `src/dev/tools.ts` (`action`, `number` ou `toggle`). Les tests de `tests/dev-tools.test.ts` le vérifient automatiquement.

## Où modifier quoi

| Quoi                                  | Fichier                                     |
| :------------------------------------ | :------------------------------------------ |
| Textes, liens, e-mail, menu           | `src/data/site.ts`                          |
| Photos                                | `src/assets/photos/`                        |
| Logo                                  | `src/assets/brand/logo.png`                 |
| Couleurs, polices, style « Fumoir »   | `src/styles/theme.css`                      |
| Mise en page commune des widgets      | `src/styles/base.css`                       |
| Widgets (composants)                  | `src/components/widgets/`                   |
| Pages                                 | `src/pages/`                                |
| Jeu : composant de page              | `src/components/game/Game.astro`            |
| Jeu : simulation / 3D / interface     | `src/scripts/smoker-game/` (`game.ts`, `scene.ts`, `main.ts`, `save.ts` pour la sauvegarde localStorage, `decor.ts` pour la place du village, dojo : `dojo-lessons.ts` partitions et jugement, `dojo-rig.ts` combattants articulés, `dojo-clips.ts` techniques en images-clés, `dojo.ts` mise en scène, `dojo-audio.ts` musique et bruitages, `dojo-ui.ts` écran et notes, `nuke.ts` la bombe de fin de partie, `fair*.ts` le chamboule-tout, `tutorial.ts` les tutos guidés phase 1 et phase 2), style `src/styles/game.css` |

> ⚠ L’e-mail de contact est provisoire (`eric@exemple.fr`). Il faut le remplacer dans `src/data/site.ts` (constante `email`) avant la mise en ligne.

Les fichiers sources fournis par le client (photos originales, `text.md`) sont dans `img_src/`. Ils ne sont pas utilisés par le build.
