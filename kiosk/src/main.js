import Kiosk from './Kiosk.svelte';
import { mount } from 'svelte';
import './kiosk.css';

const app = mount(Kiosk, {
    target: document.getElementById('kiosk')
});

document.getElementById('kiosk-boot')?.remove();
if (!window.kioskBootFailed) {
    clearTimeout(window.kioskBootRetry);
    try {
        sessionStorage.removeItem('kiosk-boot');
    } catch {}
}

export default app;
