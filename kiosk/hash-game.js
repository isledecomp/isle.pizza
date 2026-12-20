import { createHash } from 'crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync, unlinkSync } from 'fs';
import { kioskGameScript, replaceOnce } from './game-script.js';

const dist = new URL('../dist-kiosk/kiosk/', import.meta.url);
const file = (name) => new URL(name, dist);
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 12);

if (!existsSync(file('isle.js')) || !existsSync(file('isle.wasm'))) {
    console.error('Missing kiosk/public/isle.js or isle.wasm: copy them from a kiosk branch web build first.');
    process.exit(1);
}

const wasm = readFileSync(file('isle.wasm'));
const wasmName = `isle.${hash(wasm)}.wasm`;
writeFileSync(file(wasmName), wasm);
unlinkSync(file('isle.wasm'));

const js = replaceOnce(
    kioskGameScript(readFileSync(file('isle.js'), 'utf8')),
    '"isle.wasm"',
    JSON.stringify(wasmName),
    'isle.js'
);
const jsName = `isle.${hash(js)}.js`;
writeFileSync(file(jsName), js);
unlinkSync(file('isle.js'));

if (existsSync(file('isle.wasm.map'))) {
    unlinkSync(file('isle.wasm.map'));
}

const html = replaceOnce(
    readFileSync(file('index.html'), 'utf8'),
    'content="/kiosk/isle.js"',
    `content="/kiosk/${jsName}"`,
    'index.html'
);
writeFileSync(file('index.html'), html);

console.log(`Hashed kiosk game files: ${jsName}, ${wasmName}`);

const names = readdirSync(dist)
    .filter((name) => name !== 'sw.js')
    .sort();
const version = hash(names.map((name) => `${name}:${hash(readFileSync(file(name)))}`).join('\n'));
const worker = replaceOnce(
    replaceOnce(readFileSync(new URL('./sw.js', import.meta.url), 'utf8'), '__KIOSK_VERSION__', version, 'sw.js'),
    '__KIOSK_FILES__',
    JSON.stringify(names),
    'sw.js'
);
writeFileSync(file('sw.js'), worker);

console.log(`Offline worker ${version} saves ${names.length} files`);
