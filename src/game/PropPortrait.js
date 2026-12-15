import { Scene, PerspectiveCamera, Vector3, Vector4 } from '../engine/index.js';
import { GPU, Texture, MeshRenderer, FullscreenPass, createViewUniforms, setFrameCamera, UniformBlock } from '../engine/webgpu.js';
import { ACES_WGSL } from '../post/PostFX.js';

// Studio preview of a shop item: any prop mesh (ShopPreviews.js) on a turntable in a
// private scene, drawn into a small DOM canvas — the same studio-lighting setup as
// FishPortrait so gear looks like a product shot, not a debug view.
//
//   const pp = new PropPortrait();
//   pp.attach( canvas );
//   pp.show( key, mesh );        // the mesh is parked far away when not shown
//   pp.update( dt );             // once per frame while the canvas is attached
//
// At most one preview is drawn per frame; meshes are built once and reused.

const STUDIO = new Vector3( 0, 6000, 0 );
const PARK = new Vector3( 0, 4800, 0 );
const SS = 2;
const VFOV = 24;

const hasDOM = typeof HTMLCanvasElement !== 'undefined' && typeof document !== 'undefined' && typeof document.createElement === 'function';

export class PropPortrait {

	constructor() {

		this.scene = new Scene();
		this.camera = new PerspectiveCamera( VFOV, 1, 0.02, 300 );
		this.renderer = new MeshRenderer();
		// background pipeline compiles only — a sync compile can stall the GPU process
		this.renderer.syncPipelines = false;
		this.meshes = new Map(); // key -> Mesh (parked until shown)
		this.shown = null;
		this.t = 0;

		// the studio: same key / softbox rig as the fish portraits
		const block = this.block = createViewUniforms( 'propPortrait' );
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

		this.exposure = new UniformBlock( 'PortraitParams', { exposure: [ 'f32', 1.1 ], ss: [ 'f32', SS ] }, { label: 'prop portrait' } );
		this.targets = {};
		this.canvas = null;
		this.context = null;
		this.present = null;

	}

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
			label: 'prop portrait ' + format,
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

	// register a mesh for a key (built once by the caller); it is parked until shown
	add( key, mesh ) {

		mesh.position.copy( PARK );
		mesh.frustumCulled = false;
		mesh.castShadow = false;
		mesh.receiveShadow = false;
		mesh.name = 'ShopPreview:' + key;
		this.scene.add( mesh );
		this.meshes.set( key, mesh );
		if ( this.shown === mesh ) this._place( mesh, 0 );
		return mesh;

	}

	show( key ) {

		const m = this.meshes.get( key );
		if ( ! m ) {

			if ( this.shown ) {

				for ( const m of this.meshes.values() ) m.position.copy( PARK );
				this.shown = null;

			}
			return false;

		}
		this.t = 0;
		this._size = m.userData.previewSize || 1;
		this._place( m, 0 );
		return true;

	}

	_place( mesh, yaw ) {

		// park everything else — cheap (a dozen meshes) and self-heals any stack left by a bug
		for ( const m of this.meshes.values() ) if ( m !== mesh ) m.position.copy( PARK );
		this.shown = mesh;
		mesh.position.set( STUDIO.x, STUDIO.y, STUDIO.z );
		mesh.rotation.y = yaw;
		mesh.updateMatrixWorld( true );

	}

	// how far the camera sits for an object of `size` metres across
	_frame( size, w, h ) {

		const cam = this.camera;
		cam.aspect = w / h;
		cam.updateProjectionMatrix();
		const tanV = Math.tan( VFOV * Math.PI / 360 );
		const dist = Math.max( 0.4, ( size * 0.62 ) / Math.min( tanV, tanV * cam.aspect ) );
		cam.near = Math.max( 0.02, dist - size );
		cam.far = dist + size * 4;
		cam.updateProjectionMatrix();
		cam.position.set( STUDIO.x + dist * 0.42, STUDIO.y + dist * 0.3, STUDIO.z + dist * 0.86 );
		cam.lookAt( STUDIO.x, STUDIO.y, STUDIO.z );
		cam.updateMatrixWorld();

	}

	_draw( target ) {

		setFrameCamera( this.camera, target.w, target.h, { block: this.block } );
		this.renderer.render( this.scene, {
			camera: this.camera, frameBlock: this.block, kind: 'color', label: 'prop portrait',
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
			this.context = canvas.getContext( 'webgpu' );
			this.format = navigator.gpu.getPreferredCanvasFormat();
			this.context.configure( { device: GPU.device, format: this.format, alphaMode: 'premultiplied' } );
			this.present = null;

		}

		return true;

	}

	update( dt ) {

		if ( ! GPU.device || ! this.context || ! this.shown ) return;
		this.t += dt;
		// slow turntable
		this.shown.rotation.y = this.t * 0.8;
		this.shown.updateMatrixWorld( true );

		const c = this.canvas;
		const dpr = Math.min( 2, globalThis.devicePixelRatio || 1 );
		const cw = Math.max( 2, Math.round( c.clientWidth * dpr ) ), ch = Math.max( 2, Math.round( c.clientHeight * dpr ) );
		if ( c.width !== cw || c.height !== ch ) {

			c.width = cw;
			c.height = ch;

		}

		const T = this._target( 'live', cw * SS, ch * SS );
		this._frame( this._size || 1, T.w, T.h );
		this.light.sweep = - 1.1 + ( ( this.t * 0.32 ) % 2.6 );
		this._draw( T );
		if ( ! this.present ) this.present = this._pass( this.format, () => this.targets.live.hdr );
		this.present.render( { colorViews: [ this.context.getCurrentTexture().createView() ], clear: [ 0, 0, 0, 0 ] } );

	}

}
