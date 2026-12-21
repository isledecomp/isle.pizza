<script>
    import { showGoodbyePopup } from '../stores.js';
    import Modal from './Modal.svelte';
    import ExternalLinkIcon from './icons/ExternalLinkIcon.svelte';

    function stay() {
        showGoodbyePopup.set(false);
    }
</script>

{#if $showGoodbyePopup}
    <Modal title="Leave LEGO Island?" onClose={stay}>
        <div id="goodbye-popup">
            <img src="images/later.webp" alt="" width="88" height="110">
            <h2>See you later, Brickulator!</h2>
            <p>Want to leave the game menu and visit the LEGO Island Wiki at legoisland.org?</p>
            <button class="modal-action primary" onclick={stay}>Stay here</button>
            <a class="modal-action" href="https://legoisland.org">Visit the wiki <ExternalLinkIcon /></a>
        </div>
    </Modal>
{/if}

<style>
    #goodbye-popup { text-align: center; }
    img { border-radius: 9px; margin-bottom: 12px; }
    @media (max-height: 430px) { img { display: none; } }
</style>
