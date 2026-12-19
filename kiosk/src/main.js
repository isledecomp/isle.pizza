import Kiosk from './Kiosk.svelte';
import { mount } from 'svelte';
import './kiosk.css';

export default mount(Kiosk, {
    target: document.getElementById('kiosk')
});
