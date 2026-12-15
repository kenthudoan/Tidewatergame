import { Group, Mesh, Vector3 } from '../engine/index.js';
import { prepare, mergePrepared, box, cylinder, sphere, rod, mat4, torus } from '../world/boat/GeoKit.js';
import { createPropMaterial, PAT } from './GameMaterials.js';
import { Vendor } from './Vendor.js';

// The secret chandlery behind the village: a lean shack up the west ridge where
// Pak Joko sells boats. First-time fishers have no hull until they find this
// place — the old wooden boat is the only thing on the floor until the
// fishing boat and the big trawler are earned (Boats.js).
export const BOAT_SHOP = { x: - 45, z: - 140, yaw: 1.3 }; // faces back toward the village

export class BoatShop {

	constructor( { scene, terrain, colliders, material = null } ) {

		const y = terrain.heightAt( BOAT_SHOP.x, BOAT_SHOP.z );
		this.material = material || createPropMaterial( 'boatshop' );
		this.group = new Group();
		this.group.name = 'BoatShop';
		this.group.position.set( BOAT_SHOP.x, y, BOAT_SHOP.z );
		this.group.rotation.y = BOAT_SHOP.yaw;
		scene.add( this.group );

		const mesh = new Mesh( buildShop(), this.material );
		mesh.name = 'BoatShopStall';
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		this.group.add( mesh );

		// Pak Joko stands a step in front of the counter, facing the approach
		const local = new Vector3( 0, 0, - 0.9 ).applyAxisAngle( new Vector3( 0, 1, 0 ), BOAT_SHOP.yaw );
		const vx = BOAT_SHOP.x + local.x, vz = BOAT_SHOP.z + local.z;
		this.vendor = new Vendor( {
			name: 'Pak Joko · Old Boat Sales',
			kind: 'shop',
			position: new Vector3( vx, terrain.heightAt( vx, vz ), vz ),
			yaw: BOAT_SHOP.yaw,
			radius: 3.2,
			greeting: 'Kapal? Lama, baru, atau yang gede buat jauh-jauh? Semua di sini.',
			material: this.material,
			// realistic character (Rocketbox, MIT): the stand-in shows until it has loaded
			character: { url: ( ( import.meta.env && import.meta.env.BASE_URL ) || '/' ) + 'models/characters/mako.glb', idle: 'idle_neutral_01', talk: 'gestic_talk_neutral_01', greet: 'wave_01' },
			look: { shirt: 0x4a5d3a, trousers: 0x3a332a, apron: 0x6b4a2a, hat: 0x2c3a44, hair: 0x555049, skin: 0x8a6248 },
		} );
		// boats only — the upgrade counter stays at Marta's chandlery by the boathouse
		this.vendor.sells = [];
		this.vendor.boatSeller = true;
		scene.add( this.vendor.group );

		if ( colliders ) {

			colliders.addBox( new Vector3( BOAT_SHOP.x, y + 0.9, BOAT_SHOP.z ), new Vector3( 1.6, 0.9, 1.2 ), BOAT_SHOP.yaw, { tag: 'boatshop' } );
			// the dinghy on sawhorses out front
			const w = new Vector3( 0, 0, 1.6 ).applyAxisAngle( new Vector3( 0, 1, 0 ), BOAT_SHOP.yaw );
			colliders.addBox( new Vector3( BOAT_SHOP.x + w.x, y + 0.3, BOAT_SHOP.z + w.z ), new Vector3( 0.9, 0.3, 2.6 ), BOAT_SHOP.yaw + Math.PI / 2, { tag: 'boatshopBoat' } );

		}

	}

	update( dt, player ) {

		this.vendor.update( dt, player );

	}

}

