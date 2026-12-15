// Draft multiplayer rooms: a locally-kept list of rooms this player created or
// joined. Each entry remembers the room code, its display name, the player's
// role in it and the explorer cap chosen at creation, so the room survives
// reloads and everyone closing the game — re-opening it resumes the same room
// id (same Trystero room = same peers can find each other again).
//
// Progress is NOT stored here: each room's save already lives under its own
// scoped key (tidewater.save.v1.room-<code>, see core/saveScope.js), so solo
// progress and every room's progress stay separate per device.

const KEY = 'tidewater.rooms.v1';
const MAX_ROOMS = 12;

function storage() {

	try { return typeof localStorage !== 'undefined' ? localStorage : null; }
	catch ( e ) { return null; }

}

function clean( r ) {

	if ( ! r || typeof r !== 'object' ) return null;
	const code = String( r.code || '' ).trim().toUpperCase();
	if ( ! /^[A-Z2-9]{4,6}$/.test( code ) ) return null;
	return {
		code,
		name: String( r.name || code ).slice( 0, 24 ) || code,
		role: r.role === 'host' ? 'host' : 'join',
		max: Number.isFinite( r.max ) ? Math.max( 0, Math.min( 12, Math.floor( r.max ) ) ) : 0,
		at: Number.isFinite( r.at ) ? r.at : Date.now(),
	};

}

export function loadRooms() {

	const s = storage();
	if ( ! s ) return [];
	try {

		const raw = JSON.parse( s.getItem( KEY ) || '[]' );
		if ( ! Array.isArray( raw ) ) return [];
		return raw.map( clean ).filter( Boolean ).slice( 0, MAX_ROOMS );

	} catch ( e ) { return []; }

}

function write( list ) {

	const s = storage();
	if ( ! s ) return;
	try { s.setItem( KEY, JSON.stringify( list.slice( 0, MAX_ROOMS ) ) ); }
	catch ( e ) { /* storage full / blocked: drafts are a convenience, not critical */ }

}

// add or refresh a draft; most recently touched rooms float to the top
export function upsertRoom( { code, name, role, max } ) {

	const c = clean( { code, name, role, max, at: Date.now() } );
	if ( ! c ) return null;
	const list = loadRooms().filter( ( r ) => r.code !== c.code );
	// keep a known name / cap when the caller has nothing better to offer
	const prev = loadRooms().find( ( r ) => r.code === c.code );
	if ( prev ) {

		if ( ! name ) c.name = prev.name;
		if ( ! max ) c.max = prev.max;
		if ( prev.role === 'host' && role !== 'host' ) c.role = 'host'; // hosting outranks joining

	}
	list.unshift( c );
	write( list );
	return c;

}

export function removeRoom( code ) {

	const c = String( code || '' ).trim().toUpperCase();
	write( loadRooms().filter( ( r ) => r.code !== c ) );

}

export function findRoom( code ) {

	const c = String( code || '' ).trim().toUpperCase();
	return loadRooms().find( ( r ) => r.code === c ) || null;

}
