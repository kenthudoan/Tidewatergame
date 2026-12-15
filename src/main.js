import './core/BenchSeed.js';
import { UI } from './ui/UI.js';
import { loadChar, tintCss } from './net/characters.js';
import { homeNameFor, homeNameForPeer } from './net/homes.js';
import { roomSuffix } from './core/saveScope.js';
import { upsertRoom } from './net/rooms.js';

if ( new URLSearchParams( location.search ).has( 'debug' ) ) document.documentElement.classList.add( 'tw-debug' );

// ?bench runs in background tabs too (automation): rAF does not fire in a hidden page
if ( /[?&]bench\b/.test( location.search ) ) {

	const raf = window.requestAnimationFrame.bind( window ), caf = window.cancelAnimationFrame.bind( window );
	window.requestAnimationFrame = ( cb ) => document.visibilityState === 'hidden' ? setTimeout( () => cb( performance.now() ), 16 ) : raf( cb );
	window.cancelAnimationFrame = ( id ) => ( clearTimeout( id ), caf( id ) );

}

const ui = new UI();
const qs = new URLSearchParams( location.search );
window.__ui = ui;

// The main menu opens the same settings panel the pause menu uses: it is built here against the
// inert stand-in from SettingsApp.js, then rebuilt against the live app in startGame().
let menuState = null;

// ── multiplayer ────────────────────────────────────────────────────────────
// One TideNet for the whole session (the room survives game restarts); each new
// App gets a fresh RemotePlayers bound through attachRemote(). Loaded lazily so
// the trystero bundle only downloads when somebody opens the MP panel.
let net = null;
let netModule = null;

async function ensureNet() {

	if ( ! netModule ) netModule = await import( './net/Net.js' );
	if ( ! net ) {

		net = new netModule.TideNet();
		net.onStatus = () => refreshNetStatus();
		// host's "Set sail" pulls everyone still at the menu into loading with them
		net.onSail = () => {

			if ( window.__app ) return; // already in game (or loading): don't restart
			void startGame( { fresh: false, settings: ui.mainMenuSettings, _sail: true } );

		};
		// shared missions: a room-mate's guide stages / side quests apply here too (co-op)
		net.onMission = ( peerId, d ) => {

			const g = window.__app?.game;
			if ( ! g ) return;
			if ( d?.g ) g.guide?.applyRemote?.( d.g );
			if ( d?.q ) g.quests?.applyRemote?.( d.q );

		};
		// public room chat → the in-game HUD log (top left); works once a game is running
		net.onChat = ( peerId, d ) => {

			const hud = window.__app?.game?.hud;
			if ( ! hud?.pushChat ) return;
			const p = net.peers.get( peerId );
			const tint = p?.tint ?? p?.color ?? 0;
			hud.pushChat( {
				name: p?.name || d?.name || 'Explorer',
				color: tintCss( tint ),
				text: d?.text || '',
			} );

		};

	}
	return net;

}

// draft-list sync: the rooms panel mirrors whatever room is live right now
// (name/cap learned from hellos trickle in after joining — upsert on change only)
let _draftSync = '';
function syncDraftRoom() {

	if ( ! net?.connected || ! net.code ) { _draftSync = ''; return; }
	const sig = [ net.code, net.role, net.roomLabel() || '', net.effectiveMax() ].join( '|' );
	if ( sig === _draftSync ) return;
	_draftSync = sig;
	upsertRoom( {
		code: net.code,
		name: net.roomLabel() || net.code,
		role: net.role,
		max: net.effectiveMax(),
	} );

}

