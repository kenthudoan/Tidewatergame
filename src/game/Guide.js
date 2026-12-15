import { STAND } from './FishStand.js';
import { advanceFirstRunMission, EXPLORE_DISTANCE_METERS, FIRST_RUN_STAGE } from './FirstRunMission.js';
import { advanceStoryMission, STORY_STAGE } from './StoryMission.js';
import { WORLD } from '../world/WorldLayout.js';
import { scopedKey } from '../core/saveScope.js';

// A compact first-run objective stays in the lower-left; contextual fishing tips reuse the same panel.

const KEY = 'tidewater.guide';
const key = () => scopedKey( KEY );

// mission stages are ordered: remote progress is only adopted when it is further along
const FIRST_RUN_ORDER = [ FIRST_RUN_STAGE.EXPLORE, FIRST_RUN_STAGE.MEET_JOE, FIRST_RUN_STAGE.CATCH_FIRST_FISH, FIRST_RUN_STAGE.COMPLETE ];
const STORY_ORDER = [ STORY_STAGE.DELIVER_FIRST_CATCH, STORY_STAGE.FIND_REEF, STORY_STAGE.RETURN_TO_JOE, STORY_STAGE.COMPLETE ];

const CSS = /* css */`
.gm-coach { position: absolute; top: calc(64 * var(--tw-u)); right: var(--tw-edge); left: auto; bottom: auto; width: min(calc(252 * var(--tw-u)), calc(100vw - 2 * var(--tw-edge)));
	padding: calc(9 * var(--tw-u)) calc(12 * var(--tw-u)) calc(10 * var(--tw-u));
	border: 1px solid #3b4b50; border-left: 3px solid var(--tw-sun); border-radius: 0 calc(3 * var(--tw-u)) calc(3 * var(--tw-u)) 0;
	color: var(--tw-ink); font: 500 var(--tw-fs-sm) var(--tw-font); line-height: 1.45; letter-spacing: 0.01em;
	background: linear-gradient(180deg, #253238 0%, #1a2529 7%, #111a1e 100%);
	box-shadow: inset 0 1px 0 rgba(255,255,255,0.09), inset 0 -2px 0 #0b1114, 0 6px 18px rgba(0,0,0,0.5);
	pointer-events: none; opacity: 0; transform: translateY(calc(8 * var(--tw-u))); visibility: hidden;
	transition: opacity 240ms var(--tw-ease), transform 300ms var(--tw-ease), visibility 0s linear 300ms; }
.gm-coach.is-on { opacity: 1; transform: none; visibility: visible; transition: opacity 240ms var(--tw-ease), transform 300ms var(--tw-ease), visibility 0s; }
.gm-coach-eyebrow { display: flex; align-items: center; gap: calc(6 * var(--tw-u)); margin-bottom: calc(3 * var(--tw-u));
	font: 700 calc(9 * var(--tw-u)) var(--tw-mono); letter-spacing: 0.24em; text-transform: uppercase; color: var(--tw-sun); }
.gm-coach-eyebrow::before { content: ''; flex: none; width: calc(6 * var(--tw-u)); height: calc(6 * var(--tw-u)); background: var(--tw-sun); transform: rotate(45deg); box-shadow: 0 0 8px rgba(var(--tw-sun-rgb), 0.7); }
.gm-coach-title { display: none; }
.gm-coach-text { display: block; color: var(--tw-ink-2); font-size: var(--tw-fs-sm); }
.gm-coach b { color: #fff; font-weight: 600; }
.gm-coach kbd { font: 700 var(--tw-fs-xs) var(--tw-mono); color: #0d1316; padding: 1px calc(5 * var(--tw-u)); border-radius: 2px;
	border: 1px solid rgba(255,255,255,0.5); background: #dfe9ec; box-shadow: 0 1px 0 rgba(0,0,0,0.5); }
.gm-coach-controls { display: none; }
.gm-coach-controls span { display: inline-flex; align-items: center; gap: calc(4 * var(--tw-u)); }
.gm-coach-progress { display: flex; align-items: center; gap: calc(8 * var(--tw-u)); margin-top: calc(9 * var(--tw-u));
	color: var(--tw-ink-3); font: 600 calc(9.5 * var(--tw-u)) var(--tw-mono); letter-spacing: 0.14em; text-transform: uppercase; }
.gm-coach-progress-track { position: relative; flex: 1; height: calc(5 * var(--tw-u)); background: rgba(0,0,0,0.5); border-radius: 2px; box-shadow: inset 0 0 0 1px var(--tw-line); overflow: hidden; }
.gm-coach-progress-track i { display: block; height: 100%; background: linear-gradient(90deg, rgba(var(--tw-sun-rgb), 0.72), var(--tw-sun));
	transform-origin: left center; box-shadow: 0 0 10px rgba(var(--tw-sun-rgb), 0.5); }

.tw-help-guide { display: flex; align-items: center; gap: var(--tw-4); margin-top: var(--tw-4); padding-top: var(--tw-4); border-top: 1px solid var(--tw-line);
	color: var(--tw-ink-2); font-size: var(--tw-fs-sm); line-height: 1.5; }
.tw-help-guide b { color: var(--tw-ink); }
.tw-help-guide .gm-btn { flex: none; }
@media (max-width: 640px) { .tw-help-guide { flex-direction: column; align-items: flex-start; } .gm-coach { bottom: calc(var(--tw-edge) + 128 * var(--tw-u) + var(--tw-3)); } }
@media (prefers-reduced-motion: reduce) { .gm-coach { transform: none !important; } }
`;

