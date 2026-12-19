import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/admin-guard';
import { validateYoutubeUrl } from '$lib/server/mediadl/urlValidate';
import { createJob, runningJob, type Quality } from '$lib/server/mediadl/jobs';
import { startJob } from '$lib/server/mediadl/run';
import { createLogger } from '$lib/server/logger';

const log = createLogger('mediadl/api');

const QUALITIES: Quality[] = [480, 720, 1080];

/**
 * POST /api/admin/media-dl — start a download job.
 * Body: { url: string, audio: boolean, video: boolean, quality?: 480|720|1080 }.
 * Admin-only. Returns { id }; poll GET /api/admin/media-dl/[id] for progress.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	const denied = await requireAdmin(locals);
	if (denied) return denied;

	let body: { url?: string; audio?: boolean; video?: boolean; quality?: number };
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON body.' }, { status: 400 });
	}

	const v = validateYoutubeUrl(body.url ?? '');
	if (!v.ok) {
		log.warn('url rejected', { url: String(body.url ?? '').slice(0, 200), reason: v.error });
		return json({ error: v.error }, { status: 400 });
	}

	const wantAudio = body.audio === true;
	const wantVideo = body.video === true;
	if (!wantAudio && !wantVideo) {
		return json({ error: 'Choose audio, video, or both.' }, { status: 400 });
	}

	const quality = QUALITIES.includes(body.quality as Quality) ? (body.quality as Quality) : 720;

	const active = runningJob();
	if (active) {
		log.warn('start refused, a job is already running', { running: active.id });
		return json({ error: 'A download is already running. Wait for it to finish.' }, { status: 409 });
	}

	try {
		const job = await createJob({ url: v.url, wantAudio, wantVideo, quality });
		startJob(job);
		return json({ id: job.id });
	} catch (e) {
		log.error('could not create job', e);
		return json({ error: 'Could not start the download on the server.' }, { status: 500 });
	}
};
