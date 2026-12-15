import * as THREE from '../engine/index.js';
import { UI } from './UI.js';
import { G } from '../core/Globals.js';
import { GroundBounce } from '../materials/GroundBounce.js';
import { BIND_DEFS, resetBinds } from '../core/Keybinds.js';

// Binds the Tidewater UI (panel + HUD) to the running app.
const SEA = {
	Calm: { wind: 3.5, fetch: 40, chop: 0.75, swell: 0.28, surf: 0.18, period: 11, whitecaps: 0.2 },
	Breezy: { wind: 7, fetch: 120, chop: 0.9, swell: 0.48, surf: 0.34, period: 9, whitecaps: 0.5 },
	Choppy: { wind: 12, fetch: 300, chop: 1.05, swell: 0.68, surf: 0.56, period: 8.5, whitecaps: 0.75 },
	Storm: { wind: 20, fetch: 900, chop: 1.2, swell: 1.0, surf: 0.9, period: 12, whitecaps: 1 },
};

export class AppUI {

	constructor( app, ui = new UI() ) {

		this.app = app;
		this.ui = ui;
		const fft = app.fft;
		const shore = app.shore;

		const m = ui.mainMenuSettings || {};
		// ---- plain values the controls bind to; onChange pushes them into the simulation
		const s = this.s = {
			wind: fft.local.windSpeed,
			windDir: fft.local.windDirection,
			fetch: fft.local.fetch,
			chop: fft.choppiness.value,
			swell: fft.swell.scale,
			whitecaps: m.whitecaps ?? 0.5,
			clarity: m.clarity ?? 1,
			surf: shore.amplitude.value,
			period: shore.period.value,
			gamma: shore.gamma.value,
			curl: shore.curl.value,
			caustics: app.caustics ? app.caustics.strength.value : 1,
			clouds: app.clouds ? app.clouds.coverage.value : 0.49,
			cirrus: app.clouds && app.clouds.cirrus ? app.clouds.cirrus.value : 0.5,
			exposure: Math.log2( app.settings.exposure / 0.55 ),
			fov: app.camera.fov,
			camMode: app.player.camMode,
			ao: app.post.params.aoStrength.value,
			autoExposure: app.post.autoExposure.enabled.value > 0,
			bloom: app.post.params.bloom.value,
			flare: app.post.flare ? app.post.flare.strength.value : 1,
			vignette: app.post.params.vignette.value,
			saturation: app.post.params.saturation.value,
			contrast: app.post.params.contrast.value,
			warmth: app.post.params.warmth.value,
			grain: app.post.params.grain.value,
			renderScale: app.settings.renderScale,
			shadows: app.shadows.enabled,
			masterVolume: app.audio ? app.audio.volume : 0.8,
			muted: app.audio ? app.audio.muted : false,
			sensitivity: app.settings.sensitivity ?? 1,
		};

		const save = ( key, value ) => ui.updateMainMenuSetting( key, value );

		const spectrum = () => {

			fft.local.windSpeed = s.wind;
			fft.local.windDirection = s.windDir;
			fft.local.fetch = s.fetch;
			fft.swell.scale = s.swell;
			fft.updateSpectrumUniforms();
			const a = THREE.MathUtils.degToRad( s.windDir );
			G.windDir.value.set( Math.cos( a ), Math.sin( a ) );
			G.windSpeed.value = s.wind;

		};

		const whitecaps = () => {

			// more whitecaps: foam starts at less compression (and more of it in fresh wind), lasts longer.
			// Only crests near breaking (strong compression) foam: a laxer threshold paints every crest line
			// with a white streak, which real open water at these wind speeds doesn't have.
			fft.foamBias.value = 0.5 + 0.16 * s.whitecaps + 0.01 * THREE.MathUtils.clamp( s.wind - 7, - 5, 12 );
			fft.foamDecay.value = 0.6 - 0.35 * s.whitecaps;

		};

		const clarity = () => {

			// scale absorption/scattering around the tropical defaults (synced with Frame.js)
			const k = 1 / Math.max( 0.2, s.clarity );
			G.waterAbsorption.value.set( 0.3, 0.055, 0.024 ).multiplyScalar( 0.6 + 0.4 * k );
			G.waterScattering.value.set( 0.014, 0.022, 0.03 ).multiplyScalar( k * k );

		};

		if ( m.wind !== undefined ) spectrum();
		if ( m.whitecaps !== undefined ) whitecaps();
		if ( m.clarity !== undefined ) clarity();

		const audioTab = ui.addTab( 'audio', 'Audio', 'audio' );
		const sound = audioTab.addFolder( 'Audio', { icon: 'audio' } );
		if ( app.audio ) {

			sound.addSlider( { label: 'Master volume', object: s, key: 'masterVolume', min: 0, max: 1, step: 0.01, format: ( v ) => `${ Math.round( v * 100 ) }%`, onChange: ( v ) => {

				app.audio.setMasterVolume( v );
				ui.updateMainMenuSetting( 'volume', v );

			} } );
			sound.addToggle( { label: 'Mute audio', object: s, key: 'muted', onChange: ( v ) => {

				app.setAudioMuted( v );
				ui.updateMainMenuSetting( 'muted', v );

			} } );

		} else sound.addInfo( { label: 'Audio', get: () => 'Unavailable' } );

		const graphicsTab = ui.addTab( 'graphics', 'Graphics', 'monitor' );

		// ---- preset, at the top of Graphics: one pick that tunes the cost knobs together
		s.preset = 'high';
		s.renderDistance = app.engine?.meshRenderer?.renderDistance ?? 0;
		const PRESETS = {
			low: { renderScale: 0.5, shadows: false, ao: 0.4, bloom: 0, ssr: false, aa: 0, renderDistance: 350, caustics: 0, motionBlur: 0 },
			medium: { renderScale: 0.75, shadows: true, ao: 0.8, bloom: 0.05, ssr: true, aa: 4, renderDistance: 700, caustics: 1, motionBlur: 0.2 },
			high: { renderScale: 1, shadows: true, ao: 1, bloom: 0.1, ssr: true, aa: 8, renderDistance: 0, caustics: 1, motionBlur: 0.3 },
		};
		const applyPreset = ( name ) => {

			const p = PRESETS[ String( name ) ] || PRESETS.high;
			const pp = app.post.params;
			s.renderScale = p.renderScale;
			s.shadows = p.shadows;
			s.ao = p.ao;
			s.bloom = p.bloom;
			if ( 'ssr' in s ) s.ssr = p.ssr;
			if ( 'aa' in s ) s.aa = p.aa;
			s.renderDistance = p.renderDistance;
			if ( app.setRenderScale ) app.setRenderScale( p.renderScale );
			app.shadows.enabled = p.shadows;
			pp.aoStrength.value = p.ao;
			pp.bloom.value = p.bloom;
			app.waterMaterial.params.ssr.value = p.ssr ? 1 : 0;
			app.post.aaMode = p.aa > 0 ? 'taa' : 'none';
			if ( p.aa > 0 ) app.post.taau.jitterPhaseOverride = p.aa;
			if ( app.caustics ) {

				s.caustics = p.caustics;
				app.caustics.strength.value = p.caustics;

			}

			if ( app.post.motionBlur ) {

				if ( 'motionBlur' in s ) s.motionBlur = p.motionBlur;
				app.post.motionBlur.shutter.value = p.motionBlur;

			}

			if ( app.engine?.meshRenderer ) app.engine.meshRenderer.renderDistance = p.renderDistance;
			for ( const k of [ 'renderScale', 'shadows', 'ao', 'bloom', 'ssr', 'aa', 'renderDistance', 'caustics', 'motionBlur' ] ) {

				if ( k in s ) ui.updateMainMenuSetting( k, s[ k ] );

			}

			ui.refresh();

		};
		const preset = graphicsTab.addFolder( 'Preset', { icon: 'layers' } );
		preset.addSelect( { label: 'Graphics preset', object: s, key: 'preset', tooltip: 'Low / Medium / High tune resolution, shadows, reflections, anti-aliasing and draw distance together.', options: { Low: 'low', Medium: 'medium', High: 'high' }, onChange: ( v ) => applyPreset( v ) } );

		const display = graphicsTab.addFolder( 'Display', { icon: 'monitor' } );
		display.addSlider( { label: 'Render resolution', object: s, key: 'renderScale', min: 0.5, max: 1, step: 0.05, format: ( v ) => `${ Math.round( v * 100 ) }%`, tooltip: 'Internal resolution; the temporal upscaler reconstructs the full output resolution.', onChange: ( v ) => {

			app.setRenderScale( v );
			ui.updateMainMenuSetting( 'renderScale', v );

		} } );
		display.addToggle( { label: 'Shadows', object: s, key: 'shadows', onChange: ( v ) => {

			app.shadows.enabled = v;
			ui.updateMainMenuSetting( 'shadows', v );

		} } );
		display.addSlider( { label: 'Draw distance', object: s, key: 'renderDistance', min: 0, max: 2500, step: 50, format: ( v ) => v === 0 ? 'No limit' : `${ Math.round( v ) } m`, tooltip: 'Frame culling: meshes farther from the camera than this are not rendered at all. 0 keeps everything on screen.', onChange: ( v ) => {

			if ( app.engine?.meshRenderer ) app.engine.meshRenderer.renderDistance = v;
			ui.updateMainMenuSetting( 'renderDistance', v );

		} } );
		display.addButton( { label: 'Toggle fullscreen', icon: 'monitor', onClick: () => {

			if ( document.fullscreenElement ) void document.exitFullscreen().catch( ( error ) => console.warn( '[UI] unable to leave fullscreen', error ) );
			else void document.documentElement.requestFullscreen?.().catch( ( error ) => console.warn( '[UI] unable to enter fullscreen', error ) );

		} } );

		// ---------------------------------------------------------------- Graphics
		const post = graphicsTab.addFolder( 'Post-processing', { icon: 'sparkles' } );
		const P = app.post.params;
		post.addSlider( { label: 'Ambient occlusion', object: s, key: 'ao', min: 0, max: 1.5, step: 0.01, onChange: ( v ) => { P.aoStrength.value = v; ui.updateMainMenuSetting( 'ao', v ); } } );
		post.addToggle( { label: 'Auto exposure', object: s, key: 'autoExposure', onChange: ( v ) => { app.post.autoExposure.enabled.value = v ? 1 : 0; ui.updateMainMenuSetting( 'autoExposure', v ); } } );
		s.bounce = GroundBounce.strength.value;
		post.addSlider( { label: 'Global illumination (ground bounce)', object: s, key: 'bounce', min: 0, max: 2, step: 0.01, tooltip: 'Single diffuse bounce from sunlit terrain. This is the game’s real-time GI approximation, not ray tracing.', onChange: ( v ) => { GroundBounce.strength.value = v; ui.updateMainMenuSetting( 'bounce', v ); } } );
		if ( app.caustics ) post.addSlider( { label: 'Water caustics', object: s, key: 'caustics', min: 0, max: 2, step: 0.01, onChange: ( v ) => { app.caustics.strength.value = v; ui.updateMainMenuSetting( 'caustics', v ); ui.refresh(); } } );
		s.sharpen = P.sharpen.value;
		post.addSlider( { label: 'Sharpen', object: s, key: 'sharpen', min: 0, max: 1, step: 0.01, tooltip: 'Contrast-adaptive sharpening after the temporal anti-aliasing.', onChange: ( v ) => { P.sharpen.value = v; ui.updateMainMenuSetting( 'sharpen', v ); } } );
		if ( app.post.motionBlur ) {

			const mb = app.post.motionBlur.shutter;
			s.motionBlur = mb.value;
			post.addSlider( { label: 'Motion blur', object: s, key: 'motionBlur', min: 0, max: 1, step: 0.05, format: ( v ) => v > 0 ? `${ Math.round( v * 360 ) }°` : 'Off', tooltip: 'Camera and object motion blur, as a shutter angle (180° = film look). 0 turns it off.', onChange: ( v ) => { mb.value = v; ui.updateMainMenuSetting( 'motionBlur', v ); } } );

		}

		post.addSlider( { label: 'Exposure', object: s, key: 'exposure', min: - 3, max: 3, step: 0.1, unit: 'EV', onChange: ( v ) => { app.settings.exposure = 0.55 * Math.pow( 2, v ); ui.updateMainMenuSetting( 'exposure', v ); } } );
		post.addSlider( { label: 'Color warmth', object: s, key: 'warmth', min: - 0.15, max: 0.15, step: 0.005, onChange: ( v ) => { P.warmth.value = v; ui.updateMainMenuSetting( 'warmth', v ); } } );
		post.addSlider( { label: 'Bloom', object: s, key: 'bloom', min: 0, max: 0.3, step: 0.005, onChange: ( v ) => { P.bloom.value = v; ui.updateMainMenuSetting( 'bloom', v ); } } );
		if ( app.post.flare ) post.addSlider( { label: 'Lens flare', object: s, key: 'flare', min: 0, max: 2, step: 0.05, onChange: ( v ) => { app.post.flare.strength.value = v; ui.updateMainMenuSetting( 'flare', v ); } } );
		post.addSlider( { label: 'Saturation', object: s, key: 'saturation', min: 0.5, max: 1.5, step: 0.01, onChange: ( v ) => { P.saturation.value = v; ui.updateMainMenuSetting( 'saturation', v ); } } );
		post.addSlider( { label: 'Contrast', object: s, key: 'contrast', min: 0.8, max: 1.3, step: 0.01, onChange: ( v ) => { P.contrast.value = v; ui.updateMainMenuSetting( 'contrast', v ); } } );
		post.addSlider( { label: 'Vignette', object: s, key: 'vignette', min: 0, max: 1, step: 0.01, onChange: ( v ) => { P.vignette.value = v; ui.updateMainMenuSetting( 'vignette', v ); } } );
		post.addSlider( { label: 'Film grain', object: s, key: 'grain', min: 0, max: 0.06, step: 0.001, onChange: ( v ) => { P.grain.value = v; ui.updateMainMenuSetting( 'grain', v ); } } );

		const quality = graphicsTab.addFolder( 'Quality', { icon: 'layers' } );
		// anti-aliasing: the TAA with 2..16 jitter positions averaged per pixel, or none
		s.aa = app.post.aaMode === 'none' ? 0 : app.post.taau.jitterPhaseOverride;
		quality.addSelect( { label: 'Anti-aliasing', object: s, key: 'aa', tooltip: 'Temporal anti-aliasing: each pixel averages this many sub-pixel sample positions over successive frames (it also smooths dithered fades and shadow noise). More samples cost nothing per frame but take a few more frames to settle.', options: [ { label: 'Off', value: 0 }, { label: '2x', value: 2 }, { label: '4x', value: 4 }, { label: '8x', value: 8 }, { label: '16x', value: 16 } ], onChange: ( v ) => {

			const n = Number( v );
			app.post.aaMode = n > 0 ? 'taa' : 'none';
			if ( n > 0 ) app.post.taau.jitterPhaseOverride = n;
			ui.updateMainMenuSetting( 'aa', n );

		} } );
		s.ssr = app.waterMaterial.params.ssr.value > 0;
		quality.addToggle( { label: 'Water reflections', object: s, key: 'ssr', tooltip: 'Screen-space reflections of the pier, boats and hills on the water.', onChange: ( v ) => { app.waterMaterial.params.ssr.value = v ? 1 : 0; ui.updateMainMenuSetting( 'ssr', v ); } } );

		const controlsTab = ui.addTab( 'controls', 'Controls', 'keyboard' );
		const controls = controlsTab.addFolder( 'Controls', { icon: 'keyboard' } );
		controls.addSlider( { label: 'Mouse sensitivity', object: s, key: 'sensitivity', min: 0.1, max: 4, log: true, unit: '×', tooltip: 'How fast the view turns with the mouse — walking, on deck and at the helm.', onChange: ( v ) => {

			app.settings.sensitivity = v;
			if ( app.player ) app.player.lookSens = v;
			if ( app.fly ) app.fly.lookSens = v;
			ui.updateMainMenuSetting( 'sensitivity', v );

		} } );
		// every gameplay action is rebindable: click a key to capture the next press
		for ( const d of BIND_DEFS ) controls.addKeybind( { action: d.id, label: d.label, def: d.def } );
		controls.addButton( { label: 'Reset keys to defaults', icon: 'refresh', onClick: () => { resetBinds(); controls.refresh(); } } );
		controls.addInfo( { label: 'Look', get: () => 'Mouse' } );
		controls.addInfo( { label: 'Cast / strike / reel', get: () => 'Left mouse' } );
		controls.addInfo( { label: 'Reel empty line', get: () => 'Right mouse' } );
		controls.addInfo( { label: 'Pause / settings', get: () => 'Esc' } );
		controls.addButton( { label: 'Open full controls', icon: 'help', onClick: () => ui.toggleHelp( true ) } );

		ui.selectTab( 'audio', false );
		this._t = 0;

	}

