import * as THREE from '../engine/index.js';

// Free-fly debug camera: drag (or pointer lock) to look, WASD + QE to move, Shift = fast.
export class FlyCamera {

	constructor( camera, dom, input ) {

		this.camera = camera;
		this.dom = dom;
		this.input = input;
		this.yaw = 0;
		this.pitch = 0;
		this.speed = 8;
		this.enabled = true;
		this.lookSens = 1;
		this.velocity = new THREE.Vector3();
		this._fwd = new THREE.Vector3();
		this._right = new THREE.Vector3();

	}

	setPose( position, yaw, pitch ) {

		this.camera.position.copy( position );
		this.yaw = yaw;
		this.pitch = pitch;
		this.apply();

	}

	apply() {

		this.camera.rotation.set( this.pitch, this.yaw, 0, 'YXZ' );

	}

	update( dt ) {

		if ( ! this.enabled ) return;
		const inp = this.input;
		const look = inp.consumeLook();
		const sens = 0.0022 * this.lookSens;
		this.yaw -= look.x * sens;
		this.pitch -= look.y * sens;
		this.pitch = Math.max( - 1.55, Math.min( 1.55, this.pitch ) );
		this.apply();

		const fast = inp.down( 'sprint' ) || inp.down( 'sprint' );
		const speed = this.speed * ( fast ? 6 : 1 );
		this.camera.getWorldDirection( this._fwd );
		this._right.crossVectors( this._fwd, this.camera.up ).normalize();
		const move = new THREE.Vector3();
		if ( inp.down( 'forward' ) ) move.add( this._fwd );
		if ( inp.down( 'back' ) ) move.sub( this._fwd );
		if ( inp.down( 'right' ) ) move.add( this._right );
		if ( inp.down( 'left' ) ) move.sub( this._right );
		if ( inp.down( 'interact' ) || inp.down( 'jump' ) ) move.y += 1;
		if ( inp.down( 'throw' ) || inp.down( 'dive' ) ) move.y -= 1;
		if ( move.lengthSq() > 0 ) move.normalize().multiplyScalar( speed );
		this.velocity.lerp( move, 1 - Math.exp( - dt * 8 ) );
		this.camera.position.addScaledVector( this.velocity, dt );

	}

}
