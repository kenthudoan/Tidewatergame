import { Group, Mesh, Vector3, Color, Matrix4 } from '../engine/index.js';
import { prepare, mergePrepared, box, cylinder, sphere, lathe, mat4 } from '../world/boat/GeoKit.js';
import { createPropMaterial, PAT } from './GameMaterials.js';
import { ITEMS } from './FishTable.js';
import { Vendor } from './Vendor.js';
import { binds, keyLabel, interactKey } from '../core/Keybinds.js';

// Survival layer on top of the world: the beach campfire (fill bottles with seawater,
// boil them here — it needs the lighter from Rosa's counter), loose pickups you can
// grab and throw, chopping / foraging nodes, and the build-your-own cottage flow
// (ghost footprint -> foundation -> haul materials -> finished house).
//
// Everything the player changes persists through GameState.world: the lit fire, the
// buildings, which trees were felled and which rocks were mined out.

export const CAMPFIRE = { x: 24, z: - 54 };
// Sari's stall in the market plaza — she is the one selling bottles, food and tools
// Sari is behind the counter of the actual market stall, not in the middle of
// the plaza. The customer side is +z, so this is on the sheltered back side.
export const SARI = { x: 40.2, z: - 114.15 };
export const BUILD_COST = { wood: 24, stone: 10, fiber: 8 };
export const BUILD_COST_TEXT = `${ BUILD_COST.wood } driftwood · ${ BUILD_COST.stone } stone · ${ BUILD_COST.fiber } fiber`;
const HOUSE_CELL_W = 2.15, HOUSE_CELL_D = 1.75;
const WALL_H = 2.7;
const DEFAULT_PLAN = [ '0,0', '1,0', '2,0', '0,1', '1,1', '2,1', '0,2', '1,2', '2,2' ];

// A compact 3×3 blueprint is enough to make a cabin footprint feel personal
// without producing impossible roofs or corrupting saved worlds. Entries are
// stored as "column,row" strings so they are small and serialisable.
function planCells( def = null ) {

	const raw = Array.isArray( def?.plan ) ? def.plan : DEFAULT_PLAN;
	const seen = new Set();
	for ( const key of raw ) {

		if ( ! /^([0-2]),([0-2])$/.test( key ) ) continue;
		seen.add( key );

	}
	if ( ! seen.size ) DEFAULT_PLAN.forEach( ( key ) => seen.add( key ) );
	if ( ! seen.has( '1,1' ) ) seen.add( '1,1' ); // never leave a disconnected origin
	return [ ...seen ].map( ( key ) => {

		const [ col, row ] = key.split( ',' ).map( Number );
		return { key, col, row, x: ( col - 1 ) * HOUSE_CELL_W, z: ( row - 1 ) * HOUSE_CELL_D };

	} );

}

function planBounds( def ) {

	const cells = planCells( def );
	const xs = cells.map( ( c ) => c.x ), zs = cells.map( ( c ) => c.z );
	const minX = Math.min( ...xs ) - HOUSE_CELL_W / 2, maxX = Math.max( ...xs ) + HOUSE_CELL_W / 2;
	const minZ = Math.min( ...zs ) - HOUSE_CELL_D / 2, maxZ = Math.max( ...zs ) + HOUSE_CELL_D / 2;
	return { cells, minX, maxX, minZ, maxZ, w: maxX - minX, d: maxZ - minZ };

}

const _v = new Vector3();
const _m = new Matrix4();

function propGeo( parts ) {

	return mergePrepared( parts.map( ( [ g, o ] ) => prepare( g, o ) ) );

}

// ------------------------------------------------------------------ item meshes

const ITEM_BUILDERS = {
	wood: () => ( {
		parts: [ [ cylinder( 0.09, 0.11, 0.9, 10 ), { color: 0x8a6a48, rough: 0.9, pattern: PAT.wood } ] ],
		size: 0.9,
	} ),
	stone: () => ( {
		parts: [ [ sphere( 0.16, 8, 6 ), { color: 0x8d8f92, rough: 0.95, matrix: mat4( 0, 0.14, 0, 0, 0.4, 0, 1, 0.75, 1 ) } ] ],
		size: 0.4,
	} ),
	fiber: () => ( {
		parts: [
			[ cylinder( 0.02, 0.05, 0.5, 6 ), { color: 0x5d8a4a, rough: 0.9, matrix: mat4( - 0.05, 0.22, 0, 0, 0, 0.25 ) } ],
			[ cylinder( 0.02, 0.05, 0.55, 6 ), { color: 0x6f9a55, rough: 0.9, matrix: mat4( 0.04, 0.24, 0.03, 0, 0, - 0.2 ) } ],
			[ cylinder( 0.018, 0.045, 0.45, 6 ), { color: 0x557f42, rough: 0.9, matrix: mat4( 0, 0.2, - 0.04, 0.2, 0, 0 ) } ],
		],
		size: 0.6,
	} ),
	bottle: () => ( {
		parts: [
			[ cylinder( 0.05, 0.05, 0.26, 10 ), { color: 0xbfe0e8, rough: 0.15, pattern: PAT.glass || PAT.plain } ],
			[ cylinder( 0.02, 0.035, 0.08, 8 ), { color: 0x9fc4cf, rough: 0.2, pattern: PAT.plain, matrix: mat4( 0, 0.17, 0 ) } ],
		],
		size: 0.35,
	} ),
	brackish: () => itemBottleMesh( 0x7fa8b8 ),
	water: () => itemBottleMesh( 0x9fd8e8 ),
	bread: () => ( {
		parts: [ [ sphere( 0.14, 10, 8 ), { color: 0xc99a5e, rough: 0.75, matrix: mat4( 0, 0.12, 0, 0, 0.3, 0, 1, 0.7, 1.5 ) } ] ],
		size: 0.35,
	} ),
	canned: () => ( {
		parts: [ [ cylinder( 0.07, 0.07, 0.14, 12 ), { color: 0xb8bcc2, rough: 0.35, metal: 0.7, pattern: PAT.machined } ] ],
		size: 0.25,
	} ),
	lighter: () => ( {
		parts: [ [ box( 0.05, 0.09, 0.03 ), { color: 0xc23b2e, rough: 0.5, pattern: PAT.plain, matrix: mat4( 0, 0.05, 0 ) } ] ],
		size: 0.15,
	} ),
	axe: () => ( {
		parts: [
			[ cylinder( 0.02, 0.025, 0.6, 8 ), { color: 0x7a5a38, rough: 0.85, pattern: PAT.wood, matrix: mat4( 0, 0, 0, 0, 0, 0.6 ) } ],
			[ box( 0.11, 0.06, 0.03 ), { color: 0x4a4f55, rough: 0.35, metal: 0.85, pattern: PAT.machined, matrix: mat4( 0.05, 0.26, 0, 0, 0, - 0.6 ) } ],
		],
		size: 0.7,
	} ),
	pickaxe: () => ( {
		parts: [
			[ cylinder( 0.02, 0.025, 0.62, 8 ), { color: 0x7a5a38, rough: 0.85, pattern: PAT.wood, matrix: mat4( 0, 0, 0, 0, 0, 0.6 ) } ],
			[ box( 0.22, 0.035, 0.03 ), { color: 0x4a4f55, rough: 0.35, metal: 0.85, pattern: PAT.machined, matrix: mat4( 0, 0.27, 0 ) } ],
			[ cylinder( 0.006, 0.025, 0.11, 8 ), { color: 0x3a3f45, rough: 0.4, metal: 0.8, pattern: PAT.machined, matrix: mat4( 0.15, 0.27, 0, 0, 0, - Math.PI / 2 ) } ],
			[ cylinder( 0.006, 0.025, 0.11, 8 ), { color: 0x3a3f45, rough: 0.4, metal: 0.8, pattern: PAT.machined, matrix: mat4( - 0.15, 0.27, 0, 0, 0, Math.PI / 2 ) } ],
		],
		size: 0.7,
	} ),
};

