import { updateCastMeter } from './CastCharge.js';
import { FISH, ITEMS, fishLengthCm } from './FishTable.js';
import { UPGRADES, nextLevel, FUEL_PRICE } from './Gear.js';
import { FishPortrait } from './FishPortrait.js';
import { PropPortrait } from './PropPortrait.js';
import { shopPortrait, shopPreviewMesh } from './ShopPreviews.js';
import { BAIT_PRICE } from './Bakery.js';
import { BUILD_COST_TEXT } from './Survival.js';
import { tintCss } from '../net/characters.js';
import { CATEGORIES, RECIPES, needsStatus, canCraft, needsText } from './Crafting.js';
import { repInfo, REP_TIERS, buyPrice, cutPrice, Deal } from './Trading.js';
import { BOATS, ownedBoats } from './Boats.js';

// what the buyer mutters while you haggle, indexed by the deal's mood (0..2)
const MOOD_LINES = [
	'A fair price is a fair price.',
	'You\'re pushing it.',
	'Careful — I know what these fetch.',
];
import { itemIcon } from '../ui/icons.js';

// DOM for the fishing game, using the matte instrument-panel treatment from ui/ui.css:
//   top right     purse and cooler / hold load
//   bottom centre the fight: line tension with its safe band, the fish's stamina, line out
//   centre        "!" when a fish takes the bait
//   panels        inventory (I / Tab) and the fish stand's offer
//   catch card    full screen: the world dims and blurs, the fish lies side-on in its own studio light
//                 (FishPortrait) with the species above and length, weight, value, record below
const CSS = /* css */`
.gm-purse { position: absolute; top: var(--tw-edge); right: var(--tw-edge); display: flex; gap: var(--tw-3); align-items: center;
	padding: var(--tw-2) var(--tw-4); border-radius: var(--tw-r-sm); font: 500 var(--tw-fs-lg) var(--tw-font); color: var(--tw-ink); pointer-events: none;
	transition: transform var(--tw-med) var(--tw-ease), right var(--tw-slow) var(--tw-ease); }
.tw-root[data-panel='open'] .gm-purse { right: calc(var(--tw-panel-w) + 2 * var(--tw-3)); }
.tw-root.is-photo .gm-panel { display: none; }
.gm-purse.is-bump { animation: gm-bump 420ms var(--tw-ease); }
@keyframes gm-bump { 30% { transform: scale(1.08); } }
.gm-clock { font-family: var(--tw-mono); font-size: var(--tw-fs-md); color: var(--tw-ink-2); padding-right: var(--tw-3); border-right: 1px solid var(--tw-line); display: inline-flex; align-items: center; gap: 6px; }
.gm-clock.is-night { color: #a7c5ff; }
.gm-sleep { position: fixed; inset: 0; z-index: 900; display: grid; place-items: center; background: #03060a; color: #f4ead6;
	font: 500 calc(18 * var(--tw-u)) var(--tw-font); letter-spacing: 0.14em; text-transform: uppercase; opacity: 0; pointer-events: none; }
.gm-sleep.is-on { pointer-events: auto; }
.gm-money { font-family: var(--tw-mono); color: var(--tw-sun); font-weight: 600; }
.gm-cooler { display: flex; align-items: center; gap: var(--tw-2); color: var(--tw-ink-2); font-size: var(--tw-fs-md); }
.gm-cooler-bar { width: calc(64 * var(--tw-u)); height: calc(5 * var(--tw-u)); border-radius: 2px; background: var(--tw-fill-2); overflow: hidden; }
.gm-cooler-bar > span { display: block; height: 100%; width: 0; background: var(--tw-aqua); border-radius: inherit; transition: width var(--tw-med) var(--tw-ease); }
.gm-cooler.is-full .gm-cooler-bar > span { background: var(--tw-coral); }
/* bottom-right: held breath while diving — up while the head is under, a moment after
   surfacing, then hidden again */
.gm-breath { position: absolute; right: var(--tw-edge); bottom: var(--tw-edge); display: flex; align-items: center; gap: var(--tw-2);
	padding: var(--tw-2) var(--tw-3); border-radius: var(--tw-r-sm); color: var(--tw-ink); font: 500 var(--tw-fs-md) var(--tw-font);
	opacity: 0; visibility: hidden; transform: translateY(calc(8 * var(--tw-u))); pointer-events: none;
	transition: opacity var(--tw-med) var(--tw-ease), transform var(--tw-med) var(--tw-ease), visibility 0s linear var(--tw-med); }
.gm-breath.is-on { opacity: 1; visibility: visible; transform: none; transition-delay: 0s; }
.gm-breath-label { font-size: var(--tw-fs-xs); font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: var(--tw-ink-3); }
.gm-breath-bar { width: calc(130 * var(--tw-u)); height: calc(7 * var(--tw-u)); border-radius: 2px; background: var(--tw-fill-2);
	overflow: hidden; box-shadow: inset 0 0 0 1px var(--tw-line); }
.gm-breath-bar > span { display: block; height: 100%; width: 100%; background: var(--tw-aqua); border-radius: inherit;
	transition: width 140ms linear, background var(--tw-med); }
.gm-breath.is-warn .gm-breath-bar > span { background: var(--tw-sun); }
.gm-breath.is-empty .gm-breath-bar > span { background: var(--tw-coral); }
.gm-breath.is-empty .gm-breath-t { color: var(--tw-coral); animation: gm-gasp 520ms var(--tw-ease-io) infinite alternate; }
.gm-breath-t { font-family: var(--tw-mono); font-weight: 600; min-width: calc(38 * var(--tw-u)); text-align: right; }
@keyframes gm-gasp { from { opacity: 0.5; } to { opacity: 1; } }
.gm-fight { position: absolute; left: 50%; bottom: calc(max(calc(72 * var(--tw-u)), 13vh) + calc(58 * var(--tw-u))); transform: translateX(-50%);
	width: calc(360 * var(--tw-u)); padding: var(--tw-3) var(--tw-4); border-radius: var(--tw-r-sm); font: 500 var(--tw-fs-md) var(--tw-font); color: var(--tw-ink);
	opacity: 0; transition: opacity var(--tw-med) var(--tw-ease); pointer-events: none; }
.gm-fight.is-on { opacity: 1; }
.gm-fight-head { display: flex; justify-content: space-between; margin-bottom: var(--tw-2); }
.gm-fight-call { font-weight: 600; letter-spacing: 0.02em; }
.gm-fight-call.is-warn { color: var(--tw-coral); }
.gm-fight-call.is-good { color: var(--tw-aqua); }
.gm-fight-dist { font-family: var(--tw-mono); color: var(--tw-ink-2); }
.gm-tension { position: relative; height: calc(12 * var(--tw-u)); border-radius: 2px; background: var(--tw-fill-2); overflow: hidden; }
.gm-band { position: absolute; top: 0; bottom: 0; background: rgba(var(--tw-aqua-rgb), 0.28); border-left: 1px solid rgba(var(--tw-aqua-rgb), 0.6); border-right: 1px solid rgba(var(--tw-aqua-rgb), 0.6); }
.gm-danger { position: absolute; top: 0; bottom: 0; right: 0; width: 8%; background: rgba(255, 122, 133, 0.35); }
.gm-needle { position: absolute; top: -2px; bottom: -2px; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--tw-ink); box-shadow: 0 0 8px rgba(255,255,255,0.6); }
.gm-needle.is-hot { background: var(--tw-coral); box-shadow: 0 0 10px var(--tw-coral); }
.gm-stamina { margin-top: var(--tw-2); display: flex; align-items: center; gap: var(--tw-2); color: var(--tw-ink-3); font-size: var(--tw-fs-sm); }
.gm-stamina-bar { flex: 1; height: calc(4 * var(--tw-u)); border-radius: 2px; background: var(--tw-fill-2); overflow: hidden; }
.gm-stamina-bar > span { display: block; height: 100%; background: var(--tw-sun); }
.gm-bite { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%) scale(0.6); font: 700 calc(56 * var(--tw-u)) var(--tw-font);
	color: var(--tw-sun); text-shadow: 0 0 18px rgba(var(--tw-sun-rgb), 0.8), 0 2px 4px rgba(0,0,0,0.5); opacity: 0; pointer-events: none;
	transition: opacity 120ms, transform 200ms var(--tw-ease); }
.gm-bite.is-on { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.gm-cast { position: absolute; left: 50%; bottom: calc(max(calc(72 * var(--tw-u)), 13vh) + calc(58 * var(--tw-u))); transform: translateX(-50%);
 width: calc(190 * var(--tw-u)); padding: var(--tw-2) var(--tw-3); border-radius: 3px;
 background: rgba(22,28,26,.82); color: var(--tw-ink); opacity: 0; visibility: hidden; pointer-events: none; }
.gm-cast.is-on { opacity: 1; visibility: visible; }
.gm-cast-label { display: block; font: 500 var(--tw-fs-sm) var(--tw-font); margin-bottom: 6px; }
.gm-cast-track { display:block; height:6px; background:var(--tw-fill-2); border-radius:2px; overflow:hidden; }
.gm-cast-fill { display:block; width:100%; height:100%; transform:scaleX(0); transform-origin:left center; will-change:transform; background:linear-gradient(90deg,var(--tw-aqua),var(--tw-sun)); }
.gm-cast.is-full .gm-cast-label { color:var(--tw-sun); }
.gm-dot { position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px; border-radius: 50%; background: rgba(255,255,255,0.7); box-shadow: 0 0 3px rgba(0,0,0,0.6); opacity: 0; pointer-events: none; }
.gm-dot.is-on { opacity: 1; }
.gm-panel { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -48%); width: calc(420 * var(--tw-u)); max-height: 70vh; display: flex; flex-direction: column;
	padding: var(--tw-4) var(--tw-5); border-radius: var(--tw-r-md); font: 500 var(--tw-fs-md) var(--tw-font); color: var(--tw-ink);
	opacity: 0; pointer-events: none; transition: opacity var(--tw-med) var(--tw-ease), transform var(--tw-slow) var(--tw-ease); }
.gm-craft { width: calc(640 * var(--tw-u)); }
.gm-craft-grid { display: grid; grid-template-columns: calc(104 * var(--tw-u)) 1fr 1.15fr; gap: var(--tw-3); min-height: calc(220 * var(--tw-u)); }
.gm-craft-col h3 { margin: 0 0 var(--tw-2); font-size: var(--tw-fs-xs); font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: var(--tw-ink-3); }
.gm-craft-cat { display: block; width: 100%; text-align: left; font: 650 var(--tw-fs-sm) var(--tw-font); color: var(--tw-ink-2); background: transparent;
	border: 1px solid transparent; border-radius: 2px; padding: var(--tw-2) var(--tw-3); margin-bottom: var(--tw-1); cursor: pointer; letter-spacing: 0.04em; }
.gm-craft-cat:hover { color: var(--tw-ink); }
.gm-craft-cat.is-on { color: var(--tw-sun); background: rgba(255, 235, 190, 0.08); border-color: var(--tw-line-2); }
.gm-craft-list { overflow: auto; margin: 0 calc(-1 * var(--tw-2)); padding: 0 var(--tw-2); }
.gm-craft-item { display: flex; align-items: center; gap: var(--tw-3); width: 100%; text-align: left; padding: var(--tw-2) var(--tw-2); border: none;
	border-bottom: 1px solid var(--tw-line); background: transparent; color: var(--tw-ink); font: 500 var(--tw-fs-md) var(--tw-font); cursor: pointer; border-radius: 2px; }
.gm-craft-item:hover { background: rgba(255, 235, 190, 0.06); }
.gm-craft-item.is-sel { background: rgba(255, 235, 190, 0.1); box-shadow: inset 2px 0 0 var(--tw-sun); }
.gm-craft-item .gm-ci-ico { width: calc(30 * var(--tw-u)); height: calc(30 * var(--tw-u)); flex: none; }
.gm-craft-item .gm-ci-name { flex: 1; }
.gm-craft-item .gm-ci-ok { font-size: var(--tw-fs-xs); color: var(--tw-aqua); letter-spacing: 0.08em; text-transform: uppercase; }
.gm-craft-item .gm-ci-miss { font-size: var(--tw-fs-xs); color: var(--tw-coral); letter-spacing: 0.08em; text-transform: uppercase; }
.gm-craft-detail { border-left: 1px solid var(--tw-line); padding-left: var(--tw-3); display: flex; flex-direction: column; }
.gm-craft-detail .gm-cd-head { display: flex; align-items: baseline; gap: var(--tw-2); }
.gm-craft-detail .gm-cd-head .gm-ci-ico { width: calc(30 * var(--tw-u)); height: calc(30 * var(--tw-u)); flex: none; }
.gm-craft-detail h4 { margin: 0; font-size: calc(15 * var(--tw-u)); font-weight: 600; }
.gm-craft-detail .gm-cd-desc { color: var(--tw-ink-3); font-size: var(--tw-fs-sm); margin: var(--tw-1) 0 var(--tw-3); flex: 1; }
.gm-craft-needs { margin-bottom: var(--tw-3); }
.gm-craft-needs .gm-nrow { display: flex; justify-content: space-between; padding: 3px 0; font-size: var(--tw-fs-sm); border-bottom: 1px dashed var(--tw-line); }
.gm-craft-needs .gm-nrow span:last-child { font-family: var(--tw-mono); }
.gm-craft-needs .is-short { color: var(--tw-coral); }
.gm-craft-needs .is-ok { color: var(--tw-ink-2); }
.gm-panel.is-open { opacity: 1; pointer-events: auto; transform: translate(-50%, -50%); }
.gm-panel h2 { margin: 0 0 var(--tw-1); font-size: calc(17 * var(--tw-u)); font-weight: 600; }
.gm-panel p.gm-sub { margin: 0 0 var(--tw-3); color: var(--tw-ink-3); font-size: var(--tw-fs-sm); }
.gm-list { overflow: auto; margin: 0 calc(-1 * var(--tw-2)); padding: 0 var(--tw-2); }
.gm-row { display: grid; grid-template-columns: 1fr auto auto auto; gap: var(--tw-3); align-items: center; padding: var(--tw-2) 0; border-bottom: 1px solid var(--tw-line); }
.gm-row .gm-kg, .gm-row .gm-val { font-family: var(--tw-mono); color: var(--tw-ink-2); }
.gm-row .gm-val { color: var(--tw-sun); }
.gm-row small { color: var(--tw-aqua); margin-left: var(--tw-1); }
.gm-empty { color: var(--tw-ink-3); padding: var(--tw-4) 0; text-align: center; }
.gm-foot { display: flex; justify-content: space-between; align-items: center; margin-top: var(--tw-3); gap: var(--tw-3); }
.gm-btn { font: 700 var(--tw-fs-md) var(--tw-font); color: #20170b; background: linear-gradient(180deg, #e1bd78, #b98743); border: 1px solid #e6c982; border-radius: 2px; box-shadow: inset 0 1px 0 rgba(255, 244, 218, 0.5), inset 0 -2px 0 #805b2b; padding: var(--tw-2) var(--tw-4); letter-spacing: 0.045em; text-transform: uppercase; cursor: pointer; transition: background 120ms ease, border-color 120ms ease, transform 120ms ease; }
.gm-btn:not([disabled]):hover, .gm-btn:not([disabled]):focus-visible { background: linear-gradient(180deg, #efd095, #c99a52); border-color: #fff0c8; outline: none; transform: translateY(-1px); }
.gm-btn:not([disabled]):active { transform: translateY(1px); }
.gm-btn[disabled] { opacity: 0.4; cursor: default; }
.gm-btn.is-ghost { background: linear-gradient(180deg, #354247, #222d31); color: var(--tw-ink); border-color: #536368; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), inset 0 -2px 0 #131a1d; }
.gm-mini { font: 650 var(--tw-fs-sm) var(--tw-font); color: var(--tw-ink-2); background: #1a2529; border: 1px solid var(--tw-line-2); border-radius: 2px; padding: 2px var(--tw-2); letter-spacing: 0.035em; text-transform: uppercase; cursor: pointer; transition: background 120ms ease, border-color 120ms ease, color 120ms ease; }
.gm-mini:hover, .gm-mini:focus-visible { border-color: var(--tw-sun); background: #263237; color: var(--tw-ink); outline: none; }
.gm-gauge { display: none; align-items: center; gap: var(--tw-2); color: var(--tw-ink-2); font-size: var(--tw-fs-md); }
.gm-gauge.is-on { display: flex; }
.gm-gauge b { font-family: var(--tw-mono); font-weight: 500; color: var(--tw-ink); }
.gm-fuel-bar > span { background: var(--tw-sun); }
.gm-fuel.is-low .gm-fuel-bar > span { background: var(--tw-coral); }
.gm-sonar-dots { letter-spacing: 1px; color: var(--tw-aqua); }
.gm-shop-row { display: grid; grid-template-columns: 1fr auto; gap: var(--tw-3); align-items: center; padding: var(--tw-2) var(--tw-2); border-bottom: 1px solid var(--tw-line); border-radius: 2px; cursor: default; transition: background 120ms ease; }
.gm-shop-row:hover, .gm-shop-row.is-pv { background: rgba(255, 235, 190, 0.07); }
.gm-shop-row small { display: block; color: var(--tw-ink-3); font-size: var(--tw-fs-sm); margin-top: 2px; }
.gm-shop-row .gm-have { color: var(--tw-ink-3); font-size: var(--tw-fs-sm); }
.gm-shop-row .gm-own { display: inline-block; margin-left: var(--tw-2); font-size: var(--tw-fs-xs); font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--tw-aqua); }
/* the shop's product shot: a live turntable of the item under the cursor / selection */
.gm-panel.is-shop { width: calc(640 * var(--tw-u)); }
.gm-shop-wrap { display: grid; grid-template-columns: 1fr calc(190 * var(--tw-u)); gap: var(--tw-3); align-items: start; }
.gm-shop-main { min-width: 0; }
.gm-shop-preview { position: relative; aspect-ratio: 1; border-radius: var(--tw-r-sm); overflow: hidden;
	background: radial-gradient(120% 90% at 50% 30%, rgba(120, 170, 200, 0.14), rgba(10, 18, 26, 0.55) 70%);
	box-shadow: inset 0 0 0 1px var(--tw-line); }
.gm-shop-preview canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.gm-shop-pvname { position: absolute; left: 0; right: 0; bottom: 0; padding: var(--tw-2) var(--tw-3); text-align: center;
	font-size: var(--tw-fs-xs); font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: rgba(244, 234, 214, 0.75);
	background: linear-gradient(180deg, transparent, rgba(4, 9, 15, 0.72)); pointer-events: none; }
.gm-log { margin-top: var(--tw-3); color: var(--tw-ink-3); font-size: var(--tw-fs-sm); line-height: 1.5; }
.gm-row .gm-cm { font-family: var(--tw-mono); color: var(--tw-ink-3); }
.gm-row.has-cm { grid-template-columns: 1fr auto auto auto auto; }

/* ── trading panel: Buy / Sell tabs, item details, haggling, reputation ── */
.gm-panel.is-trade { width: calc(780 * var(--tw-u)); }
.gm-trade-head { display: flex; align-items: baseline; gap: var(--tw-3); }
.gm-trade-head h2 { margin: 0; }
.gm-rep { margin-left: auto; display: flex; flex-direction: column; align-items: flex-end; gap: 1px; text-align: right; }
.gm-rep b { font-size: var(--tw-fs-sm); color: var(--tw-sun); letter-spacing: 0.12em; text-transform: uppercase; }
.gm-rep span { font-family: var(--tw-mono); font-size: var(--tw-fs-xs); color: var(--tw-ink-3); }
.gm-tabs { display: flex; gap: var(--tw-1); margin: var(--tw-3 ) 0 var(--tw-2); border-bottom: 1px solid var(--tw-line); }
.gm-tab { font: 700 var(--tw-fs-sm) var(--tw-font); letter-spacing: 0.14em; text-transform: uppercase; color: var(--tw-ink-3);
	background: none; border: none; border-bottom: 2px solid transparent; padding: var(--tw-2) var(--tw-3); margin-bottom: -1px; cursor: pointer; }
.gm-tab:hover { color: var(--tw-ink-2); }
.gm-tab.is-on { color: var(--tw-sun); border-bottom-color: var(--tw-sun); }
.gm-trade-grid { display: grid; grid-template-columns: 1.05fr 1fr; gap: var(--tw-3); min-height: calc(230 * var(--tw-u)); align-items: start; }
.gm-trade-grid.is-buy { grid-template-columns: 1fr 1.15fr calc(180 * var(--tw-u)); }
.gm-tlist { overflow: auto; margin: 0 calc(-1 * var(--tw-2)); padding: 0 var(--tw-2); max-height: calc(300 * var(--tw-u)); }
.gm-trow { display: grid; grid-template-columns: calc(30 * var(--tw-u)) 1fr auto; gap: var(--tw-2); align-items: center; width: 100%; text-align: left;
	padding: var(--tw-2); border: none; border-bottom: 1px solid var(--tw-line); background: transparent; color: var(--tw-ink);
	font: 500 var(--tw-fs-md) var(--tw-font); cursor: pointer; border-radius: 2px; }
.gm-trow:hover { background: rgba(255, 235, 190, 0.06); }
.gm-trow.is-sel { background: rgba(255, 235, 190, 0.1); box-shadow: inset 2px 0 0 var(--tw-sun); }
.gm-trow .gm-ti { width: calc(30 * var(--tw-u)); height: calc(30 * var(--tw-u)); flex: none; }
.gm-trow .gm-tname { display: block; }
.gm-trow .gm-tmeta { display: block; font-family: var(--tw-mono); font-size: var(--tw-fs-xs); color: var(--tw-ink-3); margin-top: 1px; }
.gm-trow .gm-tprice { font-family: var(--tw-mono); color: var(--tw-sun); font-size: var(--tw-fs-sm); white-space: nowrap; }
.gm-trow .gm-tprice.is-max { color: var(--tw-ink-3); }
.gm-tdetail { border-left: 1px solid var(--tw-line); padding-left: var(--tw-3); display: flex; flex-direction: column; min-width: 0; }
.gm-tdetail .gm-dhead { display: flex; align-items: center; gap: var(--tw-3); }
.gm-tdetail .gm-dhead .gm-ti { width: calc(44 * var(--tw-u)); height: calc(44 * var(--tw-u)); flex: none; }
.gm-tdetail h4 { margin: 0; font-size: calc(15 * var(--tw-u)); font-weight: 600; }
.gm-tdetail .gm-dsub { color: var(--tw-ink-3); font-size: var(--tw-fs-sm); margin-top: 2px; }
.gm-dspecs { display: flex; flex-wrap: wrap; gap: var(--tw-2) var(--tw-4); margin: var(--tw-2 ) 0; font-family: var(--tw-mono); font-size: var(--tw-fs-sm); color: var(--tw-ink-2); }
.gm-dspecs b { color: var(--tw-ink); font-weight: 500; }
.gm-mood { margin-top: auto; padding: var(--tw-2 ) var(--tw-3); border-left: 2px solid var(--tw-line-2); color: var(--tw-ink-2);
	font-size: var(--tw-fs-sm); font-style: italic; }
.gm-mood.is-warm { border-color: var(--tw-aqua); color: var(--tw-aqua); }
.gm-mood.is-hot { border-color: var(--tw-coral); color: var(--tw-coral); font-style: normal; font-weight: 600; }
.gm-offer { display: flex; align-items: center; gap: var(--tw-2); margin: var(--tw-3 ) 0 var(--tw-2); }
.gm-offer .gm-step { width: calc(30 * var(--tw-u)); height: calc(30 * var(--tw-u)); font-size: var(--tw-fs-lg); line-height: 1; padding: 0; }
.gm-offer .gm-price { flex: 1; text-align: center; font: 600 calc(20 * var(--tw-u)) var(--tw-mono); color: var(--tw-sun); }
.gm-offer .gm-price small { display: block; font: 500 var(--tw-fs-xs) var(--tw-font); color: var(--tw-ink-3); letter-spacing: 0.1em; text-transform: uppercase; }
.gm-offer.is-locked .gm-price { color: var(--tw-coral); }
.gm-dfoot { display: flex; gap: var(--tw-2); margin-top: var(--tw-2 ); }
.gm-dfoot .gm-btn { flex: 1; }
.gm-buydetail { display: flex; flex-direction: column; gap: var(--tw-2 ); }
.gm-price-old { color: var(--tw-ink-3); text-decoration: line-through; font-family: var(--tw-mono); font-size: var(--tw-fs-sm); margin-left: var(--tw-2 ); }
.gm-tier-tag { font-size: var(--tw-fs-xs); color: var(--tw-aqua); letter-spacing: 0.1em; text-transform: uppercase; }
.gm-trade-note { color: var(--tw-ink-3); font-size: var(--tw-fs-xs); margin-top: var(--tw-2 ); }

/* catch card: full screen. The world dims and blurs; the fish lies side-on in its own studio light
   (FishPortrait, a WebGPU canvas) between the name above and the numbers below */
.gm-catch-scrim { position: absolute; inset: 0; pointer-events: none; opacity: 0; visibility: hidden;
	background: radial-gradient(70% 60% at 50% 50%, rgba(10, 22, 34, 0.55) 0%, rgba(4, 9, 15, 0.86) 100%);
	transition: opacity 420ms var(--tw-ease), visibility 0s linear 420ms; }
.gm-catch-scrim.is-on { opacity: 1; visibility: visible; transition: opacity 420ms var(--tw-ease), visibility 0s; }
.gm-catch { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: clamp(6px, 1.4vh, 18px);
	padding: var(--tw-6) var(--tw-edge); color: #f4ead6; font: 500 var(--tw-fs-md) var(--tw-font); text-align: center;
	pointer-events: none; opacity: 0; visibility: hidden; transition: opacity 300ms var(--tw-ease), visibility 0s linear 300ms; }
.gm-catch.is-on { opacity: 1; visibility: visible; transition: opacity 300ms var(--tw-ease), visibility 0s; }
.gm-catch-top, .gm-catch-bottom { display: flex; flex-direction: column; align-items: center; opacity: 0; }
.gm-catch.is-on .gm-catch-top { animation: gm-rise 700ms var(--tw-ease) 120ms forwards; }
.gm-catch.is-on .gm-catch-bottom { animation: gm-rise 700ms var(--tw-ease) 520ms forwards; }
@keyframes gm-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.gm-catch-eyebrow { display: flex; align-items: center; justify-content: center; min-height: calc(26 * var(--tw-u)); margin-bottom: var(--tw-2);
	font-size: var(--tw-fs-sm); font-weight: 700; letter-spacing: 0.32em; text-transform: uppercase; color: rgba(244, 234, 214, 0.62); }
.gm-badge { display: inline-flex; align-items: center; gap: 0.5em; padding: calc(4 * var(--tw-u)) calc(12 * var(--tw-u)); border-radius: 2px;
	letter-spacing: 0.22em; font-weight: 700; transform: scale(2.4) rotate(-8deg); opacity: 0; }
.gm-catch.is-on .gm-badge { animation: gm-stamp 520ms cubic-bezier(0.3, 1.5, 0.5, 1) 900ms forwards; }
.gm-badge.is-record { color: #2a1604; background: linear-gradient(100deg, #f3cf8a 0%, #d9a441 40%, #fff0cf 50%, #d9a441 60%, #f3cf8a 100%); background-size: 250% 100%;
	box-shadow: 0 0 0 2px rgba(42, 22, 4, 0.35) inset, 0 0 26px rgba(217, 164, 65, 0.55); }
.gm-catch.is-on .gm-badge.is-record { animation: gm-stamp 520ms cubic-bezier(0.3, 1.5, 0.5, 1) 900ms forwards, gm-shine 2.6s var(--tw-ease-io) 1.6s infinite; }
.gm-badge.is-new { color: #062420; background: #6fd6c6; box-shadow: 0 0 0 2px rgba(6, 36, 32, 0.3) inset, 0 0 22px rgba(111, 214, 198, 0.45); }
.gm-badge.is-plain { color: rgba(244, 234, 214, 0.8); background: none; box-shadow: inset 0 0 0 1px rgba(244, 234, 214, 0.35); }
@keyframes gm-stamp { 0% { transform: scale(2.4) rotate(-8deg); opacity: 0; } 70% { transform: scale(0.94) rotate(-3deg); opacity: 1; } 100% { transform: scale(1) rotate(-3deg); opacity: 1; } }
@keyframes gm-shine { 0% { background-position: 100% 0; } 100% { background-position: -150% 0; } }
.gm-catch h2 { margin: 0; font-family: 'Permanent Marker', var(--tw-font); font-weight: 400; font-size: clamp(38px, 6.2vw, 92px); line-height: 1; letter-spacing: 0.01em;
	color: #fbf1dc; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35), 0 8px 30px rgba(0, 0, 0, 0.45); }
.gm-catch-sci { margin-top: calc(4 * var(--tw-u)); font-family: var(--tw-font); font-weight: 300; letter-spacing: 0.16em; color: rgba(244, 234, 214, 0.66); font-size: clamp(13px, 1.3vw, 19px); }
.gm-catch-stage { position: relative; width: min(94vw, 1400px, calc(46vh * 2.4)); aspect-ratio: 2.4 / 1; }
.gm-catch-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%;
	-webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 14%, #000 86%, transparent 100%); mask-image: linear-gradient(90deg, transparent 0%, #000 14%, #000 86%, transparent 100%); }
/* the card owns the screen: the minimap, the settings rail and the objective card step aside */
.tw-root:has(.gm-catch.is-on) .gm-map,
.tw-root:has(.gm-catch.is-on) .gm-coach,
.tw-root:has(.gm-catch.is-on) .tw-rail { opacity: 0; pointer-events: none; transition: opacity 300ms; }
.gm-catch-stage::before { content: ''; position: absolute; left: 12%; right: 12%; bottom: 6%; height: 16%; border-radius: 50%;
	background: radial-gradient(closest-side, rgba(0, 0, 0, 0.5), transparent); opacity: 0; }
.gm-catch.is-on .gm-catch-stage::before { animation: gm-fade 900ms var(--tw-ease) 350ms forwards; }
@keyframes gm-fade { to { opacity: 1; } }
.gm-splash { position: absolute; left: 50%; top: 52%; width: 0; height: 0; pointer-events: none; }
.gm-splash i { position: absolute; left: 0; top: 0; width: var(--s); height: var(--s); margin: calc(var(--s) / -2); border-radius: 50%;
	background: radial-gradient(circle at 35% 35%, rgba(255, 255, 255, 0.95), rgba(190, 235, 245, 0.55) 55%, transparent 72%); opacity: 0; }
.gm-catch.is-on .gm-splash i { animation: gm-drop 1100ms cubic-bezier(0.2, 0.7, 0.3, 1) var(--d) forwards; }
@keyframes gm-drop { 0% { opacity: 0; transform: translate(0, 0) scale(0.4); } 12% { opacity: 1; }
	100% { opacity: 0; transform: translate(var(--x), var(--y)) scale(1); } }
.gm-catch-stats { display: flex; justify-content: center; gap: clamp(8px, 1.6vw, 22px); margin-top: var(--tw-2); }
.gm-stat { min-width: clamp(96px, 11vw, 150px); padding: calc(10 * var(--tw-u)) calc(16 * var(--tw-u)) calc(9 * var(--tw-u)); border-radius: 3px;
	background: linear-gradient(180deg, rgba(232, 220, 192, 0.12), rgba(232, 220, 192, 0.05)); box-shadow: inset 0 0 0 1px rgba(214, 180, 110, 0.38), 0 10px 30px rgba(0, 0, 0, 0.25); }
.gm-stat span { display: block; font-size: var(--tw-fs-xs); font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: rgba(222, 190, 125, 0.9); }
.gm-stat b { display: block; margin-top: calc(4 * var(--tw-u)); font: 600 clamp(20px, 2.2vw, 32px) var(--tw-mono); color: #fbf1dc; white-space: nowrap; }
.gm-stat b small { font-size: 0.55em; font-weight: 500; color: rgba(244, 234, 214, 0.7); margin-left: 0.2em; }
.gm-stat i { display: block; white-space: nowrap; font-style: normal; font-family: var(--tw-mono); font-size: var(--tw-fs-sm); color: rgba(244, 234, 214, 0.5); margin-top: 2px; }
.gm-stat.is-value b { color: #f0c46a; }
.gm-catch-note { margin-top: var(--tw-3); min-height: 1.4em; color: rgba(244, 234, 214, 0.78); font-family: var(--tw-font); font-size: clamp(14px, 1.25vw, 19px); line-height: 1.4; }
.gm-catch-note b { color: #f0c46a; font-weight: 700; }
.gm-catch-note.is-warn { color: #ff9a8a; }
.gm-catch-foot { display: flex; align-items: center; justify-content: center; gap: var(--tw-2); margin-top: var(--tw-3); color: rgba(244, 234, 214, 0.5); font-size: var(--tw-fs-sm); }
.gm-catch-foot kbd { font: 600 var(--tw-fs-xs) var(--tw-mono); color: #f4ead6; padding: 2px calc(6 * var(--tw-u)); border-radius: 4px; border: 1px solid rgba(244, 234, 214, 0.3); background: rgba(244, 234, 214, 0.08); }
.gm-catch-timer { width: calc(80 * var(--tw-u)); height: 2px; margin-left: var(--tw-2); border-radius: 2px; background: rgba(244, 234, 214, 0.15); overflow: hidden; }
.gm-catch-timer > span { display: block; height: 100%; width: 100%; background: rgba(244, 234, 214, 0.55); transform-origin: 0 50%; }
.gm-catch.is-on .gm-catch-timer > span { animation: gm-timer var(--gm-catch-ms, 9000ms) linear forwards; }
@keyframes gm-timer { from { transform: scaleX(1); } to { transform: scaleX(0); } }
@media (prefers-reduced-motion: reduce) {
	.gm-catch.is-on .gm-catch-top, .gm-catch.is-on .gm-catch-bottom { animation: none; opacity: 1; }
	.gm-catch.is-on .gm-badge, .gm-catch.is-on .gm-badge.is-record { animation: none; transform: rotate(-3deg); opacity: 1; }
	.gm-catch.is-on .gm-splash i { animation: none; }
}
@media (max-width: 640px) {
	.gm-catch-stage { width: 96vw; }
	.gm-catch-stats { gap: 6px; }
	.gm-stat { min-width: 0; padding: 8px 10px; }
}
/* ── survival: needs bars (bottom centre dock, clear of the story tracker) ── */
.gm-needs { position: absolute; left: 50%; bottom: max(10px, env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; flex-direction: row; gap: var(--tw-3);
	padding: var(--tw-2) var(--tw-3); border-radius: var(--tw-r-sm); pointer-events: none; }
.gm-need { display: flex; align-items: center; gap: var(--tw-2); font-size: var(--tw-fs-xs); color: var(--tw-ink-2); }
.gm-need > span:first-child { width: 42px; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700; }
.gm-need-bar { width: calc(86 * var(--tw-u)); height: calc(5 * var(--tw-u)); border-radius: 2px; background: var(--tw-fill-2); overflow: hidden; }
.gm-need-bar > span { display: block; height: 100%; border-radius: inherit; transition: width 300ms ease; }
.gm-need-hunger .gm-need-bar > span { background: #e0a458; }
.gm-need-thirst .gm-need-bar > span { background: #6fc3e8; }
.gm-need-fatigue .gm-need-bar > span { background: #b06fd6; }
.gm-need.is-low > span:first-child { color: var(--tw-coral); }
.gm-need.is-low .gm-need-bar > span { background: var(--tw-coral) !important; }
/* sleep prompt: bottom centre, above the fight panel */
.gm-sleep-hint { position: absolute; left: 50%; bottom: calc(72px + 9vh); transform: translateX(-50%); padding: var(--tw-2) var(--tw-4);
	border-radius: var(--tw-r-sm); background: rgba(8, 14, 16, 0.78); color: #f4ead6; font: 600 var(--tw-fs-md) var(--tw-font);
	letter-spacing: 0.1em; text-transform: uppercase; opacity: 0; transition: opacity 300ms; pointer-events: none; white-space: nowrap; }
.gm-sleep-hint.is-on { opacity: 1; }
.gm-sleep-hint b { color: var(--tw-sun); }
/* stranded intro card */
.gm-strand { position: absolute; inset: 0; z-index: 24; display: grid; place-items: center; pointer-events: none; opacity: 0;
	transition: opacity 900ms ease; background: radial-gradient(60% 50% at 50% 55%, rgba(6, 14, 22, 0.25), transparent 75%); }
.gm-strand.is-on { opacity: 1; }
.gm-strand-card { text-align: center; color: #f4ead6; transform: translateY(10px); transition: transform 900ms var(--tw-ease); }
.gm-strand.is-on .gm-strand-card { transform: none; }
.gm-strand-card h2 { margin: 0 0 var(--tw-2); font-family: 'Permanent Marker', var(--tw-font); font-weight: 400;
	font-size: clamp(30px, 5.4vw, 68px); line-height: 1.05; text-shadow: 0 4px 26px rgba(0, 0, 0, 0.65); }
.gm-strand-card p { margin: 0; font-size: var(--tw-fs-md); letter-spacing: 0.22em; text-transform: uppercase; color: rgba(244, 234, 214, 0.78); }
/* backpack as a slot grid */
.gm-slots { display: grid; grid-template-columns: repeat(5, 1fr); gap: var(--tw-2); margin: 0 calc(-1 * var(--tw-1)) var(--tw-3); padding: var(--tw-1); overflow: auto; max-height: 320px; }
.gm-slot { position: relative; aspect-ratio: 1; min-height: 58px; border: 1px solid var(--tw-line); border-radius: var(--tw-r-sm);
	background: rgba(255, 255, 255, 0.03); display: flex; flex-direction: column; align-items: center; justify-content: center;
	cursor: pointer; padding: 4px; transition: border-color 140ms, background 140ms; }
.gm-slot:hover { border-color: var(--tw-sun); }
.gm-slot.is-sel { border-color: var(--tw-aqua); background: rgba(111, 214, 198, 0.1); }
.gm-slot-ico { width: calc(26 * var(--tw-u)); height: calc(26 * var(--tw-u)); display: inline-flex; color: var(--tw-ink-2); }
.gm-slot-ico svg, .gm-ci-ico svg { width: 100%; height: 100%; display: block; }
.gm-slot-n { position: absolute; top: 3px; right: 6px; font: 700 var(--tw-fs-xs) var(--tw-mono); color: var(--tw-sun); }
.gm-slot-name { margin-top: 3px; max-width: 100%; font-size: 9px; color: var(--tw-ink-3); text-align: center;
	white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gm-item-actions { display: flex; gap: var(--tw-2); flex-wrap: wrap; margin: var(--tw-1) 0 var(--tw-2); }
.gm-build-row { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: var(--tw-3); margin-top: var(--tw-2);
	padding-top: var(--tw-3); border-top: 1px solid var(--tw-line); }
.gm-build-cost { font-size: var(--tw-fs-xs); color: var(--tw-ink-3); line-height: 1.5; }
.gm-build-cost b { color: var(--tw-ink-2); }
.gm-build-plan { display: grid; grid-template-columns: repeat(3, 26px); gap: 3px; padding: 5px; border: 1px solid var(--tw-line); background: rgba(0,0,0,0.14); }
.gm-plan-cell { width: 26px; height: 22px; padding: 0; cursor: pointer; border: 1px solid #38474a; background: #182326; }
.gm-plan-cell.is-on { background: linear-gradient(135deg, #5d805e, #9cb879); border-color: #d4d891; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.28); }
.gm-plan-cell.is-core { outline: 1px solid var(--tw-sun); outline-offset: -3px; }
.gm-capacity { height: 4px; margin-top: 7px; overflow: hidden; border-radius: 99px; background: rgba(255,255,255,0.1); }
.gm-capacity > span { display: block; height: 100%; background: linear-gradient(90deg, var(--tw-aqua), var(--tw-sun)); }
/* ── public chat (top left): log + input that opens on Enter / T ── */
.gm-chat { position: absolute; top: var(--tw-edge); left: var(--tw-edge); z-index: 30; width: min(340px, 34vw);
	display: flex; flex-direction: column; gap: var(--tw-1); pointer-events: none; }
.gm-chat-log { display: flex; flex-direction: column; gap: 2px; max-height: 9.5em; overflow-y: auto;
	-webkit-mask-image: linear-gradient(180deg, transparent 0%, #000 30%); mask-image: linear-gradient(180deg, transparent 0%, #000 30%); }
.gm-chat-log::-webkit-scrollbar { width: 5px; }
.gm-chat-log::-webkit-scrollbar-thumb { background: rgba(215, 170, 98, 0.4); border-radius: 3px; }
.gm-chat-msg { padding: 2px 8px; border-radius: 3px; background: rgba(8, 14, 16, 0.55);
	color: #f0e9d8; font: 500 12.5px/1.35 var(--tw-font); letter-spacing: 0.02em;
	text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7); animation: gm-chat-in 180ms ease; }
.gm-chat-msg b { font-weight: 700; margin-right: 5px; }
.gm-chat-msg.is-you { background: rgba(158, 119, 65, 0.28); }
@keyframes gm-chat-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
.gm-chat-input { display: none; width: 100%; box-sizing: border-box; padding: 8px 10px; border-radius: 3px;
	border: 1px solid rgba(215, 170, 98, 0.6); background: rgba(8, 14, 16, 0.92); color: #f5e7c4;
	font: 500 13px/1.2 var(--tw-font); letter-spacing: 0.03em; outline: none; pointer-events: auto; }
.gm-chat.is-open .gm-chat-input { display: block; }
.gm-chat.is-open .gm-chat-log { pointer-events: auto; }
.gm-chat-hint { align-self: flex-start; padding: 2px 8px; border-radius: 3px; background: rgba(8, 14, 16, 0.4);
	color: rgba(240, 233, 216, 0.45); font: 500 11px/1.4 var(--tw-mono); letter-spacing: 0.08em; pointer-events: none; }
`;

