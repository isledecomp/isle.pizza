import { existsSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import siteConfig from './site.config.js';
import { contentHash } from './scripts/content-hash.js';

const buildTime = new Date().toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
const buildVersion = process.env.BUILD_VERSION || null;
const homeTitle = readFileSync(new URL('./index.html', import.meta.url), 'utf8').match(/<title>([^<]*)<\/title>/)[1];

// The build stores the save editor assets under this name (see scripts/hash-isle.js).
const saveEditorFile = new URL('./save-editor.bin', import.meta.url);
const saveEditorAssets = existsSync(saveEditorFile) ? `/save-editor.${contentHash(readFileSync(saveEditorFile))}.bin` : '/save-editor.bin';

const gameFiles = {
  name: 'game-files',
  configureServer(server) {
    const { root, logger } = server.config;
    server.middlewares.use((req, res, next) => {
      const pathname = new URL(req.url, 'http://localhost').pathname.replace(/\/{2,}/g, '/');
      if (pathname.startsWith('/LEGO/Scripts/')) {
        res.setHeader('Vary', 'Accept-Language');
        const language = req.headers['accept-language']?.split(/[,;]/)[0].trim().toLowerCase();
        if (/^[a-z]{2}$/.test(language)) {
          const localized = `/LEGO/localized/${language}${pathname.slice('/LEGO'.length)}`;
          if (existsSync(join(root, localized))) {
            req.url = localized;
            return next();
          }
        }
      }
      const file = join(root, pathname);
      if (!pathname.startsWith('/LEGO/') || existsSync(file)) {
        return next();
      }
      logger.warnOnce(`Game file not found: ${relative(root, file)}`, { timestamp: true });
      res.statusCode = 404;
      res.end();
    });
  }
};

export default defineConfig(({ mode }) => ({
  plugins: [svelte(), gameFiles],
  define: {
    __BUILD_TIME__: mode === 'development' ? null : JSON.stringify(buildTime),
    __BUILD_VERSION__: mode === 'development' ? null : JSON.stringify(buildVersion),
    __RELAY_URL__: JSON.stringify(siteConfig.relayUrl),
    __API_URL__: JSON.stringify(siteConfig.apiUrl),
    __HOME_TITLE__: JSON.stringify(homeTitle),
    __SAVE_EDITOR_ASSETS__: JSON.stringify(mode === 'development' ? '/save-editor.bin' : saveEditorAssets)
  },
  worker: {
    rollupOptions: {
      output: {
        entryFileNames: '[name].js'
      }
    }
  },
  build: {
    outDir: 'dist',
    assetsDir: '.',
    minify: 'terser',
    terserOptions: {
      compress: {
        passes: 2
      }
    },
    rolldownOptions: {
      checks: {
        pluginTimings: false
      },
      output: {
        entryFileNames: 'app.[hash].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name].[hash][extname]'
      }
    }
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    },
    proxy: {
      '^/symbols/.+/isle\\.wasm\\.map$': {
        target: 'http://localhost:5173',
        rewrite: () => '/isle.wasm.map'
      }
    }
  }
}));
