import { Scene, PerspectiveCamera, Vector3, Vector4 } from '../engine/index.js';
import { GPU, Texture, MeshRenderer, FullscreenPass, createViewUniforms, setFrameCamera, UniformBlock } from '../engine/webgpu.js';
import { ACES_WGSL } from '../post/PostFX.js';
import { loadGLB } from '../engine/loaders/GLTF.js';
import { SkinnedModel } from '../engine/render/Skinning.js';
import { setShadowMap, shadowMapTexture } from '../engine/render/wgsl/lighting.js';
import { MODELS, skinnedBounds } from './Villagers.js';
import { TINTS } from '../net/characters.js';

// Live 3D preview of the character picker: the same skinned GLBs the game uses,
// posed in a small studio turntable inside the "Your fisher" dialog — so picking
// an outfit shows the actual character instead of a plain colour swatch.
//
//   const cp = new CharPortrait();
//   cp.attach( canvas );
//   cp.show( file, tint );          // lazy-loads the GLB the first time it is picked
//   cp.update( dt );                // call once per frame while the dialog is open
//   cp.detach();                    // stop drawing (models stay cached)
//
// Rendering mirrors PropPortrait: its own MeshRenderer, view uniforms and HDR
// target; the skinned materials carry their own joint buffers, so the usual
// STUDIO_LIGHTING pass works unchanged.

const STUDIO = new Vector3( 0, 6000, 0 );
const PARK = new Vector3( 0, 4800, 0 );
const NPC_HEIGHT = 1.72;
const BASE_URL = ( ( import.meta.env && import.meta.env.BASE_URL ) || '/' );
const SS = 2;
const VFOV = 26;
const FRAME_SIZE = 2.0; // metres across — a ~1.72 m character with headroom

const hasDOM = typeof HTMLCanvasElement !== 'undefined' && typeof document !== 'undefined' && typeof document.createElement === 'function';

// The sunShadow module binding resolves `() => _shadowMap`, which is null until the
// engine's SunShadows exist — on the title screens that made every skinned-material
// pipeline compile throw ("cannot read sampleType of null") and the preview stayed
// blank. Studio lighting never samples the map, so a tiny placeholder satisfies the
// bind-group layout; the real SunShadows overwrite it when the engine starts.
let _shadowPatched = false;
function ensureStudioShadowMap() {

	if ( _shadowPatched || shadowMapTexture() ) { _shadowPatched = true; return; }
	setShadowMap( new Texture( { label: 'charPortrait.shadowPlaceholder', width: 2, height: 2, depth: 3, dimension: '2d-array', format: 'depth32float', usage: [ 'sample', 'render' ] } ) );
	_shadowPatched = true;

}

export class CharPortrait {

	constructor() {

		this.scene = new Scene();
		this.camera = new PerspectiveCamera( VFOV, 1, 0.05, 300 );
		this.renderer = new MeshRenderer();
		// compile pipelines in the background: a synchronous compile stalls the whole
		// GPU process (and can hang the driver) — the preview just pops in a frame late
		this.renderer.syncPipelines = false;
		this.models = new Map();  // file -> { model, spec } once loaded
		this.loading = new Map(); // file -> Promise
		this.shown = null;        // file key currently on stage
		this._group = null;       // the Group staged at STUDIO
		this._entry = null;       // its { model, spec, yOff } record
		this.t = 0;

		// the studio: same key / softbox rig as the fish and prop portraits
		const block = this.block = createViewUniforms( 'charPortrait' );
		const follow = block.onBeforePack;
		const dbg = new Vector4();
		this.light = { dir: new Vector3( - 0.45, 0.78, 0.55 ).normalize(), color: new Vector3( 3.1, 3.0, 2.85 ), env: 1.0, sweep: 0.4 };
		block.onBeforePack = () => {

			follow();
			const F = block.fields;
			F.sunDir.value = this.light.dir;
			F.sunColor.value = this.light.color;
			F.envIntensity.value = this.light.env;
			F.night.value = 0;
			dbg.set( this.light.sweep, 0, 0, 0 );
			F.debug.value = dbg;

		};

		this.exposure = new UniformBlock( 'PortraitParams', { exposure: [ 'f32', 1.12 ], ss: [ 'f32', SS ] }, { label: 'char portrait' } );
		this.targets = {};
		this.canvas = null;
		this.context = null;
		this.present = null;

	}

	// the dialog opens before the engine's GPU.init — bring the shared device up
	// early (idempotent) so the turntable can render on the title screens too
	_gpuReady() {

		if ( ! this._gpuP ) this._gpuP = GPU.device ? Promise.resolve( GPU.device ) : GPU.init( { headless: true } ).then( () => GPU.device );
		return this._gpuP;

	}

