import { castInputEdges } from './CastInput.js';
import { Vector3, Color, Quaternion, Euler } from '../engine/index.js';
import { WORLD } from '../world/WorldLayout.js';
import { homeNameFor } from '../net/homes.js';
import { FISH, ITEMS } from './FishTable.js';
import { habitatAt, pickSpecies, rollWeight, biteDelay } from './Bites.js';
import { CatchMinigame } from './CatchMinigame.js';
import { GameState } from './GameState.js';
import { FishingRod } from './FishingRod.js';
import { FishStand } from './FishStand.js';
import { Chandlery } from './Chandlery.js';
import { Bakery } from './Bakery.js';
import { GltfShops } from './GltfShops.js';
import { CatchDisplay } from './CatchDisplay.js';
import { UPGRADES, fuelBurn } from './Gear.js';
import { GameHUD } from './GameHUD.js';
import { Minimap } from './Minimap.js';
import { NpcTalk } from './NpcTalk.js';
import { Guide } from './Guide.js';
import { SideQuests } from './SideQuests.js';
import { Villagers } from './Villagers.js';
import { SeaFinds } from './SeaFinds.js';
import { Survival, BUILD_COST_TEXT } from './Survival.js';
import { binds, keyLabel, interactKey } from '../core/Keybinds.js';
import { craft as craftRecipe, recipeById } from './Crafting.js';
import { BoatShop, BOAT_SHOP } from './BoatShop.js';
import { StormFront } from './StormFront.js';
import { gateAt, gateNear, gateOpen, stormAt } from './Expedition.js';
import { boatScale, boatOf, BOATS } from './Boats.js';
import { REP_TIERS } from './Trading.js';

// how long the catch card stays up unless dismissed (ms)
const CATCH_CARD_MS = 9000;

// free diving: the arm's reach of a hand grab (m), and the catchable species for each behaviour
// of world/fish/Fish.js (the pier / fry variants share their species' entry; rays, turtles and
// the whale's escort are left alone)
const GRAB_REACH = 2.2;
const GRAB_ID = { bait: 'silverside', fry: 'silverside', pierGrunt: 'grunt', pierSnapper: 'yellowtail', pierSergeant: 'sergeant' };
function grabSpecies( name ) {

	return FISH[ name ] ? name : ( GRAB_ID[ name ] || null );

}

// seconds of air on one breath: the lungs grow automatically as the trip reaches days 2, 4, 6, 8
const BREATH_UPGRADES = [ 45, 60, 75, 90 ];
function breathForDay( day ) {

	let s = 30;
	for ( let i = 0; i < BREATH_UPGRADES.length; i ++ ) if ( day >= i + 2 ) s = BREATH_UPGRADES[ i ];
	return s;

}

// The fishing game on top of the world:
//   R          take out / put away the rod (on foot, on the pier, on the boat's deck)
//   hold LMB   wind up, release to cast (hold longer = farther)
//   LMB        strike when a fish takes the bobber ("!"); then hold LMB to reel, let go to ease off
//   RMB        reel an empty line back in
//   I / Tab    cooler / hold contents and the fish log
//   E          at the fish stand: sell your catch
export class Game {

	constructor( app ) {

		this.app = app;
		this.state = new GameState();
		this.state.load();
		this._savedToastAt = 0;
		// autosave notice: the state writes to localStorage on every change; the toast is
		// throttled so a busy fishing session does not stack notifications
		this.state.onSave = () => this._notifySaved();
		this.rod = new FishingRod( { scene: app.scene, camera: app.camera, query: app.query, terrain: app.terrainData, audio: app.audio } );
		// the rod lives in the hands: in third person that frame is the head, not the lens
		this.rod.eyeOf = ( out ) => out.copy( app.player.eyePos || app.camera.position );
		this.rod.playerOf = () => app.player;
		this.rod.onLand = ( where ) => this.onBobberLanded( where );
		this.stand = new FishStand( { scene: app.scene, terrain: app.terrainData, colliders: app.colliders } );
		this.display = new CatchDisplay( { scene: app.scene, stall: this.stand.iceFish() } );
		this.landing = null; // { species, kg } while the caught fish swings in view
		this.chandlery = new Chandlery( { scene: app.scene, terrain: app.terrainData, colliders: app.colliders, material: this.stand.material } );
		// Panadería Rosa on the plaza: bait, line, reels, rods and the paid rod skins
		this.bakery = new Bakery( { scene: app.scene, terrain: app.terrainData, colliders: app.colliders, material: this.stand.material } );
		// Pak Joko's back-alley boat shop up the west ridge: the only way to get
		// a hull — first the old wooden boat, then the upgrades (Boats.js)
		this.boatShop = new BoatShop( { scene: app.scene, terrain: app.terrainData, colliders: app.colliders, material: this.stand.material } );
		// real GLB buildings (Poly Pizza / Quaternius, CC0): the Pasar Mina market hall
		// with its own shopkeeper, the upper-ground windmill, and filler huts
		// ?noglb skips the GLB buildings + market vendor (debugging aid)
		this.gltfShops = new URLSearchParams( location.search ).has( 'noglb' ) ? null
			: new GltfShops( { scene: app.scene, terrain: app.terrainData, colliders: app.colliders, material: this.stand.material } );
		this.vendors = [ this.stand.vendor, this.chandlery.vendor, this.bakery.vendor, this.boatShop.vendor ];
		// the market hall's shopkeeper joins the vendor list once its GLB has loaded
		if ( this.gltfShops ) this.gltfShops.ready.then( () => { if ( this.gltfShops.vendor ) this.vendors.push( this.gltfShops.vendor ); } );
		this.villagers = new Villagers( { scene: app.scene, terrain: app.terrainData, colliders: app.colliders, village: app.village, material: this.stand.material } );
		// corals, shells and sea glass on the seabed: hand-picked while diving, sold like fish
		this.finds = new SeaFinds( {
			scene: app.scene, terrain: app.terrainData, reef: app.reef,
			floorAt: ( x, z ) => Math.max( app.terrainData.heightAt( x, z ), app.reef ? app.reef.floorHeightAt( x, z ) : - Infinity ),
		} );
		// survival layer: campfire, pickups, gather nodes, build-your-own cottage,
		// the beach-supplies trader and the fatigue that work / sprinting builds
		this.survival = new Survival( this );
		this._sleep = null;
		this._homeName = 'A'; // multiplayer: the cottage TideNet assigned this player
		this._blackout = null; // { t, woke } while the diver is out cold
		this._airOutT = 0; // seconds the lungs have been empty (panic-swim grace before fainting)
		this._airWarn = 0; // low-air toast level already shown this breath (0 / 1 / 2)
		// boat upgrades: engine (thrust / top speed) and deck floodlights for night fishing
		const b = app.boatCtl;
		this._engineBase = { maxThrust: b.maxThrust, pitchSpeed: b.pitchSpeed };
		this.floods = [];
		if ( app.localLights ) this.addFloodlights( app.localLights, app.boat );
		this._fuelOut = false;
		this._sonarT = 0;
		this._sonar = null;
		this.hud = null;
		this.fight = null; // CatchMinigame while a fish is on
		this.bite = null; // { phase: 'wait' | 'nibble' | 'take', t, nibbles, species, kg }
		this._lmb = false;
		this._rmb = false;
		this._hookedSpecies = null;
		this._fightFromReef = false;
		this._fightZone = null; // dominant water type where the bobber was when the fish struck
		this._pier = WORLD.pier;
		this._tmp = new Vector3();
		// storm walls around the far islands + the open-water cells on the way out
		this.storms = new StormFront( app.scene );
		this._gateToast = { key: '', t: 0 };
		this._noBoatHint = 0;
		this.applyGear();
		this._applyBoat();
		this.state.onChange( () => { this.applyGear(); this._applyBoat(); } );

	}

