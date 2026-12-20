// Remote players seen through TideNet: a villager GLB avatar (same rigs the NPCs
// use), a DOM nickname tag floating over the head, walk/idle animation from the
// peer's movement, and a kinematic copy of the boat while somebody else drives it.
import { Vector3, Quaternion } from '../engine/index.js';
import { SkinnedModel } from '../engine/render/Skinning.js';
import { loadGLB } from '../engine/loaders/GLTF.js';
import { MODELS, skinnedBounds } from './Villagers.js';
import { TINTS } from '../net/characters.js';
import { homeNameForPeer } from '../net/homes.js';
import { WORLD } from '../world/WorldLayout.js';
import { playLocomotion } from './CharacterLocomotion.js';
import { CharacterActionPose } from './CharacterActionPose.js';

const BASE_URL = ( ( import.meta.env && import.meta.env.BASE_URL ) || '/' );
const NPC_HEIGHT = 1.72;
const TAG_HEIGHT = 2.0;
const STATE_TTL = 0.9;   // seconds without a state packet before the boat copy releases
const wrapAngle = ( a ) => Math.atan2( Math.sin( a ), Math.cos( a ) );

function hashStr( s ) {

	let h = 2166136261;
	for ( let i = 0; i < s.length; i ++ ) h = Math.imul( h ^ s.charCodeAt( i ), 16777619 );
	return h >>> 0;

}

const _v = new Vector3();
const _v2 = new Vector3();

export class RemotePlayers {

	constructor( app ) {

		this.app = app;
		this.net = null;      // TideNet session (set by bindNet) — resolves each peer's cottage
		this.peers = new Map(); // canonical peerKey -> record (one avatar per person)
		this._idMap = new Map(); // every peerKey (one per signalling strategy) -> record
		this._boat = null;     // latest remote boat state { pos, quat, thr, rpm, at }
		this._boatPrev = new Vector3();
		this._boatActive = false;
		this._tagLayer = null;

	}

	// ---------------------------------------------------------------- peers

	// the net session this avatar set belongs to (for cottage assignment)
	bindNet( net ) {

		this.net = net || null;

	}

	// lookup a record by ANY of the peer's connection ids (nostr + torrent keys)
	byNetId( peerKey ) {

		return this._idMap.get( peerKey ) || null;

	}

	addPeer( peerKey, { name = 'Explorer', color = 0, model = null, tint: tintIdx = null, pic = null, sid = null } = {} ) {

		// the same player is reachable over both signalling strategies (two peer ids,
		// one `sid` in the hello): merge them into a single avatar
		if ( sid ) {

			for ( const r of this.peers.values() ) {

				if ( r.sid === sid ) {

					// a state packet can arrive before this strategy's hello and spawn a
					// sid-less stand-in under the same key — retire it or it lingers
					// frozen at the spawn point next to the real avatar
					const stale = this.peers.get( peerKey );
					if ( stale && stale !== r ) {

						stale.model?.group.parent?.remove( stale.model.group );
						stale.tag?.remove();
						this.peers.delete( peerKey );
						for ( const [ k, v ] of this._idMap ) if ( v === stale ) this._idMap.delete( k );

					}
					r.ids.add( peerKey );
					this._idMap.set( peerKey, r );
					if ( r.name !== name && r.tagName ) { r.name = name; r.tagName.textContent = name; }
					if ( pic && pic !== r.pic ) { r.pic = pic; this._setTagPic( r ); }
					this._refreshHouse( r, sid );
					return r;

				}

			}

		}
		let r = this.peers.get( peerKey );
		if ( r ) {

			const changed = r.name !== name;
			r.name = name;
			r.sid = sid || r.sid;
			if ( r.tagName ) r.tagName.textContent = name;
			if ( pic && pic !== r.pic ) { r.pic = pic; this._setTagPic( r ); }
			return r;

		}
		const h = hashStr( peerKey );
		// the peer's chosen outfit wins; the hash pick is the fallback for old clients
		const spec = ( model && MODELS.find( ( m ) => m.file === model ) ) || MODELS[ h % MODELS.length ];
		const tint = TINTS[ ( tintIdx ?? ( ( h >>> 8 ) % TINTS.length ) ) % TINTS.length ];
		// every player gets their own cottage (assigned deterministically from the room
		// roster); peers on old clients without a sid fall back to the hash pick
		const homeName = homeNameForPeer( this.net, { sid, _key: peerKey } ) || this._houseFor( h ).name;
		const home = ( this.app?.village?.homes || {} )[ homeName ];
		const house = home
			? { name: homeName, x: home.x, z: home.z, floorY: home.floorY, r: 3 }
			: this._houseFor( h );
		// spawn inside their own cottage like the host does — the first real state
		// packet snaps them to their actual position a moment later anyway
		const spawn = home && home.spawn
			? home.spawn.clone()
			: ( WORLD.start ? WORLD.start.position.clone() : new Vector3( house.x, ( house.floorY ?? 0 ) + 0.1, house.z + ( house.r ?? 3 ) + 1.6 ) );

		r = {
			key: peerKey, ids: new Set( [ peerKey ] ), sid, name, color, spec, tint, house, pic,
			model: null, anim: null,
			pos: spawn.clone(), tgt: spawn.clone(),
			yaw: 0, tgtYaw: 0, has: false,
			mv: 0, mode: 'walk', sit: false, lastState: 0,
			vel: new Vector3(), lastTgt: null, // dead-reckoning: velocity estimate for prediction
		};
		this.peers.set( peerKey, r );
		this._idMap.set( peerKey, r );
		this._makeTag( r );
		this._loadModel( r );
		this.app?.game?.toast?.( `${ name } joined the island`, 3200 );
		return r;

	}

