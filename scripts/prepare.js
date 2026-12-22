#!/usr/bin/env node
// Sets up LEGO game assets via symlinks for isle.pizza development

import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import * as readline from 'node:readline';
import { parseArgs } from 'node:util';

// Expand ~ to home directory
function expandTilde(filePath) {
  if (filePath.startsWith('~/') || filePath === '~') {
    return path.join(os.homedir(), filePath.slice(1));
  }
  return filePath;
}

// Required files with correct case (relative to LEGO folder)
const REQUIRED_FILES = [
  // Data files
  'data/ACT1INF.DTA',
  'data/ACT2INF.DTA',
  'data/ACT3INF.DTA',
  'data/BLDDINF.DTA',
  'data/BLDHINF.DTA',
  'data/BLDJINF.DTA',
  'data/BLDRINF.DTA',
  'data/GMAININF.DTA',
  'data/HOSPINF.DTA',
  'data/ICUBEINF.DTA',
  'data/IELEVINF.DTA',
  'data/IISLEINF.DTA',
  'data/IMAININF.DTA',
  'data/IREGINF.DTA',
  'data/OBSTINF.DTA',
  'data/PMAININF.DTA',
  'data/RACCINF.DTA',
  'data/RACJINF.DTA',
  'data/WORLD.WDB',
  'data/testinf.dta',
  // Script files - root
  'Scripts/CREDITS.SI',
  'Scripts/INTRO.SI',
  'Scripts/NOCD.SI',
  'Scripts/SNDANIM.SI',
  // Script files - subdirectories
  'Scripts/Act2/ACT2MAIN.SI',
  'Scripts/Act3/ACT3.SI',
  'Scripts/Build/COPTER.SI',
  'Scripts/Build/DUNECAR.SI',
  'Scripts/Build/JETSKI.SI',
  'Scripts/Build/RACECAR.SI',
  'Scripts/Garage/GARAGE.SI',
  'Scripts/Hospital/HOSPITAL.SI',
  'Scripts/Infocntr/ELEVBOTT.SI',
  'Scripts/Infocntr/HISTBOOK.SI',
  'Scripts/Infocntr/INFODOOR.SI',
  'Scripts/Infocntr/INFOMAIN.SI',
  'Scripts/Infocntr/INFOSCOR.SI',
  'Scripts/Infocntr/REGBOOK.SI',
  'Scripts/Isle/ISLE.SI',
  'Scripts/Isle/JUKEBOX.SI',
  'Scripts/Isle/JUKEBOXW.SI',
  'Scripts/Police/POLICE.SI',
  'Scripts/Race/CARRACE.SI',
  'Scripts/Race/CARRACER.SI',
  'Scripts/Race/JETRACE.SI',
  'Scripts/Race/JETRACER.SI',
];

// Optional folders - files in these folders are symlinked if present
const OPTIONAL_FOLDERS = ['extra', 'textures'];

// Other versions of the game: localized/<language>/ holds any of the script files
const LOCALIZED_FOLDER = 'localized';
const SCRIPT_FILES = REQUIRED_FILES.filter(file => file.startsWith('Scripts/'));

// MD5 of Scripts/Infocntr/INFOMAIN.SI for each version the Configure page offers
const VERSIONS = {
  '8092795980eb7abc266583215c95f424': 'da',
  '6711f728c4ffdfba25ba0d876896b93e': 'el',
  'd9d43702f706baef96a5d1186d145b3b': 'en',
  '943287d862efd79184c64a7f6d845fa2': 'eo',
  '6790c2a916ced15bcfe77f0038ae18b9': 'fr',
  'a2d83200a63b99cbb93df27bc3b4fd6c': 'de',
  '9f6ac54f70e5ff941f8ad73bbc92c548': 'it',
  '852c278d587bbeae4ef522eac0055dc7': 'jp',
  '2932aeec343e3830c2ec5767ecf30e64': 'ko',
  '29bb334d7360b9e19091b8a780a5f294': 'pt',
  'c150ce95ccf798ad07eee72f08eefa22': 'ru',
  '34fe13f39b5e2dd7d4b22b84e5d09f43': 'es',
};
const LANGUAGES = Object.values(VERSIONS);

