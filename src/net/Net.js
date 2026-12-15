// Peer-to-peer multiplayer over WebRTC (Trystero — serverless: public relays only
// carry room discovery + signalling; all game data flows directly between browsers).
// One shared boat and one island: whoever drives the boat owns it; everyone else sees
// their avatar, nickname tag and a kinematic copy of the boat.
//
// Two signalling strategies run at once so a peer is found even when one network
// blocks the other's relays: Nostr (many public relays) and BitTorrent trackers.
// The same player is reachable over both, so every hello carries a per-session `sid`
// and RemotePlayers merges the duplicate connections into one avatar.
import { joinRoom as joinNostr, getRelaySockets as getNostrSockets } from 'trystero';
import { joinRoom as joinTorrent, getRelaySockets as getTorrentSockets } from '@trystero-p2p/torrent';
import { joinRoom as joinMqtt, getRelaySockets as getMqttSockets } from '@trystero-p2p/mqtt';

const APP_ID = 'tidewater';
const ROOM_SAVE_KEY = 'tidewater.room.v1';
// unambiguous alphabet for room codes (no I/L/O/0/1 that get misread over voice/chat)
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LEN = 5;

export function makeRoomCode() {

	let s = '';
	for ( let i = 0; i < CODE_LEN; i ++ ) s += CODE_ALPHABET[ Math.floor( Math.random() * CODE_ALPHABET.length ) ];
	return s;

}

export function loadSavedRoom() {

	try {

		const r = JSON.parse( localStorage.getItem( ROOM_SAVE_KEY ) || 'null' );
		if ( r && typeof r.code === 'string' && /^[A-Z2-9]{4,6}$/i.test( r.code ) ) {

			return {
				code: r.code.toUpperCase(),
				role: r.role === 'host' ? 'host' : 'join',
				name: typeof r.name === 'string' ? r.name.slice( 0, 24 ) : null,
				max: Number.isFinite( r.max ) ? Math.max( 0, Math.min( 12, Math.floor( r.max ) ) ) : 0,
			};

		}

	} catch ( e ) { /* storage unavailable */ }
	return null;

}

function saveRoom( code, role, { name = null, max = 0 } = {} ) {

	try {

		// merge with whatever was stored: a join only knows the code, the room's
		// display name / cap arrive later via hello — never erase them
		const prev = loadSavedRoom();
		const merged = {
			code,
			role,
			name: name || prev?.name || null,
			max: max || prev?.max || 0,
		};
		localStorage.setItem( ROOM_SAVE_KEY, JSON.stringify( merged ) );

	} catch ( e ) { /* storage unavailable */ }

}

function clearSavedRoom() {

	try { localStorage.removeItem( ROOM_SAVE_KEY ); }
	catch ( e ) { /* storage unavailable */ }

}

export class TideNet {

	constructor() {

		this.app = null;          // attached App (world) once a game is running
		this.remote = null;       // RemotePlayers bound to this.app
		this.rooms = [];          // [{ tag, room, say, state, ev, chat }] — one per strategy
		this.room = null;         // primary room (nostr) — kept for `connected` semantics
		this.code = null;
		this.selfName = '';
		this.selfColor = 0;
		this.selfChar = null; // { file, tint, pic } — outfit + profile picture from the char screen
		this.sid = Math.random().toString( 36 ).slice( 2 ) + Date.now().toString( 36 ); // same across both strategies: dedupes our two connections abroad
		this.role = null;     // 'host' | 'join' — the host is the room admin
		this.roomName = null;   // display name chosen at creation (hosts announce it in hello)
		this.maxPlayers = 0;    // explorer cap chosen at creation (0 = uncapped)
		this._peerRoomName = null; // name/max learned from the room's hellos (joiners)
		this._peerMax = 0;
		this.peers = new Map();   // 'n:'/'t:'+peerId -> { name, color, sid, model, tint, pic, adm, lastHi }
		this.live = new Map();    // peerKey -> { ing, at } — freshest state-packet facts
		this.onSail = null;       // () => void — host pressed "Set sail": joiners auto-start
		this.onMission = null;    // ( peerId, payload ) — shared guide/quest progress
		this.onChat = null;       // ( peerId, payload ) — public room chat
		this.onStatus = null;     // () => void — roster/host-gate changed
		this._sendAcc = 0;
		this._mid = 0;
		this._seenMids = new Set(); // dedupe: every message arrives once per strategy
		this.lastNetError = null;
		this._helloTimer = null;

	}