	// ---- model loading (same recipe as RemotePlayers: tint, idle pose, measured height).
	// Entries are cached per file+tint — the tint is baked into the materials.
	async _ensure( cacheKey, file, tintIdx ) {

		if ( this.models.has( cacheKey ) ) return this.models.get( cacheKey );
		if ( this.loading.has( cacheKey ) ) return this.loading.get( cacheKey );
		const p = ( async () => {

			await this._gpuReady();
			ensureStudioShadowMap();
			const spec = MODELS.find( ( m ) => m.file === file ) || { file, scale: 1, clips: {} };
			const gltf = await loadGLB( BASE_URL + 'models/characters/villagers/' + file );
			const tint = TINTS[ ( tintIdx | 0 ) % TINTS.length ];
			const model = await SkinnedModel.create( gltf, { materials: ( { gltfMaterial } ) => {

				const pbr = ( gltfMaterial && gltfMaterial.pbrMetallicRoughness ) || {};
				const base = pbr.baseColorFactor || [ 1, 1, 1, 1 ];
				return {
					color: [
						Math.min( 1, base[ 0 ] * 0.65 + tint[ 0 ] * 0.35 ),
						Math.min( 1, base[ 1 ] * 0.65 + tint[ 1 ] * 0.35 ),
						Math.min( 1, base[ 2 ] * 0.65 + tint[ 2 ] * 0.35 ),
						base[ 3 ] ?? 1,
					],
					roughness: Math.max( 0.8, pbr.roughnessFactor ?? 0.8 ),
					metalness: 0,
				};

			} } );
			for ( const m of model.materials ) m.underwaterLighting = 'lite';
			model.group.scale.setScalar( 1 );
			const idle = spec.clips.idle;
			if ( idle && model.clips.has( idle ) ) model.play( idle, { fade: 0, loop: true } );
			model.update( 0 );
			const b = skinnedBounds( model );
			const s = b.height > 0.05 && Number.isFinite( b.height ) ? NPC_HEIGHT / b.height : ( spec.scale || 1 );
			model.group.scale.setScalar( s );
			const yOff = Number.isFinite( b.minY ) ? Math.min( 0.4, Math.max( - 0.4, - b.minY * s ) ) : 0;
			model.group.userData.yOff = yOff;
			model.group.position.set( PARK.x, PARK.y + yOff, PARK.z );
			this.scene.add( model.group );
			const entry = { model, spec, yOff };
			this.models.set( cacheKey, entry );
			this.loading.delete( cacheKey );
			return entry;

		} )().catch( ( e ) => {

			console.warn( 'CharPortrait: could not load ' + file, e );
			this.loading.delete( cacheKey );
			return null;

		} );
		this.loading.set( cacheKey, p );
		return p;

	}

	// stage a character on the turntable (lazy-loads file+tint the first time)
	async show( file, tintIdx = 0 ) {

		const key = file + '@' + ( tintIdx | 0 );
		if ( this.shown === key && this._group ) return true;
		this._want = key; // latest request wins — slow GLB loads must not stage a stale pick
		const entry = await this._ensure( key, file, tintIdx );
		if ( ! entry || this._want !== key ) return false;
		if ( this._group ) this._group.position.copy( PARK );
		this._group = entry.model.group;
		this._group.position.set( STUDIO.x, STUDIO.y + entry.yOff, STUDIO.z );
		this._group.rotation.set( 0, 0.6, 0 );
		this._group.updateMatrixWorld( true );
		entry.model.update( 0 );
		this._entry = entry;
		this.shown = key;
		this.t = 0;
		return true;

	}

	// ---- render plumbing (same as PropPortrait)

	_target( name, w, h ) {

		let t = this.targets[ name ];
		if ( t && t.w === w && t.h === h ) return t;
		if ( t ) {

			t.hdr.destroy();
			t.depth.destroy();

		}

		t = this.targets[ name ] = {
			w, h,
			hdr: new Texture( { label: 'portrait.' + name, width: w, height: h, format: 'rgba16float', usage: [ 'render', 'sample' ] } ),
			depth: new Texture( { label: 'portrait.' + name + '.depth', width: w, height: h, format: 'depth32float', usage: [ 'render' ] } ),
		};
		return t;

	}