	// the hull at the dock follows the save: nothing owned = invisible boat and
	// no boarding; owned = scaled model + matching rigid body
	_applyBoat() {

		const s = this.state, b = this.app.boatCtl;
		if ( ! b ) return;
		const has = !! s.boat;
		b.noBoat = ! has;
		this.app.boat.group.visible = has;
		const sc = boatScale( s.boat );
		this.app.boat.setScale( sc );
		b.setScale( sc );

	}

	// Pak Joko's hull sale: the new boat motors itself back to the dock
	buyBoat( id ) {

		const key = this._repKeyFor( this.boatShop.vendor );
		const disc = REP_TIERS[ this.state.repTier( key ) ].buyDisc;
		const b = this.state.buyBoat( id, disc );
		if ( ! b ) {

			const next = BOATS.find( ( x ) => ! this.state.boatsOwned.includes( x.id ) );
			this.toast( this.state.boatsOwned.includes( id ) ? `${ boatOf( id ).name } sudah jadi milikmu`
				: ( next && next.id !== id ? `Belum bisa — ambil ${ next.name } dulu` : 'Uang tidak cukup' ), 2800 );
			return false;

		}
		this.state.addRep( this._repKeyFor( this.boatShop.vendor ), 1 );
		const ctl = this.app.boatCtl;
		ctl.reset(); // back to the berth
		this._applyBoat();
		this.applyGear();
		this.toast( `${ b.name} docked · tier ${ b.tier } · ${ b.speed } km/h`, 4200 );
		return true;

	}

	_repKeyFor( vendor ) {

		return ( vendor && ( vendor.repKey || vendor.name ) ) || 'Pak Joko · Old Boat Sales';

	}

	applyGear() {

		const g = this.state.stats;
		this.rod.setGear( { castM: g.castM, reelSpeed: g.reelSpeed } );
		this.rod.applySkin( g.rodSkin | 0 );
		const b = this.app.boatCtl;
		if ( b && this._engineBase ) {

			b.maxThrust = this._engineBase.maxThrust * g.speedMul * g.speedMul;
			b.pitchSpeed = this._engineBase.pitchSpeed * g.speedMul;

		}

		for ( const f of this.floods || [] ) f.scale = g.deckLights ? 1 : 0;

	}

	// two floodlights under the back of the wheelhouse roof, lighting the cockpit and the water
	// astern (night only, like every local light; switched by the lights upgrade)
	addFloodlights( lights, boat ) {

		const obj = boat.group;
		for ( const x of [ - 0.8, 0.8 ] ) {

			const local = new Vector3( x, 2.25, - 1.0 );
			const localDir = new Vector3( x * 0.25, - 0.75, - 0.62 ).normalize();
			const src = {
				position: new Vector3(), color: new Color( 1.0, 0.93, 0.8 ), intensity: 3.2, range: 14, kind: 'boatFlood',
				dir: new Vector3(), cosInner: 0.8, cosOuter: 0.45, scale: 0,
				update() {

					obj.updateWorldMatrix( true, false );
					this.position.copy( local ).applyMatrix4( obj.matrixWorld );
					this.dir.copy( localDir ).transformDirection( obj.matrixWorld );

				},
			};
			src.update();
			this.floods.push( src );
			lights.add( src );

		}

	}

	buy( key, discount = 0 ) {

		const r = this.state.buy( key, discount );
		if ( r ) this.toast( `${ UPGRADES[ key ].name }: ${ r.label }` );
		return r;

	}

	buyBait( price = 8 ) {

		const ok = this.state.buyBait( price );
		if ( ok ) this.toast( 'Fresh bait · the next cast bites sooner', 2200 );
		return ok;

	}

	// consumable vendors (Sari's market stall): plain priced goods straight into the backpack.
	// price overrides the sticker price — the vendor's regular discount lands here
	buyItem( key, price = null ) {

		const it = ITEMS[ key ];
		const p = price ?? it.price;
		if ( ! it || ! Number.isFinite( p ) ) return false;
		if ( this.state.money < p ) { this.toast( `Not enough cash for ${ it.name } ($${ p })`, 2400 ); return false; }
		this.state.spend( p );
		const f = this.state.addItem( key, 1 );
		if ( f ) this.toast( `${ it.name } · $${ p }`, 2000 );
		return !! f;

	}

	// campfire crafting (Crafting.js): consume the recipe's materials, add the result
	craftRecipe( id ) {

		const r = craftRecipe( this.state, recipeById( id ) );
		if ( ! r ) { this.toast( 'Not enough materials', 2000 ); return false; }
		const out = Object.keys( r.out )[ 0 ];
		this.toast( `Crafted ${ ITEMS[ out ].name }`, 2400 );
		return true;

	}

	// eat / drink one backpack entry (inventory buttons); consume() reports what happened
	useItem( id, act ) {

		const f = this.state.inventory.find( ( x ) => x.id === id );
		if ( ! f ) return;
		const r = this.state.consume( id );
		if ( r === 'ok' ) {

			const it = ITEMS[ f.species ];
			this.toast( it && it.drink ? `+${ Math.round( it.drink ) } thirst` : `+${ it ? it.food : 25 } hunger`, 1800 );

		} else if ( r === 'boil' ) this.toast( 'Seawater isn\'t drinkable — boil it at the campfire first', 3200 );
		else if ( r === 'inedible' ) this.toast( 'That\'s not food', 1600 );

	}

	// Q: toss the selected stack (or the first one) onto the ground as a pickup.
	// Fish can't be thrown — they go back to the sea instead.
	throwSelected() {

		const s = this.state, hud = this.hud;
		let f = hud && hud._sel != null ? s.inventory.find( ( x ) => x.id === hud._sel ) : null;
		if ( ! f ) f = s.inventory[ 0 ];
		if ( ! f ) return;
		if ( FISH[ f.species ] ) { s.release( f.id ); this.toast( `${ FISH[ f.species ].name } let go`, 1600 ); return; }
		this.throwItem( f.id );

	}

	throwItem( id ) {

		const s = this.state, f = s.inventory.find( ( x ) => x.id === id );
		if ( ! f || FISH[ f.species ] ) return;
		s.removeItems( f.species, 1 );
		const p = this.app.player.position;
		const yaw = this.app.player.yaw;
		const dx = - Math.sin( yaw ), dz = - Math.cos( yaw );
		this.survival.dropPickup( p.x + dx * 1.2, p.y + 0.3, p.z + dz * 1.2, f.species, 1,
			{ x: dx * 3.2, y: 2.4, z: dz * 3.2 } );
		this.toast( `Threw ${ ITEMS[ f.species ] ? ITEMS[ f.species ].name : f.species }`, 1400 );

	}

	// inventory → Build: ghost footprint placement, then haul materials to it
	startBuild( plan = null ) {

		if ( this.survival ) this.survival.startBuild( plan );

	}

	refuel( discount = 0 ) {

		const l = this.state.refuel( discount );
		if ( l > 0 ) {

			this._fuelOut = false;
			this.toast( `Filled up · ${ l.toFixed( 0 ) } L` );

		}

		return l;

	}

	toast( text, ms = 2600 ) {

		if ( this.hud ) this.hud.toast( text, ms );
		else console.log( '[game]', text );

	}

	_notifySaved() {

		if ( this._sleep ) return; // the wake-up toast already reports the morning save
		const now = performance.now();
		if ( now - this._savedToastAt < 20000 ) return;
		this._savedToastAt = now;
		this.toast( 'Progress saved', 1600 );

	}

	get canFish() {

		const app = this.app, p = app.player;
		return ! app.freeCam && ( p.mode === 'walk' || p.mode === 'deck' ) && ! ( app.ui && app.ui.ui && app.ui.ui._photo );

	}