const h = ( tag, cls, html ) => {

	const e = document.createElement( tag );
	if ( cls ) e.className = cls;
	if ( html !== undefined ) e.innerHTML = html;
	return e;

};

export class GameHUD {

	constructor( ui, game ) {

		this.ui = ui;
		this.game = game;
		const style = h( 'style' );
		style.textContent = CSS;
		document.head.append( style );

		this.purse = h( 'div', 'gm-purse tw-glass', `<span class="gm-clock">05:30 · Dawn</span><span class="gm-money">$0</span><span class="gm-cooler"><span class="gm-cooler-label">Cooler</span><span class="gm-cooler-bar"><span></span></span><span class="gm-cooler-kg">0 / 30 kg</span></span><span class="gm-gauge gm-fuel"><span>Fuel</span><span class="gm-cooler-bar gm-fuel-bar"><span></span></span><b class="gm-fuel-l">40 L</b></span><span class="gm-gauge gm-sonar"><span>Sonar</span><b class="gm-sonar-d">0 m</b><span class="gm-sonar-dots"></span></span>` );
		this.clockEl = this.purse.querySelector( '.gm-clock' );
		this.fuelEl = this.purse.querySelector( '.gm-fuel' );
		this.fuelBar = this.purse.querySelector( '.gm-fuel-bar > span' );
		this.fuelL = this.purse.querySelector( '.gm-fuel-l' );
		this.sonarEl = this.purse.querySelector( '.gm-sonar' );
		this.sonarD = this.purse.querySelector( '.gm-sonar-d' );
		this.sonarDots = this.purse.querySelector( '.gm-sonar-dots' );
		this.moneyEl = this.purse.querySelector( '.gm-money' );
		this.coolerEl = this.purse.querySelector( '.gm-cooler' );
		this.coolerBar = this.purse.querySelector( '.gm-cooler-bar > span' );
		this.coolerKg = this.purse.querySelector( '.gm-cooler-kg' );
		this.coolerLabel = this.purse.querySelector( '.gm-cooler-label' );

		this.fight = h( 'div', 'gm-fight tw-glass', `
			<div class="gm-fight-head"><span class="gm-fight-call">Fish on!</span><span class="gm-fight-dist">0 m</span></div>
			<div class="gm-tension"><span class="gm-band"></span><span class="gm-danger"></span><span class="gm-needle"></span></div>
			<div class="gm-stamina"><span>Fish</span><span class="gm-stamina-bar"><span></span></span></div>` );
		this.fCall = this.fight.querySelector( '.gm-fight-call' );
		this.fDist = this.fight.querySelector( '.gm-fight-dist' );
		this.fBand = this.fight.querySelector( '.gm-band' );
		this.fNeedle = this.fight.querySelector( '.gm-needle' );
		this.fStam = this.fight.querySelector( '.gm-stamina-bar > span' );

		this.bite = h( 'div', 'gm-bite', '!' );
		this.cast = h( 'div', 'gm-cast', '<span class="gm-cast-label">Cast power 0%</span><span class="gm-cast-track"><span class="gm-cast-fill"></span></span>' );
		this.castBar = this.cast.querySelector('.gm-cast-fill');
		this.castLabel = this.cast.querySelector('.gm-cast-label');
		this.cast.setAttribute('role','progressbar');this.cast.setAttribute('aria-label','Cast power');
		this.cast.setAttribute('aria-valuemin','0');this.cast.setAttribute('aria-valuemax','100');
		// held breath (bottom right): label, bar and the seconds of air left
		this.breathEl = h( 'div', 'gm-breath tw-glass', `<span class="gm-breath-label">Air</span><span class="gm-breath-bar"><span></span></span><b class="gm-breath-t">30s</b>` );
		this.breathBar = this.breathEl.querySelector( '.gm-breath-bar > span' );
		this.breathT = this.breathEl.querySelector( '.gm-breath-t' );
		this.dot = h( 'div', 'gm-dot' );
		this.catchScrim = h( 'div', 'gm-catch-scrim' );
		this.catchCard = h( 'div', 'gm-catch tw-glass' );
		this.sleepEl = h( 'div', 'gm-sleep', '<span>Sleeping until morning…</span>' );
		this.catchOpen = false;
		// survival HUD: hunger / thirst / energy bars under the purse, the sleep prompt
		// at bottom centre, and the one-time "washed ashore" card
		this.needsEl = h( 'div', 'gm-needs tw-glass', `
			<div class="gm-need gm-need-hunger"><span>Food</span><span class="gm-need-bar"><span></span></span></div>
			<div class="gm-need gm-need-thirst"><span>Water</span><span class="gm-need-bar"><span></span></span></div>
			<div class="gm-need gm-need-fatigue"><span>Energy</span><span class="gm-need-bar"><span></span></span></div>` );
		this.needBars = [ ...this.needsEl.querySelectorAll( '.gm-need' ) ].map( ( n ) => ( { el: n, bar: n.querySelector( '.gm-need-bar > span' ) } ) );
		this.sleepHint = h( 'div', 'gm-sleep-hint' );
		this.strand = h( 'div', 'gm-strand', `<div class="gm-strand-card"><h2>Welcome to Tidewater</h2><p>Your island life begins · build, fish, dive</p></div>` );
		const hud = ui.hud || ui.root;
		hud.append( this.catchScrim, this.purse, this.needsEl, this.fight, this.bite, this.cast, this.breathEl, this.dot, this.sleepHint, this.strand, this.catchCard );
		ui.root.append( this.sleepEl );

		// panels (interactive)
		this.inv = h( 'div', 'gm-panel tw-glass tw-interactive' );
		this.stand = h( 'div', 'gm-panel tw-glass tw-interactive' );
		this.craft = h( 'div', 'gm-panel tw-glass tw-interactive gm-craft' );
		ui.root.append( this.inv, this.stand, this.craft );
		this.invOpen = false;
		this.standOpen = false;
		this.craftOpen = false;
		this._craftCat = CATEGORIES[ 0 ];
		this._craftSel = null;

		// public chat (top left): Enter / T opens the input, Enter sends, Esc closes
		this.chat = h( 'div', 'gm-chat', `
			<div class="gm-chat-log"></div>
			<div class="gm-chat-hint">Enter — chat with your crew</div>
			<input class="gm-chat-input" type="text" maxlength="200" placeholder="Say something…" autocomplete="off" />` );
		ui.root.append( this.chat );
		this.chatLog = this.chat.querySelector( '.gm-chat-log' );
		this.chatHint = this.chat.querySelector( '.gm-chat-hint' );
		this.chatInput = this.chat.querySelector( '.gm-chat-input' );
		this.chatOpen = false;
		this._chatLast = 0;
		this.chatInput.addEventListener( 'keydown', ( e ) => {

			e.stopPropagation(); // keep Enter/Esc out of the game's own key handling
			if ( e.key === 'Enter' ) {

				e.preventDefault();
				this._sendChat();
				this.toggleChat( false );

			} else if ( e.key === 'Escape' || e.key === 'Tab' ) {

				e.preventDefault();
				this.toggleChat( false );

			}

		} );
		this.chatInput.addEventListener( 'blur', () => { if ( this.chatOpen ) this.toggleChat( false ); } );
		this._last = {};
		game.state.onChange( () => this.refresh() );
		this.refresh();

	}