function itemBottleMesh( liquid ) {

	return {
		parts: [
			[ cylinder( 0.05, 0.05, 0.26, 10 ), { color: 0xbfe0e8, rough: 0.15, pattern: PAT.glass || PAT.plain } ],
			[ cylinder( 0.045, 0.045, 0.16, 10 ), { color: liquid, rough: 0.3, pattern: PAT.plain, matrix: mat4( 0, 0.0, 0 ) } ],
			[ cylinder( 0.02, 0.035, 0.08, 8 ), { color: 0x9fc4cf, rough: 0.2, pattern: PAT.plain, matrix: mat4( 0, 0.17, 0 ) } ],
		],
		size: 0.35,
	};

}

// ------------------------------------------------------------------ pickups

// Loose items on the ground: pop out of a chop / a throw, settle on the terrain,
// and are picked up with E (or thrown onward with Q from the backpack).
export class Pickups {

	constructor( { scene, terrain, material } ) {

		this.scene = scene;
		this.terrain = terrain;
		this.material = material || createPropMaterial( 'survival' );
		this.group = new Group();
		this.group.name = 'Pickups';
		scene.add( this.group );
		this.items = []; // { mesh, x, y, z, vx, vy, vz, item, n, settled, id, remote }
		this._geoCache = new Map();
		this._meshCache = new Map();
		this._seq = 0; // fallback ids for pickups spawned while offline

	}

	_geo( itemId ) {

		if ( ! this._geoCache.has( itemId ) ) {

			const b = ITEM_BUILDERS[ itemId ] || ITEM_BUILDERS.wood;
			this._geoCache.set( itemId, propGeo( b().parts ) );

		}
		return this._geoCache.get( itemId );

	}

	// toss an item onto the ground with a little pop; n stacks visually as one mesh.
	// opts.id lets a remote client's copy share the origin's id so a pickup by
	// anyone removes it everywhere; opts.remote marks network-spawned piles.
	spawn( x, y, z, itemId, n = 1, toss = null, opts = null ) {

		if ( this.items.length > 90 ) this.take( this.items[ 0 ] );
		const mesh = new Mesh( this._geo( itemId ), this.material );
		mesh.castShadow = true;
		const yaw = Math.random() * Math.PI * 2;
		mesh.rotation.y = yaw;
		this.group.add( mesh );
		const it = {
			mesh, item: itemId, n,
			id: ( opts && opts.id ) || `pk${ ++ this._seq }`,
			remote: !! ( opts && opts.remote ),
			x, y: y + 0.4, z,
			vx: toss ? toss.x : ( Math.random() - 0.5 ) * 1.6,
			vy: toss ? toss.y : 2.2 + Math.random(),
			vz: toss ? toss.z : ( Math.random() - 0.5 ) * 1.6,
			settled: false, age: 0,
		};
		mesh.position.set( x, y + 0.4, z );
		this.items.push( it );
		return it;

	}

	update( dt ) {

		for ( const it of this.items ) {

			it.age += dt;
			if ( ! it.settled ) {

				it.vy -= 9.8 * dt;
				it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
				const g = this.terrain.heightAt( it.x, it.z );
				if ( it.y <= g + 0.08 && it.vy < 0 ) {

					it.y = g + 0.08;
					it.settled = true;
					it.vx = it.vy = it.vz = 0;

				}

			} else {

				// a slow spin so a pile of sticks doesn't look frozen
				it.mesh.rotation.y += dt * 0.4;

			}
			it.mesh.position.set( it.x, it.y, it.z );

		}

	}

	nearest( pos, range ) {

		let best = null, bd = range * range;
		for ( const it of this.items ) {

			const dx = it.x - pos.x, dz = it.z - pos.z, dy = it.y - pos.y;
			const d2 = dx * dx + dz * dz + dy * dy * 0.4;
			if ( d2 < bd ) { bd = d2; best = it; }

		}
		return best;

	}

	take( it ) {

		const i = this.items.indexOf( it );
		if ( i >= 0 ) this.items.splice( i, 1 );
		this.group.remove( it.mesh );

	}

	// remove the copy of a network pickup by its shared id (a friend grabbed it)
	removeById( id ) {

		const it = this.items.find( ( i ) => i.id === id );
		if ( it ) { this.take( it ); return true; }
		return false;

	}

}

// ------------------------------------------------------------------ campfire

// The beach campfire: unlit until the player brings the lighter from Sari's
// market stall; once lit it boils seawater bottles and stays lit.
export class Campfire {

	constructor( { scene, terrain, colliders, localLights, lit = false } ) {

		const y = terrain.heightAt( CAMPFIRE.x, CAMPFIRE.z );
		this.x = CAMPFIRE.x;
		this.z = CAMPFIRE.z;
		this.y = y;
		this.lit = lit;
		this.t = 0;
		const P = [];
		const add = ( g, o ) => P.push( prepare( g, o ) );
		// stone ring
		for ( let i = 0; i < 9; i ++ ) {

			const a = i / 9 * Math.PI * 2;
			add( sphere( 0.11 + ( i % 3 ) * 0.03, 7, 5 ), {
				color: [ 0x77797c, 0x8d8f92, 0x6a6d70 ][ i % 3 ], rough: 0.95,
				matrix: mat4( Math.cos( a ) * 0.55, 0.08, Math.sin( a ) * 0.55, i, 0.3, 0, 0.8, 0.7, 0.8 ),
			} );

		}
		// three logs leaning into a teepee
		for ( let i = 0; i < 3; i ++ ) {

			const a = i / 3 * Math.PI * 2 + 0.5;
			add( cylinder( 0.05, 0.06, 0.85, 7 ), {
				color: 0x4a3423, rough: 0.9, pattern: PAT.wood,
				matrix: mat4( Math.cos( a ) * 0.2, 0.3, Math.sin( a ) * 0.2, 0, 0, Math.cos( a ) * 0.5, Math.sin( a ) * 0.5, 1 ),
			} );

		}
		// charred inner logs
		for ( let i = 0; i < 2; i ++ ) add( cylinder( 0.04, 0.04, 0.5, 6 ), { color: 0x1d1712, rough: 1, matrix: mat4( i * 0.12 - 0.06, 0.1, i * 0.1, Math.PI / 2, i, 0 ) } );
		this.group = new Group();
		this.group.name = 'Campfire';
		this.group.position.set( this.x, y, this.z );
		const mesh = new Mesh( mergePrepared( P ), createPropMaterial( 'campfire' ) );
		mesh.castShadow = true;
		this.group.add( mesh );
		scene.add( this.group );

		// the flame: two nested cones that flicker, hidden until lit. Its own material
		// carries an emissive term so the fire actually glows (the prop material is shared).
		const flameMat = createPropMaterial( 'flame' );
		flameMat.emissive = new Color( 1.0, 0.45, 0.12 );
		flameMat.emissiveIntensity = 2.2;
		const f1 = new Mesh( propGeo( [ [ lathe( [ [ 0.001, 0 ], [ 0.16, 0.18 ], [ 0.1, 0.42 ], [ 0.001, 0.62 ] ], 8 ), { color: 0xff8a2a, rough: 0.6 } ] ] ), flameMat );
		const f2 = new Mesh( propGeo( [ [ lathe( [ [ 0.001, 0 ], [ 0.09, 0.12 ], [ 0.06, 0.3 ], [ 0.001, 0.42 ] ], 8 ), { color: 0xffd76a, rough: 0.6 } ] ] ), flameMat );
		f1.position.y = 0.12;
		f2.position.y = 0.16;
		f1.name = 'flameOuter';
		f2.name = 'flameInner';
		this.group.add( f1, f2 );
		this.flames = [ f1, f2 ];

		if ( colliders ) colliders.addCylinder( this.x, this.z, 0.75, y - 0.2, y + 0.5, { tag: 'campfire' } );
		if ( localLights ) {

			// a real point light while lit (burns day and night — `always`)
			this.light = localLights.add( {
				position: new Vector3( this.x, y + 0.7, this.z ),
				color: new Color( 1.0, 0.55, 0.25 ),
				intensity: 9, range: 14, flicker: 0.22,
				entry: { on: this.lit, always: true },
			} );

		}

	}