const TARGET_DIR = path.join(process.cwd(), 'LEGO');
const LANGUAGES_FILE = path.join(TARGET_DIR, 'languages.json');
const EXTRAS_FILE = path.join(TARGET_DIR, 'extras.json');

const { values: args } = parseArgs({
  options: {
    path: { type: 'string', short: 'p' },
    force: { type: 'boolean', short: 'f', default: false },
    language: { type: 'string', short: 'l' },
  },
});

// Create readline interface for prompts
function createReadline() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
}

// Prompt user for source path
async function promptForPath(rl) {
  return new Promise((resolve) => {
    rl.question('Enter path to your LEGO Island installation or mounted ISO: ', (answer) => {
      resolve(answer.trim());
    });
  });
}

// Prompt user for confirmation
async function confirmDeletion(rl) {
  return new Promise((resolve) => {
    rl.question('Existing LEGO folder found. Delete and recreate? (y/N): ', (answer) => {
      resolve(answer.trim().toLowerCase() === 'y');
    });
  });
}

// Check if path exists
async function pathExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

// Recursively scan directory and build case-insensitive file map by filename
// Also collects files from optional folders (extra, textures) and finds localized folders
async function buildSourceFileMap(sourcePath) {
  const fileMap = new Map();
  const optionalFiles = { extra: [], textures: [] };
  const localizedDirs = [];

  async function scanDir(dirPath, inOptionalFolder = null) {
    let entries;
    try {
      entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const entryFullPath = path.join(dirPath, entry.name);
      const entryNameLower = entry.name.toLowerCase();

      if (entry.isDirectory()) {
        if (entryNameLower === LOCALIZED_FOLDER) {
          localizedDirs.push(entryFullPath);
          continue;
        }

        // Check if this directory is an optional folder
        let optFolder = inOptionalFolder;
        if (!optFolder && (entryNameLower === 'extra' || entryNameLower === 'textures')) {
          optFolder = entryNameLower;
        }
        await scanDir(entryFullPath, optFolder);
      } else if (entry.isFile()) {
        // Store lowercase filename as key, actual full path as value
        fileMap.set(entryNameLower, entryFullPath);

        // Track files in optional folders
        if (inOptionalFolder) {
          optionalFiles[inOptionalFolder].push({
            filename: entry.name,
            fullPath: entryFullPath,
          });
        }
      }
    }
  }

  await scanDir(sourcePath);
  return { fileMap, optionalFiles, localizedDirs };
}

// Find the script files of each language folder inside the localized folders
async function buildLanguagePacks(localizedDirs) {
  const packs = new Map();

  for (const localizedDir of localizedDirs) {
    const entries = await fs.readdir(localizedDir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const languageDir = path.join(localizedDir, entry.name);
      const language = entry.name.toLowerCase();
      if (!LANGUAGES.includes(language)) {
        console.warn(`Skipping ${languageDir}: not a language code (${LANGUAGES.join(', ')})`);
        continue;
      }

      const { fileMap } = await buildSourceFileMap(languageDir);
      const files = SCRIPT_FILES
        .map(target => ({ target, source: findMatchingFile(fileMap, target) }))
        .filter(({ source }) => source);
      if (files.length === 0) {
        console.warn(`Skipping ${languageDir}: no game script files found`);
        continue;
      }

      packs.set(language, files);
    }
  }

  return packs;
}

async function md5(file) {
  const hash = createHash('md5');
  for await (const chunk of createReadStream(file)) {
    hash.update(chunk);
  }
  return hash.digest('hex');
}