// A lean-to shack: four posts, a corrugated roof, a counter, a half-built dinghy
// on sawhorses, rope and fuel cans — the back-alley boat dealer's workshop.
function buildShop() {

	const P = [];
	const add = ( g, o ) => P.push( prepare( g, o ) );
	let seed = 23;
	const rnd = () => ( ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647 );
	const jit = ( a ) => ( rnd() - 0.5 ) * a;
	const WOOD = ( c ) => ( { color: c, rough: 0.9, pattern: PAT.wood } );
	const WOODX = ( c ) => ( { color: c, rough: 0.9, pattern: PAT.woodX } );
	const V = ( x, y, z ) => new Vector3( x, y, z );

	// four posts and a sloped corrugated roof
	for ( const [ px, pz ] of [ [ - 1.5, - 1.1 ], [ 1.5, - 1.1 ], [ - 1.5, 1.1 ], [ 1.5, 1.1 ] ] )
		add( box( 0.12, 2.3, 0.12 ), { ...WOOD( 0x6b5638 ), matrix: mat4( px, 1.15, pz, jit( 0.02 ), 0, jit( 0.02 ) ) } );
	for ( let i = 0; i < 5; i ++ ) {

		const z = - 1.15 + i * 0.575;
		add( box( 3.3, 0.03, 0.5 ), { color: 0x5a6670, rough: 0.6, metal: 0.4, pattern: PAT.rusty, matrix: mat4( 0, 2.34 - Math.abs( i - 2 ) * 0.02, z, 0.32, 0, 0 ) } );

	}
	// low back wall of planks (leaves the front open to the counter)
	for ( let i = 0; i < 7; i ++ ) add( box( 0.42, 1.15, 0.05 ), { ...WOODX( [ 0x7d6a4c, 0x8a7552, 0x74613f ][ i % 3 ] ), matrix: mat4( - 1.5 + i * 0.5 + jit( 0.01 ), 0.6, - 1.05, 0, 0, jit( 0.02 ) ) } );

	// the sales counter
	for ( const s of [ - 1, 1 ] ) add( box( 0.07, 0.95, 0.5 ), { ...WOOD( 0x5d4a30 ), matrix: mat4( s * 0.9, 0.47, 0.15 ) } );
	for ( let i = 0; i < 3; i ++ ) add( box( 2.0, 0.04, 0.55 ), { ...WOODX( [ 0x9a7c52, 0x8a6c48, 0xa0845a ][ i ] ), matrix: mat4( jit( 0.02 ), 0.96, 0.15 + jit( 0.01 ), 0, jit( 0.015 ), 0 ) } );

	// a half-built dinghy on sawhorses out front (hull blocks + thwarts)
	for ( const s of [ - 1, 1 ] ) {

		for ( let i = 0; i < 4; i ++ ) add( box( 0.07, 0.4, 0.34 ), { ...WOOD( 0x6e5232 ), matrix: mat4( s * 0.42, 0.2, - 0.9 + i * 0.6 ) } );
		add( box( 0.09, 0.34, 2.1 ), { ...WOODX( 0x8a6a42 ), matrix: mat4( s * 0.34, 0.52, 0.25, 0, 0, s * 0.28 ) } );

	}
	for ( const z of [ - 0.5, 0.35 ] ) add( box( 0.78, 0.05, 0.22 ), { ...WOOD( 0x7a5c38 ), matrix: mat4( 0, 0.5, z ) } );

	// clutter: crates, a coil of rope, jerrycans, an oar leaning on the post
	for ( let i = 0; i < 3; i ++ ) add( box( 0.55, 0.4, 0.55 ), { ...WOODX( [ 0x8f7a55, 0x7c6849, 0x96815c ][ i ] ), matrix: mat4( - 1.9 + jit( 0.1 ), 0.2 + ( i === 2 ? 0.4 : 0 ), - 0.6 + i * 0.12, 0, jit( 0.4 ), jit( 0.05 ) ) } );
	for ( let i = 0; i < 3; i ++ ) add( torus( 0.22 - i * 0.02, 0.02, 6, 18 ), { color: 0xb8a06a, rough: 0.95, pattern: PAT.cloth, matrix: mat4( 1.7, 0.03 + i * 0.035, 0.7, Math.PI / 2, 0, 0 ) } );
	for ( let i = 0; i < 2; i ++ ) add( box( 0.2, 0.36, 0.32 ), { color: i ? 0x8a2a1a : 0x2a4a2a, rough: 0.6, pattern: PAT.rusty, matrix: mat4( 1.55 + jit( 0.05 ), 0.18, - 0.35 + i * 0.4, 0, jit( 0.5 ), 0 ) } );
	add( rod( V( 1.42, 0.1, - 1.0 ), V( 1.3, 2.1, - 1.12 ), 0.025, 6 ), { color: 0x9a7448, rough: 0.85, pattern: PAT.wood } );
	add( box( 0.16, 0.5, 0.02 ), { ...WOODX( 0x9a7448 ), matrix: mat4( 1.24, 1.35, - 1.13, 0, 0.5, 0 ) } );

	// a lantern hanging from the front beam
	add( rod( V( - 0.6, 2.3, 0.9 ), V( - 0.6, 1.95, 0.9 ), 0.006, 4 ), { color: 0x2a2a2a, rough: 0.6, metal: 0.6 } );
	add( cylinder( 0.07, 0.09, 0.16, 10 ), { color: 0xd8b24a, rough: 0.4, metal: 0.5, matrix: mat4( - 0.6, 1.82, 0.9 ) } );

	return mergePrepared( P );

}