	// ---- per frame (after the player / camera update)
	update( dt ) {

		const app = this.app, p = app.player, inp = app.input, rod = this.rod;
		this._cardDismissed = false;
		if ( ! this.hud && app.ui && app.ui.ui && typeof document !== 'undefined' && document.head ) {

			const ui = app.ui.ui;
			this.hud = new GameHUD( ui, this );
			// the minimap (lower left) and the first-run mission / contextual tips
			this.minimap = new Minimap( ui.hud || ui.root, this );
			// the NPC conversation box: bottom centre, with its own gibberish voice
			this.talkBox = new NpcTalk( ui.hud || ui.root, this );
			this.guide = new Guide( ui, this, this.minimap );
			// the post-story side quests; the guide renders their coach cards
			this.quests = new SideQuests( this );
			this.guide.quests = this.quests;
			ui.onReplayGuide = () => this.guide.replay();
			// first frames ashore: the "you washed up" card
			this.hud.showStranded();

		}

		const can = this.canFish;
		if ( inp.hit( 'recast' ) && can && ! this.fight ) {

			rod.equip( ! rod.equipped );
			if ( ! rod.equipped ) this.cancelLine();
			this.toast( rod.equipped ? 'Rod out · hold left mouse to cast' : 'Rod away', 1600 );

		}

		if ( ! can && rod.equipped ) {

			// swimming, driving, free camera: the line comes in and the rod goes away
			this.cancelLine( true );
			rod.equip( false );

		}

		if ( this.hud && ( inp.hit( 'inventory' ) || inp.hit( 'Tab' ) ) ) this.hud.toggleInventory();
		// Q tosses the selected backpack stack onto the ground (a fish is released instead)
		if ( can && inp.hit( 'throw' ) ) this.throwSelected();
		// public chat: Enter / T opens the input (game input freezes while typing);
		// multiplayer rooms only — solo has no crew to talk to
		if ( this.hud && this.app?.net?.connected && ! this.hud.invOpen && ! this.hud.standOpen && ! this.hud.catchOpen && ! this.hud.craftOpen
			&& ! ( this.survival && this.survival.builder.active )
			&& ( inp.hit( 'Enter' ) || inp.hit( 'chat' ) ) ) this.hud.toggleChat();
		if ( this.hud && inp.hit( 'Escape' ) ) {

			this.hud.toggleInventory( false );
			this.hud.closeStand();
			this.hud.toggleCraft( false );
			if ( this.survival && this.survival.builder.active ) {

				this.survival.builder.cancelGhost();
				this.toast( 'Build cancelled', 1500 );

			}

		}

		// mouse edges (the left button also looks around while the pointer isn't captured)
		const panelOpen = this.hud && ( this.hud.invOpen || this.hud.standOpen || this.hud.craftOpen || this.hud.chatOpen || this.hud.catchOpen );
		const {lmb,rmb,lDown,lUp,rDown,cancelled}=castInputEdges(inp,this,panelOpen);
		if(cancelled)rod.cancelWindup();

		if ( rod.equipped && ! panelOpen ) {

			if ( rod.state === 'idle' && lDown ) rod.startWindup();
			else if ( rod.state === 'windup' && lUp ) rod.release();
			else if ( rod.state === 'floating' ) {

				if ( lDown ) this.strike();
				else if ( rDown ) {

					rod.retrieve();
					this.bite = null;

				}

			} else if ( rod.state === 'flying' && rDown ) rod.retrieve();

		}

		// bites and the fight
		if ( rod.state === 'floating' ) this.updateBite( dt );
		else if ( ! this.fight ) rod.dip = Math.max( 0, rod.dip - dt * 4 );
		if ( this.fight ) this.updateFight( dt, lmb && ! panelOpen );

		rod.update( dt, { visible: can, fight: this.fight } );
		// the landed fish hangs on the end of the line, turned to face you, then goes in the cooler. With
		// the HUD the catch card comes up once the fish has swung in, and the fish stays (slowly turning)
		// until the card is dismissed (click, E, Esc) or times out.
		const L = this.landing;
		if ( L && ( rod.state === 'landing' || rod.state === 'stowing' ) && can ) {

			const c = app.camera.position, m = rod.bobber;
			let yaw = Math.atan2( c.x - m.x, c.z - m.z );
			if ( L.stowing ) {

				// grabbed off the hook: the fish rides the line down into the backpack
				this.display.show( L.species, L.kg, m, yaw, dt );
				if ( rod.state === 'idle' ) this.endLanding();

			} else if ( L.card ) {

				if ( ! L.shown && rod.t > 0.3 ) {

					L.shown = true;
					this.hud.showCatch( L.card, CATCH_CARD_MS );

				}

				if ( L.shown ) {

					// a slow turn so both flanks show
					L.cardT += dt;
					yaw += Math.sin( L.cardT * 0.7 ) * 0.55;
					if ( lDown || inp.hit( 'interact' ) || inp.hit( 'Escape' ) || L.cardT > CATCH_CARD_MS / 1000 ) {

						this._cardDismissed = true; // this frame's E / click belong to the card
						this.stowCatch();

					}

				}

				// with the HUD the fish is shown on the full-screen catch card (studio portrait), not on
				// the line; without it (headless) it hangs on the line for a moment
				if ( this.display.shown ) this.display.hide();

			} else {

				this.display.show( L.species, L.kg, m, yaw, dt );
				if ( rod.t > 2.8 ) this.stowCatch();

			}

		} else if ( this.landing || this.display.shown ) this.endLanding();

		p.busy = rod.lineInWater || rod.state === 'windup';

		this.updateBoat( dt );
		this.storms.update( dt, app.camera );
		this._noBoatNudge( dt, p );

		// the traders and village NPCs
		for ( const v of this.vendors ) v.update( dt, p.mode === 'walk' ? p.position : null );
		if ( this.villagers ) this.villagers.update( dt, { playerPos: p.mode === 'walk' ? p.position : null, cameraPos: app.camera.position, hour: this.hour } );
		this.updateSleep( dt );
		this.updateBlackout( dt );
		this.updateVendors( inp, p );

		// survival: pickups physics, fire flicker, the build ghost, fatigue
		this.survival.update( dt, p, inp );
		// hunger / thirst drain with the game clock
		{

			const h = this.hour;
			if ( this._needHour === undefined ) this._needHour = h;
			let dh = h - this._needHour;
			if ( dh < 0 ) dh += 24;
			if ( dh > 0 && dh < 3 ) this.state.tickNeeds( dh );
			this._needHour = h;

		}

		// the player's own house: front door and bed
		this.updateHouse( inp, p );

		// talk to nearby villagers
		this.updateVillagers( inp, p );

		// survival interactions: pickups, chop / mine, haul materials, campfire,
		// fill bottles — they set p.prompt / answer E themselves
		this.survival.interact( inp, p );

		// sleep on foot — night only (the bed inside a house works the same way);
		// the hint sits bottom-centre so it's hard to miss
		this._sleepHint = null;
		{

			const night = this.hour >= 19.0 || this.hour < 5.5;
			const canSleep = night && p.mode === 'walk' && ! this.fight && ! this._sleep && ! this._blackout;
			if ( canSleep ) {

				this._sleepHint = `Night has fallen — press ${ keyLabel( binds.sleep || 'KeyB' ) } to sleep`;
				if ( inp.hit( 'sleep' ) ) this._sleep = { t: 0, woke: false };

			}

		}

		// the dock by the pier head: call the boat back when it is left far away
		this.updateBoatCall( inp, p );

		// prompts when the player has nothing to say
		if ( ! p.prompt && can ) p.prompt = this.prompt();

		// free diving: grab a nearby fish with your hands (no rod needed)
		this.updateDive( inp, p );

		// diving rules: without tanks the water itself stops you at the free-diving
		// limit; each tank level raises it (and the air on board)
		this.updateDiveLimit( dt, p );

		// the lungs grow with the days spent on the water, plus whatever the dive tanks add
		const breathMax = breathForDay( this.state.day ) + ( this.state.stats.airBonus || 0 );
		if ( p.breathMax !== breathMax ) {

			p.breathMax = breathMax;
			p.breath = Math.min( p.breath, breathMax );

		}

		// a gasp when the air runs out (once, until the next breath)
		if ( p.outOfAir && ! this._oob ) this.toast( 'Out of air!', 1600 );
		this._oob = p.outOfAir;

		// low-air warnings and the blackout when the lungs stay empty too long
		this.updateBreath( dt, p );

		const aboard = p.mode === 'boat' || p.mode === 'deck';
		// the catch card's live fish portrait (or one queued thumbnail)
		if ( this.hud && this.hud.portrait ) this.hud.portrait.update( dt );
		if ( this.hud ) this.hud.update( {
			fuel: aboard ? { litres: this.state.fuelL, tank: this.state.stats.fuelL } : null,
			sonar: aboard && this.state.stats.finder ? this._sonar : null,
			fight: this.fight,
			casting: rod.state === 'windup',
			power: rod.power,
			bite: this.bite && this.bite.phase === 'take',
			aiming: rod.equipped,
			hour: this.hour,
			// held breath: the bar (bottom right) is up while the head is under, and for a couple
			// of seconds after coming up for air
			breath: p.mode === 'swim' && p.breathHide > 0 ? { left: p.breath, max: p.breathMax, empty: p.outOfAir } : null,
			dt,
		} );
		if ( this.minimap ) this.minimap.update( dt );
		if ( this.talkBox ) this.talkBox.update( dt );
		if ( this.guide ) this.guide.update( dt );

	}

