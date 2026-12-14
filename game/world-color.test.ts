import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isWorldColor,worldColor} from './world-color.ts';
import {parseStory,worldPresentation} from './creation.ts';
import {TALES} from './presets.ts';
import {questPlan} from './quest-plan.ts';

test('a global palette follows explicit world instructions, including later revisions',()=>{
 for(const request of ['make the world entirely pink','An all-pink realm','Make EVERYTHING hot pink!',
  'A candy kingdom. Pink everywhere.','The whole landscape should be in shades of pink.',
  'The planet is blue. Instead make the setting bubblegum pink.']){
  assert.equal(worldColor(request),'pink',request);
 }
 assert.equal(worldColor('A purple-themed world.'),'purple');
 assert.equal(worldColor('Paint everything grey.'),'gray');
 assert.equal(worldColor('Make the realm golden.'),'gold');
});

test('local colours and mixed requests do not repaint a whole adventure',()=>{
 for(const request of ['a world with pink clouds and pink unicorns','Pink towers on a marsh',
  'A blue and green world','Make everything pink and blue','Don’t make the world pink',
  'No pink world','a world of pink dragons','A pink lighthouse shines over another realm']){
  assert.equal(worldColor(request),undefined,request);
 }
 for(const unsafe of ['url(#pink)','pink;display:none','toString','__proto__',['pink'],null,{}])assert.equal(isWorldColor(unsafe),false);
});

test('the chosen palette survives review, length changes and serialization until explicitly reset',()=>{
 const base=TALES[0].story;
 const draft=worldPresentation(base,'Make the world entirely pink');
 const revised=worldPresentation(base,'Add a blue moth to the last chapter',draft);
 const saved=parseStory(JSON.parse(JSON.stringify(questPlan(revised,'short').story)))!;
 assert.equal(saved.worldColor,'pink');
 assert.equal(worldPresentation(base,'Make the entire landscape teal.',saved).worldColor,'teal');
 assert.equal(worldPresentation(saved,'Restore the original colors.',saved).worldColor,undefined);
 assert.equal(parseStory({...saved,worldColor:'url(https://invalid.test/)'}),null);
 assert.equal(base.worldColor,undefined);
});