	setLit( on ) {

		this.lit = on;
		if ( this.light && this.light.entry ) this.light.entry.on = on;
		for ( const f of this.flames ) f.visible = on;

	}

	update( dt ) {

		if ( ! this.lit ) return;
		this.t += dt;
		const s = 1 + Math.sin( this.t * 11 ) * 0.12 + Math.sin( this.t * 23 + 1 ) * 0.08;
		this.flames[ 0 ].scale.set( s, 1 + Math.sin( this.t * 13 ) * 0.15, s );
		this.flames[ 1 ].scale.set( s * 0.9, 1 + Math.sin( this.t * 17 + 2 ) * 0.18, s * 0.9 );
		this.flames[ 0 ].rotation.y += dt * 2;
		this.flames[ 1 ].rotation.y -= dt * 3;

	}

}

// ------------------------------------------------------------------ builder

// Build-your-own cottage: the ghost footprint follows the player while the
// inventory's Build mode is open; Enter places the foundation, then E hauls
// materials onto it until the walls go up.
export class Builder {

	constructor( { scene, terrain, colliders, state, footprints = [] } ) {

		this.scene = scene;
		this.terrain = terrain;
		this.colliders = colliders;
		this.state = state;
		this.footprints = footprints; // village building footprints to stay clear of
		this.material = createPropMaterial( 'builder' );
		this.active = false;   // ghost placement mode
		this.plan = [ ...DEFAULT_PLAN ]; // editable 3×3 foundation blueprint
		this.ghost = null;
		this.buildings = [];   // runtime entries { def, stage, mats, group, ghost? }
		this._rebuild();

	}

	_rebuild() {

		for ( const b of this.buildings ) {

			this.scene.remove( b.group );
			// colliders outlive the visuals: kill the old set or every rebuild
			// (load, stage change) would stack duplicate walls
			if ( b.colliders ) for ( const c of b.colliders ) c.dead = true;

		}
		this.buildings = [];
		for ( const def of this.state.world.buildings || [] ) {

			const b = { def, stage: def.stage || 0, mats: { ...( def.mats || {} ) }, group: new Group() };
			b.group.name = 'PlayerHouse';
			b.group.position.set( def.x, 0, def.z );
			b.group.rotation.y = def.yaw || 0;
			this.scene.add( b.group );
			this._dress( b );
			this.buildings.push( b );

		}

	}

	// the three stages: 0 = bare foundation, 1 = materials stacked (still open),
	// 2 = finished cottage (walls + roof + door gap)
	_dress( b ) {

		const g = b.group;
		while ( g.children.length ) g.remove( g.children[ 0 ] );
		const y = this.terrain.heightAt( b.def.x, b.def.z );
		g.position.y = y;
		const P = [];
		const add = ( gg, o ) => P.push( prepare( gg, o ) );
		const WOOD = { color: 0x8a6a48, rough: 0.9, pattern: PAT.wood };
		const WOODD = { color: 0x6e5238, rough: 0.9, pattern: PAT.wood };
		const layout = planBounds( b.def );
		const { cells, minX, maxX, minZ, maxZ, w: houseW, d: houseD } = layout;
		// Each selected blueprint square becomes a foundation tile. The small gaps
		// make a custom outline readable while keeping the floor clean and orderly.
		for ( const cell of cells ) add( box( HOUSE_CELL_W - 0.07, 0.22, HOUSE_CELL_D - 0.07 ), {
			...WOODD, matrix: mat4( cell.x, 0.11, cell.z ),
		} );
		// corner posts
		for ( const [ sx, sz ] of [ [ - 1, - 1 ], [ 1, - 1 ], [ - 1, 1 ], [ 1, 1 ] ] )
			add( box( 0.16, WALL_H, 0.16 ), { ...WOOD, matrix: mat4( sx < 0 ? minX + 0.1 : maxX - 0.1, WALL_H / 2 + 0.2, sz < 0 ? minZ + 0.1 : maxZ - 0.1 ) } );
		if ( b.stage >= 1 ) {

			// Three deliberately separate, tidy piles: their height reflects what
			// the player has hauled, so materials never look randomly scattered.
			const piles = [ [ 'wood', minX + 0.6, minZ + 0.65 ], [ 'stone', maxX - 0.6, minZ + 0.65 ], [ 'fiber', 0, maxZ - 0.55 ] ];
			for ( const [ kind, px, pz ] of piles ) {

				const n = Math.min( 12, b.mats[ kind ] || 0 );
				if ( kind === 'wood' ) for ( let i = 0; i < n; i ++ )
					add( cylinder( 0.06, 0.07, 1.15, 8 ), { ...WOOD, matrix: mat4( px + ( i % 3 - 1 ) * 0.14, 0.34 + Math.floor( i / 3 ) * 0.12, pz, 0, 0, Math.PI / 2 ) } );
				else if ( kind === 'stone' ) for ( let i = 0; i < n; i ++ )
					add( sphere( 0.12, 7, 5 ), { color: 0x8d8f92, rough: 0.95, matrix: mat4( px + ( i % 3 - 1 ) * 0.16, 0.3 + Math.floor( i / 3 ) * 0.14, pz, i, 0.3, 0, 1, 0.75, 1 ) } );
				else for ( let i = 0; i < n; i ++ )
					add( cylinder( 0.018, 0.025, 0.45, 6 ), { color: 0x5d8a4a, rough: 0.9, matrix: mat4( px + ( i % 4 - 1.5 ) * 0.07, 0.31 + Math.floor( i / 4 ) * 0.045, pz + ( i % 2 ) * 0.05, i * 0.5, 0, 0.25 ) } );

			}

		}
		if ( b.stage >= 2 ) {

			const WALL = { color: 0xe8dcc2, rough: 0.85 };
			const TRIM = { color: 0x7a5a3a, rough: 0.85, pattern: PAT.wood };
			const t = 0.14, h = WALL_H, y0 = 0.22;
			// back + side walls
			add( box( houseW, h, t ), { ...WALL, matrix: mat4( ( minX + maxX ) / 2, y0 + h / 2, minZ + t / 2 ) } );
			add( box( t, h, houseD ), { ...WALL, matrix: mat4( minX + t / 2, y0 + h / 2, ( minZ + maxZ ) / 2 ) } );
			add( box( t, h, houseD ), { ...WALL, matrix: mat4( maxX - t / 2, y0 + h / 2, ( minZ + maxZ ) / 2 ) } );
			// front wall in two segments around a 1.2 m door gap
			const cx = ( minX + maxX ) / 2, seg = ( houseW - 1.2 ) / 2;
			add( box( seg, h, t ), { ...WALL, matrix: mat4( cx - ( 1.2 / 2 + seg / 2 ), y0 + h / 2, maxZ - t / 2 ) } );
			add( box( seg, h, t ), { ...WALL, matrix: mat4( cx + 1.2 / 2 + seg / 2, y0 + h / 2, maxZ - t / 2 ) } );
			// door frame + lintel
			add( box( 1.3, 0.12, 0.2 ), { ...TRIM, matrix: mat4( cx, y0 + 2.05, maxZ ) } );
			for ( const sx of [ - 0.62, 0.62 ] ) add( box( 0.1, 2.0, 0.2 ), { ...TRIM, matrix: mat4( cx + sx, y0 + 1.0, maxZ ) } );
			// gable roof: two slabs meeting at a ridge along x
			const roof = { color: 0xb0563f, rough: 0.8 };
			const slabW = houseD / 2 + 0.5, slope = Math.atan2( 1.5, houseD / 2 );
			add( box( houseW + 0.7, 0.09, slabW ), { ...roof, matrix: mat4( cx, y0 + h + 0.72, ( minZ + maxZ ) / 2 - houseD / 4 - 0.05, slope, 0, 0 ) } );
			add( box( houseW + 0.7, 0.09, slabW ), { ...roof, matrix: mat4( cx, y0 + h + 0.72, ( minZ + maxZ ) / 2 + houseD / 4 + 0.05, - slope, 0, 0 ) } );
			add( box( houseW + 0.8, 0.12, 0.3 ), { ...TRIM, matrix: mat4( cx, y0 + h + 1.45, ( minZ + maxZ ) / 2 ) } ); // ridge cap

		}
		const mesh = new Mesh( mergePrepared( P ), this.material );
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		g.add( mesh );
		this._collide( b );

	}

