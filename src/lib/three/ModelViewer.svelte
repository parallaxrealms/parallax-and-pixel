<script lang="ts">
	/**
	 * ModelViewer — an interactive viewport for one 3D model (art portfolio).
	 *
	 * Unlike ModelScene (the config-driven hero backdrop) this is a plain
	 * "look at the model" viewer: black background, neutral studio lighting,
	 * drag to rotate, scroll or pinch to zoom. three.js is imported inside
	 * onMount, so none of it runs during SSR or ships before a model is opened.
	 *
	 * Mount it inside a {#key src} block: one instance shows one model and
	 * releases its WebGL context when it is destroyed.
	 */
	import { onMount } from 'svelte';

	interface Props {
		/** Path to the model (.glb / .gltf / .obj / .fbx). */
		src: string;
		/** Still image shown if the model cannot be displayed. */
		poster?: string;
		/** What the model is, for screen readers. */
		label: string;
		/**
		 * When set, a "Save thumbnail" button is shown that downloads the
		 * current view as <captureName>.webp — the poster for the art grid.
		 */
		captureName?: string;
		/**
		 * Reports how far the camera is from the model whenever that changes
		 * (scroll, pinch, or setDistance), with the nearest and farthest it
		 * can go — enough to drive a zoom slider.
		 */
		onDistance?: (distance: number, nearest: number, farthest: number) => void;
		class?: string;
	}

	let {
		src,
		poster,
		label,
		captureName,
		onDistance,
		class: className = ''
	}: Props = $props();

	let applyDistance: ((distance: number) => void) | null = null;

	/** Move the camera to this distance from the model, keeping its angle. */
	export function setDistance(distance: number) {
		applyDistance?.(distance);
	}

	// Set once the scene exists; draws a frame and hands back the picture
	let capture: (() => Promise<Blob | null>) | null = null;

	async function saveThumbnail() {
		const blob = await capture?.();
		if (!blob || !captureName) return;
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = `${captureName}.webp`;
		link.click();
		URL.revokeObjectURL(url);
	}

	let container = $state<HTMLDivElement>();
	let canvas = $state<HTMLCanvasElement>();
	let status = $state<'loading' | 'ready' | 'error'>('loading');

	onMount(() => {
		let destroyed = false;
		let cleanup = () => {};

		async function boot() {
			if (!container || !canvas) return;
			const el = container;

			const THREE = await import('three');
			const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
			const { RoomEnvironment } = await import(
				'three/examples/jsm/environments/RoomEnvironment.js'
			);
			const { loadModel } = await import('./loaders');
			if (destroyed) return;

			const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
			renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
			renderer.setClearColor(0x000000, 1);
			renderer.toneMapping = THREE.ACESFilmicToneMapping;

			const scene = new THREE.Scene();

			// Neutral studio lighting: soft reflections from a generated room,
			// plus one key light for shape.
			const pmrem = new THREE.PMREMGenerator(renderer);
			const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
			scene.environment = envTarget.texture;
			const key = new THREE.DirectionalLight(0xffffff, 1.5);
			key.position.set(3, 4, 5);
			scene.add(key);

			const FOV = 35;
			const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 100);

			const controls = new OrbitControls(camera, canvas);
			controls.enableDamping = true;
			controls.enablePan = false;
			controls.minDistance = 1.3;
			controls.maxDistance = 12;
			controls.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
			controls.autoRotateSpeed = 1.2;
			// Stop turning the model once the visitor takes over
			controls.addEventListener('start', () => (controls.autoRotate = false));

			let dirty = true;
			let framed = false;

			// loadModel() normalises every model to a bounding sphere of radius
			// 1, so the camera only has to fit a unit sphere in the narrower
			// direction of the viewport.
			function resize() {
				const w = Math.max(1, el.clientWidth);
				const h = Math.max(1, el.clientHeight);
				renderer.setSize(w, h, false);
				camera.aspect = w / h;
				camera.updateProjectionMatrix();
				if (!framed) {
					const vHalf = THREE.MathUtils.degToRad(FOV / 2);
					const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
					const distance = (1 / Math.sin(Math.min(vHalf, hHalf))) * 1.1;
					camera.position.set(distance * 0.45, distance * 0.25, distance * 0.86);
					controls.maxDistance = Math.max(12, distance * 2);
					controls.update();
				}
				dirty = true;
			}

			const ro = new ResizeObserver(resize);
			ro.observe(el);
			resize();

			let lastDistance = -1;
			function reportDistance() {
				const distance = camera.position.distanceTo(controls.target);
				if (Math.abs(distance - lastDistance) < 1e-3) return;
				lastDistance = distance;
				onDistance?.(distance, controls.minDistance, controls.maxDistance);
			}
			controls.addEventListener('change', reportDistance);

			applyDistance = (distance) => {
				const clamped = Math.min(controls.maxDistance, Math.max(controls.minDistance, distance));
				camera.position.sub(controls.target).setLength(clamped).add(controls.target);
				controls.autoRotate = false;
				controls.update();
				reportDistance();
				dirty = true;
			};

			let raf = 0;
			function frame() {
				raf = requestAnimationFrame(frame);
				// update() reports whether the camera moved (drag, damping, auto-rotate)
				const moved = controls.update();
				if (moved || dirty) {
					dirty = false;
					renderer.render(scene, camera);
				}
			}

			// The canvas only keeps its picture until the browser next paints,
			// so draw and read it back in the same step.
			capture = () => {
				renderer.render(scene, camera);
				return new Promise((resolve) => renderer.domElement.toBlob(resolve, 'image/webp', 0.92));
			};

			cleanup = () => {
				capture = null;
				applyDistance = null;
				cancelAnimationFrame(raf);
				ro.disconnect();
				controls.dispose();
				scene.traverse((obj) => {
					const mesh = obj as import('three').Mesh;
					if (!mesh.isMesh) return;
					mesh.geometry?.dispose();
					const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
					for (const material of materials) {
						if (!material) continue;
						for (const value of Object.values(material)) {
							if (value && (value as import('three').Texture).isTexture) {
								(value as import('three').Texture).dispose();
							}
						}
						material.dispose();
					}
				});
				envTarget.dispose();
				pmrem.dispose();
				renderer.dispose();
				// Hand the WebGL context back now; browsers only allow a few at once
				renderer.forceContextLoss();
			};

			const model = await loadModel(src);
			if (destroyed) return;
			scene.add(model);
			framed = true;
			dirty = true;
			status = 'ready';
			reportDistance();
			frame();
		}

		boot().catch((err) => {
			console.error('[ModelViewer] could not show model', src, err);
			if (!destroyed) status = 'error';
		});

		return () => {
			destroyed = true;
			cleanup();
		};
	});
