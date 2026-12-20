// Village navigation graph + A* pathfinding + POI / seat registry for villager NPCs.
// Waypoints follow the real footpaths, boardwalks, pier, market plaza, beaches and open house
// interiors so NPCs travel purposefully without walking blindly into walls.

import { WORLD } from '../world/WorldLayout.js';

const BASE_NODES = [
	// Market plaza & boardwalk top
	{ id: 'plaza_c', x: 41.5, z: - 110.8, tags: [ 'plaza', 'social' ], label: 'Market Plaza' },
	{ id: 'plaza_w', x: 37.8, z: - 109.2, tags: [ 'plaza' ] },
	{ id: 'plaza_e', x: 44.8, z: - 109.6, tags: [ 'plaza' ] },
	{ id: 'plaza_s', x: 42.6, z: - 106.5, tags: [ 'plaza' ] },
	{ id: 'plaza_n', x: 43.8, z: - 115.6, tags: [ 'plaza' ] },

	// Main boardwalk -> Fish Stand -> Pier -> Pier Head
	{ id: 'bw_1', x: 44.8, z: - 100.5, tags: [ 'walk' ] },
	{ id: 'bw_2', x: 48.4, z: - 92.0, tags: [ 'walk' ] },
	{ id: 'bw_3', x: 52.4, z: - 82.0, tags: [ 'walk' ] },
	{ id: 'fish_stand', x: 52.3, z: - 74.6, tags: [ 'stall', 'social' ], look: { x: 49.9, z: - 74.6 }, label: 'Fish Stand' },
	{ id: 'bw_foot', x: 54.6, z: - 71.5, tags: [ 'walk' ] },
	{ id: 'pier_foot', x: 55.0, z: - 64.0, tags: [ 'pier' ] },
	{ id: 'pier_1', x: 55.0, z: - 44.0, tags: [ 'pier' ] },
	{ id: 'pier_2', x: 55.0, z: - 20.0, tags: [ 'pier' ] },
	{ id: 'pier_3', x: 55.0, z: 5.0, tags: [ 'pier' ] },
	{ id: 'pier_4', x: 55.0, z: 28.0, tags: [ 'pier' ] },
	{ id: 'pier_head', x: 55.0, z: 35.8, tags: [ 'pier', 'scenic', 'fishspot' ], look: { x: 55.0, z: 60.0 }, label: 'Pier Head' },
	{ id: 'pier_west', x: 50.6, z: 37.8, tags: [ 'scenic', 'fishspot' ], look: { x: 45.0, z: 58.0 }, label: 'Pier Overlook' },
	{ id: 'pier_east', x: 59.6, z: 37.8, tags: [ 'scenic' ], look: { x: 65.0, z: 42.0 }, label: 'Boat Mooring' },

	// Beach & east harbor -> Chandlery -> Boathouse
	{ id: 'beach_pier', x: 58.6, z: - 62.5, tags: [ 'beach' ], look: { x: 66.0, z: - 56.0 }, label: 'East Beach' },
	{ id: 'pasar_mina', x: 62.0, z: - 59.8, tags: [ 'stall', 'social' ], look: { x: 64.6, z: - 56.8 }, label: 'Pasar Mina' },
	{ id: 'beach_w1', x: 47.0, z: - 61.5, tags: [ 'beach' ] },
	{ id: 'beach_w2', x: 33.0, z: - 60.0, tags: [ 'beach' ] },
	{ id: 'beach_w3', x: 23.5, z: - 52.3, tags: [ 'beach', 'scenic' ], look: { x: 21.0, z: - 35.0 }, label: 'West Beach' },
	{ id: 'beach_w4', x: 11.5, z: - 63.0, tags: [ 'beach' ] },
	{ id: 'east_1', x: 54.5, z: - 90.0, tags: [ 'walk' ] },
	{ id: 'east_2', x: 61.8, z: - 85.2, tags: [ 'walk' ] },
	{ id: 'east_3', x: 71.0, z: - 79.0, tags: [ 'walk' ] },
	{ id: 'east_4', x: 86.0, z: - 71.0, tags: [ 'walk' ] },
	{ id: 'chandlery', x: 82.6, z: - 62.2, tags: [ 'stall', 'social' ], look: { x: 85.5, z: - 60.5 }, label: 'Chandlery' },
	{ id: 'boathouse', x: 91.2, z: - 51.4, tags: [ 'harbor', 'scenic' ], look: { x: 92.5, z: - 57.5 }, label: 'Boathouse' },

	// Front-row cottages & west village footpath
	{ id: 'front_w1', x: 32.0, z: - 109.0, tags: [ 'walk' ] },
	{ id: 'houseB_front', x: 27.0, z: - 105.6, tags: [ 'village' ], label: 'House B' },
	{ id: 'front_w2', x: 20.5, z: - 102.6, tags: [ 'walk' ] },
	{ id: 'houseA_front', x: 15.6, z: - 100.0, tags: [ 'village' ], label: 'Your Cottage' },
	{ id: 'sw_1', x: 16.5, z: - 92.0, tags: [ 'walk' ] },
	{ id: 'sw_2', x: 18.5, z: - 80.0, tags: [ 'walk' ] },
	{ id: 'sw_3', x: 20.0, z: - 68.0, tags: [ 'walk' ] },

	{ id: 'east_side', x: 53.5, z: - 98.5, tags: [ 'walk' ] },
	{ id: 'houseC_front', x: 61.8, z: - 99.1, tags: [ 'village' ], label: 'Harbor House' },
	{ id: 'houseD_front', x: 75.2, z: - 103.2, tags: [ 'village' ], label: 'Blue Cottage' },
	{ id: 'houseE_front', x: 86.5, z: - 108.5, tags: [ 'village' ] },

	// Middle & upper village streets
	{ id: 'up_1', x: 45.2, z: - 123.5, tags: [ 'walk' ] },
	{ id: 'up_2', x: 47.4, z: - 134.5, tags: [ 'walk' ] },
	{ id: 'up_3', x: 48.8, z: - 144.8, tags: [ 'walk' ] },
	{ id: 'mid_w1', x: 35.0, z: - 120.8, tags: [ 'walk' ] },
	{ id: 'mid_w2', x: 22.0, z: - 122.2, tags: [ 'village' ] },
	{ id: 'mid_w3', x: 9.5, z: - 120.5, tags: [ 'village' ] },
	{ id: 'mid_e1', x: 57.5, z: - 121.2, tags: [ 'village' ] },
	{ id: 'mid_e2', x: 73.0, z: - 124.5, tags: [ 'village' ] },
	{ id: 'mid_e3', x: 88.2, z: - 128.0, tags: [ 'village' ] },
	{ id: 'back_w1', x: 32.5, z: - 141.5, tags: [ 'village' ] },
	{ id: 'back_w2', x: 15.0, z: - 143.5, tags: [ 'village' ] },
	{ id: 'back_e1', x: 58.0, z: - 144.5, tags: [ 'village' ] },
	{ id: 'back_e2', x: 75.5, z: - 148.2, tags: [ 'village' ] },

	// Detour waypoints: keep every footpath clear of buildings, props and pilings.
	// Generated against the real collider world (capsule r=0.28, step 0.48).
	{ id: 'v_pn', x: 42.5, z: - 112.1, tags: [ 'walk' ] },
	{ id: 'v_pw', x: 37.5, z: - 109.7, tags: [ 'walk' ] },
	{ id: 'v_pe', x: 44.3, z: - 109.1, tags: [ 'walk' ] },
	{ id: 'v_pf1', x: 59.0, z: - 63.0, tags: [ 'walk' ] },
	{ id: 'v_pf2', x: 56.0, z: - 65.0, tags: [ 'walk' ] },
	{ id: 'v_pf3', x: 54.0, z: - 65.0, tags: [ 'walk' ] },
	{ id: 'v_bc1', x: 59.5, z: - 64.5, tags: [ 'walk' ] },
	{ id: 'v_bc2', x: 63.0, z: - 68.0, tags: [ 'walk' ] },
	{ id: 'v_bc3', x: 72.0, z: - 67.0, tags: [ 'walk' ] },
	{ id: 'v_cb', x: 84.1, z: - 59.2, tags: [ 'walk' ] },
	{ id: 'v_hb', x: 29.5, z: - 109.8, tags: [ 'walk' ] },
	{ id: 'v_ha1', x: 17.6, z: - 102.2, tags: [ 'walk' ] },
	{ id: 'v_ha2', x: 20.1, z: - 120.7, tags: [ 'walk' ] },
	{ id: 'v_hc', x: 58.0, z: - 101.2, tags: [ 'walk' ] },
	{ id: 'v_he1', x: 85.0, z: - 121.5, tags: [ 'walk' ] },
	{ id: 'v_he2', x: 86.0, z: - 126.0, tags: [ 'walk' ] },
	{ id: 'v_mw', x: 22.5, z: - 122.7, tags: [ 'walk' ] },
	{ id: 'v_m2', x: 19.0, z: - 122.2, tags: [ 'walk' ] },
	{ id: 'v_me', x: 71.5, z: - 123.0, tags: [ 'walk' ] },

	// Upper lane (new cottages O-R) reached from the plaza street
	{ id: 'up_4', x: 44.0, z: - 154.0, tags: [ 'walk' ] },
	{ id: 'up_5', x: 43.0, z: - 164.5, tags: [ 'walk' ] },
	{ id: 'lane_o', x: 16.5, z: - 164.0, tags: [ 'village' ], label: 'Upper Cottage' },
	{ id: 'lane_p', x: 38.5, z: - 166.5, tags: [ 'village' ] },
	{ id: 'lane_q', x: 61.0, z: - 168.0, tags: [ 'village' ] },
	{ id: 'lane_r', x: 82.0, z: - 164.0, tags: [ 'village' ] },
	// West lane (grove cottages S, T)
	{ id: 'west_1', x: - 8.0, z: - 118.5, tags: [ 'walk' ] },
	{ id: 'west_2', x: - 17.0, z: - 127.5, tags: [ 'village' ] },
	{ id: 'west_3', x: - 24.3, z: - 143.9, tags: [ 'village' ] },
	// approach nodes for the cottages the lanes now reach
	{ id: 'lane_x', x: 64.0, z: - 121.2, tags: [ 'walk' ] },
	{ id: 'lane_i', x: 74.8, z: - 121.5, tags: [ 'walk' ] },
	{ id: 'houseX_front', x: 65.0, z: - 128.8, tags: [ 'village' ] },
	{ id: 'houseI_front', x: 74.9, z: - 128.2, tags: [ 'village' ] },
	{ id: 'houseS_front', x: - 22.5, z: - 127.1, tags: [ 'village' ] },
	{ id: 'houseK_front', x: 4.7, z: - 145.4, tags: [ 'village' ] },
	// North lane (cottages U, V)
	{ id: 'north_1', x: 58.0, z: - 96.0, tags: [ 'walk' ] },
	{ id: 'houseU_front', x: 69.5, z: - 88.5, tags: [ 'village' ], label: 'North Cottage' },
	{ id: 'houseV_front', x: - 4.5, z: - 98.5, tags: [ 'village' ] },
];

