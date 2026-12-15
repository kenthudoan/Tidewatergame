import { WORLD } from '../world/WorldLayout.js';
import { ISLANDS } from '../world/terrain/IslandShape.js';
import { STAND } from './FishStand.js';
import { CHANDLERY } from './Chandlery.js';
import { SARI } from './Survival.js';
import { BOAT_SHOP } from './BoatShop.js';

// Minimap, lower left: the island baked once from the terrain data into a 2D canvas (depth-tinted
// sea, reef and seagrass, sand, grass and forest by height, rock, paths, village pads, the pier,
// hill shading and a coastline), shown in a rounded window that turns with the view (forward is
// up, a small N on the rim). Markers: the player (centre arrow), our own house, Joe's fish stand,
// Marta's chandlery and the boat; markers beyond the rim sit on it with an arrow. With the fish
// finder upgrade, a couple of soft rings mark the richest water in view.
//
// Per frame it only writes a few CSS transforms. The bake runs in row chunks over the first frames.
//   const map = new Minimap( hudEl, game );  map.update( dt );  map.highlight( [ 'joe', 'marta' ] )

const N = 640; // baked canvas size (px)
const EXT = 2048; // metres covered by the bake — the whole terrain domain, islets included
const X0 = - EXT / 2, Z0 = - EXT / 2; // world at canvas (0, 0)
const PPM = N / EXT; // canvas px per metre
const ROWS_PER_FRAME = 48;

