<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { SEO } from '@parallaxrealms/pxp-components';
	import JsonLd from '$lib/components/custom/seo/JsonLd.svelte';
	import { ART_CATEGORIES, type ArtCategory } from '$lib/data/artworks';
	import { getAllArtworks } from '$lib/data/artworkCatalog';
	import ArtFilters from '$lib/components/custom/art/ArtFilters.svelte';
	import ArtGrid from '$lib/components/custom/art/ArtGrid.svelte';
	import ArtViewer from '$lib/components/custom/art/ArtViewer.svelte';

	let { data } = $props();

	const artworks = getAllArtworks();

	const counts = Object.fromEntries(
		ART_CATEGORIES.map((c) => [
			c.id,
			artworks.filter((a) => a.category === c.id).length,
		]),
	) as Record<ArtCategory, number>;

	// Kinds switched on; none means everything is shown
	let selected = $state<ArtCategory[]>([]);
	let filtered = $derived(
		selected.length === 0
			? artworks
			: artworks.filter((a) => selected.includes(a.category)),
	);

	let viewerOpen = $state(false);
	let viewerIndex = $state(0);

	function openViewer(index: number) {
		viewerIndex = index;
		viewerOpen = true;
	}

	// /art?piece=<slug> (used by the homepage tiles) opens that piece directly
	onMount(() => {
		const slug = page.url.searchParams.get('piece');
		if (!slug) return;
		const index = artworks.findIndex((a) => a.slug === slug);
		if (index !== -1) openViewer(index);
	});

	const SITE_URL = 'https://www.parallaxandpixel.com';
	const collectionSchema = {
		'@type': 'CollectionPage',
		name: 'Art | Parallax&Pixel',
		url: `${SITE_URL}/art`,
		mainEntity: {
			'@type': 'ItemList',
			itemListElement: artworks.map((artwork, i) => ({
				'@type': 'ListItem',
				position: i + 1,
				name: artwork.title,
				url: `${SITE_URL}/art?piece=${artwork.slug}`,
			})),
		},
	};
</script>

<SEO
	twitterHandle=""
	title="Art | Parallax&Pixel"
	description="Traditional, digital, pixel art, 3D models. These are my mediums."
	siteName="Parallax&Pixel"
	siteUrl="https://www.parallaxandpixel.com"
	author="Parallax"
	ogImage="/preview/self_circle.webp"
/>

<JsonLd data={collectionSchema} />

<div class="min-h-screen bg-slate-950">
	<!-- Header -->
	<header
		class="relative overflow-hidden border-b border-slate-800 bg-slate-950"
	>
		<div
			class="header-glow pointer-events-none absolute inset-0"
			aria-hidden="true"
		></div>
		<div class="relative px-5 py-5 sm:px-8 lg:px-10 lg:py-6">
			<a
				href="/"
				class="mb-3 inline-block text-sm text-slate-400 transition-colors hover:text-accent-highlight"
			>
				../ back to home
			</a>

			<p
				class="mb-1.5 text-xs tracking-[0.35em] text-accent-highlight uppercase"
			>
				portfolio // art index
			</p>

			<h1
				class="mb-2 text-4xl leading-tight font-bold text-slate-100 md:text-5xl"
			>
				Art<span class="text-accent-secondary">work</span>
			</h1>

			<p class="text-lg leading-relaxed text-slate-300">
				Traditional, digital, pixel art, 3D models. These are my mediums.
			</p>

			<p class="mt-3 text-xs tracking-[0.25em] text-slate-500 uppercase">
				{artworks.length} pieces indexed
			</p>
		</div>
	</header>

	<main id="main" tabindex="-1" class="focus:outline-none">
		{#if artworks.length === 0}
			<div class="py-24 text-center">
				<p class="text-lg text-slate-300">Artwork coming soon!</p>
			</div>
		{:else}
			<div class="px-5 py-6 sm:px-8 lg:px-10">
				<div class="mb-6">
					<ArtFilters
						bind:selected
						{counts}
						shown={filtered.length}
						total={artworks.length}
					/>
				</div>

				<ArtGrid artworks={filtered} onOpen={openViewer} />
			</div>

			<div class="px-6 py-12 text-center">
				<span class="text-xs tracking-[0.35em] text-slate-500 uppercase">
					// end of index
				</span>
			</div>
		{/if}
	</main>
</div>

<ArtViewer
	artworks={filtered}
	bind:index={viewerIndex}
	bind:open={viewerOpen}
	canSaveThumbnail={!!data.session}
/>

<style>
	.header-glow {
		background:
			radial-gradient(
				ellipse 80% 60% at 15% 0%,
				rgba(37, 161, 142, 0.12),
				transparent 60%
			),
			radial-gradient(
				ellipse 60% 50% at 90% 100%,
				rgba(159, 255, 203, 0.06),
				transparent 60%
			);
	}
</style>
