import { FISH, ITEMS, fishValue, fishLengthCm } from './FishTable.js';
import { defaultUpgrades, gearStats, nextLevel, UPGRADES, FUEL_PRICE } from './Gear.js';
import { repTier as repTierOf } from './Trading.js';
import { BOATS, boatHoldMul, boatSpeedMul, boatFuelMul, boatOf, boatTierOf } from './Boats.js';
import { scopedKey, pinRoomScope } from '../core/saveScope.js';

const SAVE_KEY = 'tidewater.save.v1';
const saveKey = () => scopedKey( SAVE_KEY );

// Everything the player owns: wallet, the fish in the cooler / hold, the fish log and the gear
// levels. Saved to localStorage (per browser) after every change; storage can be missing or throw
// (private windows, blocked site data), so every access is guarded and the game runs without it.
export class GameState {

	constructor( storage = safeStorage() ) {

		// freeze the save scope for this session: progress stays under the room key
		// (or the solo key) it started with, even if the room is left mid-session
		pinRoomScope();
		this.storage = storage;
		this.money = 0;
		this.inventory = []; // { id, species, kg, cm, value, caughtAt (game hours), record }
		this.log = {}; // species -> { count, bestKg, bestCm }
		// the last addFish: { species, kg, cm, value, newSpecies, record, prevBestKg, prevBestCm, kept } (the catch card)
		this.lastCatch = null;
		this.upgrades = defaultUpgrades();
		this.fuel = null; // litres left (null = full tank)
		this.bait = 0; // fresh-bait packs from the bakery: each cast with bait bites sooner
		this.day = 1; // which day of the trip: sleeping until morning advances it (the lungs grow)
		// survival: hunger / thirst drain with the game clock (0..100), fatigue builds with
		// sprinting and work and slows you down; both recover with food, water and rest
		this.needs = { hunger: 100, thirst: 100 };
		this.fatigue = 0;
		// persistent world objects the player changed: the lit campfire, built houses,
		// felled trees and picked-clean rocks (indices into the deterministic scatters)
		this.world = { campfireLit: false, buildings: [], felled: [], rocks: [] };
		// per-vendor reputation points (Trading.js): trades raise them, insults lower
		// them; the tier sets the haggle ceiling and the regular's discount
		this.rep = {};
		// boats: `boat` is the id of the hull at the dock (null until the first one is bought),
		// `boatsOwned` every hull ever bought (see game/Boats.js)
		this.boat = null;
		this.boatsOwned = [];
		this._nextId = 1;
		this.listeners = new Set();
		this.onSave = null; // ( state ) called after a successful write, for the "progress saved" toast

	}

	get stats() {

		const s = gearStats( this.upgrades );
		// the hull at the dock scales the boat's legs: a bigger boat is faster but
		// thirstier; with no boat yet the starter figures stand
		s.speedMul = ( s.speedMul ?? 1 ) * boatSpeedMul( this.boat );
		s.fuelL = ( s.fuelL ?? 40 ) * boatFuelMul( this.boat );
		return s;

	}

	// the boat tier moored at the dock right now (0 = none bought yet)
	get boatTier() {

		return boatTierOf( this.boat );

	}

	// buy a hull at the secret chandlery: takes it to the dock (the old one is
	// traded in). Returns the boat def, or null when owned / unaffordable.
	buyBoat( id, discount = 0 ) {

		const b = boatOf( id );
		if ( ! b || this.boatsOwned.includes( id ) ) return null;
		// hulls must be bought in order: the old boat before the fishing boat, etc.
		const cheapestUnowned = BOATS.find( ( x ) => ! this.boatsOwned.includes( x.id ) );
		if ( cheapestUnowned && cheapestUnowned.id !== id ) return null;
		const cost = Math.max( 1, Math.round( b.price * ( 1 - discount ) ) );
		if ( cost > this.money ) return null;
		this.money -= cost;
		this.boatsOwned.push( id );
		this.boat = id;
		this.fuel = null; // the new hull's tank comes full
		this.save();
		this.emit();
		return b;

	}

	get holdKg() {

		let kg = 0;
		for ( const f of this.inventory ) kg += f.kg * ( f.count || 1 );
		return kg;

	}

	get holdValue() {

		let v = 0;
		for ( const f of this.inventory ) v += f.value * ( f.count || 1 );
		return v;

	}

	// cooler / hold capacity for the hull currently at the dock (a bigger boat carries more)
	get holdCapKg() {

		return this.stats.holdKg * boatHoldMul( this.boat );

	}

	// real fish in the pack (sea finds and goods share the inventory but are not fish)
	get fishHeld() {

		let n = 0;
		for ( const f of this.inventory ) if ( FISH[ f.species ] ) n += f.count || 1;
		return n;

	}

