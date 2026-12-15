import { Group, Mesh, Vector3 } from '../engine/index.js';
import { prepare, mergePrepared, cylinder, sphere, lathe, box, mat4 } from '../world/boat/GeoKit.js';
import { createPropMaterial, PAT } from './GameMaterials.js';
import { Vendor } from './Vendor.js';
import { loadStallAssets, KitBuilder, LAYER, ATLAS, place, Shapes } from './StallKit.js';

// Panadería Rosa: the village bakery on the plaza's west side. Sells fresh bait (the
// casts bite sooner), fishing line / reels / rods and the paid rod skins — the
// tackle corner of the shop. Photoscanned table, crates and shelves (StallKit, CC0);
// the loaves, pies and coffee are procedural. The menu board uses the price atlas.
export const BAKERY = { x: 33.6, z: - 111.8, yaw: 0.62 }; // faces the market plaza
export const BAIT_PRICE = 8;

export class Bakery {

	constructor( { scene, terrain, colliders, material = null } ) {

		const y = terrain.heightAt( BAKERY.x, BAKERY.z );
		this.material = material || createPropMaterial( 'bakery' );
		this.group = new Group();
		this.group.name = 'Bakery';
		this.group.position.set( BAKERY.x, y, BAKERY.z );
		this.group.rotation.y = BAKERY.yaw;
		scene.add( this.group );
		this.ready = loadStallAssets().then( ( a ) => {

			const mesh = new Mesh( buildBakeryKit( a ), a.material );
			mesh.name = 'BakeryStall';
			mesh.castShadow = true;
			this.group.add( mesh );

		} ).catch( ( e ) => {

			console.error( 'Bakery: stall assets failed, using the plain table', e );
			const mesh = new Mesh( buildTable(), this.material );
			mesh.castShadow = true;
			this.group.add( mesh );

		} );

		const local = new Vector3( 0, 0, - 0.75 ).applyAxisAngle( new Vector3( 0, 1, 0 ), BAKERY.yaw );
		const vx = BAKERY.x + local.x, vz = BAKERY.z + local.z;
		this.vendor = new Vendor( {
			name: 'Rosa · Panadería',
			kind: 'shop',
			position: new Vector3( vx, terrain.heightAt( vx, vz ), vz ),
			yaw: BAKERY.yaw,
			radius: 3.0,
			greeting: 'Fresh bread, bait for the hook, and a little tackle if you need it.',
			material: this.material,
			// a Rocketbox villager GLB: idle / talk / wave clips on the shared Bip01 rig
			character: {
				url: ( ( import.meta.env && import.meta.env.BASE_URL ) || '/' ) + 'models/characters/villagers/npc_rosa.glb',
				idle: 'idle_neutral_01', talk: 'gestic_talk_relaxed_01', greet: 'wave_01',
			},
			look: { shirt: 0xb8574a, trousers: 0x4a3b32, apron: 0xf0e6d2, hatStyle: 'none' },
		} );
		// her counter: fishing tackle plus the bait box (see GameHUD.renderShop)
		this.vendor.sells = [ 'line', 'reel', 'rod', 'skins' ];
		this.vendor.sellsBait = true;
		// the rum cake only lands on the counter once you're a trusted regular
		this.vendor.tierItems = { 3: [ 'cake' ] };
		scene.add( this.vendor.group );
		if ( colliders ) {

			colliders.addBox( new Vector3( BAKERY.x, y + 0.45, BAKERY.z ), new Vector3( 1.0, 0.45, 0.4 ), BAKERY.yaw, { tag: 'bakery' } );
			for ( const [ lx, lz, hx, hz, hy ] of [ [ 0, - 1.4, 0.62, 0.22, 0.8 ], [ 1.25, 0.2, 0.3, 0.3, 0.26 ], [ - 1.35, - 0.9, 0.15, 0.3, 0.9 ] ] ) {

				const w = new Vector3( lx, 0, lz ).applyAxisAngle( new Vector3( 0, 1, 0 ), BAKERY.yaw );
				colliders.addBox( new Vector3( BAKERY.x + w.x, y + hy, BAKERY.z + w.z ), new Vector3( hx, hy, hz ), BAKERY.yaw, { tag: 'bakeryProps' } );

			}

		}

	}

