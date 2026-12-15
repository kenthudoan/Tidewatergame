import { GroundBounce } from '../materials/GroundBounce.js';

// The settings panel is built once, before the game boots, so the main menu can open exactly the
// same panel as the pause menu (one set of controls, one code path). AppUI reads the engine
// through `app`, so until there is an engine it gets this inert stand-in instead: every field
// AppUI touches exists and holds the value the real game would start with — the saved menu
// settings where they apply, the engine's own defaults otherwise (OceanFFT, ShoreWaves, Clouds,
// AirHaze, WakeSim, Breakers, Player, Engine). Nothing here reaches the renderer.
//
// When the game starts, main.js rebuilds the panel against the live app (ui.resetPanel) and
// replays whatever the player actually changed while in the menu (see replayMenuSettings).

export function createSettingsApp( ui ) {

	const m = ui.mainMenuSettings;
	const qs = typeof location !== 'undefined' ? new URLSearchParams( location.search ) : new URLSearchParams();
	const oldClouds = qs.has( 'oldClouds' );

	// AppUI seeds the GI slider from this singleton, so pre-set it to the saved value.
	GroundBounce.strength.value = m.bounce;

	const clouds = oldClouds
		? { coverage: { value: m.clouds }, cirrus: { value: m.cirrus } }
		: { coverage: { value: m.clouds } };

	return {
		fps: 0,
		cpuMs: 0,
		freeCam: false,
		// no sceneRenderer on purpose: the Performance tab reports "Not running" until the game boots
		settings: { exposure: 0.55 * Math.pow( 2, m.exposure ), renderScale: m.renderScale, sunAzimuth: m.sunAzimuth },
		camera: { fov: m.fov, updateProjectionMatrix() {} },
		player: { camMode: m.camMode },
		post: {
			params: {
				aoStrength: { value: m.ao },
				bloom: { value: m.bloom },
				vignette: { value: m.vignette },
				saturation: { value: m.saturation },
				contrast: { value: m.contrast },
				warmth: { value: m.warmth },
				grain: { value: m.grain },
				sharpen: { value: m.sharpen },
			},
			autoExposure: { enabled: { value: m.autoExposure ? 1 : 0 } },
			aaMode: m.aa > 0 ? 'taa' : 'none',
			taau: { jitterPhaseOverride: m.aa > 0 ? m.aa : 4 },
			motionBlur: { shutter: { value: m.motionBlur } },
			flare: { strength: { value: m.flare } },
		},
		shadows: { enabled: m.shadows },
		waterMaterial: { params: { ssr: { value: m.ssr ? 1 : 0 } } },
		caustics: qs.has( 'noCaustics' ) ? null : { strength: { value: m.caustics } },
		clouds: qs.has( 'noClouds' ) ? null : clouds,
		haze: qs.has( 'noHaze' ) ? null : { density: { value: m.haze }, shafts: { value: m.shafts } },
		airMotes: { intensity: { value: m.air } },
		breakers: { params: { spray: { value: m.spray }, sheet: { value: m.lip } } },
		wake: { amplitude: { value: m.wakeHeight }, foamGain: { value: m.wakeFoam } },
		fft: {
			local: { windSpeed: m.wind, windDirection: m.windDir, fetch: m.fetch },
			swell: { scale: m.swell },
			choppiness: { value: m.chop },
			foamBias: { value: 0.58 },
			foamDecay: { value: 0.35 },
			updateSpectrumUniforms() {},
		},
		shore: { amplitude: { value: m.surf }, period: { value: m.period }, gamma: { value: m.gamma }, curl: { value: m.curl } },
		audio: qs.has( 'noAudio' ) ? null : {
			volume: m.volume,
			muted: m.muted,
			setMasterVolume( v ) { this.volume = v; },
			setMuted( v ) { this.muted = v; },
		},
		setRenderScale( v ) { this.settings.renderScale = v; },
		setAudioMuted( v ) { if ( this.audio ) this.audio.muted = v; },
		setFreeCam() {},
	};

}