	get connected() {

		return !! this.room;

	}

	// distinct people in the room (each may hold two peer ids, one per strategy)
	get peerCount() {

		const seen = new Set();
		for ( const p of this.peers.values() ) seen.add( p.sid || p._key );
		return seen.size;

	}

	// the room's display name: ours as host, or whatever the hellos announced
	roomLabel() {

		return this.roomName || this._peerRoomName || null;

	}

	// the explorer cap in force here (hosts know it directly, joiners learn it)
	effectiveMax() {

		return this.role === 'host' ? this.maxPlayers : Math.max( this.maxPlayers, this._peerMax );

	}

	// is the room at its explorer cap? (self + peers >= max)
	roomFull() {

		const max = this.effectiveMax();
		return max > 0 && this.peerCount + 1 >= max;

	}

	// how many signalling sockets are actually OPEN right now (0 = every relay blocked)
	relayOpen() {

		let n = 0;
		for ( const get of [ getNostrSockets, getTorrentSockets, getMqttSockets ] ) {

			try {

				for ( const s of Object.values( get() || {} ) ) if ( s && s.readyState === 1 ) n ++;

			} catch ( e ) { /* strategy not loaded */ }

		}
		return n;

	}

	// Bind (or re-bind after a game restart) to a live App. Safe to call repeatedly.
	attach( app ) {

		this.app = app;

	}

	attachRemote( remote ) {

		if ( this.remote && this.remote !== remote ) this.remote.dispose();
		this.remote = remote;
		remote?.bindNet?.( this ); // peers resolve their cottage through the room roster
		// replay known peers so a fresh RemotePlayers isn't empty
		if ( remote ) for ( const [ id, p ] of this.peers ) remote.addPeer( id, p );

	}

	// opts: { code } re-occupies an existing draft room as its host (same room id);
	// { roomName, maxPlayers } are announced to joiners in the hello
	async host( { code = null, roomName = null, maxPlayers = 0 } = {} ) {

		// already hosting this session: keep the room; anything else (a stale auto-resume,
		// a previous join) is left first so the new code is the room we actually announce
		if ( this.room && this.role === 'host' && ( ! code || this.code === String( code ).trim().toUpperCase() ) ) return this.code;
		if ( this.room ) await this.leave();
		code = code ? String( code ).trim().toUpperCase() : makeRoomCode();
		if ( ! /^[A-Z2-9]{4,6}$/.test( code ) ) throw new Error( 'bad room code' );
		this.roomName = roomName ? String( roomName ).slice( 0, 24 ) : null;
		this.maxPlayers = Math.max( 0, Math.min( 12, Math.floor( maxPlayers ) || 0 ) );
		this._peerRoomName = null;
		this._peerMax = 0;
		await this._join( code );
		this.code = code;
		this.role = 'host';
		saveRoom( code, 'host', { name: this.roomName, max: this.maxPlayers } );
		return code;

	}

	async join( code ) {

		code = String( code || '' ).trim().toUpperCase();
		if ( ! /^[A-Z2-9]{4,6}$/.test( code ) ) throw new Error( 'Room codes are 4-6 letters/numbers' );
		if ( this.room && this.code === code ) return code; // already in this room
		if ( this.room ) await this.leave();
		this._peerRoomName = null;
		this._peerMax = 0;
		await this._join( code );
		this.code = code;
		this.role = 'join';
		saveRoom( code, 'join' );
		return code;

	}

