// URL gate for the Media Grabber. Only https YouTube hosts get through, so the
// value handed to yt-dlp can never be a local file, another site, or an option.

const ALLOWED_HOSTS = new Set([
	'youtube.com',
	'www.youtube.com',
	'm.youtube.com',
	'music.youtube.com',
	'youtu.be'
]);

export type UrlCheck = { ok: true; url: string } | { ok: false; error: string };

export function validateYoutubeUrl(input: string): UrlCheck {
	const raw = (input ?? '').trim();
	if (!raw) return { ok: false, error: 'Paste a YouTube link.' };

	let parsed: URL;
	try {
		parsed = new URL(raw);
	} catch {
		return { ok: false, error: 'That is not a valid URL.' };
	}

	if (parsed.protocol !== 'https:') {
		return { ok: false, error: 'Only https links are accepted.' };
	}
	if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
		return { ok: false, error: 'Only YouTube links are supported.' };
	}
	if (parsed.username || parsed.password) {
		return { ok: false, error: 'That is not a valid YouTube link.' };
	}

	return { ok: true, url: parsed.href };
}