	// inside a house / shed / stall (any building footprint): the fishing rig is never suggested
	// here — entering someone's house used to pop up "Take out the rod" because the floor is wood
	_indoors() {

		const app = this.app, p = app.player;
		if ( p.mode !== 'walk' ) return false;
		const v = app.village;
		if ( ! v || ! v.footprints ) return false;
		const x = p.position.x, z = p.position.z;
		for ( const f of v.footprints ) {

			if ( f.kind !== 'building' ) continue;
			const dx = x - f.x, dz = z - f.z;
			if ( dx * dx + dz * dz <= f.r * f.r ) return true;

		}

		return false;

	}

	prompt() {

		// indoors only the door / bed / villager prompts above apply — no rod talk
		if ( this._indoors() ) return null;

		const rod = this.rod, p = this.app.player;
		if ( ! rod.equipped ) {

			// by the water (boat deck, pier, the wet beach, wading): suggest the rod
			const byWater = p.mode === 'deck' || ( p.mode === 'walk' && [ 'wood', 'wetsand', 'water' ].includes( p.surface ) );
			return byWater ? { key: keyLabel( binds.recast || 'KeyR' ), text: 'Take out the rod' } : null;

		}

		const b = this.bite;
		switch ( rod.state ) {

			case 'idle': return { key: 'LMB', text: 'Hold to wind up, release to cast   ·   R  put the rod away' };
			case 'windup': return { key: 'LMB', text: rod.power>=.999 ? 'Full power · release to cast' : 'Release to cast (hold longer to cast farther)' };
			case 'flying': return null;
			case 'floating':
				if ( b && b.phase === 'take' ) return { key: 'LMB', text: 'Strike now!' };
				if ( b && b.phase === 'nibble' ) return { key: '…', text: 'Something\'s nibbling · wait until the bobber is pulled under' };
				return { key: 'RMB', text: 'Waiting for a bite · right-click to reel the line in' };
			case 'retrieving': return { key: 'RMB', text: 'Reeling in' };
			case 'fighting': return this.fight && this.fight.tension > this.fight.band[ 1 ]
				? { key: 'LMB', text: 'Too much tension · let go!' }
				: { key: 'LMB', text: 'Hold to reel · let go when the tension goes red' };
			case 'landing': return null;
			default: return null;

		}

	}

	// fuel burn at the helm (the engine stops when the tank is dry) and the fish finder
	updateBoat( dt ) {

		const app = this.app, b = app.boatCtl, p = app.player, s = this.state;
		if ( b.driven ) {

			const left = s.burn( fuelBurn( b.rpm ) * dt );
			if ( left <= 0 ) {

				b.throttle = 0;
				if ( ! this._fuelOut ) this.toast( 'Out of fuel · buy diesel at the chandlery by the boathouse', 4000 );
				this._fuelOut = true;

			}

		} else if ( this._wasDriven ) s.save();
		this._wasDriven = b.driven;

		if ( ( p.mode === 'boat' || p.mode === 'deck' ) && s.stats.finder ) {

			this._sonarT -= dt;
			if ( this._sonarT <= 0 ) {

				this._sonarT = 0.5;
				const x = b.position.x, z = b.position.z;
				const depth = Math.max( 0, - app.terrainData.heightAt( x, z ) );
				const h = this.habitatAtPoint( x, z, depth );
				let rich = 0;
				for ( const k in h ) rich += h[ k ];
				this._sonar = { depth, fish: Math.min( 1, rich / 1.4 ) };

			}

		}

		this.updateExpedition( b );

	}

	// storm walls + wind drift around the far islands: boats under the required
	// hull tier are turned back at the ring with a warning; every hull gets
	// shoved by the storm inside the ring / cells
	updateExpedition( b ) {

		const s = this.state;
		const x = b.position.x, z = b.position.z;
		const st = stormAt( x, z );
		if ( st ) b.stormDrift.set( st.push.x, 0, st.push.z ).multiplyScalar( st.strength * 1.5 );
		else b.stormDrift.set( 0, 0, 0 );

		const g = gateAt( x, z );
		if ( g ) {

			if ( ! gateOpen( g.gate, s.boat ) ) {

				// the pembatas: turn the hull back out of the ring and kill the
				// inward way — the wall does the rest visually
				const tx = g.gate.x + g.nx * ( g.gate.r + 8 ), tz = g.gate.z + g.nz * ( g.gate.r + 8 );
				b.position.x = tx; b.position.z = tz;
				const vn = b.velocity.x * g.nx + b.velocity.z * g.nz;
				if ( vn < 0 ) { b.velocity.x -= g.nx * vn * 1.6; b.velocity.z -= g.nz * vn * 1.6; }
				this._gateToastSay( 'gate-' + g.gate.name, `Badai menghadang ${ g.gate.name } — butuh kapal tier ${ g.gate.tier } (upgrade di toko Pak Joko)`, 6000 );

			}

		} else {

			// early warning while closing on a wall the hull can't pass
			const near = gateNear( x, z, 160 );
			if ( near && ! gateOpen( near.gate, s.boat ) && near.dist > near.gate.r ) {

				this._gateToastSay( 'near-' + near.gate.name, `${ near.gate.name } di balik badai — kapalmu belum cukup (tier ${ near.gate.tier } dibutuhkan)`, 9000 );

			}

		}

	}

	_gateToastSay( key, text, ms ) {

		const now = performance.now();
		if ( this._gateToast.key === key && now - this._gateToast.t < ms ) return;
		this._gateToast = { key, t: now };
		this.toast( text, ms );

	}

	// a first-time fisher has no hull: point them at Pak Joko's hidden shop once,
	// then leave them alone (the dock simply has no boat to board)
	_noBoatNudge( dt, p ) {

		if ( this.state.boat || this._noBoatHint ) return;
		this._noBoatHint = 1;
		setTimeout( () => {

			if ( ! this.state.boat && p.mode === 'walk' )
				this.toast( 'Belum punya kapal — Pak Joko di pondok barat desa menjual perahu kayu tua. Lihat petanya.', 7000 );

		}, 6000 );

	}

