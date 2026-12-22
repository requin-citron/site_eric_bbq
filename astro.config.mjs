// @ts-check
import { defineConfig } from 'astro/config';

/**
 * Page de test /dev/ : injectée uniquement avec `astro dev`.
 * Elle n'est jamais générée par `astro build`, donc jamais mise en ligne.
 */
const devOnlyPages = {
  name: 'dev-only-pages',
  hooks: {
    /** @param {{ command: string, injectRoute: (r: { pattern: string, entrypoint: string }) => void }} opts */
    'astro:config:setup': ({ command, injectRoute }) => {
      if (command !== 'dev') return;
      injectRoute({ pattern: '/dev', entrypoint: './src/dev/DevPage.astro' });
    },
  },
};

// https://astro.build/config
export default defineConfig({
  integrations: [devOnlyPages],
});
