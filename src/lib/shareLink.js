// Cancelling the system share sheet shouldn't change the user's clipboard.
export async function shareLink(url, text) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try {
            await navigator.share(text ? { url, text } : { url });
            return 'shared';
        } catch (error) {
            if (error.name === 'AbortError') return;
        }
    }
    try {
        await navigator.clipboard.writeText(url);
        return 'copied';
    } catch {
        return 'manual';
    }
}
