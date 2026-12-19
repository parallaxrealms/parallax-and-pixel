// In-memory job registry for the Media Grabber. Single admin tool: one job runs
// at a time, nothing is persisted to the database, and each job's files live in
// a temp folder that is swept an hour after the job was created.

import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { ChildProcess } from 'node:child_process';
import { createLogger } from '$lib/server/logger';
import { MEDIA_DL_ROOT } from './binaries';

const log = createLogger('mediadl/jobs');

export type MediaKind = 'audio' | 'video';
export type Quality = 480 | 720 | 1080;

export interface JobFile {
	kind: MediaKind;
	path: string;
	name: string;
	size: number;
	contentType: string;
}

export interface Job {
	id: string;
	url: string;
	wantAudio: boolean;
	wantVideo: boolean;
	quality: Quality;
	status: 'running' | 'done' | 'error';
	stage: string;
	progress: number; // 0-100 for the current stage
	title: string | null;
	error: string | null;
	files: JobFile[];
	dir: string;
	createdAt: number;
	child: ChildProcess | null;
}

const JOBS_DIR = join(MEDIA_DL_ROOT, 'jobs');
const JOB_TTL_MS = 60 * 60 * 1_000;
const SWEEP_INTERVAL_MS = 10 * 60 * 1_000;

// Kept on globalThis so the registry survives Vite HMR module reloads in dev.
type Registry = { jobs: Map<string, Job>; sweeper: ReturnType<typeof setInterval> | null; booted: boolean };
const g = globalThis as unknown as { __pxpMediaDl?: Registry };
const registry: Registry = (g.__pxpMediaDl ??= { jobs: new Map(), sweeper: null, booted: false });

async function sweep(): Promise<void> {
	const now = Date.now();
	for (const job of registry.jobs.values()) {
		if (job.status !== 'running' && now - job.createdAt > JOB_TTL_MS) {
			registry.jobs.delete(job.id);
			log.info('expired job removed', { id: job.id });
			await rm(job.dir, { recursive: true, force: true }).catch((e: unknown) => {
				log.warn('could not remove job folder', { id: job.id, err: e instanceof Error ? e.message : String(e) });
			});
		}
	}
}

/** First use after boot: clear folders orphaned by a previous process. */
async function boot(): Promise<void> {
	if (registry.booted) return;
	registry.booted = true;
	try {
		for (const name of await readdir(JOBS_DIR)) {
			if (!registry.jobs.has(name)) {
				await rm(join(JOBS_DIR, name), { recursive: true, force: true }).catch(() => {});
			}
		}
	} catch {
		/* jobs dir does not exist yet */
	}
	registry.sweeper = setInterval(() => void sweep(), SWEEP_INTERVAL_MS);
	registry.sweeper.unref?.();
}

export function getJob(id: string): Job | undefined {
	return registry.jobs.get(id);
}

export function runningJob(): Job | undefined {
	for (const job of registry.jobs.values()) if (job.status === 'running') return job;
	return undefined;
}

export async function createJob(input: {
	url: string;
	wantAudio: boolean;
	wantVideo: boolean;
	quality: Quality;
}): Promise<Job> {
	await boot();
	const id = randomUUID();
	const dir = join(JOBS_DIR, id);
	await mkdir(dir, { recursive: true });
	const job: Job = {
		id,
		...input,
		status: 'running',
		stage: 'Starting',
		progress: 0,
		title: null,
		error: null,
		files: [],
		dir,
		createdAt: Date.now(),
		child: null
	};
	registry.jobs.set(id, job);
	return job;
}

/** Client-safe view of a job (no filesystem paths, no process handle). */
export function publicJob(job: Job) {
	return {
		id: job.id,
		status: job.status,
		stage: job.stage,
		progress: job.progress,
		title: job.title,
		error: job.error,
		files: job.files.map((f) => ({
			kind: f.kind,
			name: f.name,
			size: f.size,
			contentType: f.contentType
		}))
	};
}
