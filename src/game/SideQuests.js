import { STORY_STAGE } from './StoryMission.js';
import { BUILD_COST } from './Survival.js';
import { scopedKey } from '../core/saveScope.js';

// Post-story side quests: nine short objectives handed out by Joe and Marta, shown in the same
// coach card as the missions (Guide renders whatever update() returns). Progress and completion
// are saved per browser like the guide's own stages.
//
// Everything here only reads systems the game already has: the fish log, the gear levels, the
// whale's breach counter, the water the bobber was in and the time of day. No new items, no new
// HUD, no changes to the story mission state.

const KEY = 'tidewater.quests.v1';
const key = () => scopedKey( KEY );
const CARD_S = 9; // seconds the intro / complete cards stay up

// night, as the bite table counts it (Bites.activity)
const isNight = ( hour ) => hour < 5.5 || hour > 19.5;

// has a side quest already been finished? (used by `ready` gates for chained quests)
const sq_done = ( game, id ) => !! ( game.quests && game.quests.done && game.quests.done[ id ] );

// species with at least one catch in the log
function speciesInLog( game ) {

	let n = 0;
	const log = game.state.log;
	for ( const k in log ) if ( log[ k ] && log[ k ].count > 0 ) n ++;
	return n;

}

// The quests, in the order they are handed out. Each may define:
//   ready( game )        gate before it can start (default: the story is done)
//   intro               the card shown when it starts (the giver speaking)
//   objective           the card shown while it is active
//   progress( game, sq ) { text, value } for the card's progress bar, or null
//   check( game, sq )    polled every frame; true completes it (no catch needed)
//   onCatch( ctx, sq )   ctx = { game, info, reef, zone, hour }; true completes it
//   poll( game, sq )     polled every frame; reads flags SideQuests sets itself (the whale)
//   reward              dollars, rewardText the completion card
export const QUESTS = [

	// ── Sari's survival arc: the campfire, the axe, the pick, the cottage ──
	// These read the stranded-player systems (Survival.js) — all pollable state,
	// no new items or HUD. They go first so a fresh room sees them right after
	// the story, before the long fishing checklist.

	{
		id: 'firstFire',
		giver: 'Sari',
		title: 'A Fire to Gather Round',
		intro: 'Sari: "Cold nights come fast down on the sand. My fire needs a light — I sell them for fifteen. Once it burns, boiled water tastes like tomorrow."',
		objective: 'Light the campfire on the beach. You need the lighter from Sari\'s market stall first.',
		controls: '<span><kbd>I</kbd> Backpack</span><span><kbd>E</kbd> By the fire</span>',
		progress: ( game ) => ( { text: game.state.world.campfireLit ? 'The fire is lit' : 'Fire unlit', value: game.state.world.campfireLit ? 1 : 0 } ),
		check: ( game ) => !! game.state.world.campfireLit,
		reward: 120,
		rewardText: '"There," Sari says, rubbing her hands. "$120 — and the fire stays lit for whoever comes down to the beach next."',
	},

	{
		id: 'timberStack',
		giver: 'Sari',
		title: 'Timber for the Cold',
		intro: 'Sari: "Five trees felled and you\'ve got real timber. The axe earns its keep — swing it at any pine or palm."',
		objective: 'Fell 5 trees or palms with the wood axe. The driftwood piles up where they fall.',
		controls: '<span><kbd>E</kbd> Chop</span><span><kbd>Q</kbd> Throw items</span>',
		progress: ( game ) => {

			const n = ( game.state.world.felled || [] ).length;
			return { text: `${ Math.min( n, 5 ) } / 5 trees felled`, value: Math.min( 1, n / 5 ) };

		},
		check: ( game ) => ( game.state.world.felled || [] ).length >= 5,
		reward: 150,
		rewardText: 'Sari eyes the pile of driftwood. "Five trees in a day — you\'ll frame a boat before winter. $150."',
	},

	{
		id: 'stoneByStone',
		giver: 'Sari',
		title: 'Stone by Stone',
		intro: 'Sari: "The pickaxe isn\'t decoration. Crack open four rocks — a cottage foundation eats stone like it eats driftwood."',
		objective: 'Mine 4 rocks with the pickaxe. Chunks land where they break.',
		controls: '<span><kbd>E</kbd> Mine</span><span><kbd>I</kbd> Backpack</span>',
		progress: ( game ) => {

			const n = ( game.state.world.rocks || [] ).length;
			return { text: `${ Math.min( n, 4 ) } / 4 rocks mined`, value: Math.min( 1, n / 4 ) };

		},
		check: ( game ) => ( game.state.world.rocks || [] ).length >= 4,
		reward: 150,
		rewardText: '"Four rocks and still standing," Sari says. "$150 — the foundation won\'t build itself."',
	},

	{
		id: 'raiseWalls',
		giver: 'Sari',
		title: 'A Roof Overhead',
		intro: 'Sari: "Wood, stone, fiber — haul it all to the foundation and the cottage rises. Your own roof, explorer."',
		objective: 'Finish a cottage: set a foundation (I → Build), then haul 24 driftwood, 10 stone and 8 fiber to it.',
		controls: '<span><kbd>I</kbd> Build</span><span><kbd>Enter</kbd> Set foundation</span><span><kbd>E</kbd> Haul</span>',
		progress: ( game ) => {

			const bs = game.survival?.builder?.buildings || [];
			const b = bs.find( ( x ) => x.stage < 2 ) || bs[ bs.length - 1 ];
			if ( ! b ) return { text: 'Set a foundation first — I → Build', value: 0 };
			const total = Object.values( BUILD_COST ).reduce( ( a, c ) => a + c, 0 );
			const got = Object.keys( BUILD_COST ).reduce( ( a, k ) => a + Math.min( b.mats[ k ] || 0, BUILD_COST[ k ] ), 0 );
			return { text: `${ Math.min( got, total ) } / ${ total } materials hauled`, value: Math.min( 1, got / total ) };

		},
		check: ( game ) => ( game.state.world.buildings || [] ).some( ( b ) => ( b.stage || 0 ) >= 2 ),
		reward: 500,
		rewardText: 'Sari steps back and looks up at the walls. "A real cottage. $500 — and a warm bed when the nights turn."',
	},

	{
		id: 'stockedLarder',
		giver: 'Sari',
		title: 'A Stocked Larder',
		intro: 'Sari: "Hunger doesn\'t care about your fishing log. Keep four meals in the pack — bread, canned fish, whatever fills the stomach."',
		objective: 'Hold 4 meals in the backpack at once (bread and canned fish count; caught fish do too if you keep them).',
		controls: '<span><kbd>I</kbd> Backpack</span><span><kbd>E</kbd> Eat / drink</span>',
		progress: ( game ) => {

			const n = game.state.countOf( 'bread' ) + game.state.countOf( 'canned' );
			return { text: `${ Math.min( n, 4 ) } / 4 meals stocked`, value: Math.min( 1, n / 4 ) };

		},
		check: ( game ) => game.state.countOf( 'bread' ) + game.state.countOf( 'canned' ) >= 4,
		reward: 200,
		rewardText: '"A larder," Sari nods. "$200 — eat before you\'re too weak to haul another log."',
	},

	{
		id: 'bigFish',
		giver: 'Joe',
		title: 'The 8 kg Challenge',
		intro: 'Joe: "Anything over eight kilos and I pay a bonus. Jack, barracuda, grouper, tuna — your call."',
		objective: 'Land a fish that weighs 8 kg or more.',
		controls: '<span><kbd>R</kbd> Rod</span><span><kbd>Hold LMB</kbd> Cast / reel</span><span><kbd>I</kbd> Backpack</span>',
		progress: ( game ) => {

			let best = 0;
			const log = game.state.log;
			for ( const k in log ) if ( log[ k ] ) best = Math.max( best, log[ k ].bestKg || 0 );
			return { text: `${ Math.min( best, 8 ).toFixed( 1 ) } / 8.0 kg best`, value: Math.min( 1, best / 8 ) };

		},
		onCatch: ( c ) => c.info.kg >= 8,
		reward: 350,
		rewardText: 'Joe slides an extra $350 across the counter. "Told you they were still out there."',
	},

	{
		id: 'log6',
		giver: 'Joe',
		title: 'A Working Cooler',
		intro: 'Joe: "Eight species in the log and you\'re a real Tidewater regular. The island starts telling you its secrets."',
		objective: 'Eight different species in your fish log.',
		controls: '<span><kbd>I</kbd> Fish log</span><span><kbd>E</kbd> Sell to Joe</span>',
		progress: ( game ) => {

			const n = speciesInLog( game );
			return { text: `${ Math.min( n, 8 ) } / 8 species`, value: Math.min( 1, n / 8 ) };

		},
		check: ( game ) => speciesInLog( game ) >= 8,
		reward: 150,
		rewardText: '"Eight species." Joe ticks the chalkboard. "$150, and the board has your name on it."',
	},

	{
		id: 'reefMark',
		giver: 'Joe',
		title: 'Marker Hunter',
		intro: 'Joe: "The markers are gone, but the reef isn\'t. Land four different species from its water and I\'ll believe you."',
		objective: 'Catch 4 different species over the old reef, west of the pier head.',
		controls: '<span><kbd>E twice</kbd> Board / helm</span><span><kbd>W A S D</kbd> Drive</span><span><kbd>R</kbd> Fish</span>',
		progress: ( game, sq ) => {

			const n = ( sq.mem.reefMark || [] ).length;
			return { text: `${ Math.min( n, 4 ) } / 4 reef species`, value: Math.min( 1, n / 4 ) };

		},
		onCatch: ( c, sq ) => {

			if ( ! c.reef ) return false;
			const list = sq.mem.reefMark || ( sq.mem.reefMark = [] );
			if ( ! list.includes( c.info.species ) ) list.push( c.info.species );
			sq._save();
			return list.length >= 4;

		},
		reward: 200,
		rewardText: 'Joe grins. "Three species off a reef nobody can find. The markers go back in tomorrow."',
	},

	{
		id: 'whaleWatch',
		giver: 'Marta',
		title: 'Breath of the Deep',
		intro: 'Marta: "The humpback runs the bay mouth every few minutes. Watch it breach twice from the beach or the pier — it\'s worth more than any fish."',
		objective: 'Watch the humpback breach twice from within 250 m.',
		controls: '<span><kbd>P</kbd> Photo mode</span>',
		progress: ( game, sq ) => {

			const n = sq._whaleHits || 0;
			return { text: `${ Math.min( n, 2 ) } / 2 breaches`, value: Math.min( 1, n / 2 ) };

		},
		poll: ( game, sq ) => sq._whaleHit,
		reward: 200,
		rewardText: '"Two sightings," Marta says, and puts $200 on the table. "Most people never look up — twice."',
	},

	{
		id: 'log12',
		giver: 'Joe',
		title: 'Most of the Log',
		intro: 'Joe: "Fourteen species. Nearly the whole book — the rest lives deeper than the pier ever reached."',
		objective: 'Fourteen different species in your fish log.',
		controls: '<span><kbd>I</kbd> Fish log</span><span><kbd>E</kbd> Sell to Joe</span>',
		progress: ( game ) => {

			const n = speciesInLog( game );
			return { text: `${ Math.min( n, 14 ) } / 14 species`, value: Math.min( 1, n / 14 ) };

		},
		check: ( game ) => speciesInLog( game ) >= 14,
		reward: 400,
		rewardText: 'Joe whistles. "Fourteen species, and you\'ve been here a season. $400 — keep going."',
	},

	{
		id: 'nightDeep',
		giver: 'Marta',
		title: 'Lights Out There',
		ready: ( game ) => game.state.upgrades.lights >= 1,
		hint: 'Marta: "Buy the deck floodlights at the chandlery first — $140. Then fish deep after dark."',
		intro: 'Marta: "You bought the floodlights — good. Now prove them: three fish off deep water, after dark."',
		objective: 'Catch 3 fish in deep offshore water at night, under the deck lights.',
		controls: '<span><kbd>L</kbd> Flashlight</span><span><kbd>E twice</kbd> Board / helm</span><span><kbd>R</kbd> Fish</span>',
		progress: ( game, sq ) => {

			const n = sq.mem.nightDeep || 0;
			return { text: `${ Math.min( n, 3 ) } / 3 night catches`, value: Math.min( 1, n / 3 ) };

		},
		onCatch: ( c, sq ) => {

			if ( c.zone !== 'deep' || ! isNight( c.hour ) ) return false;
			const n = ( sq.mem.nightDeep || 0 ) + 1;
			sq.mem.nightDeep = n;
			sq._save();
			return n >= 3;

		},
		reward: 250,
		rewardText: 'Marta nods at the floodlights. "They earned their keep tonight. $250 toward the next tank."',
	},

	{
		id: 'deepBlue',
		giver: 'Marta',
		title: 'Into the Blue',
		ready: ( game ) => game.state.upgrades.engine >= 1 && game.state.upgrades.fuel >= 1,
		hint: 'Marta: "Rebuilt diesel and a bigger tank first — $300 and $150 at the chandlery. Then the shelf is yours."',
		intro: 'Marta: "Rebuilt diesel and a real tank. Now go past the shelf and bring back a blackfin tuna — they run dawn and dusk and fight like a truck."',
		objective: 'Catch a blackfin tuna in deep water offshore.',
		controls: '<span><kbd>E twice</kbd> Board / helm</span><span><kbd>W</kbd> Throttle</span><span><kbd>R</kbd> Fish</span>',
		onCatch: ( c ) => c.zone === 'deep' && c.info.species === 'tuna',
		reward: 500,
		rewardText: '"A blackfin — now you\'re an offshore boat," Marta says, and puts $500 on the table.',
	},

	{
		id: 'tarponNight',
		giver: 'Joe',
		title: 'The Night Tarpon',
		intro: 'Joe: "Tarpon run the pier after dark. Biggest fish in the book — and they take lines apart. Bring me a twenty-kilo one."',
		objective: 'Land a tarpon of 20 kg or more after dark. They take lines apart: bring strong gear.',
		controls: '<span><kbd>I</kbd> Backpack</span><span><kbd>E</kbd> Sell to Joe</span>',
		onCatch: ( c ) => c.info.species === 'tarpon' && isNight( c.hour ) && c.info.kg >= 20,
		reward: 300,
		rewardText: 'Joe weighs it twice. "Twenty kilos of silver. $300 — and the island will hear about it."',
	},

	{
		id: 'log18',
		giver: 'Joe',
		title: 'Master Angler',
		intro: 'Joe: "All eighteen. Nobody\'s finished the book since before the storm."',
		objective: 'All eighteen species in your fish log.',
		controls: '<span><kbd>I</kbd> Fish log</span>',
		progress: ( game ) => {

			const n = speciesInLog( game );
			return { text: `${ Math.min( n, 18 ) } / 18 species`, value: Math.min( 1, n / 18 ) };

		},
		check: ( game ) => speciesInLog( game ) >= 18,
		reward: 1000,
		rewardText: 'Joe steps back from the counter and tips his hat. "The book is full. This island is yours."',
	},

	// ── expedition tier: harder, compound objectives for anglers who finished the book.
	// Most of these chain two or three conditions at once (zone + time + size, or a
	// same-day sweep) — that is the challenge: the right water, at the right hour,
	// with the right fish on the line.

	{
		id: 'zoneTriple',
		giver: 'Joe',
		title: 'Three Waters, One Day',
		intro: 'Joe: "You\'ve fished every mark on this island. Now prove it in a single day: land fish in three different kinds of water before you sleep."',
		objective: 'Land fish from 3 different water types in one day — shallows, reef, pier, bay or deep all count.',
		controls: '<span><kbd>E twice</kbd> Board / helm</span><span><kbd>R</kbd> Fish</span><span><kbd>Z</kbd> Sleep</span>',
		progress: ( game, sq ) => {

			const m = sq.mem.zoneTriple;
			const n = m && m.d === game.state.day ? Object.keys( m.z || {} ).length : 0;
			return { text: `${ Math.min( n, 3 ) } / 3 water types today`, value: Math.min( 1, n / 3 ) };

		},
		onCatch: ( c, sq ) => {

			if ( ! c.zone ) return false;
			const d = sq.game.state.day;
			let m = sq.mem.zoneTriple;
			if ( ! m || m.d !== d ) { m = sq.mem.zoneTriple = { d, z: {} }; }
			m.z[ c.zone ] = 1;
			sq._save();
			return Object.keys( m.z ).length >= 3;

		},
		reward: 400,
		rewardText: '"Three waters before sundown," Joe says. "$400 — the tide doesn\'t wait for slow boats."',
	},

	{
		id: 'nightLimits',
		giver: 'Marta',
		title: 'Moonlight Limits',
		ready: ( game ) => game.state.upgrades.lights >= 1,
		hint: 'Marta: "Deck floodlights first ($140 at the chandlery). Then show me what they catch after dark."',
		intro: 'Marta: "The floodlights hum all night for a reason. I want two solid fish — four kilos each — out of deep water, in the dark."',
		objective: 'Land 2 fish of 4 kg or more in deep water at night, under the deck lights.',
		controls: '<span><kbd>L</kbd> Flashlight</span><span><kbd>E twice</kbd> Board / helm</span><span><kbd>R</kbd> Fish</span>',
		progress: ( game, sq ) => {

			const n = sq.mem.nightLimits || 0;
			return { text: `${ Math.min( n, 2 ) } / 2 night limits`, value: Math.min( 1, n / 2 ) };

		},
		onCatch: ( c, sq ) => {

			if ( c.zone !== 'deep' || ! isNight( c.hour ) || c.info.kg < 4 ) return false;
			const n = ( sq.mem.nightLimits || 0 ) + 1;
			sq.mem.nightLimits = n;
			sq._save();
			return n >= 2;

		},
		reward: 450,
		rewardText: '"Two heavy fish in the black water," Marta says. "$450 — the lights paid for themselves tonight."',
	},

	{
		id: 'dawnFirst',
		giver: 'Joe',
		title: 'First Light',
		intro: 'Joe: "The reef wakes before the village does. Be on the water at first light and bring me a decent fish — two kilos minimum."',
		objective: 'Land a fish of 2 kg or more between 05:30 and 08:00.',
		controls: '<span><kbd>Z</kbd> Sleep until morning</span><span><kbd>R</kbd> Fish</span>',
		progress: ( game ) => {

			const h = game.hour;
			const ok = h >= 5.5 && h < 8;
			return { text: ok ? 'First light — fish now' : 'Wait for dawn (05:30–08:00)', value: ok ? 0.5 : 0 };

		},
		onCatch: ( c ) => c.hour >= 5.5 && c.hour < 8 && c.info.kg >= 2,
		reward: 300,
		rewardText: '"Before the heat, before the crowds," Joe nods. "$300 — you learn to read the water."',
	},

	{
		id: 'hatTrick',
		giver: 'Joe',
		title: 'Hat Trick',
		intro: 'Joe: "Three good fish in a row — three kilos apiece, no small ones between. Miss once and the count starts over."',
		objective: 'Land 3 fish in a row, each 3 kg or more. A lighter catch resets the streak.',
		controls: '<span><kbd>R</kbd> Rod</span><span><kbd>Hold LMB</kbd> Cast / reel</span>',
		progress: ( game, sq ) => {

			const n = sq.mem.hatTrick || 0;
			return { text: `${ Math.min( n, 3 ) } / 3 in a row`, value: Math.min( 1, n / 3 ) };

		},
		onCatch: ( c, sq ) => {

			const n = c.info.kg >= 3 ? ( sq.mem.hatTrick || 0 ) + 1 : 0;
			sq.mem.hatTrick = n;
			sq._save();
			return n >= 3;

		},
		reward: 350,
		rewardText: '"Three heavy ones, back to back," Joe whistles. "$350 — the rod believes in you now."',
	},

	{
		id: 'reefGrand',
		giver: 'Joe',
		title: 'Reef Grand Slam',
		ready: ( game ) => !! ( sq_done( game, 'reefMark' ) ),
		intro: 'Joe: "Four reef species was a warm-up. Six — every kind the reef hides — and I\'ll call it a grand slam."',
		objective: 'Catch 6 different species over the old reef, west of the pier head.',
		controls: '<span><kbd>E twice</kbd> Board / helm</span><span><kbd>W A S D</kbd> Drive</span><span><kbd>R</kbd> Fish</span>',
		progress: ( game, sq ) => {

			const n = ( sq.mem.reefGrand || [] ).length;
			return { text: `${ Math.min( n, 6 ) } / 6 reef species`, value: Math.min( 1, n / 6 ) };

		},
		onCatch: ( c, sq ) => {

			if ( ! c.reef ) return false;
			const list = sq.mem.reefGrand || ( sq.mem.reefGrand = [] );
			if ( ! list.includes( c.info.species ) ) list.push( c.info.species );
			sq._save();
			return list.length >= 6;

		},
		reward: 500,
		rewardText: 'Joe rings the counter twice. "Six off one reef. The markers were right — the fish are still there."',
	},

	{
		id: 'deepPair',
		giver: 'Marta',
		title: 'Double Blue',
		ready: ( game ) => game.state.upgrades.engine >= 1 && game.state.upgrades.fuel >= 1,
		hint: 'Marta: "Rebuilt diesel and a bigger tank first — then the shelf is yours."',
		intro: 'Marta: "Offshore water holds two prizes: blackfin tuna and mahi-mahi. Bring me one of each from deep water."',
		objective: 'Catch a blackfin tuna AND a mahi-mahi in deep offshore water.',
		controls: '<span><kbd>E twice</kbd> Board / helm</span><span><kbd>W</kbd> Throttle</span><span><kbd>R</kbd> Fish</span>',
		progress: ( game, sq ) => {

			const m = sq.mem.deepPair || {};
			const n = ( m.tuna ? 1 : 0 ) + ( m.mahi ? 1 : 0 );
			return { text: `${ n } / 2 — ${ m.tuna ? 'tuna ✓' : 'tuna' } · ${ m.mahi ? 'mahi ✓' : 'mahi' }`, value: n / 2 };

		},
		onCatch: ( c, sq ) => {

			if ( c.zone !== 'deep' ) return false;
			const m = sq.mem.deepPair || ( sq.mem.deepPair = {} );
			if ( c.info.species === 'tuna' ) m.tuna = 1;
			if ( c.info.species === 'mahi' ) m.mahi = 1;
			if ( ! m.tuna && ! m.mahi ) return false;
			sq._save();
			return !! ( m.tuna && m.mahi );

		},
		reward: 600,
		rewardText: '"The two blues of the deep," Marta says. "$600 — the shelf owes you a favour now."',
	},

	{
		id: 'pearlDiver',
		giver: 'Marta',
		title: 'Pearl Diver',
		ready: ( game ) => game.state.upgrades.tank >= 1,
		hint: 'Marta: "A real diving tank first ($220 at the chandlery) — pearls hide deeper than free-diving reaches."',
		intro: 'Marta: "The reef floor keeps its treasures. Bring me two pearls and a living coral — proof you work the bottom, not the surface."',
		objective: 'Pick up 2 pearls and 1 staghorn coral while diving.',
		controls: '<span><kbd>C</kbd> Dive</span><span><kbd>E</kbd> Pick up</span>',
		progress: ( game ) => {

			const p = Math.min( game.state.countOf( 'pearl' ), 2 );
			const c = Math.min( game.state.countOf( 'coral' ), 1 );
			return { text: `${ p } / 2 pearls · ${ c } / 1 coral`, value: ( p + c ) / 3 };

		},
		check: ( game ) => game.state.countOf( 'pearl' ) >= 2 && game.state.countOf( 'coral' ) >= 1,
		reward: 400,
		rewardText: '"Two pearls and a coral still living," Marta breathes. "$400 — the reef provides, slowly."',
	},

	{
		id: 'whaleThree',
		giver: 'Marta',
		title: 'Leviathan Watch',
		ready: ( game ) => !! ( sq_done( game, 'whaleWatch' ) ),
		intro: 'Marta: "Two breaches was a good day. Three — and you\'re one of the few who ever sees it. The humpback runs the bay mouth; keep watching."',
		objective: 'Watch the humpback breach three times from within 250 m.',
		controls: '<span><kbd>P</kbd> Photo mode</span>',
		whaleNeed: 3,
		progress: ( game, sq ) => {

			const n = sq._whaleHits || 0;
			return { text: `${ Math.min( n, 3 ) } / 3 breaches`, value: Math.min( 1, n / 3 ) };

		},
		poll: ( game, sq ) => sq._whaleHit,
		reward: 600,
		rewardText: '"Three breaches," Marta says quietly. "$600 — you saw what most of this island never does."',
	},

	{
		id: 'holdEm',
		giver: 'Sari',
		title: 'Hold \'Em',
		ready: ( game ) => game.state.upgrades.hold >= 1,
		hint: 'Sari: "An ice chest first ($120 at the chandlery) — then fill it."',
		intro: 'Sari: "Twenty-four fish in the hold at once. That\'s a day\'s honest work — prove the chest earns its keep."',
		objective: 'Carry 24 fish in the hold at the same time.',
		controls: '<span><kbd>I</kbd> Backpack</span><span><kbd>E</kbd> Sell to Joe</span>',
		progress: ( game ) => {

			const n = game.state.fishHeld;
			return { text: `${ Math.min( n, 24 ) } / 24 fish held`, value: Math.min( 1, n / 24 ) };

		},
		check: ( game ) => game.state.fishHeld >= 24,
		reward: 450,
		rewardText: 'Sari counts them twice. "Twenty-four. $450 — and Joe will pay double for the lot."',
	},

	{
		id: 'purseStrings',
		giver: 'Joe',
		title: 'Purse Strings',
		intro: 'Joe: "Forget the log for a second. I want to see two thousand dollars sitting in the purse — earned, not gifted."',
		objective: 'Hold $2,500 at once. Sell your catch, don\'t spend it all back.',
		controls: '<span><kbd>E</kbd> Sell to Joe</span>',
		progress: ( game ) => {

			const m = game.state.money;
			return { text: `$${ Math.min( m, 2500 ).toLocaleString() } / $2,500`, value: Math.min( 1, m / 2500 ) };

		},
		check: ( game ) => game.state.money >= 2500,
		reward: 300,
		rewardText: 'Joe whistles low. "Two and a half grand. $300 — the island trusts you with its money now."',
	},

	{
		id: 'nightShift',
		giver: 'Marta',
		title: 'Night Shift',
		intro: 'Marta: "The pier belongs to the night crowd. Four fish after dark — any water, any size that swims. Show me you work the dark hours."',
		objective: 'Land 4 fish at night (before 05:30 or after 19:30).',
		controls: '<span><kbd>L</kbd> Flashlight</span><span><kbd>R</kbd> Fish</span>',
		progress: ( game, sq ) => {

			const n = sq.mem.nightShift || 0;
			return { text: `${ Math.min( n, 4 ) } / 4 night catches`, value: Math.min( 1, n / 4 ) };

		},
		onCatch: ( c, sq ) => {

			if ( ! isNight( c.hour ) ) return false;
			const n = ( sq.mem.nightShift || 0 ) + 1;
			sq.mem.nightShift = n;
			sq._save();
			return n >= 4;

		},
		reward: 350,
		rewardText: '"Four in the dark," Marta says. "$350 — the night shift is yours when you want it."',
	},

	{
		id: 'trophyWall',
		giver: 'Joe',
		title: 'Trophy Wall',
		ready: ( game ) => game.state.upgrades.line >= 2,
		hint: 'Joe: "Thirty-pound braid first ($180 at the chandlery) — a twelve-kilo fish will test anything lighter."',
		intro: 'Joe: "The book has records. I want a wall: one fish, twelve kilos or better. Everything you\'ve learned, on one cast."',
		objective: 'Land a fish of 12 kg or more.',
		controls: '<span><kbd>I</kbd> Backpack</span><span><kbd>E</kbd> Sell to Joe</span>',
		progress: ( game ) => {

			let best = 0;
			const log = game.state.log;
			for ( const k in log ) if ( log[ k ] ) best = Math.max( best, log[ k ].bestKg || 0 );
			return { text: `${ Math.min( best, 12 ).toFixed( 1 ) } / 12.0 kg best`, value: Math.min( 1, best / 12 ) };

		},
		onCatch: ( c ) => c.info.kg >= 12,
		reward: 800,
		rewardText: 'Joe steps back and stares at the scale. "Twelve kilos. $800 — that fish goes on the wall."',
	},

	{
		id: 'marathonDay',
		giver: 'Sari',
		title: 'Marathon Day',
		intro: 'Sari: "One honest day on the water: eight fish before you sleep. Not records — count. Stamina."',
		objective: 'Land 8 fish in a single day.',
		controls: '<span><kbd>R</kbd> Rod</span><span><kbd>Z</kbd> Sleep</span>',
		progress: ( game, sq ) => {

			const m = sq.mem.marathonDay;
			const n = m && m.d === game.state.day ? m.n : 0;
			return { text: `${ Math.min( n, 8 ) } / 8 fish today`, value: Math.min( 1, n / 8 ) };

		},
		onCatch: ( c, sq ) => {

			const d = sq.game.state.day;
			let m = sq.mem.marathonDay;
			if ( ! m || m.d !== d ) { m = sq.mem.marathonDay = { d, n: 0 }; }
			m.n ++;
			sq._save();
			return m.n >= 8;

		},
		reward: 400,
		rewardText: 'Sari counts the cooler twice. "Eight in one day. $400 — your arms will remember this."',
	},

];

