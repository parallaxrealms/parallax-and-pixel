<script lang="ts">
	/**
	 * Plays a one-row sprite sheet as a looping animation, stepping one frame
	 * at a time (no blending between frames), with pixels kept sharp.
	 *
	 * fit="width"   fills the width it is given (grid tiles).
	 * fit="contain" takes the largest whole-pixel size that fits its parent
	 *               (the viewer).
	 */
	interface Props {
		src: string;
		frames: number;
		frameMs?: number;
		/** Size of one frame in image pixels. Measured from the file when left out. */
		frameWidth?: number;
		frameHeight?: number;
		label: string;
		fit?: 'width' | 'contain';
	}

	let {
		src,
		frames,
		frameMs = 125,
		frameWidth,
		frameHeight,
		label,
		fit = 'width'
	}: Props = $props();

	let el = $state<HTMLDivElement>();
	let measured = $state<{ src: string; w: number; h: number } | null>(null);
	let onScreen = $state(true);
	let containWidth = $state<number | null>(null);

	// Only fetch the file to measure it when the size was not supplied
	$effect(() => {
		if (frameWidth && frameHeight) return;
		const url = src;
		const img = new Image();
		img.onload = () => {
			measured = { src: url, w: img.naturalWidth / Math.max(1, frames), h: img.naturalHeight };
		};
		img.src = url;
		return () => {
			img.onload = null;
		};
	});

	let fw = $derived(frameWidth || (measured?.src === src ? measured.w : 0));
	let fh = $derived(frameHeight || (measured?.src === src ? measured.h : 0));

	// Stop animating while scrolled out of view
	$effect(() => {
		if (!el || typeof IntersectionObserver === 'undefined') return;
		const io = new IntersectionObserver((entries) => {
			onScreen = entries[entries.length - 1].isIntersecting;
		});
		io.observe(el);
		return () => io.disconnect();
	});

	// fit="contain": largest whole-number multiple (or whole-number fraction)
	// of the real frame size that fits the parent
	$effect(() => {
		const parent = el?.parentElement;
		if (fit !== 'contain' || !parent || !fw || !fh) return;
		const frameW = fw;
		const frameH = fh;

		function measure() {
			if (!parent) return;
			const styles = getComputedStyle(parent);
			const availW =
				parent.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
			const availH =
				parent.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom);
			const dpr = window.devicePixelRatio || 1;
			const baseW = frameW / dpr;
			const baseH = frameH / dpr;
			let scale = Math.floor(Math.min(availW / baseW, availH / baseH));
			if (scale < 1) {
				let divisor = 2;
				while (divisor < 16 && (baseW / divisor > availW || baseH / divisor > availH)) divisor++;
				scale = 1 / divisor;
			}
			containWidth = baseW * scale;
		}

		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(parent);
		return () => ro.disconnect();
	});

	let count = $derived(Math.max(1, Math.floor(frames)));
</script>

<div
	bind:this={el}
	class="strip"
	data-motion="content"
	role="img"
	aria-label={label}
	style:width={fit === 'contain' && containWidth ? `${containWidth}px` : '100%'}
	style:aspect-ratio={fw && fh ? `${fw} / ${fh}` : '1 / 1'}
	style:background-image={`url("${encodeURI(src)}")`}
	style:background-size={`${count * 100}% 100%`}
	style:animation={count > 1
		? `art-sprite-strip ${count * frameMs}ms steps(${count}, jump-none) infinite`
		: 'none'}
	style:animation-play-state={onScreen ? 'running' : 'paused'}
></div>

<style>
	.strip {
		display: block;
		max-width: 100%;
		background-repeat: no-repeat;
		background-position: 0 0;
		image-rendering: pixelated;
	}

	/* With the sheet sized to (frames × 100%) of the box, 0% → 100% lands
	   exactly on the first and last frame; steps() visits each one between. */
	@keyframes -global-art-sprite-strip {
		to {
			background-position-x: 100%;
		}
	}
</style>