const CSS = /* css */`
.gm-map { position: absolute; left: var(--tw-edge); bottom: var(--tw-edge); width: calc(196 * var(--tw-u)); height: calc(196 * var(--tw-u));
	border-radius: calc(30 * var(--tw-u)); padding: calc(5 * var(--tw-u)); pointer-events: auto; cursor: pointer;
	box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4);
	transition: opacity var(--tw-med) var(--tw-ease), width var(--tw-slow) var(--tw-ease), height var(--tw-slow) var(--tw-ease),
		left var(--tw-slow) var(--tw-ease), top var(--tw-slow) var(--tw-ease), bottom var(--tw-slow) var(--tw-ease),
		transform var(--tw-slow) var(--tw-ease), border-radius var(--tw-slow) var(--tw-ease), box-shadow var(--tw-slow) var(--tw-ease); }
.gm-map:hover { box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4), 0 0 0 2px rgba(215, 170, 98, 0.55); }
/* clicked (or N): the window opens into a big town map over a dimmed scene —
   pannable by dragging, only slightly wider than the walking view */
.gm-map.is-expanded {
	left: 50%; top: 50%; bottom: auto;
	width: min(78vw, 78vh, calc(880 * var(--tw-u))); height: min(78vw, 78vh, calc(880 * var(--tw-u)));
	transform: translate(-50%, -50%);
	border-radius: calc(8 * var(--tw-u)); padding: calc(8 * var(--tw-u));
	z-index: 26; cursor: grab;
	box-shadow: 0 24px 70px rgba(0, 0, 0, 0.6), 0 0 0 100vmax rgba(4, 10, 14, 0.62);
}
.gm-map.is-expanded:hover { box-shadow: 0 24px 70px rgba(0, 0, 0, 0.6), 0 0 0 100vmax rgba(4, 10, 14, 0.62), inset 0 0 0 1px rgba(215, 170, 98, 0.4); }
.gm-map.is-expanded .gm-map-view { border-radius: calc(4 * var(--tw-u)); }
.gm-map.is-expanded .gm-map-vig { background: radial-gradient(ellipse at 50% 46%, transparent 66%, rgba(4, 12, 20, 0.42) 100%); }
.gm-map-view { position: relative; width: 100%; height: 100%; border-radius: calc(25 * var(--tw-u)); overflow: hidden; background: #0b2c48;
	box-shadow: inset 0 0 0 1px rgba(255,255,255,0.10), inset 0 0 22px rgba(0,0,0,0.5); }
.gm-map-view canvas { position: absolute; left: 0; top: 0; width: ${ N }px; height: ${ N }px; transform-origin: 0 0; image-rendering: auto; }
.gm-map-vig { position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
	background: radial-gradient(ellipse at 50% 46%, transparent 55%, rgba(4, 12, 20, 0.5) 100%); }
.gm-map-marks { position: absolute; inset: 0; }
.gm-mk { position: absolute; left: 0; top: 0; width: 0; height: 0; }
.gm-mk > i { position: absolute; left: 0; top: 0; display: grid; place-items: center; width: calc(20 * var(--tw-u)); height: calc(20 * var(--tw-u));
	margin: calc(-10 * var(--tw-u)) 0 0 calc(-10 * var(--tw-u)); border-radius: 50%; font: 700 calc(10 * var(--tw-u)) var(--tw-font); font-style: normal;
	color: #0b1418; box-shadow: 0 1px 3px rgba(0,0,0,0.55), 0 0 0 1.5px rgba(255,255,255,0.85); }
.gm-mk > i svg { width: 64%; height: 64%; }
.gm-mk.is-joe > i { background: var(--tw-sun); }
.gm-mk.is-marta > i { background: var(--tw-aqua); }
.gm-mk.is-sari > i { background: #a8d17a; }
.gm-mk.is-home > i { background: var(--tw-coral); }
.gm-mk.is-boat > i { background: #f2efe6; }
.gm-mk.is-reef > i { background: #8de0d1; }
.gm-mk.is-isle > i { background: #8fbf6f; }
.gm-mk > b { position: absolute; left: 0; top: 0; width: 0; height: 0; border-left: calc(5 * var(--tw-u)) solid transparent; border-right: calc(5 * var(--tw-u)) solid transparent;
	border-bottom: calc(7 * var(--tw-u)) solid rgba(255,255,255,0.9); margin: calc(-19 * var(--tw-u)) 0 0 calc(-5 * var(--tw-u)); transform-origin: calc(5 * var(--tw-u)) calc(19 * var(--tw-u)); display: none; }
.gm-mk.is-edge > b { display: block; }
.gm-mk.is-edge > i { transform: scale(0.82); }
.gm-mk.is-hot > i { animation: gm-map-pulse 1.3s var(--tw-ease-io) infinite; }
@keyframes gm-map-pulse { 0%, 100% { box-shadow: 0 1px 3px rgba(0,0,0,0.55), 0 0 0 1.5px rgba(255,255,255,0.85), 0 0 0 0 rgba(255,255,255,0.6); }
	60% { box-shadow: 0 1px 3px rgba(0,0,0,0.55), 0 0 0 1.5px rgba(255,255,255,0.85), 0 0 0 calc(10 * var(--tw-u)) rgba(255,255,255,0); } }
.gm-map-me { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
.gm-map-me svg { position: absolute; width: calc(18 * var(--tw-u)); height: calc(18 * var(--tw-u)); left: calc(-9 * var(--tw-u)); top: calc(-10 * var(--tw-u));
	filter: drop-shadow(0 1px 2px rgba(0,0,0,0.6)); }
.gm-map-n { position: absolute; left: 0; top: 0; width: calc(14 * var(--tw-u)); height: calc(14 * var(--tw-u)); margin: calc(-7 * var(--tw-u)) 0 0 calc(-7 * var(--tw-u));
	border-radius: 50%; display: grid; place-items: center; font: 700 calc(9 * var(--tw-u)) var(--tw-font); color: #0b1418; background: rgba(255,255,255,0.9);
	box-shadow: 0 1px 2px rgba(0,0,0,0.5); }
.gm-map-fish { position: absolute; left: 0; top: 0; width: 0; height: 0; opacity: 0; transition: opacity 600ms var(--tw-ease); }
.gm-map-fish.is-on { opacity: 0.9; }
.gm-map-fish > i { position: absolute; left: calc(-12 * var(--tw-u)); top: calc(-12 * var(--tw-u)); width: calc(24 * var(--tw-u)); height: calc(24 * var(--tw-u));
	border-radius: 50%; border: 1.5px solid rgba(var(--tw-aqua-rgb), 0.9); animation: gm-map-ring 2.2s var(--tw-ease-io) infinite; }
.gm-map-fish > i + i { animation-delay: -1.1s; }
@keyframes gm-map-ring { 0% { transform: scale(0.45); } 100% { transform: scale(1.15); border-color: rgba(var(--tw-aqua-rgb), 0); } }
.gm-map-label { position: absolute; left: 50%; bottom: calc(-2 * var(--tw-u)); transform: translate(-50%, 100%); padding-top: calc(4 * var(--tw-u));
	font: 500 var(--tw-fs-xs) var(--tw-mono); color: var(--tw-ink-3); white-space: nowrap; text-shadow: 0 1px 2px rgba(0,0,0,0.7); display: none; }
.gm-map.is-expanded .gm-map-label { display: block; }
/* short windows: stay clear of the depth tape on the middle-left rail */
@media (max-height: 820px) { .gm-map { width: calc(156 * var(--tw-u)); height: calc(156 * var(--tw-u)); border-radius: calc(24 * var(--tw-u)); }
	.gm-map-view { border-radius: calc(19 * var(--tw-u)); } }
@media (max-width: 640px) { .gm-map { width: calc(128 * var(--tw-u)); height: calc(128 * var(--tw-u)); border-radius: calc(20 * var(--tw-u)); }
	.gm-map-view { border-radius: calc(15 * var(--tw-u)); } }
@media (prefers-reduced-motion: reduce) { .gm-mk.is-hot > i, .gm-map-fish > i { animation: none; } }
`;