	// per-frame HUD
	update( dt ) {

		const app = this.app;
		const ui = this.ui;
		ui.setStats( { fps: app.fps, frameMs: dt * 1000 } );
		this.s.renderScale = app.post.scale;

		const p = app.player;
		if ( app.freeCam ) {

			ui.setMode( 'Free camera' );
			ui.setPrompt( 'F', 'Walk' );
			ui.setBoatGauges( { visible: false } );
			ui.setDepth( { visible: false } );
			return;

		}

		const mode = p.mode === 'boat' ? `Boat · ${ p.camMode === 'first' ? '1st' : '3rd' } person`
			: p.mode === 'deck' ? 'On deck'
			: p.mode === 'swim' ? ( app.camera.position.y < ( app.cameraWaterHeight ?? 0 ) - 0.3 ? 'Diving' : 'Swimming' ) : 'Walking';
		ui.setMode( mode );
		if ( p.prompt ) ui.setPrompt( p.prompt.key, p.prompt.text );
		else ui.setPrompt( null );

		const b = app.boatCtl;
		if ( p.mode === 'boat' ) {

			const f = b.forward( new THREE.Vector3() );
			ui.setBoatGauges( {
				visible: true,
				throttle: b.throttle,
				rpm: b.rpm,
				speedKnots: b.speed * 1.94384,
				heading: ( THREE.MathUtils.radToDeg( Math.atan2( f.x, - f.z ) ) + 360 ) % 360,
			} );

		} else ui.setBoatGauges( { visible: false } );

		const depth = ( app.cameraWaterHeight ?? 0 ) - app.camera.position.y;
		ui.setDepth( { visible: p.mode === 'swim' && depth > 0.3, meters: depth } );

	}

}
