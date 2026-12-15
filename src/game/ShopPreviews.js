import { Mesh, Vector3 } from '../engine/index.js';
import { prepare, mergePrepared, cylinder, sphere, torus, rod, lathe, roundedBox, box, mat4 } from '../world/boat/GeoKit.js';
import { createPropMaterial, PAT } from './GameMaterials.js';
import { PropPortrait } from './PropPortrait.js';

// Product shots for the shop panel: one small prop per upgrade key, built with the
// same GeoKit + prop material as the world props, rendered on a turntable by
// PropPortrait into the preview canvas. `size` is the framing diameter in metres.

const M = ( x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx ) => mat4( x, y, z, rx, ry, rz, sx, sy, sz );
const V = ( x, y, z ) => new Vector3( x, y, z );

function geo( parts ) {

	return mergePrepared( parts.map( ( [ g, o ] ) => prepare( g, o ) ) );

}

const BUILDERS = {

	// ---- fishing line: a filled spool with the loose end
	line() {

		return {
			size: 0.34,
			parts: [
				[ cylinder( 0.09, 0.09, 0.07, 18 ), { color: 0x3a4048, rough: 0.4, metal: 0.6, pattern: PAT.machined } ],
				[ cylinder( 0.1, 0.1, 0.012, 18 ), { color: 0x9aa4ac, rough: 0.3, metal: 0.9, pattern: PAT.machined, matrix: M( 0, 0.041, 0 ) } ],
				[ cylinder( 0.1, 0.1, 0.012, 18 ), { color: 0x9aa4ac, rough: 0.3, metal: 0.9, pattern: PAT.machined, matrix: M( 0, - 0.041, 0 ) } ],
				[ cylinder( 0.052, 0.052, 0.078, 16 ), { color: 0xd8d2c0, rough: 0.8, pattern: PAT.braid } ],
				[ torus( 0.055, 0.007, 6, 18 ), { color: 0xd8d2c0, rough: 0.8, pattern: PAT.braid, matrix: M( 0.1, 0.02, 0, 0, Math.PI / 2, 0 ) } ],
			],
		};

	},

	// ---- reel: body, rotor arm and crank
	reel() {

		return {
			size: 0.3,
			parts: [
				[ cylinder( 0.055, 0.055, 0.05, 18 ), { color: 0x2c3138, rough: 0.35, metal: 0.7, pattern: PAT.machined, matrix: M( 0, 0.02, 0 ) } ],
				[ cylinder( 0.045, 0.045, 0.052, 16 ), { color: 0x8a6a2a, rough: 0.4, metal: 0.8, pattern: PAT.machined, matrix: M( 0, 0.02, 0.032, 0, Math.PI / 2, 0 ) } ],
				[ box( 0.008, 0.09, 0.008 ), { color: 0x3a4048, rough: 0.4, metal: 0.7, pattern: PAT.machined, matrix: M( 0.065, - 0.01, 0 ) } ],
				[ sphere( 0.012, 8, 6 ), { color: 0xd8d2c0, rough: 0.5, matrix: M( 0.065, - 0.055, 0 ) } ],
				[ roundedBox( 0.05, 0.03, 0.07, 0.008, 2 ), { color: 0x1c1e22, rough: 0.5, pattern: PAT.plain, matrix: M( 0, - 0.045, - 0.01 ) } ],
			],
		};

	},

	// ---- rod: a blank section with grip, reel seat and two guides
	rod() {

		const prof = [];
		for ( let i = 0; i <= 10; i ++ ) {

			const t = i / 10;
			prof.push( [ 0.011 - 0.009 * Math.pow( t, 0.8 ), - 0.35 + t * 0.75 ] );

		}
		return {
			size: 0.85,
			parts: [
				[ lathe( prof, 10 ), { color: 0x1a1e24, rough: 0.35, metal: 0.3, pattern: PAT.carbon } ],
				[ cylinder( 0.013, 0.014, 0.16, 10 ), { color: 0x2a2b2d, rough: 0.8, pattern: PAT.eva, matrix: M( 0, - 0.44, 0 ) } ],
				[ cylinder( 0.011, 0.011, 0.05, 10 ), { color: 0x2d3034, rough: 0.4, metal: 0.6, pattern: PAT.machined, matrix: M( 0, - 0.32, - 0.012 ) } ],
				[ torus( 0.014, 0.002, 5, 12 ), { color: 0xb7bcc0, rough: 0.3, metal: 0.9, pattern: PAT.machined, matrix: M( 0, 0.12, - 0.016, Math.PI / 2, 0, 0 ) } ],
				[ torus( 0.011, 0.0018, 5, 12 ), { color: 0xb7bcc0, rough: 0.3, metal: 0.9, pattern: PAT.machined, matrix: M( 0, 0.3, - 0.011, Math.PI / 2, 0, 0 ) } ],
			],
		};

	},

	// ---- fish hold: an insulated chest with a lid
	hold() {

		return {
			size: 0.6,
			parts: [
				[ roundedBox( 0.5, 0.3, 0.32, 0.03, 2 ), { color: 0xe8e4da, rough: 0.5, pattern: PAT.plain } ],
				[ roundedBox( 0.52, 0.08, 0.34, 0.03, 2 ), { color: 0x3a6ea8, rough: 0.5, pattern: PAT.plain, matrix: M( 0, 0.16, 0 ) } ],
				[ box( 0.12, 0.04, 0.02 ), { color: 0x2c3138, rough: 0.4, metal: 0.6, pattern: PAT.machined, matrix: M( 0, 0.02, 0.165 ) } ],
			],
		};

	},

	// ---- fuel tank: a jerrycan with cap and handle
	fuel() {

		return {
			size: 0.4,
			parts: [
				[ box( 0.24, 0.34, 0.16 ), { color: 0xb2261c, rough: 0.55, pattern: PAT.rusty } ],
				[ box( 0.1, 0.05, 0.06 ), { color: 0xb2261c, rough: 0.55, pattern: PAT.rusty, matrix: M( 0, 0.19, - 0.02 ) } ],
				[ cylinder( 0.025, 0.025, 0.05, 10 ), { color: 0x2c3138, rough: 0.4, metal: 0.6, pattern: PAT.machined, matrix: M( 0.06, 0.2, 0.03 ) } ],
				[ box( 0.2, 0.02, 0.12 ), { color: 0x8f1f16, rough: 0.6, pattern: PAT.rusty, matrix: M( 0, - 0.18, 0 ) } ],
			],
		};

	},

	// ---- engine: a marine diesel block with exhaust and flywheel
	engine() {

		return {
			size: 0.55,
			parts: [
				[ roundedBox( 0.34, 0.26, 0.3, 0.02, 2 ), { color: 0x3a6ea8, rough: 0.5, metal: 0.4, pattern: PAT.machined } ],
				[ cylinder( 0.09, 0.09, 0.05, 16 ), { color: 0x2c3138, rough: 0.4, metal: 0.7, pattern: PAT.machined, matrix: M( 0, 0, 0.18, Math.PI / 2, 0, 0 ) } ],
				[ cylinder( 0.03, 0.03, 0.22, 10 ), { color: 0x8a8f96, rough: 0.35, metal: 0.9, pattern: PAT.machined, matrix: M( 0.12, 0.2, - 0.02 ) } ],
				[ box( 0.2, 0.06, 0.1 ), { color: 0x2c3138, rough: 0.45, metal: 0.5, pattern: PAT.machined, matrix: M( 0, - 0.16, 0.05 ) } ],
			],
		};

	},

	// ---- boat lights: the light bar with two lamp heads
	lights() {

		return {
			size: 0.45,
			parts: [
				[ roundedBox( 0.3, 0.07, 0.09, 0.02, 2 ), { color: 0x2c3138, rough: 0.45, metal: 0.5, pattern: PAT.machined } ],
				[ cylinder( 0.032, 0.032, 0.06, 14 ), { color: 0xf6e9b8, rough: 0.25, metal: 0.1, pattern: PAT.plain, matrix: M( - 0.09, 0.01, 0.06, Math.PI / 2, 0, 0 ) } ],
				[ cylinder( 0.032, 0.032, 0.06, 14 ), { color: 0xf6e9b8, rough: 0.25, metal: 0.1, pattern: PAT.plain, matrix: M( 0.09, 0.01, 0.06, Math.PI / 2, 0, 0 ) } ],
				[ torus( 0.033, 0.005, 5, 14 ), { color: 0x9aa4ac, rough: 0.3, metal: 0.9, pattern: PAT.machined, matrix: M( - 0.09, 0.01, 0.095, Math.PI / 2, 0, 0 ) } ],
				[ torus( 0.033, 0.005, 5, 14 ), { color: 0x9aa4ac, rough: 0.3, metal: 0.9, pattern: PAT.machined, matrix: M( 0.09, 0.01, 0.095, Math.PI / 2, 0, 0 ) } ],
			],
		};

	},

	// ---- fish finder: a head unit with a lit screen
	fishFinder() {

		return {
			size: 0.34,
			parts: [
				[ roundedBox( 0.22, 0.16, 0.09, 0.02, 2 ), { color: 0x22262c, rough: 0.5, pattern: PAT.plain } ],
				[ box( 0.16, 0.1, 0.012 ), { color: 0x2e7d5b, rough: 0.2, pattern: PAT.plain, matrix: M( 0, 0.01, 0.048 ) } ],
				[ cylinder( 0.02, 0.02, 0.02, 10 ), { color: 0x3a4048, rough: 0.4, metal: 0.6, pattern: PAT.machined, matrix: M( 0.07, - 0.05, 0.03, Math.PI / 2, 0, 0 ) } ],
				[ sphere( 0.008, 8, 6 ), { color: 0xd04030, rough: 0.3, pattern: PAT.plain, matrix: M( - 0.06, - 0.05, 0.045 ) } ],
			],
		};

	},

	// ---- diving tank: a cylinder bottle with valve and a short hose
	tank() {

		return {
			size: 0.5,
			parts: [
				[ cylinder( 0.09, 0.09, 0.42, 16 ), { color: 0xc8a03a, rough: 0.35, metal: 0.5, pattern: PAT.machined } ],
				[ sphere( 0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2 ), { color: 0xc8a03a, rough: 0.35, metal: 0.5, pattern: PAT.machined, matrix: M( 0, 0.21, 0 ) } ],
				[ cylinder( 0.02, 0.025, 0.07, 10 ), { color: 0x2c3138, rough: 0.4, metal: 0.7, pattern: PAT.machined, matrix: M( 0, 0.27, 0 ) } ],
				[ torus( 0.05, 0.008, 6, 16, Math.PI ), { color: 0x2c3138, rough: 0.5, pattern: PAT.rubber, matrix: M( 0.09, 0.24, 0, 0, 0, - Math.PI / 2 ) } ],
				[ rod( V( 0.05, 0.24, 0 ), V( 0.16, 0.12, 0.06 ), 0.008, 6 ), { color: 0x1a1e22, rough: 0.7, pattern: PAT.rubber } ],
			],
		};

	},

	// ---- rod skins: a wrapped section of blank showing the skin's colours
	skins() {

		return {
			size: 0.5,
			parts: [
				[ cylinder( 0.008, 0.01, 0.5, 10 ), { color: 0x1a1e24, rough: 0.35, metal: 0.3, pattern: PAT.carbon, matrix: M( 0, 0, 0, 0, 0, Math.PI / 2 ) } ],
				[ cylinder( 0.011, 0.011, 0.05, 12 ), { color: 0x17a2a8, rough: 0.55, pattern: PAT.thread, matrix: M( - 0.12, 0, 0, 0, 0, Math.PI / 2 ) } ],
				[ cylinder( 0.011, 0.011, 0.04, 12 ), { color: 0xe2703a, rough: 0.55, pattern: PAT.thread, matrix: M( 0, 0, 0, 0, 0, Math.PI / 2 ) } ],
				[ cylinder( 0.011, 0.011, 0.035, 12 ), { color: 0xa83248, rough: 0.55, pattern: PAT.thread, matrix: M( 0.12, 0, 0, 0, 0, Math.PI / 2 ) } ],
				[ cylinder( 0.011, 0.011, 0.03, 12 ), { color: 0x4a3a8f, rough: 0.55, pattern: PAT.thread, matrix: M( 0.22, 0, 0, 0, 0, Math.PI / 2 ) } ],
				[ sphere( 0.012, 10, 8 ), { color: 0xd4af37, rough: 0.3, metal: 0.8, pattern: PAT.machined, matrix: M( - 0.16, - 0.03, 0 ) } ],
			],
		};

	},

	// ---- water bottle: clear flask with cap
	bottle() {

		return {
			size: 0.22,
			parts: [
				[ cylinder( 0.035, 0.045, 0.16, 12 ), { color: 0x9fd4e8, rough: 0.15, metal: 0.1, pattern: PAT.plain } ],
				[ cylinder( 0.02, 0.035, 0.04, 12 ), { color: 0x3a6ea8, rough: 0.4, pattern: PAT.plain, matrix: M( 0, 0.1, 0 ) } ],
				[ cylinder( 0.022, 0.022, 0.025, 10 ), { color: 0xe8e4da, rough: 0.6, pattern: PAT.plain, matrix: M( 0, 0.13, 0 ) } ],
			],
		};

	},

	// ---- fresh water flask (boiled)
	water() {

		return {
			size: 0.22,
			parts: [
				[ cylinder( 0.035, 0.045, 0.16, 12 ), { color: 0xeef6fa, rough: 0.15, metal: 0.1, pattern: PAT.plain } ],
				[ cylinder( 0.022, 0.022, 0.025, 10 ), { color: 0x3a6ea8, rough: 0.4, pattern: PAT.plain, matrix: M( 0, 0.13, 0 ) } ],
			],
		};

	},

	// ---- bread loaf
	bread() {

		return {
			size: 0.26,
			parts: [
				[ sphere( 0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2 ), { color: 0xc88f4a, rough: 0.85, pattern: PAT.plain, matrix: M( 0, - 0.01, 0, 0, 0, 0, 1.4, 0.8, 0.9 ) } ],
				[ box( 0.1, 0.006, 0.02 ), { color: 0x8a5a28, rough: 0.9, pattern: PAT.plain, matrix: M( 0, 0.065, 0, 0, 0, 0.2 ) } ],
				[ box( 0.1, 0.006, 0.02 ), { color: 0x8a5a28, rough: 0.9, pattern: PAT.plain, matrix: M( 0, 0.065, 0, 0, 0, - 0.2 ) } ],
			],
		};

	},

	// ---- canned fish tin
	canned() {

		return {
			size: 0.2,
			parts: [
				[ cylinder( 0.05, 0.05, 0.09, 14 ), { color: 0x9aa4ac, rough: 0.3, metal: 0.9, pattern: PAT.machined, matrix: M( 0, 0, 0, 0, 0, Math.PI / 2 ) } ],
				[ cylinder( 0.048, 0.048, 0.006, 14 ), { color: 0x3a6ea8, rough: 0.4, pattern: PAT.plain, matrix: M( 0.052, 0, 0, 0, 0, Math.PI / 2 ) } ],
			],
		};

	},

	// ---- lighter: little metal box with a flame
	lighter() {

		return {
			size: 0.16,
			parts: [
				[ roundedBox( 0.07, 0.09, 0.045, 0.012, 2 ), { color: 0xb2261c, rough: 0.4, metal: 0.5, pattern: PAT.machined } ],
				[ cylinder( 0.008, 0.008, 0.03, 8 ), { color: 0x2c3138, rough: 0.4, metal: 0.7, pattern: PAT.machined, matrix: M( 0, 0.06, 0 ) } ],
				[ sphere( 0.012, 8, 6 ), { color: 0xf6c445, rough: 0.2, pattern: PAT.plain, matrix: M( 0, 0.085, 0 ) } ],
			],
		};

	},

	// ---- wood axe: haft + steel head
	axe() {

		return {
			size: 0.55,
			parts: [
				[ cylinder( 0.016, 0.02, 0.42, 8 ), { color: 0x7a5a38, rough: 0.85, pattern: PAT.wood, matrix: M( 0, - 0.02, 0, 0, 0, 0.5 ) } ],
				[ box( 0.09, 0.05, 0.025 ), { color: 0x4a4f55, rough: 0.35, metal: 0.85, pattern: PAT.machined, matrix: M( 0.045, 0.19, 0, 0, 0, - 0.5 ) } ],
				[ cylinder( 0.014, 0.014, 0.07, 8 ), { color: 0x3a3f45, rough: 0.4, metal: 0.8, pattern: PAT.machined, matrix: M( 0, 0.2, 0, 0, 0, 0.5 ) } ],
			],
		};

	},

	// ---- pickaxe: haft + double-point head
	pickaxe() {

		return {
			size: 0.55,
			parts: [
				[ cylinder( 0.016, 0.02, 0.44, 8 ), { color: 0x7a5a38, rough: 0.85, pattern: PAT.wood, matrix: M( 0, - 0.02, 0, 0, 0, 0.5 ) } ],
				[ box( 0.2, 0.03, 0.025 ), { color: 0x4a4f55, rough: 0.35, metal: 0.85, pattern: PAT.machined, matrix: M( 0, 0.19, 0 ) } ],
				[ cylinder( 0.004, 0.022, 0.1, 8 ), { color: 0x3a3f45, rough: 0.4, metal: 0.8, pattern: PAT.machined, matrix: M( 0.14, 0.19, 0, 0, 0, - Math.PI / 2 ) } ],
				[ cylinder( 0.004, 0.022, 0.1, 8 ), { color: 0x3a3f45, rough: 0.4, metal: 0.8, pattern: PAT.machined, matrix: M( - 0.14, 0.19, 0, 0, 0, Math.PI / 2 ) } ],
			],
		};

	},

	// ---- bait: a small box of fresh bait pots
	bait() {

		return {
			size: 0.34,
			parts: [
				[ roundedBox( 0.24, 0.14, 0.18, 0.02, 2 ), { color: 0x7a5a3a, rough: 0.85, pattern: PAT.wood } ],
				[ cylinder( 0.035, 0.03, 0.08, 10 ), { color: 0x7fb3c8, rough: 0.5, matrix: M( - 0.05, 0.1, 0 ) } ],
				[ cylinder( 0.035, 0.03, 0.08, 10 ), { color: 0xc88f5a, rough: 0.5, matrix: M( 0.06, 0.1, 0.03 ) } ],
				[ sphere( 0.018, 8, 6 ), { color: 0x9ab86a, rough: 0.6, pattern: PAT.plain, matrix: M( 0, 0.11, - 0.05 ) } ],
				[ sphere( 0.018, 8, 6 ), { color: 0x8aa05a, rough: 0.6, pattern: PAT.plain, matrix: M( 0.04, 0.11, - 0.06 ) } ],
			],
		};

	},

};

let portrait = null;
let material = null;
const meshes = new Map();

function propMaterial() {

	return material || ( material = createPropMaterial( 'shopPreview' ) );

}

// the shared portrait renderer (created on first use — needs a live GPU device)
export function shopPortrait() {

	if ( ! portrait && globalThis.navigator && navigator.gpu ) portrait = new PropPortrait();
	return portrait;

}

// the preview mesh for an upgrade key (built once, parked until shown)
export function shopPreviewMesh( key ) {

	const build = BUILDERS[ key ] || BUILDERS.rod;
	if ( meshes.has( key ) ) return meshes.get( key );
	const { parts, size } = build();
	const mesh = new Mesh( geo( parts ), propMaterial() );
	mesh.userData.previewSize = size;
	meshes.set( key, mesh );
	return mesh;

}
