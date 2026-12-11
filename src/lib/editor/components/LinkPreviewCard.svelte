<script lang="ts">
	// A mock of the card chat apps and social sites build from a page's meta
	// tags: large image, site name, title, description.

	interface Props {
		title: string;
		description: string;
		image: string;
		domain?: string;
	}

	let { title, description, image, domain = 'parallaxandpixel.com' }: Props = $props();

	// The image's own size, to warn when a site would shrink it to a thumbnail
	let size = $state<{ src: string; w: number; h: number } | null>(null);
	let failed = $state(false);

	$effect(() => {
		const url = image;
		failed = false;
		if (!url) return;
		const img = new Image();
		img.onload = () => (size = { src: url, w: img.naturalWidth, h: img.naturalHeight });
		img.onerror = () => (failed = true);
		img.src = url;
		return () => {
			img.onload = null;
			img.onerror = null;
		};
	});

	let loaded = $derived(size && size.src === image ? size : null);
</script>

<div class="card">
	<div class="image">
		{#if image && !failed}
			<img src={image} alt="" />
		{:else}
			<span class="missing">Image could not be loaded</span>
		{/if}
	</div>
	<div class="text">
		<span class="domain">{domain}</span>
		<span class="title">{title}</span>
		<span class="description">{description}</span>
	</div>
</div>

{#if loaded}
	<p class="note">
		{loaded.w} x {loaded.h} px.
		{#if loaded.w < 600}
			Under 600 px wide: some sites show a small thumbnail instead of a large card.
		{:else}
			Sites crop it to roughly 1.91:1 (1200 x 630 is the usual target).
		{/if}
	</p>
{/if}

<style>
	.card {
		overflow: hidden;
		border: 1px solid var(--dashboard-border);
		border-radius: 6px;
		background: #1e1f22;
	}

	.image {
		display: flex;
		align-items: center;
		justify-content: center;
		aspect-ratio: 1.91 / 1;
		background: #000;
	}

	.image img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.missing {
		font-size: 0.75rem;
		color: var(--dashboard-text-muted);
	}

	.text {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		padding: 0.6rem 0.75rem 0.7rem;
	}

	.domain {
		font-size: 0.65rem;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: #949ba4;
	}

	.title {
		font-size: 0.85rem;
		font-weight: 600;
		line-height: 1.25;
		color: #f2f3f5;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.description {
		font-size: 0.75rem;
		line-height: 1.35;
		color: #b5bac1;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.note {
		margin-top: 0.4rem;
		font-size: 0.7rem;
		color: var(--dashboard-text-muted);
	}
</style>
