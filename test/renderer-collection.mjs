import assert from 'node:assert/strict';
import { GPU } from '../src/engine/gpu/GPU.js';
import { MeshRenderer } from '../src/engine/render/MeshRenderer.js';
import { BoxGeometry } from '../src/engine/geometry/PrimitiveGeometries.js';
import { Material } from '../src/engine/render/Material.js';
import { Mesh } from '../src/engine/scene/Mesh.js';
import { Scene } from '../src/engine/scene/Scene.js';
import { PerspectiveCamera } from '../src/engine/scene/Camera.js';

const scene = new Scene();
const mesh = new Mesh( new BoxGeometry(), new Material() );
mesh.frustumCulled = false;
let beforeRenderCalls = 0;
mesh.onBeforeRender = () => beforeRenderCalls ++;
scene.add( mesh );

let matrixUpdates = 0;
const updateMatrixWorld = scene.updateMatrixWorld.bind( scene );
scene.updateMatrixWorld = ( force ) => {

	matrixUpdates ++;
	return updateMatrixWorld( force );

};

const renderer = new MeshRenderer();
GPU.frame ++;
renderer.prepareScene( scene );
renderer.collect( scene, { camera: null } );
renderer.collect( scene, { camera: null } );
assert.equal( matrixUpdates, 1, 'prepared world transforms are reused for later passes in the same frame' );
assert.equal( beforeRenderCalls, 2, 'per-pass object hooks still run for each camera/pass' );

GPU.frame ++;
renderer.collect( scene, { camera: null } );
assert.equal( matrixUpdates, 2, 'unprepared scenes are refreshed on the next frame' );

const viewScene = new Scene();
const visibleMesh = new Mesh( new BoxGeometry(), new Material() );
visibleMesh.position.set( 0, 0, - 5 );
const offscreenMesh = new Mesh( new BoxGeometry(), new Material() );
offscreenMesh.position.set( 100, 0, - 5 );
viewScene.add( visibleMesh, offscreenMesh );
const camera = new PerspectiveCamera( 60, 1, 0.1, 100 );
const viewItems = renderer.collect( viewScene, { camera } ).opaque;
assert.ok( viewItems.some( ( item ) => item.object === visibleMesh ), 'in-frustum meshes are retained' );
assert.ok( ! viewItems.some( ( item ) => item.object === offscreenMesh ), 'offscreen meshes are culled before draw submission' );

let deferredHookCalls = 0;
visibleMesh.onBeforeRender = () => deferredHookCalls ++;
const deferredItems = renderer.collect( viewScene, { camera, invokeHooks: false } );
assert.equal( deferredHookCalls, 0, 'main-pass hooks can be deferred while sharing the visibility result' );
assert.ok( deferredItems.hooks.includes( visibleMesh ), 'deferred hooks retain the visible mesh candidates' );

console.log( 'renderer collection: ok' );