	_collide( b ) {

		// one collider set per building; stage changes rebuild the visuals but the
		// footprint collider stays — tag it so re-dressing doesn't stack duplicates
		if ( b.colliders ) for ( const c of b.colliders ) c.dead = true;
		b.colliders = [];
		const y = b.group.position.y, yaw = b.def.yaw || 0;
		const C = this.colliders;
		if ( ! C ) return;
		const layout = planBounds( b.def );
		const cy = Math.cos( yaw ), sy = Math.sin( yaw );
		const W = ( lx, lz ) => ( { x: b.def.x + lx * cy + lz * sy, z: b.def.z - lx * sy + lz * cy } );
		for ( const cell of layout.cells ) {

			const p = W( cell.x, cell.z );
			b.colliders.push( C.addBox( new Vector3( p.x, y + 0.24, p.z ), new Vector3( HOUSE_CELL_W / 2 - 0.03, 0.12, HOUSE_CELL_D / 2 - 0.03 ), yaw, { walkable: true, solid: false, tag: 'playerHouse' } ) );

		}
		if ( b.stage >= 2 ) {

			const t = 0.14, h = WALL_H, y0 = 0.22;
			// local -> world: rotate (lx,lz) by yaw around Y (same convention as Village)
			const put = ( lx, lz, hx, hz ) => {

				const w = W( lx, lz );
				b.colliders.push( C.addBox( new Vector3( w.x, y + y0 + h / 2, w.z ), new Vector3( hx, h / 2, hz ), yaw, { tag: 'playerHouse' } ) );

			};
			const { minX, maxX, minZ, maxZ, w, d } = layout, mx = ( minX + maxX ) / 2;
			put( mx, minZ + t / 2, w / 2, t / 2 );
			put( minX + t / 2, ( minZ + maxZ ) / 2, t / 2, d / 2 );
			put( maxX - t / 2, ( minZ + maxZ ) / 2, t / 2, d / 2 );
			const seg = ( w - 1.2 ) / 2;
			put( mx - ( 1.2 / 2 + seg / 2 ), maxZ - t / 2, seg / 2, t / 2 );
			put( mx + 1.2 / 2 + seg / 2, maxZ - t / 2, seg / 2, t / 2 );

		}

	}

	// world position just outside the door of the nearest finished cottage —
	// the sleep camera frames this instead of flying across the island
	nearestHomeDoor( pos, range = 25 ) {

		let best = null, bd = range * range;
		for ( const b of this.buildings ) {

			if ( b.stage < 2 ) continue;
			const dx = b.def.x - pos.x, dz = b.def.z - pos.z, d2 = dx * dx + dz * dz;
			if ( d2 < bd ) { bd = d2; best = b; }

		}
		if ( ! best ) return null;
		const yaw = best.def.yaw || 0, cy = Math.cos( yaw ), sy = Math.sin( yaw );
		const lz = planBounds( best.def ).maxZ + 1.7; // a step out through the doorway
		const x = best.def.x + lz * sy, z = best.def.z + lz * cy;
		return { x, y: this.terrain.heightAt( x, z ), z };

	}

	// ---- placement mode -------------------------------------------------

	_beginGhost() {

		if ( this.ghost ) return;
		const g = new Group();
		g.name = 'BuildGhost';
		const P = [];
		for ( const cell of planCells( { plan: this.plan } ) ) P.push( prepare( box( HOUSE_CELL_W - 0.07, 0.1, HOUSE_CELL_D - 0.07 ), { color: 0x6fd6c6, rough: 0.8, matrix: mat4( cell.x, 0, cell.z ) } ) );
		const bounds = planBounds( { plan: this.plan } );
		for ( const [ sx, sz ] of [ [ - 1, - 1 ], [ 1, - 1 ], [ - 1, 1 ], [ 1, 1 ] ] )
			P.push( prepare( box( 0.16, WALL_H, 0.16 ), { color: 0x6fd6c6, rough: 0.8, matrix: mat4( sx < 0 ? bounds.minX + 0.1 : bounds.maxX - 0.1, WALL_H / 2, sz < 0 ? bounds.minZ + 0.1 : bounds.maxZ - 0.1 ) } ) );
		const mesh = new Mesh( mergePrepared( P ), this.material );
		mesh.castShadow = false;
		g.add( mesh );
		this.scene.add( g );
		this.ghost = g;

	}

	// can the ghost stand here? dry land, gentle slope, clear of buildings and water
	_valid( x, z ) {

		const h = this.terrain.heightAt( x, z );
		if ( h < 0.5 || h > 30 ) return false;
		const layout = planBounds( { plan: this.plan } );
		// slope: corner heights within ~1 m of the centre
		for ( const [ dx, dz ] of [ [ layout.maxX, 0 ], [ layout.minX, 0 ], [ 0, layout.maxZ ], [ 0, layout.minZ ] ] ) {

			if ( Math.abs( this.terrain.heightAt( x + dx, z + dz ) - h ) > 1.1 ) return false;

		}
		for ( const f of this.footprints ) {

			const d = Math.hypot( x - f.x, z - f.z );
			if ( d < ( f.r || 4 ) + Math.max( layout.w, layout.d ) / 2 + 1 ) return false;

		}
		for ( const b of this.buildings ) {

			if ( Math.hypot( x - b.def.x, z - b.def.z ) < 9 ) return false;

		}
		// not in the sea: every corner dry
		for ( const [ dx, dz ] of [ [ layout.maxX - 0.4, layout.maxZ - 0.4 ], [ layout.minX + 0.4, layout.minZ + 0.4 ] ] )
			if ( this.terrain.heightAt( x + dx, z + dz ) < 0.3 ) return false;
		return true;

	}

	updateGhost( playerPos, yaw ) {

		if ( ! this.active ) return;
		this._beginGhost();
		// Keep the ghost beyond the player's immediate view space. A full cabin
		// at arm's length felt cramped and made the footprint impossible to read.
		const fx = - Math.sin( yaw ), fz = - Math.cos( yaw );
		let x = playerPos.x + fx * 7.2, z = playerPos.z + fz * 7.2;
		if ( ! this._valid( x, z ) ) {

			// try closer / beside until something fits
			let ok = false;
			for ( const d of [ 6.0, 4.8, 3.6 ] ) for ( const a of [ 0, 0.7, - 0.7, 1.4, - 1.4 ] ) {

				const tx = playerPos.x - Math.sin( yaw + a ) * d, tz = playerPos.z - Math.cos( yaw + a ) * d;
				if ( this._valid( tx, tz ) ) { x = tx; z = tz; ok = true; break; }

			}
			if ( ! ok ) { x = playerPos.x; z = playerPos.z; }

		}
		const h = this.terrain.heightAt( x, z );
		this.ghost.position.set( x, h + 0.05, z );
		this.ghost.rotation.y = yaw;
		this.ghostOk = this._valid( x, z );
		this.ghostPos = { x, z };
		this.setGhostValid( this.ghostOk );

	}

	setGhostValid( ok ) {

		// recolour the ghost mesh by swapping its material tint via a second material
		if ( ! this.ghost ) return;
		for ( const m of this.ghost.children ) if ( m.material && m.material.color ) m.material.color.set( ok ? 0x6fd6c6 : 0xe0654f );

	}