	// re-enter a saved room without minting a new code (same room id = same room)
	async resume( code, role = 'join', { roomName = null, maxPlayers = 0 } = {} ) {

		if ( this.room ) {

			// a live room already matches or beats the saved one — only re-join when
			// the saved code differs (the user hosted a different room since)
			if ( this.code === String( code || '' ).trim().toUpperCase() ) return this.code;
			await this.leave();

		}
		code = String( code || '' ).trim().toUpperCase();
		if ( ! /^[A-Z2-9]{4,6}$/.test( code ) ) throw new Error( 'bad room code' );
		// fall back to whatever the saved record knows — auto-resume may not pass them
		const prev = loadSavedRoom();
		const rname = roomName || ( prev?.code === code ? prev.name : null );
		const rmax = maxPlayers || ( prev?.code === code ? prev.max : 0 );
		this.roomName = rname ? String( rname ).slice( 0, 24 ) : null;
		this.maxPlayers = Math.max( 0, Math.min( 12, Math.floor( rmax ) || 0 ) );
		this._peerRoomName = null;
		this._peerMax = 0;
		await this._join( code );
		this.code = code;
		this.role = role === 'host' ? 'host' : 'join';
		saveRoom( code, this.role, { name: this.roomName, max: this.maxPlayers } );
		return code;

	}

	async _join( code ) {

		// a previous attempt may have left strategy rooms half-open: leave cleanly first
		if ( this.rooms.length ) await this.leave();
		const roomId = 'tw-' + code.toLowerCase();
		// nostr: many public relays, raised redundancy so restrictive networks still find one.
		// torrent: BitTorrent trackers — a completely different signalling network as backup.
		// each strategy is wired independently: if one throws, the room still works on the other
		const specs = [
			{ tag: 'n', join: () => joinNostr( { appId: APP_ID, relayConfig: { redundancy: 15 } }, roomId ) },
			{ tag: 't', join: () => joinTorrent( { appId: APP_ID, relayConfig: { redundancy: 5 } }, roomId ) },
			// MQTT brokers are a third, independent signalling network: on networks where
			// both nostr relays and torrent trackers are filtered, peers can still meet
			{ tag: 'm', join: () => joinMqtt( { appId: APP_ID }, roomId ) },
		];
		this.rooms = [];
		for ( const s of specs ) {

			let room;
			try {

				room = s.join();

			} catch ( e ) {

				console.warn( '[Net] strategy ' + s.tag + ' unavailable:', e );
				continue;

			}
			const say = room.makeAction( 'tw:hi' );
			const state = room.makeAction( 'tw:st' );
			const ev = room.makeAction( 'tw:ev' );
			const chat = room.makeAction( 'tw:ch' );
			const key = ( pid ) => s.tag + ':' + pid;
			say.onMessage = ( d, { peerId } ) => this._onHello( key( peerId ), d );
			state.onMessage = ( d, { peerId } ) => {

				this.live.set( key( peerId ), { ing: !! ( d && d.ing ), at: performance.now() } );
				if ( this.remote ) this.remote.onState( key( peerId ), d );

			};
			ev.onMessage = ( d, { peerId } ) => {

				if ( ! this._dedupe( d ) ) return;
				// "sail" works even before a game/App exists (main-menu auto-start)
				if ( d && d.k === 'sail' ) this.onSail?.();
				// shared mission progress (guide stages + side quests)
				if ( d && d.k === 'msn' ) this.onMission?.( key( peerId ), d );
				if ( this.remote ) this.remote.onEvent( key( peerId ), d );

			};
			chat.onMessage = ( d, { peerId } ) => {

				if ( ! this._dedupe( d ) ) return;
				const t = String( d?.t || '' ).trim().slice( 0, 200 );
				if ( t ) this.onChat?.( key( peerId ), { text: t, name: String( d?.name || '' ).slice( 0, 16 ) || null } );

			};
			room.onPeerJoin = ( peerId ) => {

				// introduce ourselves directly too — the broadcast hello can race peer setup
				void say.send( this._hello() ).catch( () => {} );
				void say.send( this._hello(), { target: peerId } ).catch( () => {} );

			};
			room.onPeerLeave = ( peerId ) => this._onPeerLeave( key( peerId ) );
			// surface peer-connection failures (usually ICE/NAT — needs TURN to fix)
			room.onJoinError = ( e ) => {

				console.warn( '[Net] peer connection failed (' + s.tag + '):', e?.error || e );
				this.lastNetError = e?.error || String( e );
				this.onStatus?.();

			};
			this.rooms.push( { tag: s.tag, room, say, state, ev, chat } );

		}
		if ( ! this.rooms.length ) throw new Error( 'no signalling strategy available' );
		this.room = this.rooms[ 0 ].room;
		// re-announce every 5 s even from the main menu: net.update() only runs in-game,
		// so without this a lobby-waiting peer's hello can be lost and never retried
		this._helloTimer = setInterval( () => {

			if ( ! this.rooms.length ) return;
			const hello = this._hello();
			for ( const r of this.rooms ) void r.say.send( hello ).catch( () => {} );
			this.onStatus?.(); // keep the roster + relay-link count fresh while idling in the lobby

		}, 5000 );
		const hello = this._hello();
		for ( const r of this.rooms ) void r.say.send( hello ).catch( () => {} );

	}

