import { Group, Mesh, BufferGeometry, BufferAttribute, Matrix4, Matrix3, Vector3, Quaternion, Color } from '../engine/index.js';
import { loadGLB } from '../engine/loaders/GLTF.js';
import { standard } from '../materials/Materials.js';
import { Vendor } from './Vendor.js';

// Extra village buildings built from real CC0 GLB models (Poly Pizza / Quaternius —
// see public/models/buildings/CREDITS.md): a market hall with its own shopkeeper,
// a windmill landmark on the upper ground, and a few huts / a storage shed for
// dressing the lanes the cottage rows leave empty.
//
// The Quaternius kits ship untextured: every primitive's colour comes from its
// glTF material's baseColorFactor, so each distinct colour becomes one shared
// `standard` material. Models arrive in odd units — each placement measures the
// world-space bounds and scales the piece to a target height, feet on the ground.

const BASE = ( ( import.meta.env && import.meta.env.BASE_URL ) || '/' ) + 'models/buildings/';

// where things go: x/z on the ground, yaw faces the piece's front (+Z) toward the lane.
// `height` scales the model to that tall; `width` scales it to that wide instead —
// use width for squat props (stalls, houses) whose height would blow up the footprint.
const PLACES = [
	{ file: 'market_stalls.glb', x: 64.6, z: - 56.8, yaw: - 2.3, width: 5.6, shop: true },
	// the lighthouse stands on the eastern headland, facing the channel the boats run
	{ file: 'lighthouse.glb', x: 197, z: - 82, yaw: 0.8, height: 12 },
	{ file: 'hut.glb', x: 14, z: - 54, yaw: 0.9, height: 3.4 },
	{ file: 'storage_hut.glb', x: 98, z: - 64, yaw: - 1.2, height: 3.0 },
	{ file: 'houses.glb', x: 48, z: - 104, yaw: 0.15, width: 8.5 },
];

// The Quaternius "Fantasy RTS" kits ship a dark medieval palette (oxblood roofs, mud
// browns) that reads wrong next to the pastel fishing village. Remap the kit's flat
// colours toward weathered tropical tones — same hues, muted and sun-bleached.
const RECOLOR = new Map( Object.entries( {
	0x70190f: 0x8f4f38, // oxblood roof -> terracotta
	0x6f7062: 0xd8d2c4, // pale grey -> limewash
	0x3e3f37: 0x5c564a, // dark grey -> weathered grey-brown
	0x3f250e: 0x5a4632, // dark mud brown -> driftwood
	0x604019: 0xa9825a, // tan -> sun-bleached timber
	0x754e17: 0x8a6a42, // ochre -> weathered wood
	0x747566: 0xcfc9b8, // khaki -> plaster
	0x182e03: 0x3e5c34, // near-black green -> palm green
	0x625c03: 0xc7a94e, // dull yellow -> straw
	0x480101: 0xb85c48, // bright red -> coral
	0x623a0d: 0xa86a35, // orange-brown -> rust
	0x7c7c7c: 0xb8b8b8, // mid grey -> galvanized
	0x303030: 0x4a4a4a, // charcoal -> slate
} ).map( ( [ k, v ] ) => [ Number( k ), v ] ) );

export class GltfShops {

	constructor( { scene, terrain, colliders, material = null } ) {

		this.group = new Group();
		this.group.name = 'GltfShops';
		scene.add( this.group );
		this.vendor = null;
		this.ready = Promise.all( PLACES.map( ( p ) => this._place( p, { scene, terrain, colliders, material } ) ) )
			.catch( ( e ) => console.error( 'GltfShops: failed to place buildings', e ) );

	}

