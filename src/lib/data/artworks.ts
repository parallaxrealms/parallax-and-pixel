// Art portfolio entries.
//
// To add a piece: put the file(s) in /static/art (or use a media-library URL),
// add one object to `artworks` below, then run `pnpm art:sync`. That fills in
// image sizes and makes thumbnails for big images, so neither is typed by hand.
// Newest first — the grid shows them in this order.
//
//   Still image      image: '/art/name.png'
//   Animated sprite  image: '/art/name.gif' (or animated .webp / .png) — loops
//                    in the grid and the viewer, nothing else to set.
//                    Or a one-row sprite sheet: image + frames + frameMs.
//   3D model         model: '/art/name.glb'. The grid shows a still poster,
//                    never the model itself. Open the piece while logged in,
//                    turn it to a good angle, press "Save thumbnail", put the
//                    downloaded file in /static/art and run `pnpm art:sync`.
//
// Keep this file free of imports: the sync script runs it directly.

export type ArtCategory = 'traditional' | 'digital' | 'pixel-art' | '3d';

export interface Artwork {
	id: string;
	title: string;
	slug: string;
	category: ArtCategory;
	/**
	 * The picture. Optional only for 3D pieces, where it is the poster shown
	 * in the grid (found automatically by `pnpm art:sync` when left out).
	 */
	image?: string;
	/** Pixel size of `image` (of one frame, for a sprite sheet). Filled in by `pnpm art:sync`. */
	width?: number;
	height?: number;
	/** Smaller copy used in the grid. Filled in by `pnpm art:sync` for big images. */
	thumb?: string;
	/** True when `image` is an animated file. Filled in by `pnpm art:sync`. */
	animated?: boolean;
	/** Sprite sheet only: number of frames in the single row, and time per frame. */
	frames?: number;
	frameMs?: number;
	/** 3D only: path to the model (.glb / .gltf / .obj / .fbx). */
	model?: string;
	description?: string;
	/** Text for screen readers. Falls back to the title. */
	alt?: string;
	/** e.g. 'Ink on paper', 'Aseprite', 'Blender' */
	medium?: string;
	year?: number;
	/** Shown as tags, like techStack on projects. */
	tools?: string[];
	/** Show on the homepage. */
	featured?: boolean;
}

export const ART_CATEGORIES: { id: ArtCategory; label: string }[] = [
	{ id: 'traditional', label: 'Traditional' },
	{ id: 'digital', label: 'Digital' },
	{ id: 'pixel-art', label: 'Pixel Art' },
	{ id: '3d', label: '3D Models' }
];

export function artCategoryLabel(category: ArtCategory): string {
	return ART_CATEGORIES.find((c) => c.id === category)?.label ?? category;
}