	updateVendors( inp, p ) {

		const hud = this.hud;
		let near = null;
		if ( p.mode === 'walk' ) for ( const v of this.vendors ) if ( v.inRange( p.position ) ) near = v;
		for ( const v of this.vendors ) v.talking = !! ( hud && hud.standOpen && hud.vendor === v );
		if ( hud && hud.standOpen && ( ! near || near !== hud.vendor ) ) hud.closeStand();
		if ( ! near || this.fight || this._cardDismissed || ( hud && hud.catchOpen ) ) return;
		if ( ! p.prompt ) p.prompt = { key: interactKey(), text: hud && hud.standOpen ? 'Leave' : `Talk to ${ near.name.split( ' ·' )[ 0 ] }` };
		if ( inp.hit( 'interact' ) ) {

			if ( ! hud ) {

				if ( near.kind === 'buyer' ) this.sellAll(); // headless: straight sale

			} else if ( hud.standOpen ) hud.closeStand();
			else hud.openStand( near );

		}

	}

	// the cottage this player lives in (multiplayer assigns one each; solo = house A).
	// Resolved live from the room roster so a late joiner reshuffling the assignment
	// moves the bed / door prompts for everyone at once.
	_home() {

		const v = this.app.village;
		if ( ! v ) return null;
		const homes = v.homes;
		if ( homes ) {

			let name = this._homeName || 'A';
			const net = this.app.net;
			if ( net && net.connected ) {

				try { name = homeNameFor( net ) || name; }
				catch ( e ) { /* roster not ready: keep the spawn-time assignment */ }

			}
			if ( homes[ name ] ) return homes[ name ];
			if ( homes.A ) return homes.A;
			// no cottage assigned (stranded solo / full room): the old village
			// houses are abandoned — no door or bed prompts, build your own
			return null;

		}
		return null;

	}

	// the front door and the bed inside the player's house (both E); the bed only works at night
	updateHouse( inp, p ) {

		const v = this.app.village;
		if ( ! v || p.mode !== 'walk' || this.fight || this._sleep || this._cardDismissed || ( this.hud && this.hud.catchOpen ) ) return;

		const home = this._home();
		const door = home && home.door;
		if ( door ) {

			const ref = door.center || door.at;
			const dd = Math.hypot( p.position.x - ref.x, p.position.z - ref.z );
			if ( dd < 2.2 && Math.abs( p.position.y - ref.y ) < 1.6 ) {

				if ( ! p.prompt ) p.prompt = { key: interactKey(), text: door.open ? 'Close the door' : 'Open the door' };
				if ( inp.hit( 'interact' ) ) {

					if ( door.open && dd < 0.85 ) this.toast( 'Step away from the doorway first' );
					else v.toggleDoor( home.name );

				}

				return;

			}

		}

		// the wall switch inside an interior house flips its ceiling lamp (day and night)
		const switches = v.lightSwitches;
		if ( switches ) for ( const s of switches ) {

			const dd = Math.hypot( p.position.x - s.x, p.position.z - s.z );
			if ( dd < 1.9 && Math.abs( p.position.y - s.y ) < 1.8 ) {

				const on = s.light.on !== false;
				if ( ! p.prompt ) p.prompt = { key: interactKey(), text: on ? 'Turn off the light' : 'Turn on the light' };
				if ( inp.hit( 'interact' ) ) {

					s.light.on = ! on;
					this.toast( s.light.on ? 'Light on' : 'Light off' );

				}

				return;

			}

		}

		const bed = home && home.bed;
		if ( bed ) {

			const bd = Math.hypot( p.position.x - bed.x, p.position.z - bed.z );
			if ( bd < 2.1 && Math.abs( p.position.y - bed.y ) < 1.4 ) {

				const night = this.hour >= 19.0 || this.hour < 5.5;
				if ( ! p.prompt ) p.prompt = { key: interactKey(), text: night ? 'Sleep until morning' : 'Sleep · only at night' };
				if ( inp.hit( 'interact' ) ) {

					if ( ! night ) this.toast( 'You can only sleep at night (after 19:00)' );
					else this._sleep = { t: 0, woke: false };

				}

			}

		}

	}

	updateSleep( dt ) {

		const sl = this._sleep;
		if ( ! sl ) return;
		sl.t += dt;
		const app = this.app, cam = app.camera, p = app.player;
		const ss = ( x ) => {

			x = x < 0 ? 0 : x > 1 ? 1 : x;
			return x * x * ( 3 - 2 * x );

		};

		// one-time setup: the POV we fall asleep in, and the exterior shot across the doorway
		if ( ! sl.from ) {

			sl.from = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
			sl.fromQ = cam.quaternion.clone();
			sl.start = this.hour;
			let span = 6.5 - sl.start;
			if ( span <= 0 ) span += 24;
			sl.span = span;
			// frame the night-lapse on the player's own cottage door when one is
			// near; a village cottage only counts when you're actually standing at it —
			// sleeping on the beach must not fly the camera across the island
			let ref = this.survival?.builder?.nearestHomeDoor?.( p.position, 25 );
			if ( ! ref ) {

				const home = this._home();
				const door = home && home.door;
				const r = door && ( door.center || door.at );
				if ( r && Math.hypot( r.x - p.position.x, r.z - p.position.z ) < 16 ) ref = r;

			}
			if ( ref ) {

				let ox = ref.x - p.position.x, oz = ref.z - p.position.z;
				const l = Math.hypot( ox, oz ) || 1;
				sl.ox = ox / l;
				sl.oz = oz / l;
				sl.out = { x: ref.x + sl.ox * 6, y: ref.y + 2.6, z: ref.z + sl.oz * 6 };
				const dx = ref.x - sl.out.x, dy = ( ref.y + 1.2 ) - sl.out.y, dz = ref.z - sl.out.z;
				sl.outQ = new Quaternion().setFromEuler( new Euler( Math.atan2( dy, Math.hypot( dx, dz ) ), Math.atan2( - dx, - dz ), 0 ) );

			} else {

				// no door to frame: hold the POV and still run the night
				sl.ox = 0;
				sl.oz = 0;
				sl.out = { ...sl.from };
				sl.outQ = sl.fromQ;

			}

		}

		// timeline: step outside, timelapse through the night, settle back into the POV
		const OUT = 1.9, LAPSE = 4.2, BACK = 1.7;
		const t = sl.t;
		let alpha = 0;
		if ( t < OUT ) {

			const k = ss( t / OUT );
			cam.position.set(
				sl.from.x + ( sl.out.x - sl.from.x ) * k,
				sl.from.y + ( sl.out.y - sl.from.y ) * k,
				sl.from.z + ( sl.out.z - sl.from.z ) * k );
			cam.quaternion.copy( sl.fromQ ).slerp( sl.outQ, k );
			alpha = 0.35 * k;

		} else if ( t < OUT + LAPSE ) {

			const lap = ( t - OUT ) / LAPSE;
			// slow dolly back and up while the sky runs through the night
			cam.position.set( sl.out.x + sl.ox * 2 * lap, sl.out.y + 0.7 * lap, sl.out.z + sl.oz * 2 * lap );
			cam.quaternion.copy( sl.outQ );
			app.settings.timeOfDay = sl.start + sl.span * lap;
			app.updateSun();
			alpha = 0.35;

		} else {

			const k = ss( ( t - OUT - LAPSE ) / BACK );
			const bx = sl.out.x + sl.ox * 2, by = sl.out.y + 0.7, bz = sl.out.z + sl.oz * 2;
			cam.position.set(
				bx + ( sl.from.x - bx ) * k,
				by + ( sl.from.y - by ) * k,
				bz + ( sl.from.z - bz ) * k );
			cam.quaternion.copy( sl.outQ ).slerp( sl.fromQ, k );
			alpha = 0.35 * ( 1 - k );

		}

		// the night has run: wake once, no matter how coarsely the frames landed on the boundary
		if ( ! sl.woke && t >= OUT + LAPSE ) {

			sl.woke = true;
			app.settings.timeOfDay = 6.5;
			app.updateSun();
			if ( this.villagers ) this.villagers.onMorningWake();
			// a new day: the lungs grow automatically at days 2, 4, 6 and 8
			const before = breathForDay( this.state.day );
			this.state.day ++;
			this.state.save();
			const after = breathForDay( this.state.day );
			this._breathUp = after > before ? after : 0;
			// a proper sleep clears the work fatigue and takes the edge off hunger / thirst
			this.state.fatigue = 0;
			this.state.needs.hunger = Math.min( 100, this.state.needs.hunger + 25 );
			this.state.needs.thirst = Math.min( 100, this.state.needs.thirst + 25 );
			this.state.save();

		}

		if ( this.hud ) this.hud.setSleepFade( alpha, 'Sleeping until morning…' );
		if ( t >= OUT + LAPSE + BACK ) {

			if ( this.hud ) this.hud.setSleepFade( 0 );
			cam.position.set( sl.from.x, sl.from.y, sl.from.z );
			cam.quaternion.copy( sl.fromQ );
			this._sleep = null;
			if ( this._breathUp ) this.toast( `Day ${ this.state.day } · your lungs grew · ${ this._breathUp } s of air · progress saved`, 4600 );
			else this.toast( `You wake up refreshed · Day ${ this.state.day } · 06:30 · progress saved` );
			this._breathUp = 0;

		}

	}

