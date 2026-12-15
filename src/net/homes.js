// Multiplayer housing: every player claims their own cottage instead of sharing
// house A. The assignment is a pure function of the room roster (session ids only),
// so every client computes the same map without any extra messages — the host's
// browser, a joiner's browser and a rejoining player all agree on who lives where.
//
// Roster order is stable (admin first, then sid) and each player probes forward
// from a sid hash until they find a free cottage, so adding a player can only
// reshuffle the houses of players whose probe collided — everyone else keeps
// the cottage they already had.
import { WORLD } from '../world/WorldLayout.js';

const HOUSES = () => WORLD.playerHomes || [ 'A' ];

export function hashSid( sid ) {

	let h = 2166136261;
	const s = String( sid || '' );
	for ( let i = 0; i < s.length; i ++ ) h = Math.imul( h ^ s.charCodeAt( i ), 16777619 );
	return h >>> 0;

}

// The room as every client sees it: ourselves first (we know our own sid/role),
// then one entry per distinct hello seen so far. Peers without a sid fall back
// to their connection key — same rule TideNet.peerCount already uses.
export function rosterFromNet( net ) {

	const list = [ { sid: net.sid, adm: net.role === 'host' ? 1 : 0 } ];
	const seen = new Set( [ net.sid ] );
	if ( net.peers ) for ( const p of net.peers.values() ) {

		const sid = p.sid || p._key;
		if ( seen.has( sid ) ) continue;
		seen.add( sid );
		list.push( { sid, adm: p.adm ? 1 : 0 } );

	}
	return list;

}

// sid -> cottage name. Deterministic: same roster in, same map out.
export function assignHomes( roster ) {

	const homes = HOUSES();
	if ( ! homes.length ) return new Map(); // no player cottages: everyone builds their own
	const sorted = [ ...roster ].sort( ( a, b ) => ( ( b.adm | 0 ) - ( a.adm | 0 ) ) || String( a.sid ).localeCompare( String( b.sid ) ) );
	const map = new Map();
	const taken = new Set();
	for ( const p of sorted ) {

		let i = hashSid( p.sid ) % homes.length;
		while ( taken.has( homes[ i ] ) ) i = ( i + 1 ) % homes.length;
		taken.add( homes[ i ] );
		map.set( p.sid, homes[ i ] );

	}
	return map;

}

// Convenience: this client's own cottage name (null sid / no net / alone -> house A).
// Solo players — including someone still silently connected to an old room with no
// peers — always wake up in house A; hashed cottages are only for real parties.
export function homeNameFor( net ) {

	if ( ! net || ! net.sid ) return 'A';
	const roster = rosterFromNet( net );
	if ( roster.length <= 1 ) return 'A';
	return assignHomes( roster ).get( net.sid ) || 'A';

}

// Cottage name for a remote peer's hello info (sid, or its connection key).
export function homeNameForPeer( net, peerInfo ) {

	if ( ! net ) return null;
	const sid = peerInfo && ( peerInfo.sid || peerInfo._key );
	if ( ! sid ) return null;
	return assignHomes( rosterFromNet( net ) ).get( sid ) || null;

}
