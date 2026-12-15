import { Group, Mesh, Vector3, BufferGeometry, Float32BufferAttribute } from '../engine/index.js';
import { standard } from '../materials/Materials.js';
import { buildRockGeometry } from './terrain/RockGeometry.js';
import { sphere } from './boat/GeoKit.js';

// The falls on the upper ground: a stream-bed ribbon up the hill, a rock-walled notch,
// the falling curtain, a plunge pool with foam and drifting mist. The hillside here is a
// steady ~0.5 slope, so the drop is built as a rock ravine — the water sheet spans the
// local drop and the rocks frame it so it reads as a proper fall, not a wet slope.
//
//   new Waterfall( { scene, terrain, colliders } )   // after Village / terrain data exist
//   waterfall.update( dt )                           // once per frame
//
// The pool is shallow enough to wade; the curtain itself blocks with a collider so the
// player can't walk through the water sheet.

export const WATERFALL = { x: 97, z: - 219 }; // on the slope north of the upper lane

const rnd = (() => { let s = 97; return () => ( ( s = ( s * 16807 ) % 2147483647 ) / 2147483647 ); })();

function rockMaterial( name, color, rough = 0.95 ) {

	const m = standard( { name, color, roughness: rough, metalness: 0 } );
	m.attributes = { ao: 'f32' };
	m.varyings = { vAo: 'f32' };
	m.vertex = 'o.vAo = v.ao;';
	m.surface = /* wgsl */`
	// faceted rock: cavity AO plus a little large-scale tonal variation
	let n = fract( sin( dot( floor( in.P * 1.7 ), vec3f( 12.9, 78.2, 37.7 ) ) ) * 43758.5453 );
	s.albedo *= mix( 0.82, 1.06, n ) * mix( 0.62, 1.0, in.vs.vAo );
	s.roughness = clamp( s.roughness + ( n - 0.5 ) * 0.12, 0.6, 1.0 );
`;
	return m;

}

function fallMaterial( name, opts = {} ) {

	const m = standard( {
		name,
		color: opts.color ?? 0xdff2fa,
		transparent: true,
		opacity: opts.opacity ?? 0.5,
		roughness: 0.12,
		metalness: 0,
		side: 'double',
		depthWrite: false,
		uniforms: {
			fallT: [ 'f32', 0 ],
			fallSpeed: [ 'f32', opts.speed ?? 1 ],
			fallBase: [ 'f32', opts.base ?? 0 ],
		},
	} );
	m.surface = /* wgsl */`
	// falling water: pale streaks scrolling down the sheet, brighter and foamier
	// toward the base of the fall
	let streak = 0.72 + 0.28 * sin( in.P.y * 7.0 - mat.fallT * 11.0 * mat.fallSpeed
		+ sin( in.P.x * 19.0 + in.P.z * 23.0 ) * 1.6 );
	let foam = smoothstep( mat.fallBase + 1.4, mat.fallBase, in.P.y );
	let k = clamp( streak + foam * 0.35, 0.0, 1.0 );
	s.albedo = mix( vec3f( 0.55, 0.78, 0.88 ), vec3f( 0.96, 0.995, 1.0 ), k );
	s.alpha = mat.opacity * ( 0.45 + 0.55 * k );
	s.roughness = 0.1;
`;
	return m;

}

// a curtain of water: rows top -> bottom, each a shallow arc bulging toward +z
function curtainGeometry( top, bottom, width, segs = 12, cols = 6, bulge = 0.55 ) {

	const pos = [], uv = [], idx = [];
	for ( let i = 0; i <= segs; i ++ ) {

		const t = i / segs;
		const y = top.y + ( bottom.y - top.y ) * t;
		const z = top.z + ( bottom.z - top.z ) * t + Math.sin( t * Math.PI ) * bulge;
		for ( let j = 0; j <= cols; j ++ ) {

			const u = j / cols;
			pos.push( top.x - width / 2 + width * u, y, z );
			uv.push( u, t );

		}

	}
	for ( let i = 0; i < segs; i ++ ) for ( let j = 0; j < cols; j ++ ) {

		const a = i * ( cols + 1 ) + j, b = a + cols + 1;
		idx.push( a, b, a + 1, b, b + 1, a + 1 );

	}
	const g = new BufferGeometry();
	g.setAttribute( 'position', new Float32BufferAttribute( pos, 3 ) );
	g.setAttribute( 'uv', new Float32BufferAttribute( uv, 2 ) );
	g.setIndex( idx );
	g.computeVertexNormals();
	return g;

}

