import { createReadStream, existsSync, readFileSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { kioskGameScript } from './game-script.js';

const kioskDir = fileURLToPath(new URL('.', import.meta.url));
const repoDir = join(kioskDir, '..');

const sharedFiles = {
    name: 'kiosk-shared-files',
    configureServer(server) {
        server.middlewares.use((req, res, next) => {
            const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/\/{2,}/g, '/');
            if (pathname === '/kiosk/isle.js' && existsSync(join(kioskDir, 'public/isle.js'))) {
                res.setHeader('Content-Type', 'text/javascript');
                res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
                res.end(kioskGameScript(readFileSync(join(kioskDir, 'public/isle.js'), 'utf8')));
                return;
            }
            if (!pathname.startsWith('/LEGO/') && pathname !== '/favicon.png') {
                return next();
            }
            const file = join(repoDir, pathname.startsWith('/LEGO/') ? '' : 'public', pathname);
            if (!existsSync(file) || !statSync(file).isFile()) {
                res.statusCode = 404;
                res.end();
                return;
            }
            const size = statSync(file).size;
            const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
            res.setHeader('Accept-Ranges', 'bytes');
            if (range && (range[1] || range[2])) {
                const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
                const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
                if (start >= size || end < start) {
                    res.statusCode = 416;
                    res.setHeader('Content-Range', `bytes */${size}`);
                    res.end();
                    return;
                }
                res.statusCode = 206;
                res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
                res.setHeader('Content-Length', end - start + 1);
                createReadStream(file, { start, end }).pipe(res);
                return;
            }
            res.setHeader('Content-Length', size);
            createReadStream(file).pipe(res);
        });
    }
};

export default defineConfig({
    root: kioskDir,
    base: '/kiosk/',
    plugins: [svelte({ configFile: join(repoDir, 'svelte.config.js') }), sharedFiles],
    build: {
        outDir: join(repoDir, 'dist-kiosk/kiosk'),
        emptyOutDir: true,
        assetsDir: '.',
        rolldownOptions: {
            checks: {
                pluginTimings: false
            },
            output: {
                entryFileNames: 'kiosk.[hash].js',
                chunkFileNames: '[name].[hash].js',
                assetFileNames: '[name].[hash][extname]'
            }
        }
    },
    server: {
        port: 5174,
        headers: {
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Embedder-Policy': 'require-corp'
        }
    }
});