const TIPS = {
	rodOut: 'Hold the <b>left mouse button</b> to wind up and release to cast. Try deeper water, around the pier or over the reef.',
	nibble: 'The bobber is dipping: something is <b>nibbling</b>. Wait until it is <b>pulled under</b>, then click to strike.',
	fishOn: '<b>Hold the left mouse button</b> to reel. When the tension needle nears the <b>red</b>, let go until it settles, then reel again.',
	caught: 'Into the cooler (<kbd>I</kbd>). Sell your catch to <b>Joe</b> at the fish stand by the pier: he is on the map.',
	full: 'Your cooler is <b>full</b>. Sell to Joe, or buy a bigger hold from Marta at the chandlery.',
	boat: 'Your boat. <kbd>E</kbd> to board, <kbd>E</kbd> again at the wheel to drive (<kbd>W</kbd><kbd>S</kbd> throttle, <kbd>A</kbd><kbd>D</kbd> steer). Diesel is sold by Marta.',
	joe: '<b>Joe</b> buys your fish. <kbd>E</kbd> to see what he will pay.',
	marta: '<b>Marta</b> sells upgrades and diesel. <kbd>E</kbd> to see her stock.',
};

const h = ( tag, cls, html ) => {

	const e = document.createElement( tag );
	if ( cls ) e.className = cls;
	if ( html !== undefined ) e.innerHTML = html;
	return e;

};

// compass word for the direction from (x, z) to (tx, tz); north is -z
export function compassWord( x, z, tx, tz ) {

	const a = Math.atan2( tx - x, - ( tz - z ) ); // 0 north, clockwise
	const W = [ 'north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west' ];
	return W[ ( ( Math.round( a / ( Math.PI / 4 ) ) % 8 ) + 8 ) % 8 ];

}

export class Guide {