	place( yaw = 0 ) {

		if ( ! this.ghostPos || ! this.ghostOk ) return null;
		const def = { x: this.ghostPos.x, z: this.ghostPos.z, yaw, plan: [ ...( this.plan || DEFAULT_PLAN ) ], stage: 0, mats: { wood: 0, stone: 0, fiber: 0 } };
		this.state.world.buildings.push( def );
		this.state.save();
		this.active = false;
		this.cancelGhost();
		this._rebuild();
		return def;

	}

	cancelGhost() {

		this.active = false;
		if ( this.ghost ) { this.scene.remove( this.ghost ); this.ghost = null; }

	}

	// world position of a finished cottage's door, for the sleep camera
	nearestHomeDoor( pos, range = 25 ) {

		let best = null, bd = range * range;
		for ( const b of this.buildings ) {

			if ( b.stage < 2 ) continue;
			const d2 = ( b.def.x - pos.x ) ** 2 + ( b.def.z - pos.z ) ** 2;
			if ( d2 < bd ) { bd = d2; best = b; }

		}
		if ( ! best ) return null;
		// the door gap is local +Z at the front wall (same transform as _collide)
		const yaw = best.def.yaw || 0, cy = Math.cos( yaw ), sy = Math.sin( yaw );
		const lx = 0, lz = planBounds( best.def ).maxZ + 0.9;
		return {
			x: best.def.x + lx * cy + lz * sy,
			y: this.terrain.heightAt( best.def.x, best.def.z ),
			z: best.def.z - lx * sy + lz * cy,
		};

	}

	// nearest unfinished building within reach of pos
	near( pos, range = 3.2 ) {

		let best = null, bd = range * range;
		for ( const b of this.buildings ) {

			if ( b.stage >= 2 ) continue;
			const d2 = ( b.def.x - pos.x ) ** 2 + ( b.def.z - pos.z ) ** 2;
			if ( d2 < bd ) { bd = d2; best = b; }

		}
		return best;

	}

	// haul one of every needed material the backpack can spare onto the foundation
	deliver( b ) {

		const s = this.state;
		let moved = 0;
		for ( const k of Object.keys( BUILD_COST ) ) {

			const need = BUILD_COST[ k ] - ( b.mats[ k ] || 0 );
			if ( need <= 0 ) continue;
			const have = s.countOf( k );
			const take = Math.min( need, have );
			if ( take > 0 ) {

				s.removeItems( k, take );
				b.mats[ k ] = ( b.mats[ k ] || 0 ) + take;
				moved += take;

			}

		}
		if ( ! moved ) return 0;
		// stage 1 once the first material lands; stage 2 when the list is full
		const done = Object.keys( BUILD_COST ).every( ( k ) => ( b.mats[ k ] || 0 ) >= BUILD_COST[ k ] );
		b.stage = done ? 2 : 1;
		b.def.stage = b.stage;
		b.def.mats = { ...b.mats };
		this._dress( b );
		this._collide( b );
		s.world.buildings = this.state.world.buildings; // same array, already saved below
		s.save();
		return moved;

	}

}

// ------------------------------------------------------------------ gather nodes

// Harvestable points over the deterministic scatters. Each entry is
// { kind: 'tree'|'fern'|'rock', ref, x, y, z, hits, maxHits } — `ref` is the index
// into the persisted gone/felled lists.
export function gatherNodes( app, state ) {

	const nodes = [];
	const veg = app.vegetation;
	const felled = new Set( state?.world.felled || [] );
	const mined = new Set( state?.world.rocks || [] );
	if ( veg && veg.records ) {

		const put = ( kind, arr, key, maxHits ) => {

			arr.forEach( ( r, i ) => {

				const id = `${ kind }:${ i }`;
				if ( felled.has( id ) ) return;
				nodes.push( { kind, ref: id, x: r.x, y: r.y, z: r.z, hits: 0, maxHits, s: r.s || 1 } );

			} );

		};
		put( 'tree', veg.records.trees || [], 'tree', 3 );
		put( 'palm', veg.records.palms || [], 'palm', 3 );
		put( 'fern', veg.records.ferns || [], 'fern', 1 );

	}
	const rocks = app.rocks;
	if ( rocks && rocks.instances ) {

		rocks.instances.forEach( ( r, i ) => {

			const id = `rock:${ i }`;
			if ( mined.has( id ) || r.dead ) return;
			// only rocks you can actually reach / see: emergent, not tiny, not submerged
			const top = r.y + r.size * ( r.sy || 1 ) * 0.8;
			if ( r.size < 0.7 || top < - 0.2 ) return;
			nodes.push( { kind: 'rock', ref: id, x: r.x, y: r.y, z: r.z, hits: 0, maxHits: r.size > 1.6 ? 3 : 2, s: r.size } );

		} );

	}
	return nodes;

}

// a node gave up all it had: persist the change and hide/shrink the scatter instance
export function markHarvested( app, node, state ) {

	const world = state.world;
	const idx = Number( node.ref.split( ':' )[ 1 ] );
	if ( node.kind === 'rock' ) {

		world.rocks.push( node.ref );
		const r = app.rocks?.instances?.[ idx ];
		if ( r ) {

			r.dead = true;
			if ( r.collider ) r.collider.dead = true;

		}

	} else {

		world.felled.push( node.ref );
		const veg = app.vegetation;
		const cam = app.camera ? app.camera.position : { x: 0, y: 0, z: 0 };
		// felled trees/palms/ferns are hidden outright — the driftwood pickups are
		// the remains, a shrunken tree just looked like a skinny glitch
		const stump = ( t, i ) => {

			if ( ! t || ! t.inst ) return;
			const m = t.inst.matrices, o = i * 16;
			m[ o + 13 ] = - 100; // near LOD reads the instance matrix
			t.inst.iPos[ i * 4 + 1 ] = - 100; // far impostors place from iPos

		};
		if ( node.kind === 'palm' ) stump( veg?.palms, idx );
		else if ( node.kind === 'tree' ) stump( veg?.canopy, idx );
		else if ( node.kind === 'fern' ) stump( veg?.understory, ( veg?.records?.youngPalms || [] ).length + idx );
		const t = node.kind === 'palm' ? veg?.palms : node.kind === 'tree' ? veg?.canopy : veg?.understory;
		if ( t?.near ) t.update( cam, true );
		if ( t?.far ) t.far.fill( t.inst );

	}
	state.save();

}

// apply the persisted changes to the scatters (called once at startup and after load)
export function applyWorldChanges( app, world = app.game?.state?.world ) {

	if ( ! world ) return;
	const veg = app.vegetation;
	if ( veg ) {

		const felled = new Set( world.felled || [] );
		const cam = app.camera ? app.camera.position : { x: 0, y: 0, z: 0 };
		// one instanced type per record group; felled trees/palms/ferns sink below
		// the world (matrix translation), the driftwood pickups are the remains
		const stump = ( t, idx ) => {

			if ( ! t || ! t.inst ) return;
			const m = t.inst.matrices, o = idx * 16;
			m[ o + 13 ] = - 100; // near LOD reads the instance matrix
			t.inst.iPos[ idx * 4 + 1 ] = - 100; // far impostors place from iPos

		};
		// palms: own VegType, records.palms indexes it 1:1
		( veg.records.palms || [] ).forEach( ( r, i ) => {

			if ( felled.has( `palm:${ i }` ) ) stump( veg.palms, i );

		} );
		if ( veg.palms?.near ) veg.palms.update( cam, true );
		if ( veg.palms?.far ) veg.palms.far.fill( veg.palms.inst );
		// canopy: trees then shrubs share one VegType — trees index it directly
		( veg.records.trees || [] ).forEach( ( r, i ) => {

			if ( felled.has( `tree:${ i }` ) ) stump( veg.canopy, i );

		} );
		if ( veg.canopy?.near ) veg.canopy.update( cam, true );
		if ( veg.canopy?.far ) veg.canopy.far.fill( veg.canopy.inst );
		// understory: young palms then ferns — ferns index it after the young palms
		const off = ( veg.records.youngPalms || [] ).length;
		( veg.records.ferns || [] ).forEach( ( r, i ) => {

			if ( felled.has( `fern:${ i }` ) ) stump( veg.understory, off + i, true );

		} );
		if ( veg.understory?.near ) veg.understory.update( cam, true );
		if ( veg.understory?.far ) veg.understory.far.fill( veg.understory.inst );

	}
	const rocks = app.rocks;
	if ( rocks && rocks.instances ) {

		const mined = new Set( world.rocks || [] );
		rocks.instances.forEach( ( r, i ) => {

			if ( mined.has( `rock:${ i }` ) ) r.dead = true;

		} );

	}

}

