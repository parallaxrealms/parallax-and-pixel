<script lang="ts">
	import { tick } from 'svelte';
	import { X, ChevronLeft, ChevronRight } from 'lucide-svelte';

	interface LightboxImage {
		url: string;
		thumbnail?: string;
		caption?: string;
		alt?: string;
	}

	interface Props {
		images: LightboxImage[];
		initialIndex?: number;
		open: boolean;
	}

	let { images, initialIndex = 0, open = $bindable(false) }: Props = $props();

	let currentIndex = $state(0);

	$effect(() => {
		if (open) {
			currentIndex = initialIndex;
		}
	});

	// Focus: move into the dialog when it opens, and back to whatever opened
	// it when it closes
	let dialogEl = $state<HTMLDivElement>();
	let closeButton = $state<HTMLButtonElement>();

	$effect(() => {
		if (!open) return;
		const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		tick().then(() => closeButton?.focus());
		return () => {
			opener?.focus();
		};
	});

	let currentImage = $derived(images[currentIndex]);
	let hasMultiple = $derived(images.length > 1);

	function close() {
		open = false;
	}

	function next() {
		if (currentIndex < images.length - 1) {
			currentIndex++;
		}
	}

	function prev() {
		if (currentIndex > 0) {
			currentIndex--;
		}
	}

	function onKeyDown(e: KeyboardEvent) {
		if (!open) return;
		if (e.key === 'Tab') {
			// Keep Tab inside the dialog
			const buttons = Array.from(dialogEl?.querySelectorAll('button') ?? []);
			if (buttons.length === 0) return;
			const first = buttons[0];
			const last = buttons[buttons.length - 1];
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
		} else if (e.key === 'ArrowRight' && hasMultiple) {
			next();
		} else if (e.key === 'ArrowLeft' && hasMultiple) {
			prev();
		}
	}

	function onBackdropClick(e: MouseEvent) {
		if (e.target === e.currentTarget) {
			close();
		}
	}
</script>

<svelte:window onkeydown={onKeyDown} />

{#if open && currentImage}
	<div class="lightbox-portal">
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div
			bind:this={dialogEl}
			role="dialog"
			aria-modal="true"
			aria-label="Image viewer"
			tabindex="-1"
			class="fixed inset-0 z-[9999] flex items-center justify-center"
			style="background-color: rgba(2, 6, 23, 0.95);"
			onclick={onBackdropClick}
		>
			<!-- Close button -->
			<button
				bind:this={closeButton}
				class="absolute top-4 right-4 z-10 flex h-10 w-10 items-center justify-center text-slate-300 transition-colors hover:text-white"
				onclick={close}
				aria-label="Close lightbox"
			>
				<X class="h-6 w-6" />
			</button>

			<!-- Navigation: Previous -->
			{#if hasMultiple && currentIndex > 0}
				<button
					class="absolute left-4 z-10 flex h-10 w-10 items-center justify-center text-slate-300 transition-colors hover:text-white"
					onclick={prev}
					aria-label="Previous image"
				>
					<ChevronLeft class="h-8 w-8" />
				</button>
			{/if}

			<!-- Navigation: Next -->
			{#if hasMultiple && currentIndex < images.length - 1}
				<button
					class="absolute right-4 z-10 flex h-10 w-10 items-center justify-center text-slate-300 transition-colors hover:text-white"
					onclick={next}
					aria-label="Next image"
				>
					<ChevronRight class="h-8 w-8" />
				</button>
			{/if}

			<!-- Image + Caption -->
			<div class="flex max-h-[90vh] max-w-[90vw] flex-col items-center">
				<img
					src={currentImage.url}
					alt={currentImage.alt ?? currentImage.caption ?? ''}
					class="max-h-[80vh] max-w-full object-contain"
				/>

				{#if currentImage.caption}
					<p
						class="mt-4 max-w-2xl border-l-2 pl-3 text-sm text-slate-300"
						style="border-color: #00a5cf;"
					>
						{currentImage.caption}
					</p>
				{/if}

				<!-- Image counter -->
				{#if hasMultiple}
					<p class="mt-2 text-xs text-slate-400">
						{currentIndex + 1} / {images.length}
					</p>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.lightbox-portal {
		position: fixed;
		top: 0;
		left: 0;
		width: 0;
		height: 0;
		z-index: 9999;
	}
</style>
