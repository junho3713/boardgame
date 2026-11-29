'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {FrontGame}=require('./public/engine.js');
const {CoopGame}=require('./public/coop-engine.js');
function field(coop=false){
 const g=coop?new CoopGame():new FrontGame({},undefined,{map:'livingroom-star'});
 g.phase='playing';g.time=10;g.units=g.units.filter(u=>u.team===0&&u.type==='leader');
 g.obstacles=[];g.buildings=[];g.structures=[];g.defenses=[];
 for(const c of g.units)Object.assign(c,{x:1200+250*(c.coopOwner||0),y:1800,face:0,cooldown:99});
 return g;
}
function tick(g,dt){g.time+=dt;g.updateBattleUnits(dt,g.commander(1));}
test('tactical roll covers 130 px in .22 s through the battle movement path, remains hittable and recharges at four seconds',()=>{
 const g=field(),c=g.commander(0),start=c.x;
 assert.ok(g.tacticalRoll({x:1,y:0}));assert.equal(g.tacticalRoll({x:0,y:1}),false);
 tick(g,.05);assert.ok(c.x>start&&c.x<start+130);
 const attacker=g.addUnit(2,'sniper',c.x+100,c.y),hp=c.hp;
 g.fireSniperAtMark(attacker,{sight:{x:c.x,y:c.y},target:c,angle:Math.PI},{damage:40});assert.ok(c.hp<hp);
 g.units=g.units.filter(u=>u!==attacker);
 for(const dt of [.05,.05,.05,.02])tick(g,dt);
 assert.ok(Math.abs(c.x-start-130)<1e-6);assert.equal(c.tacticalRoll.trail.length,3);assert.ok(c.tacticalRoll.landedAt);
 g.time=13.99;assert.equal(g.tacticalRoll(),false);
 g.time=14;assert.ok(g.tacticalRoll({x:0,y:-1}));
});
test('roll honors solid furniture, the map bounds and movement disabling CC including interruption',()=>{
 const g=field(),c=g.commander(0);
 c.toyKnockback={until:11,recoverUntil:11,popHeight:70};assert.equal(g.tacticalRoll(),false);delete c.toyKnockback;
 c.rootedUntil=11;assert.equal(g.tacticalRoll(),false);c.rootedUntil=0;
 c.toyStunUntil=11;assert.equal(g.tacticalRoll(),false);c.toyStunUntil=0;
 c.x=g.bounds().width-52;assert.ok(g.tacticalRoll({x:1,y:0}));tick(g,.22);
 assert.ok(c.x<=g.bounds().width-45);
 g.time+=4;c.x=1200;const solid=g.freePosition.bind(g);
 g.freePosition=(x,y,r)=>!(x>=1220&&x<=1230)&&solid(x,y,r);
 assert.ok(g.tacticalRoll({x:1,y:0}));tick(g,.15);assert.ok(c.x<1220);
 const before=c.x;c.rootedUntil=g.time+.5;tick(g,.05);assert.equal(c.x,before);assert.ok(c.tacticalRoll.landedAt);
});
test('co-op roll cooldown and 1.2 s rally speed follow the issuing captain',()=>{
 const g=field(true),green=g.commander(0),blue=g.withOwner(1,()=>g.commander(0));
 const gTroop=g.addUnit(0,'rifle',green.x-45,green.y),bTroop=g.withOwner(1,()=>g.addUnit(0,'rifle',blue.x-45,blue.y));
 const speed=(owner,u)=>g.withOwner(owner,()=>g.squadFollowSpeed(u,{x:u.x+80,y:u.y},100));
 const gs=speed(0,gTroop),bs=speed(1,bTroop);
 assert.ok(g.withOwner(1,()=>g.tacticalRoll({x:0,y:-1})));assert.equal(green.rollReadyAt,undefined);
 assert.equal(speed(0,gTroop),gs);assert.equal(speed(1,bTroop),bs*1.8);
 g.time+=1.2;assert.equal(speed(1,bTroop),bs);
 g.coopChoosing[0]=true;assert.equal(g.tacticalRoll(),false);assert.ok(blue.rollReadyAt);
});
