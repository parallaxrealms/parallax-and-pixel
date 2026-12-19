<script lang="ts">
	/**
	 * Admin Media Grabber tab — paste a YouTube link, pick audio (mp3) and/or
	 * video (mp4), download it, and optionally add the result to the Media Library.
	 *
	 * All the work happens server-side (yt-dlp + ffmpeg) behind
	 * /api/admin/media-dl/*; this tab starts a job, polls it, and offers the files.
	 */
	import type { SupabaseClient } from '@supabase/supabase-js';
	import { onDestroy, onMount } from 'svelte';
	import {
		Download, Music, Video, RefreshCw, AlertTriangle, FolderPlus, Check, Clapperboard
	} from 'lucide-svelte';
	import { toast } from 'svelte-sonner';

	let { supabase: _supabase } = $props<{ supabase: SupabaseClient }>();

	type Kind = 'audio' | 'video';

	interface Health {
		ytdlp: { ok: boolean; version: string | null; error: string | null };
		ffmpeg: { ok: boolean; version: string | null };
		cookies: boolean;
		proxy: boolean;
		maxLibraryMb: number;
	}

	interface JobView {
		id: string;
		status: 'running' | 'done' | 'error';
		stage: string;
		progress: number;
		title: string | null;
		error: string | null;
		files: { kind: Kind; name: string; size: number; contentType: string }[];
	}

	const BASE = '/api/admin/media-dl';
	const TAG = '[media-grabber]';

	/** Parse a JSON reply; a non-JSON body (proxy error page, crash) becomes a readable error. */
	async function readJson(res: Response): Promise<any> {
		const text = await res.text();
		try {
			return JSON.parse(text);
		} catch {
			console.error(TAG, 'non-JSON response', { url: res.url, status: res.status, body: text.slice(0, 500) });
			throw new Error(`Server returned HTTP ${res.status}`);
		}
	}

	let health = $state<Health | null>(null);
	let healthError = $state<string | null>(null);

	let url = $state('');
	let wantAudio = $state(true);
	let wantVideo = $state(false);
	let quality = $state(720);
	let starting = $state(false);

	let job = $state<JobView | null>(null);
	let pollTimer: ReturnType<typeof setTimeout> | null = null;

	let folder = $state('downloads');
	let adding = $state<Record<Kind, boolean>>({ audio: false, video: false });
	let added = $state<Record<Kind, boolean>>({ audio: false, video: false });

	let toolsReady = $derived(!!health && health.ytdlp.ok && health.ffmpeg.ok);
	let busy = $derived(starting || job?.status === 'running');
	let canStart = $derived(toolsReady && !busy && url.trim().length > 0 && (wantAudio || wantVideo));

	onMount(loadHealth);
	onDestroy(stopPolling);

	async function loadHealth() {
		healthError = null;
		try {
			const res = await fetch(`${BASE}/health`);
			const data = await readJson(res);
			if (!res.ok) throw new Error(data.error ?? 'Health check failed');
			health = data;
			console.info(TAG, 'tools', data);
		} catch (e) {
			console.error(TAG, 'health check failed', e);
			healthError = e instanceof Error ? e.message : 'Health check failed';
		}
	}

	function stopPolling() {
		if (pollTimer) clearTimeout(pollTimer);
		pollTimer = null;
	}

	async function poll(id: string) {
		try {
			const res = await fetch(`${BASE}/${id}`);
			const data = await readJson(res);
			if (!res.ok) throw new Error(data.error ?? 'Lost track of the download');
			if (data.stage !== job?.stage) console.info(TAG, 'stage:', data.stage, { id });
			job = data;
			if (data.status === 'running') {
				pollTimer = setTimeout(() => poll(id), 1000);
			} else if (data.status === 'done') {
				console.info(TAG, 'job done', data);
				toast.success('Download ready');
			} else {
				console.error(TAG, 'job failed', data);
				toast.error(data.error ?? 'Download failed');
			}
		} catch (e) {
			console.error(TAG, 'status poll failed', { id }, e);
			const message = e instanceof Error ? e.message : 'Lost track of the download';
			job = job ? { ...job, status: 'error', error: message } : null;
			toast.error(message);
		}
	}

	async function start() {
		if (!canStart) return;
		stopPolling();
		starting = true;
		job = null;
		added = { audio: false, video: false };
		try {
			const res = await fetch(BASE, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ url: url.trim(), audio: wantAudio, video: wantVideo, quality })
			});
			const data = await readJson(res);
			if (!res.ok) throw new Error(data.error ?? 'Could not start the download');
			console.info(TAG, 'job started', { id: data.id, url: url.trim(), audio: wantAudio, video: wantVideo, quality });
			job = {
				id: data.id, status: 'running', stage: 'Starting', progress: 0,
				title: null, error: null, files: []
			};
			poll(data.id);
		} catch (e) {
			console.error(TAG, 'could not start the download', e);
			toast.error(e instanceof Error ? e.message : 'Could not start the download');
		} finally {
			starting = false;
		}
	}

	function saveFile(kind: Kind) {
		if (!job) return;
		const a = document.createElement('a');
		a.href = `${BASE}/${job.id}/file?kind=${kind}`;
		a.download = '';
		a.click();
	}

	async function addToLibrary(kind: Kind) {
		if (!job || adding[kind]) return;
		adding[kind] = true;
		try {
			const res = await fetch(`${BASE}/${job.id}/library`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ kinds: [kind], folder })
			});
			const data = await readJson(res);
			if (data.added?.length) {
				added[kind] = true;
				console.info(TAG, 'added to media library', data.added[0]);
				toast.success(`Added to media library: ${data.added[0].path}`);
			} else {
				throw new Error(data.errors?.[0]?.error ?? data.error ?? 'Could not add to the media library');
			}
		} catch (e) {
			console.error(TAG, 'add to media library failed', { kind, folder }, e);
			toast.error(e instanceof Error ? e.message : 'Could not add to the media library');
		} finally {
			adding[kind] = false;
		}
	}

	function formatSize(bytes: number): string {
		if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
		return `${(bytes / 1024).toFixed(0)} KB`;
	}
