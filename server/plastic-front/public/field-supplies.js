/* Field rewards, personal consumables and timed support. All clocks use simulation time. */
(function(root){'use strict';
function install({FrontGame:Game,TYPES}){
 const p=Game.prototype;if(p.fieldSupplyVersion)return;p.fieldSupplyVersion=1;
 const config={odds:{toyDrum:.25,toyDecoyMaker:.25,toyTurtle:.25,toyStunner:.25},legacyOdds:{support:.25,medkit:.20,boost:.15,artillery:.15,special:.10,spectre:.10,titan:.05},cash:400,boostDuration:60,damage:1.3,haste:1.2,strikeRange:900,strikeDamage:320,strikeRadius:120};
 const specialTypes=['commando','spectre','titan'],specialRewards={special:'commando',spectre:'spectre',titan:'titan'},armor={commando:24,spectre:12,titan:44};
 const openingSupply=pickup=>pickup.spawnedAt>=120-1e-8&&pickup.spawnedAt<240;
 const fresh=()=>({medkits:0,artillery:0,boostUntil:0,pendingSupport:0,collected:0,supportMinute:0,pendingMinute:null});
 const reset=p.reset,stats=p.stats,capacity=p.capacity,levelCheck=p.levelCheck,cancel=p.cancelRecovery,shot=p.fireUnitProjectiles,refresh=p.refreshCommanderHealth,defense=p.defenseFactor,select=p.selectCombatTarget;
 TYPES.commando={...TYPES.machinegun,name:'블랙베어 특전병',icon:'✦',hp:480,damage:22,rate:.13,range:360,speed:138,r:14,cost:0,role:'희귀 보급 전용 · 중장갑 조끼 · 미니건 3명 관통 · 별도 병력 슬롯'};
 TYPES.spectre={...TYPES.sniper,name:'고스트 특임저격수',icon:'⌖',hp:320,damage:200,rate:1,range:620,speed:128,r:13,cost:0,role:'특수 저격 · 방어력 35% 무시 · 보스·정예 우선 · 3명 관통'};
 TYPES.titan={...TYPES.rocket,name:'타이탄 중장갑 강습병',icon:'⬢',hp:1000,damage:105,rate:.38,range:390,splash:100,speed:100,r:17,cost:0,role:'최상위 특수부대 · 중장갑 · 고속 범위 포탄 · 별도 병력 슬롯'};
 p.isSupplyTroop=function(u){return specialTypes.includes(typeof u==='string'?u:u?.type);};
 p.reset=function(){reset.call(this);this.fieldSupplyState=fresh();this.supplyStrikes=[];this.nextRareSupply=120;};
 p.supplyState=function(){return this.fieldSupplyState??=fresh();};
 p.supplySquad=function(){return this.units.filter(u=>u.team===0&&u.hp>0&&(!this.coop||u.coopOwner===this.coopOwner));};
 p.stats=function(u){const s=stats.call(this,u);if(u.team===0&&this.isSupplyTroop(u)){
  const grow=1+.18*(this.commanderLevel(this.commander(0))-1);s.hp*=grow;if(this.captainStackHpMode)s.hp=this.captainStackTroopHp(u,s.hp);s.damage*=grow;s.defense+=armor[u.type];
 }
 if(u.team===0&&this.time<(this.fieldSupplyState?.boostUntil||0)){s.damage*=config.damage;if(u.type!=='medic')s.rate/=config.haste;}return s;};
 p.capacity=function(team=0){return capacity.call(this,team)+(team===0?this.supplySquad().filter(u=>this.isSupplyTroop(u)).length:0);};
 p.refreshCommanderHealth=function(){refresh.call(this);for(const u of this.supplySquad())if(this.isSupplyTroop(u)){const hp=this.stats(u).hp;u.hp=Math.min(hp,Math.max(0,u.hp+hp-u.maxHp));u.maxHp=hp;}};
 p.defenseFactor=function(target,source){const factor=defense.call(this,target,source);return source?.team===0&&source.type==='spectre'?1/(1+(1/factor-1)*.65):factor;};
 p.selectCombatTarget=function(u,candidates,threats,s=this.stats(u)){if(u.team===0&&u.type==='spectre'){const targets=(candidates||this.combatCandidates()).filter(t=>this.canTarget(u,t)&&this.visible(t)&&this.targetDistance(u,t)<s.range&&this.lineClear(u,t,0,{fireTeam:0}));const rank=t=>t.boss?0:t.type==='blizzardMage'?1:t.type==='mortar'?2:(TYPES[t.type]?this.stats(t).defense:18)>=15?3:4;return targets.sort((a,b)=>rank(a)-rank(b)||this.targetDistance(u,a)-this.targetDistance(u,b))[0]||null;}return select.call(this,u,candidates,threats,s);};
 p.rollSupply=function(){const value=this.random();let sum=0;for(const [kind,chance]of Object.entries(config.odds)){sum+=chance;if(value<sum)return kind;}return'toyStunner';};
 p.rollCombatDrop=function(enemy){
  if(this.mode!=='pve')return;
  const improved=this.isRoomCampaign()&&!enemy.boss;
  const roll=this.random(),kind=roll<(improved?.01:.006)?'magnet':roll<(improved?.025:.021)?'heal':null;
  if(!kind)return;
  this.pickups.push({x:enemy.x,y:enemy.y,active:true,combatDrop:kind,owner:this.coop?this.coopOwner:0});
 };
 p.canCollectCombatDrop=function(pickup,leader){
  if(!pickup?.active||leader.hp<=0||this.coop&&!pickup.bossHalfHeart&&pickup.owner!==this.coopOwner)return false;
  if(pickup.combatDrop==='gold')return true;
  if(pickup.combatDrop==='heal')return (this.captainStackHpMode?this.captainStack(leader):this.supplySquad()).some(u=>u.hp<u.maxHp);
  return pickup.combatDrop==='magnet'&&this.experienceDrops.some(drop=>drop.owner===pickup.owner&&!drop.pulling);
 };
 p.activateExperienceMagnet=function(at,owners){
  for(const drop of this.experienceDrops)if(owners.includes(drop.owner))drop.pulling=true;
  this.effects.push({kind:'drop',x:at.x,y:at.y,t:.6,max:.6,team:0});
 };
 p.collectCombatDrop=function(pickup,leader){
  if(!this.canCollectCombatDrop(pickup,leader))return false;
  pickup.active=false;
  if(pickup.combatDrop==='gold'){
   this.cash[0]+=pickup.amount;
   this.effects.push({kind:'drop',x:pickup.x,y:pickup.y,t:.4,max:.4,team:0});
  }else if(pickup.combatDrop==='magnet'){
   this.activateExperienceMagnet(pickup,[pickup.owner]);
   this.notify('toast','전맵 자석 · 전장에 떨어진 경험치 결정을 끌어옵니다');
  }else{
   let healed=0;
   if(this.captainStackHpMode){
    for(const unit of this.captainStack(leader))if(unit.hp<unit.maxHp){unit.hp=Math.min(unit.maxHp,unit.hp+unit.maxHp*.25);healed++;}
   }else for(const unit of this.supplySquad())if(this.heal(unit,unit.maxHp*.25)>0)healed++;
   this.notify('toast',`회복템 · 분대원 ${healed}기 회복`);
   this.effects.push({kind:'drop',x:pickup.x,y:pickup.y,t:.6,max:.6,team:0});
  }
  this.notify('change');return true;
 };
 p.collectFieldSupply=function(pickup){
  if(!pickup?.active)return false;if(pickup.rareSupply&&this.time>=(pickup.expires||Infinity)){pickup.active=false;return false;}const c=this.commander(0);if(c.hp<=0||Math.hypot(c.x-pickup.x,c.y-pickup.y)>=60)return false;
  if(pickup.combatDrop)return this.collectCombatDrop(pickup,c);
  this.updateRareSupplySecurity();
  if(!pickup.rareSupply){
   pickup.active=false;this.gainXP(18);this.cash[0]+=25;
   const gold=this.awardGold(this.isRoomCampaign()?root.FrontRoomCampaign.config.rewards.supplyGold:5);
   this.notify('toast',`보급품 확보 · +25 자원 / +18 XP / +${gold} 영구 골드`);
   this.effects.push({kind:'drop',x:pickup.x,y:pickup.y,t:.6,max:.6,team:0});return true;
  }
  const kind=this.isSupportToy?.(pickup.supplyKind)||config.legacyOdds[pickup.supplyKind]!==undefined?pickup.supplyKind:this.rollSupply();pickup.supplyKind=kind;if(this.isSupportToy?.(kind))return this.collectSupportToy(pickup,kind);
  const state=this.supplyState();
  pickup.active=false;pickup.supplyKind=kind;state.collected++;this.gainXP(18);this.awardGold(5);
  if(kind==='support'){this.cash[0]+=config.cash;if(!this.usesSummoning?.())state.pendingSupport++;this.notify('toast',this.usesSummoning?.()?'희귀 지원 보급 · 전투 골드 +400':'희귀 지원 보급 · 전투자원 +400 · 지원창에서 즉시 충원');}
  else if(kind==='medkit'){state.medkits++;this.notify('toast','힐팩 확보 · 전체 회복·상태이상 제거 1회 저장');}
  else if(kind==='boost'){state.boostUntil=this.time+config.boostDuration;this.notify('toast','전투 강화 60초 · 공격력 +30% / 공격속도 +20%');}
  else if(kind==='artillery'){state.artillery++;this.notify('toast','포격 지원권 확보 · 버튼을 누른 뒤 전장에 목표 지정');}
  else{const unit=this.addUnit(0,specialRewards[kind],c.x+45,c.y+50);unit.hp=unit.maxHp=this.stats(unit).hp;unit.cooldown=0;this.notify('toast',(kind==='titan'?'최상위 특수부대! ':'특수부대 합류! ')+TYPES[unit.type].name+' · '+TYPES[unit.type].role);}
  const duration=specialRewards[kind]?2:1.2;this.effects.push({kind:'fieldSupply',x:pickup.x,y:pickup.y,reward:kind,t:duration,max:duration,team:0});this.notify('change');return true;
 };
 p.beginSupplySupport=function(){
  const state=this.supplyState();if(this.phase!=='playing'||!state.pendingSupport||this.commander(0).hp<=0)return false;
  state.pendingSupport--;this.choiceKind='supply';this.currentOptions=[];this.phase='choice';this.turnChoice=null;this.pendingChoice=null;this.input={x:0,y:0};this.notify('level',[]);return true;
 };
 // Keep one due opportunity, scoped to the squad and persisted with its supplies.
 p.hasReinforcementSlot=function(){
  const count=this.supplySquad().filter(u=>u.type!=='leader'&&!u.patrol).length;
  const available=()=>Object.keys(this.tech[0]).some(t=>TYPES[t]?.cost>0&&this.miniSynergyRecruitCost(t)<=this.cash[0]&&t!=='truck'&&this.tech[0][t]>0&&this.recruitmentRemaining(t)>0);
  return count<this.capacity()&&(this.coop?this.scoped(available):available());
 };
 p.scheduleMinuteSupport=function(){
  const state=this.supplyState(),minute=Math.floor((this.time+1e-8)/60);
  if(this.mode!=='pve'||minute<1){state.supportMinute=0;state.pendingMinute=null;return;}
  if(state.supportMinute!==minute){state.supportMinute=minute;state.pendingMinute=this.hasReinforcementSlot()?minute:null;}
  if(state.pendingMinute!==minute||!this.hasReinforcementSlot())state.pendingMinute=null;
 };
 p.beginMinuteSupport=function(){
  const state=this.supplyState();if(this.phase!=='playing'||state.pendingMinute==null||this.commander(0).hp<=0)return false;
  state.pendingMinute=null;this.choiceKind='periodic';this.currentOptions=[];this.phase='choice';this.turnChoice=null;this.pendingChoice=null;this.input={x:0,y:0};this.notify('level',[]);return true;
 };
 p.levelCheck=function(){
  if(this.phase!=='playing')return;
  if(this.usesSummoning?.()){levelCheck.call(this);return;}
  this.scheduleMinuteSupport();
  if(this.beginSupplySupport())return;
  levelCheck.call(this);this.beginMinuteSupport();
 };
 p.cancelRecovery=function(){if(this.phase==='choice'&&['supply','periodic'].includes(this.choiceKind)){this.phase='playing';this.choiceKind='level';this.pendingChoice=null;this.turnChoice=null;this.notify('change');return true;}return cancel.call(this);};
 p.useMedkit=function(){
  const state=this.supplyState();if(this.phase!=='playing'||state.medkits<1||this.commander(0).hp<=0)return false;
  const squad=this.supplySquad();if(!squad.some(u=>u.hp<u.maxHp||this.hasCleansableStatus(u)))return false;
  state.medkits--;for(const u of squad){for(const key of ['poisonUntil','poisonDps','poisonNextAt','rootedUntil','slowUntil','luckyRootUntil','luckySlowUntil','healingReductionUntil'])u[key]=0;u.poisonSource=null;this.heal(u,u.maxHp);this.effects.push({kind:'cleanse',x:u.x,y:u.y,target:u,t:.85,max:.85,team:0});}
  this.notify('toast','힐팩 사용 · 생존 분대 전체 회복 / 상태이상 제거');this.notify('change');return true;
 };
 p.artilleryTarget=function(){const c=this.commander(0),targets=this.combatCandidates().filter(t=>t.hp>0&&!t.hidden&&this.canTarget(c,t)&&this.visible(t)&&Math.hypot(t.x-c.x,t.y-c.y)<=config.strikeRange&&t.x>=45&&t.x<=this.bounds().width-45&&t.y>=70&&t.y<=this.bounds().height-70),density=t=>targets.filter(n=>Math.hypot(t.x-n.x,t.y-n.y)<=180).length;return targets.sort((a,b)=>density(b)-density(a)||Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y)||(a.id||0)-(b.id||0))[0]||null;};
 p.useArtilleryTicket=function(x,y){
  if(x===undefined&&y===undefined){const target=this.artilleryTarget();if(!target)return false;x=target.x;y=target.y;}
  const state=this.supplyState(),c=this.commander(0);if(this.phase!=='playing'||state.artillery<1||c.hp<=0||!Number.isFinite(x)||!Number.isFinite(y)||x<45||y<70||x>this.bounds().width-45||y>this.bounds().height-70||Math.hypot(c.x-x,c.y-y)>config.strikeRange)return false;
  state.artillery--;const damage=config.strikeDamage*(1+.18*(this.commanderLevel(c)-1));
  const points=[[0,0],[-65,-38],[65,38],[-55,55],[55,-55]].map(([dx,dy],i)=>({x:x+dx,y:y+dy,at:this.time+1+i*.14}));
  (this.supplyStrikes??=[]).push({source:c,coopOwner:this.coopOwner||0,damage,points,index:0});this.effects.push({kind:'supplyStrikeWarning',x,y,radius:180,t:1,max:1,team:0});this.notify('toast','지원 포격 요청 · 1초 뒤 5발 착탄');this.notify('change');return true;
 };
 p.updateSupplyStrikes=function(){
  for(const group of this.supplyStrikes||[])while(group.index<group.points.length&&this.time+1e-8>=group.points[group.index].at){
   const point=group.points[group.index++],strike=()=>{
    for(const target of this.combatCandidates()){if(target.hp<=0||!this.canTarget(group.source,target))continue;const d=Math.hypot(target.x-point.x,target.y-point.y);if(d<=config.strikeRadius)this.damage(target,group.damage*(1-.45*d/config.strikeRadius),group.source);}
    this.effects.push({kind:'explosion',...point,radius:config.strikeRadius,t:.65,max:.65,team:0,visualKind:'supportArtillery'});this.notify('explosion',{...point,kind:'artillery',team:0});
   };if(this.coop)this.withOwner(group.coopOwner,strike);else strike();
  }
  this.supplyStrikes=(this.supplyStrikes||[]).filter(g=>g.index<g.points.length);
 };
 p.fireUnitProjectiles=function(u,target,attack,s=this.stats(u)){
  if(!this.isSupplyTroop(u))return shot.call(this,u,target,attack,s);
  const shots=this.evolutionBullet(u,target,attack,s,({commando:'heatPierce',spectre:'pierce',titan:'titan'})[u.type]);for(const b of shots)if(u.type!=='commando'){b.kind=u.type==='spectre'?'sniper':'rocket';b.speed=u.type==='spectre'?1800:800;}return shots;
 };
 p.rareSupplyGuards=function(pickup){return this.units.filter(u=>u.hp>0&&pickup.guardIds?.includes(u.id));};
 function withdrawGuard(game,u){
  u.hp=0;u.diedAt=game.time;u.rareSupplyWithdrawn=true;
  if(u.type==='bubbleOctopus')game.releaseOctopusShields?.(u);
 }
 p.expireRareSupplies=function(){for(const pickup of this.pickups)if(pickup.rareSupply&&this.time>=(pickup.expires||Infinity)){pickup.active=false;for(const u of this.rareSupplyGuards(pickup))withdrawGuard(this,u);}};
 p.supplyGuardPositions=function(pickup,count){
  const b=this.bounds(),taken=this.rareSupplyGuards(pickup),points=[];
  for(let i=0;i<120&&points.length<count;i++){const a=i*2.39996,r=110+i%3*35,q={x:pickup.x+Math.cos(a)*r,y:pickup.y+Math.sin(a)*r};if(q.x>55&&q.x<b.width-55&&q.y>75&&q.y<b.height-75&&this.freePosition(q.x,q.y,26)&&![...taken,...points].some(p=>Math.hypot(p.x-q.x,p.y-q.y)<57))points.push(q);}return points;
 };
 function supplyGuardType(game,type){
  return game.captainStackHpMode&&type==='sniper'&&game.enemySniperCount()>=2?'bladeGuard':type;
 }
 p.addSupplyGuards=function(pickup,types,positions){for(const [i,q]of positions.entries()){const u=this.addUnit(2,supplyGuardType(this,types[i%types.length]),q.x,q.y,true);if(!u)continue;Object.assign(u,{rareSupplyGuard:true,supplyAnchorX:pickup.x,supplyAnchorY:pickup.y,homeX:u.x,homeY:u.y});this.stampEvolutionWave?.(u);pickup.guardIds.push(u.id);}};
 p.upgradeRareSupplyGuards=function(){for(const pickup of this.pickups){
  const opening=openingSupply(pickup),version=opening?4:3;
  if(!pickup.active||!pickup.rareSupply||pickup.guardVersion>=version||!Array.isArray(pickup.guardIds))continue;
  const baseCount=Math.min(8,pickup.guardIds.length-(pickup.ambushPending===false?4:0)),keep=opening?3:6;
  const removed=new Set(pickup.guardIds.slice(keep,Math.max(keep,baseCount)));
  if(opening&&pickup.ambushPending===false)for(const id of pickup.guardIds.slice(baseCount+2))removed.add(id);
  for(const u of this.units)if(removed.has(u.id)&&u.hp>0)withdrawGuard(this,u);
  pickup.guardIds=pickup.guardIds.filter(id=>!removed.has(id));for(const u of this.rareSupplyGuards(pickup)){u.supplyAnchorX=pickup.x;u.supplyAnchorY=pickup.y;}pickup.guardVersion=version;
 }};
 p.updateRareSupplySecurity=function(){
  if(this.phase!=='playing')return;this.upgradeRareSupplyGuards();
  for(const pickup of this.pickups){if(!pickup.active||!pickup.rareSupply||!pickup.ambushPending)continue;
   const c=this.units.find(u=>u.team===0&&u.type==='leader'&&u.hp>0&&Math.hypot(u.x-pickup.x,u.y-pickup.y)<360);if(!c)continue;
   const bounds=this.bounds(),positions=[],opening=openingSupply(pickup);
   const roster=this.captainStackHpMode?(opening?['bladeGuard','bayonet']:['bladeGuard','bayonet','bladeGuard','bayonet']):
    opening?['bladeGuard','rifle']:this.time<360?['bayonet','rifle','bayonet','rifle']:['bladeGuard','machinegun','bayonet','rifle'];
   const types=roster.filter(type=>!this.captainStackExcludesEnemy(type));
   for(let i=0;i<48&&positions.length<types.length;i++){const a=Math.atan2(c.y-pickup.y,c.x-pickup.x)+Math.PI/2+(i%4)*Math.PI/2+Math.floor(i/4)*.17,r=205+Math.floor(i/16)*30,q={x:pickup.x+Math.cos(a)*r,y:pickup.y+Math.sin(a)*r};if(q.x>50&&q.y>70&&q.x<bounds.width-50&&q.y<bounds.height-70&&this.freePosition(q.x,q.y,26)&&!positions.some(p=>Math.hypot(p.x-q.x,p.y-q.y)<100))positions.push(q);}
   if(positions.length<types.length)continue;pickup.ambushPending=false;
   for(const [i,q]of positions.entries()){const u=this.addUnit(2,types[i],q.x,q.y,true);if(!u)continue;u.rareSupplyGuard=true;u.supplyAnchorX=pickup.x;u.supplyAnchorY=pickup.y;u.cooldown=Math.max(.8,u.cooldown);u.homeX=u.x;u.homeY=u.y;this.stampEvolutionWave?.(u);pickup.guardIds.push(u.id);this.effects.push({kind:'drop',x:u.x,y:u.y,t:.8,max:.8,team:2});}
   this.notify('toast','희귀 보급 경계 발동 · 주변 경계병 '+types.length+'기 합류');
  }
 };
 p.updateRareSupplies=function(){
  if(this.phase!=='playing'||this.mode!=='pve')return;if(!Number.isFinite(this.nextRareSupply))this.nextRareSupply=(Math.floor(this.time/120)+1)*120;
  if(this.time+1e-8<this.nextRareSupply)return;this.nextRareSupply=(Math.floor((this.time+1e-8)/120)+1)*120;
  this.expireRareSupplies();
  this.pickups=this.pickups.filter(p=>!p.rareSupply||p.active&&this.time<(p.expires||Infinity));
  const leaders=this.units.filter(u=>u.team===0&&u.type==='leader'&&u.hp>0);if(!leaders.length)return;
  const c=leaders[Math.floor(this.time/120-1)%leaders.length],bounds=this.bounds();let point=null;
  const forward=this.isRoomAssault()&&this.roomPortalAlive();
  const arcs=Array.from({length:12},(_,i)=>((i%12)-5.5)*.22);
  const distances=[700,775,850],front=this.frontline()+100;
  const safe=(p)=>this.freePosition(p.x,p.y,26)&&!this.pickups.some(s=>s.active&&Math.hypot(s.x-p.x,s.y-p.y)<90);
  const offset=(a,r)=>({x:Math.max(65,Math.min(bounds.width-65,c.x+Math.cos(a)*r)),y:Math.max(front,Math.min(bounds.height-100,c.y+Math.sin(a)*r))});
  if(forward){
   arcs.sort((a,b)=>Math.abs(a)-Math.abs(b));
   for(const r of [...distances,480,280]){
    point=arcs.map(a=>offset(a-Math.PI/2,r)).find(p=>p.y<c.y-100&&Math.hypot(p.x-c.x,p.y-c.y)>=r*.72&&safe(p));
    if(point)break;
   }
  }
  if(!point)for(let i=0;i<36;i++){
   const a=-Math.PI/2+((i%12)-5.5)*.22,r=distances[i%3],candidate=offset(a,r);
   if(Math.hypot(candidate.x-c.x,candidate.y-c.y)>=550&&safe(candidate)){point=candidate;break;}
  }
  if(!point){this.nextRareSupply=this.time+5;return;}
  const pickup={...point,active:true,rareSupply:true,spawnedAt:this.time,expires:this.time+120,ambushPending:true,guardIds:[]},opening=openingSupply(pickup);
  const stack=this.captainStackHpMode;
  const roster=stack
   ?opening?['bladeGuard','sniper','bubbleOctopus']
    :this.time<360?['bayonet','bladeGuard','bubbleOctopus','sniper','bayonet','bladeGuard']
    :this.time<720?['bladeGuard','bayonet','bubbleOctopus','bladeGuard','mortar','sniper']
    :['stagBeetle','bladeGuard','bayonet','mortar','bubbleOctopus','sniper']
   :opening?['bladeGuard','rifle','bubbleOctopus']
    :this.time<360?['bayonet','bayonet','bubbleOctopus','rifle','rifle','rifle']
    :this.time<720?['bladeGuard','bayonet','bubbleOctopus','machinegun','mortar','sniper']
    :['stagBeetle','bladeGuard','machinegun','mortar','bubbleOctopus','sniper'];
  const guardTypes=roster.filter(type=>!this.captainStackExcludesEnemy(type));
  pickup.guardVersion=opening?4:3;
  const positions=this.supplyGuardPositions(pickup,guardTypes.length);
  if(positions.length<guardTypes.length){this.nextRareSupply=this.time+5;return;}
  this.addSupplyGuards(pickup,guardTypes,positions);
  this.pickups.push(pickup);this.notify('toast','희귀 보급 도착 · 보급 옆 호위 '+pickup.guardIds.length+'기 · 처치 없이 접근 획득 · '+(this.captainStackHpMode?'접근 시 경계병 추가 출동':'접근 시 '+(opening?2:4)+'기 추가 출동')+' · 보라색 신호를 확인하세요');this.effects.push({kind:'fieldSupply',...point,reward:'airdrop',t:1.2,max:1.2,team:0});
 };
 root.FrontFieldSupplies={config,specialTypes};return {config,specialTypes};
}
if(typeof module!=='undefined'&&module.exports)module.exports=install;else install({FrontGame:root.FrontGame,TYPES:root.FrontTypes});
})(typeof window==='undefined'?globalThis:window);
