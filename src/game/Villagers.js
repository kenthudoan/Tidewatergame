import { Group, Mesh, Vector3, BufferGeometry, Float32BufferAttribute } from '../engine/index.js';
import { SkinnedModel } from '../engine/render/Skinning.js';
import { loadGLB } from '../engine/loaders/GLTF.js';
import { prepare, mergePrepared, cylinder, sphere, roundedBox, box, rod, mat4 } from '../world/boat/GeoKit.js';
import { createPropMaterial, createLineMaterial, PAT } from './GameMaterials.js';
import { VillagerNav } from './VillagerNav.js';
import { playLocomotion, turnToward } from './CharacterLocomotion.js';

const TAU = Math.PI * 2;
const NPC_RADIUS = 0.28;
const NPC_HEIGHT = 1.72;
const STEP_HEIGHT = 0.48;

const ROSTER = [
	{
		name: 'Mateo', role: 'resident', voice: 'm', start: 'seat', preferSeat: [ 'interior' ],
		look: { shirt: 0x3b6e8c, trousers: 0x363e45, hair: 0x2a211b, skin: 0x8e5e42, hat: 0xd4b475, hatStyle: 'straw' },
		lines: [ 'Morning! Coffee’s still warm inside if you’re heading out.', 'Heard the snappers are biting out by the reef today.', 'Nice cottage down the lane, isn’t it?' ],
	},
	{
		name: 'Elena', role: 'resident', voice: 'f', start: 'seat', preferSeat: [ 'interior', 'porch' ],
		look: { shirt: 0xd9725b, trousers: 0x3d4b5c, hair: 0x3a2419, skin: 0x9b6b4c, hatStyle: 'none' },
		lines: [ 'It’s peaceful when the trade wind drops at dusk.', 'Just resting my feet before heading down to the market.', 'Marta got fresh rope and reels in at the chandlery.' ],
	},
	{
		name: 'Tomas', role: 'fisherman', voice: 'm', start: 'walk', preferTags: [ 'pier', 'scenic', 'stall' ], preferSeat: [ 'pier', 'bench' ],
		look: { shirt: 0x4f7858, trousers: 0x2f3834, hair: 0x6b6760, skin: 0x84573d, hat: 0x415b70, hatStyle: 'cap' },
		lines: [ 'Check the end of the pier — clear water all the way down.', 'If you stay out late, don’t forget your flashlight with L.', 'Joe pays good money for anything over five kilos.' ],
	},
	{
		name: 'Clara', role: 'villager', voice: 'f', start: 'seat', preferSeat: [ 'bench', 'porch' ], preferTags: [ 'plaza', 'stall' ],
		look: { shirt: 0xe2b659, trousers: 0x4b5362, hair: 0x1f1916, skin: 0x744b35, hatStyle: 'none' },
		lines: [ 'The plaza’s the best spot to catch the breeze.', 'Did you see the whale breaching offshore earlier?', 'Watch the tide — big tarpon come near the pier at night.' ],
	},
	{
		name: 'Rafi', role: 'dockhand', voice: 'm', start: 'walk', preferTags: [ 'harbor', 'stall', 'beach' ], preferSeat: [ 'bench', 'pier' ],
		look: { shirt: 0xc25442, trousers: 0x353b42, hair: 0x1b1715, skin: 0x6e4631, hat: 0x2c3c4c, hatStyle: 'cap' },
		lines: [ 'Hauling traps down by the boathouse all morning.', 'Keep an eye on your fuel gauge once you leave the bay.', 'The swell’s picking up past the headland.' ],
	},
	{
		name: 'Sora', role: 'traveler', voice: 'f', start: 'walk', preferTags: [ 'scenic', 'beach', 'plaza' ], preferSeat: [ 'pier', 'bench' ],
		look: { shirt: 0x6ba69f, trousers: 0xd4c6a8, hair: 0x221c1a, skin: 0xb68666, hat: 0xdfd2b4, hatStyle: 'straw' },
		lines: [ 'I came for a weekend and never got back on the ferry.', 'The sunset from the boardwalk beats any city view.', 'There’s a bench at the end of the pier if you want to watch the sea.' ],
	},
	{
		name: 'Bram', role: 'elder', voice: 'm', start: 'seat', preferSeat: [ 'porch', 'bench' ], preferTags: [ 'village', 'plaza' ],
		look: { shirt: 0x8f7a62, trousers: 0x3d3832, hair: 0xc7c3ba, skin: 0x8f6246, hat: 0xbfa16e, hatStyle: 'straw' },
		lines: [ 'Back in my day we rowed out to the reef before dawn.', 'Good to see smoke in your chimney again, neighbor.', 'Sleep when night falls — a rested captain reads the water better.' ],
	},
	{
		name: 'Nadia', role: 'villager', voice: 'f', start: 'walk', preferTags: [ 'village', 'plaza', 'stall' ], preferSeat: [ 'porch', 'bench' ],
		look: { shirt: 0x7e689c, trousers: 0x2f3542, hair: 0x2e1f19, skin: 0xa27354, hatStyle: 'none' },
		lines: [ 'Just picking up supplies from the market stall.', 'Everyone in Tidewater knows each other by boat name.', 'Have a good day out on the water!' ],
	},
	{
		name: 'Lukas', role: 'fisherman', voice: 'm', start: 'walk', preferTags: [ 'pier', 'beach', 'harbor' ], preferSeat: [ 'pier', 'porch' ],
		look: { shirt: 0xd8d0be, trousers: 0x364d63, hair: 0x4f3a29, skin: 0xa87a5b, hat: 0x8f4634, hatStyle: 'cap' },
		lines: [ 'Wind’s steady from the east — good drift over the seagrass.', 'Try casting near the pilings if the shallows are quiet.', 'See you at the dock!' ],
	},
	{
		name: 'Maya', role: 'villager', voice: 'f', start: 'seat', preferSeat: [ 'porch', 'interior', 'bench' ], preferTags: [ 'village', 'plaza' ],
		look: { shirt: 0x548c7a, trousers: 0x453e38, hair: 0x1a1513, skin: 0x7c5039, hatStyle: 'none' },
		lines: [ 'Nothing beats sitting on the porch watching the clouds roll by.', 'Feel free to drop by the neighbors anytime.', 'The lanterns along the boardwalk look lovely after dark.' ],
	},
];

