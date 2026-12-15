import { GPU } from './gpu/GPU.js';
import { PerspectiveCamera } from './scene/Camera.js';
import { Scene } from './scene/Scene.js';
import { Timer } from './math/Timer.js';
import { MeshRenderer } from './render/MeshRenderer.js';
import { FrameUniforms } from './render/Frame.js';

// Canvas, device, main camera / scene and the frame loop.
// The loop never stops: a frame that throws is logged and retried on the next tick, so a heavy
// or glitchy moment only shows up as a stutter — no error screen, no pause, no limit.
export class Engine {

	constructor( container ) {

		this.container = container;
		this.renderScale = 1;
		this.clock = new Timer();
		this.frame = 0;
		this.onResize = [];
		this._running = false;
		this._raf = null;
		this._consecutiveFrameErrors = 0;

	}

	async init() {

		const canvas = document.createElement( 'canvas' );
		canvas.tabIndex = 0;
		this.container.appendChild( canvas );
		this.canvas = canvas;
		this.domElement = canvas;
		await GPU.init( { canvas } );
		GPU.device.lost.then( ( info ) => {

			if ( info.reason === 'destroyed' ) return;
			// never fatal: log it and let the frame loop carry on (it retries whatever fails)
			console.error( `WebGPU device lost: ${ info.message || info.reason }` );

		} );
		this.meshRenderer = new MeshRenderer();
		this.meshRenderer.syncPipelines = false; // compile in the background (App.precompile waits for them)
		this.camera = new PerspectiveCamera( 62, window.innerWidth / window.innerHeight, 0.06, 60000 );
		this.scene = new Scene();
		window.addEventListener( 'resize', () => this.resize() );
		this.resize();

	}

	setRenderScale( s ) {

		this.renderScale = s;
		this.resize();

	}

	// output (canvas) size in pixels
	get width() {

		return this.canvas.width;

	}

	get height() {

		return this.canvas.height;

	}

	resize() {

		const w = window.innerWidth, h = window.innerHeight;
		const dpr = this.renderScale;
		this.canvas.width = Math.max( 1, Math.floor( w * dpr ) );
		this.canvas.height = Math.max( 1, Math.floor( h * dpr ) );
		this.canvas.style.width = w + 'px';
		this.canvas.style.height = h + 'px';
		this.camera.aspect = w / h;
		this.camera.updateProjectionMatrix();
		FrameUniforms.fields.outputResolution.value.set( this.canvas.width, this.canvas.height );
		for ( const f of this.onResize ) f( w, h );

	}

	// the canvas texture of this frame (render target of the final post pass)
	currentTexture() {

		return GPU.context.getCurrentTexture();

	}

	// onError is kept for the call signature but is never invoked: runtime errors are logged and
	// the game keeps running (there is no crash screen).
	start( update, onError = null ) {

		this.stop();
		this._running = true;
		const loop = ( t ) => {

			if ( ! this._running ) return;
			this._raf = null;
			try {

				this.clock.update( t );
				let dt = this.clock.getDelta();
				if ( ! Number.isFinite( dt ) || dt < 0 ) dt = 0;
				if ( dt > 0.1 ) dt = 0.1;
				this.frame ++;
				update( dt, this.clock.getElapsed() );
				this._consecutiveFrameErrors = 0;

			} catch ( error ) {

				// never stop: log (throttled, so a persistent failure doesn't flood the console)
				// and run the next frame anyway
				this._consecutiveFrameErrors ++;
				if ( this._consecutiveFrameErrors === 1 || this._consecutiveFrameErrors % 600 === 0 ) {

					console.warn( `Tidewater frame failed (${ this._consecutiveFrameErrors } times); continuing anyway.`, error );

				}

			}

			if ( this._running ) this._raf = requestAnimationFrame( loop );

		};

		this._raf = requestAnimationFrame( loop );

	}

	stop() {

		this._running = false;
		if ( this._raf !== null ) cancelAnimationFrame( this._raf );
		this._raf = null;

	}

}
