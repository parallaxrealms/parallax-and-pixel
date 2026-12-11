// Background settings a blog post stores in page_options.background (set in the
// editor sidebar). Shared by the post page and the blog index cards so both
// draw the same thing. PxP is always dark mode, so the dark variants are used.

export interface BlogBackgroundOptions {
	type: 'none' | 'color' | 'gradient' | 'image';
	colorDark?: string;
	gradientColor1Dark?: string;
	gradientColor2Dark?: string;
	gradientDirection?: string;
	imageUrl?: string;
	size?: string;
	position?: string;
	repeat?: string;
	overlayEnabled?: boolean;
	overlayColorDark?: string;
	overlayAlpha?: number;
}

function getBackground(pageOptions: unknown): BlogBackgroundOptions | null {
	const bg = (pageOptions as Record<string, unknown> | null | undefined)?.background;
	return bg && typeof bg === 'object' ? (bg as BlogBackgroundOptions) : null;
}

/** True when the post's "Pixel art (crisp scaling)" option is on. */
export function isPixelArt(pageOptions: unknown): boolean {
	return (pageOptions as Record<string, unknown> | null | undefined)?.pixelArt === true;
}

/**
 * Inline CSS for the element that carries the post's background.
 *
 * To keep the background still while the content scrolls (the post page),
 * put this on a `position: fixed` layer inside a clipped container. Do not
 * use `background-attachment: fixed` for that: iPhones and iPads ignore it
 * and stretch the image over the whole page height.
 */
export function blogBackgroundStyle(pageOptions: unknown): string {
	const opts = getBackground(pageOptions);
	if (!opts || opts.type === 'none') return '';

	const styles: string[] = [];
	if (opts.type === 'color') {
		if (opts.colorDark) styles.push(`background-color: ${opts.colorDark}`);
	} else if (opts.type === 'gradient') {
		const c1 = opts.gradientColor1Dark;
		const c2 = opts.gradientColor2Dark;
		if (c1 && c2) {
			styles.push(`background: linear-gradient(${opts.gradientDirection || 'to bottom'}, ${c1}, ${c2})`);
		}
	} else if (opts.type === 'image' && opts.imageUrl) {
		// Encode characters that would break out of the CSS url('...') wrapper
		const url = opts.imageUrl.replace(/['"\\()\s]/g, (c) => encodeURIComponent(c));
		styles.push(`background-image: url('${url}')`);
		styles.push(`background-size: ${opts.size || 'cover'}`);
		styles.push(`background-position: ${opts.position || 'center center'}`);
		styles.push(`background-repeat: ${opts.repeat || 'no-repeat'}`);
		if (isPixelArt(pageOptions)) styles.push('image-rendering: pixelated');
	}
	return styles.join('; ');
}

/** Inline CSS for the tint drawn over an image background, or '' when there is none. */
export function blogOverlayStyle(pageOptions: unknown): string {
	const opts = getBackground(pageOptions);
	if (!opts || opts.type !== 'image' || !opts.imageUrl || !opts.overlayEnabled) return '';

	const color = /^#[0-9a-fA-F]{6}$/.test(opts.overlayColorDark ?? '')
		? (opts.overlayColorDark as string)
		: '#000000';
	const r = parseInt(color.slice(1, 3), 16);
	const g = parseInt(color.slice(3, 5), 16);
	const b = parseInt(color.slice(5, 7), 16);
	return `background-color: rgba(${r}, ${g}, ${b}, ${opts.overlayAlpha ?? 0.5})`;
}