// NPCs are Microsoft Rocketbox avatars (converted to GLB by tools/characters/
// convert_npcs.py): realistic scanned humans sharing one Bip01 rig, so every clip
// name below exists in all of them — idle_neutral_01 / walk_neutral_01 /
// sit_chair_idle_neutral_01 / wave_01 / gestic_talk_relaxed_01.
// Each model's rest pose is measured at load time and mapped onto NPC_HEIGHT
// (1.72 m) so everyone is the same height; `scale` is only a fallback.
const BASE_URL = ( ( import.meta.env && import.meta.env.BASE_URL ) || '/' );
const RB = { walk: 'walk_neutral_01', run: 'run_neutral_01', sprint: 'run_fast_01', idle: 'idle_neutral_01', sit: 'sit_chair_idle_neutral_01', wave: 'wave_01' };
export const MODELS = [
	// the ten villagers, in roster order
	{ file: 'npc_mateo.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_elena.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_tomas.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_clara.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_rafi.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_sora.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_bram.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_nadia.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_lukas.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_maya.glb', scale: 1, clips: { ...RB } },
	// vendors + market keeper share the same rig/clips (not villagers — appended
	// so multiplayer character picks still resolve walk/idle via MODELS)
	{ file: 'npc_sari.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_rosa.glb', scale: 1, clips: { ...RB } },
	{ file: 'npc_rian.glb', scale: 1, clips: { ...RB } },
];

function wrapAngle( a ) {

	return Math.atan2( Math.sin( a ), Math.cos( a ) );

}

function randRange( a, b ) {

	return a + Math.random() * ( b - a );

}

// Column-major 4x4: out[o..] = a[ao..] * b[bo..] (same convention as Skinning.js).
function mul4( out, o, a, ao, b, bo ) {

	for ( let c = 0; c < 4; c ++ ) {

		const b0 = b[ bo + c * 4 ], b1 = b[ bo + c * 4 + 1 ], b2 = b[ bo + c * 4 + 2 ], b3 = b[ bo + c * 4 + 3 ];
		for ( let r = 0; r < 4; r ++ ) out[ o + c * 4 + r ] = a[ ao + r ] * b0 + a[ ao + 4 + r ] * b1 + a[ ao + 8 + r ] * b2 + a[ ao + 12 + r ] * b3;

	}

}

// Rest-pose Y bounds of a SkinnedModel in its own group space (feet -> head). The engine's
// joint `world` matrices come from the glTF node hierarchy only — the group's scale is applied
// by the shader afterwards — so these bounds are scale-independent.
export function skinnedBounds( model ) {

	const world = model.world, ibm = model.skin.inverseBindMatrices, joints = model.skin.joints;
	let minY = Infinity, maxY = - Infinity;
	const m = new Float32Array( 16 );
	for ( const mesh of model.meshes ) {

		const g = mesh.geometry;
		const pos = g.attributes.position.array;
		const si = g.attributes.skinIndex ? g.attributes.skinIndex.array : null;
		const sw = g.attributes.skinWeight ? g.attributes.skinWeight.array : null;
		for ( let i = 0; i < pos.length; i += 3 ) {

			const v = i / 3;
			let y;
			if ( si && sw ) {

				y = 0;
				for ( let k = 0; k < 4; k ++ ) {

					const w = sw[ v * 4 + k ];
					if ( w === 0 ) continue;
					const j = si[ v * 4 + k ];
					mul4( m, 0, world, joints[ j ] * 16, ibm, j * 16 );
					y += w * ( m[ 1 ] * pos[ i ] + m[ 5 ] * pos[ i + 1 ] + m[ 9 ] * pos[ i + 2 ] + m[ 13 ] );

				}

			} else y = pos[ i + 1 ];
			if ( y < minY ) minY = y;
			if ( y > maxY ) maxY = y;

		}

	}

	return { minY, maxY, height: maxY - minY };

}

