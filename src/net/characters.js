// Shared character identity for multiplayer: outfit choices (GLB files the NPC
// rigs already ship), the tint palette, and the generated profile picture each
// player shows in the room list and over their avatar's name tag.

export const TINTS = [
	[ 1.00, 0.72, 0.72 ], [ 0.72, 0.88, 1.00 ], [ 0.72, 1.00, 0.80 ],
	[ 1.00, 0.88, 0.66 ], [ 0.90, 0.78, 1.00 ], [ 0.70, 1.00, 0.92 ],
	[ 1.00, 0.80, 0.90 ], [ 0.85, 0.95, 0.72 ],
];

// `file` must match a MODELS entry in game/Villagers.js (first match wins there)
export const CHARACTERS = [
	{ file: 'npc_mateo.glb', label: 'Mateo' },
	{ file: 'npc_elena.glb', label: 'Elena' },
	{ file: 'npc_tomas.glb', label: 'Tomas' },
	{ file: 'npc_clara.glb', label: 'Clara' },
	{ file: 'npc_rafi.glb', label: 'Rafi' },
	{ file: 'npc_sora.glb', label: 'Sora' },
	{ file: 'npc_bram.glb', label: 'Bram' },
	{ file: 'npc_nadia.glb', label: 'Nadia' },
	{ file: 'npc_lukas.glb', label: 'Lukas' },
	{ file: 'npc_maya.glb', label: 'Maya' },
	{ file: 'npc_sari.glb', label: 'Sari' },
	{ file: 'npc_rosa.glb', label: 'Rosa' },
	{ file: 'npc_rian.glb', label: 'Rian' },
];

export const CHAR_SAVE_KEY = 'tidewater.char.v1';

export function defaultChar() {

	return {
		name: 'Explorer' + Math.floor( Math.random() * 90 + 10 ),
		file: CHARACTERS[ Math.floor( Math.random() * CHARACTERS.length ) ].file,
		tint: Math.floor( Math.random() * TINTS.length ),
		pic: '',
	};

}

export function loadChar() {

	try {

		const c = JSON.parse( localStorage.getItem( CHAR_SAVE_KEY ) || 'null' );
		if ( c && typeof c === 'object' && c.name && c.file ) {

			// Older saves could point at novelty creature models. Keep those saves
			// usable, but move them to a real person the next time the profile opens.
			const file = CHARACTERS.some( ( x ) => x.file === c.file ) ? c.file : CHARACTERS[ 0 ].file;
			return { ...defaultChar(), ...c, file };

		}

	} catch ( e ) { /* storage unavailable or corrupt: fall through to defaults */ }
	return defaultChar();

}

export function saveChar( c ) {

	try { localStorage.setItem( CHAR_SAVE_KEY, JSON.stringify( c ) ); }
	catch ( e ) { /* storage unavailable: the choice still applies this session */ }

}

export function tintCss( i ) {

	const [ r, g, b ] = TINTS[ ( i | 0 ) % TINTS.length ].map( ( v ) => Math.round( v * 255 ) );
	return `rgb(${ r },${ g },${ b })`;

}

// 96×96 profile picture: tint gradient, two wave lines, the fisher's initial.
// Small enough to ride inside the hello packet (~2-4 KB PNG).
export function profilePicDataURL( name, tintIdx ) {

	const size = 96;
	const c = document.createElement( 'canvas' );
	c.width = c.height = size;
	const x = c.getContext( '2d' );
	const [ r, g, b ] = TINTS[ ( tintIdx | 0 ) % TINTS.length ].map( ( v ) => Math.round( v * 255 ) );
	const grad = x.createLinearGradient( 0, 0, 0, size );
	grad.addColorStop( 0, `rgb(${ r },${ g },${ b })` );
	grad.addColorStop( 1, `rgb(${ Math.round( r * 0.35 ) },${ Math.round( g * 0.35 ) },${ Math.round( b * 0.35 ) })` );
	x.fillStyle = grad;
	x.fillRect( 0, 0, size, size );
	// wave lines
	x.strokeStyle = 'rgba(255,255,255,0.4)';
	x.lineWidth = 3;
	for ( const wy of [ 68, 80 ] ) {

		x.beginPath();
		for ( let px = 0; px <= size; px += 4 ) {

			const py = wy + Math.sin( ( px / size ) * Math.PI * 2 + wy ) * 3;
			px === 0 ? x.moveTo( px, py ) : x.lineTo( px, py );

		}
		x.stroke();

	}
	// initial
	x.fillStyle = '#f5e7c4';
	x.font = '700 42px Georgia, serif';
	x.textAlign = 'center';
	x.textBaseline = 'middle';
	x.fillText( ( name || '?' ).trim().charAt( 0 ).toUpperCase() || '?', size / 2, 46 );
	return c.toDataURL( 'image/png' );

}

// The preset profile badges: one of BADGE_ICONS as a big glyph on the tint
// gradient — colourful, never a plain swatch. Same 96 px budget as profilePicDataURL.
export const BADGE_ICONS = [ '✦', '★', '☸', '⚘', '♜', '⚑', '⌂', '✚', '◉', '☼' ];

export function badgeDataURL( iconIdx, tintIdx ) {

	const size = 96;
	const c = document.createElement( 'canvas' );
	c.width = c.height = size;
	const x = c.getContext( '2d' );
	const [ r, g, b ] = TINTS[ ( tintIdx | 0 ) % TINTS.length ].map( ( v ) => Math.round( v * 255 ) );
	const grad = x.createLinearGradient( 0, 0, 0, size );
	grad.addColorStop( 0, `rgb(${ r },${ g },${ b })` );
	grad.addColorStop( 1, `rgb(${ Math.round( r * 0.35 ) },${ Math.round( g * 0.35 ) },${ Math.round( b * 0.35 ) })` );
	x.fillStyle = grad;
	x.fillRect( 0, 0, size, size );
	// wave lines, same motif as the generated portrait
	x.strokeStyle = 'rgba(255,255,255,0.4)';
	x.lineWidth = 3;
	for ( const wy of [ 68, 80 ] ) {

		x.beginPath();
		for ( let px = 0; px <= size; px += 4 ) {

			const py = wy + Math.sin( ( px / size ) * Math.PI * 2 + wy ) * 3;
			px === 0 ? x.moveTo( px, py ) : x.lineTo( px, py );

		}
		x.stroke();

	}
	x.font = '52px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
	x.textAlign = 'center';
	x.textBaseline = 'middle';
	x.fillText( BADGE_ICONS[ ( iconIdx | 0 ) % BADGE_ICONS.length ] || '✦', size / 2, 44 );
	return c.toDataURL( 'image/png' );

}