// Tell which version of the game the source files are
async function detectLanguage(fileMap) {
  const infomain = findMatchingFile(fileMap, 'Scripts/Infocntr/INFOMAIN.SI');
  return VERSIONS[await md5(infomain)] || null;
}

// Find matching file in source map by filename (case-insensitive)
function findMatchingFile(fileMap, targetRelativePath) {
  // Extract just the filename from the target path
  const filename = path.basename(targetRelativePath).toLowerCase();
  return fileMap.get(filename) || null;
}

// Remove existing LEGO folder
async function removeExistingLEGO() {
  if (await pathExists(TARGET_DIR)) {
    await fs.rm(TARGET_DIR, { recursive: true, force: true });
  }
}

// Create directory structure
async function createDirectoryStructure() {
  const dirs = new Set();

  for (const file of REQUIRED_FILES) {
    const dir = path.dirname(file);
    if (dir !== '.') {
      dirs.add(dir);
    }
  }

  for (const dir of dirs) {
    await fs.mkdir(path.join(TARGET_DIR, dir), { recursive: true });
  }
}

async function symlink(sourcePath, targetPath) {
  try {
    await fs.symlink(sourcePath, targetPath);
  } catch (err) {
    if (err.code === 'EPERM' && process.platform === 'win32') {
      console.error(`\nError: Cannot create symlink (Windows requires Developer Mode or admin privileges)`);
      console.error(`  Enable Developer Mode: Settings -> Update & Security -> For Developers`);
      process.exit(3);
    }
    throw err;
  }
}

// Create symlinks for all required files
async function createSymlinks(fileMap) {
  const missing = [];
  const created = [];

  for (const targetRelPath of REQUIRED_FILES) {
    const sourcePath = findMatchingFile(fileMap, targetRelPath);

    if (!sourcePath) {
      missing.push(targetRelPath);
      continue;
    }

    await symlink(sourcePath, path.join(TARGET_DIR, targetRelPath));
    created.push({ target: targetRelPath, source: sourcePath });
  }

  return { missing, created };
}

// Create symlinks for optional files (extra, textures folders)
async function createOptionalSymlinks(optionalFiles) {
  const created = [];

  for (const folder of OPTIONAL_FOLDERS) {
    const files = optionalFiles[folder] || [];
    if (files.length === 0) continue;

    // Create the optional folder
    const folderPath = path.join(TARGET_DIR, folder);
    await fs.mkdir(folderPath, { recursive: true });

    for (const { filename, fullPath } of files) {
      const targetRelPath = `${folder}/${filename}`;
      await symlink(fullPath, path.join(TARGET_DIR, targetRelPath));
      created.push({ target: targetRelPath, source: fullPath });
    }
  }

  return created;
}

// Create symlinks for the script files of other versions (LEGO/localized/<language>/Scripts/...)
async function createLanguageSymlinks(packs) {
  const created = [];

  for (const [language, files] of packs) {
    for (const { target, source } of files) {
      const targetRelPath = `${LOCALIZED_FOLDER}/${language}/${target}`;
      const targetPath = path.join(TARGET_DIR, targetRelPath);
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await symlink(source, targetPath);
      created.push({ target: targetRelPath, source });
    }
  }

  return created;
}