// Articulated figure (~1.72 m tall, facing local +Z) with separate pelvis, torso, head,
// arms, thighs and knees so villagers can walk, wave, look around and sit naturally.
function buildArticulatedFigure( look, material ) {

	const SKIN = { color: look.skin ?? 0x9a6a4a, rough: 0.55, pattern: PAT.skin };
	const SHIRT = { color: look.shirt ?? 0x5d7a8c, rough: 0.9, pattern: PAT.cloth };
	const TROUSERS = { color: look.trousers ?? 0x3f4a3c, rough: 0.9, pattern: PAT.cloth };
	const SHOES = { color: 0x2d2824, rough: 0.75 };
	const HAIR = { color: look.hair ?? 0x2a211b, rough: 0.9 };
	const HAT = { color: look.hat ?? 0xc9a86a, rough: 0.88, pattern: PAT.cloth };

	const meshOf = ( parts ) => {

		const m = new Mesh( mergePrepared( parts ), material );
		m.castShadow = true;
		m.receiveShadow = true;
		return m;

	};

	const root = new Group();
	const pelvis = new Group();
	pelvis.position.set( 0, 0.86, 0 );
	root.add( pelvis );

	// Torso (waist -> chest -> neck)
	const torso = new Group();
	pelvis.add( torso );
	{

		const P = [];
		const add = ( g, o ) => P.push( prepare( g, o ) );
		add( roundedBox( 0.34, 0.14, 0.21, 0.05, 2 ), { ...TROUSERS, matrix: mat4( 0, 0.02, 0 ) } );
		add( roundedBox( 0.36, 0.48, 0.22, 0.07, 3 ), { ...SHIRT, matrix: mat4( 0, 0.28, 0 ) } );
		add( cylinder( 0.05, 0.056, 0.1, 10 ), { ...SKIN, matrix: mat4( 0, 0.55, 0.01 ) } );
		torso.add( meshOf( P ) );

	}

	// Head (pivots at neck base)
	const head = new Group();
	head.position.set( 0, 0.58, 0 );
	torso.add( head );
	{

		const P = [];
		const add = ( g, o ) => P.push( prepare( g, o ) );
		add( sphere( 0.105, 12, 10 ), { ...SKIN, matrix: mat4( 0, 0.11, 0.02, 0, 0, 0, 1, 1.12, 1.02 ) } );
		add( sphere( 0.018, 6, 5 ), { ...SKIN, matrix: mat4( 0, 0.10, 0.125, 0, 0, 0, 1, 1.3, 1 ) } );
		for ( const s of [ - 1, 1 ] ) {

			add( sphere( 0.022, 6, 5 ), { ...SKIN, matrix: mat4( s * 0.1, 0.11, 0.0, 0, 0, 0, 0.5, 1, 1 ) } );
			add( sphere( 0.011, 6, 4 ), { color: 0x1a1512, rough: 0.2, matrix: mat4( s * 0.038, 0.135, 0.112 ) } );

		}

		add( sphere( 0.112, 12, 8, 0, TAU, Math.PI * 0.42, Math.PI * 0.42 ), { ...HAIR, matrix: mat4( 0, 0.115, 0.015, 0.25 ) } );
		if ( look.hatStyle === 'straw' ) {

			add( cylinder( 0.098, 0.112, 0.095, 14 ), { ...HAT, matrix: mat4( 0, 0.24, 0.01 ) } );
			add( cylinder( 0.24, 0.23, 0.014, 20 ), { ...HAT, matrix: mat4( 0, 0.198, 0.01, - 0.04 ) } );
			add( cylinder( 0.114, 0.114, 0.022, 14 ), { color: 0x6b3a2a, rough: 0.8, matrix: mat4( 0, 0.21, 0.01 ) } );

		} else if ( look.hatStyle === 'cap' ) {

			add( sphere( 0.115, 12, 8, 0, TAU, 0, Math.PI * 0.52 ), { ...HAT, matrix: mat4( 0, 0.15, 0.015 ) } );
			add( roundedBox( 0.17, 0.016, 0.11, 0.006, 2 ), { ...HAT, matrix: mat4( 0, 0.165, 0.12, 0.12 ) } );

		}

		head.add( meshOf( P ) );

	}

	// Arms (pivot at shoulder)
	const makeArm = ( side ) => {

		const arm = new Group();
		arm.position.set( side * 0.22, 0.45, 0 );
		const P = [];
		const add = ( g, o ) => P.push( prepare( g, o ) );
		add( rod( new Vector3( 0, 0, 0 ), new Vector3( side * 0.02, - 0.26, 0.01 ), 0.052, 8, 0.046 ), SHIRT );
		add( rod( new Vector3( side * 0.02, - 0.26, 0.01 ), new Vector3( side * 0.01, - 0.50, 0.05 ), 0.042, 8, 0.036 ), SKIN );
		add( sphere( 0.042, 8, 6 ), { ...SKIN, matrix: mat4( side * 0.01, - 0.53, 0.055 ) } );
		arm.add( meshOf( P ) );
		torso.add( arm );
		return arm;

	};

	const armL = makeArm( - 1 );
	const armR = makeArm( 1 );

	// Legs (hip -> thigh -> knee -> shin + shoe)
	const makeLeg = ( side ) => {

		const thigh = new Group();
		thigh.position.set( side * 0.095, 0, 0 );
		const tParts = [
			prepare( cylinder( 0.078, 0.066, 0.43, 10 ), { ...TROUSERS, matrix: mat4( 0, - 0.215, 0 ) } ),
		];
		thigh.add( meshOf( tParts ) );

		const knee = new Group();
		knee.position.set( 0, - 0.43, 0 );
		const kParts = [
			prepare( cylinder( 0.064, 0.054, 0.37, 10 ), { ...TROUSERS, matrix: mat4( 0, - 0.185, 0 ) } ),
			prepare( roundedBox( 0.105, 0.075, 0.19, 0.025, 2 ), { ...SHOES, matrix: mat4( 0, - 0.395, 0.035 ) } ),
		];
		knee.add( meshOf( kParts ) );
		thigh.add( knee );
		pelvis.add( thigh );
		return { thigh, knee };

	};

	const legL = makeLeg( - 1 );
	const legR = makeLeg( 1 );

	return { root, pelvis, torso, head, armL, armR, legL, legR };

}

// ---- fishing gear for the fishermen ---------------------------------------
// A compact combo held in the villager's local frame (feet at origin, facing +Z):
// tapered carbon blank with an EVA grip and a small reel, a float, and the
// sagging line between rod tip and float (world-space ribbon, same trick as
// the player's FishingRod).
const FISH_GRIP = new Vector3( 0.24, 0.96, 0.10 );
const FISH_TIP = new Vector3( 0.30, 1.68, 1.48 );
const FISH_CAST = 4.6; // metres the line carries the float
const _fv1 = new Vector3(), _fv3 = new Vector3();

function buildNPCLineGeometry( n ) {

	const pos = new Float32Array( ( n + 1 ) * 2 * 3 );
	const line = new Float32Array( ( n + 1 ) * 2 * 2 );
	const idx = [];
	for ( let i = 0; i <= n; i ++ ) {

		for ( let s = 0; s < 2; s ++ ) {

			const j = i * 2 + s;
			line[ j * 2 ] = i / n;
			line[ j * 2 + 1 ] = s ? 1 : - 1;

		}

		if ( i < n ) {

			const a = i * 2;
			idx.push( a, a + 1, a + 2, a + 1, a + 3, a + 2 );

		}

	}

	const g = new BufferGeometry();
	g.setAttribute( 'position', new Float32BufferAttribute( pos, 3 ) );
	g.setAttribute( 'aLine', new Float32BufferAttribute( line, 2 ) );
	g.setIndex( idx );
	return g;

}

function buildFishingGear( material ) {

	const parts = [];
	const add = ( g, o ) => parts.push( prepare( g, o ) );
	const d = FISH_TIP.clone().sub( FISH_GRIP ).normalize();
	const gripEnd = FISH_GRIP.clone().addScaledVector( d, 0.42 );

	add( rod( FISH_GRIP, FISH_TIP, 0.0125, 8, 0.0032 ), { color: 0x2e3a42, rough: 0.32, pattern: PAT.carbon } );
	add( rod( FISH_GRIP, gripEnd, 0.017, 8, 0.0145 ), { color: 0x1c1e20, rough: 0.85, pattern: PAT.eva } );
	// reel hung under the grip
	add( cylinder( 0.034, 0.034, 0.048, 12 ), { color: 0x9aa4ac, rough: 0.35, metal: 0.8, pattern: PAT.machined, matrix: mat4( 0.17, 0.9, 0.14, 0.5, 0, 0 ) } );
	add( cylinder( 0.021, 0.021, 0.032, 10 ), { color: 0x3a3f45, rough: 0.6, pattern: PAT.rubber, matrix: mat4( 0.185, 0.885, 0.145, 0.5, 0, 0 ) } );

	const gear = new Group();
	const rodMesh = new Mesh( mergePrepared( parts ), material );
	rodMesh.frustumCulled = false;
	gear.add( rodMesh );

	// float: red over white with a yellow antenna, origin at the waterline
	const bobParts = [];
	bobParts.push( prepare( sphere( 0.024, 12, 8, 0, TAU, 0, Math.PI / 2 ), { color: 0xc8261c, rough: 0.35 } ) );
	bobParts.push( prepare( sphere( 0.024, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2 ), { color: 0xeeeae0, rough: 0.35 } ) );
	bobParts.push( prepare( cylinder( 0.003, 0.003, 0.05, 6 ), { color: 0xffd400, rough: 0.4, matrix: mat4( 0, 0.045, 0 ) } ) );
	const bobberMesh = new Mesh( mergePrepared( bobParts ), material );
	bobberMesh.frustumCulled = false;
	bobberMesh.position.set( 0, - 1.0, FISH_CAST );
	gear.add( bobberMesh );

	const lineMat = createLineMaterial( 20 );
	const lineMesh = new Mesh( buildNPCLineGeometry( 20 ), lineMat );
	lineMesh.frustumCulled = false;
	lineMesh.visible = false;
	gear.add( lineMesh );

	gear.visible = false;
	return { group: gear, rodMesh, bobberMesh, lineMesh, lineMat };

}

