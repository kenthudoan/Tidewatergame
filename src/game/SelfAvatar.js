// The fisher's own body: the Rocketbox GLB picked in character creation, standing
// in the world at the player's feet. Hidden in first person (the camera sits
// inside the head); shown in third person, walking / idling with the player.
// Same load + normalise recipe as RemotePlayers._loadModel.
import { SkinnedModel } from '../engine/render/Skinning.js';
import { loadGLB } from '../engine/loaders/GLTF.js';
import { MODELS, skinnedBounds } from './Villagers.js';
import { loadChar, TINTS } from '../net/characters.js';

const BASE_URL = ( ( import.meta.env && import.meta.env.BASE_URL ) || '/' );
const NPC_HEIGHT = 1.72;
const CHAR_POLL = 2; // seconds between outfit-change checks (menu "Change look")

export class SelfAvatar {

	constructor( app ) {

		this.app = app;
		this.model = null;
		this.spec = null;
		this._charKey = '';
		this._loading = false;
		this._poll = 0;
		this._anim = null;
		void this._sync( true );

	}

	// (re)load when the saved outfit/tint changed — char create runs before the
	// app exists, but "Change look" in the menu can swap it mid-session
	async _sync( force = false ) {

		if ( this._loading ) return;
		const c = loadChar();
		const key = c.file + '|' + c.tint;
		if ( ! force && key === this._charKey ) return;
		this._charKey = key;
		this._loading = true;
		try {

			const spec = MODELS.find( ( m ) => m.file === c.file ) || MODELS[ 0 ];
			const gltf = await loadGLB( BASE_URL + 'models/characters/villagers/' + spec.file );
			const tint = TINTS[ ( c.tint | 0 ) % TINTS.length ];
			const model = await SkinnedModel.create( gltf, { materials: ( { gltfMaterial } ) => {

				const pbr = ( gltfMaterial && gltfMaterial.pbrMetallicRoughness ) || {};
				const base = pbr.baseColorFactor || [ 1, 1, 1, 1 ];
				return {
					color: [
						Math.min( 1, base[ 0 ] * 0.65 + tint[ 0 ] * 0.35 ),
						Math.min( 1, base[ 1 ] * 0.65 + tint[ 1 ] * 0.35 ),
						Math.min( 1, base[ 2 ] * 0.65 + tint[ 2 ] * 0.35 ),
						base[ 3 ] ?? 1,
					],
					roughness: Math.max( 0.8, pbr.roughnessFactor ?? 0.8 ),
					metalness: 0,
				};

			} } );
			// idle clip posed, measured, feet on y = 0 — same normalisation as the NPCs
			model.group.scale.setScalar( 1 );
			const idle = spec.clips.idle;
			if ( idle && model.clips.has( idle ) ) model.play( idle, { fade: 0, loop: true } );
			model.update( 0 );
			const b = skinnedBounds( model );
			const s = b.height > 0.05 && Number.isFinite( b.height ) ? NPC_HEIGHT / b.height : ( spec.scale || 1 );
			model.group.scale.setScalar( s );
			if ( Number.isFinite( b.minY ) ) model.group.position.y = Math.min( 0.4, Math.max( - 0.4, - b.minY * s ) );
			model.group.visible = false;
			this.app?.scene?.add( model.group );
			if ( this.model ) this.model.group.parent?.remove( this.model.group );
			this.model = model;
			this.spec = spec;
			this._anim = idle && model.clips.has( idle ) ? model.current : null;

		} catch ( e ) {

			console.warn( '[avatar] could not load ' + c.file, e );

		} finally {

			this._loading = false;

		}

	}

	update( dt ) {

		this._poll -= dt;
		if ( this._poll <= 0 ) {

			this._poll = CHAR_POLL;
			void this._sync();

		}
		const p = this.app?.player, m = this.model;
		if ( ! p || ! m ) return;
		const on = ! this.app.freeCam && p.viewMode === 'third' && ( p.mode === 'walk' || p.mode === 'swim' );
		const g = m.group;
		if ( g.visible !== on ) g.visible = on;
		if ( ! on ) return;

		// player.position is the feet — the group origin rides the same foot offset
		// measured at load time (userData.baseY), exactly like the remote avatars
		if ( g.userData.baseY === undefined ) g.userData.baseY = g.position.y;
		g.position.set( p.position.x, p.position.y + g.userData.baseY, p.position.z );

		// face the way you're swimming/walking; at a standstill face where you look
		const sp = Math.hypot( p.velocity.x, p.velocity.z );
		const target = sp > 0.4 ? Math.atan2( p.velocity.x, p.velocity.z ) : p.yaw + Math.PI;
		let d = target - g.rotation.y;
		d = Math.atan2( Math.sin( d ), Math.cos( d ) );
		g.rotation.y += d * Math.min( 1, dt * 10 );

		const K = this.spec.clips;
		let want = sp > 0.5 && K.walk ? K.walk : K.idle;
		if ( ! m.clips.has( want ) ) want = K.idle;
		if ( m.current !== want ) this._anim = m.play( want, { fade: 0.3, loop: want !== K.wave } );
		if ( this._anim && want === K.walk ) this._anim.speed = Math.min( 1.8, Math.max( 0.6, sp / 1.4 ) );
		m.update( dt );

	}

}
