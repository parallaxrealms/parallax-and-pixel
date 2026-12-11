<script lang="ts">
	/**
	 * Full-screen viewer for the art portfolio: the piece on one side, its
	 * details beside it (below it on narrow screens). 3D pieces get a live
	 * three.js viewport instead of an image.
	 */
	import { tick } from 'svelte';
	import { X, ChevronLeft, ChevronRight } from 'lucide-svelte';
	import { artCategoryLabel, type Artwork } from '$lib/data/artworks';
	import ModelViewer from '$lib/three/ModelViewer.svelte';
	import SpriteStrip from './SpriteStrip.svelte';

	interface Props {
		/** The list being browsed (the currently filtered pieces). */
		artworks: Artwork[];
		index: number;
		open: boolean;
		/** Show the "Save thumbnail" button on 3D pieces (site owner only). */
		canSaveThumbnail?: boolean;
	}

	let {
		artworks,
		index = $bindable(0),
		open = $bindable(false),
		canSaveThumbnail = false,
	}: Props = $props();

	// While a big image downloads, its small grid copy stands in for it
	let fullLoadedId = $state<string | null>(null);

	let current = $derived(artworks[index]);
	// Pixel art states its true size under Year, as "Px  128 x 164" (one frame, for a sprite sheet)
	let pixelSize = $derived(
		current?.category === 'pixel-art' && current.width && current.height
			? `${current.width} x ${current.height}`
			: null
	);
	let hasPrev = $derived(index > 0);
	let hasNext = $derived(index < artworks.length - 1);

	let dialogEl = $state<HTMLDivElement>();
	let closeButton = $state<HTMLButtonElement>();
	let mediaEl = $state<HTMLDivElement>();
	let imageEl = $state<HTMLImageElement>();

	// Focus moves into the dialog when it opens and back to the tile that
	// opened it when it closes; the page behind does not scroll meanwhile.
	$effect(() => {
		if (!open) return;
		const opener =
			document.activeElement instanceof HTMLElement
				? document.activeElement
				: null;
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		tick().then(() => closeButton?.focus());
		return () => {
			document.body.style.overflow = previousOverflow;
			opener?.focus();
		};
	});

	function close() {
		open = false;
	}

	function prev() {
		if (hasPrev) index--;
	}

	function next() {
		if (hasNext) index++;
	}

	function onKeyDown(e: KeyboardEvent) {
		if (!open) return;
		if (e.key === 'Tab') {
			// Keep Tab inside the dialog
			const focusable = Array.from(
				dialogEl?.querySelectorAll<HTMLElement>('button, a[href]') ?? [],
			);
			if (focusable.length === 0) return;
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			const active = document.activeElement;
			if (e.shiftKey && (active === first || !dialogEl?.contains(active))) {
				e.preventDefault();
				last.focus();
			} else if (
				!e.shiftKey &&
				(active === last || !dialogEl?.contains(active))
			) {
				e.preventDefault();
				first.focus();
			}
		} else if (e.key === 'Escape') {
			close();
		} else if (e.key === 'ArrowRight') {
			next();
		} else if (e.key === 'ArrowLeft') {
			prev();
		}
	}

	function onMediaClick(e: MouseEvent) {
		if (e.target === e.currentTarget) close();
	}

	// Pixel art is shown at a whole-number multiple of its real size (or a
	// whole-number fraction when it is too big), so every pixel stays square.
	function fitPixelArt() {
		const img = imageEl;
		const box = mediaEl;
		if (!img || !box || current?.category !== 'pixel-art' || !img.naturalWidth)
			return;

		const styles = getComputedStyle(box);
		const availW =
			box.clientWidth -
			parseFloat(styles.paddingLeft) -
			parseFloat(styles.paddingRight);
		const availH =
			box.clientHeight -
			parseFloat(styles.paddingTop) -
			parseFloat(styles.paddingBottom);
		const dpr = window.devicePixelRatio || 1;
		const baseW = img.naturalWidth / dpr;
		const baseH = img.naturalHeight / dpr;

		let scale = Math.floor(Math.min(availW / baseW, availH / baseH));
		if (scale < 1) {
			let divisor = 2;
			while (
				divisor < 16 &&
				(baseW / divisor > availW || baseH / divisor > availH)
			)
				divisor++;
			scale = 1 / divisor;
		}
		img.style.width = `${baseW * scale}px`;
		img.style.height = 'auto';
	}
</script>

<svelte:window onkeydown={onKeyDown} onresize={fitPixelArt} />

