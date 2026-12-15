import { Group, Mesh, Vector3 } from '../engine/index.js';
import { prepare, mergePrepared, sphere, box, rod, mat4 } from '../world/boat/GeoKit.js';
import { createPropMaterial } from './GameMaterials.js';
import { WORLD } from '../world/WorldLayout.js';
import { ITEMS } from './FishTable.js';

const TAU = Math.PI * 2;
const V = ( x, y, z ) => new Vector3( x, y, z );

// ------------------------------------------------------------------ pickup meshes
// Small merged-geometry props in the same style as the villager figures: a handful of
// primitives with per-part colours, a few variants per kind so no two look identical.

function coralGeo( rng ) {

	const P = [];
	const add = ( g, o ) => P.push( prepare( g, o ) );
	const cols = [ 0xe87a8a, 0xe8a05a, 0xc88ae0, 0x7ac8b0 ];
	add( sphere( 0.14, 10, 7 ), { color: 0x8a7a62, rough: 0.95, matrix: mat4( 0, 0.01, 0, 0, 0, 0, 1, 0.45, 1 ) } );
	const n = 5 + ( ( rng() * 3 ) | 0 );
	for ( let i = 0; i < n; i ++ ) {

		const a = rng() * TAU;
		const h = 0.28 + rng() * 0.4;
		const tx = Math.cos( a ) * ( 0.04 + rng() * 0.12 ), tz = Math.sin( a ) * ( 0.04 + rng() * 0.12 );
		add( rod( V( 0, 0.03, 0 ), V( tx, h, tz ), 0.022, 6, 0.007 ), { color: cols[ i % cols.length ], rough: 0.65 } );
		add( sphere( 0.018, 6, 5 ), { color: 0xf6d8c8, rough: 0.55, matrix: mat4( tx, h + 0.01, tz ) } );

	}
	return mergePrepared( P );

}

function shellGeo( rng ) {

	const P = [];
	const add = ( g, o ) => P.push( prepare( g, o ) );
	const body = [ 0xf2d8c0, 0xe8b8d0, 0xd8c8e8 ][ ( rng() * 3 ) | 0 ];
	add( sphere( 0.13, 12, 8 ), { color: body, rough: 0.5, matrix: mat4( 0, 0.05, 0, 0, rng() * TAU, 0, 1, 0.55, 1.3 ) } );
	add( sphere( 0.05, 8, 6 ), { color: 0xf8e8d8, rough: 0.45, matrix: mat4( 0, 0.1, - 0.13, 0.5, 0, 0, 1, 0.7, 1 ) } );
	return mergePrepared( P );

}

function glassGeo( rng ) {

	const cols = [ 0x8fd8c8, 0x9ac8e8, 0xd8c898, 0xb8a8e0 ];
	return mergePrepared( [ prepare( box( 0.13, 0.045, 0.09 ), {
		color: cols[ ( rng() * cols.length ) | 0 ], rough: 0.15,
		matrix: mat4( 0, 0.03, 0, rng() * 0.6 - 0.3, rng() * TAU, rng() * 0.6 - 0.3 ),
	} ) ] );

}

function starGeo( rng ) {

	const P = [];
	const add = ( g, o ) => P.push( prepare( g, o ) );
	const col = [ 0xe07a3a, 0xd8684a, 0xe8a03a ][ ( rng() * 3 ) | 0 ];
	add( sphere( 0.07, 10, 6 ), { color: col, rough: 0.7, matrix: mat4( 0, 0.035, 0, 0, 0, 0, 1, 0.45, 1 ) } );
	for ( let i = 0; i < 5; i ++ ) {

		const a = ( i / 5 ) * TAU;
		add( box( 0.2, 0.025, 0.075 ), { color: col, rough: 0.7, matrix: mat4( Math.cos( a ) * 0.13, 0.03, Math.sin( a ) * 0.13, 0, - a, 0 ) } );

	}
	return mergePrepared( P );

}

function pearlGeo() {

	const P = [];
	P.push( prepare( sphere( 0.1, 12, 8 ), { color: 0xe8c8d0, rough: 0.6, matrix: mat4( 0, 0.02, 0, 0, 0, 0, 1, 0.5, 1 ) } ) );
	P.push( prepare( sphere( 0.05, 10, 8 ), { color: 0xf8f4ee, rough: 0.15, metal: 0.1, matrix: mat4( 0, 0.055, 0 ) } ) );
	return mergePrepared( P );

}

