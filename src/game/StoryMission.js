export const STORY_STAGE = Object.freeze( {
	DELIVER_FIRST_CATCH: 'deliver-first-catch',
	FIND_REEF: 'find-reef',
	RETURN_TO_JOE: 'return-to-joe',
	COMPLETE: 'complete',
} );

export function advanceStoryMission( stage, { soldFish = false, reefCatch = false, soldFishId = null, questFishId = null } = {} ) {

	if ( stage === STORY_STAGE.DELIVER_FIRST_CATCH && soldFish ) return STORY_STAGE.FIND_REEF;
	if ( stage === STORY_STAGE.FIND_REEF && reefCatch ) return STORY_STAGE.RETURN_TO_JOE;
	if ( stage === STORY_STAGE.RETURN_TO_JOE && soldFish && questFishId !== null && soldFishId === questFishId ) return STORY_STAGE.COMPLETE;
	return stage;

}
