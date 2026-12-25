module.exports = {
    globDirectory: 'dist/',
    globPatterns: [
        '**/*.{js,css,html,webp,wasm,pdf,mp3,gif,png,svg,json,bin}'
    ],
    globIgnores: [
        'pdf/**',
        'workbox/*.dev.js'
    ],
    swSrc: 'src-sw/sw.js',
    swDest: 'dist/sw.js',
    maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
    // The page has usually loaded these already, so the service worker takes them from the
    // browser cache. Images and sounds aren't hashed: give a changed file a new name.
    dontCacheBustURLsMatching: /^((isle|save-editor)\.[0-9a-f]{12}\.(js|wasm|bin)|app\.[\w-]{8}\.js|index\.[\w-]{8}\.css|(images|audio)\/.+)$/,
};
