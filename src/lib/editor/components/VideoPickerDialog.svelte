<script lang="ts">
	import type { SupabaseClient, User } from '@supabase/supabase-js';
	import { Upload, Search, X, Loader2, Video as VideoIcon } from 'lucide-svelte';

	// Picks (or uploads) a video from the media library. The shared MediaPicker
	// from pxp-components only lists images, so videos get their own dialog.

	interface Props {
		open: boolean;
		onSelect: (url: string) => void;
		supabase: SupabaseClient;
		user: User;
		siteId: string;
		mediaTable?: string;
		mediaBucket?: string;
	}

	let {
		open = $bindable(false),
		onSelect,
		supabase,
		user,
		siteId,
		mediaTable = 'media_assets',
		mediaBucket = 'media_library'
	}: Props = $props();

	interface VideoAsset {
		id: string;
		path: string;
		url: string;
		size: number;
		created_at: string;
	}

	const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov', 'm4v'];

	let assets = $state<VideoAsset[]>([]);
	let isLoading = $state(false);
	let isUploading = $state(false);
	let error = $state<string | null>(null);
	let search = $state('');

	let filteredAssets = $derived(
		search.trim()
			? assets.filter((a) => a.path.toLowerCase().includes(search.trim().toLowerCase()))
			: assets
	);

	// Load the list each time the dialog opens
	$effect(() => {
		if (open) loadAssets();
	});

	async function loadAssets() {
		isLoading = true;
		error = null;
		try {
			// No site/user filter: videos uploaded from the dashboard Media Library
			// tab are stored without a site id and must show up here too.
			const { data, error: queryError } = await supabase
				.from(mediaTable)
				.select('id, path, url, size, created_at')
				.eq('type', 'video')
				.order('created_at', { ascending: false })
				.limit(60);
			if (queryError) throw queryError;
			assets = (data as VideoAsset[]) ?? [];
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to load videos';
		} finally {
			isLoading = false;
		}
	}

	async function handleUpload(event: Event) {
		const input = event.target as HTMLInputElement;
		const files = input.files;
		if (!files || files.length === 0) return;

		isUploading = true;
		error = null;
		try {
			for (const file of Array.from(files)) {
				const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
				if (!VIDEO_EXTENSIONS.includes(ext)) {
					throw new Error(`"${file.name}" is not a video (${VIDEO_EXTENSIONS.join(', ')})`);
				}

				// Same folder layout as the image picker: <site>/<user>/<time>-<name>
				const filePath = `${siteId}/${user.id}/${Date.now()}-${file.name}`;
				const { error: uploadError } = await supabase.storage
					.from(mediaBucket)
					.upload(filePath, file, { upsert: true });
				if (uploadError) throw uploadError;

				const { data: urlData } = supabase.storage.from(mediaBucket).getPublicUrl(filePath);

				const { error: insertError } = await supabase.from(mediaTable).upsert(
					{
						bucket: mediaBucket,
						path: filePath,
						url: urlData.publicUrl,
						type: 'video',
						size: file.size,
						content_type: file.type || null,
						uploaded_by: user.id,
						site_id: siteId,
						metadata: {}
					},
					{ onConflict: 'path' }
				);
				if (insertError) throw insertError;
			}
			await loadAssets();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Upload failed';
		} finally {
			isUploading = false;
			input.value = '';
		}
	}

	function choose(url: string) {
		onSelect(url);
		open = false;
	}

	function fileName(path: string): string {
		return path.split('/').pop() ?? path;
	}

	function formatSize(bytes: number): string {
		if (!bytes) return '';
		return bytes >= 1024 * 1024
			? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
			: `${Math.max(1, Math.round(bytes / 1024))} KB`;
	}

	function onBackdropClick(e: MouseEvent) {
		if (e.target === e.currentTarget) open = false;
	}
</script>

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm"
		onclick={onBackdropClick}
	>
		<div
			class="flex w-full max-w-5xl flex-col rounded border border-slate-700 bg-slate-900 p-4 shadow-2xl"
			style="max-height: 80vh;"
		>
			<div class="mb-3 flex items-center gap-3">
				<h3 class="font-terminal text-sm font-semibold text-slate-200">Browse Videos</h3>

				<div class="relative ml-auto w-56">
					<Search class="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
					<input
						type="text"
						bind:value={search}
						placeholder="Search..."
						class="w-full border border-slate-600 bg-slate-800 py-1 pl-7 pr-2 font-terminal text-xs text-slate-200"
					/>
				</div>

				<label
					class="flex cursor-pointer items-center gap-1.5 border border-slate-600 bg-slate-800 px-2 py-1 font-terminal text-xs text-slate-200 transition-colors hover:text-white"
					class:opacity-50={isUploading}
				>
					{#if isUploading}
						<Loader2 class="h-3.5 w-3.5 animate-spin" /> Uploading...
					{:else}
						<Upload class="h-3.5 w-3.5" /> Upload video
					{/if}
					<input
						type="file"
						accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
						multiple
						class="hidden"
						disabled={isUploading}
						onchange={handleUpload}
					/>
				</label>

				<button
					type="button"
					class="flex h-7 w-7 items-center justify-center border border-slate-600 bg-slate-800 text-slate-300 transition-colors hover:text-white"
					onclick={() => (open = false)}
					title="Close"
				>
					<X class="h-3.5 w-3.5" />
				</button>
			</div>

			{#if error}
				<p class="mb-3 border border-red-500/40 bg-red-500/10 px-3 py-2 font-terminal text-xs text-red-400">
					{error}
				</p>
			{/if}

			<div class="min-h-48 flex-1 overflow-y-auto">
				{#if isLoading}
					<div class="flex h-48 items-center justify-center text-slate-400">
						<Loader2 class="h-5 w-5 animate-spin" />
					</div>
				{:else if filteredAssets.length === 0}
					<div class="flex h-48 flex-col items-center justify-center gap-2 text-slate-500">
						<VideoIcon class="h-8 w-8" />
						<p class="font-terminal text-xs">
							{assets.length === 0 ? 'No videos in the media library yet' : 'No videos match the search'}
						</p>
					</div>
				{:else}
					<div class="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
						{#each filteredAssets as asset (asset.id)}
							<button
								type="button"
								class="group flex flex-col border border-slate-700 bg-slate-950 text-left transition-colors hover:border-accent-primary"
								onclick={() => choose(asset.url)}
								title="Insert {fileName(asset.path)}"
							>
								<!-- svelte-ignore a11y_media_has_caption -->
								<video
									src={asset.url}
									preload="metadata"
									muted
									playsinline
									class="aspect-video w-full bg-black object-contain"
									style="image-rendering: pixelated;"
								></video>
								<span class="truncate px-2 pt-1.5 font-terminal text-[11px] text-slate-300">
									{fileName(asset.path)}
								</span>
								<span class="px-2 pb-1.5 font-terminal text-[10px] text-slate-500">
									{formatSize(asset.size)}
								</span>
							</button>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	</div>
{/if}