	// room in the cooler / hold for a fish of `kg`?
	fits( kg ) {

		return this.holdKg + kg <= this.holdCapKg + 1e-6;

	}

	// store a caught fish; returns the entry, or null when the hold is full (it is logged either way).
	// A record beats an earlier catch of the species; the first one of a species is a new species.
	addFish( species, kg, timeOfDay = 12 ) {

		kg = Math.round( kg * 100 ) / 100;
		const cm = Math.round( fishLengthCm( species, kg ) );
		const logEntry = this.log[ species ] || ( this.log[ species ] = { count: 0, bestKg: 0 } );
		const newSpecies = logEntry.count === 0;
		const prevBestKg = logEntry.bestKg, prevBestCm = logEntry.bestCm ?? ( prevBestKg > 0 ? Math.round( fishLengthCm( species, prevBestKg ) ) : 0 );
		const record = ! newSpecies && kg > prevBestKg;
		logEntry.count ++;
		if ( kg > prevBestKg ) {

			logEntry.bestKg = kg;
			logEntry.bestCm = cm;

		}

		const value = fishValue( species, kg );
		const kept = this.fits( kg );
		this.lastCatch = { species, kg, cm, value, newSpecies, record, prevBestKg, prevBestCm, kept };
		if ( ! kept ) {

			this.save();
			this.emit();
			return null;

		}

		const f = { id: this._nextId ++, species, kg, cm, value, caughtAt: timeOfDay, record };
		this.inventory.push( f );
		this.save();
		this.emit();
		return f;

	}

	// a seabed find (coral, shell, sea glass…): fixed price, no fish log / catch card
	addFind( itemId, timeOfDay = 12 ) {

		const it = ITEMS[ itemId ];
		if ( ! it || ! this.fits( it.kg ) ) return null;
		const f = { id: this._nextId ++, species: itemId, kind: 'item', kg: it.kg, cm: null, value: it.value, caughtAt: timeOfDay };
		this.inventory.push( f );
		this.save();
		this.emit();
		return f;

	}

	// a bought / gathered good (water bottle, bread, driftwood…): stacks onto an existing
	// stack of the same item (count, up to 20) instead of flooding the backpack with rows
	addItem( itemId, n = 1, timeOfDay = 12 ) {

		const it = ITEMS[ itemId ];
		if ( ! it || ! Number.isFinite( n ) || n <= 0 ) return null;
		n = Math.floor( n );
		for ( const f of this.inventory ) {

			if ( f.species === itemId && f.kind === 'item' && ! f.record && ( f.count || 1 ) < 20 ) {

				const add = Math.min( n, 20 - ( f.count || 1 ) );
				f.count = ( f.count || 1 ) + add;
				this.save();
				this.emit();
				return f;

			}

		}
		if ( ! this.fits( it.kg * n ) ) return null;
		const f = { id: this._nextId ++, species: itemId, kind: 'item', kg: it.kg, cm: null, value: it.value, caughtAt: timeOfDay, count: Math.min( n, 20 ) };
		this.inventory.push( f );
		this.save();
		this.emit();
		return f;

	}

	// how many of an item the backpack holds (stacks counted)
	countOf( itemId ) {

		let n = 0;
		for ( const f of this.inventory ) if ( f.species === itemId ) n += f.count || 1;
		return n;

	}

	// take n of an item out of the backpack; returns how many were actually removed
	removeItems( itemId, n = 1 ) {

		let left = n, removed = 0;
		for ( const f of [ ...this.inventory ] ) {

			if ( f.species !== itemId || removed >= n ) continue;
			const c = f.count || 1;
			const take = Math.min( c, n - removed );
			removed += take;
			if ( take >= c ) this.inventory = this.inventory.filter( ( x ) => x !== f );
			else f.count = c - take;

		}
		if ( removed ) {

			this.save();
			this.emit();

		}
		return removed;

	}

	// eat / drink one entry from the backpack. Returns 'ok' | 'boil' | 'inedible'.
	// Fish are edible raw (a meal, not a feast); seawater must be boiled first.
	consume( id ) {

		const f = this.inventory.find( ( x ) => x.id === id );
		if ( ! f ) return 'missing';
		const it = ITEMS[ f.species ];
		const c = f.count || 1;
		if ( it && it.drink ) {

			this.needs.thirst = Math.min( 100, this.needs.thirst + it.drink );
			if ( c > 1 ) f.count = c - 1; else this.inventory = this.inventory.filter( ( x ) => x !== f );
			this.save();
			this.emit();
			return 'ok';

		}
		if ( it && f.species === 'brackish' ) return 'boil';
		const food = it ? ( it.food || 0 ) : ( FISH[ f.species ] ? 22 + f.kg * 5 : 0 );
		if ( ! food ) return 'inedible';
		this.needs.hunger = Math.min( 100, this.needs.hunger + food );
		if ( FISH[ f.species ] ) this.needs.thirst = Math.max( 0, this.needs.thirst - 4 ); // salty fish
		if ( c > 1 ) f.count = c - 1; else this.inventory = this.inventory.filter( ( x ) => x !== f );
		this.save();
		this.emit();
		return 'ok';

	}

