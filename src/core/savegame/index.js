/**
 * Save Game Editor - Public API
 *
 * High-level functions for managing LEGO Island save files
 */

// Import dependencies
import {
    readBinaryFile, writeBinaryFile, writeBinaryFiles, readStoredFile, getOpfsRoot, fileExists
} from '../opfs.js';
import {
    parseSaveGame, parsePlayers, createSerializer, createPlayersSerializer, removePlayerScores
} from '../formats/index.js';
import { getSaveFileName, PLAYERS_FILE, HISTORY_FILE, SAVES_LOCK } from './constants.js';

/**
 * @typedef {Object} SaveSlot
 * @property {number} slotNumber - Slot number (0-9)
 * @property {boolean} exists - Whether the save file exists
 * @property {Object|null} header - Parsed header data
 * @property {Object|null} missions - Mission scores
 * @property {Map|null} variables - Parsed variables (name -> { value, nameOffset, valueOffset, valueLength })
 * @property {string|null} playerName - Player name from Players.gsi
 * @property {ArrayBuffer|null} buffer - Raw file buffer (for editing)
 */

/**
 * Cache for player names (avoids re-parsing Players.gsi)
 */
let playersCache = null;

/**
 * Load and cache player names from Players.gsi
 * @returns {Promise<{ count: number, players: Array<{ letters: number[], name: string }> }|null>}
 */
async function loadPlayers() {
    if (playersCache) return playersCache;

    const buffer = await readBinaryFile(PLAYERS_FILE);
    if (!buffer) return null;

    playersCache = parsePlayers(buffer);
    return playersCache;
}

/**
 * Clear the players cache (call when Players.gsi changes)
 */
export function clearPlayersCache() {
    playersCache = null;
}

/**
 * Build a slot from its save file. Without a buffer, all save data is null.
 */
function createSlot(slotNumber, exists, buffer, players) {
    const save = buffer ? parseSaveGame(buffer) : null;
    return {
        slotNumber,
        exists,
        header: save?.header ?? null,
        missions: save?.missions ?? null,
        variables: save?.variables ?? null,
        act1State: save?.act1State ?? null,
        characters: save?.characters ?? null,
        plants: save?.plants ?? null,
        buildings: save?.buildings ?? null,
        nextVariant: save?.nextVariant ?? null,
        // Players.gsi lists the players in the same order as their save files
        playerName: save ? players?.players[slotNumber]?.name ?? null : null,
        buffer
    };
}

/**
 * List all save slots (0-9) with basic info
 * @returns {Promise<SaveSlot[]>}
 */
export async function listSaveSlots() {
    const players = await loadPlayers();
    const slots = [];

    for (let i = 0; i < 10; i++) {
        const fileName = getSaveFileName(i);
        const exists = await fileExists(fileName);
        const buffer = exists ? await readBinaryFile(fileName) : null;

        try {
            slots.push(createSlot(i, exists, buffer, players));
        } catch (e) {
            console.error(`Failed to parse save slot ${i}:`, e);
            slots.push(createSlot(i, exists, null, players));
        }
    }

    return slots;
}

/**
 * Load a specific save slot with full details
 * @param {number} slotNumber - Slot number (0-9)
 * @returns {Promise<SaveSlot|null>}
 */
export async function loadSaveSlot(slotNumber) {
    if (slotNumber < 0 || slotNumber > 9) {
        throw new Error('Invalid slot number');
    }

    const buffer = await readBinaryFile(getSaveFileName(slotNumber));
    if (!buffer) {
        return null;
    }

    return createSlot(slotNumber, true, buffer, await loadPlayers());
}

/**
 * Save changes to a save slot
 * @param {number} slotNumber - Slot number (0-9)
 * @param {ArrayBuffer} buffer - Modified buffer to save
 * @returns {Promise<boolean>}
 */
export async function saveSaveSlot(slotNumber, buffer) {
    if (slotNumber < 0 || slotNumber > 9) {
        throw new Error('Invalid slot number');
    }

    const fileName = getSaveFileName(slotNumber);
    const success = await writeBinaryFile(fileName, buffer);
    if (success) {
        window.dispatchEvent(new CustomEvent('opfs-save-slot-written', {
            detail: { slot: slotNumber }
        }));
    }
    return success;
}