// a flat ribbon following the terrain (the stream feeding the lip)
function ribbonGeometry( terrain, x, z0, z1, width, step = 1 ) {

	const pos = [], idx = [];
	const dir = Math.sign( z1 - z0 );
	for ( let z = z0, n = 0; ; z += step * dir, n ++ ) {

		const zz = dir > 0 ? Math.min( z, z1 ) : Math.max( z, z1 );
		const y = terrain.heightAt( x, zz ) + 0.06;
		pos.push( x - width / 2, y, zz, x + width / 2, y, zz );
		if ( zz === z1 ) break;

	}
	const n = pos.length / 6;
	for ( let i = 0; i < n - 1; i ++ ) {

		const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
		idx.push( a, c, b, b, c, d );

	}
	const g = new BufferGeometry();
	g.setAttribute( 'position', new Float32BufferAttribute( pos, 3 ) );
	g.setIndex( idx );
	g.computeVertexNormals();
	return g;

}

// a flat fan disc (the plunge pool and the foam patch share it)
function discGeometry( radius, squashZ = 1, seg = 28 ) {

	const pos = [ 0, 0, 0 ], idx = [];
	for ( let i = 0; i <= seg; i ++ ) {

		const a = i / seg * Math.PI * 2;
		pos.push( Math.cos( a ) * radius, 0, Math.sin( a ) * radius * squashZ );

	}
	for ( let i = 1; i <= seg; i ++ ) idx.push( 0, i, i + 1 );
	const g = new BufferGeometry();
	g.setAttribute( 'position', new Float32BufferAttribute( pos, 3 ) );
	g.setIndex( idx );
	g.computeVertexNormals();
	return g;
}

export class Waterfall {

