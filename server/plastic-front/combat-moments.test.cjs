'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {FrontGame}=require('./public/engine');
require('./public/two-star');
const {CoopGame}=require('./public/coop-engine');
const {momentCue,soloDelta}=require('./public/hit-feedback');
const {FrontAudio,SOUNDS}=require('./public/audio');

function arena(){
 const cues=[];
 const game=new FrontGame({explosion:e=>cues.push(e)},undefined,{map:'livingroom-assault',realtimeSummons:true});
 const captain=game.commander(0);
 game.units=[captain];game.phase='playing';game.obstacles=[];game.defenses=[];game.structures=[];
 return {game,captain,cues};
}
test('sacrifice plays once and slows only the 150 ms overlap of solo display frames',()=>{
 const {game,captain,cues}=arena();
 const troop=game.addUnit(0,'rifle',captain.x+30,captain.y);
 assert.ok(game.sacrificeForCaptain(captain));
 assert.equal(cues.filter(c=>c.kind==='sacrifice').length,1);
 assert.ok(game.effects.some(e=>e.kind==='squadSacrifice'&&e.tx===troop.x&&e.x===captain.x));
 momentCue(game,cues.at(-1),1000);
 assert.ok(Math.abs(soloDelta(game,.05,1050)-.014)<1e-8);
 assert.ok(Math.abs(soloDelta(game,.05,1170)-.0284)<1e-8);
 assert.equal(soloDelta(game,.05,1300),.05);
 const coop=new CoopGame();coop.phase='playing';
 momentCue(coop,cues.at(-1),1000);
 assert.equal(soloDelta(coop,.05,1050),.05);
});
test('only the third-star promotion emits a 0.4 s gold ring and pushes nearby ordinary foes without damage',()=>{
 const {game,captain,cues}=arena();
 const ant=game.addUnit(2,'ant',captain.x+35,captain.y),boss=game.addUnit(2,'ant',ant.x,ant.y),far=game.addUnit(2,'ant',captain.x+180,captain.y);
 boss.boss=true;
 const hp=ant.hp;
 game.pickups.push({destinyStar:true,active:false});
 for(let i=0;i<9;i++){
  game.addUnit(0,'rifle',captain.x,captain.y);
  game.autoFuseUnits();
  assert.equal(cues.filter(e=>e.kind==='awakening').length,i===8?1:0);
 }
 game.autoFuseUnits();
 assert.equal(game.effects.filter(e=>e.kind==='awakeningImpact'&&e.max===.4).length,1);
 assert.ok(ant.toyKnockback.dx>0&&ant.toyKnockback.dx<=32);
 assert.equal(ant.hp,hp);assert.equal(boss.toyKnockback,undefined);assert.equal(far.toyKnockback,undefined);
});
test('full drone evolution celebrates once on a live docked drone, or on the first later docking',()=>{
 for(const alreadyDocked of [false,true]){
  const {game,captain,cues}=arena();
  Object.assign(game.tech[0],{drone:5,combatDrone:5});
  Object.assign(game.abilities,{xpGain:5,haste:4});
  game.summonSlots=['drone','combatDrone'];game.syncDroneDocking();
  const support=game.addUnit(0,'drone',captain.x+25,captain.y);
  const combat=game.addUnit(0,'combatDrone',captain.x+50,captain.y);
  if(alreadyDocked)game.dockDronePair(support,combat);
  game.checkEvolutions();
  assert.equal(cues.filter(e=>e.kind==='awakening').length,0);
  game.abilities.haste=5;game.checkEvolutions();game.checkEvolutions();
  if(!alreadyDocked){
   assert.ok(captain.awaitingDroneAwakening);
   game.dockDronePair(support,combat);
   assert.equal(captain.awaitingDroneAwakening,undefined);
  }
  assert.equal(cues.filter(e=>e.kind==='awakening').length,1);
  assert.ok(game.effects.some(e=>e.kind==='awakeningImpact'&&e.x===support.x));
 }
});
test('three ninja substitutions, one geyser per volley and one wave landing per cast',()=>{
 const {game,captain,cues}=arena();game.time=480;
 game.spawnRoomAssaultBoss('ninjaAssassin',null,2,false);
 const ninja=game.activeBoss();
 for(let i=0;i<4;i++){game.time+=.5;game.updateNinjaBoss(ninja,.05,game.stats(ninja));game.damage(ninja,1e8,captain);}
 assert.equal(cues.filter(e=>e.kind==='ninjaSubstitution').length,3);
 game.time=600;game.spawnRoomAssaultBoss('kraken',null,3,false);
 const boss=game.activeBoss(),point={x:captain.x+350,y:captain.y};
 const wave={kind:'tide',source:boss,horizontal:true,direction:0,sign:1,length:3000,start:598,front:90,breakAt:110,offset:0,hit:[]};
 game.roomCampaign.rotation.hazards=[wave,{kind:'geyser',source:boss,points:[point,point,point,point],at:600}];
 for(let i=0;i<15;i++){game.time+=.05;game.updateRotationHazards(.05);}
 assert.equal(cues.filter(e=>e.kind==='krakenGeyser').length,1);
 assert.equal(cues.filter(e=>e.kind==='krakenWave').length,1);
});
test('deferred awakening survives a co-op snapshot and only celebrates the researching squad',()=>{
 const {pack,unpack}=require('./public/autoplay');
 const game=new CoopGame({}, {realtimeSummons:true});game.phase='playing';game.coopChoosing=[false,false];
 game.withOwner(1,()=>{
  Object.assign(game.tech[0],{drone:5,combatDrone:5});Object.assign(game.abilities,{xpGain:5,haste:5});
  game.summonSlots=['drone','combatDrone'];game.syncDroneDocking();game.checkEvolutions();
 });
 const resumed=unpack(new CoopGame(),pack(game));
 assert.equal(resumed.commander(0).awaitingDroneAwakening,undefined);
 resumed.withOwner(1,()=>{
  const c=resumed.commander(0);assert.equal(c.awaitingDroneAwakening,true);
  const a=resumed.addUnit(0,'drone',c.x,c.y),b=resumed.addUnit(0,'combatDrone',c.x,c.y);
  resumed.dockDronePair(a,b);assert.equal(c.awaitingDroneAwakening,undefined);
 });
 assert.equal(resumed.effects.filter(e=>e.kind==='awakeningImpact').length,1);
});
test('the log touches down, bounces twice, rolls and puffs away',()=>{
 const window={};
 runInNewContext(readFileSync(require.resolve('./public/rotation-boss-view'),'utf8'),{window,Image:class{}});
 function pose(age){
  const translations=[],angles=[],ovals=[];
  const canvas={save(){},restore(){},beginPath(){},stroke(){},fill(){},fillRect(){},moveTo(){},quadraticCurveTo(){},
   translate(x,y){translations.push({x,y});},rotate(a){angles.push(a);},ellipse(...args){ovals.push(args);},
   createLinearGradient(){return {addColorStop(){}};}};
  window.FrontRotationView.event(canvas,{kind:'substitutionLog',x:0,y:0,max:2,t:2-age,angle:.7});
  return {z:-translations[2].y-7,angle:angles[0],puffs:ovals.length-4};
 }
 for(const at of [.22,.74,1.10,1.6])assert.ok(Math.abs(pose(at).z)<1e-8);
 assert.ok(Math.abs(pose(.48).z-22)<1e-8);assert.ok(Math.abs(pose(.92).z-8)<1e-8);
 assert.ok(pose(.22).angle<pose(1).angle);
 assert.equal(pose(.22).puffs,0);assert.equal(pose(1.7).puffs,6);
});
test('four original moment samples are valid, non-silent PCM and the water column uses the faster impact',()=>{
 const audio=new FrontAudio();audio.play=(...args)=>args;
 for(const kind of ['sacrifice','awakening','ninjaSubstitution','krakenWave','krakenGeyser']){
  const [key,,,opts]=audio.explosion({kind,x:0,y:0,team:0});
  const wav=readFileSync(require.resolve('./public/assets/sfx/'+SOUNDS[key].file+'.wav'));
  assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.toString('ascii',8,12),'WAVE');
  assert.equal(wav.readUInt32LE(40),wav.length-44);
  let energy=0;for(let i=44;i<wav.length;i+=2)energy+=(wav.readInt16LE(i)/32768)**2;
  assert.ok(energy/((wav.length-44)/2)>.001);
  if(kind==='krakenGeyser')assert.ok(opts.rate>1);
 }
});