	constructor( ui, game, minimap = null ) {

		this.ui = ui;
		this.game = game;
		this.minimap = minimap;
		const style = h( 'style' );
		style.textContent = CSS;
		document.head.append( style );

		this.seen = this._load();
		if ( ! Object.values( FIRST_RUN_STAGE ).includes( this.seen.firstRunStage ) ) {

			this.seen.firstRunStage = FIRST_RUN_STAGE.EXPLORE;
			this.seen.firstRunDistance = 0;
			this._save();

		}

		if ( ! Object.values( STORY_STAGE ).includes( this.seen.storyStage ) ) {

			this.seen.storyStage = STORY_STAGE.DELIVER_FIRST_CATCH;
			this._save();

		}

		this._storyUnlocked = this.seen.firstRunStage === FIRST_RUN_STAGE.COMPLETE;
		this._storyCompleteT = 0;
		this._missionDistance = Math.max( 0, Number( this.seen.firstRunDistance ) || 0 );
		this._distanceSaveAt = Math.floor( this._missionDistance / 5 );
		this._lastPos = { x: game.app.player.position.x, z: game.app.player.position.z };
		this._missionToastT = 0;
		this._missionUiT = 0;
		this._renderedStage = null;
		this._questUiT = 0;
		this.coach = h( 'div', 'gm-coach', `<span class="gm-coach-eyebrow"></span><strong class="gm-coach-title"></strong>
			<span class="gm-coach-text"></span>
			<div class="gm-coach-progress" hidden><span class="gm-coach-progress-text"></span><span class="gm-coach-progress-track"><i></i></span></div>
			<div class="gm-coach-controls"></div>` );
		this.coachEyebrow = this.coach.querySelector( '.gm-coach-eyebrow' );
		this.coachTitle = this.coach.querySelector( '.gm-coach-title' );
		this.coachText = this.coach.querySelector( '.gm-coach-text' );
		this.coachControls = this.coach.querySelector( '.gm-coach-controls' );
		this.coachProgress = this.coach.querySelector( '.gm-coach-progress' );
		this.coachProgressText = this.coach.querySelector( '.gm-coach-progress-text' );
		this.coachProgressFill = this.coach.querySelector( '.gm-coach-progress-track i' );
		( ui.hud || ui.root ).append( this.coach );
		if ( this._storyUnlocked ) this._highlightStoryTarget( this.seen.storyStage );

		this._coachT = 0;
		this._queue = [];
		this._prev = { lastCatch: game.state.lastCatch };

	}

	_load() {

		try {

			return JSON.parse( localStorage.getItem( key() ) || '{}' ) || {};

		} catch ( e ) {

			return {};

		}

	}

	_save() {

		try {

			localStorage.setItem( key(), JSON.stringify( this.seen ) );

		} catch ( e ) { /* storage blocked: the guide just shows again next time */ }
		this._syncNet();

	}

	// co-op rooms: every mission change is shared with the room (see applyRemote)
	_syncNet() {

		if ( this._remoteApply ) return;
		const net = this.game && this.game.app && this.game.app.net;
		net?.sendEvent?.( { k: 'msn', g: {
			firstRunStage: this.seen.firstRunStage,
			firstRunDistance: this.seen.firstRunDistance || 0,
			storyStage: this.seen.storyStage,
			storyShared: this.seen.storyShared ? 1 : 0,
		} } );

	}

	// a room-mate's mission state arrived: adopt whichever stage is further along (never regress)
	applyRemote( g ) {

		if ( ! g || typeof g !== 'object' || this._remoteApply ) return;
		let changed = false;
		const fr = FIRST_RUN_ORDER.indexOf( g.firstRunStage );
		if ( fr > FIRST_RUN_ORDER.indexOf( this.seen.firstRunStage ) ) {

			this.seen.firstRunStage = g.firstRunStage;
			changed = true;

		}
		const fd = Math.max( 0, Number( g.firstRunDistance ) || 0 );
		if ( fd > ( this.seen.firstRunDistance || 0 ) ) {

			this.seen.firstRunDistance = fd;
			this._missionDistance = Math.max( this._missionDistance, fd );
			this._distanceSaveAt = Math.max( this._distanceSaveAt, Math.floor( fd / 5 ) );
			changed = true;

		}
		const ss = STORY_ORDER.indexOf( g.storyStage );
		if ( ss > STORY_ORDER.indexOf( this.seen.storyStage ) ) {

			this.seen.storyStage = g.storyStage;
			changed = true;

		}
		// the partner reached "return to Joe": the catch that proves the reef is theirs,
		// so any fish sold here completes the story leg for the whole room
		if ( ss >= STORY_ORDER.indexOf( STORY_STAGE.RETURN_TO_JOE ) ) {

			if ( ! this.seen.storyShared ) { this.seen.storyShared = 1; changed = true; }
			this.seen.storyFishId = null;

		}
		if ( ! changed ) return;
		this._remoteApply = true;
		try {

			if ( this.seen.firstRunStage === FIRST_RUN_STAGE.COMPLETE ) this._storyUnlocked = true;
			if ( this.seen.storyStage === STORY_STAGE.COMPLETE ) this._storyCompleteT = 10;
			this._renderedStage = null;
			this._missionUiT = 0;
			this._storyUiT = 0;
			this._highlightStoryTarget( this.seen.storyStage );
			this._save();

		} finally {

			this._remoteApply = false;

		}

	}

