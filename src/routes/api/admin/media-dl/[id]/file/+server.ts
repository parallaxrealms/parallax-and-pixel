import { json } from '@sveltejs/kit';
import { createReadStream, existsSync } from 'node:fs';
import { Readable } from 'node:stream';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/admin-guard';
import { getJob } from '$lib/server/mediadl/jobs';
import { createLogger } from '$lib/server/logger';

const log = createLogger('mediadl/api');

/**
 * GET /api/admin/media-dl/[id]/file?kind=audio|video — stream a finished file
 * to the browser as a download. Admin-only.
 */
export const GET: RequestHandler = async ({ params, url, locals }) => {
	const denied = await requireAdmin(locals);
	if (denied) return denied;

	const job = getJob(params.id);
	if (!job || job.status !== 'done') {
		return json({ error: 'Job not found, unfinished, or expired.' }, { status: 404 });
	}
	const file = job.files.find((f) => f.kind === url.searchParams.get('kind'));
	if (!file || !existsSync(file.path)) {
		log.warn('file requested but missing', { id: job.id, kind: url.searchParams.get('kind') });
		return json({ error: 'File not found.' }, { status: 404 });
	}

	// Names come from yt-dlp --restrict-filenames; strip anything else to be safe.
	const safeName = file.name.replace(/[^\w.\-\[\]() ]+/g, '_');
	log.info('file download', { id: job.id, name: file.name, bytes: file.size });
	const stream = Readable.toWeb(createReadStream(file.path)) as unknown as ReadableStream;
	return new Response(stream, {
		headers: {
			'Content-Type': file.contentType,
			'Content-Length': String(file.size),
			'Content-Disposition': `attachment; filename="${safeName}"`,
			'Cache-Control': 'no-store'
		}
	});
};