const ICON = {
	fish: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 12c3-4 7-6 11-6 3 0 5 2 7 4l-2 2 2 2c-2 2-4 4-7 4-4 0-8-2-11-6Zm12-1.2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z"/></svg>',
	anchor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="5" r="2"/><path d="M12 7v13M7 11h10M4 14c1 4 4 6 8 6s7-2 8-6"/></svg>',
	boat: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3v9H6l6-9Zm1 2 5 7h-5V5ZM3 14h18l-3 5H6l-3-5Z"/></svg>',
	home: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 3 10.2V21h6.4v-5.6h5.2V21H21V10.2Z"/></svg>',
	basket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16l-1.5 10.5h-13L4 9Z"/><path d="M8.5 9 12 3.6 15.5 9"/></svg>',
	reef: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18c2.4-1.8 4.8-1.8 7.2 0s4.8 1.8 7.2 0 3.2-1.8 3.6-1.8"/><path d="M7 14c0-2 1.1-3.2 2.5-4.2M12 14c0-2.4.6-4.2 2-5.8M17 14c.1-1.6.7-2.8 1.7-3.7"/></svg>',
	isle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19c3-1.5 6-1.5 9 0s6 1.5 9 0"/><path d="M12 19v-6"/><path d="M12 13c0-3 2-5 5-5 0 3-2 5-5 5Z"/><path d="M12 15c0-2.4-1.6-4-4-4 0 2.4 1.6 4 4 4Z"/></svg>',
};

const h = ( tag, cls, html ) => {

	const e = document.createElement( tag );
	if ( cls ) e.className = cls;
	if ( html !== undefined ) e.innerHTML = html;
	return e;

};

const mix = ( a, b, t ) => [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * t, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * t, a[ 2 ] + ( b[ 2 ] - a[ 2 ] ) * t ];
const sat = ( x ) => Math.min( 1, Math.max( 0, x ) );
const smooth = ( e0, e1, x ) => {

	const t = sat( ( x - e0 ) / ( e1 - e0 ) );
	return t * t * ( 3 - 2 * t );

};

// map palette (sRGB 0..255)
const C = {
	deep: [ 12, 44, 78 ], mid: [ 22, 104, 150 ], shallow: [ 62, 186, 190 ], foam: [ 186, 232, 226 ],
	grassSea: [ 34, 110, 108 ], rubble: [ 30, 84, 104 ],
	sand: [ 232, 216, 172 ], wet: [ 206, 190, 150 ], grass: [ 128, 160, 88 ], scrub: [ 88, 128, 64 ], forest: [ 52, 92, 50 ],
	rock: [ 132, 134, 126 ], path: [ 205, 182, 136 ], scarp: [ 176, 146, 104 ], pad: [ 196, 184, 162 ],
};

export class Minimap {