const BUILDERS = { coral: coralGeo, shell: shellGeo, seaglass: glassGeo, starfish: starGeo, pearl: pearlGeo };

function pickWeighted( table ) {

	let r = Math.random(), acc = 0;
	for ( const [ id, w ] of table ) {

		acc += w;
		if ( r < acc ) return id;

	}
	return table[ table.length - 1 ][ 0 ];

}

export class SeaFinds {

	constructor( { scene, terrain = null, floorAt = null, reef = null } = {} ) {

		this.terrain = terrain;
		this.floorAt = floorAt || ( ( x, z ) => ( terrain ? terrain.heightAt( x, z ) : 0 ) );
		this.group = new Group();
		this.group.name = 'SeaFinds';
		this.material = createPropMaterial( 'seaFinds' );
		this.material.underwaterLighting = 'lite';
		this.geos = {};
		// only the five dive-find species have scatter meshes — backpack goods
		// (bottles, food, tools, …) are not things you dive for
		for ( const id of Object.keys( BUILDERS ) ) this.geos[ id ] = [ 0, 1, 2 ].map( () => BUILDERS[ id ]( Math.random ) );
		this.items = [];
		this._scatter( reef );
		if ( scene ) scene.add( this.group );

	}

	_add( item, x, z ) {

		const y = this.floorAt( x, z );
		// keep a little room between pickups so they don't stack on one spot
		for ( const o of this.items ) {

			const dx = o.x - x, dz = o.z - z;
			if ( dx * dx + dz * dz < 0.64 ) return;

		}
		const geos = this.geos[ item ];
		const mesh = new Mesh( geos[ ( Math.random() * geos.length ) | 0 ], this.material );
		mesh.scale.setScalar( 0.8 + Math.random() * 0.5 );
		mesh.rotation.y = Math.random() * TAU;
		mesh.position.set( x, y + 0.02, z );
		this.group.add( mesh );
		this.items.push( { item, x, y, z, mesh, taken: false } );

	}

	// coral & reef creatures on the reef beds, shells & sea glass on the sandy shallows
	_scatter( reef ) {

		const center = reef ? reef.center : WORLD.reef.center;
		const radius = reef ? reef.radius : WORLD.reef.radius;
		const place = ( item, x, z, lo, hi ) => {

			const y = this.floorAt( x, z );
			if ( y <= - lo && y >= - hi ) this._add( item, x, z );

		};
		const reefTable = [ [ 'coral', 0.36 ], [ 'starfish', 0.24 ], [ 'shell', 0.16 ], [ 'seaglass', 0.16 ], [ 'pearl', 0.08 ] ];
		for ( let i = 0; i < 22; i ++ ) {

			const a = Math.random() * TAU, r = radius * Math.sqrt( Math.random() ) * 0.9;
			place( pickWeighted( reefTable ), center.x + Math.cos( a ) * r, center.z + Math.sin( a ) * r, 1.4, 11 );

		}
		const shoreTable = [ [ 'shell', 0.45 ], [ 'seaglass', 0.4 ], [ 'starfish', 0.15 ] ];
		for ( let i = 0; i < 14; i ++ ) {

			place( pickWeighted( shoreTable ), 36 + Math.random() * 38, - 66 + Math.random() * 96, 1.2, 6.5 );

		}

	}

	nearest( pos, reach ) {

		let best = null, bestD2 = Infinity;
		const r2 = ( reach + 0.7 ) * ( reach + 0.7 );
		for ( let i = 0; i < this.items.length; i ++ ) {

			const it = this.items[ i ];
			if ( it.taken ) continue;
			const dx = it.x - pos.x, dy = it.y - pos.y, dz = it.z - pos.z;
			const d2 = dx * dx + dy * dy + dz * dz;
			if ( d2 < r2 && d2 < bestD2 ) {

				bestD2 = d2;
				best = { index: i, item: it.item };

			}

		}
		return best;

	}

	collect( index ) {

		const it = this.items[ index ];
		if ( ! it || it.taken ) return;
		it.taken = true;
		it.mesh.visible = false;

	}

}
