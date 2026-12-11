<script lang="ts">
	import { Box } from 'lucide-svelte';
	import { artCategoryLabel, type Artwork } from '$lib/data/artworks';
	import { isAnimated } from '$lib/data/artworkCatalog';
	import SpriteStrip from './SpriteStrip.svelte';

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

	// Images are fetched lazily as they near the screen. One that is still
	// loading stays hidden over the tile's placeholder and fades in when it
	// arrives; one that is already there (cached, or loaded before the page
	// became interactive) is left alone.
	function fadeInWhenLoaded(img: HTMLImageElement) {
		if (img.complete) return;
		img.style.opacity = '0';
		const show = () => {
			img.style.opacity = '1';
		};
		img.addEventListener('load', show, { once: true });
		img.addEventListener('error', show, { once: true });
		return {
			destroy() {
				img.removeEventListener('load', show);
				img.removeEventListener('error', show);
			}
		};
	}
</script>

{#snippet tile(artwork: Artwork)}
	{#if artwork.image && (artwork.frames ?? 0) > 1}
		<SpriteStrip
			src={artwork.image}
			frames={artwork.frames ?? 1}
			frameMs={artwork.frameMs}
			frameWidth={artwork.width}
			frameHeight={artwork.height}
			label={artwork.alt ?? artwork.title}
		/>
	{:else if artwork.image}
		<!-- The grid shows the small copy when there is one; the full file is
		     only fetched when the piece is opened. -->
		<img
			use:fadeInWhenLoaded
			src={artwork.thumb ?? artwork.image}
			alt={artwork.alt ?? artwork.title}
			width={artwork.width}
			height={artwork.height}
			loading="lazy"
			decoding="async"
			class="block h-auto w-full transition-opacity duration-500"
			style:image-rendering={artwork.category === 'pixel-art' ? 'pixelated' : null}
		/>
	{:else}
		<!-- No picture yet (a 3D model without a poster) -->
		<span class="flex aspect-square w-full flex-col items-center justify-center gap-3 bg-black px-3">
			<Box class="h-10 w-10 text-slate-600" aria-hidden="true" />
			<span class="text-center text-sm text-slate-300">{artwork.title}</span>
		</span>
	{/if}

	{#if artwork.category === '3d'}
		<span
			class="absolute top-2 right-2 border border-accent-secondary bg-black/80 px-1.5 py-0.5 text-[10px] tracking-[0.2em] text-accent-highlight"
		>
			3D
		</span>
	{:else if isAnimated(artwork)}
		<span
			class="absolute top-2 right-2 border border-accent-secondary bg-black/80 px-1.5 py-0.5 text-[10px] tracking-[0.2em] text-accent-highlight"
		>
			ANIM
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
