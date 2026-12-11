<script lang="ts">
	import type { NodeViewProps } from '@tiptap/core';
	import { NodeViewWrapper } from 'svelte-tiptap';
	import { Pencil, Trash2, Check, ImageIcon } from 'lucide-svelte';
	import MediaPickerDialog from '$lib/editor/components/MediaPickerDialog.svelte';

	const { node, editor, selected, deleteNode, updateAttributes }: NodeViewProps = $props();

	// ---- Editing state ----------------------------------------------------
	let editing = $state(false);
	let srcInput = $state('');
	let framesInput = $state(1);
	let frameMsInput = $state(125);
	let frameWidthInput = $state(0);
	let frameHeightInput = $state(0);
	let altInput = $state('');
	let jsonInput = $state('');
	let jsonMessage = $state('');
	let mediaPickerOpen = $state(false);

	function startEditing() {
		srcInput = node.attrs.src || '';
		framesInput = Number(node.attrs.frames) || 1;
		frameMsInput = Number(node.attrs.frameMs) || 125;
		frameWidthInput = Number(node.attrs.frameWidth) || 0;
		frameHeightInput = Number(node.attrs.frameHeight) || 0;
		altInput = node.attrs.alt || '';
		jsonInput = '';
		jsonMessage = '';
		editing = true;
	}

	function saveEdits() {
		updateAttributes({
			src: srcInput.trim(),
			frames: Math.max(1, Math.floor(Number(framesInput) || 1)),
			frameMs: Math.max(10, Math.round(Number(frameMsInput) || 125)),
			frameWidth: Math.max(0, Math.floor(Number(frameWidthInput) || 0)),
			frameHeight: Math.max(0, Math.floor(Number(frameHeightInput) || 0)),
			alt: altInput.trim()
		});
		editing = false;
	}

	// Fill the fields from the bg.json Diorama writes next to the strip.
	// Its `image` path belongs to another site, so it is not used.
	function applyJson() {
		jsonMessage = '';
		if (!jsonInput.trim()) return;
		try {
			const j = JSON.parse(jsonInput) as Record<string, unknown>;
			const frames = Number(j.frames);
			const frameMs = Number(j.frameMs);
			if (!Number.isFinite(frames) || frames < 1) throw new Error('no "frames" value');
			framesInput = Math.floor(frames);
			if (Number.isFinite(frameMs) && frameMs > 0) frameMsInput = Math.round(frameMs);
			frameWidthInput = Number.isFinite(Number(j.width)) ? Math.floor(Number(j.width)) : 0;
			frameHeightInput = Number.isFinite(Number(j.height)) ? Math.floor(Number(j.height)) : 0;
			jsonMessage = `Read ${framesInput} frames at ${frameMsInput} ms`;
		} catch (e) {
			jsonMessage = `Could not read bg.json: ${e instanceof Error ? e.message : 'invalid JSON'}`;
		}
	}

	function handleMediaSelect(url: string) {
		srcInput = url;
	}

	// ---- Playback ---------------------------------------------------------
	let src = $derived((node.attrs.src as string) || '');
	let frames = $derived(Math.max(1, Math.floor(Number(node.attrs.frames) || 1)));
	let frameMs = $derived(Math.max(10, Number(node.attrs.frameMs) || 125));

	// The image's own size, read once it has loaded
	let natural = $state<{ src: string; w: number; h: number } | null>(null);
	let loadFailed = $state(false);

	$effect(() => {
		const url = src;
		loadFailed = false;
		if (!url) {
			natural = null;
			return;
		}
		const img = new Image();
		img.onload = () => {
			natural = { src: url, w: img.naturalWidth, h: img.naturalHeight };
		};
		img.onerror = () => {
			loadFailed = true;
		};
		img.src = url;
		return () => {
			img.onload = null;
			img.onerror = null;
		};
	});

	let loaded = $derived(natural && natural.src === src ? natural : null);

	// One frame, in image pixels: the stored size, else worked out from the image
	let frameW = $derived(Number(node.attrs.frameWidth) || (loaded ? loaded.w / frames : 0));
	let frameH = $derived(Number(node.attrs.frameHeight) || (loaded ? loaded.h : 0));

	// Editor-only check: the strip must divide evenly into the frame count
	let sizeWarning = $derived.by(() => {
		if (!loaded || !frameW) return '';
		if (!Number.isInteger(frameW)) {
			return `The image is ${loaded.w} px wide, which does not divide into ${frames} frames.`;
		}
		if (Math.abs(frameW * frames - loaded.w) > 0.5) {
			return `${frames} frames of ${frameW} px is ${frameW * frames} px, but the image is ${loaded.w} px wide.`;
		}
		return '';
	});

	// Width the block may use, and the screen's pixel density
	let available = $state(0);
	let dpr = $state(1);

	$effect(() => {
		const update = () => (dpr = window.devicePixelRatio || 1);
		update();
		window.addEventListener('resize', update);
		return () => window.removeEventListener('resize', update);
	});

	// Show each frame at a whole multiple (or whole fraction) of its own pixels,
	// measured in device pixels, so every source pixel is the same size on screen.
	let display = $derived.by(() => {
		if (!frameW || !frameH || !available) return null;
		const scales = [8, 7, 6, 5, 4, 3, 2, 1, 1 / 2, 1 / 3, 1 / 4];
		const scale =
			scales.find((s) => (frameW * s) / dpr <= available + 0.5) ?? (available * dpr) / frameW;
		return { w: (frameW * scale) / dpr, h: (frameH * scale) / dpr };
	});

	let stripStyle = $derived.by(() => {
		if (!display || !src) return '';
		// Encode characters that would break out of the CSS url('...') wrapper
		const url = src.replace(/['"\\()\s]/g, (c) => encodeURIComponent(c));
		const total = display.w * frames;
		const styles = [
			`width: ${display.w}px`,
			`height: ${display.h}px`,
			`background-image: url('${url}')`,
			`background-size: ${total}px ${display.h}px`,
			`--strip-end: ${-total}px`
		];
		if (frames > 1) {
			styles.push(`animation: diorama-strip-play ${frames * frameMs}ms steps(${frames}) infinite`);
		}
		return styles.join('; ');
	});
</script>

<NodeViewWrapper
	class="my-4 {selected ? 'ring-2' : ''}"
	style={selected ? 'ring-color: #00a5cf;' : ''}
	data-type="diorama-strip"
>
	{#if editor?.isEditable}
		<!-- Editor toolbar -->
		<div class="node-view-controls mb-2 flex items-center gap-2">
			<span class="font-terminal text-xs text-slate-400">
				Animated Strip
				{#if src}
					<span class="text-slate-500">· {frames} frames · {frameMs} ms</span>
				{/if}
			</span>
			<div class="ml-auto flex gap-1">
				{#if editing}
					<button
						type="button"
						class="flex h-7 w-7 items-center justify-center border border-slate-600 bg-slate-800 text-slate-300 transition-colors hover:text-white"
						onclick={saveEdits}
						title="Save"
					>
						<Check class="h-3.5 w-3.5" />
					</button>
				{:else}
					<button
						type="button"
						class="flex h-7 w-7 items-center justify-center border border-slate-600 bg-slate-800 text-slate-300 transition-colors hover:text-white"
						onclick={startEditing}
						title="Edit"
					>
						<Pencil class="h-3.5 w-3.5" />
					</button>
				{/if}
				<button
					type="button"
					class="flex h-7 w-7 items-center justify-center border border-slate-600 bg-slate-800 text-red-400 transition-colors hover:text-red-300"
					onclick={deleteNode}
					title="Delete"
				>
					<Trash2 class="h-3.5 w-3.5" />
				</button>
			</div>
		</div>

		{#if editing}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="node-view-controls mb-3 space-y-3 border border-slate-700 bg-slate-900 p-3"
				onkeydown={(e) => e.stopPropagation()}
				onkeyup={(e) => e.stopPropagation()}
				onkeypress={(e) => e.stopPropagation()}
				onmousedown={(e) => e.stopPropagation()}
				onclick={(e) => e.stopPropagation()}
			>
				<label class="block font-terminal text-xs text-slate-400">
					Strip image (bg.png / bg.webp)
					<div class="mt-1 flex gap-1">
						<input
							type="text"
							bind:value={srcInput}
							placeholder="https://..."
							class="w-full border border-slate-600 bg-slate-800 px-2 py-1 font-terminal text-xs text-slate-200"
						/>
						<button
							type="button"
							class="flex shrink-0 items-center gap-1 border border-slate-600 bg-slate-800 px-2 font-terminal text-xs text-slate-300 transition-colors hover:text-white"
							onclick={() => (mediaPickerOpen = true)}
							title="Browse media library"
						>
							<ImageIcon class="h-3.5 w-3.5" /> Browse
						</button>
					</div>
				</label>

				<label class="block font-terminal text-xs text-slate-400">
					Paste bg.json (optional, fills the fields below)
					<textarea
						bind:value={jsonInput}
						oninput={applyJson}
						rows="3"
						placeholder={'{ "frames": 16, "frameMs": 500, "width": 640, "height": 360 }'}
						class="mt-1 w-full border border-slate-600 bg-slate-800 px-2 py-1 font-terminal text-xs text-slate-200"
					></textarea>
				</label>
				{#if jsonMessage}
					<p class="font-terminal text-[10px] text-slate-400">{jsonMessage}</p>
				{/if}

				<div class="grid grid-cols-2 gap-2 md:grid-cols-4">
					<label class="block font-terminal text-xs text-slate-400">
						Frames
						<input
							type="number"
							min="1"
							step="1"
							bind:value={framesInput}
							class="mt-1 w-full border border-slate-600 bg-slate-800 px-2 py-1 font-terminal text-xs text-slate-200"
						/>
					</label>
					<label class="block font-terminal text-xs text-slate-400">
						Frame time (ms)
						<input
							type="number"
							min="10"
							step="1"
							bind:value={frameMsInput}
							class="mt-1 w-full border border-slate-600 bg-slate-800 px-2 py-1 font-terminal text-xs text-slate-200"
						/>
					</label>
					<label class="block font-terminal text-xs text-slate-400">
						Frame width (0 = auto)
						<input
							type="number"
							min="0"
							step="1"
							bind:value={frameWidthInput}
							class="mt-1 w-full border border-slate-600 bg-slate-800 px-2 py-1 font-terminal text-xs text-slate-200"
						/>
					</label>
					<label class="block font-terminal text-xs text-slate-400">
						Frame height (0 = auto)
						<input
							type="number"
							min="0"
							step="1"
							bind:value={frameHeightInput}
							class="mt-1 w-full border border-slate-600 bg-slate-800 px-2 py-1 font-terminal text-xs text-slate-200"
						/>
					</label>
				</div>

				<label class="block font-terminal text-xs text-slate-400">
					Description (for screen readers)
					<input
						type="text"
						bind:value={altInput}
						placeholder="What the animation shows"
						class="mt-1 w-full border border-slate-600 bg-slate-800 px-2 py-1 font-terminal text-xs text-slate-200"
					/>
				</label>

				<p class="font-terminal text-[10px] text-slate-500">
					A horizontal strip of equal frames, as written by Diorama's room-strip export.
					Frame time is 1000 / fps (8 fps = 125 ms).
				</p>
			</div>
		{/if}

		{#if sizeWarning}
			<p class="mb-2 border border-amber-500/40 bg-amber-500/10 px-2 py-1 font-terminal text-[11px] text-amber-400">
				{sizeWarning}
			</p>
		{/if}
	{/if}

	<!-- The animation -->
	<div class="strip-frame" bind:clientWidth={available}>
		{#if src && stripStyle}
			<div
				class="strip"
				data-motion="content"
				style={stripStyle}
				role="img"
				aria-label={node.attrs.alt || 'Animation'}
			></div>
		{:else if editor?.isEditable}
			<div class="flex h-48 w-full items-center justify-center border border-dashed border-slate-600 bg-slate-900/50">
				<p class="font-terminal text-sm text-slate-500">
					{#if !src}
						Click edit to choose a strip image
					{:else if loadFailed}
						The strip image could not be loaded
					{:else}
						Loading strip...
					{/if}
				</p>
			</div>
		{/if}
	</div>
</NodeViewWrapper>

{#if editor?.isEditable}
	<MediaPickerDialog bind:open={mediaPickerOpen} onSelect={handleMediaSelect} />
{/if}

<style>
	.strip-frame {
		display: flex;
		justify-content: center;
		width: 100%;
	}

	.strip {
		flex: none;
		background-repeat: no-repeat;
		background-position: 0 0;
		image-rendering: pixelated;
	}

	/* Steps through the frames by sliding the strip left, one frame per step */
	@keyframes -global-diorama-strip-play {
		to {
			background-position-x: var(--strip-end);
		}
	}
</style>
