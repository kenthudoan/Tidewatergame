// Plain-node tests of the post-story side quests (no GPU): gating, cards, progress and rewards.
import { SideQuests, QUESTS } from '../src/game/SideQuests.js';
import { GameState } from '../src/game/GameState.js';
import { STORY_STAGE } from '../src/game/StoryMission.js';

let fails = 0;
const ok = ( c, msg ) => {

	if ( ! c ) { fails ++; console.log( 'FAIL', msg ); } else console.log( 'ok  ', msg );

};

const mem = new Map();
const storage = { getItem: ( k ) => mem.get( k ) ?? null, setItem: ( k, v ) => mem.set( k, v ) };
const state = new GameState( storage );
const toasts = [];
const game = {
	state,
	guide: { seen: { storyStage: STORY_STAGE.DELIVER_FIRST_CATCH } },
	toast: ( t ) => toasts.push( t ),
	app: null,
};

const sq = new SideQuests( game, storage );
game.quests = sq; // the real Game exposes itself so sq_done gates can see finished quests
const tick = ( n = 1 ) => {

	let c = null;
	for ( let i = 0; i < n; i ++ ) c = sq.update( 1 / 60 );
	return c;

};

// intro / complete cards are 9 s: 600 frames clears one and lands on the next state
const CARD_TICKS = 60 * 10;

// ---- the story gates everything
ok( sq.update( 1 / 60 ) === null, 'no side quests before the story is finished' );
sq.onFishCaught( { species: 'jack', kg: 6 }, { reef: false, zone: 'bay', hour: 12 } );
ok( ! sq.done.bigFish && state.money === 0, 'catches before the story is done are ignored' );

// ---- Sari's survival arc first: polled world state, no catches needed
// (fire, timber, stone, the cottage, the larder — all read GameState.world / inventory)
game.guide.seen.storyStage = STORY_STAGE.COMPLETE;
let card = sq.update( 1 / 60 );
ok( card && card.key === 'intro:firstFire', 'the first quest opens with an intro card' );
ok( sq.active === 'firstFire', 'the first quest is active' );
state.world.campfireLit = true;
ok( sq.update( 1 / 60 ).key === 'done:firstFire', 'lighting the campfire completes it' );
ok( state.money === 120, 'the fire reward is paid' );
ok( sq.update( 1 / 60 ).key === 'done:firstFire', 'the completion card shows' );

tick( CARD_TICKS );
ok( sq.active === 'timberStack', 'the timber quest starts' );
state.world.felled = [ 0, 1, 2, 3, 4 ];
ok( sq.update( 1 / 60 ).key === 'done:timberStack', 'five felled trees finish it' );

tick( CARD_TICKS );
ok( sq.active === 'stoneByStone', 'the stone quest starts' );
state.world.rocks = [ 0, 1, 2, 3 ];
ok( sq.update( 1 / 60 ).key === 'done:stoneByStone', 'four mined rocks finish it' );

// the cottage quest is live right away — its progress bar tracks the haul
tick( CARD_TICKS );
ok( sq.active === 'raiseWalls', 'the cottage quest starts' );
state.world.buildings = [ { stage: 2 } ];
ok( sq.update( 1 / 60 ).key === 'done:raiseWalls', 'a finished cottage completes it' );

tick( CARD_TICKS );
ok( sq.active === 'stockedLarder', 'the larder quest starts' );
state.addItem( 'bread', 4 );
ok( sq.update( 1 / 60 ).key === 'done:stockedLarder', 'four meals stocked finish it' );

// ---- quest: a big fish (event driven)
tick( CARD_TICKS );
ok( sq.active === 'bigFish', 'the fishing quests follow the survival arc' );