function refreshNetStatus() {

	syncDraftRoom();
	if ( ! net?.connected ) {

		ui.setNetConnected?.( false );
		ui.setNetPlayEnabled?.( true ); // solo play is always allowed
		const saved = netModule?.loadSavedRoom?.();
		ui.setNetStatus?.( saved ? `Saved room ${ saved.code } — rejoining automatically` : '' );
		ui.setNetPeers?.( [] );
		return;

	}
	ui.setNetConnected?.( true, net.code );
	const n = net.peerCount;
	// joiners wait for the host (room admin) to be online and in-game; the host sails first
	const canSail = net.role === 'host' || net.hostReady();
	const max = net.effectiveMax();
	// a joiner is only locked out when the room is already over the cap
	// (self + remotes > max); at-cap members sail fine, newcomers see "full"
	const overCap = max > 0 && net.peerCount + 1 > max;
	// the host always sails — "full" only locks out extra joiners
	ui.setNetPlayEnabled?.( canSail && ( net.role === 'host' || ! overCap ) );
	const netErr = net.lastNetError && n === 0 ? ' — peers unreachable: some networks block P2P' : '';
	const relays = net.relayOpen?.() ?? -1;
	const relayTxt = relays === 0 ? ' · 0 relay links — check adblock/VPN/firewall' : relays > 0 ? ` · ${ relays } relay links` : '';
	const label = net.roomLabel() ? `${ net.roomLabel() } (${ net.code })` : `Room ${ net.code }`;
	const who = `${ n + 1 } explorer${ n === 1 ? '' : 's' }`;
	const roomTxt = overCap
		? `${ label } · PENUH — max ${ max } pemain${ netErr }${ relayTxt }`
		: canSail
			? `${ label } · ${ who }` + ( n ? ' — have fun out there' : ' — share the code' ) + netErr + relayTxt
			: `${ label } · Menunggu Host masuk ke dalam gameplay${ netErr }${ relayTxt }`;
	ui.setNetStatus?.( roomTxt );
	// room roster: yourself first, then everyone who said hello — deduped by session id
	// (the same player is reachable over both signaling strategies = two peer ids)
	const char = loadChar();
	const list = [ { name: net.selfName || char.name, pic: char.pic, you: true, house: homeNameFor( net ) } ];
	const seenIds = new Set();
	for ( const [ id, p ] of net.peers ) {

		const k = p.sid || id;
		if ( seenIds.has( k ) ) continue;
		seenIds.add( k );
		list.push( { name: p.name, pic: p.pic, house: homeNameForPeer( net, p ) } );

	}
	ui.setNetPeers?.( list );

}

// the host pressed "Set sail": everyone still at the menu comes aboard automatically
async function autoResumeRoom() {

	const saved = netModule?.loadSavedRoom?.();
	if ( ! saved ) return;
	try {

		const n = await ensureNet();
		await n.resume( saved.code, saved.role, { roomName: saved.name, maxPlayers: saved.max } );
		const char = loadChar();
		n.setIdentity( { name: char.name, file: char.file, tint: char.tint, pic: char.pic } );
		refreshNetStatus();

	} catch ( error ) {

		console.warn( '[Net] could not rejoin saved room', error );

	}

}

ui.onNetHost = async ( { name, roomName = null, maxPlayers = 0, code = null } ) => {

	const n = await ensureNet();
	const char = loadChar();
	n.setIdentity( { name, file: char.file, tint: char.tint, pic: char.pic } );
	// `code` re-occupies an existing draft room (resume); otherwise a fresh code is minted
	const newCode = await n.host( { code, roomName, maxPlayers } );
	upsertRoom( { code: newCode, name: roomName || newCode, role: 'host', max: maxPlayers } );
	refreshNetStatus();
	return newCode;

};

ui.onNetJoin = async ( { name, code } ) => {

	const n = await ensureNet();
	const char = loadChar();
	n.setIdentity( { name, file: char.file, tint: char.tint, pic: char.pic } );
	await n.join( code );
	// name: null keeps any name the draft already knows; the real room name
	// arrives with the host's hello → syncDraftRoom fills it in
	upsertRoom( { code: n.code, name: null, role: 'join' } );
	refreshNetStatus();
	return n.code;

};

ui.onNetLeave = async () => {

	await net?.leave();
	refreshNetStatus();

};

