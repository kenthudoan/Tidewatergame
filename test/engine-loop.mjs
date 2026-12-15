import assert from 'node:assert/strict';
import { Engine } from '../src/engine/Engine.js';

let nextId = 0;
const frames = new Map();
globalThis.requestAnimationFrame = ( callback ) => {

	const id = ++ nextId;
	frames.set( id, callback );
	return id;

};
globalThis.cancelAnimationFrame = ( id ) => frames.delete( id );

const engine = new Engine( null );
engine.clock = {
	update() {},
	getDelta: () => 1 / 60,
	getElapsed: () => 1 / 60,
};

const runFrame = ( id ) => {

	const callback = frames.get( id );
	frames.delete( id );
	callback( 16 );

};

let frame = 0;
let frameError = null;
const loggedErrors = [];
const loggedWarnings = [];
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;
console.error = ( ...args ) => loggedErrors.push( args );
console.warn = ( ...args ) => loggedWarnings.push( args );
try {

	engine.start( () => {

		if ( frame ++ === 0 ) throw new Error( 'simulated transient failure' );

	}, ( error ) => {

		frameError = error;

	} );
	assert.equal( frames.size, 1, 'engine schedules its first frame' );
	runFrame( frames.keys().next().value );
	assert.equal( engine._running, true, 'a transient frame failure does not stop the loop' );
	assert.equal( frames.size, 1, 'engine schedules a retry after a transient failure' );
	runFrame( frames.keys().next().value );
	assert.equal( engine._running, true, 'engine continues after a successful retry' );
	assert.equal( frames.size, 1, 'engine schedules the next frame after recovery' );
	assert.equal( loggedWarnings.length, 1, 'transient failure is reported' );

	engine.stop();
	frameError = null;
	let persistentRuns = 0;
	engine.start( () => {

		persistentRuns ++;
		throw new Error( 'simulated persistent failure' );

	}, ( error ) => {

		frameError = error;

	} );
	for ( let i = 0; i < 5; i ++ ) runFrame( frames.keys().next().value );

	assert.equal( persistentRuns, 5, 'every failed frame is retried' );
	assert.equal( engine._running, true, 'repeated failed frames never stop the loop' );
	assert.equal( frames.size, 1, 'the loop keeps scheduling frames through persistent failures' );
	assert.equal( frameError, null, 'the error callback is never invoked (there is no crash screen)' );
	assert.equal( loggedErrors.length, 0, 'a running loop never reports itself as stopped' );
	assert.equal( loggedWarnings.length, 2, 'failures are logged, throttled to a warning each' );

	engine.stop();
	engine.start( () => {}, () => {} );
	assert.equal( frames.size, 1, 'a stopped engine can start again' );
	engine.stop();

} finally {

	console.error = originalConsoleError;
	console.warn = originalConsoleWarn;

}

console.log( 'engine loop failure handling: ok' );