sq.onFishCaught( { species: 'grunt', kg: 0.8 }, { reef: false, zone: 'pier', hour: 12 } );
ok( sq.active === 'bigFish', 'a small fish does not finish the 8 kg quest' );
sq.onFishCaught( { species: 'jack', kg: 7 }, { reef: false, zone: 'bay', hour: 12 } );
ok( sq.active === 'bigFish', 'a 7 kg fish is still under the bar' );
sq.onFishCaught( { species: 'jack', kg: 9 }, { reef: false, zone: 'bay', hour: 12 } );
ok( sq.done.bigFish && sq.active === null, 'a 9 kg catch completes it' );
ok( state.money === 1120 + 350, 'the reward is paid' );
ok( toasts.some( ( t ) => t.includes( 'The 8 kg Challenge' ) ), 'and a toast announces it' );
ok( sq.update( 1 / 60 ).key === 'done:bigFish', 'the completion card shows' );

// ---- quest 2: eight species (a polled check, no catch hook needed)
tick( CARD_TICKS );
ok( sq.active === 'log6', 'the next quest starts once the card is gone' );
state.log = {};
for ( let i = 0; i < 8; i ++ ) state.log[ 's' + i ] = { count: 1, bestKg: 1 };
ok( sq.update( 1 / 60 ).key === 'done:log6', 'a log of eight species finishes it at once' );
ok( state.money === 1120 + 350 + 150, 'rewards stack' );

// ---- quest 3: four different species off the reef (progress kept in memory)
tick( CARD_TICKS );
ok( sq.active === 'reefMark', 'the reef quest starts' );
tick( CARD_TICKS );
sq.onFishCaught( { species: 'grunt', kg: 1 }, { reef: true, zone: 'reef', hour: 12 } );
sq.onFishCaught( { species: 'grunt', kg: 1 }, { reef: true, zone: 'reef', hour: 12 } );
ok( ! sq.done.reefMark, 'a repeated species does not count twice' );
sq.onFishCaught( { species: 'tang', kg: 0.3 }, { reef: false, zone: 'bay', hour: 12 } );
ok( ! sq.done.reefMark, 'a catch off the reef does not count' );
sq.onFishCaught( { species: 'tang', kg: 0.3 }, { reef: true, zone: 'reef', hour: 12 } );
sq.onFishCaught( { species: 'parrot', kg: 1 }, { reef: true, zone: 'reef', hour: 12 } );
ok( ! sq.done.reefMark, 'three reef species is still short of four' );
sq.onFishCaught( { species: 'angel', kg: 1 }, { reef: true, zone: 'reef', hour: 12 } );
ok( sq.done.reefMark, 'four different reef species finish it' );
ok( sq.mem.reefMark.length === 4, 'the species list is kept for the progress bar' );

// ---- quest 4: the whale (a flag this class tracks itself)
tick( CARD_TICKS );
ok( sq.active === 'whaleWatch', 'the whale quest starts' );
tick( CARD_TICKS );
game.app = { player: { position: {} }, whale: { brain: { breaches: 0, position: { distanceTo: () => 100 } } } };
tick( 1 ); // baseline
game.app.whale.brain.breaches = 1;
ok( sq.update( 1 / 60 ).key !== 'done:whaleWatch', 'one breach is not enough any more' );
game.app.whale.brain.breaches = 2;
ok( sq.update( 1 / 60 ).key === 'done:whaleWatch', 'a second breach within 250 m completes it' );
game.app = null;

// ---- quest 5: fourteen species
tick( CARD_TICKS );
ok( sq.active === 'log12', 'the most-of-the-log quest starts' );
state.log = {};
for ( let i = 0; i < 14; i ++ ) state.log[ 's' + i ] = { count: 1, bestKg: 1 };
ok( sq.update( 1 / 60 ).key === 'done:log12', 'fourteen species finish it' );

// ---- the gear-gated quests are skipped until they are ready, then hinted
tick( CARD_TICKS );
ok( sq.active === 'tarponNight', 'a quest gated on gear is skipped while it is unaffordable' );
tick( CARD_TICKS );
sq.onFishCaught( { species: 'tarpon', kg: 12 }, { reef: false, zone: 'pier', hour: 12 } );
ok( ! sq.done.tarponNight, 'a daytime tarpon does not count' );
sq.onFishCaught( { species: 'tarpon', kg: 15 }, { reef: false, zone: 'pier', hour: 22 } );
ok( ! sq.done.tarponNight, 'a small night tarpon is under twenty kilos' );
sq.onFishCaught( { species: 'tarpon', kg: 30 }, { reef: false, zone: 'pier', hour: 22 } );
ok( sq.done.tarponNight, 'a twenty-kilo tarpon after dark finishes it' );

