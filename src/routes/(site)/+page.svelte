<script lang="ts">
	import type { Page } from '$lib';
	import { SEO } from '@parallaxrealms/pxp-components';
	import JsonLd from '$lib/components/custom/seo/JsonLd.svelte';
	import Nav from '$lib/components/custom/nav/Nav.svelte';
	import Footer from '$lib/components/snippets/Footer.svelte';
	import ProjectCard from '$lib/components/custom/ProjectCard.svelte';
	import ArtGrid from '$lib/components/custom/art/ArtGrid.svelte';
	import { getFeaturedArtworks } from '$lib/data/artworkCatalog';
	import GradientText from '$lib/components/custom/effect/GradientText.svelte';
	import GlitchText from '$lib/components/custom/effect/GlitchText.svelte';
	import AboutTerminal from '$lib/components/custom/about/AboutTerminal.svelte';
	import Orb from '$lib/components/custom/effect/Orb.svelte';
	import ModelScene from '$lib/three/ModelScene.svelte';
	import { HERO_SCENE_CONFIG } from '$lib/three/heroConfig';
	import { getFeaturedProjects } from '$lib/data/projects';
	import { Label } from '$lib/components/shadcn/ui/label';
	import { Input } from '$lib/components/shadcn/ui/input';
	import { Textarea } from '$lib/components/shadcn/ui/textarea';
	import { Button } from '$lib/components/shadcn/ui/button';
	import {
		validateContact,
		CONTACT_LIMITS,
		type ContactErrors
	} from '@parallaxrealms/pxp-utils/contact-validate';
	// No icons - text-only design

	let { data } = $props();
	let supabase = $derived.by(() => data.supabase);

	// Get featured projects
	const featuredWebProjects = getFeaturedProjects('web', 3);
	const featuredGameProjects = getFeaturedProjects('game', 3);
	const featuredArtworks = getFeaturedArtworks(8);

	// Get latest blog posts (already filtered and sorted by server)
	let latestPosts = $derived((data.pages || []).slice(0, 3) as Page[]);

	// Contact form state
	let contactForm = $state({ name: '', email: '', message: '' });
	let formStatus = $state<'idle' | 'sending' | 'success' | 'error'>('idle');
	let formMessage = $state('');

	// Keep a half-written message when the visitor navigates away and comes back
	export const snapshot = {
		capture: () => $state.snapshot(contactForm),
		restore: (value: { name: string; email: string; message: string }) => {
			contactForm = value;
		}
	};

	// Hidden field people never see; a value here means a bot filled the form
	let honeypot = $state('');
	let fieldErrors = $state<ContactErrors>({});

	function showError(message: string, errors: ContactErrors = {}) {
		formStatus = 'error';
		formMessage = message;
		fieldErrors = errors;
		const firstInvalid = (['name', 'email', 'message'] as const).find((field) => errors[field]);
		if (firstInvalid) document.getElementById(firstInvalid)?.focus();
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();

		// Same rules the server applies
		const checked = validateContact(contactForm);
		if (!checked.ok) {
			showError('Please fix the highlighted fields.', checked.errors);
			return;
		}

		formStatus = 'sending';
		fieldErrors = {};

		try {
			const response = await fetch('/api/contact', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ...checked.values, honeypot, stamp: data.contactStamp }),
			});

			if (response.ok) {
				formStatus = 'success';
				formMessage = "Thanks for reaching out! I'll get back to you soon.";
				contactForm = { name: '', email: '', message: '' };
				return;
			}

			const body = await response.json().catch(() => ({}));
			if (body.errors) {
				showError('Please fix the highlighted fields.', body.errors);
			} else if (response.status === 429) {
				showError('Too many messages for now. Please try again in a few minutes.');
			} else if (body.reason === 'too_fast') {
				showError('That was quick. Please wait a moment and send again.');
			} else if (body.reason === 'expired' || body.reason === 'bad_stamp') {
				showError('This form has expired. Reload the page and send again; your message will be kept.');
			} else {
				showError('Something went wrong. Please try again.');
			}
		} catch {
			showError('Something went wrong. Please try again.');
		}
	}

	function formatDate(dateString: string): string {
		const date = new Date(dateString);
		return date.toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric',
		});
	}
