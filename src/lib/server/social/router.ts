import type { SocialPlatform } from '$lib/types/social';
import type { PostPayload, PostResult, PlatformPoster } from './types';
import { postToDiscord } from './discord';
import { postToBluesky } from './bluesky';
import { postToInstagram } from './instagram';
import { postToFacebook } from './facebook';

const platformPosters: Record<SocialPlatform, PlatformPoster> = {
	discord: postToDiscord,
	bluesky: postToBluesky,
	instagram: postToInstagram,
	facebook: postToFacebook
};

export async function postToPlatform(
	platform: SocialPlatform,
	credentials: Record<string, unknown>,
	payload: PostPayload
): Promise<PostResult> {
	const poster = platformPosters[platform];
	// A stored integration can name a platform that has since been removed
	if (!poster) {
		return { success: false, error: `Posting to ${platform} is not supported` };
	}
	return poster(credentials, payload);
}

export function isPlatformSupported(platform: SocialPlatform): boolean {
	return platform in platformPosters;
}
