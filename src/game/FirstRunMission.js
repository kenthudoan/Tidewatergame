export const FIRST_RUN_STAGE = Object.freeze( {
	EXPLORE: 'explore',
	MEET_JOE: 'meet-joe',
	CATCH_FIRST_FISH: 'catch-first-fish',
	COMPLETE: 'complete',
} );

export const EXPLORE_DISTANCE_METERS = 70;

export function advanceFirstRunMission( stage, { walked = 0, talkedToJoe = false, caughtFirstFish = false } = {} ) {

	if ( stage === FIRST_RUN_STAGE.EXPLORE && walked >= EXPLORE_DISTANCE_METERS ) return FIRST_RUN_STAGE.MEET_JOE;
	if ( stage === FIRST_RUN_STAGE.MEET_JOE && talkedToJoe ) return FIRST_RUN_STAGE.CATCH_FIRST_FISH;
	if ( stage === FIRST_RUN_STAGE.CATCH_FIRST_FISH && caughtFirstFish ) return FIRST_RUN_STAGE.COMPLETE;
	return stage;

}