</script>

<div class="mx-auto max-w-3xl">
	<header class="mb-6 flex items-center gap-3">
		<Clapperboard class="h-6 w-6 text-accent-primary" />
		<div>
			<h1 class="text-2xl font-bold text-white">Media Grabber</h1>
			<p class="mt-0.5 text-sm text-slate-400">
				Download a YouTube video as mp3 and/or mp4, then add it to the Media Library.
			</p>
		</div>
	</header>

	{#if healthError}
		<div class="mb-6 flex items-start gap-3 border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
			<AlertTriangle class="mt-0.5 h-5 w-5 shrink-0" />
			<div>
				Could not check the download tools: {healthError}
				<button type="button" onclick={loadHealth} class="ml-2 underline hover:text-red-200">Retry</button>
			</div>
		</div>
	{:else if !health}
		<div class="mb-6 flex items-center gap-3 border border-slate-800 bg-slate-900/50 p-4 text-sm text-slate-400">
			<RefreshCw class="h-4 w-4 animate-spin" />
			Checking download tools (the first run fetches yt-dlp, which can take a moment)…
		</div>
	{:else if !toolsReady}
		<div class="mb-6 flex items-start gap-3 border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
			<AlertTriangle class="mt-0.5 h-5 w-5 shrink-0" />
			<div class="space-y-1">
				{#if !health.ytdlp.ok}
					<p>yt-dlp is not available on this server. {health.ytdlp.error ?? ''}</p>
				{/if}
				{#if !health.ffmpeg.ok}
					<p>ffmpeg is not available on this server. Set FFMPEG_PATH or install ffmpeg.</p>
				{/if}
			</div>
		</div>
	{/if}

	<section class="space-y-5">
		<div class="space-y-2">
			<label for="grab-url" class="block text-sm font-medium text-slate-300">YouTube link</label>
			<input
				id="grab-url"
				type="url"
				bind:value={url}
				placeholder="https://www.youtube.com/watch?v=…"
				onkeydown={(e: KeyboardEvent) => e.key === 'Enter' && start()}
				class="w-full border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-accent-primary focus:outline-none"
			/>
		</div>

		<div class="flex flex-wrap items-center gap-x-6 gap-y-3">
			<label class="flex cursor-pointer items-center gap-2 text-sm text-slate-200">
				<input type="checkbox" bind:checked={wantAudio} class="h-4 w-4 accent-[var(--accent-primary)]" />
				<Music class="h-4 w-4 text-slate-400" /> Audio (mp3)
			</label>
			<label class="flex cursor-pointer items-center gap-2 text-sm text-slate-200">
				<input type="checkbox" bind:checked={wantVideo} class="h-4 w-4 accent-[var(--accent-primary)]" />
				<Video class="h-4 w-4 text-slate-400" /> Video (mp4)
			</label>
			{#if wantVideo}
				<div class="flex items-center gap-2">
					<label for="grab-quality" class="text-sm text-slate-400">Max quality</label>
					<select
						id="grab-quality"
						bind:value={quality}
						class="border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-accent-primary focus:outline-none"
					>
						<option value={480}>480p</option>
						<option value={720}>720p</option>
						<option value={1080}>1080p</option>
					</select>
				</div>
			{/if}
		</div>

		<button
			type="button"
			onclick={start}
			disabled={!canStart}
			class="flex items-center gap-2 bg-accent-primary px-5 py-2.5 text-sm font-medium text-slate-950 transition hover:opacity-90 disabled:opacity-60"
		>
			{#if busy}
				<RefreshCw class="h-4 w-4 animate-spin" /> Working…
			{:else}
				<Download class="h-4 w-4" /> Download
			{/if}
		</button>

		<p class="text-xs text-slate-500">
			Only download content you own or are licensed to use.
			{#if health}
				Files over {health.maxLibraryMb} MB can be downloaded but not added to the library.
			{/if}
		</p>
	</section>

	{#if job}
		<section class="mt-10 space-y-4 border-t border-slate-800 pt-8">
			{#if job.title}
				<h2 class="truncate text-base font-semibold text-white" title={job.title}>{job.title}</h2>
			{/if}

			{#if job.status === 'running'}
				<div class="space-y-2">
					<div class="flex justify-between text-xs text-slate-400">
						<span>{job.stage}</span>
						<span>{job.progress.toFixed(0)}%</span>
					</div>
					<div class="h-2 w-full bg-slate-800">
						<div class="h-full bg-accent-primary transition-all" style="width: {job.progress}%"></div>
					</div>
				</div>
			{:else if job.status === 'error'}
				<div class="flex items-start gap-3 border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
					<AlertTriangle class="mt-0.5 h-5 w-5 shrink-0" />
					<div class="min-w-0 break-words">{job.error ?? 'Download failed.'}</div>
				</div>
			{:else}
				<div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
					<label for="grab-folder" class="text-xs font-medium uppercase tracking-wider text-slate-400">
						Library folder
					</label>
					<input
						id="grab-folder"
						bind:value={folder}
						placeholder="downloads"
						class="w-full border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-accent-primary focus:outline-none sm:w-56"
					/>
				</div>

				{#each job.files as file (file.kind)}
					<div class="relative flex flex-col gap-3 border border-slate-800 bg-slate-900/50 p-3 sm:flex-row sm:items-center sm:justify-between">
						{#if adding[file.kind]}
							<!-- The upload is one server call with no byte progress, so this bar is indeterminate. -->
							<div class="absolute inset-x-0 bottom-0 h-1 animate-pulse bg-accent-primary" role="progressbar" aria-label="Adding to media library"></div>
						{/if}
						<div class="flex min-w-0 items-center gap-3">
							{#if file.kind === 'audio'}
								<Music class="h-5 w-5 shrink-0 text-accent-primary" />
							{:else}
								<Video class="h-5 w-5 shrink-0 text-accent-primary" />
							{/if}
							<div class="min-w-0">
								<p class="truncate text-sm text-slate-200" title={file.name}>{file.name}</p>
								<p class="text-xs text-slate-500">{formatSize(file.size)}</p>
							</div>
						</div>
						<div class="flex shrink-0 flex-wrap items-center gap-2">
							<button
								type="button"
								onclick={() => saveFile(file.kind)}
								class="inline-flex items-center gap-1.5 border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-slate-300 transition hover:text-accent-primary"
							>
								<Download class="h-3.5 w-3.5" /> Download
							</button>
							<button
								type="button"
								onclick={() => addToLibrary(file.kind)}
								disabled={adding[file.kind] || added[file.kind]}
								class="inline-flex items-center gap-1.5 bg-accent-primary px-3 py-2 text-xs font-medium text-slate-950 transition hover:opacity-90 disabled:opacity-60"
							>
								{#if added[file.kind]}
									<Check class="h-3.5 w-3.5" /> In media library
								{:else if adding[file.kind]}
									<RefreshCw class="h-3.5 w-3.5 animate-spin" /> Adding…
								{:else}
									<FolderPlus class="h-3.5 w-3.5" /> Add to media library
								{/if}
							</button>
						</div>
					</div>
				{/each}
				<p class="text-xs text-slate-600">Files stay on the server for about an hour.</p>
			{/if}
		</section>
	{/if}

	{#if health && toolsReady}
		<p class="mt-10 text-xs text-slate-600">
			yt-dlp {health.ytdlp.version} · ffmpeg {health.ffmpeg.version ?? 'ok'}
			{health.cookies ? '· cookies set' : ''}
			{health.proxy ? '· proxy set' : ''}
		</p>
	{/if}
</div>
