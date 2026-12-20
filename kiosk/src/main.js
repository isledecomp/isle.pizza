import Kiosk from './Kiosk.svelte';
import { mount } from 'svelte';
import './kiosk.css';

clearTimeout(window.kioskBootRetry);
document.getElementById('kiosk-boot')?.remove();

export default mount(Kiosk, {
    target: document.getElementById('kiosk')
});