// ---- quest 9: the whole log
tick( CARD_TICKS );
ok( sq.active === 'log18', 'the final log quest starts' );
state.log = {};
for ( let i = 0; i < 18; i ++ ) state.log[ 's' + i ] = { count: 1, bestKg: 1 };
ok( sq.update( 1 / 60 ).key === 'done:log18', 'all eighteen species finish it' );

// ---- the expedition tier: thirteen harder quests follow the log
tick( CARD_TICKS );
ok( sq.active === 'zoneTriple', 'the first expedition quest asks for three waters in one day' );
sq.onFishCaught( { species: 'tang', kg: 1 }, { reef: true, zone: 'reef', hour: 12 } );
sq.onFishCaught( { species: 'tuna', kg: 6 }, { reef: false, zone: 'deep', hour: 12 } );
ok( ! sq.done.zoneTriple, 'two waters in one day is still short of three' );
sq.onFishCaught( { species: 'tarpon', kg: 3 }, { reef: false, zone: 'pier', hour: 12 } );
ok( sq.done.zoneTriple, 'a third water finishes the day' );

// nightLimits is gear-gated (floodlights), so dawnFirst runs first
tick( CARD_TICKS );
ok( sq.active === 'dawnFirst', 'the dawn quest starts while the lights are unaffordable' );
sq.onFishCaught( { species: 'jack', kg: 1.5 }, { reef: false, zone: 'bay', hour: 6 } );
ok( ! sq.done.dawnFirst, 'a small dawn catch is under two kilos' );
sq.onFishCaught( { species: 'jack', kg: 2.5 }, { reef: false, zone: 'bay', hour: 6 } );
ok( sq.done.dawnFirst, 'two kilos at dawn finishes it' );

// ---- hat trick: three qualifying catches in a row, a small one resets
tick( CARD_TICKS );
ok( sq.active === 'hatTrick', 'the hat trick quest starts' );
sq.onFishCaught( { species: 'jack', kg: 4 }, { reef: false, zone: 'bay', hour: 12 } );
sq.onFishCaught( { species: 'jack', kg: 2 }, { reef: false, zone: 'bay', hour: 12 } );
ok( ! sq.done.hatTrick, 'a small catch breaks the streak' );
sq.onFishCaught( { species: 'jack', kg: 4 }, { reef: false, zone: 'bay', hour: 12 } );
sq.onFishCaught( { species: 'jack', kg: 3.5 }, { reef: false, zone: 'bay', hour: 12 } );
sq.onFishCaught( { species: 'jack', kg: 5 }, { reef: false, zone: 'bay', hour: 12 } );
ok( sq.done.hatTrick, 'three good catches in a row finish it' );

// ---- reef grand: six different reef species
tick( CARD_TICKS );
ok( sq.active === 'reefGrand', 'the reef grand quest starts' );
const reefSpecies = [ 'tang', 'parrot', 'angel', 'grunt', 'snapper', 'barracuda' ];
for ( let i = 0; i < 5; i ++ ) sq.onFishCaught( { species: reefSpecies[ i ], kg: 1 }, { reef: true, zone: 'reef', hour: 12 } );
ok( ! sq.done.reefGrand, 'five reef species is short of six' );
sq.onFishCaught( { species: reefSpecies[ 0 ], kg: 1 }, { reef: true, zone: 'reef', hour: 12 } );
ok( ! sq.done.reefGrand, 'a repeated species does not count twice' );
sq.onFishCaught( { species: reefSpecies[ 5 ], kg: 1 }, { reef: true, zone: 'reef', hour: 12 } );
ok( sq.done.reefGrand, 'six different reef species finish it' );

