// The storm walls around the expedition islands (Expedition.js GATES) and the
// open-water storm cells on the way out: a dark mist cylinder, wind-driven rain
// streaks (instanced thin boxes) and the occasional lightning flicker. Pure
// dressing — the gameplay (gate blocking, wind drift) lives in Game /
// BoatController. Rain only ticks for storms near the camera.
import { Group, Mesh, InstancedMesh, CylinderGeometry, BoxGeometry, Matrix4, Quaternion, Vector3, Euler } from '../engine/index.js';
import { basicMaterial } from '../engine/render/Material.js';
import { GATES, STORM_CELLS } from './Expedition.js';

const FLASH_TIME = 0.3;
const RAIN_SLOPE = 0.18; // wind slant of the streaks
const _m = new Matrix4();
const _q = new Quaternion();
const _e = new Euler( RAIN_SLOPE, 0, RAIN_SLOPE * 0.6 );
const _p = new Vector3();
const _s = new Vector3( 1, 1, 1 );

export class StormFront {

	constructor( scene ) {

		this.group = new Group();
		this.group.name = 'StormFront';
		scene.add( this.group );
		this.storms = [];

		for ( const g of GATES ) this.storms.push( this._make( g.x, g.z, g.r, g.coast, true, g.name ) );
		for ( const c of STORM_CELLS ) this.storms.push( this._make( c.x, c.z, c.r, 0, false, 'Badai' ) );

	}

	// one storm: mist wall (gates only) + rain streaks filling the storm volume
	_make( x, z, r, coast, wall, name ) {

		const s = { x, z, r, coast, name, flash: 0, nextFlash: 3 + Math.random() * 9, rain: null, wallMat: null, wallMesh: null };

		if ( wall ) {

			const geo = new CylinderGeometry( r, r * 1.02, 90, 48, 1, true );
			const mat = basicMaterial( { name: 'stormWall-' + name, color: 0x18222f, transparent: true, opacity: 0.34, side: 'double', depthWrite: false } );
			const mesh = new Mesh( geo, mat );
			mesh.position.set( x, 42, z );
			mesh.renderOrder = 5;
			this.group.add( mesh );
			s.wallMesh = mesh;
			s.wallMat = mat;

		}

		// rain: streaks scattered through the annulus between the island's coast
		// and the wall (or the whole cell for open water)
		const inner = coast * 0.92;
		const count = wall ? 1400 : 650;
		const drops = [];
		for ( let i = 0; i < count; i ++ ) {

			const a = Math.random() * Math.PI * 2;
			const d = inner + Math.sqrt( Math.random() ) * ( r - inner );
			drops.push( {
				x: x + Math.cos( a ) * d, z: z + Math.sin( a ) * d,
				y: Math.random() * 55, v: 16 + Math.random() * 8,
			} );

		}
		const rgeo = new BoxGeometry( 0.018, 3.2, 0.018 );
		const rmat = basicMaterial( { name: 'stormRain-' + name, color: 0x9fb6cc, transparent: true, opacity: 0.4, depthWrite: false } );
		const rain = new InstancedMesh( rgeo, rmat, count );
		rain.name = 'storm-rain-' + name;
		rain.frustumCulled = false;
		rain.visible = false;
		rain.userData.drops = drops;
		this.group.add( rain );
		s.rain = rain;

		return s;

	}

	update( dt, camera ) {

		if ( ! camera ) return;
		const cx = camera.position.x, cz = camera.position.z;
		for ( const s of this.storms ) {

			const near = Math.hypot( cx - s.x, cz - s.z ) < s.r + 160;
			if ( s.rain ) s.rain.visible = near;
			// the mist wall stays on the horizon from the mainland — the far isles
			// read as hazy silhouettes until you sail close
			if ( s.wallMesh ) s.wallMesh.visible = s.wallMesh.position.distanceTo( camera.position ) < s.r + 800;

			// lightning: a brief bright flicker on the wall / rain
			s.nextFlash -= dt;
			if ( s.nextFlash <= 0 ) {

				s.nextFlash = 5 + Math.random() * 11;
				s.flash = FLASH_TIME;

			}
			if ( s.flash > 0 ) {

				s.flash -= dt;
				const k = Math.max( 0, s.flash / FLASH_TIME );
				const on = s.flash > FLASH_TIME * 0.6 ? 1 : 0.4;
				if ( s.wallMat ) {

					s.wallMat.color.setRGB( 0.09 + 0.55 * on * k, 0.13 + 0.62 * on * k, 0.18 + 0.7 * on * k );
					s.wallMat.opacity = 0.34 + 0.3 * on * k;

				}
				if ( s.rain ) s.rain.material.opacity = 0.4 + 0.4 * on * k;

			} else {

				if ( s.wallMat ) {

					s.wallMat.color.setRGB( 0.09, 0.13, 0.18 );
					s.wallMat.opacity = 0.34;

				}
				if ( s.rain ) s.rain.material.opacity = 0.4;

			}

			if ( ! near || ! s.rain ) continue;

			// fall + wrap; the shared tilt quaternion slants the streaks with the wind
			_q.setFromEuler( _e );
			const drops = s.rain.userData.drops;
			const im = s.rain.instanceMatrix;
			for ( let i = 0; i < drops.length; i ++ ) {

				const d = drops[ i ];
				d.y -= d.v * dt;
				if ( d.y < 0 ) d.y += 55;
				_p.set( d.x, d.y, d.z );
				_m.compose( _p, _q, _s );
				s.rain.setMatrixAt( i, _m );

			}
			im.needsUpdate = true;

		}

	}

}
