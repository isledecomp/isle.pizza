<script>
    let { name } = $props();

    const paths = {
        clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18 M12 7v5l3.5 2',
        next: 'M9 5l7 7-7 7',
        back: 'M20 12H4 M11 5l-7 7 7 7',
        check: 'M4 12l5 5L20 6',
        play: 'M6 4l13 8-13 8z',
        tap: 'M4 9a6 6 0 1 1 12 0 M8 14V8a2 2 0 0 1 4 0v4l6 1.5q2 .5 2 3L19 22H9l-5-6q-1-2 1-3 1-.5 3 1z',
        slide: 'M7 7l5-5 5 5 M12 2v10 M12 15a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7',
        warning: 'M12 2L1.5 21h21z M12 9v4 M12 17h.01'
    };
</script>

<svg width="1em" height="1em" viewBox="0 0 24 24" fill={name === 'play' ? 'currentColor' : 'none'}
    stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={paths[name]} />
</svg>
