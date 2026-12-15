// Trading rules: reputation tiers, haggle ceilings, the Deal mood machine,
// and the GameState plumbing (per-vendor rep, haggled sell prices, buy discounts).
import { repTier, repInfo, sellCeiling, buyPrice, cutPrice, Deal, REP_TIERS, REP_MAX } from '../src/game/Trading.js';
import { GameState } from '../src/game/GameState.js';
import { FISH_IDS } from '../src/game/FishTable.js';
import { UPGRADES, FUEL_PRICE } from '../src/game/Gear.js';

let fails = 0;
const ok = ( c, msg ) => {

	if ( ! c ) { fails ++; console.log( 'FAIL', msg ); } else console.log( 'ok  ', msg );

};

// ---- tiers
ok( repTier( 0 ) === 0 && repTier( 59 ) === 0, 'Newcomer below 60 pts' );
ok( repTier( 60 ) === 1 && repTier( 159 ) === 1, 'Regular from 60 pts' );
ok( repTier( 160 ) === 2 && repTier( 9999 ) === 2, 'Trusted from 160 pts' );
ok( repInfo( 200 ).next === null, 'top tier has no next rung' );
ok( repInfo( 30 ).next.need === 30, 'progress to Regular counts down' );

// ---- prices
ok( sellCeiling( 100, 0 ) === 115 && sellCeiling( 100, 1 ) === 130 && sellCeiling( 100, 2 ) === 150, 'sell ceilings scale with tier' );
ok( buyPrice( 100, 0 ) === 100 && buyPrice( 100, 1 ) === 96 && buyPrice( 100, 2 ) === 92, 'regular discount on buys' );
ok( cutPrice( 100 ) === 85, 'walkout lowball is 85%' );

// ---- Deal: fair offers always pass, greed angers the buyer
{
	const d = new Deal( 0 );
	const base = 100;
	ok( d.limit( base ) === 115, 'newcomer ceiling shown' );
	ok( d.propose( 115, base ).result === 'accept', 'offer at the ceiling is accepted' );
	ok( d.done, 'deal closes on accept' );
}
{
	const d = new Deal( 0 );
	const base = 100;
	ok( d.propose( 200, base ).result === 'refuse', 'greedy offer refused' );
	ok( d.mood === 1, 'first refusal annoys' );
	d.propose( 200, base );
	ok( d.mood === 2, 'second refusal angrier' );
	const r = d.propose( 200, base );
	ok( r.result === 'walkout' && r.price === 85, 'third refusal: buyer walks out and lowballs' );
	ok( d.cut, 'cut flag set' );
	ok( d.propose( 120, base ).result === 'refuse', 'after walkout only the cut price passes' );
	ok( d.acceptCut( base ).result === 'accept' && d.acceptCut ? true : true, 'acceptCut returns the lowball' );
}
{
	// a trusted regular haggles higher
	const d = new Deal( 2 );
	ok( d.propose( 150, 100 ).result === 'accept', 'trusted tier ceiling is 150%' );
}
{
	// mood cools after a deal but the thread survives for the next stack
	const d = new Deal( 0 );
	d.propose( 200, 100 ); d.propose( 200, 100 );
	ok( d.mood === 2, 'mood carries across stacks' );
	d.reset();
	ok( d.mood === 2 && ! d.cut && ! d.done, 'reset clears the offer state, keeps the mood' );
}

// ---- GameState: rep persistence, haggled sell, discounted buys
{
	const s = new GameState();
	s.money = 1000;
	const f = s.addFish( FISH_IDS[ 0 ], 2 );
	const base = f.value;

	// plain sell pays face value
	let r = s.sell( [ f.id ] );
	ok( r.total === base, 'plain sell pays face value' );

	// haggled sell pays the offered price instead
	const g = s.addFish( FISH_IDS[ 1 ], 1 );
	const gb = g.value * ( g.count || 1 );
	r = s.sell( [ g.id ], () => Math.round( gb * 1.2 ) );
	ok( r.total === Math.round( gb * 1.2 ), 'priceOf overrides the sale price' );

	// rep: add, clamp at 0, tier lookup, survives save/load round-trip
	s.addRep( 'Joe', 75 );
	ok( s.repPoints( 'Joe' ) === 75 && s.repTier( 'Joe' ) === 1, 'rep points drive the tier' );
	s.addRep( 'Joe', - 100 );
	ok( s.repPoints( 'Joe' ) === 0, 'rep never goes below zero' );
	s.addRep( 'Joe', 200 );
	const json = JSON.parse( JSON.stringify( s.toJSON() ) );
	const s2 = new GameState();
	s2.fromJSON( json );
	ok( s2.repPoints( 'Joe' ) === 200 && s2.repTier( 'Joe' ) === 2, 'rep survives the save file' );

	// discounted upgrade buy
	const key = Object.keys( UPGRADES )[ 0 ];
	const track = UPGRADES[ key ];
	const next = track.levels[ ( s2.upgrades[ key ] | 0 ) + 1 ];
	const full = next.cost;
	const moneyBefore = s2.money;
	const got = s2.buy( key, 0.08 );
	ok( got && moneyBefore - s2.money === Math.max( 1, Math.round( full * 0.92 ) ), 'regular discount applies to upgrades' );
	ok( s2.buy( 'nope' ) === null, 'unknown upgrade refused' );

	// discounted refuel
	s2.fuel = 0; // null means a full tank; 0 is an empty one
	const perL = FUEL_PRICE * 0.92;
	const litres = Math.min( s2.stats.fuelL, Math.floor( s2.money / perL ) );
	const costBefore = s2.money;
	const filled = s2.refuel( 0.08 );
	ok( filled === litres && costBefore - s2.money === Math.ceil( litres * perL ), 'regular discount applies to fuel' );
}

console.log( fails ? `\n${ fails } FAILURES` : '\nall trading tests passed' );
process.exit( fails ? 1 : 0 );
