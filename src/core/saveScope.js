// Save-data scoping: while a multiplayer room is joined, progress (wallet, cooler,
// fish log, gear, guide stages, side quests) is stored under a per-room key so a
// co-op session never overwrites — or gets overwritten by — the solo island save.
//
// The scope is PINNED when a game session starts (GameState construction): leaving
// the room mid-session must not flip subsequent autosaves back onto the solo keys —
// that was leaking co-op progress into the solo world. Between sessions the pin is
// released (UI.showMainMenu) so the menu's continue/new-game check reads live keys.

export function roomSuffix() {

	try {

		const r = JSON.parse( localStorage.getItem( 'tidewater.room.v1' ) || 'null' );
		if ( r && typeof r.code === 'string' && r.code ) return '.room-' + String( r.code ).toLowerCase();

	} catch ( e ) { /* storage unavailable */ }
	return '';

}

let pinned = null; // null = no game session: read the live room key

// called once per game session (GameState construction)
export function pinRoomScope() {

	pinned = roomSuffix();

}

// back at the main menu: saves belong to whichever room is joined at that moment
export function unpinRoomScope() {

	pinned = null;

}

export function scopedKey( base ) {

	return base + ( pinned !== null ? pinned : roomSuffix() );

}