	toast( text, ms ) {

		this.ui.toast( text, ms );

	}

	// ── public chat ──────────────────────────────────────────────────────

	toggleChat( force ) {

		const open = force !== undefined ? !! force : ! this.chatOpen;
		if ( open === this.chatOpen ) {

			if ( open ) this.chatInput.focus();
			return;

		}
		this.chatOpen = open;
		this.chat.classList.toggle( 'is-open', open );
		this.chatHint.style.display = open ? 'none' : '';
		const app = this.game.app;
		if ( open ) {

			// freeze game input while typing; release the pointer through the UI so the
			// unlock is not mistaken for Escape and pop the pause menu
			this._chatWasLocked = !! document.pointerLockElement;
			app.input.enabled = false;
			this.ui.releasePointer?.();
			this.chatInput.focus();

		} else {

			app.input.enabled = true;
			this.chatInput.blur();
			if ( this._chatWasLocked ) app.input.requestLock?.();
			this._chatWasLocked = false;

		}

	}

	pushChat( { name, color, text, you = false } ) {

		const el = h( 'div', 'gm-chat-msg' + ( you ? ' is-you' : '' ) );
		const b = document.createElement( 'b' );
		b.textContent = name + ( you ? ' (you)' : '' );
		if ( color ) b.style.color = color;
		el.append( b, document.createTextNode( ' ' + text ) );
		this.chatLog.append( el );
		while ( this.chatLog.children.length > 6 ) this.chatLog.firstChild.remove();
		// keep the newest message in view — jump to the bottom on every arrival
		this.chatLog.scrollTop = this.chatLog.scrollHeight;

	}

