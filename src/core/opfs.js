// OPFS Config Manager - handles saving/loading configuration via Origin Private File System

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
            const open = [], staged = [];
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
                for (const { filename, data, accessHandle } of open) {
                    if (!data) continue;
                    const handle = await root.getFileHandle(filename);
                    accessHandle.close();
                    if (handle.createWritable) {
                        const stream = await handle.createWritable({ mode: 'exclusive' });
                        staged.push({ commit: () => stream.close(), abort: () => stream.abort() });
                        await stream.write(data);
                    } else {
                        const name = crypto.randomUUID() + '.part';
                        const temp = await root.getFileHandle(name, { create: true });
                        staged.push({ commit: () => temp.move(root, filename), abort: () => root.removeEntry(name) });
                        const writer = await temp.createSyncAccessHandle();
                        try {
                            const size = writer.write(new Uint8Array(data), { at: 0 });
                            writer.flush();
                            if (size !== data.byteLength || writer.getSize() !== size) throw new Error('Incomplete write');
                        } finally {
                            writer.close();
                        }
                    }
                }
                for (const file of staged) await file.commit();
                for (const { accessHandle } of open) accessHandle.close();
                for (const { filename, data } of open) {
                    if (!data) await root.removeEntry(filename);
                }
                self.postMessage({ status: 'success' });
            } catch (err) {
                for (const file of staged) await file.abort().catch(() => {});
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
 * @returns {Promise<boolean>} - True if successful
 */
export async function writeBinaryFile(filename, data) {
    // When OPFS is unavailable altogether (e.g. private browsing), that state
    // is already known and surfaced, so skip the write.
    if (!(await getOpfsRoot())) {
        return false;
    }

    return writeBinaryFiles([{ filename, data }]);
}

/**
 * Write a text file to OPFS
 * @param {string} filename - Name of the file
 * @param {string} content - Text content to write
 * @returns {Promise<boolean>} - True if successful
 */
export async function writeTextFile(filename, content) {
    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    return writeBinaryFile(filename, data.buffer);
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