	_setStage( stage ) {

		this.seen.firstRunStage = stage;
		this.seen.firstRunDistance = this._missionDistance;
		this._renderedStage = null;
		this._current = null;
		this._queue.length = 0;
		this._missionToastT = stage === FIRST_RUN_STAGE.COMPLETE ? 6 : 0;
		if ( this.minimap ) this.minimap.highlight( stage === FIRST_RUN_STAGE.MEET_JOE ? [ 'joe' ] : [] );
		this._save();

	}

	_setStoryStage( stage ) {

		this.seen.storyStage = stage;
		this._renderedStage = null;
		this._storyUiT = 0;
		if ( stage === STORY_STAGE.COMPLETE ) this._storyCompleteT = 10;
		this._highlightStoryTarget( stage );
		this._save();

	}

	_highlightStoryTarget( stage ) {

		if ( ! this.minimap ) return;
		this.minimap.highlight( stage === STORY_STAGE.DELIVER_FIRST_CATCH || stage === STORY_STAGE.RETURN_TO_JOE
			? [ 'joe' ]
			: stage === STORY_STAGE.FIND_REEF ? [ 'reef', 'boat' ] : [] );

	}

	_unlockStory() {

		this._storyUnlocked = true;
		this._highlightStoryTarget( this.seen.storyStage );

	}

	onFishSold( result, fish = [] ) {

		if ( ! result || ! Number.isFinite( result.count ) || result.count < 1 ) return;
		if ( ! this._storyUnlocked && this.seen.firstRunStage === FIRST_RUN_STAGE.COMPLETE ) this._unlockStory();
		if ( ! this._storyUnlocked ) return;
		const stage = this.seen.storyStage;
		if ( stage !== STORY_STAGE.DELIVER_FIRST_CATCH && stage !== STORY_STAGE.RETURN_TO_JOE ) return;
		// co-op: once a room-mate proved the reef, any fish sold here finishes the story
		const shared = stage === STORY_STAGE.RETURN_TO_JOE && !! this.seen.storyShared;
		const questFishId = shared ? null : this.seen.storyFishId;
		const soldFishId = shared ? ( fish.find( ( item ) => item.id )?.id ?? null )
			: ( fish.find( ( item ) => item.id === questFishId )?.id ?? null );
		const nextStage = shared ? STORY_STAGE.COMPLETE
			: advanceStoryMission( stage, { soldFish: true, soldFishId, questFishId } );
		if ( nextStage === STORY_STAGE.COMPLETE ) this.seen.storyFishId = null;
		if ( nextStage !== stage ) this._setStoryStage( nextStage );

	}

	onFishCaught( info, { reef = false, fishId = null } = {} ) {

		if ( ! info || ! info.kept || ! reef ) return;
		if ( ! this._storyUnlocked && this.seen.firstRunStage === FIRST_RUN_STAGE.COMPLETE ) this._unlockStory();
		if ( ! this._storyUnlocked || this.seen.storyStage !== STORY_STAGE.FIND_REEF ) return;
		this.seen.storyFishId = fishId;
		this._setStoryStage( advanceStoryMission( STORY_STAGE.FIND_REEF, { reefCatch: true } ) );

	}

