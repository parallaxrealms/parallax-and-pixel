// Runs one Media Grabber job: yt-dlp for the download (it drives ffmpeg for the
// mp3 extraction / mp4 merge), plus one extra ffmpeg pass when both an mp4 and
// an mp3 were asked for, so the source is only downloaded once.
//
// Binaries are always spawned with an argument array and no shell.

import { spawn } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '$env/dynamic/private';
import { createLogger } from '$lib/server/logger';
import { resolveCookiesFile, resolveFfmpeg, resolveYtDlp } from './binaries';
import type { Job, JobFile } from './jobs';

const log = createLogger('mediadl/run');

const JOB_TIMEOUT_MS = 30 * 60 * 1_000;
const TITLE_TAG = 'PXPTITLE|';
const PROGRESS_TAG = 'PXPDL|';

interface ProcResult {
	code: number | null;
	stderrTail: string;
}

function runProcess(
	job: Job,
	bin: string,
	args: string[],
	onLine: (line: string) => void
): Promise<ProcResult> {
	return new Promise((resolve, reject) => {
		const child = spawn(bin, args, { cwd: job.dir, windowsHide: true, shell: false });
		job.child = child;

		const tail: string[] = [];
		const timer = setTimeout(() => {
			log.error('process timed out, killing it', { id: job.id, bin, minutes: JOB_TIMEOUT_MS / 60_000 });
			child.kill();
		}, JOB_TIMEOUT_MS);

		const pump = (stream: NodeJS.ReadableStream, isErr: boolean) => {
			let buf = '';
			stream.setEncoding('utf8');
			stream.on('data', (chunk: string) => {
				buf += chunk;
				// ffmpeg redraws its status line with \r, so split on both.
				const parts = buf.split(/\r?\n|\r/);
				buf = parts.pop() ?? '';
				for (const line of parts) {
					if (!line.trim()) continue;
					if (isErr) {
						tail.push(line);
						if (tail.length > 20) tail.shift();
					}
					onLine(line);
				}
			});
		};
		pump(child.stdout, false);
		pump(child.stderr, true);

		child.on('error', (err) => {
			clearTimeout(timer);
			job.child = null;
			reject(err);
		});
		child.on('close', (code) => {
			clearTimeout(timer);
			job.child = null;
			resolve({ code, stderrTail: tail.join('\n') });
		});
	});
}

function ytDlpError(stderrTail: string): string {
	const lines = stderrTail.split('\n').filter((l) => l.startsWith('ERROR:'));
	const msg = (lines.pop() ?? stderrTail.split('\n').pop() ?? '').replace(/^ERROR:\s*/, '').trim();
	if (/sign in to confirm|not a bot/i.test(msg)) {
		return `YouTube blocked this server's request. Set YTDLP_COOKIES_B64 or YTDLP_PROXY, or run the tool locally. (${msg})`;
	}
	return msg || 'Download failed.';
}

async function collect(job: Job): Promise<JobFile[]> {
	const files: JobFile[] = [];
	for (const name of await readdir(job.dir)) {
		const lower = name.toLowerCase();
		const kind = lower.endsWith('.mp4') ? 'video' : lower.endsWith('.mp3') ? 'audio' : null;
		if (!kind) continue;
		if (kind === 'video' && !job.wantVideo) continue;
		if (kind === 'audio' && !job.wantAudio) continue;
		const path = join(job.dir, name);
		files.push({
			kind,
			path,
			name,
			size: (await stat(path)).size,
			contentType: kind === 'video' ? 'video/mp4' : 'audio/mpeg'
		});
	}
	// Video first, then audio.
	return files.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'video' ? -1 : 1));
}