	_sendChat() {

		const text = this.chatInput.value.trim().slice( 0, 200 );
		this.chatInput.value = '';
		if ( ! text ) return;
		const now = performance.now();
		if ( now - this._chatLast < 800 ) return; // gentle rate limit
		this._chatLast = now;
		const net = this.game.app.net;
		const name = net?.selfName || 'You';
		const tint = net?.selfChar?.tint;
		net?.sendChat?.( text );
		this.pushChat( { name, color: tintCss( tint ?? 0 ), text, you: true } );

	}

	refresh() {

		const s = this.game.state;
		const st = s.stats;
		this.moneyEl.textContent = `$${ s.money.toLocaleString() }`;
		const kg = s.holdKg;
		this.coolerLabel.textContent = 'Backpack';
		this.coolerKg.textContent = `${ kg.toFixed( 1 ) } / ${ st.holdKg } kg`;
		this.coolerBar.style.width = `${ Math.min( 100, kg / st.holdKg * 100 ) }%`;
		this.coolerEl.classList.toggle( 'is-full', kg > st.holdKg * 0.9 );
		if ( this._last.money !== undefined && this._last.money !== s.money ) {

			this.purse.classList.remove( 'is-bump' );
			void this.purse.offsetWidth;
			this.purse.classList.add( 'is-bump' );

		}

		this._last.money = s.money;
		if ( this.invOpen ) this.renderInventory();
		if ( this.craftOpen ) this.renderCraft();
		if ( this.standOpen ) {

			// rebuild the panel only when what it shows actually changed — rebuilding
			// every frame would recreate the 3D preview canvas and reset its turntable
			const sig = `${ this.vendor && this.vendor.kind }|${ s.money }|${ JSON.stringify( s.upgrades ) }|${ s.bait }|${ s.fuelL }|${ s.stats.fuelL }`
				+ `|${ s.inventory.map( ( f ) => f.id + ':' + f.kg.toFixed( 2 ) ).join( ',' ) }|${ JSON.stringify( s.rep ) }`;
			if ( this._standSig !== sig ) {

				this._standSig = sig;
				this.renderTrade();

			}

		} else this._standSig = null;

	}