export class VillagerAgent {

	constructor( spec, idx, nav, material ) {

		this.id = idx;
		this.name = spec.name;
		this.role = spec.role;
		this.voice = spec.voice || 'm'; // pitch range for the gibberish dialogue voice
		this.preferSeat = spec.preferSeat || null;
		this.preferTags = spec.preferTags || null;
		this.lines = spec.lines || [ 'Hello there!' ];
		this.lineIdx = idx % this.lines.length;
		this.lastLine = null; // { name, line, voice } after each greetPlayer
		this.nav = nav;
		this._propMaterial = material;

		this.rig = buildArticulatedFigure( spec.look, material );
		// Dedicated container (not the rig root itself): attachModel must be able to detach
		// the stand-in rig, and an Object3D cannot remove itself from the scene graph.
		this.group = new Group();
		this.group.name = 'NPC:' + spec.name;
		this.group.add( this.rig.root );
		this.model = null; // swapped in by attachModel once the GLB arrives (rig = fallback)
		this.clips = null;
		this._anim = null;
		this._moved = 0;
		this._travelSpeed = 0;
		this._motion = null;
		this._seatExit = null;

		this.position = new Vector3();
		this.yaw = 0;
		this.speed = randRange( 1.28, 1.56 );

		this.state = 'idle'; // 'walk' | 'idle' | 'sit'
		this.timer = 0;
		this.path = [];
		this.pathIndex = 0;
		this.goalNode = null;
		this.seat = null;
		this.sitBlend = 0; // 0 = standing, 1 = seated
		this.walkCycle = Math.random() * TAU;
		this.walkBlend = 0;
		this.waveT = 0;
		this.headYaw = 0;
		this.headPitch = 0;
		this.lookTarget = null;
		this.stuckT = 0;
		this.lastPos = new Vector3();
		this.avoidSign = idx % 2 ? 1 : - 1;
		this._blocked = new Map(); // goalId -> performance.now() ms; goals that trapped us
		this.fishNode = null; // fishspot node being walked to / fished from
		this._gear = null; // lazily built rod + line + float
		this._biteT = randRange( 7, 16 ); // seconds until the float dips

		this._placeInitial( spec );

	}

	_placeInitial( spec ) {

		if ( spec.start === 'seat' ) {

			const seat = this.nav.pickFreeSeat( this.preferSeat ) || this.nav.pickFreeSeat();
			if ( seat ) {

				seat.occupiedBy = this.id;
				this.seat = seat;
				this.state = 'sit';
				this.sitBlend = 1;
				this.position.set( seat.x, seat.floorY, seat.z );
				this.yaw = seat.yaw;
				this.timer = randRange( 12, 26 );
				this.lastPos.copy( this.position );
				this._applyTransform( 0 );
				return;

			}

		}

		const node = this.nav.pickDestination( null, this.preferTags ) || this.nav.pickDestination();
		if ( node ) {

			this.position.set( node.x, node.y, node.z );
			this.goalNode = node;
			this.yaw = Math.random() * TAU;
			this.state = 'idle';
			this.timer = randRange( 0.5, 2.5 );

		}

		this.lastPos.copy( this.position );
		this._applyTransform( 0 );

	}

	_releaseSeat() {

		if ( this.seat ) {

			// A reservation is not occupancy: cancelling a distant goal must never teleport.
			if ( this.state === 'sit' || this.state === 'fish' ) {
				this._seatExit = { ...this.seat.approach, y: this.seat.approach.y ?? this.seat.floorY };
			}
			this.seat.occupiedBy = null;
			this.seat = null;

		}

	}

	// Swap the procedural stand-in for a downloaded, animated villager (GLB, engine
	// SkinnedModel). If this model has no sit clip and the agent is already seated, stand
	// up by the seat instead of balancing on it.
	attachModel( model, spec ) {

		if ( this.state === 'sit' && ! spec.clips.sit ) {

			this._releaseSeat();
			this.state = 'idle';
			this.timer = randRange( 3, 6 );

		}

		// The source GLBs ship in different units: pose the standing (idle) clip, measure the
		// skinned height and map it onto NPC_HEIGHT (1.72 m) so every villager is exactly the
		// same size with the feet planted on y = 0. Measuring the standing pose instead of the
		// rest pose keeps the size right even when a clip sits well below the bind pose.
		// `spec.scale` is only a fallback when measuring fails.
		model.group.scale.setScalar( 1 );
		if ( spec.clips.idle && model.clips.has( spec.clips.idle ) ) model.play( spec.clips.idle, { fade: 0, loop: true } );
		model.update( 0 );
		const b = skinnedBounds( model );
		const s = b.height > 0.05 && Number.isFinite( b.height ) ? NPC_HEIGHT / b.height : ( spec.scale || 1 );
		model.group.scale.setScalar( s );
		if ( Number.isFinite( b.minY ) ) model.group.position.y = Math.min( 0.4, Math.max( - 0.4, - b.minY * s ) );

		model.group.name = this.group.name;
		this.group.remove( this.rig.root );
		this.group.add( model.group );
		this.rig = null;
		this.model = model;
		this.clips = spec.clips;
		// a one-shot greeting (wave / talking gesture) hands back to the state clip
		model.onClipEnd = ( name ) => {

			if ( name === this.clips.wave ) this.waveT = 0;

		};
		this._syncAnim( 0 );
		model.update( 0 ); // pose immediately: no motion vectors on the first frame

	}

