import { ITEMS, FISH } from './FishTable.js';

// Campfire crafting: turn gathered driftwood / stone / fiber and seabed finds into
// tools, meals and trinkets. Recipes live here so the backpack's Craft panel, the
// tests and any future workbench all read the same list.
//
// needs: { itemId: count } for backpack goods, or { fish: count } for "any N fish"
// (each fish entry is consumed whole, whatever the species).
// out:   { itemId: count } added to the backpack on success.

export const CATEGORIES = [ 'Tools', 'Food', 'Trinkets' ];

export const RECIPES = [
	{
		id: 'axe', cat: 'Tools', name: 'Wood axe', needs: { wood: 5, stone: 2, fiber: 3 }, out: { axe: 1 },
		desc: 'A hafted blade — fells trees for driftwood. Sari sells one too, but this one is yours.',
	},
	{
		id: 'pickaxe', cat: 'Tools', name: 'Pickaxe', needs: { wood: 4, stone: 4, fiber: 2 }, out: { pickaxe: 1 },
		desc: 'A stone head on a wooden haft — breaks rocks for building stone.',
	},
	{
		id: 'skewer', cat: 'Food', name: 'Grilled fish skewer', needs: { fish: 2 }, out: { skewer: 1 },
		desc: 'Two fish on a driftwood stick, kissed by the campfire. A proper meal.',
	},
	{
		id: 'fishcake', cat: 'Food', name: 'Fish cake', needs: { fish: 3, fiber: 1 }, out: { fishcake: 1 },
		desc: 'Pounded fish bound with plant fiber — dense, salty, keeps you going.',
	},
	{
		id: 'necklace', cat: 'Trinkets', name: 'Pearl necklace', needs: { pearl: 1, shell: 2 }, out: { necklace: 1 },
		desc: 'A pearl on a cord of conch shell — worth more than the sea gave.',
	},
	{
		id: 'keychain', cat: 'Trinkets', name: 'Coral keychain', needs: { coral: 1, seaglass: 1, shell: 1 }, out: { keychain: 1 },
		desc: 'A piece of living coral on a glass-bead cord. Tourists pay for these.',
	},
	{
		id: 'mosaic', cat: 'Trinkets', name: 'Sea-glass mosaic', needs: { seaglass: 4, starfish: 1 }, out: { mosaic: 1 },
		desc: 'Tumbled glass set around a dried sea star — a little piece of the reef.',
	},
];

export function recipeById( id ) {

	return RECIPES.find( ( r ) => r.id === id ) || null;

}

// how many fish (any species) the backpack holds
export function fishCount( state ) {

	let n = 0;
	for ( const f of state.inventory ) if ( FISH[ f.species ] ) n += f.count || 1;
	return n;

}

// what the backpack currently offers toward a need list: { key: { have, need } }
export function needsStatus( state, needs ) {

	const out = {};
	for ( const k in needs ) {

		const have = k === 'fish' ? fishCount( state ) : state.countOf( k );
		out[ k ] = { have, need: needs[ k ], ok: have >= needs[ k ] };

	}
	return out;

}

export function canCraft( state, recipe ) {

	if ( ! recipe ) return false;
	for ( const k in recipe.needs ) {

		const have = k === 'fish' ? fishCount( state ) : state.countOf( k );
		if ( have < recipe.needs[ k ] ) return false;

	}
	return true;

}

// consume `n` fish entries (any species, largest first so small ones are kept for eating)
function removeFish( state, n ) {

	const idx = state.inventory
		.map( ( f, i ) => ( { f, i } ) )
		.filter( ( x ) => FISH[ x.f.species ] )
		.sort( ( a, b ) => b.f.kg - a.f.kg );
	let left = n;
	for ( const { f } of idx ) {

		if ( left <= 0 ) break;
		const c = f.count || 1;
		const take = Math.min( c, left );
		left -= take;
		if ( take >= c ) state.inventory = state.inventory.filter( ( x ) => x !== f );
		else f.count = c - take;

	}
	return n - left;

}

// consume the recipe's needs; returns false (and consumes nothing) when short.
export function consumeNeeds( state, needs ) {

	const status = needsStatus( state, needs );
	for ( const k in status ) if ( ! status[ k ].ok ) return false;
	for ( const k in needs ) {

		if ( k === 'fish' ) removeFish( state, needs[ k ] );
		else state.removeItems( k, needs[ k ] );

	}
	return true;

}

// craft a recipe: consume needs, add the result. Returns the recipe or null.
export function craft( state, recipe ) {

	if ( ! canCraft( state, recipe ) ) return null;
	consumeNeeds( state, recipe.needs );
	for ( const k in recipe.out ) state.addItem( k, recipe.out[ k ] );
	state.save();
	state.emit();
	return recipe;

}

// a readable "3 driftwood · 2 fish" line for the panel
export function needsText( needs ) {

	return Object.keys( needs ).map( ( k ) => `${ k === 'fish' ? 'any fish' : ITEMS[ k ].name } ×${ needs[ k ] }` ).join( ' · ' );

}
