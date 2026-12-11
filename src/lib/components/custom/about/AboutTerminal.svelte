<!--
  Variant 1: Terminal Dossier
  Single-column centered, CRT aesthetic
-->
<script lang="ts">
	import { skills, bio, identity, avatarSrc } from './aboutData';
</script>

<section
	class="terminal-section relative min-h-dvh overflow-hidden bg-black"
>
	<!-- Radial vignette -->
	<div aria-hidden="true" class="vignette"></div>

	<div
		class="relative z-10 mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center px-4 py-16 sm:px-6 md:py-24"
	>
		<!-- CRT frame -->
		<div class="crt-frame w-full border border-cyan-800/40 p-5 sm:p-8 md:p-12">
			<!-- Avatar -->
			<div class="mb-8 flex justify-center">
				<div class="avatar-ring h-32 w-32 overflow-hidden rounded-full">
					<img
						src={avatarSrc}
						alt="Portrait of Parallax"
						loading="lazy"
						width="128"
						height="128"
						class="h-full w-full object-cover"
					/>
				</div>
			</div>

			<!-- Prompt -->
			<div class="mb-6 font-terminal text-sm term-green">
				<span class="text-slate-500">parallax@dev:~$</span> cat about_me.txt<span
					class="cursor-blink"
				>
					_
				</span>
			</div>

			<!-- Heading -->
			<h2
				class="mb-8 text-center font-terminal text-3xl font-bold term-green md:text-4xl"
			>
				About Me
			</h2>

			<!-- Identity -->
			<div class="mb-8">
				<div class="mb-2 font-terminal text-sm text-slate-500">parallax@dev:~$ whoami</div>
				<dl class="space-y-1 pl-4 font-terminal text-sm">
					{#each identity as row (row.label)}
						<div class="flex flex-wrap gap-x-6 gap-y-1">
							<dt class="text-slate-500">{row.label}:</dt>
							<dd class="flex flex-wrap gap-x-6 gap-y-1 term-green-dim">
								{#each row.values as value (value)}
									<span>{value}</span>
								{/each}
							</dd>
						</div>
					{/each}
				</dl>
			</div>

			<!-- Bio as terminal output -->
			<div
				class="mb-8 space-y-4 font-terminal text-base leading-relaxed text-slate-300"
			>
				<p>
					<span class="text-slate-500">&gt;</span>
					{bio.paragraph1Before}<a
						href={bio.paragraph1LinkHref}
						class="font-terminal text-slate-400 transition-colors hover:text-accent-highlight"
					>
						{bio.paragraph1LinkText}
					</a>{bio.paragraph1After}
				</p>
				<p>
					<span class="text-slate-500">&gt;</span>
					{bio.paragraph2}
				</p>
			</div>

			<!-- Divider -->
			<div class="divider-line mb-8"></div>

			<!-- Skills as directory listings -->
			<div class="space-y-6">
				{#each skills as skill (skill.category)}
					<div>
						<div class="mb-2 font-terminal text-sm text-slate-500">
							parallax@dev:~$ ls skills/{skill.category
								.toLowerCase()
								.replace(/\s+&\s+/g, '-')
								.replace(/\s+/g, '-')}/
						</div>
						<div
							class="flex flex-wrap gap-x-6 gap-y-1 pl-4 font-terminal text-sm term-green-dim"
						>
							{#each skill.items as item (item)}
								<span>{item}</span>
							{/each}
						</div>
					</div>
				{/each}
			</div>

			<!-- Footer prompt -->
			<div class="mt-8 font-terminal text-sm text-slate-500">
				parallax@dev:~$ <span class="cursor-blink term-green">_</span>
			</div>
		</div>
	</div>
</section>

<style>
	@reference "../../../../app.css";

	.term-green {
		color: #9bffcb;
	}

	.term-green-dim {
		color: rgba(155, 255, 203, 0.75);
	}

	.vignette {
		position: absolute;
		inset: 0;
		background: radial-gradient(
			ellipse at center,
			transparent 40%,
			rgba(0, 0, 0, 0.7) 100%
		);
		pointer-events: none;
	}

	.crt-frame {
		position: relative;
		z-index: 10;
		background: rgb(5, 15, 12);
		box-shadow:
			inset 0 0 60px rgba(155, 255, 203, 0.04),
			0 0 30px rgba(155, 255, 203, 0.05);
	}

	.avatar-ring {
		border: 2px solid rgba(155, 255, 203, 0.4);
		box-shadow: 0 0 20px rgba(155, 255, 203, 0.2);
	}

	.divider-line {
		height: 1px;
		background: linear-gradient(
			to right,
			transparent,
			rgba(155, 255, 203, 0.4),
			transparent
		);
	}

	.cursor-blink {
		animation: blink 1s step-end infinite;
	}

	@keyframes blink {
		50% {
			opacity: 0;
		}
	}
</style>