	update( dt, player ) {

		this.vendor.update( dt, player );

	}

}

// fallback when the photoscanned props can't load: a plank table with loaves,
// a pie, coffee cups and a crate of bait
function buildTable() {

	const P = [];
	const add = ( g, o ) => P.push( prepare( g, o ) );
	let seed = 23;
	const rnd = () => ( ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647 );
	const jit = ( a ) => ( rnd() - 0.5 ) * a;
	const WOODX = ( c ) => ( { color: c, rough: 0.9, pattern: PAT.woodX } );
	const WOOD = ( c ) => ( { color: c, rough: 0.9, pattern: PAT.wood } );
	for ( const x of [ - 0.75, 0.75 ] ) for ( const s of [ - 1, 1 ] ) add( box( 0.06, 0.95, 0.06 ), { ...WOOD( 0x7a5f48 ), matrix: mat4( x, 0.43, s * 0.22, s * 0.28, 0, 0 ) } );
	for ( let i = 0; i < 3; i ++ ) add( box( 2.0, 0.035, 0.26 ), { ...WOODX( [ 0x9a7f66, 0x8a6f58, 0xa5886e ][ i ] ), matrix: mat4( jit( 0.02 ), 0.9, - 0.27 + i * 0.27, 0, jit( 0.02 ), 0 ) } );
	// loaves: plump scored rolls
	for ( let i = 0; i < 4; i ++ ) {

		const lx = - 0.6 + i * 0.16;
		add( sphere( 0.075, 10, 8 ), { color: 0xc99a5e, rough: 0.75, matrix: mat4( lx, 1.02, - 0.05 + jit( 0.03 ), 0, jit( 0.6 ), 0, 1, 0.72, 1.35 ) } );

	}
	// a pie and two coffee cups
	add( cylinder( 0.11, 0.11, 0.05, 16 ), { color: 0xd8a24a, rough: 0.6, matrix: mat4( 0.35, 0.955, 0.08 ) } );
	add( cylinder( 0.115, 0.115, 0.02, 16 ), { color: 0xb5763a, rough: 0.8, matrix: mat4( 0.35, 0.985, 0.08 ) } );
	for ( const [ cx, cz ] of [ [ 0.62, - 0.12 ], [ 0.7, 0.02 ] ] ) {

		add( cylinder( 0.035, 0.03, 0.07, 10 ), { color: 0xe8e0cc, rough: 0.6, matrix: mat4( cx, 0.965, cz ) } );
		add( cylinder( 0.032, 0.032, 0.004, 10 ), { color: 0x3a2a1a, rough: 0.3, matrix: mat4( cx, 1.0, cz ) } );

	}
	// crate of bait pots and a small rod leaning on the table (the tackle corner)
	add( box( 0.4, 0.24, 0.3 ), { ...WOOD( 0x8a6f52 ), matrix: mat4( 1.2, 0.12, - 0.15, 0, 0.3, 0 ) } );
	for ( let i = 0; i < 3; i ++ ) add( cylinder( 0.045, 0.04, 0.09, 10 ), { color: [ 0x7fb3c8, 0xc88f5a, 0x9ab86a ][ i ], rough: 0.5, matrix: mat4( 1.12 + i * 0.1, 0.29, - 0.2, 0, 0, 0 ) } );
	add( cylinder( 0.008, 0.011, 1.9, 8 ), { color: 0x1c1e22, rough: 0.4, metal: 0.3, pattern: PAT.plain, matrix: mat4( - 1.05, 1.0, 0.3, 0, 0, 0.12 ) } );
	// the menu board
	add( box( 0.7, 0.5, 0.025 ), { color: 0x2a302c, rough: 0.9, matrix: mat4( 0, 0.5, 0.33, - 0.2, 0, 0 ) } );
	add( box( 0.76, 0.56, 0.02 ), { ...WOODX( 0x7a5f48 ), matrix: mat4( 0, 0.5, 0.315, - 0.2, 0, 0 ) } );
	return mergePrepared( P );

}