	updateVillagers( inp, p ) {

		if ( ! this.villagers || p.mode !== 'walk' || p.prompt || this.fight || this._sleep || this._cardDismissed || ( this.hud && ( this.hud.catchOpen || this.hud.standOpen || this.hud.craftOpen ) ) ) return;
		const npc = this.villagers.nearest( p.position, 2.4 );
		if ( ! npc ) return;
		p.prompt = { key: interactKey(), text: `Talk to ${ npc.name }` };
		if ( inp.hit( 'interact' ) ) {

			npc.greetPlayer( p.position ); // waves and advances the line into npc.lastLine
			const line = npc.lastLine;
			if ( this.talkBox ) this.talkBox.say( line );
			else this.toast( `${ line.name }: "${ line.line }"`, 3800 ); // headless

		}

	}

	sellAll() {

		const fish = [ ...this.state.inventory ];
		const r = this.state.sell();
		if ( this.guide ) this.guide.onFishSold( r, fish );
		if ( r.count ) this.toast( `Sold ${ r.count } for $${ r.total }` );
		if ( this.app.audio && this.app.audio.coin ) this.app.audio.coin();
		return r;

	}

	sell( ids ) {

		const fish = this.state.inventory.filter( ( item ) => ids.includes( item.id ) );
		const r = this.state.sell( ids );
		if ( this.guide ) this.guide.onFishSold( r, fish );
		if ( r.count ) this.toast( `Sold for $${ r.total }` );
		return r;

	}

	// one stack sold at a haggled price (the buyer's negotiation); repDelta carries
	// the reputation swing of the deal into that vendor's ledger
	sellPriced( ids, priceOf, repKey = null, repDelta = 0 ) {

		const fish = this.state.inventory.filter( ( item ) => ids.includes( item.id ) );
		const r = this.state.sell( ids, priceOf );
		if ( repKey && repDelta ) this.state.addRep( repKey, repDelta );
		if ( this.guide ) this.guide.onFishSold( r, fish );
		if ( r.count ) {

			this.toast( `Sold for $${ r.total }` );
			if ( this.app.audio && this.app.audio.coin ) this.app.audio.coin();

		}
		return r;

	}

	// ---- free diving: catching a fish with your hands (no rod, no cast)
	// While swimming underwater the nearest fish within arm's reach shows an "E · Grab …" prompt;
	// pressing E puts it straight in the cooler with its weight and value, like any other catch.
	updateDive( inp, p ) {

		const app = this.app;
		const fish = app.reef && app.reef.fish;
		if ( ! fish ) return;
		// a diver eases the scare radius off, but not as much as before: fish still
		// scatter around a swimmer, so a hand-catch stays a bit of a chase
		fish.fleeScale = p.mode === 'swim' ? 0.8 : 1;
		const panelOpen = this.hud && ( this.hud.invOpen || this.hud.standOpen || this.hud.catchOpen || this.hud.craftOpen );
		if ( p.mode !== 'swim' || this.fight || this._sleep || this._blackout || panelOpen ||
			( app.freeCam ) || ( app.ui && app.ui.ui && app.ui.ui._photo ) ) return;

		const cam = p.eyePos || app.camera.position;
		const near = fish.nearestGrab( cam, GRAB_REACH );
		const id = near && grabSpecies( near.sp.name );
		if ( ! id ) {

			this.updateFinds( inp, p, cam );
			return;

		}
		const f = FISH[ id ];
		if ( ! p.prompt ) p.prompt = { key: interactKey(), text: `Grab ${ f.name }` };
		if ( ! inp.hit( 'interact' ) ) return;

		// its weight, from the species' length-weight relation, clamped to the species' range
		const Lcm = fish.size[ near.index ] * 100;
		const kg = Math.min( f.kg[ 1 ], Math.max( f.kg[ 0 ], Math.pow( Lcm, f.lw[ 1 ] ) * f.lw[ 0 ] / 1000 ) );
		if ( ! this.state.fits( kg ) ) {

			this.toast( `${ f.name } · ${ kg.toFixed( 1 ) } kg · no room in the backpack, let it go`, 3600 );
			return;

		}

		const entry = this.state.addFish( id, kg, this.hour );
		if ( ! entry ) return;
		const info = this.state.lastCatch;
		// the side quests and the guide count hand catches like any other
		const reef = WORLD.reef;
		const fromReef = Math.hypot( cam.x - reef.center.x, cam.z - reef.center.z ) <= reef.radius;
		const h = this.habitatAtPoint( cam.x, cam.z, - cam.y );
		const zone = Object.keys( h ).reduce( ( a, k ) => ( h[ k ] > h[ a ] ? k : a ), Object.keys( h )[ 0 ] );
		if ( this.quests ) this.quests.onFishCaught( info, { reef: fromReef, fishId: entry.id, zone, hour: this.hour } );
		if ( this.guide ) this.guide.onFishCaught( info, { reef: fromReef, fishId: entry.id } );
		fish.catchFish( near.index );
		this.app.reef?.fish?.scareAt( fish.pos[ near.index * 3 ], fish.pos[ near.index * 3 + 2 ], 12 );
		const au = app.audio;
		const i3 = near.index * 3;
		if ( au && au.fishSplash ) au.fishSplash( { x: fish.pos[ i3 ], y: fish.pos[ i3 + 1 ], z: fish.pos[ i3 + 2 ] }, 0.5 );
		this.toast( `${ info.record ? 'New record! ' : '' }${ f.name } · ${ entry.kg.toFixed( 2 ) } kg · $${ entry.value }`, 3600 );
		this.app.net?.sendEvent( { k: 'catch', name: f.name, kg, sp: id, zn: zone, hr: this.hour, rf: fromReef ? 1 : 0, kp: 1, p: [ fish.pos[ i3 ], fish.pos[ i3 + 1 ], fish.pos[ i3 + 2 ] ] } );

	}