/**
 * Update a save slot with specific changes
 * @param {number} slotNumber - Slot number (0-9)
 * @param {Object} updates - Updates to apply, each a single change or an array of them
 * @param {Object} [updates.header] - Header updates (currentAct, actorId)
 * @param {Object} [updates.missionScore] - Mission score, a missing state is added
 * @param {Object} [updates.variable]
 * @param {Object|Object[]} [updates.character]
 * @param {Object|Object[]} [updates.plant]
 * @param {Object|Object[]} [updates.building]
 * @param {number} [updates.nextVariant]
 * @param {Object} [updates.texture]
 * @returns {Promise<SaveSlot|null>} - Updated slot data
 */
export async function updateSaveSlot(slotNumber, updates) {
    const slot = await loadSaveSlot(slotNumber);
    if (!slot) {
        console.error('Failed to load save slot');
        return null;
    }

    let buffer = slot.buffer;
    const apply = (changes, update) => {
        for (const change of [changes ?? []].flat()) {
            buffer = update(createSerializer(buffer), change) ?? buffer;
        }
    };

    apply(updates.header, (save, header) => save.updateHeader(header));
    apply(updates.missionScore, (save, { missionType, actorId, scoreType, value }) =>
        save.updateMissionScore(missionType, actorId, scoreType, value));
    apply(updates.variable, (save, { name, value }) => save.updateVariable(name, value));
    apply(updates.character, (save, { characterIndex, field, value }) =>
        save.updateCharacter(characterIndex, field, value));
    apply(updates.plant, (save, { plantIndex, field, value }) => save.updatePlant(plantIndex, field, value));
    apply(updates.building, (save, { buildingIndex, field, value }) =>
        save.updateBuilding(buildingIndex, field, value));
    apply(updates.nextVariant, (save, variant) => save.updateNextVariant(variant));
    apply(updates.texture, (save, { textureName, textureData }) =>
        save.updateAct1Texture(textureName, textureData));

    // Only save if something was actually modified
    if (buffer === slot.buffer) {
        return slot;
    }

    const success = await saveSaveSlot(slotNumber, buffer);
    if (!success) {
        console.error('Failed to save slot');
        return null;
    }

    // Re-load and return updated slot
    return await loadSaveSlot(slotNumber);
}

/**
 * Update a player's name in Players.gsi
 * @param {number} playerIndex - Index in Players.gsi (0-8)
 * @param {string} newName - New name (max 7 chars, A-Z only)
 * @returns {Promise<boolean>} - True if successful
 */
export async function updatePlayerName(playerIndex, newName) {
    // Load current players data
    const players = await loadPlayers();
    if (!players) {
        console.error('Failed to load Players.gsi');
        return false;
    }

    if (playerIndex < 0 || playerIndex >= players.players.length) {
        console.error('Invalid player index');
        return false;
    }

    // Create serializer and update name
    const serializer = createPlayersSerializer(players);
    serializer.updateName(playerIndex, newName);

    // Serialize and save
    const buffer = serializer.serialize();
    const success = await writeBinaryFile(PLAYERS_FILE, buffer);

    if (success) {
        // Clear cache so next load gets fresh data
        clearPlayersCache();
        window.dispatchEvent(new CustomEvent('opfs-save-file-written', {
            detail: { filename: PLAYERS_FILE }
        }));
    }

    return success;
}

/**
 * Delete a player along with their save file and high scores
 * @param {SaveSlot} slot - Slot to delete
 * @returns {Promise<boolean>} - True if successful
 */
export async function deleteSaveSlot({ slotNumber, header }) {
    // A cloud restore replaces the same files. Never let the two interleave.
    return navigator.locks.request(SAVES_LOCK, async () => {
        const root = await getOpfsRoot();
        const read = async (filename) => (await readStoredFile(root, filename))?.arrayBuffer() ?? null;
        const players = parsePlayers(await read(PLAYERS_FILE));
        const history = await read(HISTORY_FILE);
        const files = [];

        // The game matches names to save files by position, so every later
        // save moves down one slot.
        for (let i = slotNumber; i < players.count; i++) {
            files.push({
                filename: getSaveFileName(i),
                data: i + 1 < players.count ? await read(getSaveFileName(i + 1)) : null
            });
        }

        const serializer = createPlayersSerializer(players);
        serializer.remove(slotNumber);
        files.push({ filename: PLAYERS_FILE, data: serializer.serialize() });
        if (history) files.push({ filename: HISTORY_FILE, data: removePlayerScores(history, header.playerId) });

        const success = await writeBinaryFiles(files);
        clearPlayersCache();
        if (success) {
            window.dispatchEvent(new CustomEvent('opfs-save-file-deleted', {
                detail: { filename: getSaveFileName(players.count) }
            }));
            window.dispatchEvent(new CustomEvent('opfs-save-state-changed'));
        }
        return success;
    });
}