	constructor( { scene, terrain, colliders = null } ) {

		this.terrain = terrain;
		const F = this.pos = new Vector3( WATERFALL.x, 0, WATERFALL.z );
		// the lip sits just under the uphill crest; the pool where the slope flattens out
		this.topY = terrain.heightAt( F.x, F.z - 3.5 );
		this.lipY = this.topY - 0.6;
		this.poolY = terrain.heightAt( F.x, F.z + 6.5 ) + 0.55;
		this.group = new Group();
		this.group.name = 'Waterfall';
		this.group.position.copy( F );
		scene.add( this.group );

		const rockMat = rockMaterial( 'fallsRock', 0x6e695f, 0.96 );
		const rockMatWet = rockMaterial( 'fallsRockWet', 0x4c4a44, 0.9 );
		this.geos = [ 0, 1, 2, 3 ].map( ( s ) => buildRockGeometry( s, 300 + s * 77, 2 ) );
		this._rock = ( geo, x, z, sx, sy, sz, ry = 0, mat = rockMat ) => {

			// seat the rock on the lowest ground under it, ~35% buried
			const wx = F.x + x, wz = F.z + z;
			let ground = terrain.heightAt( wx, wz );
			for ( let a = 0; a < 6; a ++ ) ground = Math.min( ground, terrain.heightAt( wx + Math.cos( a ) * sx * 0.6, wz + Math.sin( a ) * sz * 0.6 ) );
			const m = new Mesh( geo, mat );
			m.position.set( x, ground + sy * 0.7, z );
			m.rotation.set( ( rnd() - 0.5 ) * 0.4, ry, ( rnd() - 0.5 ) * 0.4 );
			m.scale.set( sx, sy, sz );
			m.castShadow = true;
			m.receiveShadow = true;
			this.group.add( m );
			return m;

		};

		// ---- the ravine: flanking walls and a back wall so the sheet reads as a fall
		const wall = [
			// west wall (left of the fall, looking downhill)
			[ - 3.4, - 3.4, 1.9, 2.6, 2.4, 0.4 ], [ - 3.8, - 1.2, 1.5, 2.2, 2.0, 1.1 ], [ - 3.2, 1.0, 1.7, 2.4, 2.2, 2.0 ], [ - 3.6, 3.0, 1.4, 2.0, 1.8, 2.9 ],
			// east wall
			[ 3.4, - 3.4, 1.9, 2.6, 2.4, 0.4 ], [ 3.8, - 1.0, 1.5, 2.2, 2.0, 1.1 ], [ 3.2, 1.2, 1.7, 2.4, 2.2, 2.0 ], [ 3.6, 3.2, 1.4, 2.0, 1.8, 2.9 ],
			// back wall behind the lip
			[ - 1.8, - 4.6, 1.5, 2.2, 2.0, 3.6 ], [ 0, - 4.9, 1.8, 2.6, 2.4, 3.9 ], [ 1.8, - 4.6, 1.5, 2.2, 2.0, 3.6 ],
			// shoulder rocks above the lip
			[ - 2.6, - 4.0, 1.3, 1.8, 1.6, 3.3 ], [ 2.6, - 4.0, 1.3, 1.8, 1.6, 3.3 ],
		];
		wall.forEach( ( [ x, z, sx, sy, sz, ry ], i ) => {

			this._rock( this.geos[ i % 4 ], x, z, sx, sy, sz, ry, i > 8 ? rockMatWet : rockMat );

		} );
		// boulders tumbled at the pool's edge
		for ( let i = 0; i < 7; i ++ ) {

			const a = rnd() * Math.PI * 2, d = 3.4 + rnd() * 1.6;
			const s = 0.7 + rnd() * 1.1;
			this._rock( this.geos[ ( i + 1 ) % 4 ], Math.cos( a ) * d * 1.15, 6.0 + Math.sin( a ) * d * 0.55, s, s * 0.8, s, rnd() * 3, i % 2 ? rockMatWet : rockMat );

		}

		// ---- water: the lip sheet, the curtain, the plunge pool and the feeder stream
		this.fallMat = fallMaterial( 'fallsWater', { speed: 1, base: this.poolY, opacity: 0.55 } );
		this.poolMat = fallMaterial( 'fallsPool', { speed: 0.15, base: - 99, opacity: 0.5, color: 0xcfeef8 } );
		this.streamMat = fallMaterial( 'fallsStream', { speed: 0.6, base: - 99, opacity: 0.4, color: 0xd8f0f8 } );

		const lip = new Mesh( curtainGeometry(
			{ x: 0, y: this.lipY + 0.15, z: - 3.9 }, { x: 0, y: this.lipY + 0.1, z: - 3.2 }, 4.4, 2, 6, 0.1 ), this.fallMat );
		lip.name = 'FallsLip';
		lip.renderOrder = 5;
		this.group.add( lip );

		this.curtain = new Mesh( curtainGeometry(
			{ x: 0, y: this.lipY + 0.1, z: - 3.6 }, { x: 0, y: this.poolY + 0.15, z: 5.6 }, 4.6, 12, 6, 0.7 ), this.fallMat );
		this.curtain.name = 'FallsCurtain';
		this.curtain.renderOrder = 6;
		this.group.add( this.curtain );

		const poolGeo = discGeometry( 4.6, 0.8 );
		this.pool = new Mesh( poolGeo, this.poolMat );
		this.pool.position.set( 0, this.poolY + 0.02, 6.2 );
		this.pool.name = 'FallsPool';
		this.pool.renderOrder = 4;
		this.group.add( this.pool );

		// foam patch where the curtain lands
		const foamMat = standard( { name: 'fallsFoam', color: 0xf4fbff, transparent: true, opacity: 0.75, roughness: 0.6, depthWrite: false, side: 'double' } );
		this.foam = new Mesh( discGeometry( 1.9, 0.55, 20 ), foamMat );
		this.foam.position.set( 0, this.poolY + 0.07, 5.4 );
		this.foam.renderOrder = 7;
		this.group.add( this.foam );

		// the feeder stream up the hill to the lip
		this.stream = new Mesh( ribbonGeometry( terrain, F.x, F.z - 14, F.z - 4.0, 2.0 ), this.streamMat );
		this.stream.name = 'FallsStream';
		this.stream.position.sub( F );
		this.stream.renderOrder = 4;
		this.group.add( this.stream );

		// ---- mist: soft puffs rising off the pool
		const mistGeo = sphere( 0.5, 10, 7 );
		this.mist = [];
		for ( let i = 0; i < 6; i ++ ) {

			const m = new Mesh( mistGeo, standard( { name: 'fallsMist', color: 0xe8f6fb, transparent: true, opacity: 0.16, roughness: 1, depthWrite: false, side: 'double' } ) );
			m.renderOrder = 8;
			this.group.add( m );
			this.mist.push( { mesh: m, t: rnd(), speed: 0.1 + rnd() * 0.12, drift: rnd() * Math.PI * 2 } );

		}

		if ( colliders ) {

			// the flanking walls and the curtain itself
			for ( const [ x, z, sx, sz ] of [ [ - 3.5, - 1.2, 1.6, 4.4 ], [ 3.5, - 1.2, 1.6, 4.4 ], [ 0, - 3.9, 4.8, 0.9 ] ] ) {

				const wx = F.x + x, wz = F.z + z;
				colliders.addBox( new Vector3( wx, terrain.heightAt( wx, wz ) + 2, wz ), new Vector3( sx, 4, sz ), 0, { tag: 'falls' } );

			}

		}

		this.t = 0;

	}

	update( dt ) {

		this.t += dt;
		const T = this.t;
		this.fallMat.uniforms.fallT.value = T;
		this.streamMat.uniforms.fallT.value = T;
		this.poolMat.uniforms.fallT.value = T;
		// the foam breathes a little
		this.foam.scale.set( 1 + Math.sin( T * 2.1 ) * 0.05, 1, 1 + Math.sin( T * 1.7 ) * 0.04 );
		// mist puffs drift up and thin out, then restart
		for ( const p of this.mist ) {

			p.t += dt * p.speed;
			if ( p.t > 1 ) {

				p.t = 0;
				p.drift = rnd() * Math.PI * 2;

			}
			const k = p.t;
			p.mesh.position.set( Math.cos( p.drift ) * ( 0.5 + k * 1.6 ), this.poolY + 0.4 + k * 2.6, 5.6 + Math.sin( p.drift ) * ( 0.5 + k * 1.2 ) );
			p.mesh.scale.setScalar( 0.8 + k * 2.2 );
			p.mesh.material.opacity = 0.16 * Math.sin( k * Math.PI );

		}

	}

}