</script>

<SEO
	twitterHandle=""
	title="Parallax&Pixel | Web & Game Development"
	description="Portfolio showcasing web development and game design projects. Building digital experiences with code and creativity."
	siteName="Parallax&Pixel"
	siteUrl="https://www.parallaxandpixel.com"
	author="Parallax"
	ogImage="/preview/self_circle.webp"
/>

<JsonLd
	data={{
		'@type': 'Person',
		name: 'Parallax',
		url: 'https://www.parallaxandpixel.com',
		image: 'https://www.parallaxandpixel.com/preview/self_circle.webp',
		jobTitle: 'Web & Game Developer',
		sameAs: ['https://github.com/parallaxrealms', 'https://parallaxpixels.itch.io/']
	}}
/>

<Nav {supabase} {data} variant="site" navbarLinks={data.navbarLinks} />

<main id="main" tabindex="-1" class="focus:outline-none">
<!-- SECTION 1: Hero -->
<section id="home" class="relative min-h-dvh overflow-hidden bg-black">
	<!-- Animated gradient background -->
	<div
		aria-hidden="true"
		class="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(0,165,207,0.15),transparent_50%),radial-gradient(ellipse_at_bottom_right,rgba(159,255,203,0.1),transparent_50%),radial-gradient(ellipse_at_bottom_left,rgba(37,161,142,0.1),transparent_50%)]"
	></div>

	<!-- Orb (fresnel globe) - behind the lab scene, in front of the gradient bg -->
	<div aria-hidden="true" class="absolute inset-x-0 -top-[50%] z-[5] flex justify-center">
		<Orb
			color={[0.05, 0.08, 0.12]}
			glowColor={[0, 0.45, 0.55]}
			class="min-w-[1200px] w-full"
		/>
	</div>

	<!-- Hero overlay (tint, vignette, scanlines - tuned in /lab via
	     HERO_SCENE_CONFIG.overlay), layered over the globe. The three.js model
	     is switched off for now: remove `overlayOnly` to bring it back. -->
	<div aria-hidden="true" class="pointer-events-none absolute inset-0 z-[6]">
		<ModelScene config={HERO_SCENE_CONFIG} overlayOnly />
	</div>

	<div class="relative z-10 flex min-h-dvh items-center px-5 py-16 sm:px-6">
		<div class="mx-auto w-full max-w-6xl">
			<!-- Title - Full Width -->
			<div class="mb-12 text-center">
				<h1 class="font-display mb-6 text-5xl tracking-wide md:text-7xl">
					<span class="text-accent-primary">Parallax</span>
					<span class="text-slate-50">&</span>
					<span class="text-accent-highlight">Pixel</span>
				</h1>

				<GlitchText
					text="Welcome to my corner of the web. I like to build immersive experiences through code, design, and a little bit of chaos."
					tag="p"
					proximityMode={true}
					proximityRadius={30}
					proximityBoost={25}
					class="mx-auto max-w-2xl text-lg leading-relaxed font-semibold tracking-wider text-white [text-shadow:0_2px_6px_rgba(0,0,0,0.5)] md:text-xl"
				/>
			</div>

			<!-- Two Column: CTA & Latest Posts -->
			<div class="mt-12 grid items-start gap-8 md:grid-cols-2">
				<!-- Left: CTA -->
				<div class="flex flex-wrap justify-center gap-4 md:mt-32 md:justify-start">
					<Button
						href="#projects"
						class="bg-accent-primary hover:bg-accent-primary/80 text-slate-900"
					>
						View Work
					</Button>
					<Button
						href="#contact"
						variant="outline"
						class="border-slate-600 text-slate-300 hover:border-accent-highlight hover:text-accent-highlight"
					>
						Get in Touch
					</Button>
				</div>

				<!-- Right: Latest Posts -->
				<div
					class="border border-slate-800 bg-slate-900/50 p-6 backdrop-blur-sm"
				>
					<div class="mb-4 flex items-center justify-between">
						<h2 class="text-sm font-semibold text-accent-primary">
							Latest Posts
						</h2>
						<a
							href="/blog"
							class="text-xs text-slate-400 transition-colors hover:text-accent-primary"
						>
							View All
						</a>
					</div>

					{#if latestPosts.length > 0}
						<div class="space-y-3">
							{#each latestPosts as post (post.id)}
								<a
									href="/blog/{post.slug}"
									class="group block border-b border-slate-800 pb-3 last:border-0 last:pb-0"
								>
									<h3
										class="text-sm font-medium text-slate-200 transition-colors group-hover:text-accent-primary"
									>
										{post.title}
									</h3>
									<span class="text-xs text-slate-400">
										{formatDate(post.created_at)}
									</span>
								</a>
							{/each}
						</div>
					{:else}
						<p class="text-sm text-slate-400">
							Blog posts coming soon!
						</p>
					{/if}
				</div>
			</div>
		</div>
	</div>
</section>

<!-- SECTION 2: About -->
<div id="about">
	<AboutTerminal />
</div>

<!-- SECTION 3: Game Projects -->
<section id="projects" class="bg-black py-16 md:py-24">
	<div class="mx-auto w-full max-w-screen-2xl px-5 sm:px-8">
		<div class="mb-12 flex items-center justify-between">
			<h2 class="text-4xl text-slate-100 md:text-5xl">
				<span class="font-rubik text-accent-highlight">Game</span>
				<span class="font-fade">Projects</span>
			</h2>
			<a
				href="/games"
				class="flex items-center gap-2 text-sm text-slate-300 transition-colors hover:text-accent-highlight"
			>
				View All
			</a>
		</div>

		<div class="grid gap-6 md:grid-cols-3">
			{#each featuredGameProjects as project (project.id)}
				<ProjectCard {project} variant="compact" />
			{/each}
		</div>
	</div>
</section>

<!-- SECTION 4: Web Projects -->
<section class="border-y border-slate-800 bg-slate-900/50 py-16 md:py-24">
	<div class="mx-auto w-full max-w-screen-2xl px-5 sm:px-8">
		<div class="mb-12 flex items-center justify-between">
			<h2 class="text-4xl text-slate-100 md:text-5xl">
				<span class="font-rubik text-accent-primary">Web</span>
				<span class="font-fade">Projects</span>
			</h2>
			<a
				href="/web"
				class="flex items-center gap-2 text-sm text-slate-300 transition-colors hover:text-accent-primary"
			>
				View All
			</a>
		</div>

		<div class="grid gap-6 md:grid-cols-3">
			{#each featuredWebProjects as project (project.id)}
				<ProjectCard {project} variant="compact" />
			{/each}
		</div>
	</div>
</section>

<!-- SECTION 5: Art (hidden until there is featured artwork) -->
{#if featuredArtworks.length > 0}
	<section class="bg-black py-16 md:py-24">
		<div class="mx-auto w-full max-w-screen-2xl px-5 sm:px-8">
			<div class="mb-12 flex items-center justify-between">
				<h2 class="text-4xl text-slate-100 md:text-5xl">
					<span class="font-rubik text-accent-secondary">Art</span>
					<span class="font-fade">work</span>
				</h2>
				<a
					href="/art"
					class="flex items-center gap-2 text-sm text-slate-300 transition-colors hover:text-accent-secondary"
				>
					View All
				</a>
			</div>

			<ArtGrid artworks={featuredArtworks} hrefFor={(artwork) => `/art?piece=${artwork.slug}`} />
		</div>
	</section>
{/if}

<!-- SECTION 6: Contact -->
<section id="contact" class="bg-black py-16 md:py-24">
	<div class="mx-auto max-w-2xl px-6">
		<div class="mb-12 text-center">
			<h2 class="text-4xl text-slate-100 md:text-5xl">
				<span class="font-rubik text-accent-primary">Get In</span>
				<span class="font-fade">Touch</span>
			</h2>
		</div>

		<form
			onsubmit={handleSubmit}
			class="border border-slate-800 bg-slate-900 p-8"
		>
			<!-- Status Message: the live region stays in the page so screen
			     readers announce the result when it appears -->
			<div role="status" aria-live="polite">
				{#if formStatus === 'success' || formStatus === 'error'}
					<div
						class="mb-6 p-4 text-center text-sm {formStatus ===
						'success'
							? 'bg-accent-primary/10 text-accent-primary'
							: 'bg-red-500/10 text-red-500'}"
					>
						{formMessage}
					</div>
				{/if}
			</div>

			<!-- Honeypot: off-screen and skipped by keyboard and screen readers -->
			<div class="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
				<label for="website">Website</label>
				<input
					id="website"
					name="website"
					type="text"
					tabindex="-1"
					autocomplete="off"
					bind:value={honeypot}
				/>
			</div>

			<div class="space-y-6">
				<div>
					<Label for="name" class="text-slate-300">Name</Label>
					<Input
						id="name"
						type="text"
						bind:value={contactForm.name}
						required
						maxlength={CONTACT_LIMITS.nameMax}
						autocomplete="name"
						aria-invalid={fieldErrors.name ? 'true' : undefined}
						aria-describedby={fieldErrors.name ? 'name-error' : undefined}
						class="mt-1"
						placeholder="Your name"
					/>
					{#if fieldErrors.name}
						<p id="name-error" class="mt-1 text-sm text-red-500">{fieldErrors.name}</p>
					{/if}
				</div>

				<div>
					<Label for="email" class="text-slate-300">Email</Label>
					<Input
						id="email"
						type="email"
						bind:value={contactForm.email}
						required
						maxlength={CONTACT_LIMITS.emailMax}
						autocomplete="email"
						aria-invalid={fieldErrors.email ? 'true' : undefined}
						aria-describedby={fieldErrors.email ? 'email-error' : undefined}
						class="mt-1"
						placeholder="your@email.com"
					/>
					{#if fieldErrors.email}
						<p id="email-error" class="mt-1 text-sm text-red-500">{fieldErrors.email}</p>
					{/if}
				</div>

				<div>
					<Label for="message" class="text-slate-300"
						>Message</Label
					>
					<Textarea
						id="message"
						bind:value={contactForm.message}
						required
						maxlength={CONTACT_LIMITS.messageMax}
						aria-invalid={fieldErrors.message ? 'true' : undefined}
						aria-describedby={fieldErrors.message ? 'message-error' : undefined}
						rows={5}
						class="mt-1 resize-none"
						placeholder="Tell me about your project..."
					/>
					{#if fieldErrors.message}
						<p id="message-error" class="mt-1 text-sm text-red-500">{fieldErrors.message}</p>
					{/if}
				</div>

				<Button
					type="submit"
					disabled={formStatus === 'sending'}
					class="w-full bg-accent-primary text-slate-900 hover:bg-accent-primary/80"
				>
					{#if formStatus === 'sending'}
						Sending...
					{:else}
						Send Message
					{/if}
				</Button>
			</div>
		</form>

		<!-- Social Links -->
		<div class="mt-8 flex flex-wrap justify-center gap-4">
			<a
				href="https://github.com/parallaxrealms"
				target="_blank"
				rel="noopener noreferrer"
				class="border border-slate-700 px-4 py-2 text-sm text-slate-400 transition-colors hover:border-accent-primary hover:text-accent-primary"
			>
				GitHub
			</a>
			<a
				href="https://parallaxpixels.itch.io/"
				target="_blank"
				rel="noopener noreferrer"
				class="border border-slate-700 px-4 py-2 text-sm text-slate-400 transition-colors hover:border-accent-secondary hover:text-accent-secondary"
			>
				Itch.io
			</a>
		</div>
	</div>
</section>

</main>

<!-- SECTION 7: Footer -->
<Footer />