	setIdentity( { name, file, tint, pic } ) {

		this.selfName = name || this.selfName;
		this.selfChar = { file, tint, pic };

	}

	_hello() {

		return {
			v: 1,
			name: this.selfName || 'Explorer',
			color: this.selfColor | 0,
			sid: this.sid,
			adm: this.role === 'host' ? 1 : 0, // room admin: joiners wait for them to set sail
			rname: this.roomName || null,   // the room's display name (hosts announce it)
			max: this.maxPlayers || 0,      // explorer cap (0 = uncapped)
			model: this.selfChar?.file || null,
			tint: this.selfChar?.tint ?? null,
			pic: this.selfChar?.pic || null,
		};

	}

	_onHello( peerKey, d ) {

		if ( ! d || typeof d !== 'object' ) return;
		const name = String( d.name || 'Explorer' ).slice( 0, 16 );
		const color = ( d.color | 0 ) >>> 0;
		const info = {
			name, color,
			sid: typeof d.sid === 'string' ? d.sid.slice( 0, 40 ) : null,
			_key: peerKey,
			adm: d.adm ? 1 : 0,
			model: typeof d.model === 'string' ? d.model.slice( 0, 64 ) : null,
			tint: Number.isInteger( d.tint ) ? d.tint : null,
			pic: typeof d.pic === 'string' && d.pic.startsWith( 'data:image/' ) ? d.pic.slice( 0, 12000 ) : null,
			rname: typeof d.rname === 'string' ? d.rname.slice( 0, 24 ) : null,
			max: Number.isFinite( d.max ) ? Math.max( 0, Math.min( 12, Math.floor( d.max ) ) ) : 0,
			lastHi: performance.now(),
		};
		// joiners learn the room's name / cap from the first hello that carries them
		if ( info.rname && ! this._peerRoomName ) this._peerRoomName = info.rname;
		if ( info.max > this._peerMax ) this._peerMax = info.max;
		// remember them in the saved-room record so a later auto-resume re-announces them
		if ( this.code && this.role === 'join' && ( info.rname || info.max ) ) {

			const prev = loadSavedRoom();
			if ( !( prev?.code === this.code && prev.name === this._peerRoomName && prev.max === this._peerMax ) ) {

				saveRoom( this.code, 'join', { name: this._peerRoomName, max: this._peerMax } );

			}

		}
		const prev = this.peers.get( peerKey );
		this.peers.set( peerKey, info );
		this.lastNetError = null; // a hello proves the P2P link works
		if ( this.remote ) this.remote.addPeer( peerKey, info );
		if ( ! prev || prev.name !== name ) this.onStatus?.();

	}

	_onPeerLeave( peerKey ) {

		this.peers.delete( peerKey );
		this.live.delete( peerKey );
		if ( this.remote ) this.remote.removePeer( peerKey );
		this.onStatus?.();

	}