// ---------------------------------------------------------------- the photoscanned stall

// Local frame: table centred at the origin, Rosa behind it at z -0.75, customers at +z.
function buildBakeryKit( assets ) {

	const K = new KitBuilder( assets, 13 );
	const { DECK, SIGN, PLAIN, ROPE, FLOAT } = LAYER;
	const V = ( x, y, z ) => new Vector3( x, y, z );
	const J = ( a ) => K.jit( a );
	const tone = () => { const t = 0.88 + K.rnd() * 0.2; return [ t, t, t * 0.97 ]; };
	const top = 0.83;

	K.prop( 'WoodenTable_03', place( 0, 0, 0, 0.01 ) );
	// on the table: loaves, a pie, coffee cups, the cutting board and the bait pots
	for ( let i = 0; i < 4; i ++ ) {

		K.geometry( loafGeo(), place( - 0.62 + i * 0.17, top + 0.055, - 0.04 + J( 0.05 ), J( 0.5 ), 0, 0 ), { layer: PLAIN, color: [ 0.78, 0.6, 0.36 ], params: [ 0.7, 0 ] } );

	}
	K.geometry( pieTin(), place( 0.38, top + 0.025, 0.06 ), { layer: PLAIN, color: [ 0.75, 0.55, 0.28 ], params: [ 0.5, 0.3 ] } );
	K.geometry( pieLid(), place( 0.38, top + 0.045, 0.06 ), { layer: PLAIN, color: [ 0.85, 0.65, 0.3 ], params: [ 0.55, 0 ] } );
	for ( const [ cx, cz ] of [ [ 0.64, - 0.12 ], [ 0.72, 0.03 ] ] ) {

		K.geometry( Shapes.cylinder( 0.036, 0.031, 0.075, 12 ), place( cx, top + 0.038, cz ), { layer: PLAIN, color: [ 0.92, 0.88, 0.78 ], params: [ 0.5, 0 ] } );
		K.geometry( Shapes.cylinder( 0.033, 0.033, 0.005, 12 ), place( cx, top + 0.078, cz ), { layer: PLAIN, color: [ 0.22, 0.15, 0.1 ], params: [ 0.25, 0 ] } );

	}
	K.prop( 'wooden_cutting_board', place( - 0.05, top, - 0.2, 0.2 ) );
	// the tackle corner: three bait pots and a small rod leaning on the crate
	for ( let i = 0; i < 3; i ++ ) {

		K.geometry( Shapes.cylinder( 0.048, 0.043, 0.1, 12 ), place( 0.62 + i * 0.11, top + 0.05, - 0.16, 0, 0, 0 ), { layer: PLAIN, color: [ [ 0.45, 0.65, 0.75 ], [ 0.78, 0.52, 0.3 ], [ 0.55, 0.68, 0.38 ] ][ i ], params: [ 0.45, 0.1 ] } );

	}
	K.geometry( Shapes.cylinder( 0.004, 0.009, 1.7, 8 ), place( - 1.0, 0.85, 0.32, 0, 0, 0.14 ), { layer: PLAIN, color: [ 0.07, 0.08, 0.09 ], params: [ 0.3, 0.4 ] } );

	// display shelves behind her: jars of preserves, loaves, the menu board
	K.prop( 'wooden_display_shelves_01', place( 0, 0, - 1.4, Math.PI / 2 ) );
	const shelfY = shelfLevels( K.bounds( 'wooden_display_shelves_01' ) );
	shelfY.forEach( ( y, k ) => {

		for ( let i = 0; i < 3; i ++ ) {

			const x = - 0.35 + i * 0.35;
			if ( ( k + i ) % 3 === 0 ) K.geometry( Shapes.cylinder( 0.07, 0.07, 0.16, 14 ), place( x, y + 0.08, - 1.4 ), { layer: PLAIN, color: [ [ 0.7, 0.25, 0.2 ], [ 0.85, 0.6, 0.15 ], [ 0.35, 0.55, 0.3 ] ][ ( k + i ) % 3 ], params: [ 0.25, 0 ] } );
			else if ( ( k + i ) % 3 === 1 ) K.geometry( loafGeo(), place( x, y + 0.06, - 1.4 + J( 0.04 ), J( 0.8 ), 0, 0 ), { layer: PLAIN, color: [ 0.78, 0.6, 0.36 ], params: [ 0.7, 0 ] } );
			else K.geometry( Shapes.cylinder( 0.05, 0.05, 0.12, 12 ), place( x, y + 0.06, - 1.4 ), { layer: ROPE, color: [ 0.9, 0.86, 0.75 ], uvScale: [ 0.38, 3 ] } );

		}

	} );

	// the menu board on two posts above the shelves
	for ( const sx of [ - 1, 1 ] ) K.box( 0.09, 2.7, 0.09, place( sx * 1.08, 1.35, - 1.72, J( 0.2 ), J( 0.02 ), J( 0.02 ) ), { layer: DECK, along: 'y', color: tone() } );
	K.box( 2.3, 0.56, 0.04, place( 0, 2.28, - 1.66, 0, 0, J( 0.012 ) ), { layer: SIGN, along: 'x', uv2Rect: ATLAS.prices } );

	// a lantern under the board's left edge, crates of flour and a tub of bait by the table
	K.rope( [ V( - 0.75, 2.0, - 1.62 ), V( - 0.75, 1.86, - 1.45 ) ], 0.004 );
	K.prop( 'wooden_lantern_01', place( - 0.75, 1.36, - 1.45, 0.3 ) );
	K.prop( 'wooden_crate_01', place( 1.35, 0, - 0.75, Math.PI / 2 + 0.2 ) );
	K.prop( 'wooden_crate_02', place( 1.0, 0, 0.55, 0.4 ) );
	K.geometry( Shapes.cylinder( 0.22, 0.19, 0.3, 14 ), place( - 1.15, 0.15, 0.5 ), { layer: PLAIN, color: [ 0.35, 0.5, 0.55 ], params: [ 0.6, 0.2 ] } );
	for ( let i = 0; i < 5; i ++ ) K.geometry( Shapes.sphere( 0.035, 8, 6 ), place( - 1.15 + J( 0.2 ), 0.33, 0.5 + J( 0.2 ) ), { layer: PLAIN, color: [ 0.5, 0.7, 0.4 ], params: [ 0.5, 0 ] } );

	return K.build();

}

// shelf board heights of the display shelves (y of each board's top), from its bounds
function shelfLevels( b ) {

	const h = b.max[ 1 ];
	return [ 0.08, 0.36, 0.64, 0.92, 1.2 ].map( ( f ) => f * h / 1.556 ).filter( ( y ) => y < h - 0.1 );

}

// a scored bread loaf: fat lathe body, slightly tapered at the ends
function loafGeo() {

	const pts = [];
	for ( let i = 0; i <= 12; i ++ ) {

		const t = i / 12, e = Math.min( 1, Math.min( t, 1 - t ) / 0.3 );
		pts.push( [ 0.001 + 0.085 * Math.sqrt( e * ( 2 - e ) ), ( t - 0.5 ) * 0.26 ] );

	}

	return Shapes.lathe( pts, 12 );

}

// a pie: fluted tin and a domed lid (two kit pieces)
function pieTin() {

	return Shapes.cylinder( 0.12, 0.11, 0.05, 18 );

}

function pieLid() {

	return Shapes.lathe( [ [ 0.001, 0.0 ], [ 0.07, 0.012 ], [ 0.11, 0.04 ], [ 0.125, 0.055 ] ], 16 );

}