// deepPair waits on the engine + tank; pearlDiver waits on the dive tank
tick( CARD_TICKS );
ok( sq.active === 'whaleThree', 'the chained quests run while the boat and tank are unaffordable' );
game.app = { player: { position: {} }, whale: { brain: { breaches: 0, position: { distanceTo: () => 100 } } } };
tick( 1 );
game.app.whale.brain.breaches = 1;
tick( 1 );
game.app.whale.brain.breaches = 2;
tick( 1 );
ok( ! sq.done.whaleThree, 'two breaches is short of three' );
game.app.whale.brain.breaches = 3;
tick( 1 );
ok( sq.done.whaleThree, 'a third breach within 250 m finishes it' );
game.app = null;

// ---- purse strings: a check quest, money is all it needs
// earlier rewards may already have pushed the purse past $2,500, so it can finish on the spot
tick( CARD_TICKS );
ok( sq.done.purseStrings || sq.active === 'purseStrings', 'the purse quest runs' );
if ( ! sq.done.purseStrings ) {

	state.money = 3000;
	ok( sq.update( 1 / 60 ).key === 'done:purseStrings', 'three grand finishes it' );

} else ok( true, 'three grand finishes it' );

// ---- night shift: four night catches
tick( CARD_TICKS );
ok( sq.active === 'nightShift', 'the night shift quest starts' );
for ( let i = 0; i < 3; i ++ ) sq.onFishCaught( { species: 'barracuda', kg: 5 }, { reef: false, zone: 'deep', hour: 22 } );
ok( ! sq.done.nightShift, 'three night catches are short of four' );
sq.onFishCaught( { species: 'barracuda', kg: 5 }, { reef: false, zone: 'deep', hour: 22 } );
ok( sq.done.nightShift, 'four night catches finish it' );

// ---- marathon day: eight fish before sunset
tick( CARD_TICKS );
ok( sq.active === 'marathonDay', 'the marathon quest starts' );
for ( let i = 0; i < 7; i ++ ) sq.onFishCaught( { species: 'jack', kg: 1 }, { reef: false, zone: 'bay', hour: 12 } );
ok( ! sq.done.marathonDay, 'seven fish is short of eight' );
sq.onFishCaught( { species: 'jack', kg: 1 }, { reef: false, zone: 'bay', hour: 12 } );
ok( sq.done.marathonDay, 'eight fish in one day finish it' );

// ---- now the gear-gated quests surface their hints, oldest first
tick( CARD_TICKS );
card = sq.update( 1 / 60 );
ok( card && card.key === 'wait:nightDeep', 'the next gated quest shows its hint' );
ok( card.text.includes( 'floodlights' ), 'the hint says what to buy' );

state.money = 100000;
ok( !! state.buy( 'lights' ), 'the floodlights are affordable' );
ok( sq.update( 1 / 60 ).key === 'intro:nightDeep', 'buying them starts the quest' );
tick( CARD_TICKS );
sq.onFishCaught( { species: 'barracuda', kg: 5 }, { reef: false, zone: 'deep', hour: 12 } );
ok( ! sq.done.nightDeep, 'deep water by day does not count' );
sq.onFishCaught( { species: 'barracuda', kg: 5 }, { reef: false, zone: 'deep', hour: 22 } );
sq.onFishCaught( { species: 'barracuda', kg: 5 }, { reef: false, zone: 'deep', hour: 22 } );
ok( ! sq.done.nightDeep, 'two night catches are still short of three' );
sq.onFishCaught( { species: 'barracuda', kg: 5 }, { reef: false, zone: 'deep', hour: 22 } );
ok( sq.done.nightDeep, 'three night catches in deep water finish it' );

// nightLimits unlocks the moment the lights go on
tick( CARD_TICKS );
ok( sq.active === 'nightLimits', 'the night limits quest starts once the lights are fitted' );
sq.onFishCaught( { species: 'barracuda', kg: 5 }, { reef: false, zone: 'deep', hour: 22 } );
sq.onFishCaught( { species: 'tuna', kg: 5 }, { reef: false, zone: 'deep', hour: 22 } );
ok( sq.done.nightLimits, 'two big night catches finish it' );