	setSleepFade( alpha, label = 'Sleeping until morning…' ) {

		const a = Math.max( 0, Math.min( 1, alpha ) );
		this.sleepEl.style.opacity = a.toFixed( 3 );
		this.sleepEl.classList.toggle( 'is-on', a > 0.01 );
		if ( label && this.sleepEl.firstChild.textContent !== label ) this.sleepEl.firstChild.textContent = label;

	}

	// the one-time "you washed ashore" card on the first frames of a session
	showStranded() {

		if ( this._strandedShown ) return;
		this._strandedShown = true;
		this.strand.classList.add( 'is-on' );
		setTimeout( () => this.strand.classList.remove( 'is-on' ), 6000 );

	}

	// per frame
	update( { fight, casting, power, bite, aiming, fuel = null, sonar = null, hour = 12, breath = null, dt = 0 } ) {

		// crew chat exists only inside a multiplayer room — keep it (and its
		// "Enter" hint) hidden in solo so it never shows on menus or overlays
		const crew = !! this.game.app.net?.connected;
		if ( this._last.crew !== crew ) {

			this._last.crew = crew;
			this.chat.style.display = crew ? '' : 'none';
			if ( ! crew && this.chatOpen ) this.toggleChat( false );

		}

		this.updateShopPreview( dt );

		// survival bars: hunger / thirst / energy, low values turn coral
		const nd = this.game.state.needs || { hunger: 100, thirst: 100 };
		const vals = [ nd.hunger, nd.thirst, this.game.state.fatigue ];
		for ( let i = 0; i < this.needBars.length; i ++ ) {

			const v = Math.max( 0, Math.min( 100, vals[ i ] || 0 ) );
			const w = `${ v.toFixed( 0 ) }%`;
			if ( this.needBars[ i ].w !== w ) {

				this.needBars[ i ].w = w;
				this.needBars[ i ].bar.style.width = w;

			}
			this.needBars[ i ].el.classList.toggle( 'is-low', v <= 25 );

		}

		// the "press S to sleep" hint Game sets each frame (null hides it)
		const hint = this.game._sleepHint || '';
		if ( this._last.hint !== hint ) {

			this._last.hint = hint;
			this.sleepHint.innerHTML = hint ? hint.replace( 'S', '<b>S</b>' ) : '';
			this.sleepHint.classList.toggle( 'is-on', !! hint );

		}

		// held breath (bottom right): on while the head is under and for a couple of seconds
		// after coming up for air, warn low, pulse red when the lungs are empty
		if ( this.breathEl ) {

			const on = !! breath;
			if ( this._last.breathOn !== on ) {

				this._last.breathOn = on;
				this.breathEl.classList.toggle( 'is-on', on );

			}

			if ( on ) {

				const pct = Math.max( 0, Math.min( 1, breath.left / Math.max( 1, breath.max ) ) );
				const w = `${ ( pct * 100 ).toFixed( 1 ) }%`;
				if ( this._last.breathW !== w ) {

					this._last.breathW = w;
					this.breathBar.style.width = w;

				}

				const t = `${ Math.max( 0, Math.ceil( breath.left ) ) }s`;
				if ( this._last.breathT !== t ) {

					this._last.breathT = t;
					this.breathT.textContent = t;

				}

				this.breathEl.classList.toggle( 'is-warn', ! breath.empty && pct <= 0.25 );
				this.breathEl.classList.toggle( 'is-empty', !! breath.empty );

			}

		}

		if ( this.clockEl ) {

			const hh = ( ( hour % 24 ) + 24 ) % 24;
			const mins = Math.floor( hh * 60 ) % 1440;
			const clock = `${ String( Math.floor( mins / 60 ) ).padStart( 2, '0' ) }:${ String( mins % 60 ).padStart( 2, '0' ) }`;
			const night = hh >= 19.0 || hh < 5.5;
			const phase = hh < 4.8 ? 'Night' : hh < 6.4 ? 'Dawn' : hh < 12 ? 'Morning' : hh < 17 ? 'Afternoon' : hh < 19 ? 'Evening' : 'Night';
			const text = `${ clock } · ${ phase }`;
			if ( this._last.clock !== text ) {

				this._last.clock = text;
				this.clockEl.textContent = text;

			}

			this.clockEl.classList.toggle( 'is-night', night );

		}

		// boat instruments in the purse: fuel while aboard, the fish finder when fitted
		this.fuelEl.classList.toggle( 'is-on', !! fuel );
		if ( fuel ) {

			this.fuelBar.style.width = `${ fuel.litres / fuel.tank * 100 }%`;
			this.fuelL.textContent = `${ fuel.litres.toFixed( 0 ) } L`;
			this.fuelEl.classList.toggle( 'is-low', fuel.litres < fuel.tank * 0.15 );

		}

		this.sonarEl.classList.toggle( 'is-on', !! sonar );
		if ( sonar ) {

			this.sonarD.textContent = `${ sonar.depth.toFixed( 1 ) } m`;
			const n = Math.round( sonar.fish * 4 );
			this.sonarDots.textContent = '●'.repeat( n ) + '○'.repeat( 4 - n );

		}


		this.fight.classList.toggle( 'is-on', !! fight );
		if ( fight ) {

			const T = Math.min( fight.tension, 1.05 );
			this.fNeedle.style.left = `${ T / 1.05 * 100 }%`;
			this.fNeedle.classList.toggle( 'is-hot', fight.tension > fight.band[ 1 ] );
			this.fBand.style.left = `${ fight.band[ 0 ] / 1.05 * 100 }%`;
			this.fBand.style.width = `${ ( fight.band[ 1 ] - fight.band[ 0 ] ) / 1.05 * 100 }%`;
			this.fStam.style.width = `${ fight.stamina * 100 }%`;
			this.fDist.textContent = `${ fight.distance.toFixed( 1 ) } m`;
			let call = 'Reel in', cls = '';
			if ( fight.tension > 0.88 ) { call = 'Ease off!'; cls = 'is-warn'; }
			else if ( fight.surge > 0.55 ) { call = 'It\'s running!'; cls = 'is-warn'; }
			else if ( fight.tension < 0.15 ) { call = 'Slack line!'; cls = 'is-warn'; }
			else if ( fight.tension >= fight.band[ 0 ] && fight.tension <= fight.band[ 1 ] ) { call = 'Good pressure'; cls = 'is-good'; }
			this.fCall.textContent = call;
			this.fCall.className = 'gm-fight-call ' + cls;

		}

		this.bite.classList.toggle( 'is-on', !! bite );
		updateCastMeter(this.cast,this.castBar,this.castLabel,casting,power);
		this.dot.classList.toggle( 'is-on', !! aiming && ! this.invOpen && ! this.standOpen && ! this.craftOpen );

	}