	async _place( p, { scene, terrain, colliders, material } ) {

		const g = await loadGLB( BASE + p.file );
		const piece = buildStatic( g );
		// world-space bounds of the merged geometry
		const bb = geometryBounds( piece );
		const h = bb.max.y - bb.min.y || 1;
		const span = Math.max( bb.max.x - bb.min.x, bb.max.z - bb.min.z ) || 1;
		// `width` targets the horizontal footprint (squat props), `height` the vertical
		const s = p.width ? p.width / span : p.height / h;
		const sizeY = h * s; // real height after scaling (colliders + vendor stand-off)
		const cx = ( bb.min.x + bb.max.x ) / 2, cz = ( bb.min.z + bb.max.z ) / 2, cy = ( bb.min.y + bb.max.y ) / 2;

		const inner = new Group();
		inner.scale.setScalar( s );
		inner.position.set( - cx * s, - cy * s, - cz * s );
		inner.add( piece );
		const g2 = new Group();
		const gy = terrain ? terrain.heightAt( p.x, p.z ) : 0;
		// after centering, the model's bottom edge sits (cy - min.y) * s above the pivot:
		// drop the pivot so the lowest vertex lands on the ground
		g2.position.set( p.x, gy - ( bb.min.y - cy ) * s, p.z );
		g2.rotation.y = p.yaw;
		g2.name = 'GLB:' + p.file;
		g2.add( inner );
		this.group.add( g2 );
		g2.traverse( ( o ) => { if ( o.isMesh ) { o.castShadow = true; o.receiveShadow = true; } } );

		// solid footprint so players and NPCs can't walk through the walls. The box
		// reaches 4 m below the base height so slopes can't leave the lower face
		// collider-less, and hugs the bounds (0.95) instead of shrinking inside them.
		if ( colliders ) {

			const hx = Math.max( 0.4, ( bb.max.x - bb.min.x ) / 2 * s * 0.95 );
			const hz = Math.max( 0.4, ( bb.max.z - bb.min.z ) / 2 * s * 0.95 );
			colliders.addBox( new Vector3( p.x, gy + sizeY * 0.4, p.z ), new Vector3( hx, sizeY * 0.4 + 4, hz ), p.yaw, { tag: 'gltfShop' } );

		}

		if ( p.shop ) this._addVendor( p, gy, sizeY, bb, s, terrain, material );

	}

	_addVendor( p, gy, sizeY, bb, s, terrain, material ) {

		// the stall's front is local +Z: the keeper stands a step in front of it,
		// clear of the collider box (scaled depth half + a little room)
		const stand = ( bb.max.z - bb.min.z ) / 2 * s * 0.95 + 0.8;
		const f = new Vector3( 0, 0, stand ).applyAxisAngle( new Vector3( 0, 1, 0 ), p.yaw );
		const vx = p.x + f.x, vz = p.z + f.z;
		const vendor = new Vendor( {
			name: 'Mas Rian · Pasar Mina',
			kind: 'shop',
			position: new Vector3( vx, terrain ? terrain.heightAt( vx, vz ) : gy, vz ),
			yaw: p.yaw + Math.PI,
			radius: 3.0,
			greeting: 'Bait, ice and the basics — the market hall stocks what the chandlery doesn\'t.',
			material,
			character: {
				url: BASE.replace( 'models/buildings/', 'models/characters/villagers/' ) + 'npc_rian.glb',
				idle: 'idle_neutral_01', talk: 'gestic_talk_relaxed_01', greet: 'wave_01',
			},
			look: { shirt: 0x3f6f8c, trousers: 0x4a3b32, apron: 0xd8d0bc, hatStyle: 'none' },
		} );
		// the market's shelf: hold space and diesel by the drum, plus the bait crates
		vendor.sells = [ 'hold', 'fuel' ];
		vendor.sellsBait = true;
		this.group.parent.add( vendor.group );
		this.vendor = vendor;

	}

	update( dt, player ) {

		if ( this.vendor ) this.vendor.update( dt, player );

	}

}

// ---- static geometry from a parsed glTF ------------------------------------

