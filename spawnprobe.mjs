import { TerrainData } from './src/world/TerrainData.js';

const t = new TerrainData();
const pts = [
	['old spawn', 17.5, -86],
	['campfire', 24, -54],
	['sari pitch', 28.6, -50.4],
	['west beach A', -100, -50],
	['west beach B', -120, -55],
	['west beach C', -90, -60],
	['west beach D', -110, -45],
	['east beach A', 130, -50],
	['east beach B', 150, -55],
	['east beach C', 140, -45],
	['mid beach', -40, -50],
	['north beach', 0, -48],
];
for ( const [ name, x, z ] of pts ) {

	const h = t.heightAt( x, z );
	const dVillage = Math.hypot( x - 40, z + 118 );
	console.log( `${ name.padEnd( 14 ) } (${ x }, ${ z })  h=${ h.toFixed( 2 ) }m  distVillage=${ dVillage.toFixed( 0 ) }m` );

}
// slope check around candidates
for ( const [ name, x, z ] of [ [ 'westA', -100, -50 ], [ 'westB', -120, -55 ], [ 'eastA', 130, -50 ], [ 'eastB', 150, -55 ] ] ) {

	const e = 1.5;
	const gx = ( t.heightAt( x + e, z ) - t.heightAt( x - e, z ) ) / ( 2 * e );
	const gz = ( t.heightAt( x, z + e ) - t.heightAt( x, z - e ) ) / ( 2 * e );
	console.log( `slope ${ name }: ${ Math.hypot( gx, gz ).toFixed( 2 ) }` );

}