export class SideQuests {

	constructor( game, storage = safeStorage() ) {

		this.game = game;
		this.storage = storage;
		this.done = {};
		this.mem = {}; // per-quest progress that must survive a reload (the reef species list)
		this.active = null;
		this._card = null;
		this._cardT = 0;
		this._whaleHit = false;
		this._whaleHits = 0;
		this._whaleSeen = null;
		this._load();

	}

	_load() {

		if ( ! this.storage ) return;
		try {

			const d = JSON.parse( this.storage.getItem( key() ) || 'null' ) || {};
			this.done = d.done && typeof d.done === 'object' ? d.done : {};
			this.mem = d.mem && typeof d.mem === 'object' ? d.mem : {};
			this.active = typeof d.active === 'string' ? d.active : null;
			// an id from an older build, or one already finished: drop it
			if ( this.active && ! QUESTS.some( ( q ) => q.id === this.active ) ) this.active = null;
			if ( this.active && this.done[ this.active ] ) this.active = null;

		} catch ( e ) {

			this.done = {};
			this.mem = {};
			this.active = null;

		}

	}

	_save() {

		if ( this.storage ) {

			try {

				this.storage.setItem( key(), JSON.stringify( { v: 1, done: this.done, mem: this.mem, active: this.active } ) );

			} catch ( e ) { /* storage blocked: the quests just start over next visit */ }

		}
		this._syncNet();

	}

