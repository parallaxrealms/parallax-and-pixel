import { Node } from '@tiptap/core';
import { SvelteNodeViewRenderer } from 'svelte-tiptap';
import DioramaStripNodeView from '../nodeViews/DioramaStripNodeView.svelte';

/**
 * An animated sprite strip: one image holding every frame side by side
 * (frame i at x = i * frameWidth), stepped through with no interpolation.
 * This is the layout Diorama's room-strip export writes (`bg.png` / `bg.webp`
 * plus `bg.json`), so a strip plays back pixel-exact at any colour count.
 */
export const DioramaStripNode = Node.create({
	name: 'dioramaStrip',
	group: 'block',
	atom: true,
	draggable: true,

	addAttributes() {
		return {
			src: { default: '' },
			// Number of frames in the strip
			frames: { default: 1 },
			// Milliseconds each frame is shown (bg.json `frameMs`)
			frameMs: { default: 125 },
			// Size of one frame in image pixels; 0 = work it out from the image
			frameWidth: { default: 0 },
			frameHeight: { default: 0 },
			alt: { default: '' }
		};
	},

	parseHTML() {
		return [{ tag: 'div[data-type="diorama-strip"]' }];
	},

	renderHTML({ HTMLAttributes }) {
		return ['div', { 'data-type': 'diorama-strip', ...HTMLAttributes }];
	},

	addNodeView() {
		return SvelteNodeViewRenderer(DioramaStripNodeView, {
			stopEvent: ({ event }: { event: Event }) => {
				const target = event.target as HTMLElement;
				return target.tagName === 'INPUT' ||
					target.tagName === 'TEXTAREA' ||
					target.tagName === 'SELECT' ||
					target.tagName === 'BUTTON' ||
					target.closest('.node-view-controls') !== null;
			}
		});
	}
});
