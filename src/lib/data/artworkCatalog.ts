// The art list the site actually shows: the hand-written entries from
// ./artworks.ts, completed with what `pnpm art:sync` measured (image size,
// thumbnail, whether a file is animated, the poster found for a 3D model).
// Anything written on an entry itself wins over the generated values.

import { artworks, type Artwork } from './artworks';
import generated from './artworkMeta.generated.json';

const meta = generated as Record<string, Partial<Artwork>>;

const catalog: Artwork[] = (() => {
	const seen = new Set<string>();
	const list: Artwork[] = [];
	for (const artwork of artworks) {
		// Two entries with the same id would crash the grid, so a repeated id
		// (an easy copy-paste slip) is dropped and reported instead.
		if (seen.has(artwork.id)) {
			console.warn(`[artworks] duplicate id "${artwork.id}" — the later entry is ignored`);
			continue;
		}
		seen.add(artwork.id);
		list.push({ ...meta[artwork.id], ...artwork });
	}
	return list;
})();

export function getAllArtworks(): Artwork[] {
	return catalog;
}

export function getFeaturedArtworks(limit = 8): Artwork[] {
	return catalog.filter((a) => a.featured).slice(0, limit);
}

/** True for animated files and for sprite strips. */
export function isAnimated(artwork: Artwork): boolean {
	return artwork.animated === true || (artwork.frames ?? 0) > 1;
}