const BASE_EDGES = [
	[ 'plaza_c', 'plaza_w' ], [ 'plaza_c', 'plaza_e' ], [ 'plaza_c', 'plaza_s' ], [ 'plaza_c', 'v_pn' ], [ 'v_pn', 'plaza_n' ],
	[ 'plaza_w', 'plaza_s' ], [ 'plaza_e', 'plaza_s' ],
	[ 'plaza_s', 'bw_1' ], [ 'bw_1', 'bw_2' ], [ 'bw_2', 'bw_3' ], [ 'bw_3', 'fish_stand' ],
	[ 'fish_stand', 'bw_foot' ], [ 'bw_foot', 'pier_foot' ],
	[ 'pier_foot', 'pier_1' ], [ 'pier_1', 'pier_2' ], [ 'pier_2', 'pier_3' ], [ 'pier_3', 'pier_4' ],
	[ 'pier_4', 'pier_head' ], [ 'pier_head', 'pier_west' ], [ 'pier_head', 'pier_east' ],

	[ 'pier_foot', 'v_pf2' ], [ 'v_pf2', 'v_pf1' ], [ 'v_pf1', 'beach_pier' ],
	[ 'beach_pier', 'pasar_mina' ], [ 'pasar_mina', 'v_bc1' ],
	[ 'pier_foot', 'v_pf3' ], [ 'v_pf3', 'beach_w1' ], [ 'beach_w1', 'beach_w2' ],
	[ 'beach_w2', 'beach_w3' ], [ 'beach_w3', 'beach_w4' ],
	[ 'bw_2', 'east_1' ], [ 'east_1', 'east_2' ], [ 'east_2', 'east_3' ], [ 'east_3', 'east_4' ],
	[ 'east_4', 'chandlery' ], [ 'chandlery', 'v_cb' ], [ 'v_cb', 'boathouse' ],
	[ 'beach_pier', 'v_bc1' ], [ 'v_bc1', 'v_bc2' ], [ 'v_bc2', 'v_bc3' ], [ 'v_bc3', 'chandlery' ],

	[ 'plaza_w', 'v_pw' ], [ 'v_pw', 'front_w1' ], [ 'front_w1', 'houseB_front' ], [ 'houseB_front', 'front_w2' ],
	[ 'front_w2', 'houseA_front' ], [ 'houseA_front', 'sw_1' ], [ 'sw_1', 'sw_2' ],
	[ 'sw_2', 'sw_3' ], [ 'sw_3', 'beach_w3' ],

	[ 'bw_1', 'east_side' ], [ 'plaza_e', 'v_pe' ], [ 'v_pe', 'east_side' ], [ 'east_side', 'houseC_front' ],
	[ 'houseC_front', 'houseD_front' ], [ 'houseD_front', 'houseE_front' ],

	[ 'plaza_n', 'up_1' ], [ 'up_1', 'up_2' ], [ 'up_2', 'up_3' ],
	[ 'up_1', 'mid_w1' ], [ 'mid_w1', 'v_mw' ], [ 'v_mw', 'mid_w2' ], [ 'mid_w2', 'v_m2' ], [ 'v_m2', 'mid_w3' ],
	[ 'up_1', 'mid_e1' ], [ 'mid_e1', 'v_me' ], [ 'v_me', 'mid_e2' ], [ 'mid_e2', 'mid_e3' ],
	[ 'mid_e1', 'v_hc' ], [ 'v_hc', 'houseC_front' ], [ 'mid_e2', 'houseD_front' ],
	[ 'mid_e3', 'v_he2' ], [ 'v_he2', 'v_he1' ], [ 'v_he1', 'houseE_front' ],
	[ 'up_2', 'back_w1' ], [ 'back_w1', 'back_w2' ],
	[ 'up_3', 'back_e1' ], [ 'back_e1', 'back_e2' ],
	[ 'mid_w1', 'v_hb' ], [ 'v_hb', 'houseB_front' ],
	[ 'mid_w2', 'v_ha2' ], [ 'v_ha2', 'v_ha1' ], [ 'v_ha1', 'houseA_front' ],

	// upper lane + west lane + north lane (the new cottages)
	[ 'up_3', 'up_4' ], [ 'up_4', 'up_5' ], [ 'up_5', 'lane_p' ], [ 'lane_p', 'lane_q' ], [ 'lane_q', 'lane_r' ],
	[ 'up_5', 'lane_o' ], [ 'lane_o', 'west_3' ], [ 'west_3', 'west_2' ], [ 'west_2', 'west_1' ], [ 'west_1', 'mid_w3' ],
	[ 'houseD_front', 'north_1' ], [ 'north_1', 'houseU_front' ], [ 'houseV_front', 'houseA_front' ],

	// cottage approaches off the east / west lanes
	[ 'mid_e1', 'lane_x' ], [ 'lane_x', 'lane_i' ], [ 'lane_x', 'houseX_front' ], [ 'lane_i', 'houseI_front' ],
	[ 'west_2', 'houseS_front' ], [ 'back_w2', 'houseK_front' ],
];