	removePeer( peerKey, silent = false ) {

		const r = this._idMap.get( peerKey ) || this.peers.get( peerKey );
		if ( ! r ) return;
		// one of the player's two strategy connections dropped: keep the avatar
		// while the other is still alive
		if ( r.ids && r.ids.size > 1 ) {

			r.ids.delete( peerKey );
			this._idMap.delete( peerKey );
			return;

		}
		r.model?.group.parent?.remove( r.model.group );
		r.tag?.remove();
		this.peers.delete( r.key );
		// drop every strategy key that points at this record, not just the one that left
		for ( const id of ( r.ids || [ peerKey ] ) ) this._idMap.delete( id );
		this._idMap.delete( peerKey );
		if ( ! silent ) this.app?.game?.toast?.( `${ r.name } left the island`, 2600 );

	}

	clear() {

		for ( const r of [ ...this.peers.values() ] ) {

			r.model?.group.parent?.remove( r.model.group );
			r.tag?.remove();

		}
		this.peers.clear();
		this._idMap.clear();
		this._boat = null;
		this._boatActive = false;
		if ( this.app?.boatCtl ) this.app.boatCtl.kinematic = false;

	}

	dispose() {

		this.clear();
		this._tagLayer?.remove();
		this._tagLayer = null;

	}

	// cottage assignment can reshuffle as the roster grows — keep the tag honest
	_refreshHouse( r, sid ) {

		const name = homeNameForPeer( this.net, { sid } );
		if ( ! name || name === r.house?.name ) return;
		r.house = { ...( r.house || {} ), name };
		if ( r.tagHome ) r.tagHome.textContent = 'House ' + name;

	}

	_houseFor( h ) {

		const list = ( this.app?.village?.buildings || [] ).filter( ( b ) => b.name !== 'A' );
		const b = list.length ? list[ h % list.length ] : { name: '?', x: 0, z: 0, floorY: 0, footprint: { r: 3 } };
		return { name: b.name, x: b.x, z: b.z, floorY: b.floorY, r: b.footprint?.r ?? 3 };

	}

	// ---------------------------------------------------------------- model