export const artworks: Artwork[] = [
	{
		id: 'exoterra',
		title: 'Exoterra',
		slug: 'exoterra',
		category: 'pixel-art',
		image: '/art/exoterra.png',
		width: 480,
		height: 270,
		description: 'One of my earlier pieces when I was just getting into taking pixel art seriously. ',
		medium: 'Aseprite',
		year: 2019,
		tools: ['Aseprite'],
		featured: false
	},
	{
		id: 'bernie-mittens',
		title: 'Bernie and Mittens',
		slug: 'bernie-mittens',
		category: 'pixel-art',
		image: '/art/berniepixelart.png',
		width: 128,
		height: 128,
		description: 'My rendition of the bernie meme that was popular. This one made it on my local news as we sold it on shirts for charity.',
		medium: 'Aseprite',
		year: 2021,
		tools: ['Aseprite'],
		featured: false
	},
	{
		id: 'tower-art',
		title: 'Untitled Tower Scene',
		slug: 'tower-art',
		category: 'pixel-art',
		image: '/art/tower-art.png',
		width: 640,
		height: 259,
		description: 'Artwork for a cutscene to a project called Tower of the Lich, which was actually a pre-cursor to Curse of Palemire. It was a top-down hack and slash set in Palemire, but I abandoned the idea.',
		medium: 'Aseprite',
		year: 2021,
		tools: ['Aseprite'],
		featured: false
	},
	{
		id: 'the-pledge',
		title: 'The Pledge',
		slug: 'the-pledge',
		category: 'pixel-art',
		image: '/art/the_pledge.webp',
		width: 256,
		height: 256,
		description: 'Made with the same color palette I use for Curse of Palemire. Also the first pixel art made with my new drawing tablet instead of using a mouse. Proud of how this one turned out.',
		medium: 'Aseprite',
		year: 2026,
		tools: ['Aseprite'],
		featured: true
	},
	{
		id: 'death-and-taxes',
		title: 'Death & Taxes',
		slug: 'death-and-taxes',
		category: 'pixel-art',
		image: '/art/death_and_taxes.webp',
		width: 128,
		height: 164,
		description: 'Made with the same color palette I use for Curse of Palemire. Tried to focus on getting the lighting, shadows and perspective right.',
		medium: 'Aseprite',
		year: 2026,
		tools: ['Aseprite'],
		featured: true
	},
	{
		id: 'botslayer',
		title: 'Botslayer',
		slug: 'botslayer',
		category: 'pixel-art',
		image: '/art/botslayer.webp',
		width: 128,
		height: 128,
		description: 'You may remember this guy from Fire & Ice. Well he`s here to slay bots and AI agents that visit my website. I dare you to send your agents here...',
		medium: 'Aseprite',
		year: 2026,
		tools: ['Aseprite'],
		featured: false
	},
	{
		id: 'palemire-gameover',
		title: 'Game Over',
		slug: 'palemire-gameover',
		category: 'pixel-art',
		image: '/art/palemire_gameover.png',
		width: 640,
		height: 360,
		description: 'The Game Over screen for Curse of Palemire. I might add more to this as I flesh the game out, but the idea is there.',
		medium: 'Aseprite',
		year: 2026,
		tools: ['Aseprite'],
		featured: true
	},
	{
		id: '3crows',
		title: 'Three Crows',
		slug: '3crows',
		category: 'pixel-art',
		image: '/art/3crows.webp',
		width: 128,
		height: 128,
		description: 'I don`t know why I made this but I am currently using it for the loading screen in Curse of Palemire and I think it would be a cool patch or sticker.',
		medium: 'Aseprite',
		year: 2026,
		tools: ['Aseprite'],
		featured: true
	},
	{
		id: 'PYT-MainMenu',
		title: 'Menu Art for Pull Yourself Together',
		slug: 'PYT-MainMenu',
		category: 'pixel-art',
		image: '/art/PYT-MainMenu.png',
		width: 640,
		height: 360,
		description: 'Released in 2022, I made the original game in a month and then spent another 6 months fixing bugs and polishing it.',
		medium: 'Aseprite',
		year: 2022,
		tools: ['Aseprite'],
		featured: true
	},
	{
		id: 'through-the-veil',
		title: 'Through The Veil',
		slug: 'through-the-veil',
		category: 'traditional',
		image: '/art/through_the_veil.jpg',
		description: '',
		medium: 'Paper, Markers, Watercolor',
		year: 2018,
		featured: false
	},
	{
		id: 'riddles-in-the-dark',
		title: 'Riddles In the Dark',
		slug: 'riddles-in-the-dark',
		category: 'traditional',
		image: '/art/riddles_in_the_dark.jpg',
		description: 'I drew this art of Gollum inspired by the rankin and bass interpretation way back when I was in highschool. One of the few pieces I still have lying around from that time.',
		medium: 'Paper, Pencil',
		year: 2006,
		featured: false
	},
	{
		id: 'smokey-thoughts',
		title: 'Smokey Thoughts',
		slug: 'smokey-thoughts',
		category: 'traditional',
		image: '/art/smokey-thoughts.jpg',
		description: 'Super old peice I have on my wall. I still like it.',
		medium: 'Paper, Markers, Watercolor',
		year: 2015,
		featured: false
	},
	{
		id: 'PYT-Tilemap',
		title: 'Tilemap for Pull Yourself Together',
		slug: 'PYT-Tilemap',
		category: 'pixel-art',
		image: '/art/pyt_tilemap_abyss.png',
		width: 992,
		height: 864,
		description: '32x32px tilemap. The entire game uses this tilemap across all 5 levels, and each level looks distinct enough. First real tilemap I put work into and used in a game.',
		medium: 'Aseprite',
		year: 2022,
		tools: ['Aseprite'],
		featured: false
	},
	{
		id: 'bio-transcendant',
		title: 'Biotranscendant',
		slug: 'bio-transcendant',
		category: 'traditional',
		image: '/art/bio-transcendant.jpg',
		description: 'More experiments with this black sharpie + watercolor technique I was doing a lot of at the time.',
		medium: 'Paper, Markers, Watercolor',
		year: 2015,
		featured: false
	},
	{
		id: 'rg-silk-coin',
		title: 'RG Silk Coin',
		slug: 'rg-silk-coin',
		category: '3d',
		model: '/art/RG_SilkCoin.glb',
		description: 'Silk Song themed coin model for my friend`s Twitch stream.',
		medium: 'Blender',
		year: 2025,
		featured: true
	}
];