export class VillagerNav {

	constructor( { terrain = null, colliders = null, seats = [] } = {} ) {

		this.terrain = terrain;
		this.colliders = colliders;
		this.nodes = new Map();
		this.adj = new Map();
		this.seats = [];

		for ( const n of BASE_NODES ) {

			const y = this._heightAt( n.x, n.z );
			this.addNode( { ...n, y, tags: [ ...( n.tags || [] ) ] } );

		}

		for ( const [ a, b ] of BASE_EDGES ) this.connect( a, b );
		this.attachSeats( seats );

	}

	_heightAt( x, z ) {

		let g = this.terrain ? this.terrain.heightAt( x, z ) : 0;
		if ( this.colliders && this.colliders.groundHeightAt ) {

			const c = this.colliders.groundHeightAt( x, z, 50 );
			if ( c > g ) g = c;

		}

		return g;

	}

	addNode( node ) {

		this.nodes.set( node.id, node );
		if ( ! this.adj.has( node.id ) ) this.adj.set( node.id, [] );
		return node;

	}

	connect( idA, idB, cost = null ) {

		const a = this.nodes.get( idA ), b = this.nodes.get( idB );
		if ( ! a || ! b ) return;
		const d = cost ?? Math.hypot( a.x - b.x, a.z - b.z );
		const la = this.adj.get( idA ), lb = this.adj.get( idB );
		if ( ! la.some( ( e ) => e.to === idB ) ) la.push( { to: idB, cost: d } );
		if ( ! lb.some( ( e ) => e.to === idA ) ) lb.push( { to: idA, cost: d } );

	}