	// hunger / thirst drain per game-hour; called from Game.update with the clock delta
	tickNeeds( hours ) {

		if ( hours <= 0 ) return;
		this.needs.hunger = Math.max( 0, this.needs.hunger - hours * 3.4 );
		this.needs.thirst = Math.max( 0, this.needs.thirst - hours * 4.6 );

	}

	// reputation with one vendor (keyed by the vendor's name): points, tier, adjust
	repPoints( key ) {

		return this.rep[ key ] || 0;

	}

	repTier( key ) {

		return repTierOf( this.repPoints( key ) );

	}

	addRep( key, d ) {

		if ( ! key || ! Number.isFinite( d ) || ! d ) return;
		this.rep[ key ] = Math.max( 0, ( this.rep[ key ] || 0 ) + d );
		this.save();
		this.emit();

	}

	// sell the given fish ids (all when omitted); returns the money made.
	// priceOf( entry ) overrides an entry's price — the fish buyer's haggled offers
	sell( ids = null, priceOf = null ) {

		const keep = [], sold = [];
		for ( const f of this.inventory ) ( ids === null || ids.includes( f.id ) ? sold : keep ).push( f );
		let total = 0;
		for ( const f of sold ) total += priceOf ? priceOf( f ) : f.value * ( f.count || 1 );
		this.inventory = keep;
		this.money += total;
		this.save();
		this.emit();
		return { total, count: sold.length };

	}

	release( id ) {

		this.inventory = this.inventory.filter( ( f ) => f.id !== id );
		this.save();
		this.emit();

	}

	// spend money (upgrade shop); false when it can't be afforded
	spend( amount ) {

		if ( amount > this.money ) return false;
		this.money -= amount;
		this.save();
		this.emit();
		return true;

	}

	// quest rewards and other income; ignores nonsense amounts
	earn( amount ) {

		if ( ! Number.isFinite( amount ) || amount <= 0 ) return;
		this.money += Math.round( amount );
		this.save();
		this.emit();

	}

	// buy the next level of an upgrade track; returns the new level entry or null.
	// discount (0..1) is the vendor's regular discount on the sticker price
	buy( key, discount = 0 ) {

		if ( ! UPGRADES[ key ] ) return null;
		const next = nextLevel( this.upgrades, key );
		if ( ! next ) return null;
		const cost = Math.max( 1, Math.round( next.cost * ( 1 - discount ) ) );
		if ( cost > this.money ) return null;
		this.money -= cost;
		this.upgrades[ key ] = next.index;
		if ( key === 'fuel' ) this.fuel = null; // a new tank comes full
		this.save();
		this.emit();
		return next;

	}

	// fresh bait from the bakery: one pack per cast, bites come noticeably sooner
	buyBait( price = 8 ) {

		if ( this.money < price ) return false;
		this.money -= price;
		this.bait ++;
		this.save();
		this.emit();
		return true;

	}

	get fuelL() {

		return this.fuel === null ? this.stats.fuelL : Math.min( this.fuel, this.stats.fuelL );

	}

	// burn litres (no save: that happens when the boat stops or at the next sale / purchase)
	burn( litres ) {

		this.fuel = Math.max( 0, this.fuelL - litres );
		return this.fuel;

	}

	refuelCost() {

		return Math.ceil( ( this.stats.fuelL - this.fuelL ) * FUEL_PRICE );

	}

	// fill up as far as the money goes; returns litres bought.
	// discount (0..1) is the vendor's regular discount on the per-litre price
	refuel( discount = 0 ) {

		const missing = this.stats.fuelL - this.fuelL;
		const perL = FUEL_PRICE * ( 1 - discount );
		const litres = Math.min( missing, Math.floor( this.money / perL ) );
		if ( litres <= 0 ) return 0;
		this.money -= Math.ceil( litres * perL );
		this.fuel = this.fuelL + litres;
		if ( this.fuel >= this.stats.fuelL - 1e-3 ) this.fuel = null;
		this.save();
		this.emit();
		return litres;

	}

	onChange( fn ) {

		this.listeners.add( fn );
		return () => this.listeners.delete( fn );

	}

	emit() {

		for ( const fn of this.listeners ) fn( this );

	}