	// ---- catch card
	// info: GameState.lastCatch ({ species, kg, cm, value, newSpecies, record, prevBestKg, prevBestCm, kept })
	showCatch( info, ms = 9000 ) {

		const f = FISH[ info.species ];
		const inch = info.cm / 2.54, lb = info.kg * 2.20462;
		const badge = info.record ? '<span class="gm-badge is-record">★ New record</span>'
			: info.newSpecies ? '<span class="gm-badge is-new">New species</span>' : '<span class="gm-badge is-plain">Catch</span>';
		let note;
		if ( ! info.kept ) note = `<div class="gm-catch-note is-warn">No room in the ${ this.game.state.upgrades.hold > 0 ? 'hold' : 'cooler' } · you let it go</div>`;
		else if ( info.record ) note = `<div class="gm-catch-note">Previous best <b>${ info.prevBestKg.toFixed( 2 ) } kg</b> · ${ info.prevBestCm } cm. Beaten by ${ ( info.kg - info.prevBestKg ).toFixed( 2 ) } kg.</div>`;
		else if ( info.newSpecies ) note = '<div class="gm-catch-note">First one in your fish log.</div>';
		else note = `<div class="gm-catch-note">Your best: ${ info.prevBestKg.toFixed( 2 ) } kg · ${ info.prevBestCm } cm</div>`;
		// splash burst around the fish as it lands in view
		let drops = '';
		for ( let i = 0; i < 26; i ++ ) {

			const a = ( i / 26 ) * Math.PI * 2 + Math.random() * 0.3, r = 90 + Math.random() * 260;
			drops += `<i style="--s:${ ( 4 + Math.random() * 12 ).toFixed( 1 ) }px;--x:${ ( Math.cos( a ) * r * 1.8 ).toFixed( 0 ) }px;--y:${ ( Math.sin( a ) * r * 0.55 - 40 ).toFixed( 0 ) }px;--d:${ ( 250 + Math.random() * 220 ).toFixed( 0 ) }ms"></i>`;

		}

		const c = this.catchCard;
		c.style.setProperty( '--gm-catch-ms', `${ ms }ms` );
		c.innerHTML = `
			<div class="gm-catch-top">
				<div class="gm-catch-eyebrow">${ badge }</div>
				<h2>${ f.name }</h2>
				<div class="gm-catch-sci">${ f.sci || '' }</div>
			</div>
			<div class="gm-catch-stage"><canvas></canvas><div class="gm-splash">${ drops }</div></div>
			<div class="gm-catch-bottom">
				<div class="gm-catch-stats">
					<div class="gm-stat"><span>Length</span><b>${ info.cm }<small>cm</small></b><i>${ inch.toFixed( 1 ) } in</i></div>
					<div class="gm-stat"><span>Weight</span><b>${ info.kg < 1 ? info.kg.toFixed( 2 ) : info.kg.toFixed( 1 ) }<small>kg</small></b><i>${ lb.toFixed( 1 ) } lb</i></div>
					<div class="gm-stat is-value"><span>Value</span><b>$${ info.value }</b><i>${ info.kept ? 'in the cooler' : 'let go' }</i></div>
				</div>
				${ note }
				<div class="gm-catch-foot"><kbd>Click</kbd> or <kbd>E</kbd> to continue<span class="gm-catch-timer"><span></span></span></div>
			</div>`;
		// restart the entrance even when a card is already up
		c.classList.remove( 'is-on' );
		void c.offsetWidth;
		c.classList.add( 'is-on' );
		this.catchScrim.classList.add( 'is-on' );
		this.catchOpen = true;
		// the fish itself: the real model in a studio, drawn live into the stage canvas
		try {

			if ( ! this.portrait ) this.portrait = new FishPortrait();
			if ( this.portrait.attach( c.querySelector( '.gm-catch-stage canvas' ) ) ) this.portrait.show( info.species, info.kg );

		} catch ( e ) {

			console.warn( 'fish portrait unavailable', e );

		}

	}

	hideCatch() {

		this.catchCard.classList.remove( 'is-on' );
		this.catchScrim.classList.remove( 'is-on' );
		this.catchOpen = false;
		if ( this.portrait ) this.portrait.detach();

	}

	// ---- inventory
	toggleInventory( force ) {

		this.invOpen = force ?? ! this.invOpen;
		if ( this.invOpen ) {

			this.closeStand();
			this.toggleCraft( false );
			this.renderInventory();
			releaseMouse();

		}

		this.inv.classList.toggle( 'is-open', this.invOpen );

	}

	renderInventory() {

		const s = this.game.state;
		const nameOf = ( f ) => ( FISH[ f.species ] || ITEMS[ f.species ] ).name;
		// backpack as slots: one cell per stack, click to select, then act on it below
		const ico = ( f ) => ( FISH[ f.species ] ? itemIcon( 'fish' ) : itemIcon( f.species ) );
		const slots = s.inventory.map( ( f ) => `<button type="button" class="gm-slot${ this._sel === f.id ? ' is-sel' : '' }" data-slot="${ f.id }" aria-label="${ nameOf( f ) }"><span class="gm-slot-ico">${ ico( f ) }</span>${ ( f.count || 1 ) > 1 ? `<span class="gm-slot-n">×${ f.count }</span>` : '' }<span class="gm-slot-name">${ nameOf( f ) }</span></button>` ).join( '' );
		const sel = s.inventory.find( ( f ) => f.id === this._sel );
		let actions = '';
		if ( sel ) {

			const it = ITEMS[ sel.species ], fish = !! FISH[ sel.species ];
			const btns = [];
			if ( it && it.drink ) btns.push( `<button class="gm-mini" data-act="drink">Drink</button>` );
			else if ( ( it && it.food ) || fish ) btns.push( `<button class="gm-mini" data-act="eat">Eat</button>` );
			if ( it ) btns.push( `<button class="gm-mini" data-act="throw">Throw (Q)</button>` );
			btns.push( `<button class="gm-mini" data-act="release">${ fish ? 'Release' : 'Discard' }</button>` );
			actions = `<div class="gm-item-actions">${ btns.join( '' ) }</div>`;

		}
		const logged = Object.entries( s.log ).filter( ( [ k ] ) => FISH[ k ] ).map( ( [ k, v ] ) => `${ FISH[ k ].name }: ${ v.count } caught, best ${ v.bestKg.toFixed( 2 ) } kg · ${ v.bestCm ?? Math.round( fishLengthCm( k, v.bestKg ) ) } cm` ).join( '<br>' );
		const capacity = Math.min( 100, Math.round( s.holdKg / s.stats.holdKg * 100 ) );
		const plan = this._buildPlan || ( this._buildPlan = new Set( [ '0,0', '1,0', '2,0', '0,1', '1,1', '2,1', '0,2', '1,2', '2,2' ] ) );
		const planGrid = [ 0, 1, 2 ].flatMap( ( row ) => [ 0, 1, 2 ].map( ( col ) => {

			const key = `${ col },${ row }`;
			return `<button type="button" class="gm-plan-cell${ plan.has( key ) ? ' is-on' : '' }${ key === '1,1' ? ' is-core' : '' }" data-plan="${ key }" aria-label="Blueprint square ${ col + 1 }, ${ row + 1 }"></button>`;

		} ) ).join( '' );
		this.inv.innerHTML = `
			<h2>Backpack</h2>
			<p class="gm-sub">${ s.inventory.length } stacks · ${ s.holdKg.toFixed( 1 ) } of ${ s.stats.holdKg } kg · worth $${ s.holdValue }</p>
			<div class="gm-capacity" aria-label="Backpack capacity ${ capacity } percent"><span style="width:${ capacity }%"></span></div>
			<div class="gm-slots">${ slots || '<div class="gm-empty" style="grid-column:1/-1">Nothing yet. Scavenge the beach, chop wood, fish — or buy supplies from Rosa.</div>' }</div>
			${ actions }
			<div class="gm-build-row">
				<div class="gm-build-cost"><b>Draw your foundation</b><br>Tap squares to shape it · needs ${ BUILD_COST_TEXT }</div>
				<div class="gm-build-plan" aria-label="Foundation blueprint">${ planGrid }</div>
				<button class="gm-btn" data-build>Build</button>
			</div>
			${ logged ? `<div class="gm-log"><b>Fish log</b><br>${ logged }</div>` : '' }
			<div class="gm-foot"><span class="gm-sub">Q throws the selected item · sell at the fish stand</span><span><button class="gm-btn is-ghost" data-craft>Craft</button> <button class="gm-btn is-ghost" data-close>Close (I)</button></span></div>`;
		this.inv.querySelector( '[data-close]' ).onclick = () => this.toggleInventory( false );
		this.inv.querySelector( '[data-craft]' ).onclick = () => { this.toggleInventory( false ); this.toggleCraft( true ); };
		for ( const sl of this.inv.querySelectorAll( '[data-slot]' ) ) sl.onclick = () => { this._sel = Number( sl.dataset.slot ); this.renderInventory(); };
		for ( const cell of this.inv.querySelectorAll( '[data-plan]' ) ) cell.onclick = () => {

			const key = cell.dataset.plan;
			if ( key === '1,1' ) return; // a fixed centre keeps the plan attached to its anchor
			if ( plan.has( key ) ) plan.delete( key ); else plan.add( key );
			this.renderInventory();

		};
		for ( const b of this.inv.querySelectorAll( '[data-act]' ) ) b.onclick = () => {

			const id = this._sel, act = b.dataset.act;
			if ( act === 'eat' || act === 'drink' ) this.game.useItem( id, act );
			else if ( act === 'throw' ) this.game.throwItem( id );
			else if ( act === 'release' ) { s.release( id ); this._sel = null; }
			this.renderInventory();

		};
		const bb = this.inv.querySelector( '[data-build]' );
		if ( bb ) bb.onclick = () => { this.toggleInventory( false ); this.game.startBuild( [ ...plan ] ); };

	}

	// ---- campfire crafting: categories, recipes, material needs, Craft button
	toggleCraft( force ) {

		this.craftOpen = force ?? ! this.craftOpen;
		if ( this.craftOpen ) {

			this.closeStand();
			this.toggleInventory( false );
			this.renderCraft();
			releaseMouse();

		}
		this.craft.classList.toggle( 'is-open', this.craftOpen );

	}

