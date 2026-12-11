<script lang="ts">
	import { artCategoryLabel, type Artwork } from '$lib/data/artworks';

	interface Props {
		artworks: Artwork[];
		/** Called with the index of the clicked piece. */
		onOpen?: (index: number) => void;
		/** When given, tiles are links (used on the homepage) instead of buttons. */
		hrefFor?: (artwork: Artwork) => string;
	}

	let { artworks, onOpen, hrefFor }: Props = $props();

	const TILE =
		'art-tile group relative block w-full overflow-hidden border border-slate-800 bg-slate-900 text-left transition-colors hover:border-accent-secondary focus-visible:border-accent-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-secondary';
</script>

{#snippet tile(artwork: Artwork)}
	<img
		src={artwork.image}
		alt={artwork.alt ?? artwork.title}
		width={artwork.width}
		height={artwork.height}
		loading="lazy"
		decoding="async"
		class="block h-auto w-full"
		style:image-rendering={artwork.category === 'pixel-art'
			? 'pixelated'
			: null}
	/>

	{#if artwork.category === '3d'}
		<span
			class="absolute top-2 right-2 border border-accent-secondary bg-black/80 px-1.5 py-0.5 text-[10px] tracking-[0.2em] text-accent-highlight"
		>
			3D
		</span>
	{/if}

	<span
		class="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-black/90 to-transparent px-3 pt-8 pb-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
	>
		<span class="text-sm text-slate-100" aria-hidden="true">
			{artwork.title}
		</span>
		<span class="text-[10px] tracking-[0.2em] text-slate-400 uppercase">
			{artCategoryLabel(artwork.category)}
		</span>
	</span>
{/snippet}

<ul class="art-grid">
	{#each artworks as artwork, i (artwork.id)}
		<li>
			{#if hrefFor}
				<a href={hrefFor(artwork)} class={TILE}>
					{@render tile(artwork)}
				</a>
			{:else}
				<button type="button" class={TILE} onclick={() => onOpen?.(i)}>
					{@render tile(artwork)}
				</button>
			{/if}
		</li>
	{/each}
</ul>

<style>
	/* Masonry with CSS columns: two columns on phones, then as many ~17rem
	   columns as the screen has room for. */
	.art-grid {
		columns: 2;
		column-gap: 0.75rem;
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.art-grid li {
		break-inside: avoid;
		margin-bottom: 0.75rem;
	}

	@media (min-width: 640px) {
		.art-grid {
			columns: 17rem;
			column-gap: 1rem;
		}

		.art-grid li {
			margin-bottom: 1rem;
		}
	}
</style>
