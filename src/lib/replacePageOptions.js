import { pageSearch } from '../stores.js';

// Keep the open topic in the current history entry so Back returns to the
// previous page rather than stepping through every tab and disclosure.
export function replacePageOptions(options) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(options)) {
        if (value == null) url.searchParams.delete(key);
        else url.searchParams.set(key, value);
    }
    history.replaceState(history.state, '', url);
    pageSearch.set(url.search);
}
