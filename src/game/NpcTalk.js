// The NPC conversation box: a subtitle line at the bottom centre — deliberately away from the
// toast stack at the top, so a conversation never lands on top of a notification. The line types
// itself out character by character and every letter blips a short, mumbled "gibberish" syllable
// through a band-passed square wave; the pitch range gives each villager a male or female voice
// without any recorded audio.
//
//   const talk = new NpcTalk( hudEl, game );   talk.say( { name, line, voice } );   talk.update( dt )

const CSS = /* css */`
.gm-talk { position: absolute; left: 50%; bottom: calc(max(72 * var(--tw-u), 13vh) + 56 * var(--tw-u));
	max-width: min(78vw, calc(560 * var(--tw-u))); width: max-content;
	display: flex; align-items: baseline; gap: calc(10 * var(--tw-u));
	padding: calc(9 * var(--tw-u)) calc(16 * var(--tw-u)); border-radius: calc(3 * var(--tw-u));
	opacity: 0; transform: translate(-50%, calc(8 * var(--tw-u))); pointer-events: none;
	transition: opacity var(--tw-med) var(--tw-ease), transform var(--tw-med) var(--tw-ease); }
.gm-talk.is-on { opacity: 1; transform: translate(-50%, 0); }
.gm-talk-name { flex: none; font: 700 var(--tw-fs-sm) var(--tw-font); letter-spacing: 0.14em;
	text-transform: uppercase; color: var(--tw-sun); text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5); }
.gm-talk-text { font-size: var(--tw-fs-md); line-height: 1.45; color: var(--tw-ink); }
.gm-talk.is-typing .gm-talk-text::after { content: '▍'; margin-left: 1px; color: var(--tw-ink-3);
	animation: gm-talk-blink 700ms steps(1) infinite; }
@keyframes gm-talk-blink { 50% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
	.gm-talk { transition: none; }
	.gm-talk.is-typing .gm-talk-text::after { animation: none; }
}
`;

const CHAR_MS = 34; // ms per typed character
const HOLD_MS = 2600; // pause after the last character before the box fades
const SKIP = 0.16; // chance a letter stays silent so the cadence stays uneven

const h = ( tag, cls, html ) => {

	const e = document.createElement( tag );
	if ( cls ) e.className = cls;
	if ( html !== undefined ) e.innerHTML = html;
	return e;

};

export class NpcTalk {

	constructor( parent, game ) {

		this.game = game;
		const style = h( 'style' );
		style.textContent = CSS;
		document.head.append( style );

		this.el = h( 'div', 'gm-talk tw-glass', '<span class="gm-talk-name"></span><span class="gm-talk-text"></span>' );
		this.el.setAttribute( 'aria-live', 'polite' );
		this.nameEl = this.el.querySelector( '.gm-talk-name' );
		this.textEl = this.el.querySelector( '.gm-talk-text' );
		parent.append( this.el );

		this.line = null; // { name, line, voice } while a line is on screen
		this.shown = 0; // characters revealed
		this._t = 0;
		this._hold = 0;
		this._f0 = 130; // base pitch of the current speaker (Hz)
		this._ctx = null; // private fallback context when the soundscape has none

	}

	say( { name, line, voice } ) {

		this.line = { name, line, voice };
		this.shown = 0;
		this._t = 0;
		this._hold = 0;
		this._f0 = voice === 'f' ? 195 + Math.random() * 45 : 105 + Math.random() * 30;
		this.nameEl.textContent = name;
		this.textEl.textContent = '';
		this.el.classList.add( 'is-on', 'is-typing' );

	}

	update( dt ) {

		const L = this.line;
		if ( ! L ) return;
		if ( this.shown < L.line.length ) {

			this._t += dt * 1000;
			while ( this._t >= CHAR_MS && this.shown < L.line.length ) {

				this._t -= CHAR_MS;
				this.shown ++;
				const ch = L.line[ this.shown - 1 ];
				if ( ch !== ' ' && Math.random() >= SKIP ) this._blip();
				this.textEl.textContent = L.line.slice( 0, this.shown );

			}

			if ( this.shown >= L.line.length ) {

				this._hold = HOLD_MS;
				this.el.classList.remove( 'is-typing' );

			}

		} else {

			this._hold -= dt * 1000;
			if ( this._hold <= 0 ) {

				this.line = null;
				this.el.classList.remove( 'is-on', 'is-typing' );

			}

		}

	}

	// The soundscape's own context when it exists (mute / volume already apply to it), otherwise
	// a private one created from the talk keypress itself — a user gesture, so it may start.
	_audio() {

		const audio = this.game.app && this.game.app.audio;
		if ( audio && audio.muted ) return null;
		let ctx = audio && audio.ctx;
		if ( ! ctx ) {

			if ( ! this._ctx ) {

				const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
				if ( typeof AC !== 'function' ) return null;
				try {

					this._ctx = new AC();

				} catch ( e ) {

					return null;

				}

			}

			ctx = this._ctx;

		}

		if ( ctx.state === 'closed' ) return null;
		if ( ctx.state === 'suspended' ) ctx.resume().catch( () => {} );
		return ctx;

	}

	// One mumbled syllable: a square wave through a random band-pass and a soft low-pass so the
	// voice reads as unclear gibberish rather than speech.
	_blip() {

		const ctx = this._audio();
		if ( ! ctx ) return;
		const audio = this.game.app && this.game.app.audio;
		const v = audio && typeof audio.volume === 'number' ? audio.volume : 1;
		const vol = 0.14 * v * v;
		if ( vol <= 0.001 ) return;

		const t = ctx.currentTime + 0.008;
		const dur = 0.045 + Math.random() * 0.035;
		const f0 = this._f0 * ( 0.82 + Math.random() * 0.42 );

		const osc = ctx.createOscillator();
		osc.type = 'square';
		osc.frequency.setValueAtTime( f0 * 1.16, t );
		osc.frequency.exponentialRampToValueAtTime( Math.max( 40, f0 * 0.78 ), t + dur );

		const bp = ctx.createBiquadFilter();
		bp.type = 'bandpass';
		bp.Q.value = 1.1 + Math.random() * 1.5;
		bp.frequency.value = 520 + Math.random() * 1500;

		const lp = ctx.createBiquadFilter();
		lp.type = 'lowpass';
		lp.frequency.value = 2200;
		lp.Q.value = 0.7;

		const g = ctx.createGain();
		g.gain.setValueAtTime( 0.0001, t );
		g.gain.exponentialRampToValueAtTime( vol, t + 0.01 );
		g.gain.exponentialRampToValueAtTime( 0.0001, t + dur );

		osc.connect( bp ).connect( lp ).connect( g ).connect( ctx.destination );
		osc.start( t );
		osc.stop( t + dur + 0.03 );

	}

}
