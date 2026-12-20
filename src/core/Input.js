// Keyboard / mouse input with pointer lock support.
import { binds, loadBinds } from './Keybinds.js';

export class Input {

	constructor( dom ) {

		loadBinds(); // hydrate the live table once; Settings edits mutate it in place

		this.dom = dom;
		this.keys = new Set();
		this.pressed = new Set();
		this.look = { x: 0, y: 0 };
		this.wheel = 0;
		this.mouseDown = false;
		this.rightDown = false;
		this.locked = false;
		this.enabled = true;
		this.pointerCancelled = false;

		window.addEventListener( 'keydown', ( e ) => {

			if ( e.target && ( e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA' ) ) return;
			if ( ! this.keys.has( e.code ) ) this.pressed.add( e.code );
			this.keys.add( e.code );
			if ( [ 'Space', 'ArrowUp', 'ArrowDown', 'Tab' ].includes( e.code ) ) e.preventDefault();

		} );
		window.addEventListener( 'keyup', ( e ) => this.keys.delete( e.code ) );
		window.addEventListener( 'blur', () => { this.keys.clear();this.pressed.clear();this.cancelPointer(); } );

		dom.addEventListener( 'mousedown', ( e ) => {

			if ( e.button === 0 ) this.mouseDown = true;
			if ( e.button === 2 ) this.rightDown = true;

		} );
		window.addEventListener( 'mouseup', ( e ) => {

			if ( e.button === 0 ) this.mouseDown = false;
			if ( e.button === 2 ) this.rightDown = false;

		} );
		dom.addEventListener( 'contextmenu', ( e ) => e.preventDefault() );
		window.addEventListener( 'mousemove', ( e ) => {

			if ( this.locked || this.mouseDown || this.rightDown ) {

				this.look.x += e.movementX;
				this.look.y += e.movementY;

			}

		} );
		dom.addEventListener( 'wheel', ( e ) => {

			this.wheel += Math.sign( e.deltaY );
			e.preventDefault();

		}, { passive: false } );

		document.addEventListener( 'pointerlockchange', () => {

			const wasLocked=this.locked;
			this.locked = document.pointerLockElement === dom;
			if(wasLocked&&!this.locked)this.cancelPointer();

		} );

	}

	cancelPointer() {
		this.mouseDown=false;this.rightDown=false;this.look.x=0;this.look.y=0;this.wheel=0;
		this.pointerCancelled=true;
	}

	requestLock() {

		if ( ! this.locked ) this.dom.requestPointerLock?.()?.catch?.( () => {} );

	}

	// name may be a bind action ('forward', 'interact', …) or a raw KeyboardEvent.code
	// ('Escape', 'Tab', 'ArrowUp' — UI/system keys stay hardcoded)
	_code( name ) {

		return binds[ name ] || name;

	}

	down( name ) {

		return this.enabled && this.keys.has( this._code( name ) );

	}

	// true once per physical key press
	hit( name ) {

		return this.enabled && this.pressed.has( this._code( name ) );

	}

	consumeLook() {

		const l = { x: this.look.x, y: this.look.y };
		this.look.x = 0;
		this.look.y = 0;
		return l;

	}

	consumeWheel() {

		const w = this.wheel;
		this.wheel = 0;
		return w;

	}

	endFrame() {

		this.pressed.clear();

	}

}