	async _loadModel( r ) {

		try {

			const gltf = await loadGLB( BASE_URL + 'models/characters/villagers/' + r.spec.file );
			const tint = r.tint;
			const model = await SkinnedModel.create( gltf, { materials: ( { gltfMaterial } ) => {

				const pbr = ( gltfMaterial && gltfMaterial.pbrMetallicRoughness ) || {};
				const base = pbr.baseColorFactor || [ 1, 1, 1, 1 ];
				return {
					// flat-shaded villagers, tinted ~35% toward the player's colour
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
			// same normalisation as the NPCs: idle clip posed, measured, feet on y = 0
			model.group.scale.setScalar( 1 );
			const idle = r.spec.clips.idle;
			if ( idle && model.clips.has( idle ) ) model.play( idle, { fade: 0, loop: true } );
			model.update( 0 );
			const b = skinnedBounds( model );
			const s = b.height > 0.05 && Number.isFinite( b.height ) ? NPC_HEIGHT / b.height : ( r.spec.scale || 1 );
			model.group.scale.setScalar( s );
			if ( Number.isFinite( b.minY ) ) model.group.position.y = Math.min( 0.4, Math.max( - 0.4, - b.minY * s ) );
			r.model = model;
			r.actions = new CharacterActionPose(model);
			model.poseModifier=()=>r.actions.apply();
			r.anim = idle && model.clips.has( idle ) ? idle : null;
			if ( this.peers.has( r.key ) ) this.app?.scene?.add( model.group );

		} catch ( e ) {

			console.warn( '[Net] could not load avatar model ' + r.spec.file, e );

		}

	}

	// ---------------------------------------------------------------- state in

	onState( peerKey, d ) {

		if ( ! d || d.v !== 1 || ! Array.isArray( d.p ) ) return;
		const r = this._idMap.get( peerKey ) || this.peers.get( peerKey ) || this.addPeer( peerKey );
		const now = performance.now() / 1000;
		const np = _v.set( d.p[ 0 ], d.p[ 1 ], d.p[ 2 ] );
		// estimate velocity from consecutive packets so update() can aim ahead —
		// without this the avatar always trails the sender by a packet interval
		if ( r.lastTgt ) {

			const dtS = Math.max( 0.02, now - ( r.lastStateT || now - 0.1 ) );
			_v2.copy( np ).sub( r.lastTgt ).divideScalar( dtS );
			// packet jitter or a teleport must not fling the avatar: clamp the estimate
			if ( _v2.length() > 25 || np.distanceTo( r.lastTgt ) > 30 ) _v2.set( 0, 0, 0 );
			r.vel.copy( _v2 );

		} else r.vel.set( 0, 0, 0 );
		r.lastTgt = np.clone();
		r.lastStateT = now;
		r.tgt.copy( np );
		r.tgtYaw = wrapAngle( ( d.yaw || 0 ) + Math.PI ); // player faces -z, models face +z
		r.mode = d.mode || 'walk';
		r.sit = d.mode === 'deck' && !! d.sit;
		r.mv = d.mv || 0;
		r.has = true;
		r.lastState = now;
		if ( Array.isArray( d.boat ) && d.boat.length >= 9 ) {

			this._boat = {
				pos: new Vector3( d.boat[ 0 ], d.boat[ 1 ], d.boat[ 2 ] ),
				quat: new Quaternion( d.boat[ 3 ], d.boat[ 4 ], d.boat[ 5 ], d.boat[ 6 ] ),
				thr: d.boat[ 7 ], rpm: d.boat[ 8 ],
				at: performance.now() / 1000,
			};

		}

	}

	onEvent( peerKey, ev ) {

		const r = this._idMap.get( peerKey ) || this.peers.get( peerKey );
		const who = r ? r.name : 'A friend';
		const game = this.app?.game;
		if ( ! game || ! ev ) return;
		if ( ev.k === 'catch' && ev.name ) {

			game.toast( `${ who } landed a ${ Number( ev.kg ).toFixed( 1 ) } kg ${ ev.name }!`, 3600 );
			const au = this.app.audio;
			if ( au && au.fishSplash && ev.p ) au.fishSplash( { x: ev.p[ 0 ], y: ev.p[ 1 ], z: ev.p[ 2 ] }, 0.5 );
			// co-op: a room-mate's catch counts toward the shared side quests —
			// the quest's done/mem state then syncs back through the msn channel
			game.quests?.onFishCaught?.(
				{ species: ev.sp ?? null, kg: Number( ev.kg ) || 0, kept: !! ev.kp, name: ev.name },
				{ reef: !! ev.rf, zone: ev.zn ?? null, hour: Number.isFinite( ev.hr ) ? ev.hr : game.hour },
			);

		} else if ( ev.k === 'find' && ev.name ) {

			game.toast( `${ who } found a ${ ev.name }!`, 3000 );

		} else if ( ev.k === 'pk' ) {

			// a friend tossed / chopped an item loose — the pile appears for everyone
			game.survival?.spawnRemote?.( ev );

		} else if ( ev.k === 'pkx' ) {

			// somebody grabbed that pile — our copy of it vanishes too
			game.survival?.removeRemote?.( ev.id );

		}

	}

	// ---------------------------------------------------------------- frame

	update( dt ) {

		const app = this.app;
		if ( ! app ) return;
		const k = 1 - Math.exp( - dt * 10 );
		for ( const r of this.peers.values() ) {
			const oldX=r.pos.x,oldZ=r.pos.z;
			if ( r.has ) {

				// dead-reckoning: aim ~120 ms ahead of the last packet so relay
				// latency doesn't read as the avatar dragging behind its owner
				const lead = 0.12;
				_v.set( r.tgt.x + r.vel.x * lead, r.tgt.y + r.vel.y * lead, r.tgt.z + r.vel.z * lead );
				if ( r.pos.distanceTo( _v ) > 30 ) r.pos.copy( _v ); // teleports snap, not glide
				else r.pos.lerp( _v, k );
				r.yaw += wrapAngle( r.tgtYaw - r.yaw ) * Math.min( 1, dt * 8 );

			}
			if ( r.model ) {

				const m = r.model;
				const K = r.spec.clips;
				const actionState={mode:r.mode,grounded:true,position:r.pos,velocity:r.vel,pitch:0,floating:true};
				r.actions?.update(dt,actionState,Math.hypot(r.vel.x,r.vel.z));
				const actionLayer=r.actions?.select();
				if(actionLayer){r.anim=actionLayer;r.motion=null;}
				else if(r.sit && K.sit && m.clips.has(K.sit)) {
					r.anim=m.play(K.sit,{fade:0.35,loop:true});r.motion=null;
				} else {
					const moved=Math.hypot(r.pos.x-oldX,r.pos.z-oldZ);
					const actual=dt>0&&moved<2&&r.mode!=='swim'?moved/dt:0;
					r.motion=playLocomotion(m,K,actual,r.motion,{dt});r.anim=r.motion.layer;
				}
				const g = m.group;
				// the measured foot-offset set at load time rides on top of the peer position
				if ( g.userData.baseY === undefined ) g.userData.baseY = g.position.y;
				g.position.set( r.pos.x, r.pos.y + g.userData.baseY, r.pos.z );
				g.rotation.set(0,r.yaw,0);g.userData.bodyYaw=r.yaw;

				m.update(dt);
				r.actions?.place(actionState);

			}
			this._updateTag( r );

		}
		this._updateBoat( dt );

	}

	_updateBoat( dt ) {

		const b = this.app?.boatCtl;
		if ( ! b ) return;
		const rb = this._boat;
		const fresh = rb && ( performance.now() / 1000 - rb.at ) < STATE_TTL;
		if ( fresh && ! b.driven ) {

			if ( ! this._boatActive ) {

				// first frame under remote control: don't fake a velocity spike
				this._boatPrev.copy( b.position );
				this._boatActive = true;

			}
			// somebody else has the helm: drive our copy kinematically, no physics
			b.kinematic = true;
			b.moored = false;
			const k = 1 - Math.exp( - dt * 6 );
			b.position.lerp( rb.pos, k );
			b.quaternion.slerp( rb.quat, k ).normalize();
			// frame-to-frame delta feeds the wake / spray / engine audio like a real drive
			if ( dt > 0.001 ) b.velocity.copy( b.position ).sub( this._boatPrev ).divideScalar( dt );
			this._boatPrev.copy( b.position );
			b.angular.set( 0, 0, 0 );
			b.throttle = rb.thr;
			b.steer = 0;
			b.rpm = rb.rpm;

		} else {

			// remote let go (or we took the helm): kill the leftover drift so the
			// hull doesn't keep coasting on a stale velocity
			if ( this._boatActive && ! b.driven ) {

				b.velocity.set( 0, 0, 0 );
				b.angular.set( 0, 0, 0 );
				b.throttle = 0;
				b.rpm = 0;

			}
			this._boatActive = false;
			if ( b.kinematic ) b.kinematic = false;

		}

	}

	// ---------------------------------------------------------------- tags

	_makeTag( r ) {

		if ( ! this._tagLayer ) {

			this._tagLayer = document.createElement( 'div' );
			this._tagLayer.id = 'tw-tags';
			( this.app?.ui?.ui?.root || document.body ).appendChild( this._tagLayer );

		}
		const el = document.createElement( 'div' );
		el.className = 'tw-tag';
		el.innerHTML = `<span class="tw-tag-row"><img class="tw-tag-pic" alt="" hidden><span class="tw-tag-name"></span></span><span class="tw-tag-home"></span>`;
		el.querySelector( '.tw-tag-name' ).textContent = r.name;
		el.querySelector( '.tw-tag-home' ).textContent = 'House ' + r.house.name;
		this._tagLayer.appendChild( el );
		r.tag = el;
		r.tagName = el.querySelector( '.tw-tag-name' );
		r.tagPic = el.querySelector( '.tw-tag-pic' );
		r.tagHome = el.querySelector( '.tw-tag-home' );
		this._setTagPic( r );

	}

	_setTagPic( r ) {

		if ( ! r.tagPic ) return;
		if ( r.pic ) {

			r.tagPic.src = r.pic;
			r.tagPic.hidden = false;

		} else r.tagPic.hidden = true;

	}

	_updateTag( r ) {

		const el = r.tag;
		const cam = this.app?.camera;
		if ( ! el || ! cam ) return;
		const head = _v.set( r.pos.x, r.pos.y + TAG_HEIGHT, r.pos.z );
		// view space: camera looks down -z, so z < 0 means in front of the lens
		const view = _v2.copy( head ).applyMatrix4( cam.matrixWorldInverse );
		const dist = head.distanceTo( cam.position );
		if ( view.z > - 0.4 || dist > 220 ) {

			el.style.opacity = '0';
			return;

		}
		const ndc = head.project( cam );
		const x = ( ndc.x * 0.5 + 0.5 ) * innerWidth;
		const y = ( - ndc.y * 0.5 + 0.5 ) * innerHeight;
		el.style.opacity = String( Math.min( 1, Math.max( 0.25, 1.5 - dist / 140 ) ) );
		el.style.transform = `translate(-50%,-100%) translate(${ x.toFixed( 1 ) }px,${ y.toFixed( 1 ) }px)`;

	}

}