	// Crossfade to the clip that matches the current state; the walk layer's speed follows
	// the distance actually covered so the feet don't slide.
	_syncAnim( dt ) {
		const m = this.model; if(!m)return;
		const K = this.clips;
		if(this.waveT > 0 && K.wave && m.clips.has(K.wave)) {
			this._anim=m.play(K.wave,{fade:0.2,loop:false});this._motion=null;
		} else if((this.state==='sit'||this.state==='fish')&&this.seat&&K.sit&&m.clips.has(K.sit)) {
			this._anim=m.play(K.sit,{fade:0.35,loop:true});this._motion=null;
		} else {
			const speed=this.state==='walk'&&dt>0?this._moved/dt:0;
			this._motion=playLocomotion(m,K,speed,this._motion,{dt});
			this._anim=this._motion.layer;
		}
	}

	// Ids of goals that recently trapped this NPC (expired entries are pruned).
	_blockedSet() {

		const now = performance.now();
		const out = new Set();
		for ( const [ id, until ] of this._blocked ) {

			if ( until > now ) out.add( id );
			else this._blocked.delete( id );

		}
		return out;

	}

	_planNext( hour ) {

		this._releaseSeat();
		this.sitBlend = 0;
		this.fishNode = null;
		const night = hour >= 18.5 || hour < 6.0;
		const canSit = ! this.model || !! this.clips.sit; // models without a sit clip keep walking
		const wantSit = canSit && Math.random() < ( night ? 0.62 : 0.36 );
		const blocked = this._blockedSet();

		if ( wantSit ) {

			const prefer = night ? [ 'interior', 'porch', 'bench' ] : this.preferSeat;
			// at night each villager heads for their own porch / room first (their "home"),
			// then any free seat of the usual kinds
			const home = night && this.homeSeat && ( this.homeSeat.occupiedBy === null || this.homeSeat.occupiedBy === this.id ) && ! blocked.has( this.homeSeat.nodeId ) ? this.homeSeat : null;
			const seat = home || this.nav.pickFreeSeat( prefer, Math.random, blocked ) || this.nav.pickFreeSeat( null, Math.random, blocked );
			if ( seat ) {

				const path = this.nav.pathFromPoint( this.position.x, this.position.z, seat.nodeId );
				if ( path.length ) {

					seat.occupiedBy = this.id;
					this.seat = seat;
					this.path = this._seatExit ? [ this._seatExit, ...path ] : path;
					this._seatExit = null;
					this.pathIndex = 0;
					this.goalNode = path[ path.length - 1 ];
					this.state = 'walk';
					this.stuckT = 0;
					return;

				}

			}

		}

		// fishermen sometimes stop at a marked fishing spot and work the rod for a while.
		// With a sit clip they claim a pier bench first and fish seated, facing the water.
		if ( this.role === 'fisherman' && hour > 5.5 && hour < 19 && Math.random() < 0.4 ) {

			let node = null;
			if ( this.clips?.sit ) {

				const seat = this.nav.pickFreeSeat( [ 'pier' ], Math.random, blocked );
				if ( seat ) {

					seat.occupiedBy = this.id;
					this.seat = seat;
					node = this.nav.nodes.get( seat.nodeId );

				}

			}
			if ( ! node ) {

				const spots = this.nav.nodesWithTag( 'fishspot' ).filter( ( n ) => ! blocked.has( n.id ) );
				if ( spots.length ) node = spots[ Math.floor( Math.random() * spots.length ) ];

			}
			if ( node ) {

				const path = this.nav.pathFromPoint( this.position.x, this.position.z, node.id );
				if ( path.length ) {

					this.path = this._seatExit ? [ this._seatExit, ...path ] : path;
					this._seatExit = null;
					this.pathIndex = 0;
					this.fishNode = node;
					this.state = 'walk';
					this.walkBlend = 0.4;
					this.goalNode = node;
					this.timer = 0;
					return;

				}
				this._releaseSeat();

			}

		}

		const tags = night ? [ 'plaza', 'village', 'pier' ] : this.preferTags;
		const dest = this.nav.pickDestination( this.goalNode ? this.goalNode.id : null, tags, Math.random, blocked ) || this.nav.pickDestination( null, null, Math.random, blocked );
		if ( dest ) {

			const path = this.nav.pathFromPoint( this.position.x, this.position.z, dest.id );
			if ( path.length ) {

				this.path = this._seatExit ? [ this._seatExit, ...path ] : path;
					this._seatExit = null;
				this.pathIndex = 0;
				this.goalNode = dest;
				this.state = 'walk';
				this.stuckT = 0;
				return;

			}

		}

		this.state = 'idle';
		this.timer = randRange( 3, 6 );

	}

	greetPlayer( playerPos ) {

		this.waveT = 2.0;
		if ( playerPos ) this.lookTarget = { x: playerPos.x, z: playerPos.z, t: 3.5 };
		if ( this.state === 'walk' ) {

			this.state = 'idle';
			this.timer = 3.0;

		}

		const line = this.lines[ this.lineIdx % this.lines.length ];
		this.lineIdx ++;
		this.lastLine = { name: this.name, line, voice: this.voice }; // consumed by the dialogue box
		return `${ this.name }: "${ line }"`;

	}

	onMorningWake() {

		this.waveT = 0;
		this.stuckT = 0;
		this.fishNode = null;
		this._releaseSeat();
		this.sitBlend = 0;
		this.walkBlend = 0;
		const canSit = ! this.model || !! this.clips.sit;
		if ( canSit && Math.random() < 0.38 ) {

			const blocked = this._blockedSet();
			const seat = this.nav.pickFreeSeat( this.preferSeat, Math.random, blocked ) || this.nav.pickFreeSeat( null, Math.random, blocked );
			if ( seat ) {

				seat.occupiedBy = this.id;
				this.seat = seat;
				this.state = 'sit';
				this.sitBlend = 1;
				this.position.set( seat.x, seat.floorY, seat.z );
				this.yaw = seat.yaw;
				this.timer = randRange( 10, 22 );
				this.lastPos.copy( this.position );
				this._applyTransform( 0 );
				return;

			}

		}

		const node = this.nav.pickDestination( null, this.preferTags ) || this.nav.pickDestination();
		if ( node ) {

			this.position.set( node.x, node.y, node.z );
			this.goalNode = node;
			this.state = 'idle';
			this.timer = randRange( 0.4, 2.0 );
			this._planNext( 6.5 );

		}

		this.lastPos.copy( this.position );
		this._applyTransform( 0 );

	}