// ------------------------------------------------------------------ controller

const NODE_LABEL = { tree: 'Chop the tree', palm: 'Chop the palm', fern: 'Gather fiber', rock: 'Mine the rock' };
const NODE_DROP = { tree: 'wood', palm: 'wood', fern: 'fiber', rock: 'stone' };
const NODE_YIELD = { tree: 2, palm: 2, fern: 2, rock: 1 };
// which tool a node demands (null = bare hands do); Sari sells both at the market
const NODE_TOOL = { tree: 'axe', palm: 'axe', fern: null, rock: 'pickaxe' };
const MAT_ORDER = [ 'wood', 'stone', 'fiber' ];
const WORK_TIRED = 85; // fatigue at which gathering stops until you rest
// A felled tree does not vanish on the last swing: it topples about its base,
// away from the axe, and only once it is flat on the ground does the wood drop.
const FALL_TIME = 1.15; // seconds from the last swing to lying flat
const FALL_TIP = 1.6; // radians past upright (~92°) so it settles on the ground
const _fmPivot = new Matrix4(), _fmBack = new Matrix4(), _fmRot = new Matrix4(), _fmOut = new Matrix4();

// Ties the pieces together for Game: the campfire, loose pickups, gather nodes,
// the build-your-own cottage flow, the beach-supplies trader, and the fatigue
// that chopping / sprinting builds. Prompt + E handling lives in interact().
export class Survival {

	constructor( game ) {

		this.game = game;
		const app = game.app, s = game.state;
		this.pickups = new Pickups( { scene: app.scene, terrain: app.terrainData, material: game.stand.material } );
		this.campfire = new Campfire( {
			scene: app.scene, terrain: app.terrainData, colliders: app.colliders,
			localLights: app.localLights, lit: !! s.world.campfireLit,
		} );
		const footprints = app.village && typeof app.village.getFootprints === 'function' ? app.village.getFootprints() : [];
		this.builder = new Builder( { scene: app.scene, terrain: app.terrainData, colliders: app.colliders, state: s, footprints } );
		this.nodes = gatherNodes( app, s );
		this._hitT = 0; // short lockout between chop / mine swings
		this._falls = []; // trees mid-topple: { node, t, idx, rest, axis, base, time }
		// Sari works the market stall in the village plaza — the lighter, water
		// bottles, food and the tools live behind the counter (Rosa's bakery is
		// tackle, Marta's chandlery is marine gear). She stands at the stall's
		// east corner, not off on her own in the middle of the sand.
		const tx = SARI.x, tz = SARI.z;
		const base = ( ( import.meta.env && import.meta.env.BASE_URL ) || '/' );
		this.vendor = new Vendor( {
			name: 'Sari · market stall', kind: 'shop',
			position: new Vector3( tx, app.terrainData.heightAt( tx, tz ), tz ),
			yaw: Math.atan2( 41.5 - tx, - 110.8 - tz ),
			radius: 2.8,
			greeting: 'Welcome to the market — lighter, bottles, food, and the tools for the wood and the stone. Take what you need.',
			idle: 'Fresh supplies at the market stall.',
			material: game.stand.material,
			character: {
				url: base + 'models/characters/villagers/npc_sari.glb',
				idle: 'idle_neutral_01', talk: 'gestic_talk_relaxed_01', greet: 'wave_01',
			},
		} );
		this.vendor.sells = [];
		this.vendor.items = [ 'lighter', 'bottle', 'bread', 'canned', 'axe', 'pickaxe' ];
		// catalog grows with reputation: jerky at Regular, the coffee flask at Trusted
		this.vendor.tierItems = { 2: [ 'jerky' ], 3: [ 'coffee' ] };
		app.scene.add( this.vendor.group );
		game.vendors.push( this.vendor );
		// felled trees, mined rocks and built houses from earlier sessions
		applyWorldChanges( app, s.world );
		this._pkSeq = 0; // per-session counter for networked pickup ids

	}

	// ---- multiplayer pickups --------------------------------------------
	// A tossed / chopped item is announced to the room so friends see the same
	// pile on the ground. Whoever grabs it first keeps it; the 'pkx' event then
	// removes the copy on every other screen.
	dropPickup( x, y, z, itemId, n = 1, toss = null ) {

		const net = this.game.app?.net;
		const id = net?.connected ? `${ net.sid }:p${ ++ this._pkSeq }` : null;
		const it = this.pickups.spawn( x, y, z, itemId, n, toss, id ? { id } : null );
		if ( id ) net.sendEvent( {
			k: 'pk', id, item: itemId, n,
			p: [ + x.toFixed( 2 ), + y.toFixed( 2 ), + z.toFixed( 2 ) ],
			t: toss ? [ toss.x, toss.y, toss.z ] : null,
		} );
		return it;

	}

	// a friend's dropped item lands here as a remote pile — grabbable like any other
	spawnRemote( ev ) {

		if ( ! ev || typeof ev.id !== 'string' || ev.id.length > 48 ) return;
		if ( ! ITEMS[ ev.item ] || this.pickups.items.some( ( i ) => i.id === ev.id ) ) return;
		const p = ev.p;
		if ( ! Array.isArray( p ) || p.length < 3 || ! p.every( Number.isFinite ) ) return;
		const toss = Array.isArray( ev.t ) && ev.t.length === 3 && ev.t.every( Number.isFinite )
			? { x: ev.t[ 0 ], y: ev.t[ 1 ], z: ev.t[ 2 ] } : null;
		const n = Math.max( 1, Math.min( 99, Math.floor( ev.n ) || 1 ) );
		this.pickups.spawn( p[ 0 ], p[ 1 ], p[ 2 ], ev.item, n, toss, { id: ev.id, remote: true } );

	}

	// somebody (maybe us, maybe a friend) took this pile — drop our copy too
	removeRemote( id ) {

		if ( typeof id === 'string' ) this.pickups.removeById( id );

	}

	_announceGone( pk ) {

		const net = this.game.app?.net;
		if ( net?.connected && pk?.id ) net.sendEvent( { k: 'pkx', id: pk.id } );

	}

	// ---- per frame ------------------------------------------------------
	update( dt, p, inp ) {

		this.pickups.update( dt );
		this.campfire.update( dt );
		this._updateFalls( dt );
		if ( this.builder.active && p ) this.builder.updateGhost( p.position, p.yaw );
		this._hitT = Math.max( 0, this._hitT - dt );
		this._updateBuildTags();

		// fatigue: builds while sprinting and for a moment after each swing of the
		// axe / pick, drains slowly at rest; heavy fatigue slows the walk and at
		// WORK_TIRED stops gathering entirely until you sleep or wait it out
		const s = this.game.state;
		let d = - 1.6 * dt;
		if ( p && p.mode === 'walk' && inp ) {

			const sprint = inp.down( 'sprint' ) || inp.down( 'sprint' );
			const moving = inp.down( 'forward' ) || inp.down( 'left' ) || inp.down( 'back' ) || inp.down( 'right' ) || inp.down( 'ArrowUp' ) || inp.down( 'ArrowDown' ) || inp.down( 'ArrowLeft' ) || inp.down( 'ArrowRight' );
			if ( sprint && moving ) d += 5.0 * dt;

		}
		if ( this._hitT > 0 ) d += 2.2 * dt;
		s.fatigue = Math.max( 0, Math.min( 100, s.fatigue + d ) );
		if ( p && p.mode === 'walk' ) p.speedMul = s.fatigue >= 75 ? 0.72 : s.fatigue >= 45 ? 0.88 : 1;

	}

