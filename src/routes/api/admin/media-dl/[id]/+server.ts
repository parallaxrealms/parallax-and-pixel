import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/admin-guard';
import { getJob, publicJob } from '$lib/server/mediadl/jobs';

/** GET /api/admin/media-dl/[id] — job status, progress and output files. Admin-only. */
export const GET: RequestHandler = async ({ params, locals }) => {
	const denied = await requireAdmin(locals);
	if (denied) return denied;

	const job = getJob(params.id);
	if (!job) return json({ error: 'Job not found or expired.' }, { status: 404 });
	return json(publicJob(job));
};
