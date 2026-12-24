/**
 * Editor for History.gsi file - the high scores in the Information Center
 */
import { BinaryWriter } from './BinaryWriter.js';

// Next player ID (S16), entry count (S16)
const HEADER_SIZE = 4;
// Index (S16), total score (S16), 25 mission scores (U8), 7 name letters (S16), player ID (S16)
const ENTRY_SIZE = 45;
const PLAYER_ID_OFFSET = 43;

/**
 * Remove a player's high scores
 * @param {ArrayBuffer} buffer - Raw file contents
 * @param {number} playerId - Player ID from the save file header
 * @returns {ArrayBuffer}
 */
export function removePlayerScores(buffer, playerId) {
    if (buffer.byteLength < HEADER_SIZE) return buffer;

    const view = new DataView(buffer);
    const kept = [];
    for (let start = HEADER_SIZE; start + ENTRY_SIZE <= buffer.byteLength; start += ENTRY_SIZE) {
        if (view.getInt16(start + PLAYER_ID_OFFSET, true) !== playerId) {
            kept.push(new Uint8Array(buffer, start, ENTRY_SIZE));
        }
    }

    const writer = new BinaryWriter(buffer.byteLength);
    writer.writeS16(view.getInt16(0, true));
    writer.writeS16(kept.length);
    kept.forEach((entry, index) => {
        writer.writeS16(index);
        for (const byte of entry.subarray(2)) writer.writeU8(byte);
    });
    return writer.toArrayBuffer();
}