async function startGame( { fresh = false, settings = ui.mainMenuSettings, benchmark = false, _sail = false, solo = false } = {} ) {

	// the solo buttons mean solo: a room may still be silently rejoined from the
	// saved code — leave it first so the session pins the solo save keys, the
	// fresh-wipe below hits the solo save, and no ghost player stays in the room
	if ( solo && net?.connected ) {

		try { await net.leave(); } catch ( e ) { /* already gone */ }
		refreshNetStatus();

	}

	// room joiners may not sail before the host (room admin) is online and in-game
	// (_sail: the host's own broadcast already proves they're sailing — don't re-gate it)
	if ( ! _sail && net?.connected && net.role === 'join' && ! net.hostReady() ) {

		ui.setNetStatus?.( 'Menunggu Host masuk ke dalam gameplay — tunggu sebentar' );
		ui._initMpPanel?.();
		ui._showMainMenuPanel?.( 'multiplayer' );
		return;

	}
	if ( ui._settingsPage ) ui.closeSettings();
	ui.hideMainMenu();
	ui.showLoader();
	if ( fresh ) {

		try {

			// fresh start wipes the save scoped to the current room (solo keys stay untouched)
			const suf = roomSuffix();
			localStorage.removeItem( 'tidewater.save.v1' + suf );
			localStorage.removeItem( 'tidewater.guide' + suf );
			localStorage.removeItem( 'tidewater.quests.v1' + suf );

		} catch ( error ) {

			console.error( '[Startup] unable to reset saved progress', error );
			ui.setLoadingError( 'Could not reset saved progress. Check browser storage and retry.' );
			return;

		}

	}

	try {

		const { App } = await import( './App.js' );
		const app = new App();
		window.__app = app;
		await app.init( ( p, text, until, done, total ) => {

			ui.setLoading( p, text, until );
			if ( done !== undefined && total > 0 ) ui.setLoadingDetail( done, total );

		} );
		if ( app.audio ) {

			app.audio.setMasterVolume( settings.volume );
			app.audio.setMuted( settings.muted );

		}
		app.settings.exposure = 0.55 * Math.pow( 2, settings.exposure );
		app.groundBounce.value = settings.bounce;
		app.post.params.aoStrength.value = settings.ao;
		app.post.autoExposure.enabled.value = settings.autoExposure ? 1 : 0;
		app.post.params.warmth.value = settings.warmth;
		if ( app.caustics ) app.caustics.strength.value = settings.caustics;
		app.post.params.bloom.value = settings.bloom;
		app.post.params.grain.value = settings.grain;
		app.post.params.sharpen.value = settings.sharpen;
		app.post.params.saturation.value = settings.saturation;
		app.post.params.contrast.value = settings.contrast;
		app.post.params.vignette.value = settings.vignette;
		if ( app.post.motionBlur ) app.post.motionBlur.shutter.value = settings.motionBlur;
		if ( app.post.flare ) app.post.flare.strength.value = settings.flare;
		app.post.aaMode = settings.aa > 0 ? 'taa' : 'none';
		if ( settings.aa > 0 ) app.post.taau.jitterPhaseOverride = settings.aa;
		app.waterMaterial.params.ssr.value = settings.ssr ? 1 : 0;
		if ( app.settings.renderScale !== settings.renderScale ) app.setRenderScale( settings.renderScale );
		app.shadows.enabled = settings.shadows;
		app.settings.sunAzimuth = settings.sunAzimuth ?? 0;
		if ( app.clouds ) {

			app.clouds.coverage.value = settings.clouds ?? app.clouds.coverage.value;
			if ( app.clouds.cirrus && settings.cirrus !== undefined ) app.clouds.cirrus.value = settings.cirrus;

		}
		if ( app.haze ) {

			app.haze.density.value = settings.haze ?? app.haze.density.value;
			app.haze.shafts.value = settings.shafts ?? app.haze.shafts.value;

		}
		if ( app.airMotes && settings.air !== undefined ) app.airMotes.intensity.value = settings.air;
		if ( app.breakers ) {

			if ( settings.spray !== undefined ) app.breakers.params.spray.value = settings.spray;
			if ( settings.lip !== undefined ) app.breakers.params.sheet.value = settings.lip;

		}
		if ( app.wake ) {

			if ( settings.wakeHeight !== undefined ) app.wake.amplitude.value = settings.wakeHeight;
			if ( settings.wakeFoam !== undefined ) app.wake.foamGain.value = settings.wakeFoam;

		}
		if ( app.fft ) {

			if ( settings.wind !== undefined ) app.fft.local.windSpeed = settings.wind;
			if ( settings.windDir !== undefined ) app.fft.local.windDirection = settings.windDir;
			if ( settings.fetch !== undefined ) app.fft.local.fetch = settings.fetch;
			if ( settings.swell !== undefined ) app.fft.swell.scale = settings.swell;
			if ( settings.chop !== undefined ) app.fft.choppiness.value = settings.chop;
			app.fft.updateSpectrumUniforms();

		}
		if ( app.shore ) {

			if ( settings.surf !== undefined ) app.shore.amplitude.value = settings.surf;
			if ( settings.period !== undefined ) app.shore.period.value = settings.period;
			if ( settings.gamma !== undefined ) app.shore.gamma.value = settings.gamma;
			if ( settings.curl !== undefined ) app.shore.curl.value = settings.curl;

		}
		if ( settings.camMode ) app.player.camMode = settings.camMode;
		if ( settings.sensitivity !== undefined ) {

			app.settings.sensitivity = settings.sensitivity;
			app.player.lookSens = settings.sensitivity;
			if ( app.fly ) app.fly.lookSens = settings.sensitivity;

		}
		if ( settings.fov ) {

			app.camera.fov = settings.fov;
			app.camera.updateProjectionMatrix();

		}

		// multiplayer: bind the session room + a fresh RemotePlayers to this app
		try {

			const n = await ensureNet();
			const { RemotePlayers } = await import( './game/RemotePlayers.js' );
			n.attach( app );
			n.attachRemote( new RemotePlayers( app ) );
			app.net = n;

			// everyone washes ashore on the same beach — no assigned cottage;
			// the player builds their own (Survival.js Builder)

		} catch ( error ) {

			console.warn( '[Net] multiplayer unavailable', error );

		}
		const { AppUI } = await import( './ui/AppUI.js' );
		if ( ui.tabs.size ) ui.resetPanel(); // drop the panel the main menu built against the stand-in
		app.ui = new AppUI( app, ui );
		ui.onUiClick = () => { if ( app.audio ) app.audio.uiClick(); };
		replayMenuSettings( app );
		menuState = null;
		ui.onPauseToggle = ( paused ) => {

			app.setPaused( paused );
			// leaving the pause menu is a click: grab the pointer again so one Esc in, one Esc out
			if ( ! paused ) app.input.requestLock();

		};
		// pause menu → "Go to Main Menu": flush the save, then reload back to the title screen
		ui.onExitToMenu = () => {

			try { app.game?.state?.save(); }
			catch ( error ) { console.warn( '[Exit] unable to save progress', error ); }

		};
		ui.setLoading( 1, 'Ready' );
		await ui.hideLoader();

		// frame-time benchmark and reference shots (see core/Bench.js): it drives the frames itself
		if ( benchmark ) {

			window.__bench = new ( await import( './core/Bench.js' ) ).Bench( app );
			if ( qs.has( 'auto' ) ) window.__job = window.__bench.auto( qs.get( 'auto' ), { runs: Number( qs.get( 'runs' ) ) || 1 } );
			if ( qs.has( 'wdbg' ) && app.waterMaterial ) app.waterMaterial.debugMode.value = Number( qs.get( 'wdbg' ) );
			if ( qs.has( 'shots' ) ) window.__job = window.__bench.shots( qs.get( 'shots' ).split( ',' ), { tag: qs.get( 'tag' ) || 'shot', dt: Number( qs.get( 'dt' ) ) || 0, seq: Number( qs.get( 'seq' ) ) || 1, every: Number( qs.get( 'every' ) ) || 1 } );

		} else {

			app.start();
			// room admin broadcasts "sail" so waiting joiners load in at the same time
			if ( net?.role === 'host' ) net.sendEvent( { k: 'sail' } );
			ui.showStartOverlay( () => {

				app.input.requestLock();
				if ( app.audio ) void app.audio.resume().then( () => app.audio.startCue() );

			} );

		}

	} catch ( error ) {

		console.error( error );
		ui.setLoadingError( 'Something went wrong: ' + error.message );

	}

}

