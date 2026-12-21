// Authentication client for isle.pizza API (better-auth)
import { createAuthClient } from 'better-auth/client';
import { anonymousClient } from 'better-auth/client/plugins';
import { writable } from 'svelte/store';
import { API_URL } from './config.js';

export const authClient = createAuthClient({
    baseURL: API_URL,
    plugins: [
        anonymousClient(),
    ],
    fetchOptions: {
        credentials: 'include'
    }
});

// Reactive session store: undefined = loading, null = logged out, object = logged in
export const authSession = writable(undefined);

// Check session on load
export async function initAuth() {
    try {
        const session = await authClient.getSession();
        const data = session?.data || null;
        authSession.set(data);
    } catch (e) {
        // Not logged in or server unavailable
        console.warn('Unable to reach the API server');
        authSession.set(null);
    }
}

export async function signInWithDiscord() {
    const result = await authClient.signIn.social({ provider: 'discord', callbackURL: location.href });
    if (!result?.data || result.error) throw new Error('Discord is unavailable');
}

export async function signInAnonymously() {
    const result = await authClient.signIn.anonymous();
    if (!result?.data || result.error) throw new Error('Guest access is unavailable');
    authSession.set(result.data);
}

export async function signOut() {
    // Keep local data and the option to retry if the server is unreachable.
    const result = await authClient.signOut();
    if (result?.error) throw new Error('Sign out failed');
    authSession.set(null);
}
