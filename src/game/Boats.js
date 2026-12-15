// The boat tiers sold at the secret chandlery behind the village (game/BoatShop.js).
//
// Every tier drives the same rigid-body boat (world/BoatModel + player/BoatController):
// `speedMul` scales the engine's thrust and pitch speed in Game.applyGear, `holdMul`
// scales the fish hold and `fuelMul` the tank, so a bigger boat really does go faster,
// carries more and drinks more diesel. `quality` is the shop's sticker grade.
//
// tier 1 is the first boat a player can own (the old wooden hull), tier 2 is the
// island's own lobster boat and tier 3 the big seagoing trawler — never a ferry.

export const BOATS = [
	{
		id: 'kayu',
		tier: 1,
		name: 'Perahu Kayu Tua',
		price: 900,
		quality: 'Lapuk',
		stars: 1,
		scale: 0.78, // hull scale: smaller, lighter, slower old wooden boat
		speed: 9, // km/h at full throttle, the number the shop shows
		speedMul: 0.5,
		holdMul: 0.55,
		fuelMul: 0.7,
		blurb: 'A tired old wooden hull somebody abandoned at the back of the cove. Slow, twitchy and it leaks a little — but it floats, and it is yours.',
	},
	{
		id: 'pancing',
		tier: 2,
		name: 'Kapal Pancing',
		price: 5200,
		quality: 'Baik',
		stars: 2,
		scale: 1,
		speed: 17,
		speedMul: 1,
		holdMul: 1,
		fuelMul: 1,
		blurb: 'The island\'s own Downeast lobster boat: wheelhouse, warm diesel and a deck you can work. The boat every Tidewater skipper learns on.',
	},
	{
		id: 'penangkap',
		tier: 3,
		name: 'Kapal Penangkap Besar',
		price: 18500,
		quality: 'Sangat Baik',
		stars: 3,
		scale: 1.26, // longer, heavier seagoing hull
		speed: 26,
		speedMul: 1.55,
		holdMul: 1.8,
		fuelMul: 1.7,
		blurb: 'A deep-water trawler: long, heavy and built to sit through a blow offshore. Big enough to run to the outer islands and back in a day.',
	},
];

export const BOAT_BY_ID = Object.fromEntries( BOATS.map( ( b ) => [ b.id, b ] ) );

export function boatOf( id ) {

	return BOAT_BY_ID[ id ] || null;

}

// 0 = no boat yet, otherwise the tier of the boat currently at the dock
export function boatTierOf( id ) {

	return ( BOAT_BY_ID[ id ] || {} ).tier || 0;

}

export function ownedBoats( state ) {

	return Array.isArray( state.boatsOwned ) ? state.boatsOwned : [];

}

// hold multiplier of the hull at the dock (no boat yet = the starter capacity)
export function boatHoldMul( id ) {

	return ( BOAT_BY_ID[ id ] || {} ).holdMul || 1;

}

// fuel multiplier of the hull at the dock (no boat yet = the starter tank)
export function boatFuelMul( id ) {

	return ( BOAT_BY_ID[ id ] || {} ).fuelMul || 1;

}

// thrust / pitch multiplier of the hull at the dock (no boat yet = the starter engine)
export function boatSpeedMul( id ) {

	return ( BOAT_BY_ID[ id ] || {} ).speedMul || 1;

}

// hull scale of the boat at the dock (visual + rigid-body scaling in BoatController)
export function boatScale( id ) {

	return ( BOAT_BY_ID[ id ] || {} ).scale || 1;

}

// the next hull on the ladder the player can upgrade to (null when already at the top)
export function nextBoat( state ) {

	const owned = ownedBoats( state );
	return BOATS.find( ( b ) => ! owned.includes( b.id ) ) || null;

}

// the boat the dock shows right now: the last one bought, else the cheapest owned,
// else nothing (a first-time player has no boat until they buy one)
export function currentBoat( state ) {

	if ( state.boat && BOAT_BY_ID[ state.boat ] ) return BOAT_BY_ID[ state.boat ];
	const owned = ownedBoats( state );
	return owned.length ? BOAT_BY_ID[ owned[ owned.length - 1 ] ] : null;

}
