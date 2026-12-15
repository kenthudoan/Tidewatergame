// Vendor trading rules: reputation tiers, haggle ceilings and the per-conversation
// mood of a buyer. Pure logic — GameHUD renders it, GameState persists the points.
//
//   repTier( pts )            -> 0..2 (Newcomer / Regular / Trusted)
//   sellCeiling( base, tier ) -> the most a buyer pays for a stack worth `base`
//   buyPrice( price, tier )   -> what the player pays after the regular's discount
//   new Deal( tier )          -> one negotiation thread: propose() until it resolves

export const REP_TIERS = [
	{ min: 0, name: 'Newcomer', sellMul: 1.15, buyDisc: 0.00 },
	{ min: 60, name: 'Regular', sellMul: 1.30, buyDisc: 0.04 },
	{ min: 160, name: 'Trusted', sellMul: 1.50, buyDisc: 0.08 },
];

export const REP_MAX = REP_TIERS[ REP_TIERS.length - 1 ].min; // points needed for the top tier

export function repTier( pts ) {

	let t = 0;
	for ( let i = 0; i < REP_TIERS.length; i ++ ) if ( ( pts || 0 ) >= REP_TIERS[ i ].min ) t = i;
	return t;

}

export function repInfo( pts ) {

	const t = repTier( pts );
	const cur = REP_TIERS[ t ];
	const next = REP_TIERS[ t + 1 ] || null;
	return {
		tier: t,
		name: cur.name,
		pts: pts || 0,
		next: next ? { name: next.name, need: next.min - ( pts || 0 ) } : null,
	};

}

// the buyer's hidden ceiling for a stack: regulars pay a little over face value,
// trusted fishers get real premiums — that headroom is what haggling buys into
export function sellCeiling( base, tier ) {

	return Math.max( 1, Math.round( base * REP_TIERS[ tier ].sellMul ) );

}

export function buyPrice( price, tier ) {

	return Math.max( 1, Math.round( price * ( 1 - REP_TIERS[ tier ].buyDisc ) ) );

}

// what the buyer lowballs to when the player pushes too hard
export function cutPrice( base ) {

	return Math.max( 1, Math.round( base * 0.85 ) );

}

// One negotiation thread with a buyer. Mood runs 0 (patient) to 3 (fed up): every
// refused offer above the ceiling raises it; a deal at or under the ceiling lowers
// it. At mood 3 the buyer ends the haggle — they lowball the stack (cutPrice) and
// the player can only take that or walk away.
export class Deal {

	constructor( tier = 0 ) {

		this.tier = tier;
		this.mood = 0;
		this.refused = 0;
		this.cut = false;   // the buyer has walked out on the haggle: only the low price is left
		this.done = false;  // a price was agreed — start a new Deal for the next stack

	}

	// most the buyer will accept for `base` right now
	limit( base ) {

		return this.cut ? cutPrice( base ) : sellCeiling( base, this.tier );

	}

	// floor for the offer slider: lowballing is allowed, it just never pays
	offerFloor( base ) {

		return Math.max( 1, Math.round( base * 0.5 ) );

	}

	// how far above the limit the slider may go (deliberate overreach → anger)
	offerCeil( base ) {

		return Math.round( this.limit( base ) * 1.3 );

	}

	propose( offer, base ) {

		if ( this.done ) return { result: 'done' };
		offer = Math.round( offer );
		if ( offer <= this.limit( base ) ) {

			this.mood = Math.max( 0, this.mood - 1 );
			this.done = true;
			return { result: 'accept', price: offer };

		}
		this.refused ++;
		this.mood = Math.min( 3, this.mood + 1 );
		if ( this.mood >= 3 && ! this.cut ) {

			this.cut = true;
			return { result: 'walkout', price: cutPrice( base ) };

		}
		return { result: 'refuse' };

	}

	// take the buyer's lowball after a walkout
	acceptCut( base ) {

		if ( ! this.cut || this.done ) return null;
		this.done = true;
		return { result: 'accept', price: cutPrice( base ) };

	}

	// fresh thread for the next stack; mood carries over — an annoyed buyer
	// stays annoyed for the rest of the visit
	reset() {

		this.refused = 0;
		this.cut = false;
		this.done = false;

	}

}
