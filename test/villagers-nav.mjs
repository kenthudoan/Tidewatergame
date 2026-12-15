import assert from 'node:assert/strict';
import './headless.mjs';
import { GPU } from '../src/engine/gpu/GPU.js';
import { Scene } from '../src/engine/index.js';
import { TerrainData } from '../src/world/TerrainData.js';
import { Colliders } from '../src/world/Colliders.js';
import { Village } from '../src/world/Village.js';
import { VillagerNav } from '../src/game/VillagerNav.js';
import { Villagers } from '../src/game/Villagers.js';
import { WORLD } from '../src/world/WorldLayout.js';

await GPU.init( { headless: true } );
const terrain = new TerrainData();
const colliders = new Colliders();
const scene = new Scene();
const village = new Village( { scene, terrain, colliders } );

// 1. House A door and bed verification (no player cottage anymore — everyone
// washes ashore and builds their own, see game/Survival.js)
assert.ok( village.door, 'house A has an interactive door' );
assert.ok( village.door.center, 'door has a doorway center' );
assert.ok( village.bed, 'house A has a bed' );

// the beach spawn must stand on the sand and not collide with rocks / palms / buildings
const sp = WORLD.spawn.position.clone();
sp.y = Math.max( terrain.heightAt( sp.x, sp.z ), colliders.groundHeightAt( sp.x, sp.z, 50 ) );
const hitAtSpawn = colliders.resolveCapsule( sp.clone(), 0.35, 1.75, 0.4 );
assert.equal( hitAtSpawn, false, 'player beach spawn is clear of colliders' );
assert.ok( village.toggleDoor(), 'door opens on first toggle' );
assert.equal( village.toggleDoor(), false, 'door closes on second toggle' );

// 2. Seats registry (plaza benches, pier bench, porches, House B interior chairs)
const kinds = new Set( village.seats.map( ( s ) => s.kind ) );
assert.ok( kinds.has( 'bench' ), 'village exposes plaza benches' );
assert.ok( kinds.has( 'pier' ), 'village exposes pier bench' );
assert.ok( kinds.has( 'porch' ), 'village exposes house porch seats' );
assert.ok( kinds.has( 'interior' ), 'village exposes open house interior chairs' );

// 3. Navigation graph connectivity & A* pathfinding
const nav = new VillagerNav( { terrain, colliders, seats: village.seats } );
assert.ok( nav.seats.length >= 8, `expected >= 8 usable seats, got ${ nav.seats.length }` );

for ( const node of nav.nodes.values() ) {

	const path = nav.findPath( 'plaza_c', node.id );
	assert.ok( path.length >= 1, `node ${ node.id } must be reachable from plaza_c` );

}

// player-home cottages are private now — the public interior with chairs is house F
const houseFSeats = nav.seats.filter( ( s ) => s.kind === 'interior' && s.house === 'F' );
assert.ok( houseFSeats.length >= 2, `House F has interior chairs (got ${ houseFSeats.length })` );
for ( const seat of houseFSeats ) {

	const path = nav.findPath( 'plaza_c', seat.nodeId );
	assert.ok( path.length >= 4, `path into House B seat ${ seat.nodeId } has entry waypoints` );

}

// 4. Villagers AI simulation: walking along paths, avoiding walls, sitting & greeting
const villagers = new Villagers( { scene, terrain, colliders, village } );
assert.ok( villagers.agents.length >= 8, 'spawns multiple roaming and sitting villagers' );

const initialSitting = villagers.agents.filter( ( a ) => a.state === 'sit' );
assert.ok( initialSitting.length >= 2, 'multiple villagers start seated (including inside House B / benches)' );
assert.ok( initialSitting.some( ( a ) => a.seat && a.seat.kind === 'interior' ), 'at least one villager starts seated inside a house' );

// Verify seated pose bends hips and knees properly
for ( const a of initialSitting ) {

	assert.ok( a.rig.legL.thigh.rotation.x < - 1.2, 'seated thigh pitches forward' );
	assert.ok( a.rig.legL.knee.rotation.x > 1.2, 'seated knee bends down' );

}

// Step simulation 15 seconds to verify pathfollowing & obstacle avoidance without errors or invalid positions
const dt = 1 / 30;
for ( let i = 0; i < 450; i ++ ) {

	villagers.update( dt, { playerPos: WORLD.start.position, cameraPos: WORLD.start.position, hour: 10.5 } );

}

for ( const a of villagers.agents ) {

	assert.ok( Number.isFinite( a.position.x ) && Number.isFinite( a.position.y ) && Number.isFinite( a.position.z ), `${ a.name } position stays finite` );

}

const line = villagers.agents[ 0 ].greetPlayer( WORLD.start.position );
assert.ok( typeof line === 'string' && line.includes( villagers.agents[ 0 ].name ), 'greetPlayer returns villager dialogue' );
assert.ok( villagers.agents[ 0 ].waveT > 0, 'greetPlayer triggers wave animation' );

villagers.onMorningWake();
for ( const a of villagers.agents ) assert.ok( Number.isFinite( a.position.y ), `${ a.name } morning wake valid` );

console.log( `villagers-nav: ok (${ villagers.agents.length } villagers, ${ nav.nodes.size } nav nodes, ${ nav.seats.length } seats)` );
