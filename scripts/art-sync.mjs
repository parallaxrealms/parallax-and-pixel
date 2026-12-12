// Art portfolio sync — run with `pnpm art:sync` after adding or changing
// files in static/art.
//
// For every entry in src/lib/data/artworks.ts it:
//   - records the image's width and height (so the grid can reserve space),
//   - notes whether the file is animated (GIF / animated WebP / APNG),
//   - makes a small WebP thumbnail for big stills (never for pixel art or
//     animations — those are used as they are),
//   - finds the poster for a 3D model that has no `image`: a picture in
//     static/art named after the entry's slug or after the model file.
//
// The result is written to src/lib/data/artworkMeta.generated.json, which is
// committed, so the deployed build never has to run this script.

import { existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATIC_DIR = path.join(ROOT, 'static');
const THUMB_DIR = path.join(STATIC_DIR, 'art', 'thumbs');
const OUT_FILE = path.join(ROOT, 'src', 'lib', 'data', 'artworkMeta.generated.json');

/** Stills wider than this get a thumbnail. */
const THUMB_MIN_SOURCE_WIDTH = 800;
const THUMB_WIDTH = 640;
const POSTER_EXTENSIONS = ['webp', 'png', 'jpg', 'jpeg', 'gif'];

// Node runs the TypeScript data file directly (it has no imports of its own).
const { artworks } = await import(
	pathToFileURL(path.join(ROOT, 'src', 'lib', 'data', 'artworks.ts')).href
);

const toFile = (urlPath) => path.join(STATIC_DIR, ...urlPath.split('/').filter(Boolean));
const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;

function findPoster(entry) {
	const names = [entry.slug];
	if (entry.model) names.push(path.basename(entry.model).replace(/\.[^.]+$/, ''));
	for (const name of names) {
		for (const ext of POSTER_EXTENSIONS) {
			const urlPath = `/art/${name}.${ext}`;
			if (existsSync(toFile(urlPath))) return urlPath;
		}
	}
	return null;
}

mkdirSync(THUMB_DIR, { recursive: true });

// Thumbnails this script made last time. Only these may ever be deleted:
// any other file in the thumbs folder was put there by hand.
const previousThumbs = new Set();
try {
	for (const item of Object.values(JSON.parse(readFileSync(OUT_FILE, 'utf8')))) {
		if (typeof item.thumb === 'string') previousThumbs.add(path.basename(item.thumb));
	}
} catch {
	// no earlier run
}

const meta = {};
const usedThumbs = new Set();
const notes = [];

for (const entry of artworks) {
	const item = {};
	let image = entry.image;

	if (!image && entry.category === '3d') {
		const poster = findPoster(entry);
		if (poster) {
			image = poster;
			item.image = poster;
		} else {
			// A poster dropped into the thumbs folder by mistake is not used
			const misplaced = POSTER_EXTENSIONS.map((ext) => `${entry.slug}.${ext}`).find((name) =>
				existsSync(path.join(THUMB_DIR, name))
			);
			notes.push(
				misplaced
					? `${entry.id}: found ${misplaced} in static/art/thumbs - move it up to static/art so it is used as the poster`
					: `${entry.id}: no poster yet (placeholder tile is shown)`
			);
		}
	}

	if (!image) {
		meta[entry.id] = item;
		continue;
	}
	if (!image.startsWith('/')) {
		notes.push(`${entry.id}: remote image, skipped`);
		meta[entry.id] = item;
		continue;
	}

	const file = toFile(image);
	if (!existsSync(file)) {
		notes.push(`${entry.id}: FILE NOT FOUND ${image}`);
		meta[entry.id] = item;
		continue;
	}

	const info = await sharp(file, { animated: true }).metadata();
	const animated = (info.pages ?? 1) > 1;
	let width = info.width ?? 0;
	let height = info.pageHeight ?? info.height ?? 0;
	// Photos taken sideways are stored rotated; browsers turn them upright
	if ((info.orientation ?? 1) >= 5) [width, height] = [height, width];

	const frames = Number(entry.frames) > 1 ? Number(entry.frames) : 0;
	if (frames) {
		if (width % frames !== 0) {
			notes.push(`${entry.id}: strip is ${width}px wide, not divisible by ${frames} frames`);
		}
		width = Math.round(width / frames);
	}

	item.width = width;
	item.height = height;
	if (animated) item.animated = true;

	const wantsThumb =
		!animated && !frames && entry.category !== 'pixel-art' && width > THUMB_MIN_SOURCE_WIDTH;
	if (wantsThumb) {
		const name = `${path.basename(file).replace(/\.[^.]+$/, '')}.webp`;
		const thumbFile = path.join(THUMB_DIR, name);
		usedThumbs.add(name);
		const fresh = existsSync(thumbFile) && statSync(thumbFile).mtimeMs >= statSync(file).mtimeMs;
		if (!fresh) {
			await sharp(file).rotate().resize({ width: THUMB_WIDTH }).webp({ quality: 80 }).toFile(thumbFile);
			notes.push(
				`${entry.id}: thumbnail made (${kb(statSync(file).size)} -> ${kb(statSync(thumbFile).size)})`
			);
		}
		item.thumb = `/art/thumbs/${name}`;
	}

	meta[entry.id] = item;
}

// Thumbnails this script made earlier whose piece was removed or no longer
// needs one. Files it did not make are left alone.
for (const name of previousThumbs) {
	const file = path.join(THUMB_DIR, name);
	if (!usedThumbs.has(name) && existsSync(file)) {
		unlinkSync(file);
		notes.push(`removed unused thumbnail ${name}`);
	}
}

writeFileSync(OUT_FILE, JSON.stringify(meta, null, '\t') + '\n');

console.log(`art:sync - ${artworks.length} pieces, ${usedThumbs.size} thumbnails`);
for (const note of notes) console.log(`  ${note}`);