	// Register walkable approach chains for benches, pier seats, house porches, and open house interiors.
	attachSeats( seats ) {

		for ( let i = 0; i < seats.length; i ++ ) {

			const s = seats[ i ];
			// cottages reserved as player homes are private — NPCs keep to the public
			// houses, porches, benches and the pier
			if ( s.house && WORLD.playerHomes.includes( s.house ) ) continue;
			const seatId = `seat_${ i }`;
			const approachId = `seat_app_${ i }`;
			const appY = s.approach.y ?? s.floorY ?? this._heightAt( s.approach.x, s.approach.z );

			const isRoadNode = ( n ) => ! n.tags.includes( 'seat' ) && ! n.tags.includes( 'entry' ) && ! n.tags.includes( 'approach' );

			// attach entry chain (e.g. ground -> stair top -> open doorway -> interior) if present
			let prevId = null;
			if ( s.entry && s.entry.length ) {

				for ( let j = 0; j < s.entry.length; j ++ ) {

					const pt = s.entry[ j ];
					const eid = `seat_ent_${ i }_${ j }`;
					this.addNode( { id: eid, x: pt.x, y: pt.y ?? this._heightAt( pt.x, pt.z ), z: pt.z, tags: [ 'entry' ] } );
					if ( j === 0 ) {

						const nearest = this.nearestNode( pt.x, pt.z, isRoadNode );
						if ( nearest ) this.connect( nearest.id, eid );

					} else {

						this.connect( prevId, eid );

					}

					prevId = eid;

				}

			}

			this.addNode( { id: approachId, x: s.approach.x, y: appY, z: s.approach.z, tags: [ 'approach' ] } );
			if ( prevId ) {

				this.connect( prevId, approachId );

			} else {

				const nearest = this.nearestNode( s.approach.x, s.approach.z, isRoadNode );
				if ( nearest ) this.connect( nearest.id, approachId );

			}

			this.addNode( { id: seatId, x: s.approach.x, y: appY, z: s.approach.z, tags: [ 'seat', s.kind ] } );
			this.connect( approachId, seatId, 0.2 );

			this.seats.push( {
				...s,
				id: i,
				nodeId: seatId,
				approachId,
				occupiedBy: null,
			} );

		}

	}

