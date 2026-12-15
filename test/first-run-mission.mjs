import assert from 'node:assert/strict';
import { advanceFirstRunMission, EXPLORE_DISTANCE_METERS, FIRST_RUN_STAGE as STAGE } from '../src/game/FirstRunMission.js';
import { advanceStoryMission, STORY_STAGE } from '../src/game/StoryMission.js';

assert.equal( advanceFirstRunMission( STAGE.EXPLORE, { walked: EXPLORE_DISTANCE_METERS - 0.1 } ), STAGE.EXPLORE );
assert.equal( advanceFirstRunMission( STAGE.EXPLORE, { walked: EXPLORE_DISTANCE_METERS } ), STAGE.MEET_JOE );
assert.equal( advanceFirstRunMission( STAGE.MEET_JOE, { talkedToJoe: false } ), STAGE.MEET_JOE );
assert.equal( advanceFirstRunMission( STAGE.MEET_JOE, { talkedToJoe: true } ), STAGE.CATCH_FIRST_FISH );
assert.equal( advanceFirstRunMission( STAGE.CATCH_FIRST_FISH, { caughtFirstFish: false } ), STAGE.CATCH_FIRST_FISH );
assert.equal( advanceFirstRunMission( STAGE.CATCH_FIRST_FISH, { caughtFirstFish: true } ), STAGE.COMPLETE );
assert.equal( advanceFirstRunMission( STAGE.COMPLETE, { walked: 100, talkedToJoe: true, caughtFirstFish: true } ), STAGE.COMPLETE );

assert.equal( advanceStoryMission( STORY_STAGE.DELIVER_FIRST_CATCH, { soldFish: false } ), STORY_STAGE.DELIVER_FIRST_CATCH );
assert.equal( advanceStoryMission( STORY_STAGE.DELIVER_FIRST_CATCH, { soldFish: true } ), STORY_STAGE.FIND_REEF );
assert.equal( advanceStoryMission( STORY_STAGE.FIND_REEF, { reefCatch: false } ), STORY_STAGE.FIND_REEF );
assert.equal( advanceStoryMission( STORY_STAGE.FIND_REEF, { reefCatch: true } ), STORY_STAGE.RETURN_TO_JOE );
assert.equal( advanceStoryMission( STORY_STAGE.RETURN_TO_JOE, { soldFish: true, soldFishId: 7, questFishId: 8 } ), STORY_STAGE.RETURN_TO_JOE );
assert.equal( advanceStoryMission( STORY_STAGE.RETURN_TO_JOE, { soldFish: true } ), STORY_STAGE.RETURN_TO_JOE );
assert.equal( advanceStoryMission( STORY_STAGE.RETURN_TO_JOE, { soldFish: true, soldFishId: 8, questFishId: 8 } ), STORY_STAGE.COMPLETE );
assert.equal( advanceStoryMission( STORY_STAGE.COMPLETE, { soldFish: true, reefCatch: true } ), STORY_STAGE.COMPLETE );

console.log( 'first-run mission: ok' );