	_pass( format, getSrc ) {

		return new FullscreenPass( {
			label: 'char portrait ' + format,
			bindings: { portraitSrc: { texture: getSrc, sampleType: 'unfilterable-float' }, portrait: { uniform: this.exposure } },
			colorFormats: [ format ],
			code: ACES_WGSL + /* wgsl */`
fn fragment( in: FSIn ) -> vec4f {
	let n = i32( portrait.ss );
	let base = vec2i( in.pos.xy ) * n;
	var rgb = vec3f( 0.0 );
	var a = 0.0;
	for ( var y = 0; y < n; y++ ) {
		for ( var x = 0; x < n; x++ ) {
			let c = textureLoad( portraitSrc, base + vec2i( x, y ), 0 );
			let cov = sat( c.a );
			rgb += acesFilmicToneMapping( max( c.rgb, vec3f( 0.0 ) ) / max( cov, 1e-4 ), portrait.exposure ) * cov;
			a += cov;
		}
	}
	let k = 1.0 / f32( n * n );
	rgb *= k;
	a *= k;
	let straight = rgb / max( a, 1e-4 );
	return vec4f( linearToSrgb( straight ) * a, a );
}
`,
		} );

	}

	_frame( w, h ) {

		const cam = this.camera;
		cam.aspect = w / h;
		cam.updateProjectionMatrix();
		const tanV = Math.tan( VFOV * Math.PI / 360 );
		const dist = Math.max( 0.4, ( FRAME_SIZE * 0.62 ) / Math.min( tanV, tanV * cam.aspect ) );
		cam.near = Math.max( 0.02, dist - FRAME_SIZE );
		cam.far = dist + FRAME_SIZE * 4;
		cam.updateProjectionMatrix();
		cam.position.set( STUDIO.x + dist * 0.38, STUDIO.y + dist * 0.34, STUDIO.z + dist * 0.82 );
		cam.lookAt( STUDIO.x, STUDIO.y + 0.85, STUDIO.z );
		cam.updateMatrixWorld();

	}

	_draw( target ) {

		setFrameCamera( this.camera, target.w, target.h, { block: this.block } );
		this.renderer.render( this.scene, {
			camera: this.camera, frameBlock: this.block, kind: 'color', label: 'char portrait',
			colorViews: [ target.hdr.view() ], colorFormats: [ 'rgba16float' ],
			depthView: target.depth.view(), depthFormat: 'depth32float',
			clearColors: [ [ 0, 0, 0, 0 ] ], clearDepth: 0,
			defines: { STUDIO_LIGHTING: 1 },
		} );

	}

	attach( canvas ) {

		if ( ! hasDOM || ! canvas || ! navigator.gpu ) return false;
		if ( this.canvas !== canvas ) {

			this.canvas = canvas;
			this.context = null;
			this.present = null;
			this._gpuReady().then( () => {

				if ( this.canvas !== canvas || ! GPU.device ) return;
				this.context = canvas.getContext( 'webgpu' );
				this.format = navigator.gpu.getPreferredCanvasFormat();
				this.context.configure( { device: GPU.device, format: this.format, alphaMode: 'premultiplied' } );

			} ).catch( () => {} );

		}
		return true;

	}

	detach() {

		this.canvas = null;
		this.context = null;
		if ( this._group ) { this._group.position.copy( PARK ); this._group = null; }
		this._entry = null;
		this.shown = null;
		this._want = null;

	}

	update( dt ) {

		if ( ! GPU.device || ! this.context || ! this._group ) return;
		// on the title screens there is no engine frame loop: the portrait records into
		// the shared encoder, so it must begin and submit its own frame or nothing shows.
		// Once the engine runs (GPU.context = the main canvas) its loop submits for us.
		const ownFrame = ! GPU.context;
		if ( ownFrame ) GPU.beginFrame();
		this.t += dt;
		// gentle turntable + live idle animation
		this._group.rotation.y = 0.6 + this.t * 0.55;
		if ( this._entry ) this._entry.model.update( dt );
		this._group.updateMatrixWorld( true );

		const c = this.canvas;
		const dpr = Math.min( 2, globalThis.devicePixelRatio || 1 );
		const cw = Math.max( 2, Math.round( c.clientWidth * dpr ) ), ch = Math.max( 2, Math.round( c.clientHeight * dpr ) );
		if ( c.width !== cw || c.height !== ch ) {

			c.width = cw;
			c.height = ch;

		}

		const T = this._target( 'live', cw * SS, ch * SS );
		this._frame( T.w, T.h );
		this.light.sweep = - 1.1 + ( ( this.t * 0.32 ) % 2.6 );
		this._draw( T );
		if ( ! this.present ) this.present = this._pass( this.format, () => this.targets.live.hdr );
		this.present.render( { colorViews: [ this.context.getCurrentTexture().createView() ], clear: [ 0, 0, 0, 0 ] } );
		if ( ownFrame ) GPU.submit();

	}

}

// one shared instance: models stay cached between openings of the dialog
let shared = null;
export function charPortrait() {

	if ( ! shared ) shared = new CharPortrait();
	return shared;

}
