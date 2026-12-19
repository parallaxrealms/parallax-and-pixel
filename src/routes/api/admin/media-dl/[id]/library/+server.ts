import { json } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/admin-guard';
import { getSupabaseAdmin } from '$lib/server/supabaseAdmin';
import { getJob, type MediaKind } from '$lib/server/mediadl/jobs';
import { maxLibraryMb } from '$lib/server/mediadl/binaries';
import { createLogger } from '$lib/server/logger';

const log = createLogger('mediadl/library');

const BUCKET = 'media_library';

/** Keep folder names to plain path segments: letters, digits, dash, underscore. */
function cleanFolder(input: unknown): string {
	return String(input ?? '')
		.split('/')
		.map((s) => s.trim().replace(/[^A-Za-z0-9_-]+/g, '-'))
		.filter((s) => s && !/^-+$/.test(s))
		.join('/');
}

/**
 * POST /api/admin/media-dl/[id]/library — copy finished files into the Media
 * Library (storage bucket `media_library` + a `media_assets` row each).
 * Body: { kinds: ('audio'|'video')[], folder?: string }. Admin-only.
 * Same recipe as the Media tab's upload: upload → getPublicUrl → upsert row.
 */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	const denied = await requireAdmin(locals);
	if (denied) return denied;

	const job = getJob(params.id);
	if (!job || job.status !== 'done') {
		return json({ error: 'Job not found, unfinished, or expired.' }, { status: 404 });
	}

	let body: { kinds?: MediaKind[]; folder?: string };
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON body.' }, { status: 400 });
	}

	const kinds = Array.isArray(body.kinds) ? body.kinds : [];
	const files = job.files.filter((f) => kinds.includes(f.kind));
	if (files.length === 0) return json({ error: 'No matching files to add.' }, { status: 400 });

	const folder = cleanFolder(body.folder) || 'downloads';
	const limitMb = maxLibraryMb();
	const session = await locals.getSession();
	const admin = getSupabaseAdmin();

	const added: { kind: MediaKind; path: string; url: string }[] = [];
	const errors: { kind: MediaKind; error: string }[] = [];

	for (const file of files) {
		if (file.size > limitMb * 1024 * 1024) {
			log.warn('file over the library limit', { id: job.id, name: file.name, bytes: file.size, limitMb });
			errors.push({
				kind: file.kind,
				error: `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB, over the ${limitMb} MB library limit. Download it instead, or pick a lower quality.`
			});
			continue;
		}

		const key = `${folder}/${file.name}`;
		const startedAt = Date.now();
		log.info('uploading to media library', { id: job.id, key, bytes: file.size });
		try {
			const up = await admin.storage
				.from(BUCKET)
				.upload(key, await readFile(file.path), { contentType: file.contentType, upsert: true });
			if (up.error) throw new Error(`Storage upload failed: ${up.error.message}`);

			const { data: pub } = admin.storage.from(BUCKET).getPublicUrl(key);
			const { error: dbErr } = await admin.from('media_assets').upsert(
				{
					bucket: BUCKET,
					path: key,
					url: pub.publicUrl,
					// media_assets.type has no audio value; audio is identified by content_type.
					type: file.kind === 'video' ? 'video' : 'other',
					size: file.size,
					content_type: file.contentType,
					uploaded_by: session?.user?.id ?? null,
					metadata: { source: 'media-grabber', source_url: job.url, title: job.title }
				},
				{ onConflict: 'path' }
			);
			if (dbErr) throw new Error(`Saving the media_assets row failed: ${dbErr.message}`);

			added.push({ kind: file.kind, path: key, url: pub.publicUrl });
			log.info('added to media library', { id: job.id, key, ms: Date.now() - startedAt });
		} catch (e) {
			const error = e instanceof Error ? e.message : String(e);
			log.error('add to media library failed', { id: job.id, key, err: error });
			errors.push({ kind: file.kind, error });
		}
	}

	return json({ added, errors }, { status: added.length ? 200 : 422 });
};
