import * as THREE from '../engine/index.js';

// Shared world layout. Coordinates in meters, y up, sea level y = 0.
// The open ocean lies to the south (+z); the island to the north (-z).
// Sun rises in the east (+x) and sets in the west (-x).
export const WORLD = {
	terrainSize: 2048, // heightmap domain, centered at origin
	terrainRes: 2048,

	// Central sandy beach inside the bay, shoreline near z ≈ -42 at x = 0.
	beach: { xMin: - 150, xMax: 170 },

	pier: {
		x: 55,
		zStart: - 64, // on dry sand
		zEnd: 40, // end of pier (~4 m depth)
		deckHeight: 2.3, // deck surface above sea level
		width: 2.6,
		headWidth: 14, // T-shaped platform at the end
		headDepth: 7,
	},

	// Where the boat is moored: east side of the pier head, bow pointing south.
	boatDock: { position: new THREE.Vector3( 64.5, 0, 36.5 ), heading: 0 },

	village: { center: new THREE.Vector3( 40, 0, - 118 ), radius: 95 },

	reef: { center: new THREE.Vector3( - 78, 0, 58 ), radius: 58 },

	// First run: on the worn footpath inland from the west beach — well clear of
	// the shoreline, a short walk up the path from the front-row cottages and the
	// market plaza, so the player starts as a newcomer arriving rather than
	// someone washed up on the sand. yaw looks north-east up the path.
	spawn: { position: new THREE.Vector3( 33.5, 0, - 120 ), yaw: - 0.15 },
	start: { position: new THREE.Vector3( 33.5, 0, - 120 ), yaw: - 0.15 },

	// No assigned player cottages anymore: the island's houses belong to the NPCs,
	// and each player builds their own (see game/Survival.js Builder). Kept as an
	// empty list so Village treats every cottage as a normal house.
	playerHomes: [],

	// Incoming swell direction (unit, travel direction)
	swellDir: new THREE.Vector2( - 0.12, - 1 ).normalize(),
};
