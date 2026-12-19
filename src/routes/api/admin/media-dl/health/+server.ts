import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/admin-guard';
import { getHealth } from '$lib/server/mediadl/binaries';
import { createLogger } from '$lib/server/logger';

const log = createLogger('mediadl/api');

/**
 * GET /api/admin/media-dl/health — are yt-dlp and ffmpeg usable on this server?
 * Admin-only. Downloads yt-dlp on first call if it is not installed.
 */
export const GET: RequestHandler = async ({ locals }) => {
	const denied = await requireAdmin(locals);
	if (denied) return denied;
	try {
		return json(await getHealth());
	} catch (e) {
		log.error('health check failed', e);
		return json({ error: 'Health check failed on the server.' }, { status: 500 });
	}
};
