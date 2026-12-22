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
| Widgets (démo, non indexée) | `/widgets/` |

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
| Jeu : simulation / 3D / interface     | `src/scripts/smoker-game/` (`game.ts`, `scene.ts`, `main.ts`, `save.ts` pour la sauvegarde localStorage), style `src/styles/game.css` |

> ⚠ L’e-mail de contact est provisoire (`eric@exemple.fr`). Il faut le remplacer dans `src/data/site.ts` (constante `email`) avant la mise en ligne.

Les fichiers sources fournis par le client (photos originales, `text.md`) sont dans `img_src/`. Ils ne sont pas utilisés par le build.
