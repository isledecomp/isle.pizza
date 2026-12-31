<script>
    import { picture } from './art.js';

    let { scenario, mode } = $props();
</script>

<img class="picture" src={picture(scenario, mode)} alt="" style:--crop={scenario.crop} />

<style>
    .picture {
        display: block;
        width: 100%;
        height: 100%;
        border-radius: inherit;
        object-fit: cover;
        object-position: var(--crop, center);
        background: var(--navy);
    }
</style>
