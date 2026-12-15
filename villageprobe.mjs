// scratch: flag houses that sit far from every path, or too close to a neighbour
import { readFileSync } from 'node:fs';
import { PATHS, polylineDistance } from './src/world/terrain/IslandShape.js';

const src = readFileSync( new URL( './src/world/Village.js', import.meta.url ), 'utf8' );
const navSrc = readFileSync( new URL( './src/game/VillagerNav.js', import.meta.url ), 'utf8' );

// house specs from _layout(): name, x, z, yaw, w, d, porch depth
const houses = [];
const layout = src.slice( src.indexOf( '_layout( rand )' ), src.indexOf( '// carve gentle building pads' ) );
for ( const m of layout.matchAll( /name: '([A-Za-z0-9]+)'/g ) ) {

	const rest = layout.slice( m.index, m.index + 420 );
	const x = /\bx: (-? ?[\d.]+)/.exec( rest ), z = /\bz: (-? ?[\d.]+)/.exec( rest ), yaw = /\byaw: (-? ?[\d.]+)/.exec( rest );
	if ( ! x || ! z || ! yaw ) continue;
	const w = /\bw: ([\d.]+)/.exec( rest ), d = /\bd: ([\d.]+)/.exec( rest );
	const porch = /porch: \{ depth: ([\d.]+)/.exec( rest );
	houses.push( {
		name: m[ 1 ], x: +x[ 1 ].replace( / /g, '' ), z: +z[ 1 ].replace( / /g, '' ), yaw: +yaw[ 1 ].replace( / /g, '' ),
		w: w ? +w[ 1 ] : 4, d: d ? +d[ 1 ] : 4,
		porch: porch ? +porch[ 1 ] : 1.0,
		stilts: /foundation: 'stilts'/.test( rest ),
	} );

}

// oriented footprint: local rect x ∈ [-w/2, w/2], z ∈ [-d/2, d/2 + porch]
const toLocal = ( h, x, z ) => {

	const dx = x - h.x, dz = z - h.z, c = Math.cos( h.yaw ), s = Math.sin( h.yaw );
	return [ dx * c - dz * s, dx * s + dz * c ];

};
const rectDist = ( h, x, z ) => {

	const [ lx, lz ] = toLocal( h, x, z );
	const hw = h.w / 2, z0 = - h.d / 2, z1 = h.d / 2 + h.porch;
	const dx = Math.max( Math.abs( lx ) - hw, 0 );
	const dz = Math.max( Math.max( z0 - lz, lz - z1 ), 0 );
	return Math.hypot( dx, dz );

};

// boardwalk polylines from the constructor (main + sidePaths)
const walks = [];
for ( const m of src.matchAll( /buildBoardwalk\(/g ) ) {

	const chunk = src.slice( m.index, m.index + 700 );
	const end = chunk.indexOf( '], {' );
	if ( end < 0 ) continue;
	const pts = [ ...chunk.slice( 0, end ).matchAll( /\[\s*(-? ?[\d.]+),\s*(-? ?[\d.]+)\s*\]/g ) ].map( p => [ +p[ 1 ].replace( / /g, '' ), +p[ 2 ].replace( / /g, '' ) ] );
	if ( pts.length > 1 ) walks.push( pts );

}

const lanes = [ ...PATHS.map( p => p.pts ), ...walks ];
const laneNames = [ ...PATHS.map( ( _, i ) => 'path' + i ), ...walks.map( ( _, i ) => 'walk' + i ) ];

const laneRect = ( pts, h ) => {

	let best = Infinity;
	for ( let k = 0; k < pts.length - 1; k ++ ) {

		const a = pts[ k ], b = pts[ k + 1 ];
		for ( let t = 0; t <= 1; t += 0.1 ) best = Math.min( best, rectDist( h, a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * t, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * t ) );

	}
	return best;

};

const distTo = ( x, z ) => Math.min( ...lanes.map( pts => polylineDistance( pts, x, z )[ 0 ] ) );

console.log( `houses ${ houses.length }, lanes ${ lanes.length }` );
console.log( '-- door (front centre) distance to nearest path --' );
const rows = [];
for ( const h of houses ) {

	const fx = h.x + ( h.d / 2 + h.porch ) * Math.sin( h.yaw );
	const fz = h.z + ( h.d / 2 + h.porch ) * Math.cos( h.yaw );
	rows.push( { name: h.name, door: distTo( fx, fz ), stilts: h.stilts } );

}
rows.sort( ( a, b ) => b.door - a.door );
for ( const r of rows ) if ( r.door > 6 ) console.log( '  ' + r.name.padEnd( 6 ), 'door', r.door.toFixed( 1 ).padStart( 5 ), r.stilts ? ' (stilt hut)' : '' );

console.log( '-- lanes closer than 0.6 m to a footprint (clipping) --' );
laneNames.forEach( ( ln, li ) => {

	for ( const h of houses ) {

		const c = laneRect( lanes[ li ], h );
		if ( c < 0.6 ) console.log( `  ${ ln } → ${ h.name }: clearance ${ c.toFixed( 2 ) } m` );

	}

} );

console.log( '-- neighbour gaps (rect clearance) --' );
for ( let i = 0; i < houses.length; i ++ ) for ( let j = i + 1; j < houses.length; j ++ ) {

	const a = houses[ i ], b = houses[ j ];
	// sample b's corners against a's rect and vice versa
	let gap = Infinity;
	for ( const [ p, q ] of [ [ a, b ], [ b, a ] ] ) {

		const c = Math.cos( p.yaw ), s = Math.sin( p.yaw );
		const hw = q.w / 2, hd = q.d / 2;
		for ( const [ sx, sz ] of [ [ - hw, - hd ], [ hw, - hd ], [ hw, hd ], [ - hw, hd ] ] ) {

			gap = Math.min( gap, rectDist( p, q.x + sx * c + sz * s, q.z - sx * s + sz * c ) );

		}

	}
	if ( gap < 1.5 ) console.log( `  ${ a.name }-${ b.name } gap ${ gap.toFixed( 2 ) } m` );

}

console.log( '-- nav nodes / edges inside a footprint --' );
const nodes = [];
for ( const m of navSrc.matchAll( /\{ id: '([\w]+)', x: ( ?- ?[\d.]+), z: ( ?- ?[\d.]+)/g ) ) nodes.push( { id: m[ 1 ], x: +m[ 2 ].replace( / /g, '' ), z: +m[ 3 ].replace( / /g, '' ) } );
for ( const n of nodes ) for ( const h of houses ) {

	const c = rectDist( h, n.x, n.z );
	if ( c === 0 ) console.log( `  node ${ n.id } inside ${ h.name }` );
	else if ( c < 1 ) console.log( `  node ${ n.id } ${ c.toFixed( 2 ) } m from ${ h.name }` );

}
const byId = Object.fromEntries( nodes.map( n => [ n.id, n ] ) );
for ( const m of navSrc.matchAll( /\[ '([\w]+)', '([\w]+)' \]/g ) ) {

	const a = byId[ m[ 1 ] ], b = byId[ m[ 2 ] ];
	if ( ! a || ! b ) continue;
	for ( const h of houses ) {

		let best = Infinity;
		for ( let t = 0; t <= 1; t += 0.05 ) best = Math.min( best, rectDist( h, a.x + ( b.x - a.x ) * t, a.z + ( b.z - a.z ) * t ) );
		if ( best < 0.4 ) console.log( `  edge ${ m[ 1 ] }→${ m[ 2 ] } clips ${ h.name } (${ best.toFixed( 2 ) } m)` );

	}

}