	// ---- prompts + E actions --------------------------------------------
	// Called from Game.update once the vendor / villager prompts have had their
	// chance; returns true when it claimed the interaction this frame.
	interact( inp, p ) {

		const game = this.game, s = game.state;
		const hud = game.hud;
		if ( p.mode !== 'walk' || game.fight || game._sleep || game._blackout ) return false;
		if ( hud && ( hud.invOpen || hud.standOpen || hud.catchOpen ) ) return false;
		if ( game._cardDismissed ) return false;
		const busy = game.rod && game.rod.lineInWater;
		// a trader in reach owns the E key — no pickups / chopping under their nose
		if ( this.vendor && this.vendor.inRange( p.position ) ) return false;
		// doors, beds, villager chat and rod hints already claimed the prompt — yield
		if ( p.prompt ) return false;

		// 1 — build mode: the ghost is live, Enter sets the foundation
		if ( this.builder.active ) {

			if ( ! p.prompt ) p.prompt = this.builder.ghostOk
				? { key: 'Enter', text: `Set the foundation here · needs ${ BUILD_COST_TEXT }` }
				: { key: 'Enter', text: 'No room for the foundation here — find flat, dry ground' };
			if ( inp.hit( 'Enter' ) ) {

				// +PI: the door gap (local +Z) ends up facing the way the player is looking
				const def = this.builder.place( p.yaw + Math.PI );
				if ( def ) game.toast( `Foundation set · haul ${ BUILD_COST_TEXT } to it`, 4200 );
				else game.toast( 'Not a valid spot for the foundation', 2000 );

			}
			return true;

		}

		// 2 — loose pickups on the ground
		const pk = this.pickups.nearest( p.position, 1.7 );
		if ( pk ) {

			const it = ITEMS[ pk.item ];
			if ( ! p.prompt ) p.prompt = { key: interactKey(), text: `Pick up ${ it ? it.name : pk.item }${ pk.n > 1 ? ` ×${ pk.n }` : '' }` };
			if ( inp.hit( 'interact' ) ) {

				const f = s.addItem( pk.item, pk.n );
				if ( f ) {

					this.pickups.take( pk );
					this._announceGone( pk );
					game.toast( `+${ it ? it.name : pk.item }${ pk.n > 1 ? ` ×${ pk.n }` : '' }`, 1600 );

				} else game.toast( 'No room in the backpack', 2000 );

			}
			return true;

		}

		// 3 — chop / mine nodes (skipped while the line is out)
		if ( ! busy ) {

			const node = this._nodeNear( p.position, 2.4 );
			const tired = s.fatigue >= WORK_TIRED;
			if ( node ) {

				if ( tired ) {

					if ( ! p.prompt ) p.prompt = { key: '…', text: 'Exhausted — sleep or wait for your breath' };

				} else {

					const hitsLeft = node.maxHits - node.hits;
					const tool = NODE_TOOL[ node.kind ];
					const hasTool = ! tool || s.countOf( tool ) > 0;
					if ( ! hasTool ) {

						if ( ! p.prompt ) p.prompt = { key: '…', text: `You need a ${ ITEMS[ tool ].name } — Sari sells tools at the market` };
						if ( inp.hit( 'interact' ) && this._hitT <= 0 ) game.toast( `Bare hands won\'t do — buy a ${ ITEMS[ tool ].name } from Sari first`, 3200 );

					} else {

						if ( ! p.prompt ) p.prompt = { key: interactKey(), text: `${ NODE_LABEL[ node.kind ] }${ hitsLeft > 1 ? ` · ${ hitsLeft - 1 } more` : '' }` };
						if ( inp.hit( 'interact' ) && this._hitT <= 0 ) this._hitNode( node, p );

					}

				}
				return true;

			}

		}

		// 4 — unfinished foundations: haul whatever the backpack can spare
		const b = this.builder.near( p.position );
		if ( b ) {

			const missing = MAT_ORDER.map( ( k ) => `${ ITEMS[ k ].name } ${ b.mats[ k ] || 0 }/${ BUILD_COST[ k ] }` ).join( ' · ' );
			if ( ! p.prompt ) p.prompt = { key: interactKey(), text: `Haul materials — ${ missing }` };
			if ( inp.hit( 'interact' ) ) {

				const moved = this.builder.deliver( b );
				if ( ! moved ) game.toast( 'Nothing to haul — chop trees, mine rocks, gather fiber first', 3000 );
				else if ( b.stage >= 2 ) game.toast( 'The cottage is up — it\'s yours now. Sleep inside to skip the night', 4200 );
				else game.toast( `Hauling… ${ MAT_ORDER.map( ( k ) => `${ k } ${ b.mats[ k ] }/${ BUILD_COST[ k ] }` ).join( ' · ' ) }`, 2400 );

			}
			return true;

		}

		// 5 — the campfire: light it (lighter from Sari), fill bottles at the sea,
		// boil seawater into fresh water
		const cd = Math.hypot( p.position.x - this.campfire.x, p.position.z - this.campfire.z );
		if ( cd < 2.8 ) {

			if ( ! this.campfire.lit ) {

				if ( ! p.prompt ) p.prompt = { key: interactKey(), text: 'Light the campfire' };
				if ( inp.hit( 'interact' ) ) {

					if ( s.countOf( 'lighter' ) > 0 ) {

						s.removeItems( 'lighter', 1 );
						this.campfire.setLit( true );
						s.world.campfireLit = true;
						s.save();
						game.toast( 'The fire catches — boil seawater bottles here', 3200 );

					} else game.toast( 'It won\'t light — you need a lighter. Sari sells them at the market', 3600 );

				}

			} else if ( s.countOf( 'brackish' ) > 0 ) {

				if ( ! p.prompt ) p.prompt = { key: interactKey(), text: 'Boil seawater into fresh water' };
				if ( inp.hit( 'interact' ) ) {

					s.removeItems( 'brackish', 1 );
					s.addItem( 'water', 1 );
					game.toast( '+Fresh water — drink it from the backpack (I)', 2400 );

				}

			} else if ( s.countOf( 'bottle' ) > 0 ) {

				if ( ! p.prompt ) p.prompt = { key: '…', text: 'Boil seawater bottles here — fill them at the water\'s edge first' };

			} else if ( ! p.prompt ) p.prompt = { key: '…', text: 'A warm fire · bottles and a lighter come from the market stall' };
			return true;

		}

		// 6 — fill an empty bottle in the shallows
		if ( ( p.surface === 'wetsand' || p.surface === 'water' ) && s.countOf( 'bottle' ) > 0 ) {

			if ( ! p.prompt ) p.prompt = { key: interactKey(), text: 'Fill the bottle with seawater' };
			if ( inp.hit( 'interact' ) ) {

				s.removeItems( 'bottle', 1 );
				s.addItem( 'brackish', 1 );
				game.toast( '+Seawater bottle — boil it at the campfire before drinking', 3000 );

			}
			return true;

		}

		return false;

	}

	// ---- floating build signs ----------------------------------------------
	// unfinished cottages hover a material checklist above the site so the haul
	// list reads from across the beach, not only in the E prompt
	_ensureTagLayer() {

		if ( this._tagLayer ) return this._tagLayer;
		if ( typeof document === 'undefined' ) return null;
		const layer = document.createElement( 'div' );
		layer.id = 'tw-build-tags';
		const ui = this.game.app.ui;
		( ( ui && ui.ui && ui.ui.root ) || document.body ).appendChild( layer );
		this._tagLayer = layer;
		this._buildTags = new Map();
		return layer;

	}

