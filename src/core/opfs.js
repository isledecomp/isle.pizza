// OPFS Config Manager - handles saving/loading configuration via Origin Private File System
import { showToast } from './toast.js';

export const CONFIG_FILE = 'isle.ini';

// ============================================================================
// Core OPFS Operations
// ============================================================================

/**
 * Get OPFS root directory
 * @returns {Promise<FileSystemDirectoryHandle|null>}
 */
export async function getOpfsRoot() {
    try {
        return await navigator.storage.getDirectory();
    } catch (e) {
        console.error("OPFS not available or permission denied.", e);
        return null;
    }
}

/**
 * Get a file handle from OPFS
 * @param {string} filename - Name of the file
 * @param {boolean} create - Whether to create the file if it doesn't exist
 * @returns {Promise<FileSystemFileHandle|null>}
 */
export async function getFileHandle(filename = CONFIG_FILE, create = true) {
    try {
        const root = await getOpfsRoot();
        if (!root) return null;
        return await root.getFileHandle(filename, { create });
    } catch (e) {
        if (e.name === 'NotFoundError') return null;
        console.error("Failed to get file handle:", e);
        return null;
    }
}

/**
 * Check if a file exists in OPFS
 * @param {string} filename - Name of the file
 * @returns {Promise<boolean>}
 */
export async function fileExists(filename) {
    const handle = await getFileHandle(filename, false);
    return handle !== null;
}

// Sync can replace absent files, so distinguish a missing entry from failed
// access to an existing one. Propagate errors after opening the handle, too.
export async function readStoredFile(root, filename) {
    if (!root) throw new Error('Device storage unavailable');
    let handle;
    try {
        handle = await root.getFileHandle(filename);
    } catch (error) {
        if (error.name === 'NotFoundError') return null;
        throw error;
    }
    return handle.getFile();
}

/**
 * Read a binary file from OPFS
 * @param {string} filename - Name of the file
 * @returns {Promise<ArrayBuffer|null>} - File contents or null if not found
 */
export async function readBinaryFile(filename) {
    try {
        const file = await readStoredFile(await getOpfsRoot(), filename);
        return file ? await file.arrayBuffer() : null;
    } catch (e) {
        console.error('Failed to read binary file:', e);
        return null;
    }
}

/**
 * Write or remove OPFS files using Web Worker pattern (Safari-compatible).
 * Every file is opened before the first change, so a locked file leaves the
 * others untouched.
 * @param {Array<{ filename: string, data: ArrayBuffer|Uint8Array|null }>} files - Null data removes the file
 * @returns {Promise<boolean>} - True if successful
 */
export async function writeBinaryFiles(files) {
    const workerCode = `
        self.onmessage = async (e) => {
            const open = [];
            try {
                const root = await navigator.storage.getDirectory();
                for (const { filename, data } of e.data) {
                    let handle;
                    try {
                        handle = await root.getFileHandle(filename, { create: !!data });
                    } catch (err) {
                        if (!data && err.name === 'NotFoundError') continue;
                        throw err;
                    }
                    open.push({ filename, data, accessHandle: await handle.createSyncAccessHandle() });
                }
                for (const { data, accessHandle } of open) {
                    if (!data) continue;
                    accessHandle.truncate(0);
                    accessHandle.write(new Uint8Array(data), { at: 0 });
                    accessHandle.flush();
                }
                for (const { accessHandle } of open) accessHandle.close();
                for (const { filename, data } of open) {
                    if (!data) await root.removeEntry(filename);
                }
                self.postMessage({ status: 'success' });
            } catch (err) {
                for (const { accessHandle } of open) accessHandle.close();
                self.postMessage({ status: 'error', message: 'Failed to save files: ' + err.message });
            }
        };
    `;

    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);

    return new Promise((resolve) => {
        const finish = (error) => {
            URL.revokeObjectURL(workerUrl);
            worker.terminate();
            if (error) console.error(error);
            resolve(!error);
        };
        worker.onmessage = (e) => finish(e.data.status === 'success' ? null : e.data.message);
        worker.onerror = (e) => finish('An error occurred in the file-saving worker: ' + e.message);
        worker.postMessage(files);
    });
}

/**
 * Write a binary file to OPFS
 * @param {string} filename - Name of the file
 * @param {ArrayBuffer|Uint8Array} data - Binary data to write
 * @param {boolean} silent - If true, don't show toast notification
 * @param {string} toastMsg - Custom toast message (default: 'Settings saved')
 * @returns {Promise<boolean>} - True if successful
 */
export async function writeBinaryFile(filename, data, silent = false, toastMsg = 'Settings saved') {
    // When OPFS is unavailable altogether (e.g. private browsing), that state
    // is already known and surfaced — skip the write without an error toast.
    if (!(await getOpfsRoot())) {
        return false;
    }

    const success = await writeBinaryFiles([{ filename, data }]);
    if (!silent) {
        if (success) showToast(toastMsg);
        else showToast('Failed to save ' + filename, { error: true, duration: 4000 });
    }
    return success;
}

/**
 * Write a text file to OPFS
 * @param {string} filename - Name of the file
 * @param {string} content - Text content to write
 * @param {boolean} silent - If true, don't show toast notification
 * @param {string} toastMsg - Custom toast message
 * @returns {Promise<boolean>} - True if successful
 */
export async function writeTextFile(filename, content, silent = false, toastMsg = 'Settings saved') {
    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    return writeBinaryFile(filename, data.buffer, silent, toastMsg);
}

/**
 * List all files in OPFS matching a pattern
 * @param {RegExp} pattern - Regular expression to match filenames
 * @returns {Promise<string[]>} - Array of matching filenames
 */
export async function listFiles(pattern) {
    try {
        const root = await getOpfsRoot();
        if (!root) return [];

        const files = [];
        for await (const entry of root.values()) {
            if (entry.kind === 'file' && pattern.test(entry.name)) {
                files.push(entry.name);
            }
        }
        return files;
    } catch (e) {
        console.error('Failed to list files:', e);
        return [];
    }
}

// ============================================================================
// Config File Operations
// ============================================================================

/**
 * Read the Language value from the INI config file.
 * @returns {Promise<string>} Language code (e.g. 'en', 'de'), defaults to 'en'
 */
export async function getConfigLanguage() {
    try {
        const handle = await getFileHandle(CONFIG_FILE, false);
        if (!handle) return 'en';
        const file = await handle.getFile();
        const text = await file.text();
        if (!text) return 'en';
        for (const line of text.split('\n')) {
            if (line.startsWith('[') || !line.includes('=')) continue;
            const [key, ...valueParts] = line.split('=');
            if (key.trim().toLowerCase() === 'language') return valueParts.join('=').trim() || 'en';
        }
        return 'en';
    } catch {
        return 'en';
    }
}