	// co-op rooms: quest progress is shared — a partner's finish counts for everyone
	_syncNet() {

		if ( this._remoteApply ) return;
		const net = this.game && this.game.app && this.game.app.net;
		net?.sendEvent?.( { k: 'msn', q: { done: this.done, mem: this.mem, active: this.active } } );

	}

	// a room-mate's quest state arrived: merge it, pay out quests they finished, show the cards
	applyRemote( q ) {

		if ( ! q || typeof q !== 'object' || this._remoteApply ) return;
		this._remoteApply = true;
		try {

			const fresh = [];
			if ( q.done && typeof q.done === 'object' ) {

				for ( const id in q.done ) {

					if ( q.done[ id ] && ! this.done[ id ] && QUESTS.some( ( x ) => x.id === id ) ) {

						this.done[ id ] = true;
						fresh.push( id );

					}

				}

			}
			if ( q.mem && typeof q.mem === 'object' ) {

				for ( const k in q.mem ) {

					const rv = q.mem[ k ], lv = this.mem[ k ];
					this.mem[ k ] = Array.isArray( rv ) && Array.isArray( lv )
						? [ ...new Set( [ ...lv, ...rv ] ) ]
						: ( Number.isFinite( rv ) && Number.isFinite( lv ) ? Math.max( rv, lv ) : rv );

				}

			}
			if ( typeof q.active === 'string' && QUESTS.some( ( x ) => x.id === q.active ) && ! this.done[ q.active ] ) {

				this.active = q.active;
				this._whaleHit = false;
				this._whaleHits = 0;

			}
			for ( const id of fresh ) {

				const quest = QUESTS.find( ( x ) => x.id === id );
				if ( ! quest ) continue;
				if ( this.active === id ) this.active = null;
				this.game.state.earn( quest.reward );
				this.game.toast( `Side quest complete · ${ quest.title } · $${ quest.reward }`, 4000 );
				this._card = {
					key: `done:${ id }`,
					eyebrow: 'Side quest complete',
					title: quest.title,
					text: quest.rewardText,
					controls: quest.controls,
					progress: null,
				};
				this._cardT = CARD_S;

			}
			if ( fresh.length || q.active !== undefined ) this._save();

		} finally {

			this._remoteApply = false;

		}

	}