	_updateBuildTags() {

		const pending = this.builder.buildings.filter( ( b ) => b.stage < 2 );
		if ( ! pending.length ) {

			if ( this._buildTags ) for ( const el of this._buildTags.values() ) el.remove();
			this._buildTags = new Map();
			return;

		}
		const layer = this._ensureTagLayer();
		if ( ! layer ) return;
		const app = this.game.app, cam = app.camera;
		if ( ! this._tagV ) { this._tagV = new Vector3(); this._tagV2 = new Vector3(); }
		const seen = new Set();
		for ( const b of pending ) {

			seen.add( b );
			let el = this._buildTags.get( b );
			if ( ! el ) {

				el = document.createElement( 'div' );
				el.className = 'tw-build-tag';
				layer.appendChild( el );
				this._buildTags.set( b, el );

			}
			const sig = `${ b.stage }|${ MAT_ORDER.map( ( k ) => b.mats[ k ] || 0 ).join( ',' ) }`;
			if ( el._sig !== sig ) {

				el._sig = sig;
				const rows = MAT_ORDER.map( ( k ) => {

					const have = b.mats[ k ] || 0, need = BUILD_COST[ k ];
					return `<span class="tw-bt-mat${ have >= need ? ' is-done' : '' }">${ ITEMS[ k ].name } ${ have }/${ need }</span>`;

				} ).join( '' );
				el.innerHTML = `<span class="tw-bt-title">${ b.stage >= 1 ? 'Hauling materials…' : 'Foundation set — haul materials' }</span><span class="tw-bt-row">${ rows }</span>`;

			}
			const gy = app.terrainData.heightAt( b.def.x, b.def.z );
			const head = this._tagV.set( b.def.x, gy + 3.6, b.def.z );
			const view = this._tagV2.copy( head ).applyMatrix4( cam.matrixWorldInverse );
			const dist = head.distanceTo( cam.position );
			if ( view.z > - 0.4 || dist > 160 ) { el.style.opacity = '0'; continue; }
			const ndc = head.project( cam );
			const x = ( ndc.x * 0.5 + 0.5 ) * innerWidth;
			const y = ( - ndc.y * 0.5 + 0.5 ) * innerHeight;
			el.style.opacity = String( Math.min( 1, Math.max( 0.4, 1.6 - dist / 130 ) ) );
			el.style.transform = `translate(-50%,-100%) translate(${ x.toFixed( 1 ) }px,${ y.toFixed( 1 ) }px)`;

		}
		for ( const [ b, el ] of this._buildTags ) {

			if ( ! seen.has( b ) ) { el.remove(); this._buildTags.delete( b ); }

		}

	}

	_nodeNear( pos, range ) {

		let best = null, bd = range * range;
		for ( const n of this.nodes ) {

			const dx = n.x - pos.x, dz = n.z - pos.z, dy = ( n.y + 1 ) - pos.y;
			const d2 = dx * dx + dz * dz + Math.min( dy * dy, 4 );
			if ( d2 < bd ) { bd = d2; best = n; }

		}
		return best;

	}

	_hitNode( node, p ) {

		const game = this.game, s = game.state;
		node.hits ++;
		this._hitT = 0.55;
		s.fatigue = Math.min( 100, s.fatigue + 6 );
		const kind = node.kind, drop = NODE_DROP[ kind ];
		const last = node.hits >= node.maxHits;
		// trees and palms only give up their wood once they are on the ground
		const topples = kind === 'tree' || kind === 'palm';
		if ( ! last ) {

			const n = topples ? 0 : ( Math.random() < 0.4 ? 1 : 0 );
			if ( n ) this.dropPickup( node.x, node.y + 0.5, node.z, drop, n );
			game.toast( kind === 'rock' ? 'Chunks fly — almost there' : 'Timber! Keep going', 1400 );
			return;

		}
		// last swing: take the node out of play, then either start it falling
		// (the drop happens when it lands) or, for rocks and fiber, settle now
		const i = this.nodes.indexOf( node );
		if ( i >= 0 ) this.nodes.splice( i, 1 );
		if ( topples && this._startFall( node, p ) ) {

			game.toast( 'Timber! It is going over…', 1600 );
			return;

		}
		const n = NODE_YIELD[ kind ];
		this.dropPickup( node.x, node.y + 0.5, node.z, drop, n );
		markHarvested( game.app, node, s );
		game.toast( `${ ITEMS[ drop ].name } ×${ n } — pick it up (E) or throw it (Q)`, 2800 );

	}

	// remember a felled tree so it can be toppled frame by frame; returns false
	// when the scatter is not animatable and the caller should settle it at once
	_startFall( node, p ) {

		const veg = this.game.app?.vegetation;
		const idx = Number( node.ref.split( ':' )[ 1 ] );
		const t = node.kind === 'palm' ? veg?.palms : veg?.canopy;
		if ( ! t || ! t.inst || ! t.near || ! Number.isInteger( idx ) || idx < 0 || idx >= t.inst.count ) return false;
		// it falls the way the player is looking — away from the axe
		const dx = - Math.sin( p.yaw ), dz = - Math.cos( p.yaw );
		const len = Math.hypot( dx, dz ) || 1;
		this._falls.push( {
			node, t, idx, time: 0,
			// horizontal axis perpendicular to the fall direction: rotating about
			// it tips the trunk the way the player faces
			axis: new Vector3( dz / len, 0, - dx / len ),
			base: new Vector3( t.inst.px[ idx ], t.inst.py[ idx ], t.inst.pz[ idx ] ),
			rest: new Matrix4().fromArray( t.inst.matrices, idx * 16 ),
		} );
		return true;

	}

	// tip each falling tree about its base; on landing drop the wood and hide it
	_updateFalls( dt ) {

		if ( ! this._falls.length ) return;
		const app = this.game.app;
		const cam = app.camera ? app.camera.position : { x: 0, y: 0, z: 0 };
		for ( let i = this._falls.length - 1; i >= 0; i -- ) {

			const f = this._falls[ i ];
			f.time += dt;
			const u = Math.min( 1, f.time / FALL_TIME );
			// ease-in: it accelerates as it goes over, like something toppling
			_fmPivot.makeTranslation( f.base.x, f.base.y, f.base.z );
			_fmBack.makeTranslation( - f.base.x, - f.base.y, - f.base.z );
			_fmRot.makeRotationAxis( f.axis, FALL_TIP * u * u );
			_fmOut.copy( _fmPivot ).multiply( _fmRot ).multiply( _fmBack ).multiply( f.rest );
			_fmOut.toArray( f.t.inst.matrices, f.idx * 16 );
			if ( f.t.near ) f.t.update( cam, true );
			if ( u < 1 ) continue;
			// it has landed: now the driftwood appears and the trunk is cleared
			this._falls.splice( i, 1 );
			const node = f.node, drop = NODE_DROP[ node.kind ], n = NODE_YIELD[ node.kind ];
			this.dropPickup( node.x, node.y + 0.5, node.z, drop, n );
			markHarvested( app, node, this.game.state );
			this.game.toast( `${ ITEMS[ drop ].name } ×${ n } — pick it up (E) or throw it (Q)`, 2800 );

		}

	}

	// Build mode entry point (inventory panel → Build)
	startBuild( plan = null ) {

		const game = this.game;
		// The backpack planner passes a small 3×3 drawing. Sanitise it once here;
		// saved foundations keep their own copy in `def.plan`.
		this.builder.plan = planCells( { plan } ).map( ( cell ) => cell.key );
		this.builder.active = true;
		this.builder._beginGhost();
		game.toast( `Find a flat spot — your blueprint floats ahead · Enter sets it · Esc cancels`, 5000 );
		game.toast( `You'll need ${ BUILD_COST_TEXT } — chop trees, mine rocks, gather fiber`, 5000 );

	}

}