	renderCraft() {

		const s = this.game.state;
		const recipes = RECIPES.filter( ( r ) => r.cat === this._craftCat );
		if ( ! recipes.some( ( r ) => r.id === this._craftSel ) ) this._craftSel = recipes[ 0 ] && recipes[ 0 ].id;
		const sel = recipes.find( ( r ) => r.id === this._craftSel ) || null;
		const cats = CATEGORIES.map( ( c ) => `<button type="button" class="gm-craft-cat${ c === this._craftCat ? ' is-on' : '' }" data-cat="${ c }">${ c }</button>` ).join( '' );
		const list = recipes.map( ( r ) => {

			const ok = canCraft( s, r );
			return `<button type="button" class="gm-craft-item${ r.id === this._craftSel ? ' is-sel' : '' }" data-recipe="${ r.id }">
				<span class="gm-ci-ico">${ itemIcon( Object.keys( r.out )[ 0 ] ) }</span><span class="gm-ci-name">${ r.name }</span>
				<span class="${ ok ? 'gm-ci-ok' : 'gm-ci-miss' }">${ ok ? 'ready' : 'short' }</span></button>`;

		} ).join( '' );
		let detail;
		if ( sel ) {

			const ok = canCraft( s, sel );
			const status = needsStatus( s, sel.needs );
			const needsRows = Object.keys( sel.needs ).map( ( k ) => {

				const st = status[ k ];
				const label = k === 'fish' ? 'any fish' : ( ITEMS[ k ] ? ITEMS[ k ].name : k );
				return `<div class="gm-nrow ${ st.ok ? 'is-ok' : 'is-short' }"><span>${ label }</span><span>${ st.have } / ${ st.need }</span></div>`;

			} ).join( '' );
			detail = `<div class="gm-craft-detail">
				<div class="gm-cd-head"><span class="gm-ci-ico">${ itemIcon( Object.keys( sel.out )[ 0 ] ) }</span><h4>${ sel.name }</h4></div>
				<p class="gm-cd-desc">${ sel.desc }<br><span class="gm-sub">makes: ${ Object.keys( sel.out ).map( ( k ) => `${ ITEMS[ k ].name } ×${ sel.out[ k ] }` ).join( ', ' ) }</span></p>
				<div class="gm-craft-needs">${ needsRows }</div>
				<div class="gm-foot"><span class="gm-sub">${ needsText( sel.needs ) }</span>
				<button class="gm-btn" data-do="${ sel.id }" ${ ok ? '' : 'disabled' }>Craft</button></div>
			</div>`;

		} else detail = '<div class="gm-craft-detail"><div class="gm-empty">Pick a recipe.</div></div>';
		this.craft.innerHTML = `
			<h2>Campfire crafting</h2>
			<p class="gm-sub">Turn driftwood, stone and seabed finds into tools and trinkets.</p>
			<div class="gm-craft-grid">
				<div class="gm-craft-col"><h3>Kind</h3>${ cats }</div>
				<div class="gm-craft-col"><h3>Recipe</h3><div class="gm-craft-list">${ list }</div></div>
				${ detail }
			</div>
			<div class="gm-foot"><span class="gm-sub">materials come from the backpack · Close (I)</span><button class="gm-btn is-ghost" data-close>Close</button></div>`;
		this.craft.querySelector( '[data-close]' ).onclick = () => this.toggleCraft( false );
		for ( const b of this.craft.querySelectorAll( '[data-cat]' ) ) b.onclick = () => { this._craftCat = b.dataset.cat; this.renderCraft(); };
		for ( const b of this.craft.querySelectorAll( '[data-recipe]' ) ) b.onclick = () => { this._craftSel = b.dataset.recipe; this.renderCraft(); };
		const doBtn = this.craft.querySelector( '[data-do]' );
		if ( doBtn ) doBtn.onclick = () => this.game.craftRecipe( doBtn.dataset.do );

	}

	// ---- trading: every vendor buys and sells; shops also stock goods
	openStand( vendor ) {

		this.standOpen = true;
		this.vendor = vendor;
		this.toggleInventory( false );
		this.toggleCraft( false );
		// fresh visit: default tab, cleared selection/offer, a new haggle thread
		this._trade = {
			tab: vendor.kind === 'shop' ? 'buy' : 'sell',
			selKey: null, selFish: null, offer: 0, offerFor: 0,
			deal: null, line: '',
		};
		this._standSig = null;
		this.renderTrade();
		this.stand.classList.add( 'is-open' );
		releaseMouse();

	}

	closeStand() {

		this.standOpen = false;
		this._trade = null;
		this.stand.classList.remove( 'is-open', 'is-shop', 'is-trade' );
		if ( this._shopPortrait ) this._shopPortrait.show( null );

	}

	_repKey() {

		return ( this.vendor && ( this.vendor.repKey || this.vendor.name ) ) || 'Fish buyer';

	}

	// the haggle thread with this vendor; its tier tracks the live reputation
	_tradeDeal() {

		const t = this._trade;
		if ( ! t ) return null;
		const tier = this.game.state.repTier( this._repKey() );
		if ( ! t.deal ) t.deal = new Deal( tier );
		else t.deal.tier = tier;
		return t.deal;

	}

	// what the vendor sells: bait, fuel, shelf items (+ tier-locked specials) and upgrades
	_stockEntries() {

		const s = this.game.state, v = this.vendor || {};
		const ti = s.repTier( this._repKey() );
		const disc = REP_TIERS[ ti ].buyDisc;
		const out = [];
		const afford = ( p ) => p == null ? false : s.money >= p;
		if ( v.sellsBait ) {

			const price = buyPrice( BAIT_PRICE, ti );
			out.push( { kind: 'bait', key: 'bait', name: 'Fresh bait', price, stock: `${ s.bait } pack${ s.bait === 1 ? '' : 's' }`,
				sub: 'the next cast bites sooner', afford: afford( price ) } );

		}
		const missing = s.stats.fuelL - s.fuelL;
		if ( ( v.sells || [] ).includes( 'fuel' ) && missing > 0.5 ) {

			const perL = FUEL_PRICE * ( 1 - disc );
			const litres = Math.min( missing, Math.floor( s.money / perL ) );
			const cost = Math.ceil( litres * perL );
			out.push( { kind: 'fuel', key: 'fuel', name: 'Diesel', price: cost, stock: `${ s.fuelL.toFixed( 0 ) } of ${ s.stats.fuelL } L`,
				sub: `$${ perL.toFixed( 2 ) }/L · fills ${ litres.toFixed( 0 ) } L`, afford: litres > 0 } );

		}
		const itemKeys = [ ...( v.items || [] ) ];
		for ( const [ t, keys ] of Object.entries( v.tierItems || {} ) ) if ( ti >= + t ) itemKeys.push( ...keys );
		for ( const key of [ ...new Set( itemKeys ) ] ) {

			const it = ITEMS[ key ];
			if ( ! it || ! Number.isFinite( it.price ) ) continue;
			const price = buyPrice( it.price, ti );
			out.push( { kind: 'item', key, name: it.name, price, oldPrice: it.price, stock: 'In stock',
				sub: it.desc || '', afford: afford( price ) } );

		}
		// only shop-kind vendors stock upgrades; a buyer's counter is fish money only
		const sells = v.kind === 'shop' ? ( v.sells || Object.keys( UPGRADES ) ) : [];
		for ( const [ key, track ] of Object.entries( UPGRADES ) ) {

			if ( ! sells.includes( key ) ) continue;
			const cur = track.levels[ s.upgrades[ key ] | 0 ];
			const next = nextLevel( s.upgrades, key );
			if ( ! next ) {

				out.push( { kind: 'upgrade', key, name: track.name, price: null, maxed: true, stock: 'Top of the line',
					sub: `Now: ${ cur.label }`, afford: false } );
				continue;

			}
			const price = buyPrice( next.cost, ti );
			out.push( { kind: 'upgrade', key, name: track.name, price, oldPrice: next.cost, stock: `Now: ${ cur.label }`,
				sub: `Next: ${ next.label }`, afford: afford( price ) } );

		}
		// Pak Joko's hull ladder: boats are bought in order, the dock shows the last one
		if ( v.boatSeller ) {

			const nextHull = BOATS.find( ( x ) => ! ownedBoats( s ).includes( x.id ) );
			for ( const b of BOATS ) {

				const owned = ownedBoats( s ).includes( b.id );
				const isCurrent = s.boat === b.id;
				const locked = ! owned && nextHull && nextHull.id !== b.id;
				const price = buyPrice( b.price, ti );
				out.push( {
					kind: 'boat', key: b.id, name: b.name,
					price: owned || locked ? null : price, oldPrice: b.price,
					maxed: owned, afford: ! owned && ! locked && afford( price ),
					stock: owned ? ( isCurrent ? 'Di dermaga' : 'Dimiliki' ) : ( locked ? 'Terkunci' : `Tier ${ b.tier } · ${ '★'.repeat( b.stars ) }` ),
					sub: `${ b.quality } · ~${ b.speed } km/h · hold ×${ b.holdMul } · ${ b.blurb }`,
				} );

			}

		}
		return out;

	}

	renderTrade() {

		const s = this.game.state, v = this.vendor || {};
		const t = this._trade || ( this._trade = { tab: 'sell', selKey: null, selFish: null, offer: 0, offerFor: 0, deal: null, line: '' } );
		const key = this._repKey();
		const pts = s.repPoints( key ), info = repInfo( pts );
		const stock = this._stockEntries();
		if ( t.tab === 'buy' && ! stock.length ) t.tab = 'sell';
		if ( t.tab === 'sell' && ! s.inventory.length && stock.length ) t.tab = 'buy';
		const repBadge = `<div class="gm-rep"><b>${ info.name }</b><span>${ pts } pts${ info.next ? ` · ${ info.next.need } to ${ info.next.name }` : ' · top tier' }</span></div>`;
		const head = `<div class="gm-trade-head"><h2>${ v.name || 'Trader' }</h2>${ repBadge }</div>`;
		const tabs = `<div class="gm-tabs">
			<button class="gm-tab ${ t.tab === 'sell' ? 'is-on' : '' }" data-tab="sell">Sell</button>
			${ stock.length ? `<button class="gm-tab ${ t.tab === 'buy' ? 'is-on' : '' }" data-tab="buy">Buy</button>` : '' }
		</div>`;
		const sub = `<p class="gm-sub">${ v.greeting || v.idle || '' } · You have $${ s.money.toLocaleString() }</p>`;
		this.stand.classList.add( 'is-trade' );
		this.stand.innerHTML = head + sub + tabs + ( t.tab === 'buy' ? this._buyBody( stock ) : this._sellBody() )
			+ `<div class="gm-foot"><button class="gm-btn is-ghost" data-close>Leave (E)</button></div>`;
		this.stand.querySelector( '[data-close]' ).onclick = () => this.closeStand();
		for ( const b of this.stand.querySelectorAll( '[data-tab]' ) ) b.onclick = () => { t.tab = b.dataset.tab; this._standSig = null; this.renderTrade(); };
		if ( t.tab === 'buy' ) this._wireBuy( stock );
		else this._wireSell();

	}

	// ---- sell tab: pick a stack, haggle within the buyer's mood, or take the cut price
	_sellBody() {

		const s = this.game.state, t = this._trade;
		const nameOf = ( f ) => ( FISH[ f.species ] || ITEMS[ f.species ] ).name;
		const rows = s.inventory.map( ( f ) => {

			const base = f.value * ( f.count || 1 );
			const meta = `${ f.kg.toFixed( 2 ) } kg${ Number.isFinite( f.cm ) ? ` · ${ f.cm } cm` : '' }${ f.count > 1 ? ` · ×${ f.count }` : '' }`;
			return `<button class="gm-trow ${ f.id === t.selFish ? 'is-sel' : '' }" data-fish="${ f.id }">
				<span class="gm-ti">${ itemIcon( FISH[ f.species ] ? 'fish' : f.species ) }</span>
				<span><span class="gm-tname">${ nameOf( f ) }</span><span class="gm-tmeta">${ meta }</span></span>
				<span class="gm-tprice">$${ base }</span></button>`;

		} ).join( '' );
		const list = `<div class="gm-tlist">${ rows || '<div class="gm-empty">Your backpack is empty.</div>' }</div>`;
		return `<div class="gm-trade-grid">${ list }${ this._sellDetail() }</div>`
			+ `<div class="gm-foot"><span class="gm-sub">Haggle carefully — push too hard and the price drops</span><button class="gm-btn" data-all ${ s.inventory.length ? '' : 'disabled' }>Sell all · $${ s.holdValue }</button></div>`;

	}