	// the story has to be finished before Joe and Marta hand out anything extra
	_unlocked() {

		const g = this.game;
		return !! ( g.guide && g.guide.seen.storyStage === STORY_STAGE.COMPLETE );

	}

	// the humpback's breach counter, edge-detected: a new breach while the whale quest is active
	// and the player is close enough counts as a sighting
	_trackWhale() {

		const app = this.game.app;
		const brain = app && app.whale && app.whale.brain;
		if ( ! brain || ! Number.isFinite( brain.breaches ) || ! brain.position ) return;
		if ( this._whaleSeen === null ) {

			this._whaleSeen = brain.breaches;
			return;

		}

		if ( brain.breaches <= this._whaleSeen ) return;
		this._whaleSeen = brain.breaches;
		const quest = QUESTS.find( ( q ) => q.id === this.active );
		const need = quest && ( quest.whaleNeed || ( quest.id === 'whaleWatch' ? 2 : 0 ) );
		if ( ! need || ! app.player ) return;
		if ( brain.position.distanceTo( app.player.position ) <= 250 ) {

			// the quest wants N sightings: the flag only trips on the last one
			this._whaleHits = ( this._whaleHits || 0 ) + 1;
			this._whaleHit = this._whaleHits >= need;

		}

	}

	// called from Guide.update once the story is done; returns the coach card to show, or null.
	// `hold` freezes the intro / complete card timers while a panel or the catch card is open.
	update( dt, hold = false ) {

		if ( ! this._unlocked() ) return null;
		this._trackWhale();

		let quest = this.active ? QUESTS.find( ( q ) => q.id === this.active ) : null;
		// a partner may have finished the quest we still had active: drop it, don't re-complete
		if ( quest && this.done[ quest.id ] ) {

			this.active = null;
			quest = null;
			this._save();

		}

		// completion: a flag this class set (the whale), a polled condition, or a catch
		if ( quest && ( this._whaleHit || ( quest.check && quest.check( this.game, this ) ) ||
			( quest.poll && quest.poll( this.game, this ) ) ) ) {

			this._complete( quest );
			return this._card;

		}

		if ( this._cardT > 0 ) {

			if ( ! hold ) this._cardT -= dt;
			return this._card;

		}

		if ( ! quest ) {

			// the next quest in order, as soon as its gate passes
			const next = QUESTS.find( ( q ) => ! this.done[ q.id ] && ( ! q.ready || q.ready( this.game ) ) );
			if ( next ) {

				this.active = next.id;
				this._whaleHit = false;
				this._whaleHits = 0;
				this._whaleSeen = null;
				this._save();
				this._card = {
					key: `intro:${ next.id }`,
					eyebrow: `Side quest · ${ next.giver }`,
					title: next.title,
					text: next.intro,
					controls: next.controls,
					progress: null,
				};
				this._cardT = CARD_S;
				return this._card;

			}

			// everything left is waiting on gear: keep the next one's hint on screen
			const pending = QUESTS.find( ( q ) => ! this.done[ q.id ] );
			if ( ! pending ) return null;
			return {
				key: `wait:${ pending.id }`,
				eyebrow: `Side quest · ${ pending.giver }`,
				title: pending.title,
				text: pending.hint || pending.objective,
				controls: pending.controls,
				progress: null,
			};

		}

		const p = quest.progress ? quest.progress( this.game, this ) : null;
		return {
			key: `active:${ quest.id }`,
			eyebrow: `Side quest · ${ quest.giver }`,
			title: quest.title,
			text: quest.objective,
			controls: quest.controls,
			progress: p,
		};

	}

	// a fish was landed (kept or released): let the active quest look at it
	onFishCaught( info, ctx = {} ) {

		if ( ! info || ! this._unlocked() || ! this.active ) return;
		const quest = QUESTS.find( ( q ) => q.id === this.active );
		if ( ! quest || ! quest.onCatch ) return;
		if ( quest.onCatch( { game: this.game, info, ...ctx }, this ) ) this._complete( quest );

	}

	_complete( quest ) {

		this.done[ quest.id ] = true;
		this.active = null;
		this._whaleHit = false;
		this._whaleHits = 0;
		this._save();
		this.game.state.earn( quest.reward );
		this.game.toast( `Side quest complete · ${ quest.title } · $${ quest.reward }`, 4000 );
		this._card = {
			key: `done:${ quest.id }`,
			eyebrow: 'Side quest complete',
			title: quest.title,
			text: quest.rewardText,
			controls: quest.controls,
			progress: null,
		};
		this._cardT = CARD_S;

	}

}

// localStorage, or null when it is missing / blocked (private windows, Node tests)
function safeStorage() {

	try {

		return typeof localStorage !== 'undefined' ? localStorage : null;

	} catch ( e ) {

		return null;

	}

}
