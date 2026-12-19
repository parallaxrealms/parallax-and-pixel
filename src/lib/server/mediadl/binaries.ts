// Binary resolvers for the Media Grabber (yt-dlp + ffmpeg).
//
// ffmpeg:  FFMPEG_PATH env → `ffmpeg` on PATH → the ffmpeg-static npm package.
// yt-dlp:  YTDLP_PATH env → `yt-dlp` on PATH → the official release binary,
//          downloaded once into a cache dir. On an ephemeral deploy that means a
//          fresh copy per deploy, which keeps it current with YouTube changes.

import { execFile, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { env } from '$env/dynamic/private';
import { createLogger } from '$lib/server/logger';

const log = createLogger('mediadl/binaries');

/** Root for everything the tool writes: cached binary, cookies, job folders. */
export const MEDIA_DL_ROOT = join(tmpdir(), 'pxp-media-dl');
const BIN_DIR = join(MEDIA_DL_ROOT, 'bin');

const isWindows = process.platform === 'win32';

function onPath(name: string): string | null {
	try {
		const out = execFileSync(isWindows ? 'where' : 'which', [name], {
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore']
		});
		const first = out.split(/\r?\n/).find((l) => l.trim());
		return first && existsSync(first.trim()) ? first.trim() : null;
	} catch {
		return null;
	}
}

// ── ffmpeg ──────────────────────────────────────────────────────────────────

let ffmpegCache: string | null | undefined;

export async function resolveFfmpeg(): Promise<string | null> {
	if (ffmpegCache !== undefined) return ffmpegCache;

	const envPath = env.FFMPEG_PATH;
	if (envPath && existsSync(envPath)) return (ffmpegCache = envPath);

	const found = onPath('ffmpeg');
	if (found) return (ffmpegCache = found);

	try {
		const mod = (await import('ffmpeg-static')) as unknown as { default: string | null };
		if (mod.default && existsSync(mod.default)) return (ffmpegCache = mod.default);
	} catch (e) {
		log.warn('ffmpeg-static not available', { err: e instanceof Error ? e.message : String(e) });
	}

	return (ffmpegCache = null);
}

// ── yt-dlp ──────────────────────────────────────────────────────────────────

function ytDlpAsset(): string | null {
	if (isWindows) return process.arch === 'x64' ? 'yt-dlp.exe' : null;
	if (process.platform === 'linux') {
		if (process.arch === 'x64') return 'yt-dlp_linux';
		if (process.arch === 'arm64') return 'yt-dlp_linux_aarch64';
		return null;
	}
	if (process.platform === 'darwin') return 'yt-dlp_macos';
	return null;
}

let ytDlpCache: string | undefined;
let ytDlpPending: Promise<string> | null = null;

async function downloadYtDlp(): Promise<string> {
	const asset = ytDlpAsset();
	if (!asset) {
		throw new Error(
			`No yt-dlp build for ${process.platform}/${process.arch}. Install it and set YTDLP_PATH.`
		);
	}
	const target = join(BIN_DIR, isWindows ? 'yt-dlp.exe' : 'yt-dlp');
	if (existsSync(target)) return target;

	await mkdir(BIN_DIR, { recursive: true });
	const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`;
	log.info('downloading yt-dlp', { url });
	const res = await fetch(url, { redirect: 'follow' });
	if (!res.ok) {
		log.error('yt-dlp download failed', { url, status: res.status });
		throw new Error(`yt-dlp download failed (HTTP ${res.status}).`);
	}

	// Write beside the target then rename, so a half-written file is never run.
	const partial = `${target}.${process.pid}.part`;
	await writeFile(partial, Buffer.from(await res.arrayBuffer()));
	if (!isWindows) await chmod(partial, 0o755);
	await rename(partial, target);
	log.info('yt-dlp installed', { target });
	return target;
}

/** Path to a runnable yt-dlp, downloading it on first use. Throws if unavailable. */
export async function resolveYtDlp(): Promise<string> {
	if (ytDlpCache) return ytDlpCache;

	const envPath = env.YTDLP_PATH;
	if (envPath && existsSync(envPath)) return (ytDlpCache = envPath);

	const found = onPath('yt-dlp');
	if (found) return (ytDlpCache = found);

	ytDlpPending ??= downloadYtDlp().finally(() => {
		ytDlpPending = null;
	});
	return (ytDlpCache = await ytDlpPending);
}

// ── cookies / versions ──────────────────────────────────────────────────────

/**
 * Writes YTDLP_COOKIES_B64 (a base64 Netscape cookies.txt) to a private file and
 * returns its path, or null when the variable is not set.
 */
export async function resolveCookiesFile(): Promise<string | null> {
	const b64 = env.YTDLP_COOKIES_B64;
	if (!b64) return null;
	await mkdir(BIN_DIR, { recursive: true });
	const file = join(BIN_DIR, 'cookies.txt');
	await writeFile(file, Buffer.from(b64, 'base64'), { mode: 0o600 });
	return file;
}

function firstLine(bin: string, args: string[]): Promise<string | null> {
	return new Promise((resolve) => {
		execFile(bin, args, { timeout: 30_000, windowsHide: true }, (err, stdout) => {
			if (err) return resolve(null);
			resolve(stdout.split(/\r?\n/)[0]?.trim() || null);
		});
	});
}

export interface MediaDlHealth {
	ytdlp: { ok: boolean; version: string | null; error: string | null };
	ffmpeg: { ok: boolean; version: string | null };
	cookies: boolean;
	proxy: boolean;
	maxLibraryMb: number;
}

export function maxLibraryMb(): number {
	const n = Number(env.MEDIA_DL_MAX_MB);
	return Number.isFinite(n) && n > 0 ? n : 50;
}

export async function getHealth(): Promise<MediaDlHealth> {
	let ytdlp: MediaDlHealth['ytdlp'];
	try {
		const bin = await resolveYtDlp();
		const version = await firstLine(bin, ['--version']);
		ytdlp = { ok: !!version, version, error: version ? null : 'yt-dlp did not run.' };
		if (!version) log.error('yt-dlp did not run', { bin });
	} catch (e) {
		ytdlp = { ok: false, version: null, error: e instanceof Error ? e.message : String(e) };
		log.error('yt-dlp unavailable', { err: ytdlp.error });
	}

	const ffmpegBin = await resolveFfmpeg();
	const ffmpegLine = ffmpegBin ? await firstLine(ffmpegBin, ['-version']) : null;
	const ffmpegVersion = ffmpegLine?.match(/ffmpeg version (\S+)/)?.[1] ?? null;
	if (!ffmpegLine) log.error('ffmpeg unavailable', { bin: ffmpegBin });

	return {
		ytdlp,
		ffmpeg: { ok: !!ffmpegLine, version: ffmpegVersion },
		cookies: !!env.YTDLP_COOKIES_B64,
		proxy: !!env.YTDLP_PROXY,
		maxLibraryMb: maxLibraryMb()
	};
}