	_sellDetail() {

		const s = this.game.state, t = this._trade;
		const f = s.inventory.find( ( x ) => x.id === t.selFish ) || s.inventory[ 0 ];
		if ( ! f ) {

			return `<div class="gm-tdetail"><div class="gm-empty" style="padding-top:calc(60*var(--tw-u))">Nothing to sell.<br>Fill your backpack first.</div></div>`;

		}
		if ( t.offerFor !== f.id ) { t.selFish = f.id; t.offerFor = f.id; t.offer = f.value * ( f.count || 1 ); }
		const deal = this._tradeDeal();
		const base = f.value * ( f.count || 1 );
		const offer = Math.max( deal.offerFloor( base ), Math.min( deal.offerCeil( base ), Math.round( t.offer ) ) );
		t.offer = offer;
		const name = ( FISH[ f.species ] || ITEMS[ f.species ] ).name;
		const moodTxt = deal.cut
			? `Last offer: $${ cutPrice( base ) } — take it or walk away.`
			: ( t.line === 'refuse' ? 'He shakes his head — too rich for his blood.'
				: MOOD_LINES[ Math.min( deal.mood, MOOD_LINES.length - 1 ) ] );
		const moodCls = deal.cut || deal.mood >= 2 ? 'is-hot' : deal.mood === 0 ? 'is-warm' : '';
		const specs = `<div class="gm-dspecs"><span><b>${ f.kg.toFixed( 2 ) }</b> kg</span>${ Number.isFinite( f.cm ) ? `<span><b>${ f.cm }</b> cm</span>` : '' }${ f.count > 1 ? `<span><b>×${ f.count }</b> stack</span>` : '' }<span>face <b>$${ base }</b></span></div>`;
		const offerBox = deal.cut
			? `<div class="gm-offer is-locked"><span class="gm-price">$${ cutPrice( base ) }<small>his final word</small></span></div>
				<div class="gm-dfoot"><button class="gm-btn" data-acceptcut>Take it</button><button class="gm-btn is-ghost" data-walk>Walk away</button></div>`
			: `<div class="gm-offer"><button class="gm-mini gm-step" data-offer="-">−</button>
				<span class="gm-price">$${ offer }<small>your offer · he pays up to $${ deal.limit( base ) }</small></span>
				<button class="gm-mini gm-step" data-offer="+">+</button></div>
			<div class="gm-dfoot"><button class="gm-btn" data-propose>Propose $${ offer }</button></div>`;
		return `<div class="gm-tdetail">
			<div class="gm-dhead"><span class="gm-ti">${ itemIcon( FISH[ f.species ] ? 'fish' : f.species ) }</span>
				<div><h4>${ name }</h4><div class="gm-dsub">${ f.record ? 'Trophy catch' : 'Fresh catch' }</div></div></div>
			${ specs }${ offerBox }
			<div class="gm-mood ${ moodCls }">${ moodTxt }</div></div>`;

	}

	_wireSell() {

		const s = this.game.state, t = this._trade, key = this._repKey(), deal = this._tradeDeal();
		for ( const b of this.stand.querySelectorAll( '[data-fish]' ) ) b.onclick = () => {

			t.selFish = Number( b.dataset.fish ); t.offerFor = 0; t.line = '';
			this._standSig = null; this.renderTrade();

		};
		const all = this.stand.querySelector( '[data-all]' );
		if ( all ) all.onclick = () => {

			const r = this.game.sellAll();
			if ( r.count ) s.addRep( key, 1 );

		};
		for ( const b of this.stand.querySelectorAll( '[data-offer]' ) ) b.onclick = () => {

			const f = s.inventory.find( ( x ) => x.id === t.selFish ) || s.inventory[ 0 ];
			if ( ! f ) return;
			const base = f.value * ( f.count || 1 );
			const step = Math.max( 1, Math.round( base * 0.05 ) );
			t.offer = Math.max( deal.offerFloor( base ), Math.min( deal.offerCeil( base ), t.offer + ( b.dataset.offer === '+' ? step : - step ) ) );
			this._standSig = null; this.renderTrade();

		};
		const prop = this.stand.querySelector( '[data-propose]' );
		if ( prop ) prop.onclick = () => {

			const f = s.inventory.find( ( x ) => x.id === t.selFish ) || s.inventory[ 0 ];
			if ( ! f || deal.done ) return;
			const base = f.value * ( f.count || 1 );
			const r = deal.propose( t.offer, base );
			if ( r.result === 'accept' ) {

				const price = r.price;
				this.game.sellPriced( [ f.id ], () => price, key, price > base ? 2 : 1 );
				deal.reset();
				t.selFish = null; t.offerFor = 0; t.offer = 0; t.line = '';

			} else if ( r.result === 'walkout' ) {

				s.addRep( key, - 2 );
				t.line = 'deal';

			} else {

				s.addRep( key, - 1 );
				t.line = 'refuse';

			}
			this._standSig = null; this.renderTrade();

		};
		const cut = this.stand.querySelector( '[data-acceptcut]' );
		if ( cut ) cut.onclick = () => {

			const f = s.inventory.find( ( x ) => x.id === t.selFish ) || s.inventory[ 0 ];
			if ( ! f ) return;
			const r = deal.acceptCut( f.value * ( f.count || 1 ) );
			if ( r ) {

				const price = r.price;
				this.game.sellPriced( [ f.id ], () => price, key, 1 );
				deal.reset();
				t.selFish = null; t.offerFor = 0; t.offer = 0; t.line = '';
				this._standSig = null; this.renderTrade();

			}

		};
		const walk = this.stand.querySelector( '[data-walk]' );
		if ( walk ) walk.onclick = () => {

			t.selFish = null; t.offerFor = 0; t.offer = 0; t.line = '';
			this._standSig = null; this.renderTrade();

		};

	}

	// ---- buy tab: item list → detail card → live 3D preview of the selection
	_buyBody( stock ) {

		const t = this._trade;
		if ( ! t.selKey || ! stock.some( ( e ) => e.key === t.selKey ) ) t.selKey = ( stock.find( ( e ) => ! e.maxed ) || stock[ 0 ] ).key;
		const rows = stock.map( ( e ) => `<button class="gm-trow ${ e.key === t.selKey ? 'is-sel' : '' }" data-buy="${ e.key }">
			<span class="gm-ti">${ itemIcon( e.kind === 'item' ? e.key : e.kind === 'bait' ? 'fish' : e.kind === 'fuel' ? 'diesel' : e.kind === 'boat' ? 'boat' : 'box' ) }</span>
			<span><span class="gm-tname">${ e.name }${ e.maxed ? ' <span class="gm-own">maxed</span>' : '' }</span><span class="gm-tmeta">${ e.stock }</span></span>
			<span class="gm-tprice ${ e.maxed ? 'is-max' : '' }">${ e.maxed ? '—' : `$${ e.price }` }</span></button>` ).join( '' );
		const e = stock.find( ( x ) => x.key === t.selKey );
		const disc = REP_TIERS[ this.game.state.repTier( this._repKey() ) ].buyDisc;
		const priceHtml = e.price == null ? '<span class="gm-have">—</span>'
			: `$${ e.price }${ e.oldPrice && disc > 0 ? `<span class="gm-price-old">$${ e.oldPrice }</span>` : '' }`;
		const detail = `<div class="gm-tdetail"><div class="gm-dhead"><span class="gm-ti">${ itemIcon( e.kind === 'item' ? e.key : e.kind === 'bait' ? 'fish' : e.kind === 'fuel' ? 'diesel' : e.kind === 'boat' ? 'boat' : 'box' ) }</span>
			<div><h4>${ e.name }</h4><div class="gm-dsub">${ e.sub || '' }</div></div></div>
			<div class="gm-dspecs"><span>price <b>${ priceHtml }</b></span><span>stock <b>${ e.stock }</b></span></div>
			${ disc > 0 ? `<div class="gm-tier-tag">Regular discount −${ Math.round( disc * 100 ) }%</div>` : '' }
			<div class="gm-buydetail"><div class="gm-mood is-warm">${ e.maxed ? 'Top of the line — nothing left to upgrade.' : 'In stock. Coins talk.' }</div>
			<button class="gm-btn" data-do-buy ${ e.maxed || e.price == null || ! e.afford ? 'disabled' : '' }>${ e.maxed ? 'Owned' : e.price == null ? 'Terkunci' : `Buy · $${ e.price }` }</button></div></div>`;
		return `<div class="gm-trade-grid is-buy"><div class="gm-tlist">${ rows }</div>${ detail }
			<div class="gm-shop-preview"><canvas></canvas><div class="gm-shop-pvname"></div></div></div>`;

	}

	_wireBuy( stock ) {

		const s = this.game.state, t = this._trade, key = this._repKey();
		const ti = s.repTier( key ), disc = REP_TIERS[ ti ].buyDisc;
		for ( const b of this.stand.querySelectorAll( '[data-buy]' ) ) b.onclick = () => {

			t.selKey = b.dataset.buy; this._standSig = null; this.renderTrade();

		};
		const doBtn = this.stand.querySelector( '[data-do-buy]' );
		if ( doBtn ) doBtn.onclick = () => {

			const e = stock.find( ( x ) => x.key === t.selKey );
			if ( ! e || e.maxed ) return;
			let ok = false;
			if ( e.kind === 'bait' ) ok = !! this.game.buyBait( e.price );
			else if ( e.kind === 'fuel' ) ok = this.game.refuel( disc ) > 0;
			else if ( e.kind === 'item' ) ok = this.game.buyItem( e.key, e.price );
			else if ( e.kind === 'upgrade' ) ok = !! this.game.buy( e.key, disc );
			else if ( e.kind === 'boat' ) ok = !! this.game.buyBoat( e.key );
			if ( ok ) s.addRep( key, 1 );
			this._standSig = null; this.renderTrade();

		};
		// 3D product shot on the selection (turntable keeps spinning via updateShopPreview)
		const pv = this.stand.querySelector( '.gm-shop-preview' );
		const pvName = this.stand.querySelector( '.gm-shop-pvname' );
		const pp = shopPortrait();
		if ( ! pp || ! pv ) return;
		for ( const e of stock ) if ( e.kind !== 'boat' && ! pp.meshes.has( e.key ) ) pp.add( e.key, shopPreviewMesh( e.key ) );
		// boats have no turntable prop — show the name card only
		if ( pp.attach( pv.querySelector( 'canvas' ) ) ) {

			this._shopPortrait = pp;
			const e = stock.find( ( x ) => x.key === t.selKey ) || stock[ 0 ];
			if ( e.kind === 'boat' ) {

				pp.show( null );
				pv.querySelector( 'canvas' ).style.visibility = 'hidden';

			} else {

				pv.querySelector( 'canvas' ).style.visibility = '';
				pp.show( e.kind === 'bait' ? 'bait' : e.key );

			}
			pvName.textContent = e.name;
			for ( const row of this.stand.querySelectorAll( '.gm-trow' ) ) row.classList.toggle( 'is-pv', row.dataset.buy === t.selKey );

		}

	}

}

// the shop's turntable keeps spinning while the panel is open (called from update)
GameHUD.prototype.updateShopPreview = function ( dt ) {

	const pp = this._shopPortrait;
	if ( pp ) pp.update( dt );

};

function releaseMouse() {

	try {

		// go through the UI so the unlock reads as ours, not as the player's Escape
		const ui = window.__ui;
		if ( ui && ui.releasePointer ) ui.releasePointer();
		else if ( document.pointerLockElement && document.exitPointerLock ) document.exitPointerLock();

	} catch ( e ) { /* ignore */ }

}