	nearestNode( x, z, filter = null ) {

		let best = null, bestD2 = Infinity;
		for ( const n of this.nodes.values() ) {

			if ( filter && ! filter( n ) ) continue;
			const dx = n.x - x, dz = n.z - z;
			const d2 = dx * dx + dz * dz;
			if ( d2 < bestD2 ) { bestD2 = d2; best = n; }

		}

		return best;

	}

	nodesWithTag( tag ) {

		const out = [];
		for ( const n of this.nodes.values() ) if ( n.tags && n.tags.includes( tag ) ) out.push( n );
		return out;

	}

	// A* shortest path between two node IDs; returns array of node objects (including goal).
	findPath( startId, goalId ) {

		if ( ! this.nodes.has( startId ) || ! this.nodes.has( goalId ) ) return [];
		if ( startId === goalId ) return [ this.nodes.get( goalId ) ];

		const goal = this.nodes.get( goalId );
		const open = new Set( [ startId ] );
		const cameFrom = new Map();
		const gScore = new Map( [ [ startId, 0 ] ] );
		const fScore = new Map( [ [ startId, Math.hypot( this.nodes.get( startId ).x - goal.x, this.nodes.get( startId ).z - goal.z ) ] ] );

		while ( open.size > 0 ) {

			let cur = null, bestF = Infinity;
			for ( const id of open ) {

				const f = fScore.get( id ) ?? Infinity;
				if ( f < bestF ) { bestF = f; cur = id; }

			}

			if ( cur === goalId ) {

				const path = [];
				let k = cur;
				while ( k !== undefined ) {

					path.push( this.nodes.get( k ) );
					k = cameFrom.get( k );

				}

				path.reverse();
				return path;

			}

			open.delete( cur );
			const curG = gScore.get( cur ) ?? Infinity;
			for ( const edge of ( this.adj.get( cur ) || [] ) ) {

				const next = edge.to;
				const tentativeG = curG + edge.cost;
				if ( tentativeG < ( gScore.get( next ) ?? Infinity ) ) {

					cameFrom.set( next, cur );
					gScore.set( next, tentativeG );
					const n = this.nodes.get( next );
					fScore.set( next, tentativeG + Math.hypot( n.x - goal.x, n.z - goal.z ) );
					open.add( next );

				}

			}

		}

		return [];

	}

