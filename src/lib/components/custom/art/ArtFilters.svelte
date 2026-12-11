<script lang="ts">
	import { ART_CATEGORIES, type ArtCategory } from '$lib/data/artworks';

	interface Props {
		/** Kinds currently switched on. Empty means "show everything". */
		selected: ArtCategory[];
		counts: Record<ArtCategory, number>;
		shown: number;
		total: number;
	}

	let { selected = $bindable([]), counts, shown, total }: Props = $props();

	function toggle(id: ArtCategory) {
		selected = selected.includes(id) ? selected.filter((c) => c !== id) : [...selected, id];
	}
</script>

<div class="flex flex-wrap items-center gap-2" role="group" aria-label="Filter artwork by kind">
	{#each ART_CATEGORIES as category (category.id)}
		{@const on = selected.includes(category.id)}
		<button
			type="button"
			aria-pressed={on}
			disabled={counts[category.id] === 0}
			onclick={() => toggle(category.id)}
			class="border px-3 py-1.5 text-xs tracking-[0.15em] uppercase [@media(pointer:coarse)]:min-h-11 transition-colors disabled:cursor-not-allowed disabled:opacity-40 {on
				? 'border-accent-secondary bg-accent-secondary/20 text-slate-100'
				: 'border-slate-700 text-slate-300 hover:border-accent-secondary hover:text-slate-100'}"
		>
			{category.label}
			<span class="ml-1 text-slate-400">{counts[category.id]}</span>
		</button>
	{/each}

	{#if selected.length > 0}
		<button
			type="button"
			onclick={() => (selected = [])}
			class="px-2 py-1.5 text-xs text-slate-400 underline-offset-4 hover:text-slate-100 hover:underline"
		>
			Show all
		</button>
	{/if}

	<p
		class="w-full text-xs tracking-[0.25em] text-slate-500 uppercase sm:ml-auto sm:w-auto"
		aria-live="polite"
	>
		showing {shown} of {total}
	</p>
</div>