	toJSON() {

		return { v: 1, money: this.money, inventory: this.inventory, log: this.log, upgrades: this.upgrades, fuel: this.fuel, bait: this.bait, day: this.day, needs: this.needs, fatigue: this.fatigue, world: this.world, rep: this.rep, boat: this.boat, boatsOwned: this.boatsOwned, nextId: this._nextId };

	}

	fromJSON( d ) {

		if ( ! d || d.v !== 1 ) return false;
		this.money = Number.isFinite( d.money ) ? d.money : 0;
		this.inventory = Array.isArray( d.inventory ) ? d.inventory.filter( ( f ) => f && ( FISH[ f.species ] || ITEMS[ f.species ] ) && Number.isFinite( f.kg ) ) : [];
		// saves from before lengths were recorded (sea finds have no length)
		for ( const f of this.inventory ) if ( FISH[ f.species ] && ! Number.isFinite( f.cm ) ) f.cm = Math.round( fishLengthCm( f.species, f.kg ) );
		this.log = d.log && typeof d.log === 'object' ? d.log : {};
		for ( const [ k, v ] of Object.entries( this.log ) ) if ( FISH[ k ] && v && v.bestKg > 0 && ! Number.isFinite( v.bestCm ) ) v.bestCm = Math.round( fishLengthCm( k, v.bestKg ) );
		this.upgrades = { ...defaultUpgrades(), ...( d.upgrades || {} ) };
		this.fuel = Number.isFinite( d.fuel ) ? d.fuel : null;
		this.bait = Number.isFinite( d.bait ) ? Math.max( 0, Math.floor( d.bait ) ) : 0;
		this.day = Number.isFinite( d.day ) && d.day >= 1 ? Math.floor( d.day ) : 1;
		if ( d.needs && typeof d.needs === 'object' ) {

			this.needs.hunger = Number.isFinite( d.needs.hunger ) ? Math.min( 100, Math.max( 0, d.needs.hunger ) ) : 100;
			this.needs.thirst = Number.isFinite( d.needs.thirst ) ? Math.min( 100, Math.max( 0, d.needs.thirst ) ) : 100;

		}
		this.fatigue = Number.isFinite( d.fatigue ) ? Math.min( 100, Math.max( 0, d.fatigue ) ) : 0;
		if ( d.world && typeof d.world === 'object' ) {

			this.world.campfireLit = !! d.world.campfireLit;
			this.world.buildings = Array.isArray( d.world.buildings ) ? d.world.buildings : [];
			this.world.felled = Array.isArray( d.world.felled ) ? d.world.felled : [];
			this.world.rocks = Array.isArray( d.world.rocks ) ? d.world.rocks : [];

		}
		this.rep = {};
		if ( d.rep && typeof d.rep === 'object' ) {

			for ( const [ k, v ] of Object.entries( d.rep ) ) if ( typeof k === 'string' && Number.isFinite( v ) && v > 0 ) this.rep[ k ] = Math.floor( v );

		}
		// saves written before the boat shop have no boat fields at all: those
		// players already sailed the island's lobster boat, so they keep it
		const legacyBoat = d.boat === undefined && d.boatsOwned === undefined;
		this.boat = legacyBoat ? 'pancing' : ( typeof d.boat === 'string' && d.boat ? d.boat : null );
		this.boatsOwned = legacyBoat ? [ 'pancing' ]
			: ( Array.isArray( d.boatsOwned ) ? d.boatsOwned.filter( ( id ) => typeof id === 'string' && id ) : ( this.boat ? [ this.boat ] : [] ) );
		this._nextId = Math.max( d.nextId | 0, ...this.inventory.map( ( f ) => f.id + 1 ), 1 );
		return true;

	}

	save() {

		if ( ! this.storage ) return;
		try {

			this.storage.setItem( saveKey(), JSON.stringify( this.toJSON() ) );
			if ( this.onSave ) this.onSave( this );

		} catch ( e ) { /* storage full or blocked: keep playing */ }

	}

	load() {

		if ( ! this.storage ) return false;
		try {

			const raw = this.storage.getItem( saveKey() );
			return raw ? this.fromJSON( JSON.parse( raw ) ) : false;

		} catch ( e ) {

			return false;

		}

	}

	reset() {

		this.money = 0;
		this.inventory = [];
		this.log = {};
		this.upgrades = defaultUpgrades();
		this.fuel = null;
		this.bait = 0;
		this.day = 1;
		this.needs = { hunger: 100, thirst: 100 };
		this.fatigue = 0;
		this.world = { campfireLit: false, buildings: [], felled: [], rocks: [] };
		this.rep = {};
		this.boat = null;
		this.boatsOwned = [];
		this.save();
		this.emit();

	}

}

function safeStorage() {

	try {

		return typeof localStorage !== 'undefined' ? localStorage : null;

	} catch ( e ) {

		return null;

	}

}
