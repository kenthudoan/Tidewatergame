// Probe GLB building kits: per top-level node world-space bounds + mesh count.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'public/models/buildings';
const files = process.argv[2] ? [ process.argv[2 ] ] : [ 'market_stalls.glb', 'market_stalls_compact.glb', 'houses.glb', 'house_a.glb', 'hut.glb', 'storage_hut.glb', 'windmill.glb', 'town_center.glb' ];

function parseGlb( buf ) {

	const jsonLen = buf.readUInt32LE( 12 );
	const json = JSON.parse( buf.subarray( 20, 20 + jsonLen ).toString( 'utf8' ) );
	return json;

}

// compose node TRS chain; returns world matrix per node index (column-major like glTF)
function worldMatrices( j ) {

	const N = j.nodes.length;
	const world = new Array( N ).fill( null );
	const local = ( n ) => {

		const t = n.translation || [ 0, 0, 0 ], r = n.rotation || [ 0, 0, 0, 1 ], s = n.scale || [ 1, 1, 1 ];
		// mat4 from TRS (glTF column-major)
		const [ x, y, z, w ] = r;
		const x2 = x + x, y2 = y + y, z2 = z + z;
		const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2;
		const wx = w * x2, wy = w * y2, wz = w * z2;
		const m = new Float64Array( 16 );
		m[ 0 ] = ( 1 - ( yy + zz ) ) * s[ 0 ]; m[ 1 ] = ( xy + wz ) * s[ 0 ]; m[ 2 ] = ( xz - wy ) * s[ 0 ]; m[ 3 ] = 0;
		m[ 4 ] = ( xy - wz ) * s[ 1 ]; m[ 5 ] = ( 1 - ( xx + zz ) ) * s[ 1 ]; m[ 6 ] = ( yz + wx ) * s[ 1 ]; m[ 7 ] = 0;
		m[ 8 ] = ( xz + wy ) * s[ 2 ]; m[ 9 ] = ( yz - wx ) * s[ 2 ]; m[ 10 ] = ( 1 - ( xx + yy ) ) * s[ 2 ]; m[ 11 ] = 0;
		m[ 12 ] = t[ 0 ]; m[ 13 ] = t[ 1 ]; m[ 14 ] = t[ 2 ]; m[ 15 ] = 1;
		return m;

	};
	const mul = ( a, b ) => {

		const o = new Float64Array( 16 );
		for ( let c = 0; c < 4; c ++ ) for ( let r = 0; r < 4; r ++ ) {

			let s = 0;
			for ( let k = 0; k < 4; k ++ ) s += a[ k * 4 + r ] * b[ c * 4 + k ];
			o[ c * 4 + r ] = s;

		}
		return o;

	};
	const visit = ( i, parent ) => {

		world[ i ] = mul( parent, local( j.nodes[ i ] ) );
		for ( const c of j.nodes[ i ].children || [] ) visit( c, world[ i ] );

	};
	const scene = j.scenes[ j.scene ?? 0 ];
	for ( const r of scene.nodes ) visit( r, new Float64Array( [ 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 ] ) );
	return world;

}

function xformBounds( min, max, m ) {

	// conservative AABB of transformed AABB (8 corners)
	const out = { min: [ Infinity, Infinity, Infinity ], max: [ - Infinity, - Infinity, - Infinity ] };
	for ( let i = 0; i < 8; i ++ ) {

		const x = i & 1 ? max[ 0 ] : min[ 0 ], y = i & 2 ? max[ 1 ] : min[ 1 ], z = i & 4 ? max[ 2 ] : min[ 2 ];
		const wx = m[ 0 ] * x + m[ 4 ] * y + m[ 8 ] * z + m[ 12 ];
		const wy = m[ 1 ] * x + m[ 5 ] * y + m[ 9 ] * z + m[ 13 ];
		const wz = m[ 2 ] * x + m[ 6 ] * y + m[ 10 ] * z + m[ 14 ];
		out.min[ 0 ] = Math.min( out.min[ 0 ], wx ); out.max[ 0 ] = Math.max( out.max[ 0 ], wx );
		out.min[ 1 ] = Math.min( out.min[ 1 ], wy ); out.max[ 1 ] = Math.max( out.max[ 1 ], wy );
		out.min[ 2 ] = Math.min( out.min[ 2 ], wz ); out.max[ 2 ] = Math.max( out.max[ 2 ], wz );

	}
	return out;

}

const fmt = ( b ) => `x[${ b.min[ 0 ].toFixed( 2 ) }..${ b.max[ 0 ].toFixed( 2 ) }] y[${ b.min[ 1 ].toFixed( 2 ) }..${ b.max[ 1 ].toFixed( 2 ) }] z[${ b.min[ 2 ].toFixed( 2 ) }..${ b.max[ 2 ].toFixed( 2 ) }]  size ${ ( b.max[ 0 ] - b.min[ 0 ] ).toFixed( 1 ) }x${ ( b.max[ 1 ] - b.min[ 1 ] ).toFixed( 1 ) }x${ ( b.max[ 2 ] - b.min[ 2 ] ).toFixed( 1 ) }`;

for ( const f of files ) {

	const j = parseGlb( readFileSync( join( DIR, f ) ) );
	const world = worldMatrices( j );
	const scene = j.scenes[ j.scene ?? 0 ];
	console.log( `\n=== ${ f } — ${ j.nodes.length } nodes, ${ ( j.meshes || [] ).length } meshes, roots: ${ scene.nodes.length }` );
	for ( const ri of scene.nodes ) {

		const n = j.nodes[ ri ];
		const hasMesh = ( i ) => j.nodes[ i ].mesh !== undefined || ( j.nodes[ i ].children || [] ).some( hasMesh );
		if ( ! hasMesh( ri ) ) continue;
		// bounds of this root subtree
		const box = { min: [ Infinity, Infinity, Infinity ], max: [ - Infinity, - Infinity, - Infinity ] };
		const walk = ( i ) => {

			const nd = j.nodes[ i ];
			if ( nd.mesh !== undefined ) for ( const prim of j.meshes[ nd.mesh ].primitives ) {

				const acc = j.accessors[ prim.attributes.POSITION ];
				if ( ! acc.min || ! acc.max ) continue;
				const tb = xformBounds( acc.min, acc.max, world[ i ] );
				for ( let k = 0; k < 3; k ++ ) {

					box.min[ k ] = Math.min( box.min[ k ], tb.min[ k ] );
					box.max[ k ] = Math.max( box.max[ k ], tb.max[ k ] );

				}

			}
			for ( const c of nd.children || [] ) walk( c );

		};
		walk( ri );
		console.log( `  root#${ ri } "${ n.name || '' }"  ${ fmt( box ) }` );

	}

}
