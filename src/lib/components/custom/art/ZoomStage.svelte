<script lang="ts" module>
	/** What a zoom slider needs to know about the stage. */
	export interface ZoomInfo {
		value: number;
		min: number;
		max: number;
		step: number;
		/** "3×" for pixel art, "150%" otherwise, "Fit" at the starting size. */
		label: string;
		atFit: boolean;
	}
</script>

<script lang="ts">
	/**
	 * ZoomStage — shows one 2D piece and lets it be zoomed and panned.
	 *
	 * The piece is sized by real width/height (not a CSS transform), so pixel
	 * art stays sharp at every step.
	 *
	 *   pixel   whole-number multiples of the piece's true pixels only
	 *           (1×, 2×, 3× …). It starts at the largest multiple that fits;
	 *           if even 1× is too big it is shrunk just enough to fit.
	 *   smooth  (default) any size from "fits the area" up to twice real size.
	 *
	 * Mouse: wheel zooms toward the cursor, drag pans, double-click toggles.
	 * Touch: pinch zooms, one finger pans once zoomed, double-tap toggles;
	 *        at the starting size a sideways swipe calls onSwipe and a
	 *        vertical drag scrolls the page as usual.
	 */
	import type { Snippet } from 'svelte';

	interface Props {
		/** Real size of the piece in image pixels (0 while unknown). */
		width: number;
		height: number;
		pixel?: boolean;
		info?: ZoomInfo | null;
		onSwipe?: (direction: 'prev' | 'next') => void;
		/** A click on the empty area around the piece. */
		onBackgroundClick?: () => void;
		children: Snippet;
	}

	let {
		width,
		height,
		pixel = false,
		info = $bindable(null),
		onSwipe,
		onBackgroundClick,
		children
	}: Props = $props();

	const MAX_PIXEL_MULTIPLE = 16;
	/** Largest side the piece may reach, in CSS pixels. */
	const MAX_SIDE = 8192;
	const SMOOTH_SLIDER_STEPS = 100;

	let root = $state<HTMLDivElement>();
	let availW = $state(0);
	let availH = $state(0);
	let dpr = $state(1);

	// Zoom is "CSS pixels per image pixel". While atFit is true the piece
	// simply follows the starting size, also when the window is resized.
	let scale = $state(1);
	let atFit = $state(true);
	let panX = $state(0);
	let panY = $state(0);

	$effect(() => {
		if (!root) return;
		const el = root;
		const measure = () => {
			availW = el.clientWidth;
			availH = el.clientHeight;
			dpr = window.devicePixelRatio || 1;
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		return () => ro.disconnect();
	});

	let known = $derived(width > 0 && height > 0 && availW > 0 && availH > 0);
	let contain = $derived(known ? Math.min(availW / width, availH / height) : 1);

	// The starting size
	let fit = $derived.by(() => {
		if (!known) return 1;
		if (pixel) {
			const multiple = Math.floor(contain * dpr + 1e-6);
			return multiple >= 1 ? multiple / dpr : contain;
		}
		return Math.min(contain, 1);
	});

	// Pixel art: the sizes the piece may take — the starting size, then each
	// larger whole multiple of its true pixels.
	let stops = $derived.by(() => {
		const list = [fit];
		if (!pixel || !known) return list;
		for (let n = 1; n <= MAX_PIXEL_MULTIPLE; n++) {
			const s = n / dpr;
			if (s <= fit + 1e-6) continue;
			if (Math.max(width, height) * s > MAX_SIDE && list.length >= 3) break;
			list.push(s);
		}
		return list;
	});

	let maxScale = $derived(pixel ? stops[stops.length - 1] : Math.max(2, fit * 4));
	let current = $derived(atFit ? fit : Math.min(Math.max(scale, fit), maxScale));

	let contentW = $derived(width * current);
	let contentH = $derived(height * current);
	let canPan = $derived(known && (contentW > availW + 1 || contentH > availH + 1));

	// Panning stops at the piece's edges
	function limit(offset: number, content: number, avail: number) {
		const room = Math.max(0, (content - avail) / 2);
		return Math.min(room, Math.max(-room, offset));
	}
	let offsetX = $derived(limit(panX, contentW, availW));
	let offsetY = $derived(limit(panY, contentH, availH));

	function nearestStop(value: number) {
		let best = 0;
		for (let i = 1; i < stops.length; i++) {
			if (Math.abs(stops[i] - value) < Math.abs(stops[best] - value)) best = i;
		}
		return best;
	}

	/** Zoom to `next`, keeping the point (ox, oy) — measured from the centre of the stage — in place. */
	function zoomTo(next: number, ox = 0, oy = 0) {
		if (!known) return;
		const target = Math.min(Math.max(next, fit), maxScale);
		if (target <= fit + 1e-6) {
			atFit = true;
			scale = fit;
			panX = 0;
			panY = 0;
			return;
		}
		const k = target / current;
		panX = ox - (ox - offsetX) * k;
		panY = oy - (oy - offsetY) * k;
		scale = target;
		atFit = false;
	}

	/** One step in (+1) or out (-1). */
	export function step(direction: 1 | -1, ox = 0, oy = 0) {
		if (pixel) {
			const index = Math.min(stops.length - 1, Math.max(0, nearestStop(current) + direction));
			zoomTo(stops[index], ox, oy);
		} else {
			zoomTo(current * (direction > 0 ? 1.25 : 0.8), ox, oy);
		}
	}

	export function reset() {
		zoomTo(fit);
	}

	/** Set the zoom from a slider position (see `info`). */
	export function setValue(value: number) {
		if (pixel) {
			zoomTo(stops[Math.min(stops.length - 1, Math.max(0, Math.round(value)))]);
		} else if (maxScale > fit) {
			zoomTo(fit * Math.pow(maxScale / fit, value / SMOOTH_SLIDER_STEPS));
		}
	}

	function toggle(ox = 0, oy = 0) {
		if (!atFit) return reset();
		if (pixel) {
			const wanted = Math.max(1 / dpr, fit * 2) - 1e-6;
			zoomTo(stops.find((s) => s >= wanted) ?? stops[stops.length - 1], ox, oy);
		} else {
			zoomTo(fit < 1 ? 1 : fit * 2, ox, oy);
		}
	}

	// Keep the slider's owner up to date
	$effect(() => {
		if (!known) {
			info = null;
			return;
		}
		if (pixel) {
			const index = nearestStop(current);
			const multiple = current * dpr;
			const whole = Math.abs(multiple - Math.round(multiple)) < 1e-3;
			info = {
				value: index,
				min: 0,
				max: stops.length - 1,
				step: 1,
				label: whole ? `${Math.round(multiple)}×` : 'Fit',
				atFit
			};
		} else {
			const range = Math.log(maxScale / fit);
			info = {
				value: range > 0 ? (Math.log(current / fit) / range) * SMOOTH_SLIDER_STEPS : 0,
				min: 0,
				max: SMOOTH_SLIDER_STEPS,
				step: 1,
				label: `${Math.round(current * 100)}%`,
				atFit
			};
		}
	});

	// ----- pointer input -----------------------------------------------------

	const pointers = new Map<number, { x: number; y: number }>();
	let pan: {
		id: number;
		startX: number;
		startY: number;
		baseX: number;
		baseY: number;
		moved: boolean;
		time: number;
		touch: boolean;
	} | null = null;
	let pinch: { distance: number; scale: number } | null = null;
	let lastTap = { time: 0, x: 0, y: 0 };
	let lastPointerType = 'mouse';
	let suppressClick = false;
	let dragging = $state(false);

	/** Position measured from the centre of the stage. */
	function fromCentre(x: number, y: number) {
		const rect = root!.getBoundingClientRect();
		return { x: x - rect.left - rect.width / 2, y: y - rect.top - rect.height / 2 };
	}

	function startPan(e: { pointerId: number; clientX: number; clientY: number; pointerType: string }) {
		pan = {
			id: e.pointerId,
			startX: e.clientX,
			startY: e.clientY,
			baseX: offsetX,
			baseY: offsetY,
			moved: false,
			time: performance.now(),
			touch: e.pointerType !== 'mouse'
		};
	}

	function onPointerDown(e: PointerEvent) {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		lastPointerType = e.pointerType;
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

		if (pointers.size === 2) {
			const [a, b] = [...pointers.values()];
			pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: current };
			pan = null;
			suppressClick = true;
		} else if (pointers.size === 1) {
			// A fresh press: forget any click left unanswered by an earlier gesture
			suppressClick = false;
			startPan(e);
			if (canPan) {
				root?.setPointerCapture(e.pointerId);
				dragging = true;
			}
		}
	}

	function onPointerMove(e: PointerEvent) {
		if (!pointers.has(e.pointerId)) return;
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

		if (pinch && pointers.size >= 2) {
			const [a, b] = [...pointers.values()];
			const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
			const mid = fromCentre((a.x + b.x) / 2, (a.y + b.y) / 2);
			// Free while the fingers are down; pixel art settles on a whole
			// multiple when they lift.
			zoomTo((pinch.scale * distance) / pinch.distance, mid.x, mid.y);
			return;
		}

		if (pan && pan.id === e.pointerId) {
			const dx = e.clientX - pan.startX;
			const dy = e.clientY - pan.startY;
			if (Math.abs(dx) + Math.abs(dy) > 6) pan.moved = true;
			if (canPan) {
				panX = pan.baseX + dx;
				panY = pan.baseY + dy;
			}
		}
	}

	function onPointerUp(e: PointerEvent) {
		if (!pointers.has(e.pointerId)) return;
		pointers.delete(e.pointerId);
		const cancelled = e.type === 'pointercancel';

		if (pinch) {
			if (pointers.size < 2) {
				pinch = null;
				if (pixel && !atFit) zoomTo(stops[nearestStop(current)]);
				// A finger still down carries on as a pan
				const [id, rest] = [...pointers.entries()][0] ?? [];
				if (id !== undefined && rest) {
					startPan({ pointerId: id, clientX: rest.x, clientY: rest.y, pointerType: 'touch' });
					pan!.moved = true;
				}
			}
			return;
		}

		if (!pan || pan.id !== e.pointerId) return;
		const { moved, touch, startX, startY, time } = pan;
		pan = null;
		dragging = false;
		suppressClick = moved;
		if (cancelled) return;

		const dx = e.clientX - startX;
		const dy = e.clientY - startY;

		if (touch && moved && !canPan) {
			// A quick sideways flick at the starting size changes piece
			const quick = performance.now() - time < 600;
			if (quick && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) {
				onSwipe?.(dx < 0 ? 'next' : 'prev');
			}
			return;
		}

		if (touch && !moved) {
			const now = performance.now();
			const double =
				now - lastTap.time < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40;
			if (double) {
				const p = fromCentre(e.clientX, e.clientY);
				toggle(p.x, p.y);
				lastTap = { time: 0, x: 0, y: 0 };
				suppressClick = true;
			} else {
				lastTap = { time: now, x: e.clientX, y: e.clientY };
			}
		}
	}

	function onClick(e: MouseEvent) {
		if (suppressClick) {
			suppressClick = false;
			return;
		}
		if (e.target === e.currentTarget) onBackgroundClick?.();
	}

	function onDoubleClick(e: MouseEvent) {
		// Touch double-taps are handled above
		if (lastPointerType !== 'mouse' || !known) return;
		const p = fromCentre(e.clientX, e.clientY);
		toggle(p.x, p.y);
	}

	// The wheel listener must be able to stop the page scrolling, which
	// Svelte's own (passive) wheel handler cannot.
	$effect(() => {
		if (!root) return;
		const el = root;
		let travelled = 0;
		function onWheel(e: WheelEvent) {
			if (!known || e.deltaY === 0) return;
			const zoomIn = e.deltaY < 0;
			// Nothing to zoom out of: let the wheel scroll as usual
			if (!zoomIn && atFit) return;
			e.preventDefault();
			const p = fromCentre(e.clientX, e.clientY);
			if (pixel) {
				travelled += e.deltaY;
				if (Math.abs(travelled) < 40) return;
				travelled = 0;
				step(zoomIn ? 1 : -1, p.x, p.y);
			} else {
				zoomTo(current * Math.exp(-e.deltaY * 0.0015), p.x, p.y);
			}
		}
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	});
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={root}
	class="stage"
	style:touch-action={canPan ? 'none' : 'pan-y'}
	style:cursor={canPan ? (dragging ? 'grabbing' : 'grab') : null}
	onpointerdown={onPointerDown}
	onpointermove={onPointerMove}
	onpointerup={onPointerUp}
	onpointercancel={onPointerUp}
	onclick={onClick}
	ondblclick={onDoubleClick}
>
	<div
		class="content"
		style:left={known ? `${Math.round((availW - contentW) / 2 + offsetX)}px` : '0'}
		style:top={known ? `${Math.round((availH - contentH) / 2 + offsetY)}px` : '0'}
		style:width={known ? `${contentW}px` : '100%'}
		style:height={known ? `${contentH}px` : '100%'}
	>
		{@render children()}
	</div>
</div>

<style>
	.stage {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}

	.content {
		position: absolute;
	}

	.content :global(img) {
		-webkit-user-drag: none;
	}
</style>