	constructor( parent, game ) {

		this.game = game;
		const style = h( 'style' );
		style.textContent = CSS;
		document.head.append( style );

		this.el = h( 'div', 'gm-map tw-glass tw-interactive', `<div class="gm-map-view"><canvas width="${ N }" height="${ N }"></canvas><div class="gm-map-vig"></div>
			<div class="gm-map-marks"></div>
			<div class="gm-map-me"><svg viewBox="0 0 24 24"><path d="M12 2 20 21 12 16.5 4 21Z" fill="#fff" stroke="#0b1418" stroke-width="1.4" stroke-linejoin="round"/></svg></div></div>` );
		this.el.setAttribute( 'aria-hidden', 'false' );
		this.view = this.el.querySelector( '.gm-map-view' );
		this.canvas = this.el.querySelector( 'canvas' );
		this.marks = this.el.querySelector( '.gm-map-marks' );
		parent.append( this.el );

		// click the window (or press N) to open the big town map; click again / N to fold it away.
		// While open it can be dragged to look at other parts of the island — a drag
		// suppresses the click that would otherwise fold it straight back up.
		this.expanded = false;
		this._pan = { x: 0, z: 0 };   // world-metre offset of the big map's centre from the player
		this._drag = null;
		this._suppressClick = false;
		this.el.addEventListener( 'click', ( e ) => {

			e.stopPropagation();
			if ( this._suppressClick ) { this._suppressClick = false; return; }
			this.setExpanded( ! this.expanded );

		} );
		this.el.addEventListener( 'pointerdown', ( e ) => {

			if ( ! this.expanded || e.button !== 0 ) return;
			this._drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 };
			try { this.el.setPointerCapture( e.pointerId ); } catch ( err ) { /* older browsers */ }

		} );
		this.el.addEventListener( 'pointermove', ( e ) => {

			const d = this._drag;
			if ( ! d || e.pointerId !== d.id ) return;
			const dx = e.clientX - d.x, dy = e.clientY - d.y;
			d.x = e.clientX; d.y = e.clientY;
			d.moved += Math.abs( dx ) + Math.abs( dy );
			this._panBy( dx, dy );

		} );
		const endDrag = ( e ) => {

			const d = this._drag;
			if ( ! d || e.pointerId !== d.id ) return;
			this._suppressClick = d.moved > 4;
			this._drag = null;
			this._setStyle( this.el, 'cursor', '' );
			try { this.el.releasePointerCapture( e.pointerId ); } catch ( err ) { /* already released */ }

		};
		this.el.addEventListener( 'pointerup', endDrag );
		this.el.addEventListener( 'pointercancel', endDrag );

		const mk = ( kind, icon, label ) => {

			const e = h( 'div', 'gm-mk is-' + kind, `<b></b><i>${ icon }</i>${ label ? `<span class="gm-map-label">${ label }</span>` : '' }` );
			this.marks.append( e );
			return { el: e, arrow: e.firstChild };

		};

		this.markers = [
			{ id: 'joe', ...mk( 'joe', ICON.fish ), pos: () => ( { x: STAND.x, z: STAND.z } ) },
			{ id: 'marta', ...mk( 'marta', ICON.anchor ), pos: () => ( { x: CHANDLERY.x, z: CHANDLERY.z } ) },
			{ id: 'boatshop', ...mk( 'boatshop', ICON.boat, 'Toko Kapal' ), pos: () => ( { x: BOAT_SHOP.x, z: BOAT_SHOP.z } ) },
			{ id: 'sari', ...mk( 'sari', ICON.basket ), pos: () => ( { x: SARI.x, z: SARI.z } ) },
			// our own house (village spec "A" — the one with the bed and the front door)
			{ id: 'home', ...mk( 'home', ICON.home ), pos: () => {

				const list = game.app.village && game.app.village.buildings;
				const b = list && list.find( ( q ) => q.name === 'A' );
				return b ? { x: b.x, z: b.z } : { x: 13.5, z: - 106.5 };

			} },
			{ id: 'reef', ...mk( 'reef', ICON.reef ), pos: () => ( { x: WORLD.reef.center.x, z: WORLD.reef.center.z } ) },
			// the satellite islets: named markers so a boat trip out has a destination on the map
			...ISLANDS.map( ( isl, i ) => ( {
				id: 'isle' + i, ...mk( 'isle', ICON.isle, isl.name ),
				pos: () => ( { x: isl.x, z: isl.z } ),
			} ) ),
			{ id: 'boat', ...mk( 'boat', ICON.boat ), pos: () => {

				const b = game.app.boatCtl;
				return b ? { x: b.position.x, z: b.position.z } : null;

			}, hideWhen: () => {

				const p = game.app.player;
				return p.mode === 'boat' || p.mode === 'deck';

			} },
		];
		this.north = h( 'div', 'gm-map-n', 'N' );
		this.marks.append( this.north );
		this.fish = [ h( 'div', 'gm-map-fish', '<i></i><i></i>' ), h( 'div', 'gm-map-fish', '<i></i><i></i>' ) ];
		this.fish.forEach( ( f ) => this.marks.prepend( f ) );
		this._fishPts = [];
		this._fishT = 0;