// Main entry point
async function main() {
  console.log('LEGO Island Asset Setup\n');

  const { path: argPath, force } = args;
  const argLanguage = args.language?.toLowerCase();
  if (argLanguage && !LANGUAGES.includes(argLanguage)) {
    console.error(`Error: Unknown language ${args.language} (${LANGUAGES.join(', ')})`);
    process.exit(1);
  }

  const rl = createReadline();

  try {
    // Get source path
    let sourcePath = argPath;
    if (!sourcePath) {
      sourcePath = await promptForPath(rl);
    }

    if (!sourcePath) {
      console.error('Error: No source path provided');
      process.exit(1);
    }

    sourcePath = path.resolve(expandTilde(sourcePath));

    // Validate source path
    if (!await pathExists(sourcePath)) {
      console.error(`Error: Source path does not exist: ${sourcePath}`);
      process.exit(1);
    }

    console.log(`Source: ${sourcePath}`);
    console.log(`Target: ${TARGET_DIR}\n`);

    // Build case-insensitive file map from source
    console.log('Scanning source directory...');
    const { fileMap, optionalFiles, localizedDirs } = await buildSourceFileMap(sourcePath);
    console.log(`Found ${fileMap.size} files\n`);

    // Check all required files exist before making any changes
    const missing = REQUIRED_FILES.filter(f => !findMatchingFile(fileMap, f));
    if (missing.length > 0) {
      console.error('Error: The following required files were not found:\n');
      missing.forEach(f => console.error(`  - ${f}`));
      console.error('\nPlease ensure your source path points to a valid LEGO Island installation or mounted ISO.');
      process.exit(2);
    }

    let language = argLanguage || await detectLanguage(fileMap);
    if (!language) {
      console.log('These game files are a version this script does not recognize, assuming English (1.1).');
      console.log('Pass --language <code> to set it.\n');
      language = 'en';
    }
    console.log(`Game version: ${language}`);

    const packs = await buildLanguagePacks(localizedDirs);
    for (const [packLanguage, files] of packs) {
      console.log(`Localized version: ${packLanguage} (${files.length} of ${SCRIPT_FILES.length} script files)`);
    }
    console.log('');

    // Check if LEGO folder exists and confirm deletion
    if (await pathExists(TARGET_DIR)) {
      if (!force) {
        const confirmed = await confirmDeletion(rl);
        if (!confirmed) {
          console.log('Aborted.');
          process.exit(0);
        }
      }
      console.log('Removing existing LEGO folder...');
      await removeExistingLEGO();
    }

    // Create directory structure
    console.log('Creating directory structure...');
    await createDirectoryStructure();

    // Create symlinks for required files
    console.log('Creating symlinks for required files...\n');
    const result = await createSymlinks(fileMap);

    for (const { target, source } of result.created) {
      console.log(`  ${target} -> ${source}`);
    }

    // Create symlinks for optional files (extra, textures)
    console.log('\nCreating symlinks for optional files...\n');
    const optionalCreated = await createOptionalSymlinks(optionalFiles);

    if (optionalCreated.length > 0) {
      for (const { target, source } of optionalCreated) {
        console.log(`  ${target} -> ${source}`);
      }
    } else {
      console.log('  (no optional files found)');
    }

    // Create symlinks for other versions
    console.log('\nCreating symlinks for localized versions...\n');
    const languageCreated = await createLanguageSymlinks(packs);

    if (languageCreated.length > 0) {
      for (const { target, source } of languageCreated) {
        console.log(`  ${target} -> ${source}`);
      }
    } else {
      console.log('  (no localized versions found)');
    }

    const available = LANGUAGES.filter(code => code === language || packs.has(code));
    await fs.writeFile(LANGUAGES_FILE, JSON.stringify({ base: language, available }) + '\n');

    const availableExtras = optionalFiles.extra.map(({ filename }) => filename);
    if (optionalFiles.textures.length > 0) {
      availableExtras.push('textures');
    }
    await fs.writeFile(EXTRAS_FILE, JSON.stringify(availableExtras) + '\n');

    const totalCreated = result.created.length + optionalCreated.length + languageCreated.length;
    console.log(`\nSetup complete! Created ${totalCreated} symlinks (${result.created.length} required, ${optionalCreated.length} optional, ${languageCreated.length} localized).`);
    console.log(`Versions available: ${available.join(', ')}`);
    console.log(`Extras available: ${availableExtras.length ? availableExtras.join(', ') : 'None'}`);
    console.log('You can now run `npm run dev`.');

  } finally {
    rl.close();
  }
}

main().catch(err => {
  console.error('Unexpected error:', err.message);
  process.exit(1);
});
