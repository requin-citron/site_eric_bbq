// @ts-check
import { defineConfig } from 'astro/config';

/**
 * Pages de travail /dev/ (banc de test du jeu) et /widgets/ (catalogue des composants) :
 * injectées uniquement avec `astro dev`. Elles ne sont jamais générées par `astro build`, donc jamais mise en ligne.
 */
const devOnlyPages = {
  name: 'dev-only-pages',
  hooks: {
    /** @param {{ command: string, injectRoute: (r: { pattern: string, entrypoint: string }) => void }} opts */
    'astro:config:setup': ({ command, injectRoute }) => {
      if (command !== 'dev') return;
      injectRoute({ pattern: '/dev', entrypoint: './src/dev/DevPage.astro' });
      injectRoute({ pattern: '/widgets', entrypoint: './src/dev/WidgetsPage.astro' });
    },
  },
};

// https://astro.build/config
export default defineConfig({
  integrations: [devOnlyPages],
  vite: {
    build: {
      // Le jeu (/jeu/) embarque three.js : ~730 Ko minifiés, ~200 Ko une fois compressés (gzip).
      // C'est attendu pour un jeu 3D et ce script n'est chargé que sur la page du jeu, pas sur le site.
      chunkSizeWarningLimit: 900,
    },
  },
});