	// is the room admin (host) online and actually in-game? joiners may only sail then
	hostReady() {

		const now = performance.now();
		for ( const [ id, p ] of this.peers ) {

			if ( ! p.adm ) continue;
			const l = this.live.get( id );
			if ( l && l.ing && now - l.at < 3000 ) return true;

		}
		return false;

	}

	async leave() {

		const rooms = this.rooms;
		this.rooms = [];
		this.room = null;
		this.role = null;
		if ( this._helloTimer ) { clearInterval( this._helloTimer ); this._helloTimer = null; }
		this.peers.clear();
		this.live.clear();
		clearSavedRoom();
		for ( const r of rooms ) await r.room.leave().catch( () => {} );
		if ( this.remote ) this.remote.clear();
		this.onStatus?.();

	}

	// dedupe messages that arrive once per signalling strategy (same mid on both rooms);
	// mids are sender-scoped (`sid:n`) so two players' counters can't collide
	_dedupe( d ) {

		if ( ! d || typeof d.mid !== 'string' ) return true;
		if ( this._seenMids.has( d.mid ) ) return false;
		this._seenMids.add( d.mid );
		if ( this._seenMids.size > 400 ) this._seenMids.delete( this._seenMids.values().next().value );
		return true;

	}

	// broadcast on every strategy room; `mid` lets receivers drop the duplicate copy
	_broadcast( kind, payload ) {

		const mid = this.sid + ':' + ( ++ this._mid );
		for ( const r of this.rooms ) void r[ kind ].send( { v: 1, mid, ...payload } ).catch( () => {} );

	}

	// discrete gameplay moments (catch, sea find, shared missions) — receivers show a toast/card
	sendEvent( ev ) {

		if ( ! this.rooms.length ) return;
		this._broadcast( 'ev', ev );

	}

	// public room chat — every peer in the room sees it in the top-left log
	sendChat( text ) {

		if ( ! this.rooms.length ) return;
		this._broadcast( 'chat', { t: String( text || '' ).slice( 0, 200 ), name: this.selfName || 'Explorer' } );

	}

	_statePacket() {

		const app = this.app;
		if ( ! app || ! app.player ) return null;
		const p = app.player.position;
		const pl = app.player;
		const pkt = {
			v: 1,
			ing: app.game && app.player ? 1 : 0, // in-game: joiners may sail once the host's flag lands
			p: [ + p.x.toFixed( 2 ), + p.y.toFixed( 2 ), + p.z.toFixed( 2 ) ],
			yaw: + pl.yaw.toFixed( 3 ),
			mode: pl.mode || 'walk',
			sit: pl.mode === 'deck' && pl.sitting ? 1 : 0,
			mv: + Math.hypot( pl.velocity.x, pl.velocity.z ).toFixed( 2 ),
		};
		const b = app.boatCtl;
		if ( b && b.driven ) {

			const q = b.quaternion;
			pkt.boat = [
				+ b.position.x.toFixed( 2 ), + b.position.y.toFixed( 2 ), + b.position.z.toFixed( 2 ),
				+ q.x.toFixed( 4 ), + q.y.toFixed( 4 ), + q.z.toFixed( 4 ), + q.w.toFixed( 4 ),
				+ b.throttle.toFixed( 2 ), + b.rpm.toFixed( 2 ),
			];

		}
		return pkt;

	}

	update( dt ) {

		if ( ! this.rooms.length ) return;
		this._sendAcc += dt;
		if ( this._sendAcc >= 0.05 ) {

			this._sendAcc = 0;
			const pkt = this._statePacket();
			if ( pkt ) for ( const r of this.rooms ) void r.state.send( pkt ).catch( () => {} );

		}
		// host-gate transitions drive the MP panel's Set sail button
		const hr = this.hostReady();
		if ( hr !== this._hostReady ) {

			this._hostReady = hr;
			this.onStatus?.();

		}
		if ( this.remote ) this.remote.update( dt );

	}

}