	_ensureGear() {

		if ( ! this._gear ) {

			this._gear = buildFishingGear( this._propMaterial );
			this.group.add( this._gear.group );

		}

	}

	// Rod tip -> float line, updated in world space; the float bobs on the swell
	// and dips briefly now and then like something is nibbling.
	_updateFishing( dt ) {

		const g = this._gear;
		if ( ! g ) return;
		const lm = g.lineMat.uniforms;
		const cy = Math.cos( this.yaw ), sy = Math.sin( this.yaw );
		// local (x,y,z) -> world offset for a yaw-only transform (feet origin, faces +Z)
		const tip = _fv1.set(
			this.position.x + FISH_TIP.x * cy + FISH_TIP.z * sy,
			this.position.y + FISH_TIP.y,
			this.position.z - FISH_TIP.x * sy + FISH_TIP.z * cy
		);
		this._biteT -= dt;
		let dip = 0;
		if ( this._biteT < 0 ) {

			dip = 0.1;
			if ( this._biteT < - 0.9 ) this._biteT = randRange( 6, 15 );

		}
		const t = performance.now() * 0.001;
		const bobY = - this.position.y + 0.03 + Math.sin( t * 1.7 + this.id * 2.1 ) * 0.02 - dip;
		const bob = _fv3.set(
			this.position.x + FISH_CAST * sy,
			this.position.y + bobY,
			this.position.z + FISH_CAST * cy
		);
		lm.lineA.value.copy( tip );
		lm.lineB.value.copy( bob );
		lm.lineCtl.value.copy( tip ).lerp( bob, 0.5 );
		lm.lineCtl.value.y -= tip.distanceTo( bob ) * 0.06 + 0.03;
		lm.lineShow.value = 1;
		// float sits at cast distance ahead in the villager's local frame
		g.bobberMesh.position.set( 0, bobY, FISH_CAST );

	}

	_groundAt( x, z, maxY, terrain, colliders ) {

		let g = terrain ? terrain.heightAt( x, z ) : 0;
		if ( colliders && colliders.groundHeightAt ) {

			const c = colliders.groundHeightAt( x, z, maxY );
			if ( c > g ) g = c;

		}

		return g;

	}

