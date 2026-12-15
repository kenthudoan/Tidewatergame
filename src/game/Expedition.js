// Expedition islands: the far satellites in IslandShape.js marked `gated` sit
// behind a storm wall. A boat below the island's `tier` cannot enter the ring —
// Game.updateBoat turns it back at the boundary and warns the skipper. The same
// rings (and a few open-water storm cells on the way out) shove the hull with
// wind drift, so the crossing is a real passage, not a teleport.
//
//   gateAt( x, z )      -> { gate, dist } when inside a gate ring, else null
//   stormAt( x, z )     -> { gate?, cell?, push } storm drift info or null
import { ISLANDS } from '../world/terrain/IslandShape.js';
import { boatTierOf } from './Boats.js';

// how far past the island's own coast the wall stands (m) — kept small so the
// ring never swallows a neighbouring isle
const WALL_MARGIN = 50;

export const GATES = ISLANDS
	.filter( ( i ) => i.gated )
	.map( ( i ) => ( {
		name: i.name, x: i.x, z: i.z,
		r: Math.max( i.rx, i.rz ) + WALL_MARGIN,
		coast: Math.max( i.rx, i.rz ),
		tier: i.tier,
	} ) );

// open-water storm cells between the mainland and the far islands — the
// "badai di tengah" on the passage out
export const STORM_CELLS = [
	{ x: 330, z: 540, r: 90 },   // the run southeast toward Pulau Angin
	{ x: - 300, z: 600, r: 95 }, // the run southwest toward Pulau Kabut
	{ x: 120, z: 730, r: 90 },   // the run south toward Pulau Petir
];

// the gate ring a point sits inside (null when clear water / mainland)
export function gateAt( x, z ) {

	for ( const g of GATES ) {

		const dx = x - g.x, dz = z - g.z;
		const d = Math.hypot( dx, dz );
		if ( d < g.r ) return { gate: g, dist: d, nx: dx / ( d || 1 ), nz: dz / ( d || 1 ) };

	}
	return null;

}

// the gate ring a point is approaching (within `margin` of the wall)
export function gateNear( x, z, margin = 0 ) {

	for ( const g of GATES ) {

		const d = Math.hypot( x - g.x, z - g.z );
		if ( d < g.r + margin ) return { gate: g, dist: d };

	}
	return null;

}

// storm info at a point: inside a gate ring (the wall itself is the storm) or
// inside an open-water cell. `push` is a unit-ish drift direction (swirl + out).
export function stormAt( x, z ) {

	const g = gateAt( x, z );
	if ( g ) {

		// inside the wall: blow away from the island core, swirling a little
		const px = - g.nz, pz = g.nx; // tangent
		return {
			gate: g.gate, cell: null, strength: 2.1,
			push: { x: g.nx * 0.7 + px * 0.5, z: g.nz * 0.7 + pz * 0.5 },
		};

	}
	for ( const c of STORM_CELLS ) {

		const dx = x - c.x, dz = z - c.z;
		const d = Math.hypot( dx, dz );
		if ( d < c.r ) {

			const nx = dx / ( d || 1 ), nz = dz / ( d || 1 );
			const px = - nz, pz = nx;
			// stronger toward the cell's heart
			const k = 0.6 + 0.8 * ( 1 - d / c.r );
			return {
				gate: null, cell: c, strength: k,
				push: { x: nx * 0.5 + px * 0.9, z: nz * 0.5 + pz * 0.9 },
			};

		}

	}
	return null;

}

// can this boat tier enter the gate? (the "mission" is the hull upgrade itself)
export function gateOpen( gate, boatId ) {

	return boatTierOf( boatId ) >= gate.tier;

}