	// Test the entire capsule corridor before taking a geometric shortcut.
	segmentClear(x,z,target) {
		if(!this.colliders)return true;
		const distance=Math.hypot(target.x-x,target.z-z),steps=Math.max(1,Math.ceil(distance/0.18));
		let y=this._heightAt(x,z);
		for(let i=0;i<=steps;i++){
			const t=i/steps,px=x+(target.x-x)*t,pz=z+(target.z-z)*t;
			const ground=this._heightAt(px,pz);
			if(Math.abs(ground-y)>0.48)return false;
			const p={x:px,y:ground,z:pz};
			if(this.colliders.resolveCapsule(p,0.28,1.72,0.48,'door'))return false;
			y=ground;
		}
		return true;
	}

	// Route from an arbitrary world (x, z) to a goal node ID.
	pathFromPoint( x, z, goalId ) {

		const start = this.nearestNode( x, z, ( n ) => ! n.tags.includes( 'seat' ) );
		if ( ! start ) return [];
		const path = this.findPath( start.id, goalId );
		// skip the very first node if we're already closer to the second node (avoids backtracking)
		if ( path.length >= 2 ) {

			const d0 = Math.hypot( path[ 0 ].x - x, path[ 0 ].z - z );
			const d1 = Math.hypot( path[ 1 ].x - x, path[ 1 ].z - z );
			const seg = Math.hypot( path[ 1 ].x - path[ 0 ].x, path[ 1 ].z - path[ 0 ].z );
			if ( (d0 < 1.2 || d1 < seg) && this.segmentClear(x,z,path[1]) ) path.shift();

		}

		return path;

	}

	pickFreeSeat( preferKinds = null, rng = Math.random, exclude = null ) {

		const pool = this.seats.filter( ( s ) => s.occupiedBy === null && ( ! preferKinds || preferKinds.includes( s.kind ) ) && ( ! exclude || ! exclude.has( s.nodeId ) ) );
		if ( ! pool.length ) return null;
		return pool[ Math.floor( rng() * pool.length ) ];

	}

	pickDestination( currentId = null, preferTags = null, rng = Math.random, exclude = null ) {

		let pool = [ ...this.nodes.values() ].filter( ( n ) => ! n.tags.includes( 'seat' ) && ! n.tags.includes( 'entry' ) && ! n.tags.includes( 'approach' ) && n.id !== currentId && ( ! exclude || ! exclude.has( n.id ) ) );
		if ( preferTags && preferTags.length ) {

			const tagged = pool.filter( ( n ) => preferTags.some( ( t ) => n.tags.includes( t ) ) );
			if ( tagged.length ) pool = tagged;

		}

		if ( ! pool.length ) return null;
		return pool[ Math.floor( rng() * pool.length ) ];

	}

}