	_showMission( stage, p ) {

		let title, text, controls, progress = null;
		if ( stage === FIRST_RUN_STAGE.EXPLORE ) {

			title = 'A new start in Tidewater';
			text = 'You start on the path up from the west beach. Follow it north into the village and find your bearings before your first job.';
			controls = '<span><kbd>W A S D</kbd> Move</span><span><kbd>Shift</kbd> Run</span><span><kbd>E</kbd> Interact</span>';
			progress = Math.min( 1, this._missionDistance / EXPLORE_DISTANCE_METERS );
			this.coachProgressText.textContent = `${ Math.floor( Math.min( EXPLORE_DISTANCE_METERS, this._missionDistance ) )} / ${ EXPLORE_DISTANCE_METERS } m`;

		} else if ( stage === FIRST_RUN_STAGE.MEET_JOE ) {

			const distance = Math.round( Math.hypot( STAND.x - p.position.x, STAND.z - p.position.z ) );
			title = 'Find Joe at the pier';
			text = `The village is quiet after a hard storm. Ask Joe what work needs doing · ${ distance } m ${ compassWord( p.position.x, p.position.z, STAND.x, STAND.z ) }.`;
			controls = '<span><kbd>W A S D</kbd> Move</span><span><kbd>E</kbd> Talk</span>';

		} else if ( stage === FIRST_RUN_STAGE.CATCH_FIRST_FISH ) {

			title = "Joe's first order";
			text = 'The market needs a fresh catch. Fish from the pier, beach or boat.';
			controls = '<span><kbd>R</kbd> Rod</span><span><kbd>Hold LMB</kbd> Cast / reel</span>';

		} else {

			title = 'First catch landed';
			text = "Joe is waiting at the fish stand. Bring him your catch to learn why the reef has gone quiet.";
			controls = '<span><kbd>I</kbd> Backpack</span><span><kbd>E</kbd> Talk to vendors</span>';

		}

		this.coachEyebrow.textContent = stage === FIRST_RUN_STAGE.COMPLETE ? 'Mission complete' : 'Objective';
		this.coachTitle.textContent = title;
		this.coachText.textContent = text;
		this.coachControls.innerHTML = controls;
		this.coachProgress.hidden = progress === null;
		if ( progress !== null ) this.coachProgressFill.style.transform = `scaleX(${ progress })`;
		this.coach.classList.add( 'is-on' );
		this._renderedStage = stage;

	}

	_showStoryMission( stage, p ) {

		const distanceTo = ( x, z ) => Math.round( Math.hypot( x - p.position.x, z - p.position.z ) );
		let title, text, controls, eyebrow;
		if ( stage === STORY_STAGE.DELIVER_FIRST_CATCH ) {

			eyebrow = 'Story · Chapter 1';
			title = 'The last order';
			text = this.game.state.fishHeld
				? "Joe's market is nearly empty. Sell him a fish and he'll tell you what happened to the reef."
				: "Joe's market is nearly empty. Catch a fish, then bring it to his stand by the pier.";
			controls = '<span><kbd>R</kbd> Rod</span><span><kbd>I</kbd> Backpack</span><span><kbd>E</kbd> Talk to Joe</span>';

		} else if ( stage === STORY_STAGE.FIND_REEF ) {

			eyebrow = 'Story · Chapter 2';
			title = 'Where the fish went';
			const distance = distanceTo( WORLD.reef.center.x, WORLD.reef.center.z );
			text = distance <= WORLD.reef.radius + 10
				? "The old reef is still alive. Cast into its waters and land a fish for Joe."
				: `A storm scattered the reef's channel markers. Find the reef ${ distance } m away and bring back a fish from its waters.`;
			controls = '<span><kbd>E twice</kbd> Board / take helm</span><span><kbd>W</kbd> Throttle</span><span><kbd>A / D</kbd> Steer</span><span><kbd>R</kbd> Fish</span>';

		} else if ( stage === STORY_STAGE.RETURN_TO_JOE ) {

			eyebrow = 'Story · Chapter 3';
			title = 'Proof from the reef';
			const distance = distanceTo( STAND.x, STAND.z );
			text = `You found fish beyond the old marker. Bring your catch back to Joe at the pier · ${ distance } m ${ compassWord( p.position.x, p.position.z, STAND.x, STAND.z ) }.`;
			controls = '<span><kbd>E</kbd> Leave helm / step ashore</span><span><kbd>E</kbd> Talk to Joe</span>';

		} else {

			eyebrow = 'Tidewater · Story complete';
			title = 'A new season';
			text = "Joe's market is open again. The island is yours: fill your fish log, chase records and upgrade your boat for the deep.";
			controls = '<span><kbd>I</kbd> Fish log</span><span><kbd>E</kbd> Boat & vendors</span>';

		}

		this.coachEyebrow.textContent = eyebrow;
		this.coachTitle.textContent = title;
		this.coachText.textContent = text;
		this.coachControls.innerHTML = controls;
		this.coachProgress.hidden = true;
		this.coach.classList.add( 'is-on' );
		this._renderedStage = `story:${stage}`;

	}