// Menu-session edits to settings that are not part of the saved store (ocean, shore, sky, …)
// never reach the engine on their own: the panel the player used was built against the stand-in.
// Re-apply exactly the values that differ from the ones that panel was built with.
function replayMenuSettings( app ) {

	if ( ! menuState ) return;
	const controls = [ ...ui._controls ];
	const apply = ( object, key, value ) => {

		const c = controls.find( ( c ) => c.object === object && c.key === key );
		if ( c ) c.setValue( value );

	};

	const menu = menuState.panel.s;
	for ( const key of Object.keys( menu ) ) {

		if ( menu[ key ] === menuState.s0[ key ] ) continue; // untouched: keep the engine's value
		apply( app.ui.s, key, menu[ key ] );

	}

	// sun azimuth binds straight to app.settings, not to the plain value table
	if ( menuState.stub.settings.sunAzimuth !== menuState.s0.sunAzimuth ) apply( app.settings, 'sunAzimuth', menuState.stub.settings.sunAzimuth );

}

if ( qs.has( 'bench' ) ) {

	void startGame( { benchmark: true } );

} else {

	void ( async () => {

		await ui.showStartGate();
		// "Go to Main Menu" reloads the page with this flag set: skip the intro
		// replay and go straight back to the title screen
		let skipIntro = false;
		try { skipIntro = sessionStorage.getItem( 'tw.skipIntro' ) === '1'; sessionStorage.removeItem( 'tw.skipIntro' ); } catch ( e ) {}
		if ( ! skipIntro ) await ui.showBootIntro();
		ui.setLoading( 1, 'Title screen ready' );
		await ui.hideLoader();
		// before the game exists the interface borrows the main menu's click sample
		ui.onUiClick = () => ui._playMainMenuSound();
		// the terms page gates the title menu (once; remembered in localStorage)
		await ui.showTerms();
		// character creation: name + look, saved permanently (skipped once it exists)
		await ui.showCharCreate();
		// the main menu opens the same settings panel as the pause menu: build it before the menu
		const { AppUI } = await import( './ui/AppUI.js' );
		const { createSettingsApp } = await import( './ui/SettingsApp.js' );
		const stub = createSettingsApp( ui );
		const panel = new AppUI( stub, ui );
		menuState = { panel, stub, s0: { ...panel.s, sunAzimuth: stub.settings.sunAzimuth } };
		ui.showMainMenu( ( options ) => void startGame( options ) );
		refreshNetStatus();
		void autoResumeRoom(); // saved room code → silent rejoin, no recreate needed

	} )().catch( ( error ) => {

		console.error( '[Startup] title sequence failed', error );
		ui.setLoadingError( 'Could not open the title screen: ' + error.message );

	} );

}