// ---- the offshore quest waits for the boat
tick( CARD_TICKS );
card = sq.update( 1 / 60 );
ok( card && card.key === 'wait:deepBlue', 'the offshore quest waits for the boat' );
ok( !! state.buy( 'engine' ) && !! state.buy( 'fuel' ), 'the rebuild and the tank are affordable' );
ok( sq.update( 1 / 60 ).key === 'intro:deepBlue', 'the gear starts the quest' );
tick( CARD_TICKS );
sq.onFishCaught( { species: 'tuna', kg: 6 }, { reef: false, zone: 'bay', hour: 18 } );
ok( ! sq.done.deepBlue, 'a tuna in the bay does not count' );
sq.onFishCaught( { species: 'mahi', kg: 10 }, { reef: false, zone: 'deep', hour: 12 } );
ok( ! sq.done.deepBlue, 'a mahi no longer counts — tuna only' );
sq.onFishCaught( { species: 'tuna', kg: 6 }, { reef: false, zone: 'deep', hour: 18 } );
ok( sq.done.deepBlue, 'a tuna off the shelf finishes it' );

// ---- deep pair: a tuna and a mahi off the shelf
tick( CARD_TICKS );
ok( sq.active === 'deepPair', 'the deep pair quest starts once the boat is rebuilt' );
sq.onFishCaught( { species: 'tuna', kg: 6 }, { reef: false, zone: 'deep', hour: 12 } );
sq.onFishCaught( { species: 'mahi', kg: 4 }, { reef: false, zone: 'deep', hour: 12 } );
ok( sq.done.deepPair, 'a tuna and a mahi finish it' );

// ---- pearl diver: the dive tank unlocks it, then the finds do the rest
tick( CARD_TICKS );
card = sq.update( 1 / 60 );
ok( card && card.key === 'wait:pearlDiver', 'the pearl quest waits for the dive tank' );
ok( !! state.buy( 'tank' ), 'the dive tank is affordable' );
ok( sq.update( 1 / 60 ).key === 'intro:pearlDiver', 'the tank starts the quest' );
tick( CARD_TICKS );
state.addFind( 'pearl' );
state.addFind( 'pearl' );
state.addFind( 'coral' );
ok( sq.update( 1 / 60 ).key === 'done:pearlDiver', 'two pearls and a coral finish it' );

// ---- hold em: a full cooler
tick( CARD_TICKS );
card = sq.update( 1 / 60 );
ok( card && card.key === 'wait:holdEm', 'the cooler quest waits for the bigger hold' );
ok( !! state.buy( 'hold' ), 'the bigger hold is affordable' );
ok( sq.update( 1 / 60 ).key === 'intro:holdEm', 'the hold starts the quest' );
tick( CARD_TICKS );
for ( let i = 0; i < 24; i ++ ) state.addFish( 'jack', 1 );
ok( sq.update( 1 / 60 ).key === 'done:holdEm', 'twenty-four kilos in the hold finish it' );

// ---- trophy wall: a fish over twelve kilos
tick( CARD_TICKS );
card = sq.update( 1 / 60 );
ok( card && card.key === 'wait:trophyWall', 'the trophy quest waits for the heavy line' );
ok( !! state.buy( 'line' ) && !! state.buy( 'line' ), 'the heavy line is affordable' );
ok( sq.update( 1 / 60 ).key === 'intro:trophyWall', 'the line starts the quest' );
tick( CARD_TICKS );
sq.onFishCaught( { species: 'tuna', kg: 11 }, { reef: false, zone: 'deep', hour: 12 } );
ok( ! sq.done.trophyWall, 'eleven kilos is under the bar' );
sq.onFishCaught( { species: 'tuna', kg: 13 }, { reef: false, zone: 'deep', hour: 12 } );
ok( sq.done.trophyWall, 'a thirteen-kilo fish finishes it' );

// ---- everything done: no more cards, and a reload keeps the record
tick( CARD_TICKS );
ok( sq.update( 1 / 60 ) === null, 'no cards once every quest is done' );
ok( Object.keys( sq.done ).length === QUESTS.length, 'all quests are complete' );
const sq2 = new SideQuests( game, storage );
ok( Object.keys( sq2.done ).length === QUESTS.length, 'progress survives a reload' );
ok( sq2.update( 1 / 60 ) === null, 'and there is nothing left to hand out' );

console.log( fails ? `${ fails } FAILED` : 'all passed' );
process.exit( fails ? 1 : 0 );
