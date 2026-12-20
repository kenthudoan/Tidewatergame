// The fisher's own body: the Rocketbox GLB picked in character creation, standing
// in the world at the player's feet. Hidden in first person (the camera sits
// inside the head); shown in third person, walking / idling with the player.
// Same load + normalise recipe as RemotePlayers._loadModel.
import { SkinnedModel } from '../engine/render/Skinning.js';
import { loadGLB } from '../engine/loaders/GLTF.js';
import { MODELS, skinnedBounds } from './Villagers.js';
import { loadChar, TINTS } from '../net/characters.js';
import { Vector3 } from '../engine/math/index.js';
import { playLocomotion, turnToward } from './CharacterLocomotion.js';
import { FishingHands } from './HumanoidPose.js';
import { buildFirstPersonArms } from './FirstPersonArms.js';
import { CharacterActionPose } from './CharacterActionPose.js';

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
		this._lastPosition = null;
		this._facing = null;
		this._motion = null;
		this._arms = [];
		this._hands = null;
		void this._sync( true );

	}

	// (re)load when the saved outfit/tint changed — char create runs before the
	// app exists, but "Change look" in the menu can swap it mid-session
	async _sync( force = false ) {

		if ( this._loading ) return;
		const c = loadChar();
		const key = c.file + '|' + c.tint;
		if ( ! force && key === this._charKey ) return;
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
			if ( this.model ) {
				this.model.group.parent?.remove( this.model.group );
				for ( const arm of this._arms ) arm.geometry.dispose();
				this.model.dispose();
			}
			this.model = model;
			this.spec = spec;
			this._anim = model.layers.find( l => l.target === 1 ) || null;
			this._arms = buildFirstPersonArms( model );
			this._hands = new FishingHands( model );
			this._actions = new CharacterActionPose( model );
			model.poseModifier = () => { this._actions.apply(); this._hands.apply(); };
			this._lastPosition = null;
			this._facing = null;
			this._motion = null;
			this._charKey = key;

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
		const rod = this.app.game?.rod;
		const holding = !!(rod?.equipped && rod.rodMesh.visible && (p.mode === 'walk' || p.mode === 'deck'));
		const third = p.viewMode === 'third';
		const supported = p.mode === 'walk' || p.mode === 'swim' || p.mode === 'deck';
		const on = !this.app.freeCam && supported && (third || holding || this._hands.weight > 0.01);
		const g = m.group;
		g.visible = on;
		// Track actual displacement even while hidden, so camera changes do not create a speed spike.
		let speed = 0, dx = 0, dz = 0;
		if ( this._lastPosition && dt > 0 ) {
			dx = p.position.x-this._lastPosition.x; dz = p.position.z-this._lastPosition.z;
			const moved = Math.hypot(dx,dz);
			if(moved < 2) speed = moved/dt; // teleports are not locomotion
		}
		if(!this._lastPosition)this._lastPosition=new Vector3();
		this._lastPosition.copy(p.position);
		this._actions?.update(dt,p,speed);
		this._hands.setRod(rod,dt,holding);
		if(p.mode==='swim')this._hands.weight=0;
		if(!on){m.hold();return;}
		for(const mesh of m.meshes)mesh.visible=third;
		for(const mesh of this._arms)mesh.visible=!third;
		if(g.userData.baseY===undefined)g.userData.baseY=g.position.y;
		g.position.set(p.position.x,p.position.y+g.userData.baseY,p.position.z);
		g.rotation.set(0,g.userData.bodyYaw ?? g.rotation.y,0);
		// While angling, body turn and rod aim share one bounded frame.
		if(holding && rod.fishingPose.bodyYaw!==null){g.rotation.y=rod.fishingPose.bodyYaw;this._facing=g.rotation.y;}
		else {
			// Releasing a backward/sideways key must not spin the body 180 degrees.
			const firstFacing=this._facing===null;
			if(firstFacing)this._facing=p.yaw+Math.PI;
			if(speed>0.12)this._facing=Math.atan2(dx,dz);
			g.rotation.y=firstFacing?this._facing:turnToward(g.rotation.y,this._facing,dt,5);
		}
		g.userData.bodyYaw=g.rotation.y;
		// Grounded locomotion stays unchanged; airborne/swimming get a separate pose layer.
		// Dedicated swim/jump clips can be added without treating them as a walking cycle.
		const groundMove=p.mode==='walk'&&p.grounded!==false;
		const actionLayer=this._actions?.select();
		if(actionLayer){
			this._motion=null;this._anim=actionLayer;
			g.userData.motion={clip:actionLayer.clip.name,actualSpeed:speed,playbackRate:actionLayer.speed,action:true,version:m.gltf.characterMotionVersion};
		}else{
			this._motion=playLocomotion(m,this.spec.clips,groundMove?speed:0,this._motion,{dt,stopGrace:groundMove?0.08:0});
			this._anim=this._motion.layer;
			g.userData.motion={clip:this._motion.name,actualSpeed:speed,playbackRate:this._motion.speed,limited:this._motion.limited,version:m.gltf.characterMotionVersion};
		}
		g.updateMatrixWorld(true);
		m.update(dt);
		this._actions?.place(p);
		g.userData.action=this._actions?.state||'grounded';
	}
}