// floats for an accessor (normalized integers expanded), then world matrix applied
function buildStatic( gltf ) {

	const group = new Group();
	group.name = 'static:' + ( gltf.json.asset && gltf.json.asset.generator || 'glb' );
	const N = gltf.nodes.length;
	const world = new Array( N );
	const local = ( n ) => {

		const m = new Matrix4();
		const t = n.t || [ 0, 0, 0 ], r = n.r || [ 0, 0, 0, 1 ], s = n.s || [ 1, 1, 1 ];
		return m.compose( new Vector3( t[ 0 ], t[ 1 ], t[ 2 ] ), new Quaternion( r[ 0 ], r[ 1 ], r[ 2 ], r[ 3 ] ), new Vector3( s[ 0 ], s[ 1 ], s[ 2 ] ) );

	};
	const visit = ( i, parent ) => {

		const m = new Matrix4().multiplyMatrices( parent, local( gltf.nodes[ i ] ) );
		world[ i ] = m;
		for ( const c of gltf.nodes[ i ].children ) visit( c, m );

	};
	for ( const r of gltf.roots ) visit( r, new Matrix4() );

	// one shared material per glTF material index (colours are flat baseColorFactor)
	const mats = new Map();
	const matFor = ( mi ) => {

		if ( ! mats.has( mi ) ) {

			const gm = gltf.materials[ mi ] || {};
			const pbr = gm.pbrMetallicRoughness || {};
			const f = pbr.baseColorFactor || [ 1, 1, 1, 1 ];
			let hex = ( Math.round( f[ 0 ] * 255 ) << 16 ) | ( Math.round( f[ 1 ] * 255 ) << 8 ) | Math.round( f[ 2 ] * 255 );
			if ( RECOLOR.has( hex ) ) hex = RECOLOR.get( hex );
			mats.set( mi, standard( {
				name: 'glbmat:' + ( gm.name || mi ),
				color: new Color( hex ),
				roughness: pbr.roughnessFactor ?? 0.85,
				metalness: pbr.metallicFactor ?? 0,
				side: 'double',
			} ) );

		}
		return mats.get( mi );

	};

	for ( let i = 0; i < N; i ++ ) {

		const node = gltf.nodes[ i ];
		if ( node.mesh === undefined ) continue;
		const w = world[ i ];
		const nm = new Matrix3().getNormalMatrix( w );
		for ( const p of gltf.meshes[ node.mesh ] ) {

			if ( p.mode !== undefined && p.mode !== 4 ) continue;
			const geo = new BufferGeometry();
			const A = p.attributes;
			if ( A.POSITION ) geo.setAttribute( 'position', new BufferAttribute( applyPos( floats( A.POSITION ), w ), 3 ) );
			if ( A.NORMAL ) {

				const n = floats( A.NORMAL );
				geo.setAttribute( 'normal', new BufferAttribute( applyNor( n.array, n.itemSize, nm ), 3 ) );

			}
			if ( A.TEXCOORD_0 ) geo.setAttribute( 'uv', new BufferAttribute( floats( A.TEXCOORD_0 ).array, 2 ) );
			if ( p.indices ) geo.setIndex( new BufferAttribute( p.indices instanceof Uint8Array ? Uint16Array.from( p.indices ) : p.indices, 1 ) );
			if ( geo.computeBoundingSphere ) geo.computeBoundingSphere();
			const mesh = new Mesh( geo, matFor( p.material ) );
			mesh.frustumCulled = true;
			group.add( mesh );

		}

	}
	return group;

}

function floats( a ) {

	if ( a.array instanceof Float32Array ) return { array: a.array, itemSize: a.itemSize };
	const k = a.normalized ? 1 / ( a.componentType === 5120 ? 127 : a.componentType === 5121 ? 255 : a.componentType === 5122 ? 32767 : 65535 ) : 1;
	return { array: Float32Array.from( a.array, ( x ) => x * k ), itemSize: a.itemSize };

}

function applyPos( attr, w ) {

	const a = new BufferAttribute( attr.array, attr.itemSize );
	a.applyMatrix4( w );
	return a.array;

}

function applyNor( array, itemSize, nm ) {

	const out = new Float32Array( array.length );
	for ( let i = 0; i < array.length; i += itemSize ) {

		const x = array[ i ], y = array[ i + 1 ], z = array[ i + 2 ];
		// Matrix3 is column-major: v' = M * v
		out[ i ] = nm.elements[ 0 ] * x + nm.elements[ 3 ] * y + nm.elements[ 6 ] * z;
		out[ i + 1 ] = nm.elements[ 1 ] * x + nm.elements[ 4 ] * y + nm.elements[ 7 ] * z;
		out[ i + 2 ] = nm.elements[ 2 ] * x + nm.elements[ 5 ] * y + nm.elements[ 8 ] * z;

	}
	return out;

}

// bounds over every mesh's position attribute (already in GLB world space)
function geometryBounds( group ) {

	const box = { min: { x: Infinity, y: Infinity, z: Infinity }, max: { x: - Infinity, y: - Infinity, z: - Infinity } };
	group.traverse( ( o ) => {

		const p = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
		if ( ! p ) return;
		const arr = p.array;
		for ( let i = 0; i < arr.length; i += 3 ) {

			const x = arr[ i ], y = arr[ i + 1 ], z = arr[ i + 2 ];
			if ( x < box.min.x ) box.min.x = x;
			if ( y < box.min.y ) box.min.y = y;
			if ( z < box.min.z ) box.min.z = z;
			if ( x > box.max.x ) box.max.x = x;
			if ( y > box.max.y ) box.max.y = y;
			if ( z > box.max.z ) box.max.z = z;

		}

	} );
	return box;

}