{#if open && current}
	<div
		bind:this={dialogEl}
		role="dialog"
		aria-modal="true"
		aria-label="Artwork: {current.title}"
		tabindex="-1"
		class="fixed inset-0 z-[9999] flex flex-col overflow-y-auto bg-slate-950 lg:flex-row lg:overflow-hidden"
	>
		<button
			bind:this={closeButton}
			type="button"
			class="fixed top-3 right-3 z-20 flex h-10 w-10 items-center justify-center bg-black/60 text-slate-300 transition-colors hover:text-white"
			onclick={close}
			aria-label="Close viewer"
		>
			<X class="h-6 w-6" />
		</button>

		<!-- The piece -->
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			bind:this={mediaEl}
			class="relative flex h-[62vh] shrink-0 items-center justify-center bg-black p-3 lg:h-auto lg:min-w-0 lg:flex-1 lg:shrink lg:p-10"
			onclick={onMediaClick}
		>
			{#key current.id}
				{#if current.category === '3d' && current.model}
					<ModelViewer
						src={current.model}
						poster={current.image}
						label={current.alt ?? current.title}
						captureName={canSaveThumbnail ? current.slug : undefined}
						class="h-full w-full"
					/>
				{:else if current.image && (current.frames ?? 0) > 1}
					<SpriteStrip
						src={current.image}
						frames={current.frames ?? 1}
						frameMs={current.frameMs}
						frameWidth={current.width}
						frameHeight={current.height}
						label={current.alt ?? current.title}
						fit="contain"
					/>
				{:else if current.image && current.thumb}
					<div class="relative h-full w-full">
						{#if fullLoadedId !== current.id}
							<img
								src={current.thumb}
								alt=""
								aria-hidden="true"
								class="absolute inset-0 h-full w-full object-contain"
							/>
						{/if}
						<img
							src={current.image}
							alt={current.alt ?? current.title}
							onload={() => (fullLoadedId = current.id)}
							class="absolute inset-0 h-full w-full object-contain"
						/>
					</div>
				{:else if current.image}
					<img
						bind:this={imageEl}
						src={current.image}
						alt={current.alt ?? current.title}
						onload={fitPixelArt}
						class="max-h-full max-w-full object-contain"
						style:image-rendering={current.category === 'pixel-art'
							? 'pixelated'
							: null}
					/>
				{/if}
			{/key}

			{#if hasPrev}
				<button
					type="button"
					class="absolute top-1/2 left-2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center bg-black/60 text-slate-300 transition-colors hover:text-white"
					onclick={prev}
					aria-label="Previous piece"
				>
					<ChevronLeft class="h-8 w-8" />
				</button>
			{/if}
			{#if hasNext}
				<button
					type="button"
					class="absolute top-1/2 right-2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center bg-black/60 text-slate-300 transition-colors hover:text-white"
					onclick={next}
					aria-label="Next piece"
				>
					<ChevronRight class="h-8 w-8" />
				</button>
			{/if}
		</div>

		<!-- Details -->
		<aside
			class="shrink-0 border-t border-slate-800 bg-slate-950 p-6 lg:w-96 lg:overflow-y-auto lg:border-t-0 lg:border-l lg:pt-16"
			aria-live="polite"
		>
			<p
				class="mb-1.5 text-xs tracking-[0.35em] text-accent-highlight uppercase"
			>
				{artCategoryLabel(current.category)}
			</p>
			<h2 class="mb-4 text-2xl leading-tight font-bold text-slate-100">
				{current.title}
			</h2>

			{#if current.medium || current.year || pixelSize}
				<dl class="mb-4 space-y-1 text-sm">
					{#if current.medium}
						<div class="flex gap-3">
							<dt class="w-16 shrink-0 text-slate-500">Medium</dt>
							<dd class="text-slate-300">{current.medium}</dd>
						</div>
					{/if}
					{#if current.year}
						<div class="flex gap-3">
							<dt class="w-16 shrink-0 text-slate-500">Year</dt>
							<dd class="text-slate-300">{current.year}</dd>
						</div>
					{/if}
					{#if pixelSize}
						<div class="flex gap-3">
							<dt class="w-16 shrink-0 text-slate-500">Px</dt>
							<dd class="text-slate-300">{pixelSize}</dd>
						</div>
					{/if}
				</dl>
			{/if}

			{#if current.description}
				<p
					class="mb-4 text-sm leading-relaxed whitespace-pre-line text-slate-300"
				>
					{current.description}
				</p>
			{/if}

			{#if current.tools?.length}
				<ul class="mb-4 flex flex-wrap gap-2">
					{#each current.tools as tool (tool)}
						<li
							class="border border-slate-700 px-2 py-0.5 text-xs text-slate-300"
						>
							{tool}
						</li>
					{/each}
				</ul>
			{/if}

			<p class="text-xs tracking-[0.25em] text-slate-500 uppercase">
				{index + 1} / {artworks.length}
			</p>
		</aside>
	</div>
{/if}