	// free-diving limit: past `diveDepth` metres the water itself is a wall — the
	// swimmer's eyes (camera) are clamped at the limit line and any downward speed
	// is killed, so you physically cannot sink deeper (with a nudge to buy tanks
	// at the chandlery). Tank levels raise it.
	updateDiveLimit( dt, p ) {

		if ( p.mode !== 'swim' || this._blackout ) return;
		const cam = p.eyePos || this.app.camera.position;
		const depth = - cam.y; // metres under the surface
		const limit = this.state.stats.diveDepth ?? 4;
		if ( depth <= limit + 0.05 ) {

			this._depthWarn = 0;
			return;

		}

		// hard ceiling: raise the body just enough that the eyes sit at the limit,
		// and stop the sink — the view never gets pushed back up, it just stops
		const camFloor = - ( limit + 0.1 );
		if ( cam.y < camFloor ) p.position.y += camFloor - cam.y;
		if ( p.velocity.y < 0 ) p.velocity.y = 0;
		this._depthWarn -= dt;
		if ( this._depthWarn <= 0 ) {

			this._depthWarn = 5;
			this.toast( `Too deep without diving gear · ${ limit } m limit — tanks at the chandlery`, 3400 );

		}

	}

	// seabed finds (coral, shells, sea glass…): same arm's reach as a hand catch,
	// but they go into the backpack as items — no fish log, no quests
	updateFinds( inp, p, cam ) {

		const finds = this.finds;
		if ( ! finds ) return;
		const near = finds.nearest( cam, GRAB_REACH );
		if ( ! near ) return;
		const it = ITEMS[ near.item ];
		if ( ! p.prompt ) p.prompt = { key: interactKey(), text: `Pick up ${ it.name }` };
		if ( ! inp.hit( 'interact' ) ) return;
		if ( ! this.state.fits( it.kg ) ) {

			this.toast( `${ it.name } · no room in the ${ this.state.upgrades.hold > 0 ? 'hold' : 'backpack' }, leave it`, 3600 );
			return;

		}
		const entry = this.state.addFind( near.item, this.hour );
		if ( ! entry ) return;
		finds.collect( near.index );
		const au = this.app.audio;
		if ( au && au.fishSplash ) au.fishSplash( { x: cam.x, y: cam.y, z: cam.z }, 0.4 );
		this.toast( `Found ${ it.name } · $${ it.value }`, 3000 );
		this.app.net?.sendEvent( { k: 'find', name: it.name, p: [ cam.x, cam.y, cam.z ] } );

	}

	// the dock at the pier head: with the boat left far away, E calls it back to
	// its mooring — it "motors in" (the controller just settles onto the berth)
	updateBoatCall( inp, p ) {

		const b = this.app.boatCtl;
		if ( ! b || b.noBoat || p.mode !== 'walk' || this.fight || this._sleep || this._blackout || this._cardDismissed ||
			this.rod.lineInWater || ( this.hud && ( this.hud.catchOpen || this.hud.standOpen || this.hud.invOpen || this.hud.craftOpen ) ) ) return;
		const dock = WORLD.boatDock.position;
		const dx = p.position.x - dock.x, dz = p.position.z - dock.z;
		if ( dx * dx + dz * dz > 225 || Math.abs( p.position.y - dock.y ) > 6 ) return; // ~15 m of the berth
		const bx = b.position.x - dock.x, bz = b.position.z - dock.z;
		if ( bx * bx + bz * bz < 900 ) return; // already moored nearby
		if ( ! p.prompt ) p.prompt = { key: interactKey(), text: 'Call boat to the dock' };
		if ( inp.hit( 'interact' ) ) {

			b.reset();
			this.toast( 'Your boat is motoring back to the dock…', 3000 );

		}

	}

	// held-breath warnings (once per breath, at a quarter and a tenth of the tank) and the
	// blackout: empty lungs panic-swim you up, but if the surface is not reached within a
	// few seconds the diver passes out and wakes up at home with a hospital bill.
	updateBreath( dt, p ) {

		if ( this._blackout ) return;
		const pct = p.breathMax > 0 ? p.breath / p.breathMax : 1;
		if ( p.mode === 'swim' && p.breathHide > 0 && ! p.outOfAir ) {

			if ( pct <= 0.25 && this._airWarn < 1 ) {

				this._airWarn = 1;
				this.toast( 'Air running low — swim up for air!', 2600 );

			} else if ( pct <= 0.1 && this._airWarn < 2 ) {

				this._airWarn = 2;
				this.toast( 'Almost out of air!', 2200 );

			}

		}
		if ( p.mode !== 'swim' || pct > 0.5 ) this._airWarn = 0;

		if ( p.outOfAir && p.mode === 'swim' ) {

			this._airOutT += dt;
			if ( this._airOutT >= 6 ) this._startBlackout();

		} else this._airOutT = 0;

	}

	_startBlackout() {

		this._blackout = { t: 0, woke: false };
		this._airOutT = 0;
		this.toast( 'You blacked out…', 2000 );

	}

	updateBlackout( dt ) {

		const b = this._blackout;
		if ( ! b ) return;
		const app = this.app, p = app.player;
		// surfaced in time: the blackout never lands
		if ( ! b.woke && p.mode !== 'swim' && ! p.outOfAir ) {

			this._blackout = null;
			if ( this.hud ) this.hud.setSleepFade( 0 );
			return;

		}

		b.t += dt;
		const FADE = 1.5, HOLD = 0.4, OUT = 1.4;
		let alpha;
		if ( b.t < FADE ) alpha = b.t / FADE;
		else if ( b.t < FADE + HOLD ) alpha = 1;
		else alpha = Math.max( 0, 1 - ( b.t - FADE - HOLD ) / OUT );

		if ( ! b.woke && b.t >= FADE ) {

			b.woke = true;
			this._wakeFromBlackout( p );

		}

		if ( this.hud ) this.hud.setSleepFade( Math.min( 1, alpha ), 'You blacked out…' );
		if ( b.t >= FADE + HOLD + OUT ) {

			if ( this.hud ) this.hud.setSleepFade( 0 );
			this._blackout = null;

		}

	}

	// carried home and treated: the $20 bill comes out of the wallet (whatever is left
	// when the purse cannot cover it), the lungs refill and the diver wakes up in bed
	_wakeFromBlackout( p ) {

		const home = this._home();
		const bed = home && home.bed;
		const spot = ( bed && bed.approach ) || ( home && home.outside ) || ( home && home.door && home.door.at ) || WORLD.start.position;
		p.position.set( spot.x, spot.y, spot.z );
		p.mode = 'walk';
		p.velocity.set( 0, 0, 0 );
		p.grounded = true;
		p.breath = p.breathMax;
		p.outOfAir = false;
		p.breathHide = 0;
		if ( this.rod.equipped ) {

			this.cancelLine( true );
			this.rod.equip( false );

		}

		const bill = 20;
		if ( this.state.money >= bill ) {

			this.state.spend( bill );
			this.toast( `You wake up in bed · hospital bill $${ bill }`, 4200 );

		} else {

			const taken = this.state.money;
			this.state.money = 0;
			this.state.save();
			this.state.emit();
			this.toast( taken > 0
				? `You wake up in bed · bill $${ taken } — you couldn't cover the $${ bill }`
				: `You wake up in bed · the $${ bill } bill wiped you out`, 4200 );

		}

	}

	// ---- bites
	habitat() {

		return this.habitatAtPoint( this.rod.bobber.x, this.rod.bobber.z, this.rod.depth );

	}

	habitatAtPoint( x, z, depth ) {

		const b = { x, z };
		const reef = WORLD.reef;
		const reefDist = Math.hypot( b.x - reef.center.x, b.z - reef.center.z ) - reef.radius;
		const P = this._pier;
		const rect = ( x0, x1, z0, z1 ) => Math.hypot( Math.max( x0 - b.x, 0, b.x - x1 ), Math.max( z0 - b.z, 0, b.z - z1 ) );
		const walk = rect( P.x - P.width / 2, P.x + P.width / 2, P.zStart, P.zEnd );
		const head = rect( P.x - P.headWidth / 2, P.x + P.headWidth / 2, P.zEnd - P.headDepth, P.zEnd );
		return habitatAt( { depth, reefDist, pierDist: Math.min( walk, head ) } );

	}

