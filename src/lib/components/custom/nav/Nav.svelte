<!-- src/lib/components/custom/nav/Nav.svelte -->
<script lang="ts">
	import type { SupabaseClient } from '@supabase/supabase-js';
	import type { NavbarLink } from '$lib';
	import { page } from '$app/state';

	interface Props {
		data?: any;
		supabase?: SupabaseClient;
		variant?: 'site' | 'dashboard';
		navbarLinks?: NavbarLink[];
	}

	let {
		data,
		supabase,
		variant = 'site',
		navbarLinks = []
	}: Props = $props();

	let mobileMenuOpen = $state(false);

	// Close the mobile menu after any navigation (including Back/Forward)
	$effect(() => {
		page.url.pathname;
		mobileMenuOpen = false;
	});

	function onWindowKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') mobileMenuOpen = false;
	}

	// Static navigation links
	const staticLinks = [
		{ name: 'Blog', href: '/blog' },
		{ name: 'Games', href: '/games' },
		{ name: 'Web', href: '/web' },
		{ name: 'Art', href: '/art' },
		{ name: 'Contact', href: '/#contact' }
	];

	// Filter active database links for display
	let activeDbLinks = $derived(navbarLinks.filter((link) => link.is_active));

	// Check if current path matches link
	function isActive(href: string): boolean {
		const currentPath = page.url.pathname;
		if (href === '/') return currentPath === '/';
		return currentPath.startsWith(href);
	}

	// In the dashboard a bare "#section" link points at the home page
	function resolveHref(href: string): string {
		return variant === 'dashboard' && href.startsWith('#') ? `/${href}` : href;
	}

	function scrollToId(hash: string) {
		const el = document.querySelector(hash);
		if (!el) return;
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
	}

	// Links are real anchors, so the browser and SvelteKit handle navigation.
	// Only a link to a section of the page we are already on is handled here,
	// to scroll to it smoothly.
	function handleLinkClick(e: MouseEvent, href: string) {
		mobileMenuOpen = false;
		if (variant !== 'site') return;

		const hash = href.startsWith('#')
			? href
			: href.startsWith('/#') && page.url.pathname === '/'
				? href.substring(1)
				: '';
		if (!hash || !document.querySelector(hash)) return;

		e.preventDefault();
		scrollToId(hash);
	}
</script>

<svelte:window onkeydown={onWindowKeydown} />

{#if variant === 'site'}
	<a href="#main" class="skip-link">Skip to content</a>
{/if}

<nav class="navbar-glass sticky top-0 z-50" aria-label="Main">
	<div class="flex items-center justify-between px-4 py-1.5 sm:px-8">
		<!-- Logo (left) -->
		<a href="/" class="group flex shrink-0 items-center">
			<img src="/icon_p.webp" alt="Parallax & Pixel home" class="h-6 w-6" />
		</a>

		<!-- Desktop Navigation (right) -->
		<div class="hidden shrink-0 items-center gap-0.5 md:flex">
			<!-- Static Links -->
			{#each staticLinks as link (link.href)}
				<a
					href={resolveHref(link.href)}
					onclick={(e) => handleLinkClick(e, link.href)}
					aria-current={isActive(link.href) ? 'page' : undefined}
					class="nav-link px-2.5 py-1 text-xs transition-all {isActive(link.href) ? 'text-accent-primary' : ''}"
				>
					{link.name}
				</a>
			{/each}

			<!-- Database Links (if any) -->
			{#each activeDbLinks as link (link.id)}
				<a
					href={resolveHref(link.url)}
					onclick={(e) => handleLinkClick(e, link.url)}
					class="nav-link px-2.5 py-1 text-xs transition-all"
				>
					{link.name}
				</a>
			{/each}
		</div>

		<!-- Mobile Navigation -->
		<div class="flex flex-1 items-center justify-end md:hidden">
			<!-- Mobile Menu Button -->
			<button
				type="button"
				onclick={() => mobileMenuOpen = !mobileMenuOpen}
				class="-my-1.5 -mr-2 flex min-h-11 items-center px-3 text-sm text-slate-300 hover:text-accent-primary"
				aria-expanded={mobileMenuOpen}
				aria-controls="mobile-menu"
			>
				Menu
			</button>
		</div>
	</div>

	<!-- Mobile Menu -->
	{#if mobileMenuOpen}
		<div id="mobile-menu" class="border-t border-slate-700/50 bg-slate-900/90 px-2 py-2 md:hidden">
			<div class="flex flex-col gap-1">
				{#each staticLinks as link (link.href)}
					<a
						href={resolveHref(link.href)}
						onclick={(e) => handleLinkClick(e, link.href)}
						aria-current={isActive(link.href) ? 'page' : undefined}
						class="flex min-h-11 items-center rounded px-3 text-left text-sm text-slate-300 transition-colors hover:bg-slate-800 hover:text-accent-primary {isActive(link.href) ? 'text-accent-primary' : ''}"
					>
						{link.name}
					</a>
				{/each}

				{#each activeDbLinks as link (link.id)}
					<a
						href={resolveHref(link.url)}
						onclick={(e) => handleLinkClick(e, link.url)}
						class="flex min-h-11 items-center rounded px-3 text-left text-sm text-slate-300 transition-colors hover:bg-slate-800 hover:text-accent-primary"
					>
						{link.name}
					</a>
				{/each}
			</div>
		</div>
	{/if}
</nav>

<style>
	/* Skip link: off-screen until it receives keyboard focus */
	.skip-link {
		position: absolute;
		left: 0.5rem;
		top: 0.5rem;
		z-index: 100;
		transform: translateY(-200%);
		padding: 0.5rem 0.75rem;
		font-size: 0.875rem;
		color: #0f172a;
		background: var(--accent-primary);
	}

	.skip-link:focus {
		transform: translateY(0);
	}

	/* Navbar Glass Effect - Slate with frosted glass */
	.navbar-glass {
		background: rgba(15, 23, 42, 0.75); /* slate-900 with transparency */
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border-bottom: 1px solid rgba(51, 65, 85, 0.4); /* slate-700 */
		transition: all 200ms;
	}

	/* Nav Link Styles */
	.nav-link {
		color: #cbd5e1; /* slate-300 */
		position: relative;
	}

	.nav-link:hover {
		color: var(--accent-primary);
	}
</style>
