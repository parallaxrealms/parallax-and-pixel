<script lang="ts">
	import type { Page } from '$lib';
	import { SEO } from '@parallaxrealms/pxp-components';
	import JsonLd from '$lib/components/custom/seo/JsonLd.svelte';
	import {
		EdraEditor,
		sanitizeEditorContent,
	} from '@parallaxrealms/pxp-components/editor';
	import {
		ImageComparisonSliderNode,
		ThumbnailGalleryNode,
		YouTubeEmbedNode,
		ImageOnlySliderNode,
		MultiColumnNode,
		ColumnNode,
		DioramaStripNode
	} from '$lib/editor/extensions';
	import ImageLightbox from '$lib/components/custom/media/ImageLightbox.svelte';
	import { blogBackgroundStyle, blogOverlayStyle } from '$lib/blog/background';
	import { resolveShareMeta, SITE_URL } from '$lib/blog/sharePreview';

	const customExtensions = [
		ImageComparisonSliderNode,
		ThumbnailGalleryNode,
		YouTubeEmbedNode,
		ImageOnlySliderNode,
		MultiColumnNode,
		ColumnNode,
		DioramaStripNode
	];

	let { data } = $props();
	let post = $derived(data.post as Page);
	let relatedPosts = $derived(data.relatedPosts as Page[]);

	// Lightbox state
	let proseEl: HTMLDivElement | undefined = $state();
	let lightboxImages: { url: string; alt?: string; caption?: string }[] = $state([]);
	let lightboxOpen = $state(false);
	let lightboxIndex = $state(0);

	// Collect eligible images from rendered prose content
	$effect(() => {
		if (!proseEl) return;

		// Small delay to let EdraEditor render
		const timer = setTimeout(() => {
			const imgs = Array.from(proseEl!.querySelectorAll('img')).filter((img) => {
				// Exclude images inside comparison sliders and image sliders
				return !img.closest('[data-type="image-comparison-slider"]') &&
					!img.closest('[data-type="image-only-slider"]');
			});

			lightboxImages = imgs.map((img) => ({
				url: img.src,
				alt: img.alt || undefined
			}));

			// Let keyboard and screen-reader users open the lightbox too
			for (const img of imgs) {
				img.tabIndex = 0;
				img.setAttribute('role', 'button');
				img.setAttribute('aria-label', `View larger: ${img.alt || 'image'}`);
			}
		}, 100);

		return () => clearTimeout(timer);
	});

	function handleProseKeydown(e: KeyboardEvent) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		const target = e.target as HTMLElement;
		if (target.tagName !== 'IMG' || target.getAttribute('role') !== 'button') return;
		e.preventDefault();
		openLightboxFor(target);
	}

	function handleProseClick(e: MouseEvent) {
		openLightboxFor(e.target as HTMLElement);
	}

	function openLightboxFor(target: HTMLElement) {
		if (target.tagName !== 'IMG') return;

		// Exclude images inside excluded node types
		if (target.closest('[data-type="image-comparison-slider"]') ||
			target.closest('[data-type="image-only-slider"]')) return;

		const imgEl = target as HTMLImageElement;
		const idx = lightboxImages.findIndex((img) => img.url === imgEl.src);
		if (idx >= 0) {
			lightboxIndex = idx;
			lightboxOpen = true;
		}
	}

	// Get scrolling text from page_options
	let scrollingText = $derived(
		(post.page_options as Record<string, unknown>)?.scrollingText as
			| string
			| undefined,
	);

	// Get default text color from page_options
	let textColorLight = $derived(
		(post.page_options as Record<string, unknown>)?.textColorLight as string | undefined
	);
	let textColorDark = $derived(
		(post.page_options as Record<string, unknown>)?.textColorDark as string | undefined
	);
	// PxP blog is always dark mode
	let defaultTextColorStyle = $derived(
		textColorDark ? `color: ${textColorDark}` : ''
	);

	// Pixel art mode: scale the background, banner and post images with hard
	// pixel edges instead of the browser's default smoothing.
	let pixelArt = $derived((post.page_options as Record<string, unknown>)?.pixelArt === true);

	// Loop videos: play videos in the post as silent, endless loops (like GIFs).
	let loopVideos = $derived((post.page_options as Record<string, unknown>)?.loopVideos === true);

	// The editor's image/video block: a wrapper with the author's chosen width
	// and alignment, holding one <img> or <video>.
	const MEDIA_BLOCK = '[id="resizable-container-media"]';

	// Pixel art mode: size a media element to a whole multiple (or whole
	// fraction) of its own pixels, measured in device pixels, so every source
	// pixel covers the same number of screen pixels. The author's chosen width
	// is the upper limit.
	function snapToPixelGrid(el: HTMLImageElement | HTMLVideoElement) {
		const block = el.closest<HTMLElement>(MEDIA_BLOCK);
		if (!block) return;

		const natural = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
		const available = block.clientWidth;
		if (!natural || !available) return;

		const dpr = window.devicePixelRatio || 1;
		const scales = [8, 7, 6, 5, 4, 3, 2, 1, 1 / 2, 1 / 3, 1 / 4];
		const scale = scales.find((s) => (natural * s) / dpr <= available + 0.5);
		if (!scale) {
			// Too large even at a quarter: let it fill the block as usual
			el.style.width = '';
			el.style.alignSelf = '';
			return;
		}

		el.style.width = `${(natural * scale) / dpr}px`;
		el.style.height = 'auto';
		el.style.maxWidth = 'none';
		// Keep the author's alignment for media narrower than its block
		el.style.alignSelf = block.classList.contains('left-0')
			? 'flex-start'
			: block.classList.contains('left-full')
				? 'flex-end'
				: 'center';
	}

	function makeSilentLoop(video: HTMLVideoElement) {
		video.muted = true;
		video.loop = true;
		video.autoplay = true;
		video.playsInline = true;
		video.controls = false;
		video.play().catch(() => {
			// Autoplay was blocked: give the controls back so it can be started by hand
			video.controls = true;
		});
	}

	$effect(() => {
		const root = proseEl;
		const snap = pixelArt;
		const loop = loopVideos;
		if (!root || (!snap && !loop)) return;

		function applyTo(el: Element) {
			if (el instanceof HTMLVideoElement) {
				if (loop && !el.loop) makeSilentLoop(el);
				if (snap) snapToPixelGrid(el);
			} else if (el instanceof HTMLImageElement && snap) {
				snapToPixelGrid(el);
			}
		}

		function applyAll() {
			root!.querySelectorAll('img, video').forEach(applyTo);
		}

		// Media that finishes loading later ('load' and 'loadedmetadata' do not
		// bubble, so listen in the capture phase)
		function onMediaReady(e: Event) {
			if (e.target instanceof Element) applyTo(e.target);
		}
		root.addEventListener('load', onMediaReady, true);
		root.addEventListener('loadedmetadata', onMediaReady, true);

		// Small delay to let EdraEditor render, then follow layout and zoom changes
		const timer = setTimeout(applyAll, 100);
		const observer = new ResizeObserver(applyAll);
		observer.observe(root);
		window.addEventListener('resize', applyAll);

		return () => {
			clearTimeout(timer);
			observer.disconnect();
			window.removeEventListener('resize', applyAll);
			root.removeEventListener('load', onMediaReady, true);
			root.removeEventListener('loadedmetadata', onMediaReady, true);
		};
	});

	// Page background and overlay tint from page_options.background (set in the
	// editor sidebar); the blog index cards draw the same thing.
	let backgroundStyle = $derived(blogBackgroundStyle(post.page_options));
	let overlayStyle = $derived(blogOverlayStyle(post.page_options));

	// Sanitize content to remove placeholder nodes
	let sanitizedContent = $derived(sanitizeEditorContent(post.content));

	function formatDate(dateString: string): string {
		const date = new Date(dateString);
		return date.toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric',
		});
	}

	// Structured data for this post
	let postUrl = $derived(`${SITE_URL}/blog/${post.slug}`);

	// Title, description and image for link previews; the editor's "Link
	// preview" panel shows the result of this same function.
	let share = $derived(
		resolveShareMeta({
			title: post.title,
			metaDescription: post.meta_description,
			pageOptions: post.page_options,
			bannerImageUrl: post.banner_image_url,
			content: post.content
		})
	);
	let blogPostingSchema = $derived({
		'@type': 'BlogPosting',
		headline: post.title,
		datePublished: post.created_at,
		dateModified: post.updated_at || post.created_at,
		url: postUrl,
		mainEntityOfPage: postUrl,
		description: share.description,
		...(share.imageSource !== 'default' ? { image: share.image } : {}),
		author: {
			'@type': 'Person',
			name: 'Parallax',
			url: SITE_URL
		}
	});
	let breadcrumbSchema = $derived({
		'@type': 'BreadcrumbList',
		itemListElement: [
			{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
			{ '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE_URL}/blog` },
			{ '@type': 'ListItem', position: 3, name: post.title, item: postUrl }
		]
	});
</script>

<SEO
	title={share.title}
	description={share.description}
	canonical={postUrl}
	siteName="Parallax&Pixel"
	siteUrl={SITE_URL}
	author="Parallax"
	twitterHandle=""
	ogImage={share.image}
/>

<JsonLd data={blogPostingSchema} />
<JsonLd data={breadcrumbSchema} />

<div class="relative isolate min-h-dvh bg-slate-950">
	<!-- The background stays put while the post scrolls. It is a fixed layer
	     (which also works on phones) inside a box clipped to the post, so it
	     never shows behind the footer. -->
	{#if backgroundStyle}
		<div aria-hidden="true" class="pointer-events-none absolute inset-0 -z-20 [clip-path:inset(0)]">
			<div class="fixed inset-x-0 top-0 h-lvh" style={backgroundStyle}></div>
		</div>
	{/if}
	{#if overlayStyle}
		<div aria-hidden="true" class="pointer-events-none absolute inset-0 -z-10" style={overlayStyle}></div>
	{/if}

	<!-- Article -->
	<main id="main" tabindex="-1" class="focus:outline-none">
	<article class="smooth-scaling mx-auto max-w-4xl px-6 py-12">
		<!-- Header -->
		<header class="mb-8 text-center">
			<!-- Author row with back link -->
			<div class="mb-6 flex items-center justify-center gap-4">
				<a
					href="/blog"
					class="text-sm text-slate-300 transition-colors hover:text-accent-primary"
				>
					&larr; Back to Blog
				</a>
				<span class="text-slate-500" aria-hidden="true">•</span>
				<img
					src="/preview/self_circle.webp"
					alt="Parallax"
					width="64"
					height="64"
					class="h-16 w-16 rounded-full object-cover"
				/>
				<div class="text-left">
					<p class="text-sm text-slate-300">Written by</p>
					<p class="text-slate-200">Parallax</p>
				</div>
				<span class="text-slate-500" aria-hidden="true">•</span>
				<span class="text-sm text-slate-400">
					{formatDate(post.created_at)}
				</span>
			</div>

			<!-- Scrolling ticker (if post has scrolling_text) -->
			{#if scrollingText}
				<div
					class="ticker-container mb-6 overflow-hidden border-y border-slate-800 py-3"
				>
					<span class="ticker-text text-sm text-slate-300">
						{scrollingText}
					</span>
				</div>
			{/if}

			<!-- Title -->
			<h1
				class="font-display mb-4 text-3xl text-balance text-slate-200 md:text-5xl md:leading-[1.1]"
			>
				{post.title}
			</h1>

			{#if post.updated_at && post.updated_at !== post.created_at}
				<p class="text-xs text-slate-400">
					Updated {formatDate(post.updated_at)}
				</p>
			{/if}
		</header>

		<!-- Banner Image -->
		{#if post.banner_image_url}
			<figure class="mb-8" class:pixel-art={pixelArt}>
				<img
					src={post.banner_image_url}
					alt={post.title}
					width="896"
					height="400"
					fetchpriority="high"
					class="w-full object-cover shadow-lg"
				/>
			</figure>
		{/if}

		<!-- Content -->
		{#if sanitizedContent}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="prose prose-invert article-body lightbox-prose max-w-none"
				class:pixel-art={pixelArt}
				bind:this={proseEl}
				onclick={handleProseClick}
				onkeydown={handleProseKeydown}
				style={defaultTextColorStyle}
			>
				<EdraEditor content={sanitizedContent} editable={false} {customExtensions} />
			</div>
		{/if}
	</article>
	</main>

	<ImageLightbox images={lightboxImages} initialIndex={lightboxIndex} bind:open={lightboxOpen} />

	<!-- Related Posts -->
	{#if relatedPosts.length > 0}
		<aside class="smooth-scaling border-t border-slate-800 bg-slate-900/50 py-12">
			<div class="mx-auto max-w-4xl px-6">
				<h2 class="mb-6 text-xl font-bold text-slate-100">
					More Posts
				</h2>

				<div class="grid gap-6 md:grid-cols-3">
					{#each relatedPosts as related (related.id)}
						<a
							href="/blog/{related.slug}"
							class="group block border border-slate-800 bg-slate-900 p-4 transition-all hover:border-accent-primary hover:shadow-lg"
						>
							{#if related.banner_image_url}
								<img
									src={related.banner_image_url}
									alt={related.title}
									loading="lazy"
									width="300"
									height="96"
									class="mb-3 h-24 w-full object-cover"
								/>
							{/if}
							<h3
								class="mb-1 text-sm font-semibold text-slate-100 transition-colors group-hover:text-accent-primary"
							>
								{related.title}
							</h3>
							<p class="text-xs text-slate-400">
								{formatDate(related.created_at)}
							</p>
						</a>
					{/each}
				</div>
			</div>
		</aside>
	{/if}
</div>

<style>
	/* image-rendering is inherited: the wrapper sets it for the page background,
	   so reset it for the content, then opt the banner and post body back in. */
	.smooth-scaling {
		image-rendering: auto;
	}

	.pixel-art {
		image-rendering: pixelated;
	}

	.ticker-container {
		width: 100%;
	}

	.ticker-text {
		display: inline-block;
		white-space: pre;
		padding-left: 100%;
		animation: scroll-left 25s linear infinite;
	}

	@keyframes scroll-left {
		0% {
			transform: translateX(0);
		}
		100% {
			transform: translateX(-100%);
		}
	}

	/* Reduced motion: show the ticker text in place instead of scrolling it */
	@media (prefers-reduced-motion: reduce) {
		.ticker-text {
			padding-left: 0;
			white-space: normal;
			animation: none;
		}
	}

	/* Images that open the lightbox are focusable; show where focus is */
	.lightbox-prose :global(img[role='button']:focus-visible) {
		outline: 2px solid var(--accent-primary);
		outline-offset: 2px;
	}

	/* Hide editor bubble menus (table row/col controls, link menu) on public blog page */
	.lightbox-prose :global(.bubble-menu-wrapper) {
		display: none !important;
	}

	/* Lightbox-eligible images get cursor pointer and hover effect */
	.lightbox-prose :global(img) {
		cursor: pointer;
		transition: opacity 0.15s ease;
	}

	.lightbox-prose :global(img:hover) {
		opacity: 0.85;
	}

	/* Exclude images inside custom node views from lightbox styling */
	.lightbox-prose :global([data-type="image-comparison-slider"] img),
	.lightbox-prose :global([data-type="image-only-slider"] img) {
		cursor: default;
	}

	.lightbox-prose :global([data-type="image-comparison-slider"] img:hover),
	.lightbox-prose :global([data-type="image-only-slider"] img:hover) {
		opacity: 1;
	}
</style>