	replay() {

		this._missionDistance = 0;
		this._distanceSaveAt = 0;
		this._lastPos = { x: this.game.app.player.position.x, z: this.game.app.player.position.z };
		this._setStage( FIRST_RUN_STAGE.EXPLORE );
		if ( this.ui.toggleHelp ) this.ui.toggleHelp( false );

	}

	// ---- one-time tips
	tip( id ) {

		if ( this.seen[ id ] || this._queue.includes( id ) || this._current === id ) return;
		this._queue.push( id );

	}

	_hideCoach() {

		this._current = null;
		this.coach.classList.remove( 'is-on' );
		this._renderedStage = null;

	}

	update( dt ) {

		const g = this.game, app = g.app, p = app.player, prev = this._prev;
		if ( this.ui._start ) {

			this._hideCoach();
			return;

		}

		const lc = g.state.lastCatch;
		const stage = this.seen.firstRunStage;
		const dx = p.position.x - this._lastPos.x, dz = p.position.z - this._lastPos.z;
		const step = Math.hypot( dx, dz );
		if ( stage === FIRST_RUN_STAGE.EXPLORE && p.mode === 'walk' && ! app.freeCam && step > 0 && step < 2 ) {

			this._missionDistance += step;
			this.seen.firstRunDistance = this._missionDistance;
			const saveAt = Math.floor( this._missionDistance / 5 );
			if ( saveAt > this._distanceSaveAt ) {

				this._distanceSaveAt = saveAt;
				this._save();

			}

		}

		this._lastPos.x = p.position.x;
		this._lastPos.z = p.position.z;
		const talkedToJoe = !! ( g.hud && g.hud.standOpen && g.hud.vendor === g.stand.vendor );
		const caughtFirstFish = !! ( lc && lc !== prev.lastCatch && lc.kept );
		const nextStage = advanceFirstRunMission( stage, {
			walked: this._missionDistance,
			talkedToJoe,
			caughtFirstFish,
		} );
		if ( nextStage !== stage ) this._setStage( nextStage );

		const currentStage = this.seen.firstRunStage;
		if ( currentStage !== FIRST_RUN_STAGE.COMPLETE ) {

			this._missionUiT -= dt;
			if ( this._renderedStage !== currentStage || this._missionUiT <= 0 ) {

				this._showMission( currentStage, p );
				this._missionUiT = 0.25;

			}

			prev.equipped = g.rod.equipped;
			prev.fight = !! g.fight;
			prev.lastCatch = lc;
			return;

		}

		if ( this._missionToastT > 0 ) {

			this._missionToastT -= dt;
			this._missionUiT -= dt;
			if ( this._renderedStage !== FIRST_RUN_STAGE.COMPLETE || this._missionUiT <= 0 ) {

				this._showMission( FIRST_RUN_STAGE.COMPLETE, p );
				this._missionUiT = 0.25;

			}

			prev.equipped = g.rod.equipped;
			prev.fight = !! g.fight;
			prev.lastCatch = lc;
			if ( this._missionToastT > 0 ) return;

		}

		if ( ! this._storyUnlocked ) this._unlockStory();
		if ( this.seen.storyStage !== STORY_STAGE.COMPLETE ) {

			if ( this.seen.storyStage === STORY_STAGE.RETURN_TO_JOE && ! this.seen.storyShared &&
				! g.state.inventory.some( ( fish ) => fish.id === this.seen.storyFishId ) ) {

				this.seen.storyFishId = null;
				this._setStoryStage( STORY_STAGE.FIND_REEF );

			}

			this._storyUiT = ( this._storyUiT || 0 ) - dt;
			if ( this._renderedStage !== `story:${this.seen.storyStage}` || this._storyUiT <= 0 ) {

				this._showStoryMission( this.seen.storyStage, p );
				this._storyUiT = 0.5;

			}

			prev.equipped = g.rod.equipped;
			prev.fight = !! g.fight;
			prev.lastCatch = lc;
			return;

		}

		if ( this._storyCompleteT > 0 ) {

			this._storyCompleteT -= dt;
			if ( this._renderedStage !== `story:${STORY_STAGE.COMPLETE}` || this._storyUiT <= 0 ) {

				this._showStoryMission( STORY_STAGE.COMPLETE, p );
				this._storyUiT = 0.5;

			}

			prev.equipped = g.rod.equipped;
			prev.fight = !! g.fight;
			prev.lastCatch = lc;
			return;

		}

		// side quests (after the story): their own coach card, over the tips
		const questCard = this.quests ? this.quests.update( dt, !! ( g.hud && ( g.hud.catchOpen || g.hud.invOpen || g.hud.standOpen ) ) ) : null;
		if ( questCard ) {

			this._questUiT -= dt;
			if ( this._renderedStage !== questCard.key || this._questUiT <= 0 ) {

				this.coachEyebrow.textContent = questCard.eyebrow;
				this.coachTitle.textContent = questCard.title;
				this.coachText.textContent = questCard.text;
				this.coachControls.innerHTML = questCard.controls;
				const qp = questCard.progress;
				this.coachProgress.hidden = ! qp;
				if ( qp ) {

					this.coachProgressText.textContent = qp.text;
					this.coachProgressFill.style.transform = `scaleX(${ Math.max( 0, Math.min( 1, qp.value ) ) })`;

				}

				this.coach.classList.add( 'is-on' );
				this._renderedStage = questCard.key;
				this._questUiT = 0.5;

			}

			prev.equipped = g.rod.equipped;
			prev.fight = !! g.fight;
			prev.lastCatch = lc;
			return;

		}

		this._hideCoach();

		// triggers (edge detected; each tip shows once)
		const rod = g.rod, b = g.bite;
		if ( rod.equipped && ! prev.equipped ) this.tip( 'rodOut' );
		if ( b && b.phase === 'nibble' ) this.tip( 'nibble' );
		if ( g.fight && ! prev.fight ) this.tip( 'fishOn' );
		if ( lc && lc !== prev.lastCatch && lc.kept ) this._afterCard = 'caught';
		if ( this._afterCard && ! ( g.hud && g.hud.catchOpen ) && ! g.landing ) {

			this.tip( this._afterCard );
			this._afterCard = null;

		}

		const s = g.state;
		if ( s.holdKg >= s.stats.holdKg * 0.92 ) this.tip( 'full' );
		if ( p.mode === 'walk' ) {

			const bt = app.boatCtl;
			if ( bt && Math.hypot( bt.position.x - p.position.x, bt.position.z - p.position.z ) < 9 ) this.tip( 'boat' );
			for ( const v of g.vendors ) if ( v.inRange( p.position ) ) this.tip( v.kind === 'buyer' ? 'joe' : 'marta' );

		}

		prev.equipped = rod.equipped;
		prev.fight = !! g.fight;
		prev.lastCatch = lc;

		// the coach card: one tip at a time, ~7 s each (not over the catch card or a panel)
		const busy = g.hud && ( g.hud.catchOpen || g.hud.invOpen || g.hud.standOpen );
		if ( this._current ) {

			this._coachT -= dt;
			if ( this._coachT <= 0 || busy ) this._hideCoach();

		} else if ( this._queue.length && ! busy ) {

			const id = this._queue.shift();
			this._current = id;
			this.seen[ id ] = true;
			this._save();
			this.coachEyebrow.textContent = 'Tip';
			this.coachTitle.textContent = '';
			this.coachText.innerHTML = TIPS[ id ];
			this.coachControls.innerHTML = '';
			this.coachProgress.hidden = true;
			this.coach.classList.add( 'is-on' );
			this._coachT = 7.5;

		}

	}

}
