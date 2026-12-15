// Player key bindings: every gameplay action maps to one KeyboardEvent.code.
// `binds` is a live object — Input.down/hit read it on every call, so a change
// in Settings → Controls applies instantly, no restart needed.
//
// Persisted in localStorage; anything not saved falls back to DEFAULT_BINDS.

const KEY = 'tidewater.keys.v1';

// id → default KeyboardEvent.code. The Controls tab lists these in order.
export const BIND_DEFS = [
	{ id: 'forward',   label: 'Move forward',        def: 'KeyW' },
	{ id: 'back',      label: 'Move backward',       def: 'KeyS' },
	{ id: 'left',      label: 'Strafe left',         def: 'KeyA' },
	{ id: 'right',     label: 'Strafe right',        def: 'KeyD' },
	{ id: 'sprint',    label: 'Sprint / boat boost', def: 'ShiftLeft' },
	{ id: 'jump',      label: 'Jump / swim up',      def: 'Space' },
	{ id: 'dive',      label: 'Crouch / dive',       def: 'KeyC' },
	{ id: 'interact',  label: 'Interact / pick up',  def: 'KeyE' },
	{ id: 'throw',     label: 'Throw held item',     def: 'KeyQ' },
	{ id: 'sleep',     label: 'Sleep until morning', def: 'KeyB' },
	{ id: 'inventory', label: 'Backpack',            def: 'KeyI' },
	{ id: 'recast',    label: 'Fishing rod',         def: 'KeyR' },
	{ id: 'chat',      label: 'Crew chat',           def: 'KeyT' },
	{ id: 'map',       label: 'Big map',             def: 'KeyN' },
	{ id: 'camera',    label: 'Camera view',         def: 'KeyV' },
	{ id: 'flashlight',label: 'Flashlight',          def: 'KeyL' },
	{ id: 'mute',      label: 'Mute',                def: 'KeyM' },
	{ id: 'photo',     label: 'Photo mode',          def: 'KeyP' },
];

export const DEFAULT_BINDS = Object.fromEntries( BIND_DEFS.map( ( d ) => [ d.id, d.def ] ) );

function storage() {

	try { return typeof localStorage !== 'undefined' ? localStorage : null; }
	catch ( e ) { return null; }

}

// the live binding table — Input reads this on every down()/hit() call
export const binds = { ...DEFAULT_BINDS };

export function loadBinds() {

	const s = storage();
	if ( ! s ) return binds;
	try {

		const saved = JSON.parse( s.getItem( KEY ) || '{}' );
		for ( const d of BIND_DEFS ) {

			const v = saved[ d.id ];
			if ( typeof v === 'string' && v ) binds[ d.id ] = v;

		}

	} catch ( e ) { /* corrupted save: defaults already in place */ }
	return binds;

}

export function saveBinds() {

	const s = storage();
	if ( ! s ) return;
	try { s.setItem( KEY, JSON.stringify( binds ) ); }
	catch ( e ) { /* storage blocked: bindings just won't persist */ }

}

export function resetBinds() {

	for ( const k of Object.keys( binds ) ) delete binds[ k ];
	Object.assign( binds, DEFAULT_BINDS );
	saveBinds();

}

// short label for prompts/HUD: KeyE → "E", Space → "Space", ShiftLeft → "Shift"
const NICE = {
	Space: 'Space', Enter: 'Enter', Escape: 'Esc', Tab: 'Tab',
	ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl',
	AltLeft: 'Alt', AltRight: 'Alt', CapsLock: 'Caps', Backspace: 'Bksp',
};

export function keyLabel( code ) {

	if ( ! code ) return '—';
	if ( NICE[ code ] ) return NICE[ code ];
	if ( code.startsWith( 'Key' ) ) return code.slice( 3 );
	if ( code.startsWith( 'Digit' ) ) return code.slice( 5 );
	if ( code.startsWith( 'Numpad' ) ) return 'Num ' + code.slice( 6 );
	if ( code.startsWith( 'Arrow' ) ) return code.slice( 5 );
	return code;

}

// the key shown on "press E to …" prompts — follows the player's binding
export function interactKey() {

	return keyLabel( binds.interact || 'KeyE' );

}