	update( dt, { terrain, colliders, others, playerPos, hour } ) {

		this.timer -= dt;
		this._moved = 0;
		if(this.state!=='walk')this._travelSpeed=0;
		if ( this.waveT > 0 ) this.waveT = Math.max( 0, this.waveT - dt );
		if ( this.lookTarget ) {

			this.lookTarget.t -= dt;
			if ( this.lookTarget.t <= 0 ) this.lookTarget = null;

		}

		if ( this.state === 'sit' ) {

			this.walkBlend = Math.max( 0, this.walkBlend - dt * 6 );
			this.sitBlend = Math.min( 1, this.sitBlend + dt * 3.5 );
			const s = this.seat;
			if ( s ) {

				this.position.x += ( s.x - this.position.x ) * Math.min( 1, dt * 8 );
				this.position.z += ( s.z - this.position.z ) * Math.min( 1, dt * 8 );
				this.position.y = s.floorY;
				this.yaw += wrapAngle( s.yaw - this.yaw ) * Math.min( 1, dt * 8 );

			}

			if ( this.timer <= 0 ) {

				this._planNext( hour );

			}

		} else if ( this.state === 'fish' ) {

			this.walkBlend = Math.max( 0, this.walkBlend - dt * 5 );
			const fs = this.seat;
			if ( fs ) {

				// claimed a pier bench: settle onto it and stay seated while the rod works
				this.sitBlend = Math.min( 1, this.sitBlend + dt * 3.5 );
				this.position.x += ( fs.x - this.position.x ) * Math.min( 1, dt * 8 );
				this.position.z += ( fs.z - this.position.z ) * Math.min( 1, dt * 8 );
				this.position.y = fs.floorY;

			} else {

				this.sitBlend = Math.max( 0, this.sitBlend - dt * 5 );

			}
			// face the water while the float works (pier seats have no look target: face +z)
			const look = ( this.fishNode && this.fishNode.look ) || ( fs ? { x: fs.x, z: fs.z + 10 } : null );
			if ( look ) {

				const want = Math.atan2( look.x - this.position.x, look.z - this.position.z );
				this.yaw += wrapAngle( want - this.yaw ) * Math.min( 1, dt * 3 );

			}

			if ( this.timer <= 0 ) {

				this._planNext( hour );

			}

			this._updateFishing( dt );

		} else if ( this.state === 'idle' ) {

			this.walkBlend = Math.max( 0, this.walkBlend - dt * 5 );
			this.sitBlend = Math.max( 0, this.sitBlend - dt * 5 );
			const look = this.lookTarget || ( this.goalNode && this.goalNode.look );
			if ( look ) {

				const want = Math.atan2( look.x - this.position.x, look.z - this.position.z );
				this.yaw += wrapAngle( want - this.yaw ) * Math.min( 1, dt * 3.5 );

			}

			if ( this.timer <= 0 ) {

				this._planNext( hour );

			}

		} else if ( this.state === 'walk' ) {

			this.sitBlend = Math.max( 0, this.sitBlend - dt * 5 );
			let target = this.path[ this.pathIndex ];
			// Consume reached waypoints without injecting a stationary frame at every corner.
			while(target){
				const reach=this.pathIndex===this.path.length-1?0.35:0.65;
				if(Math.hypot(target.x-this.position.x,target.z-this.position.z)>reach)break;
				this.pathIndex++;this.stuckT=0;target=this.path[this.pathIndex];
			}
			if ( ! target ) {

				if ( this.fishNode ) {

					// reached the fishing spot: plant the feet and work the rod
					this.state = 'fish';
					this.timer = randRange( 26, 55 );
					this._ensureGear();

				} else if ( this.seat && ( ! this.model || this.clips.sit ) ) {

					this.state = 'sit';
					this.timer = randRange( 14, 30 );

				} else {

					if ( this.seat ) this._releaseSeat(); // this model has no sitting clip
					this.state = 'idle';
					this.timer = randRange( 3.5, 9.0 );

				}

			} else {

				const dx = target.x - this.position.x;
				const dz = target.z - this.position.z;
				const dist = Math.hypot( dx, dz );
				const reach = this.pathIndex === this.path.length - 1 ? 0.35 : 0.65;

				if ( dist <= reach ) {

					this.pathIndex ++;
					if(this.pathIndex===this.path.length)this._travelSpeed=0;
					this.stuckT = 0;

				} else {

					let dirX = dx / dist;
					let dirZ = dz / dist;

					// personal space steering around other NPCs and the player
					for ( const o of others ) {

						if ( o === this || o.state === 'sit' ) continue;
						const ox = this.position.x - o.position.x;
						const oz = this.position.z - o.position.z;
						const d2 = ox * ox + oz * oz;
						if ( d2 > 1e-4 && d2 < 1.15 * 1.15 ) {

							const d = Math.sqrt( d2 );
							const push = ( 1.15 - d ) / 1.15;
							dirX += ( ox / d ) * push * 0.9;
							dirZ += ( oz / d ) * push * 0.9;

						}

					}

					if ( playerPos ) {

						const px = this.position.x - playerPos.x;
						const pz = this.position.z - playerPos.z;
						const d2 = px * px + pz * pz;
						if ( d2 > 1e-4 && d2 < 1.25 * 1.25 ) {

							const d = Math.sqrt( d2 );
							const push = ( 1.25 - d ) / 1.25;
							dirX += ( px / d ) * push * 1.1;
							dirZ += ( pz / d ) * push * 1.1;

						}

					}

					const nLen = Math.hypot( dirX, dirZ ) || 1;
					dirX /= nLen;
					dirZ /= nLen;

					const yawBeforeStep = this.yaw;
					const wantedYaw = Math.atan2(dirX,dirZ);
					this.yaw = turnToward(this.yaw,wantedYaw,dt,4.5);
					const facing = Math.max(0,Math.cos(wrapAngle(wantedYaw-this.yaw)));
					const arriving = this.pathIndex===this.path.length-1;
					const desired = Math.min(this.speed,arriving?Math.sqrt(8*Math.max(0,dist-reach)):this.speed)*facing;
					this._travelSpeed += Math.max(-4*dt,Math.min(3*dt,desired-this._travelSpeed));
					const step = Math.min(dist,Math.max(0,this._travelSpeed)*dt);
					const prevX = this.position.x, prevZ = this.position.z;
					this.position.x += dirX * step;
					this.position.z += dirZ * step;

					const hit = colliders ? colliders.resolveCapsule( this.position, NPC_RADIUS, NPC_HEIGHT, STEP_HEIGHT, 'door' ) : false;
					if ( hit ) {

						// tangential slide around unexpected obstacles instead of pushing into walls
						const tx = - dirZ * this.avoidSign;
						const tz = dirX * this.avoidSign;
						this.position.x += tx * step * 0.55;
						this.position.z += tz * step * 0.55;
						if ( colliders ) colliders.resolveCapsule( this.position, NPC_RADIUS, NPC_HEIGHT, STEP_HEIGHT, 'door' );

					}

					const g = this._groundAt( this.position.x, this.position.z, this.position.y + 0.6, terrain, colliders );
					this.position.y += ( g - this.position.y ) * Math.min( 1, dt * 14 );

					const moved = Math.hypot( this.position.x - prevX, this.position.z - prevZ );
					this._moved = moved;
					if ( step > 0.002 && moved < step * 0.25 ) {

						this.stuckT += dt;
						if ( this.stuckT > 1.6 ) {

							// blocked for too long: flip avoidance side, blacklist the goal
							// that trapped us so the re-route doesn't pick it again, re-plan
							this.avoidSign *= - 1;
							this.stuckT = 0;
							const until = performance.now() + 20000;
							if ( this.goalNode ) this._blocked.set( this.goalNode.id, until );
							if ( this.seat ) this._blocked.set( this.seat.nodeId, until );
							this._planNext( hour );

						}

					} else {

						this.stuckT = Math.max( 0, this.stuckT - dt * 0.5 );

					}

					// Face the actual post-collision travel direction, not a blocked wish vector.
					if(moved>1e-4){
						const moveAngle=Math.atan2(this.position.x-prevX,this.position.z-prevZ);
						this.yaw=turnToward(yawBeforeStep,moveAngle,dt,4.5);
					}
					this.walkBlend = Math.min( 1, this.walkBlend + dt * 6 );
					this.walkCycle += ( moved / 0.42 );

				}

			}

		}

		// subtle head look toward nearby player
		let wantHeadYaw = 0;
		if ( playerPos ) {

			const dx = playerPos.x - this.position.x, dz = playerPos.z - this.position.z;
			const d2 = dx * dx + dz * dz;
			if ( d2 < 25 ) {

				const rel = wrapAngle( Math.atan2( dx, dz ) - this.yaw );
				if ( Math.abs( rel ) < 1.15 ) wantHeadYaw = rel;

			}

		}

		this.headYaw += ( wantHeadYaw - this.headYaw ) * Math.min( 1, dt * 5 );
		// rod + line + float only exist while the state is 'fish'
		if ( this._gear ) {

			const on = this.state === 'fish';
			this._gear.group.visible = on;
			this._gear.lineMesh.visible = on;
			this._gear.lineMat.uniforms.lineShow.value = on ? 1 : 0;

		}
		this._applyTransform( dt );

	}

	_applyTransform( dt ) {

		this.group.position.copy( this.position );
		this.group.rotation.y = this.yaw;

		if ( this.model ) {

			// downloaded model: the clips drive the pose (procedural rig = fallback only)
			this._syncAnim( dt );
			return;

		}

		const r = this.rig;

		const sit = this.sitBlend;
		const walk = this.walkBlend * ( 1 - sit );
		const sw = Math.sin( this.walkCycle ) * walk;
		const bob = Math.abs( Math.cos( this.walkCycle ) ) * 0.032 * walk;

		// pelvis lowers smoothly onto the seat height when seated
		const seatDrop = this.seat ? Math.max( 0.28, 0.86 - ( this.seat.y - this.seat.floorY + 0.02 ) ) : 0.40;
		r.pelvis.position.y = 0.86 - sit * seatDrop + bob;

		// legs: stride when walking, 85° hip/knee bend when sitting
		const sitThigh = - 1.48 * sit;
		const sitKnee = 1.48 * sit;
		r.legL.thigh.rotation.x = sitThigh - sw * 0.55;
		r.legR.thigh.rotation.x = sitThigh + sw * 0.55;
		r.legL.knee.rotation.x = sitKnee + Math.max( 0, sw * 0.55 ) * walk;
		r.legR.knee.rotation.x = sitKnee + Math.max( 0, - sw * 0.55 ) * walk;

		// torso: subtle breathing & relaxed lean when sitting
		const t = performance.now() * 0.001 + this.id * 1.7;
		r.torso.rotation.x = sit * 0.06 + walk * 0.04 + Math.sin( t * 1.4 ) * 0.012;
		r.torso.rotation.y = sw * 0.06;

		// arms: opposite leg swing while walking, resting on lap when sitting, wave on greeting
		const restArmX = sit * - 0.55;
		r.armL.rotation.x = restArmX + sw * 0.48;
		r.armL.rotation.z = - 0.06 - sit * 0.08;
		if ( this.waveT > 0 ) {

			r.armR.rotation.x = - 2.3;
			r.armR.rotation.z = 0.28 + Math.sin( t * 10 ) * 0.22;

		} else {

			r.armR.rotation.x = restArmX - sw * 0.48;
			r.armR.rotation.z = 0.06 + sit * 0.08;

		}

		// head: look around gently or track nearby player
		r.head.rotation.y = this.headYaw + Math.sin( t * 0.55 ) * 0.08 * ( 1 - walk * 0.6 );
		r.head.rotation.x = Math.sin( t * 0.8 ) * 0.03;

	}

}

