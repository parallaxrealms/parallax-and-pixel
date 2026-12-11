<script lang="ts">
	/**
	 * Full-screen viewer for the art portfolio: the piece on one side, its
	 * details beside it (below it on narrow screens).
	 *
	 * 2D pieces sit in a ZoomStage (zoom + pan). 3D pieces get a live three.js
	 * viewport, where "zoom" moves the camera. With a mouse there is a zoom
	 * control at the bottom right; on touch screens there is none — pinch,
	 * drag and double-tap do the same job.
	 */
	import { tick } from 'svelte';
	import { X, ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-svelte';
	import { artCategoryLabel, type Artwork } from '$lib/data/artworks';
	import ModelViewer from '$lib/three/ModelViewer.svelte';
	import SpriteStrip from './SpriteStrip.svelte';
	import ZoomStage, { type ZoomInfo } from './ZoomStage.svelte';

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
		canSaveThumbnail = false
	}: Props = $props();

	// While a big image downloads, its small grid copy stands in for it
	let fullLoadedId = $state<string | null>(null);

	let current = $derived(artworks[index]);
	let is3d = $derived(current?.category === '3d' && !!current?.model);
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

	// ----- zoom ---------------------------------------------------------------

	let stage = $state<ReturnType<typeof ZoomStage>>();
	let stageInfo = $state<ZoomInfo | null>(null);
	let modelViewer = $state<ReturnType<typeof ModelViewer>>();
	// Camera distance of the open 3D piece; `home` is where it started
	let modelZoom = $state<{
		id: string;
		distance: number;
		nearest: number;
		farthest: number;
		home: number;
	} | null>(null);

	// Size of an image whose entry has none recorded (e.g. a remote file)
	let measured = $state<{ id: string; width: number; height: number } | null>(null);
	let pieceWidth = $derived(
		current?.width ?? (measured?.id === current?.id ? (measured?.width ?? 0) : 0)
	);
	let pieceHeight = $derived(
		current?.height ?? (measured?.id === current?.id ? (measured?.height ?? 0) : 0)
	);

	function onModelDistance(distance: number, nearest: number, farthest: number) {
		const id = current?.id ?? '';
		const home = modelZoom?.id === id ? modelZoom.home : distance;
		modelZoom = { id, distance, nearest, farthest, home };
	}

	// What the zoom control shows, whichever kind of piece is open.
	// For 3D the slider runs from farthest (0) to nearest (100).
	let zoom = $derived.by((): ZoomInfo | null => {
		if (!is3d) return stageInfo;
		if (!modelZoom || modelZoom.id !== current?.id) return null;
		const { distance, nearest, farthest, home } = modelZoom;
		const range = Math.log(farthest / nearest);
		return {
			value: range > 0 ? (Math.log(farthest / distance) / range) * 100 : 0,
			min: 0,
			max: 100,
			step: 1,
			label: `${Math.round((home / distance) * 100)}%`,
			atFit: Math.abs(distance - home) < 0.01
		};
	});

	function setZoom(value: number) {
		if (is3d) {
			if (!modelZoom) return;
			const { nearest, farthest } = modelZoom;
			modelViewer?.setDistance(farthest * Math.pow(nearest / farthest, value / 100));
		} else {
			stage?.setValue(value);
		}
	}

	function nudgeZoom(direction: 1 | -1) {
		if (is3d) {
			if (zoom) setZoom(Math.min(100, Math.max(0, zoom.value + direction * 8)));
		} else {
			stage?.step(direction);
		}
	}

	function resetZoom() {
		if (is3d) {
			if (modelZoom) modelViewer?.setDistance(modelZoom.home);
		} else {
			stage?.reset();
		}
	}

	// ----- dialog -------------------------------------------------------------

	// Focus moves into the dialog when it opens and back to the tile that
	// opened it when it closes; the page behind does not scroll meanwhile.
	$effect(() => {
		if (!open) return;
		const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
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
		const inField = e.target instanceof HTMLInputElement;

		if (e.key === 'Tab') {
			// Keep Tab inside the dialog (skipping controls that are hidden or disabled)
			const focusable = Array.from(
				dialogEl?.querySelectorAll<HTMLElement>('button, a[href], input') ?? []
			).filter(
				(el) => el.getClientRects().length > 0 && !(el as HTMLButtonElement | HTMLInputElement).disabled
			);
			if (focusable.length === 0) return;
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			const active = document.activeElement;
			if (e.shiftKey && (active === first || !dialogEl?.contains(active))) {
				e.preventDefault();
				last.focus();
			} else if (!e.shiftKey && (active === last || !dialogEl?.contains(active))) {
				e.preventDefault();
				first.focus();
			}
		} else if (e.key === 'Escape') {
			close();
		} else if (e.key === 'ArrowRight' && !inField) {
			next();
		} else if (e.key === 'ArrowLeft' && !inField) {
			prev();
		} else if (e.key === '+' || e.key === '=') {
			nudgeZoom(1);
		} else if (e.key === '-' || e.key === '_') {
			nudgeZoom(-1);
		} else if (e.key === '0') {
			resetZoom();
		}
	}

	function onMediaClick(e: MouseEvent) {
		if (e.target === e.currentTarget) close();
	}
</script>

<svelte:window onkeydown={onKeyDown} />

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
			class="relative h-[62dvh] shrink-0 bg-black p-3 lg:h-auto lg:min-w-0 lg:flex-1 lg:shrink lg:p-10"
			onclick={onMediaClick}
		>
			{#key current.id}
				{#if is3d && current.model}
					<ModelViewer
						bind:this={modelViewer}
						src={current.model}
						poster={current.image}
						label={current.alt ?? current.title}
						captureName={canSaveThumbnail ? current.slug : undefined}
						onDistance={onModelDistance}
						class="h-full w-full"
					/>
				{:else if current.image}
					<ZoomStage
						bind:this={stage}
						bind:info={stageInfo}
						width={pieceWidth}
						height={pieceHeight}
						pixel={current.category === 'pixel-art'}
						onSwipe={(direction) => (direction === 'next' ? next() : prev())}
						onBackgroundClick={close}
					>
						{#if (current.frames ?? 0) > 1}
							<SpriteStrip
								src={current.image}
								frames={current.frames ?? 1}
								frameMs={current.frameMs}
								frameWidth={current.width}
								frameHeight={current.height}
								label={current.alt ?? current.title}
							/>
						{:else}
							{#if current.thumb && fullLoadedId !== current.id}
								<img
									src={current.thumb}
									alt=""
									aria-hidden="true"
									draggable="false"
									class="absolute inset-0 h-full w-full object-contain"
								/>
							{/if}
							<img
								src={current.image}
								alt={current.alt ?? current.title}
								draggable="false"
								onload={(e) => {
									const img = e.currentTarget as HTMLImageElement;
									fullLoadedId = current.id;
									measured = { id: current.id, width: img.naturalWidth, height: img.naturalHeight };
								}}
								class="absolute inset-0 block h-full w-full object-contain"
								style:image-rendering={current.category === 'pixel-art' ? 'pixelated' : null}
							/>
						{/if}
					</ZoomStage>
				{/if}
			{/key}

			<!-- Zoom control: mouse and trackpad only (see the style block) -->
			{#if zoom}
				<div
					class="zoom-control absolute right-3 bottom-3 z-10 items-center gap-1 bg-black/75 px-2 py-1 text-slate-200"
				>
					<button
						type="button"
						class="flex h-7 w-7 items-center justify-center hover:text-white disabled:opacity-40"
						onclick={() => nudgeZoom(-1)}
						disabled={zoom.value <= zoom.min}
						aria-label="Zoom out"
					>
						<Minus class="h-4 w-4" />
					</button>
					<input
						type="range"
						min={zoom.min}
						max={zoom.max}
						step={zoom.step}
						value={zoom.value}
						oninput={(e) => setZoom(Number(e.currentTarget.value))}
						aria-label="Zoom"
						aria-valuetext={zoom.label}
						class="zoom-slider w-28"
					/>
					<button
						type="button"
						class="flex h-7 w-7 items-center justify-center hover:text-white disabled:opacity-40"
						onclick={() => nudgeZoom(1)}
						disabled={zoom.value >= zoom.max}
						aria-label="Zoom in"
					>
						<Plus class="h-4 w-4" />
					</button>
					<span class="w-12 text-center text-xs tabular-nums">{zoom.label}</span>
					<button
						type="button"
						class="px-1.5 text-xs hover:text-white disabled:opacity-40"
						onclick={resetZoom}
						disabled={zoom.atFit}
					>
						{is3d ? 'Reset' : 'Fit'}
					</button>
				</div>
			{/if}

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

<style>
	/* The zoom control is for mouse and trackpad. Touch screens get none:
	   pinch, drag and double-tap do the same job. */
	.zoom-control {
		display: none;
	}

	@media (hover: hover) and (pointer: fine) {
		.zoom-control {
			display: flex;
		}
	}

	.zoom-slider {
		accent-color: var(--accent-secondary);
	}
</style>