</script>

<div bind:this={container} class="relative overflow-hidden bg-black {className}">
	{#if status === 'error'}
		{#if poster}
			<img src={poster} alt={label} class="absolute inset-0 h-full w-full object-contain" />
		{/if}
		<p class="absolute inset-x-0 bottom-0 bg-black/80 px-3 py-2 text-center text-xs text-slate-300">
			The 3D view could not be loaded on this device.
		</p>
	{:else}
		<canvas
			bind:this={canvas}
			class="absolute inset-0 block h-full w-full touch-none"
			aria-label="3D model: {label}. Drag to rotate, scroll or pinch to zoom."
		></canvas>

		{#if status === 'loading'}
			<p
				class="absolute inset-0 flex items-center justify-center text-xs tracking-[0.25em] text-slate-400 uppercase"
				role="status"
			>
				loading model…
			</p>
		{:else}
			<p
				class="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[10px] tracking-[0.2em] text-slate-500 uppercase"
				aria-hidden="true"
			>
				drag to rotate · scroll or pinch to zoom
			</p>
			{#if captureName}
				<button
					type="button"
					onclick={saveThumbnail}
					class="absolute top-3 left-3 border border-slate-600 bg-black/70 px-2 py-1 text-xs text-slate-200 hover:border-accent-secondary"
				>
					Save thumbnail
				</button>
			{/if}
		{/if}
	{/if}
</div>