		this.radiusM = 110; // world radius shown (m), eased between on foot and at sea
		this._hot = new Set();
		this._size = 0;
		this._bake = { row: 0, ctx: this.canvas.getContext( '2d' ), img: null, h: null, done: false };
		this._bake.img = this._bake.ctx.createImageData( N, N );
		this._bake.h = new Float32Array( N * N );
		// the view's size, kept by a ResizeObserver (reading clientWidth per frame forces a style +
		// layout pass right after last frame's transform writes)
		this._viewSize = - 1;
		if ( typeof ResizeObserver !== 'undefined' ) {

			this._ro = new ResizeObserver( () => {

				this._viewSize = this.view.clientWidth;

			} );
			this._ro.observe( this.view );

		}

	}

	// style writes only when the value changes
	_setStyle( el, prop, value ) {

		const k = '__gm_' + prop;
		if ( el[ k ] === value ) return;
		el[ k ] = value;
		el.style[ prop ] = value;

	}

	_toggle( el, cls, on ) {

		const k = '__gm_c_' + cls;
		if ( el[ k ] === on ) return;
		el[ k ] = on;
		el.classList.toggle( cls, on );

	}

	highlight( ids = [] ) {

		this._hot = new Set( ids );
		for ( const m of this.markers ) this._toggle( m.el, 'is-hot', this._hot.has( m.id ) );

	}

	// the big map: a click on the window or the N key opens / folds it
	setExpanded( on ) {

		on = !! on;
		if ( this.expanded === on ) return;
		this.expanded = on;
		this._pan.x = 0; this._pan.z = 0;
		this._toggle( this.el, 'is-expanded', on );

	}

	// drag the big map: screen px -> world metres along the current view basis.
	// Dragging right pulls the view left, so the ground under the cursor stays put.
	_panBy( dx, dy ) {

		const f = this._f;
		if ( ! f ) return;
		const p = this.game.app.player.position;
		// desired centre shift: -right*(dx/kpm) + forward*(dy/kpm)
		let cx = p.x + this._pan.x + ( - dx * f.rx + dy * f.fx ) / f.kpm;
		let cz = p.z + this._pan.z + ( - dx * f.rz + dy * f.fz ) / f.kpm;
		// keep the centre inside the baked island window (with a margin)
		const m = 80;
		cx = Math.min( Math.max( cx, X0 + m ), X0 + EXT - m );
		cz = Math.min( Math.max( cz, Z0 + m ), Z0 + EXT - m );
		this._pan.x = cx - p.x; this._pan.z = cz - p.z;

	}

	// ---- bake (chunked)
	_bakeStep() {

		const B = this._bake;
		if ( B.done ) return;
		const T = this.game.app.terrainData;
		const res = T.res, tex = T.texel, org = T.origin;
		const idx = ( x, z ) => {

			const i = Math.floor( ( x - org ) / tex ), j = Math.floor( ( z - org ) / tex );
			return i < 0 || j < 0 || i >= res || j >= res ? - 1 : j * res + i;

		};

		const d = B.img.data;
		const end = Math.min( N, B.row + ROWS_PER_FRAME );
		for ( let py = B.row; py < end; py ++ ) for ( let px = 0; px < N; px ++ ) {

			const x = X0 + ( px + 0.5 ) / PPM, z = Z0 + ( py + 0.5 ) / PPM;
			const hgt = T.heightAt( x, z );
			B.h[ py * N + px ] = hgt;
			const k = idx( x, z );
			let c;
			if ( hgt < 0 ) {

				const dep = - hgt;
				c = dep < 6 ? mix( C.shallow, C.mid, smooth( 0.3, 6, dep ) ) : mix( C.mid, C.deep, smooth( 6, 40, dep ) );
				if ( k >= 0 ) {

					c = mix( c, C.grassSea, ( T.seagrass[ k ] / 255 ) * 0.55 );
					c = mix( c, C.rubble, ( T.rubble[ k ] / 255 ) * 0.6 );

				}

				c = mix( c, C.foam, smooth( 0.5, 0.0, dep ) * 0.45 );

			} else {

				const rock = k >= 0 ? T.rock[ k ] : 0, sand = k >= 0 ? T.sand[ k ] / 255 : 0;
				c = mix( C.grass, C.scrub, smooth( 4, 16, hgt ) );
				c = mix( c, C.forest, smooth( 12, 40, hgt ) );
				c = mix( c, C.sand, Math.max( sand, smooth( 1.6, 0.4, hgt ) ) );
				c = mix( c, C.wet, smooth( 0.5, 0.0, hgt ) * 0.6 );
				c = mix( c, C.rock, smooth( 0.35, 0.7, rock ) );
				if ( k >= 0 ) {

					c = mix( c, C.path, ( T.path[ k ] / 255 ) * 0.85 );
					c = mix( c, C.scarp, ( T.scarp[ k ] / 255 ) * 0.5 );

				}

				// hill shading, light from the north-west
				const e = 2.5;
				const gx = ( T.heightAt( x + e, z ) - T.heightAt( x - e, z ) ) / ( 2 * e );
				const gz = ( T.heightAt( x, z + e ) - T.heightAt( x, z - e ) ) / ( 2 * e );
				const nl = ( - gx * - 0.6 + - gz * - 0.6 + 1 * 0.53 ) / Math.sqrt( gx * gx + gz * gz + 1 );
				const s = 0.7 + 0.45 * sat( nl / 0.53 );
				c = [ c[ 0 ] * s, c[ 1 ] * s, c[ 2 ] * s ];

			}

			const o = ( py * N + px ) * 4;
			d[ o ] = c[ 0 ]; d[ o + 1 ] = c[ 1 ]; d[ o + 2 ] = c[ 2 ]; d[ o + 3 ] = 255;

		}

		B.row = end;
		if ( B.row < N ) return;

		// coastline: a thin pale line where the height crosses sea level
		for ( let py = 1; py < N - 1; py ++ ) for ( let px = 1; px < N - 1; px ++ ) {

			const i = py * N + px, a = B.h[ i ] >= 0;
			if ( a && ( B.h[ i - 1 ] < 0 || B.h[ i + 1 ] < 0 || B.h[ i - N ] < 0 || B.h[ i + N ] < 0 ) ) {

				const o = i * 4;
				d[ o ] = d[ o ] * 0.3 + 245 * 0.7; d[ o + 1 ] = d[ o + 1 ] * 0.3 + 241 * 0.7; d[ o + 2 ] = d[ o + 2 ] * 0.3 + 228 * 0.7;

			}

		}

		const ctx = B.ctx;
		ctx.putImageData( B.img, 0, 0 );
		const P = ( x, z ) => [ ( x - X0 ) * PPM, ( z - Z0 ) * PPM ];

		// village pads (house footprints)
		ctx.fillStyle = `rgb(${ C.pad.join( ',' ) })`;
		for ( const p of T.pads || [] ) {

			const [ cx, cy ] = P( p.x, p.z );
			const r = Math.max( 1.5, p.radius * 0.8 * PPM );
			ctx.fillRect( cx - r, cy - r, 2 * r, 2 * r );

		}

		// the pier and its head
		const W = WORLD.pier;
		ctx.fillStyle = '#d9c7a0';
		ctx.strokeStyle = 'rgba(40, 30, 20, 0.55)';
		ctx.lineWidth = 0.6;
		const [ px0, pz0 ] = P( W.x - Math.max( W.width, 3 ) / 2, W.zStart );
		const [ px1, pz1 ] = P( W.x + Math.max( W.width, 3 ) / 2, W.zEnd );
		ctx.fillRect( px0, pz0, px1 - px0, pz1 - pz0 );
		ctx.strokeRect( px0, pz0, px1 - px0, pz1 - pz0 );
		const [ hx0, hz0 ] = P( W.x - W.headWidth / 2, W.zEnd - W.headDepth );
		const [ hx1, hz1 ] = P( W.x + W.headWidth / 2, W.zEnd );
		ctx.fillRect( hx0, hz0, hx1 - hx0, hz1 - hz0 );
		ctx.strokeRect( hx0, hz0, hx1 - hx0, hz1 - hz0 );
		B.done = true;
		B.img = null;

	}

	// ---- per frame
	update( dt ) {

		this._bakeStep();
		const app = this.game.app, cam = app.camera, p = app.player;
		// N folds / opens the big map (works even with the pointer locked)
		if ( app.input && app.input.hit( 'map' ) ) this.setExpanded( ! this.expanded );
		if ( this._viewSize < 0 || ! this._ro ) this._viewSize = this.view.clientWidth;
		const size = this._viewSize;
		if ( ! size ) return;
		const R = size / 2;

		// forward (xz) of the view
		const e = cam.matrixWorld.elements;
		let fx = - e[ 8 ], fz = - e[ 10 ];
		const fl = Math.hypot( fx, fz );
		if ( fl < 1e-4 ) {

			fx = 0; fz = - 1;

		} else {

			fx /= fl; fz /= fl;

		}

		const rx = - fz, rz = fx; // right
		const x = cam.position.x, z = cam.position.z;

		// zoom: close on foot, wider at sea — the big map only widens a little and
		// can be dragged around instead of locking the view to the player
		const base = ( p.mode === 'boat' || p.mode === 'deck' || p.mode === 'swim' ? 240 : 110 );
		const want = this.expanded ? base * 2.1 : base;
		this.radiusM += ( want - this.radiusM ) * ( 1 - Math.exp( - dt * 1.5 ) );
		const kpm = R / this.radiusM; // css px per metre
		// the view centre: the camera, plus the drag offset while the big map is open
		const cx = x + ( this.expanded ? this._pan.x : 0 );
		const cz = z + ( this.expanded ? this._pan.z : 0 );
		this._f = { fx, fz, rx, rz, kpm };

		// map: the centre at the middle, forward up
		const rot = - Math.PI / 2 - Math.atan2( fz, fx );
		const s = kpm / PPM;
		this._setStyle( this.canvas, 'transform', `translate(${ R }px, ${ R }px) rotate(${ rot }rad) scale(${ s }) translate(${ - ( cx - X0 ) * PPM }px, ${ - ( cz - Z0 ) * PPM }px)` );

		const place = ( el, dx, dz, edgeInset, arrow ) => {

			let sx = ( dx * rx + dz * rz ) * kpm, sy = - ( dx * fx + dz * fz ) * kpm;
			const r = Math.hypot( sx, sy ), max = R - edgeInset;
			const edge = r > max;
			if ( edge ) {

				sx *= max / r; sy *= max / r;

			}

			this._setStyle( el, 'transform', `translate(${ R + sx }px, ${ R + sy }px)` );
			if ( arrow && edge ) this._setStyle( arrow, 'transform', `rotate(${ Math.atan2( sx, - sy ) }rad)` );
			return edge;

		};

		for ( const m of this.markers ) {

			const q = m.pos();
			const hide = ! q || ( m.hideWhen && m.hideWhen() );
			this._setStyle( m.el, 'display', hide ? 'none' : '' );
			if ( hide ) continue;
			const edge = place( m.el, q.x - cx, q.z - cz, 12, m.arrow );
			this._toggle( m.el, 'is-edge', edge );

		}

		// the N on the rim
		place( this.north, 0, - 1e6, 9 );

		// fish finder: the richest water nearby, refreshed now and then
		const finder = this.game.state.stats.finder;
		this._fishT -= dt;
		if ( finder && this._fishT <= 0 ) {

			this._fishT = 1.5;
			this._fishPts = this._richest( x, z, this.radiusM * 0.85 );

		}

		for ( let i = 0; i < this.fish.length; i ++ ) {

			const q = finder ? this._fishPts[ i ] : null;
			this._toggle( this.fish[ i ], 'is-on', !! q );
			if ( q ) place( this.fish[ i ], q.x - cx, q.z - cz, 14 );

		}

	}

	// the two richest points on a coarse polar grid around (x, z), at least 25 m apart
	_richest( x, z, r ) {

		const g = this.game, T = g.app.terrainData;
		const pts = [];
		for ( let ring = 1; ring <= 3; ring ++ ) for ( let a = 0; a < 12; a ++ ) {

			const ang = ( a / 12 ) * Math.PI * 2 + ring * 0.4, d = r * ring / 3;
			const px = x + Math.cos( ang ) * d, pz = z + Math.sin( ang ) * d;
			const depth = - T.heightAt( px, pz );
			if ( depth < 1 ) continue;
			const hab = g.habitatAtPoint( px, pz, depth );
			let rich = 0;
			for ( const k in hab ) rich += hab[ k ];
			if ( rich > 0.7 ) pts.push( { x: px, z: pz, rich } );

		}

		pts.sort( ( a, b ) => b.rich - a.rich );
		const out = [];
		for ( const q of pts ) if ( out.every( ( o ) => Math.hypot( o.x - q.x, o.z - q.z ) > 25 ) ) {

			out.push( q );
			if ( out.length === 2 ) break;

		}

		return out;

	}

}
