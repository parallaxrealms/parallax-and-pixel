// What a blog post shows when its link is pasted somewhere (Discord, Bluesky,
// iMessage, ...). Shared by the public post page, which writes the meta tags,
// and the editor, which previews them, so the two always agree.

export const SITE_URL = 'https://www.parallaxandpixel.com';
export const DEFAULT_SHARE_IMAGE = '/preview/self_circle.webp';
const DEFAULT_DESCRIPTION = 'A post on the Parallax&Pixel blog.';
const DESCRIPTION_LENGTH = 160;

export interface ShareMetaInput {
	title: string;
	metaDescription?: string | null;
	pageOptions?: unknown;
	bannerImageUrl?: string | null;
	/** The post body as editor (TipTap) JSON */
	content?: unknown;
}

export interface ShareMeta {
	title: string;
	description: string;
	/** Where the description came from */
	descriptionSource: 'meta' | 'content' | 'default';
	/** Absolute image URL */
	image: string;
	/** Where the image came from */
	imageSource: 'share' | 'banner' | 'background' | 'content' | 'default';
}

function walk(node: unknown, visit: (n: Record<string, unknown>) => boolean | void): boolean {
	if (!node || typeof node !== 'object') return false;
	const n = node as Record<string, unknown>;
	if (visit(n) === true) return true;
	if (Array.isArray(n.content)) {
		for (const child of n.content) if (walk(child, visit)) return true;
	}
	return false;
}

function firstImage(content: unknown): string {
	let src = '';
	walk(content, (n) => {
		const attrs = n.attrs as Record<string, unknown> | undefined;
		if (n.type === 'image' && typeof attrs?.src === 'string' && attrs.src) {
			src = attrs.src;
			return true;
		}
	});
	return src;
}

function excerpt(content: unknown): string {
	const texts: string[] = [];
	walk(content, (n) => {
		if (n.type === 'text' && typeof n.text === 'string') texts.push(n.text);
	});
	const text = texts.join(' ').replace(/\s+/g, ' ').trim();
	if (text.length <= DESCRIPTION_LENGTH) return text;
	// Cut at a word boundary
	const cut = text.slice(0, DESCRIPTION_LENGTH);
	return cut.slice(0, Math.max(cut.lastIndexOf(' '), DESCRIPTION_LENGTH - 30)).trim() + '...';
}

function absolute(url: string): string {
	return /^https?:\/\//i.test(url) ? url : `${SITE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

/**
 * Picks the title, description and image for a post's link preview.
 * Image: share image > banner > background image > first image in the post > site default.
 * Description: meta description > start of the post text > a generic line.
 */
export function resolveShareMeta(input: ShareMetaInput): ShareMeta {
	const opts = (input.pageOptions ?? {}) as Record<string, unknown>;
	const background = (opts.background ?? null) as { type?: string; imageUrl?: string } | null;

	const shareImage = typeof opts.shareImage === 'string' ? opts.shareImage.trim() : '';
	const banner = input.bannerImageUrl?.trim() ?? '';
	const backgroundImage =
		background?.type === 'image' && background.imageUrl ? background.imageUrl.trim() : '';
	const contentImage = firstImage(input.content);

	let image = DEFAULT_SHARE_IMAGE;
	let imageSource: ShareMeta['imageSource'] = 'default';
	if (shareImage) [image, imageSource] = [shareImage, 'share'];
	else if (banner) [image, imageSource] = [banner, 'banner'];
	else if (backgroundImage) [image, imageSource] = [backgroundImage, 'background'];
	else if (contentImage) [image, imageSource] = [contentImage, 'content'];

	const meta = input.metaDescription?.trim() ?? '';
	const fromContent = meta ? '' : excerpt(input.content);
	const description = meta || fromContent || DEFAULT_DESCRIPTION;
	const descriptionSource: ShareMeta['descriptionSource'] = meta
		? 'meta'
		: fromContent
			? 'content'
			: 'default';

	return {
		title: `${input.title.trim() || 'Untitled'} | Blog | Parallax&Pixel`,
		description,
		descriptionSource,
		image: absolute(image),
		imageSource
	};
}