export class Villagers {

	constructor( { scene, terrain, colliders, village, material = null } ) {

		this.scene = scene;
		this.terrain = terrain;
		this.colliders = colliders;
		this.material = material || createPropMaterial( 'villagers' );
		this.material.underwaterLighting = 'lite';
		this.nav = new VillagerNav( { terrain, colliders, seats: village ? village.seats : [] } );

		this.group = new Group();
		this.group.name = 'Villagers';
		this.agents = ROSTER.map( ( spec, idx ) => {

			const agent = new VillagerAgent( spec, idx, this.nav, this.material );
			this.group.add( agent.group );
			return agent;

		} );
		// swap each procedural stand-in for its downloaded villager as soon as it arrives
		this.agents.forEach( ( agent, idx ) => this._loadModel( agent, MODELS[ idx ] ) );
		// a porch / room seat each villager calls home: they settle there at night and
		// step out again in the morning (deterministic spread over the village seats)
		const homePool = this.nav.seats.filter( ( s ) => s.house && ( s.kind === 'interior' || s.kind === 'porch' ) );
		this.agents.forEach( ( a, i ) => { a.homeSeat = homePool.length ? homePool[ i % homePool.length ] : null; } );
		if ( scene ) scene.add( this.group );

	}

	// Download + skin one villager GLB, then hand it to the agent. Materials take their
	// colour from the glTF baseColorFactor (these models are untextured, flat-shaded).
	async _loadModel( agent, spec ) {

		if ( ! spec ) return;
		try {

			const gltf = await loadGLB( BASE_URL + 'models/characters/villagers/' + spec.file );
			const model = await SkinnedModel.create( gltf, { materials: ( { gltfMaterial } ) => {

				const pbr = ( gltfMaterial && gltfMaterial.pbrMetallicRoughness ) || {};
				// flat-shaded villagers: never carry the glossy 0.4 metalness these FBX exports
				// ship with — it made everyone (and the old mannequin) look plastic/robotic
				return { color: pbr.baseColorFactor || [ 1, 1, 1, 1 ], roughness: Math.max( 0.8, pbr.roughnessFactor ?? 0.8 ), metalness: 0 };

			} } );
			agent.attachModel( model, spec );

		} catch ( e ) {

			console.warn( 'Villagers: could not load ' + spec.file + ' — keeping the stand-in figure', e );

		}

	}

	nearest( pos, maxDist = 2.4 ) {

		if ( ! pos ) return null;
		let best = null, bestD = maxDist;
		for ( const a of this.agents ) {

			const d = Math.hypot( a.position.x - pos.x, a.position.z - pos.z );
			if ( d < bestD && Math.abs( a.position.y - pos.y ) < 1.8 ) {

				bestD = d;
				best = a;

			}

		}

		return best;

	}

	onMorningWake() {

		for ( const a of this.agents ) a.onMorningWake();

	}

	update( dt, { playerPos = null, cameraPos = null, hour = 12 } = {} ) {

		const stepDt = Math.min( dt, 0.05 );
		const ctx = { terrain: this.terrain, colliders: this.colliders, others: this.agents, playerPos, hour };
		for ( const a of this.agents ) {

			// still advance logic even at range so villagers keep walking routes smoothly
			a.update( stepDt, ctx );
			if ( cameraPos ) {

				const d2 = ( a.position.x - cameraPos.x ) ** 2 + ( a.position.z - cameraPos.z ) ** 2;
				a.group.visible = d2 < 240 * 240;

			}

			if ( a.model ) {

				a.model.update( stepDt );
				if ( ! a.group.visible ) a.model.hold(); // hold the pose: no stale motion vectors

			}

		}

		// positional separation: steering alone lets NPCs clip through each other in
		// doorways and on narrow porches — push overlapping pairs apart afterwards
		for ( let i = 0; i < this.agents.length; i ++ ) {

			const a = this.agents[ i ];
			for ( let j = i + 1; j < this.agents.length; j ++ ) {

				const b = this.agents[ j ];
				if ( ( a.state === 'sit' && b.state === 'sit' ) || Math.abs( a.position.y - b.position.y ) > 1.1 ) continue;
				const dx = b.position.x - a.position.x, dz = b.position.z - a.position.z;
				const d2 = dx * dx + dz * dz, minD = NPC_RADIUS * 2;
				if ( d2 <= 1e-6 || d2 >= minD * minD ) continue;
				const d = Math.sqrt( d2 ), overlap = minD - d;
				const ux = dx / d, uz = dz / d;
				if ( a.state === 'sit' ) {

					b.position.x += ux * overlap; b.position.z += uz * overlap;

				} else if ( b.state === 'sit' ) {

					a.position.x -= ux * overlap; a.position.z -= uz * overlap;

				} else {

					const h = overlap * 0.5;
					a.position.x -= ux * h; a.position.z -= uz * h;
					b.position.x += ux * h; b.position.z += uz * h;

				}
				if ( this.colliders ) {

					this.colliders.resolveCapsule( a.position, NPC_RADIUS, NPC_HEIGHT, STEP_HEIGHT );
					this.colliders.resolveCapsule( b.position, NPC_RADIUS, NPC_HEIGHT, STEP_HEIGHT );

				}

			}

		}

		// Separation changes authoritative positions after animation. Publish them in this frame.
		for(const a of this.agents)a.group.position.copy(a.position);

	}

}