async function execute(job: Job): Promise<void> {
	job.stage = 'Preparing tools';
	const ytdlp = await resolveYtDlp();
	const ffmpeg = await resolveFfmpeg();
	if (!ffmpeg) throw new Error('ffmpeg was not found on this server.');
	const cookies = await resolveCookiesFile();
	// The proxy URL can hold credentials, so only log whether one is set.
	log.info('job started', {
		id: job.id,
		url: job.url,
		audio: job.wantAudio,
		video: job.wantVideo,
		quality: job.quality,
		ytdlp,
		ffmpeg,
		cookies: !!cookies,
		proxy: !!env.YTDLP_PROXY
	});

	const args = [
		'--no-playlist',
		'--newline',
		'--color', 'never',
		'--restrict-filenames',
		'--no-mtime',
		'--js-runtimes', `node:${process.execPath}`,
		'--ffmpeg-location', ffmpeg,
		// --print implies quiet + simulate; turn both back off so the download runs
		// and progress lines still arrive.
		'--print', `before_dl:${TITLE_TAG}%(title)s`,
		'--no-simulate',
		'--progress',
		'--progress-template',
		`download:${PROGRESS_TAG}%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s`,
		'-o', '%(title).80B [%(id)s].%(ext)s'
	];
	if (cookies) args.push('--cookies', cookies);
	if (env.YTDLP_PROXY) args.push('--proxy', env.YTDLP_PROXY);

	if (job.wantVideo) {
		// Prefer H.264 + AAC at or under the cap so the mp4 plays in a browser
		// without a re-encode.
		args.push(
			'-S', `vcodec:h264,res:${job.quality},acodec:aac`,
			'--merge-output-format', 'mp4',
			'--remux-video', 'mp4'
		);
	} else {
		args.push('-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '0');
	}
	// `--` ends option parsing, so the URL can never be read as a flag.
	args.push('--', job.url);

	let part = 0;
	job.stage = 'Fetching video info';
	const dl = await runProcess(job, ytdlp, args, (line) => {
		if (line.startsWith(TITLE_TAG)) {
			job.title = line.slice(TITLE_TAG.length).trim() || null;
			log.info('title resolved', { id: job.id, title: job.title });
		} else if (line.startsWith('WARNING:')) {
			log.warn('yt-dlp warning', { id: job.id, line });
		} else if (line.startsWith(PROGRESS_TAG)) {
			const [done, total, estimate] = line.slice(PROGRESS_TAG.length).split('|').map(Number);
			const whole = Number.isFinite(total) ? total : estimate;
			if (Number.isFinite(done) && Number.isFinite(whole) && whole > 0) {
				const pct = Math.min(100, (done / whole) * 100);
				// A separate video and audio stream each run 0→100.
				if (pct < job.progress - 50) part += 1;
				job.progress = pct;
				job.stage = part > 0 ? `Downloading (part ${part + 1})` : 'Downloading';
			}
		} else if (/^\[(Merger|ExtractAudio|VideoRemuxer)\]/.test(line)) {
			if (job.stage !== 'Converting') log.info('converting', { id: job.id, step: line });
			job.stage = 'Converting';
			job.progress = 100;
		}
	});
	if (dl.code !== 0) {
		log.error('yt-dlp failed', { id: job.id, code: dl.code, stderr: dl.stderrTail });
		throw new Error(ytDlpError(dl.stderrTail));
	}

	if (job.wantVideo && job.wantAudio) {
		const video = (await readdir(job.dir)).find((n) => n.toLowerCase().endsWith('.mp4'));
		if (!video) throw new Error('The video file was not produced.');
		job.stage = 'Extracting mp3';
		log.info('extracting mp3', { id: job.id, from: video });
		const out = video.replace(/\.mp4$/i, '.mp3');
		const ff = await runProcess(
			job,
			ffmpeg,
			['-hide_banner', '-loglevel', 'error', '-y', '-i', video, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', out],
			() => {}
		);
		if (ff.code !== 0) {
			log.error('ffmpeg mp3 conversion failed', { id: job.id, code: ff.code, stderr: ff.stderrTail });
			throw new Error(`mp3 conversion failed. ${ff.stderrTail.split('\n').pop() ?? ''}`);
		}
	}

	job.files = await collect(job);
	if (job.files.length === 0) throw new Error('No output file was produced.');
}

/** Fire-and-forget: updates the job in place; never rejects. */
export function startJob(job: Job): void {
	execute(job)
		.then(() => {
			job.status = 'done';
			job.stage = 'Done';
			job.progress = 100;
			log.info('job done', {
				id: job.id,
				seconds: Math.round((Date.now() - job.createdAt) / 1000),
				files: job.files.map((f) => ({ name: f.name, mb: +(f.size / 1024 / 1024).toFixed(1) }))
			});
		})
		.catch((e: unknown) => {
			job.status = 'error';
			job.stage = 'Failed';
			job.error = e instanceof Error ? e.message : String(e);
			log.error('job failed', {
				id: job.id,
				url: job.url,
				seconds: Math.round((Date.now() - job.createdAt) / 1000),
				err: job.error
			});
		});
}
