<script module>
    const congratsImage = 'images/congrats.webp';

    export const preloadImages = [congratsImage];
</script>

<script>
    import BackButton from './BackButton.svelte';
    import ExternalLinkIcon from './icons/ExternalLinkIcon.svelte';
    import { pageSearch } from '../stores.js';
    import { replacePageOptions } from './replacePageOptions.js';

    const groups = [
        {
            id: 'media', label: 'Watch & listen', resources: [
                { href: 'https://www.youtube.com/watch?v=bG55COe_f8I', source: 'YouTube', title: 'The Making of LEGO Island', desc: 'MattKC’s documentary about the people who built the island.' },
                { href: 'https://www.youtube.com/watch?v=Poaxx9sMxjw', source: 'YouTube', title: 'LEGO Island Radio 24/7', desc: 'The game soundtrack, complete with the original DJ interludes.' },
                { href: 'https://projectisland.org/music/', source: 'Project Island', title: 'Restored soundtrack', desc: 'High-quality recordings restored by composer Lorin Nelson.' },
                { href: 'https://www.youtube.com/watch?v=fodBG_QylVM', source: 'YouTube', title: 'Behind the Scenes', desc: 'A promotional video filmed while the game was in development.' }
            ]
        },
        {
            id: 'archive', label: 'Archive', resources: [
                { href: '/pdf/poster.pdf', source: 'PDF · 218 KB', title: 'Free poster', desc: 'Print the poster that came in the original game box.' },
                { href: 'https://www.legoisland.org/', source: 'LEGOIsland.org', title: 'LEGO Island Wiki', desc: 'Meet the characters and explore the game through fan research.' },
                { href: 'https://www.legoisland.org/wiki/The_Making_of_LEGO_Island', source: 'LEGOIsland.org', title: 'Wes Jenkins’ memoir', desc: 'The creative director’s unfinished account of making LEGO Island.' },
                { href: 'https://brickstobytes.org/games/lego-island', source: 'Bricks to Bytes', title: 'Development materials', desc: 'Browse concept art and documents from the original team.' },
                { href: 'https://le717.github.io/LEGO-Island-VGF/legoisland/#interview', source: 'Video Game Flashback', title: 'Interview with Wes Jenkins', desc: 'The creative director looks back at production.' },
                { href: 'https://tcrf.net/LEGO_Island', source: 'The Cutting Room Floor', title: 'What got cut?', desc: 'Discover unused artwork and hidden files in the retail game.' }
            ]
        },
        {
            id: 'code', label: 'Tools & code', resources: [
                { href: 'https://github.com/isledecomp/LEGOIslandRebuilder', source: 'GitHub', title: 'LEGO Island Rebuilder', desc: 'Launch, patch and modify the original 1997 PC game.' },
                { href: 'https://github.com/isledecomp/SIEdit', source: 'GitHub', title: 'SIEdit', desc: 'Inspect and edit the game’s .si scripts and resources.' },
                { href: 'https://github.com/isledecomp/isle', source: 'GitHub', title: 'LEGO Island Decompilation', desc: 'The project that reconstructed the original game’s code.' },
                { href: 'https://github.com/isledecomp/isle-portable', source: 'GitHub', title: 'LEGO Island, Portable Version', desc: 'The cross-platform port that powers the browser version.' },
                { href: 'https://github.com/isledecomp/isle.pizza', source: 'GitHub', title: 'isle.pizza frontend', desc: 'Explore the source code for this site.' }
            ]
        }
    ];

    $: filter = new URLSearchParams($pageSearch).get('group');
    $: selected = groups.find(group => group.id === filter);
</script>

<div id="free-stuff-page" class="page-content">
    <BackButton />
    <div class="page-inner-content">
        <header>
            <div>
                <h1>Free Stuff</h1>
                <p>All links open in a new tab.</p>
            </div>
            <img src={congratsImage} alt="LEGO Island characters celebrating">
        </header>

        <div class="filters" role="group" aria-label="Filter resources">
            <button aria-pressed={!selected} onclick={() => replacePageOptions({ group: null })}>All</button>
            {#each groups as group}
                <button aria-pressed={selected === group} onclick={() => replacePageOptions({ group: group.id })}>
                    {group.label}
                </button>
            {/each}
        </div>

        {#each selected ? [selected] : groups as group}
            <section>
                <h2>{group.label} <span>{group.resources.length}</span></h2>
                <div class="resource-list">
                    {#each group.resources as resource}
                        <a href={resource.href} target="_blank" rel="noopener noreferrer" class="resource-item">
                            <h3>{resource.title}</h3>
                            <span>{resource.source} <ExternalLinkIcon /></span>
                            <p>{resource.desc}</p>
                        </a>
                    {/each}
                </div>
            </section>
        {/each}

        <blockquote>
            <p>“In November of 2010, after all was said and done, I started getting emails from a few kids
                and some adults telling me how cool they thought LEGO Island was. Some people actually still
                play it. I was quite thrilled by these emails and actually quite honored.”</p>
            <footer>Wes Jenkins, Creative Director</footer>
        </blockquote>
    </div>
</div>

<style>
    .page-inner-content { text-align: left; }
    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 14px;
    }

    header h1 { font-size: 26px; margin: 0 0 5px; }
    header p { margin: 0; font-size: 14px; }
    header img { width: min(36%, 150px); aspect-ratio: 322 / 176; border-radius: 6px; }

    .filters {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .filters button {
        min-height: 42px;
        padding: 6px 16px;
        border: 1px solid var(--color-border-medium);
        border-radius: 6px;
        background: var(--color-bg-card);
        color: var(--color-text-medium);
        font-weight: bold;
        font-size: 14px;
        cursor: pointer;
    }

    .filters button:hover { color: white; border-color: var(--color-text-muted); }
    .filters button[aria-pressed="true"] {
        color: var(--color-primary);
        background: var(--color-primary-surface);
        border-color: var(--color-primary);
    }

    h2 { margin: 24px 0 10px; font-size: 19px; }
    h2 span { margin-left: 4px; font-size: 14px; font-weight: normal; color: var(--color-text-medium); }

    .resource-list {
        background: var(--color-bg-card);
        border: 1px solid var(--color-border-dark);
        border-radius: 8px;
    }

    .resource-item {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 4px 16px;
        padding: 14px 16px;
        align-items: baseline;
        border-radius: 6px;
    }

    .resource-item + .resource-item { border-top: 1px solid var(--color-border-dark); }
    .resource-item:is(:hover, :focus-visible) { background: var(--color-bg-panel); text-decoration: none; }
    .resource-item:is(:hover, :focus-visible) h3 { text-decoration: underline; }
    .resource-item h3 { margin: 0; font-size: 16px; line-height: 1.3; }
    .resource-item > span { color: #ccc; font-size: 13px; white-space: nowrap; }
    .resource-item p { grid-column: 1 / -1; margin: 0; font-size: 15px; line-height: 1.45; }

    blockquote {
        border-left: 3px solid var(--color-primary);
        padding: 0 16px;
        margin: 28px 0 8px;
    }
    blockquote p { margin: 0 0 8px; font-style: italic; font-size: 15px; }
    blockquote footer { color: var(--color-text-medium); font-weight: bold; font-size: 14px; }

    @media (max-width: 520px) {
        .resource-item { grid-template-columns: 1fr; padding: 12px; }
        .resource-item > span { order: 1; margin-top: 2px; }
        .filters button { flex: 1 1 auto; font-size: 13px; padding-inline: 6px; }
    }
    @media (max-width: 380px) {
        .filters { display: grid; grid-template-columns: 1fr 1fr; }
    }
</style>