	get hour() {

		return this.app.settings.timeOfDay;

	}

	onBobberLanded( where ) {

		if ( where !== 'water' ) {

			this.toast( 'Landed on the sand', 1400 );
			return;

		}

		// a pack of fresh bait from the bakery makes the wait noticeably shorter
		let delay = biteDelay( this.habitat(), this.hour );
		if ( Number.isFinite( delay ) && this.state.bait > 0 ) {

			this.state.bait --;
			this.state.save();
			delay *= 0.55;

		}
		this.bite = { phase: 'wait', t: delay };

	}

	updateBite( dt ) {

		const rod = this.rod;
		const b = this.bite;
		if ( ! b ) return;
		b.t -= dt;
		// bobber motion for the cues
		if ( b.phase === 'nibble' ) rod.dip = Math.max( 0, Math.sin( Math.min( 1, ( b.pulse || 0 ) ) * Math.PI ) * 0.45 );
		else if ( b.phase === 'take' ) rod.dip += ( 1.4 - rod.dip ) * ( 1 - Math.exp( - dt * 14 ) );
		else rod.dip = Math.max( 0, rod.dip - dt * 3 );
		if ( b.phase === 'nibble' ) b.pulse = ( b.pulse || 0 ) + dt * 3.2;

		if ( b.t > 0 ) return;
		if ( b.phase === 'wait' ) {

			const h = this.habitat();
			const species = pickSpecies( h, this.hour );
			if ( ! species ) {

				b.t = 8;
				return;

			}

			b.species = species;
			b.kg = rollWeight( species );
			b.phase = 'nibble';
			b.nibbles = 1 + Math.floor( Math.random() * 3 );
			b.t = 0.7 + Math.random() * 0.8;
			b.pulse = 0;

		} else if ( b.phase === 'nibble' ) {

			b.nibbles --;
			b.pulse = 0;
			if ( b.nibbles > 0 ) b.t = 0.6 + Math.random() * 1.0;
			else {

				b.phase = 'take';
				// big, strong fish give a (slightly) shorter window
				b.t = 2.4 - FISH[ b.species ].fight * 0.5;
				if ( this.app.audio && this.app.audio.fishSplash ) this.app.audio.fishSplash( rod.bobber, 0.35 );

			}

		} else if ( b.phase === 'take' ) {

			this.toast( 'It took the bait and ran', 1800 );
			this.bite = { phase: 'wait', t: biteDelay( this.habitat(), this.hour ) };

		}

	}

	strike() {

		const b = this.bite;
		if ( ! b || b.phase === 'wait' || b.phase === 'nibble' ) {

			// too early: a nibbling fish isn't hooked yet; it keeps nibbling (a hint, no penalty)
			if ( b && b.phase === 'nibble' ) this.toast( 'Not yet · wait for it to pull under', 1500 );
			return;

		}

		const g = this.state.stats;
		this.fight = new CatchMinigame( { species: b.species, kg: b.kg, lineKg: g.lineKg, reelSpeed: g.reelSpeed, distance: Math.max( 3, this.rod.lineOut ) } );
		const reef = WORLD.reef;
		this._fightFromReef = Math.hypot( this.rod.bobber.x - reef.center.x, this.rod.bobber.z - reef.center.z ) <= reef.radius;
		// the strongest water type under the bobber: shallows / reef / pier / bay / deep
		const h = this.habitat();
		this._fightZone = Object.keys( h ).reduce( ( a, k ) => ( h[ k ] > h[ a ] ? k : a ), Object.keys( h )[ 0 ] );
		this.bite = null;
		this.rod.hook();
		// the hooked fish bolts and its school scatters — neighbouring fish don't wait around
		this.app.reef?.fish?.scareAt( this.rod.bobber.x, this.rod.bobber.z, 12 );
		this.toast( 'Fish on!', 1200 );

	}

	updateFight( dt, reeling ) {

		const f = this.fight;
		const st = f.update( dt, reeling );
		// the fish thrashes at the surface as each run starts
		const au = this.app.audio;
		if ( f.surge > 0.6 && ! f._splashed && au && au.fishSplash ) au.fishSplash( this.rod.bobber, 0.3 + 0.5 * Math.min( 1, f.kg / 8 ) );
		f._splashed = f.surge > 0.6 ? true : f.surge < 0.3 ? false : f._splashed;
		if ( st === 'fighting' ) return;
		this.fight = null;
		this.rod.dip = 0;
		const name = FISH[ f.species ].name;
		if ( st === 'caught' ) {

			const entry = this.state.addFish( f.species, f.kg, this.hour );
			const info = this.state.lastCatch;
			// the side quests see every catch, kept or released (the log counts both)
			if ( this.quests ) this.quests.onFishCaught( info, { reef: this._fightFromReef, fishId: entry ? entry.id : null, zone: this._fightZone, hour: this.hour } );
			if ( entry && this.guide ) this.guide.onFishCaught( info, { reef: this._fightFromReef, fishId: entry.id } );
			const fightReef = this._fightFromReef;
			this._fightFromReef = false;
			if ( au && au.fishSplash ) au.fishSplash( this.rod.bobber, 0.8 );
			if ( au && au.fishFlop ) au.fishFlop();
			// the catch card (with a HUD) while the fish hangs on the line; a toast otherwise
			if ( this.hud ) this.landing = { species: f.species, kg: f.kg, card: info, cardT: 0 };
			else {

				if ( entry ) this.toast( `${ info.record ? 'New record! ' : '' }${ name } · ${ entry.kg.toFixed( 2 ) } kg · $${ entry.value }`, 3600 );
				else this.toast( `${ name } · ${ f.kg.toFixed( 1 ) } kg · no room in the ${ this.state.upgrades.hold > 0 ? 'hold' : 'cooler' }, let it go`, 3600 );
				this.landing = { species: f.species, kg: f.kg };

			}

			const bb = this.rod.bobber;
			this.app.reef?.fish?.scareAt( bb.x, bb.z, 14 );
			this.app.net?.sendEvent( { k: 'catch', name, kg: f.kg, sp: f.species, zn: this._fightZone, hr: this.hour, rf: fightReef ? 1 : 0, kp: entry ? 1 : 0, p: bb ? [ bb.x, bb.y, bb.z ] : null } );
			this.rod.land();

		} else if ( st === 'snapped' ) {

			this._fightFromReef = false;
			this.toast( 'Snap! The line broke', 2400 );
			if ( au && au.lineSnap ) au.lineSnap();
			this.rod.setState( 'idle' );

		} else {

			this._fightFromReef = false;
			this.toast( 'It threw the hook', 2000 );
			this.rod.endFight();

		}

	}

	// the catch card is dismissed: grab the fish and pull it down into the backpack
	// (the rod plays its 'stowing' swing while the fish follows the line)
	stowCatch() {

		const L = this.landing;
		if ( ! L ) return;
		if ( this.hud && this.hud.catchOpen ) this.hud.hideCatch();
		if ( this.rod.state === 'landing' ) this.rod.stow();
		L.stowing = true;

	}

	// the landed fish goes in the cooler: card, fish and line away
	endLanding() {

		this.landing = null;
		this.display.hide();
		if ( this.hud && this.hud.catchOpen ) this.hud.hideCatch();
		if ( this.rod.state === 'landing' || this.rod.state === 'stowing' ) this.rod.setState( 'idle' );

	}

	// line in at once (mode change)
	cancelLine( silent = false ) {

		if ( this.fight && ! silent ) this.toast( 'Lost it', 1400 );
		this.fight = null;
		this.bite = null;
		if ( this.rod.state !== 'stowed' ) this.rod.setState( this.rod.equipped ? 'idle' : 'stowed' );

	}

}
