/* Short visual impacts. Unit positions, movement speed and simulation timing never change. */
(function(root){'use strict';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),TAU=Math.PI*2;
function airborne(u,time){const k=u.toyKnockback;return !!(u.hp>0&&k?.popHeight&&!k.surf&&time>=k.startedAt&&time<k.until);}
function pose(u,time){
 const surf=u.toyKnockback;
 if(surf?.surf&&time>=surf.startedAt&&time<surf.until){const q=clamp((time-surf.startedAt)/(surf.until-surf.startedAt),0,1),lift=Math.sin(q*Math.PI),rigid=u.boss||['tank','crimsonAce','guntruck','lucky','titan'].includes(u.type);return{x:Math.sin(q*Math.PI*5)*lift*1.5,y:-lift*(rigid?3:10),angle:Math.cos(Math.atan2(surf.dy,surf.dx))*lift*(rigid?.045:.22)+Math.sin(q*Math.PI*5)*lift*.025,scaleX:1,scaleY:1,flash:0};}
 if(surf?.popHeight&&time>=surf.startedAt&&time<surf.until){const q=clamp((time-surf.startedAt)/(surf.until-surf.startedAt),0,1),peak=clamp(surf.popPeak??.5,.1,.9),lift=q<peak?Math.sin(q/peak*Math.PI/2):Math.cos((q-peak)/(1-peak)*Math.PI/2),rigid=u.boss||['tank','crimsonAce','guntruck','lucky','titan'].includes(u.type);return{x:0,y:-lift*Math.min(surf.popHeight,rigid?7:48),angle:Math.cos(Math.atan2(surf.dy,surf.dx))*lift*(rigid?.055:.32),scaleX:1+lift*.04,scaleY:1-lift*.03,flash:0};}
 const stunUntil=Math.max(u.toyStunUntil||0,u.groggyUntil||0);
 if(u.hp>0&&time<stunUntil){const rigid=u.boss||['tank','crimsonAce','guntruck','lucky','titan'].includes(u.type),fade=Math.min(1,(stunUntil-time)*7);return{x:Math.sin(time*19)*fade*(rigid?.6:1.1),y:0,angle:Math.sin(time*11)*fade*(rigid?.014:.045),scaleX:1,scaleY:1,flash:0};}
 const h=u.hitReaction;if(!h)return null;const age=time-h.at,duration=h.heavy?.28:.24;if(age<0||age>=duration)return null;const k=1-age/duration,pulse=Math.sin(Math.min(1,age/.075)*Math.PI)*k,rigid=u.boss||['tank','crimsonAce','guntruck','lucky','titan'].includes(u.type),distance=(rigid?1.8:7)*h.power*pulse;return{x:Math.cos(h.angle)*distance,y:Math.sin(h.angle)*distance*.65,angle:Math.sin(age*45)*k*(rigid?.012:.085)*h.power,scaleX:1+.055*pulse,scaleY:1-.055*pulse,flash:age<.065?1-age/.065:0};
}
function transform(c,u,time){const p=pose(u,time);if(!p)return;c.translate(p.x,p.y);c.rotate(p.angle);c.scale(p.scaleX,p.scaleY);if(p.flash>0)c.filter='brightness('+(1+p.flash*.7)+') saturate('+(1-p.flash*.35)+')';}
const motionPreference=root.matchMedia?.('(prefers-reduced-motion: reduce)');
const networkImpacts=new WeakMap(),networkFlashes=new WeakMap();
const moments=new WeakMap();
function momentCue(game,event,now=root.performance.now()){
 const kind=event.kind;
 if(!['sacrifice','awakening','krakenWave','krakenGeyser'].includes(kind))return;
 const local=!game.coop||event.owner===game.coopOwner;
 if(kind==='sacrifice'&&!local)return;
 const state=moments.get(game)||{};
 moments.set(game,state);
 if(kind==='sacrifice'){
  state.sacrificeAt=now;
  return;
 }
 const distance=Math.hypot(event.x-game.camera.x,event.y-game.camera.y);
 if(distance>950)return;
 const power=(kind==='awakening'?3.5:kind==='krakenWave'?2.8:2)*(1-.65*distance/950);
 if(now-(state.shakeAt??-Infinity)<45&&power<state.power)return;
 state.shakeAt=now;state.power=power;
}
function soloDelta(game,dt,now){
 const start=moments.get(game)?.sacrificeAt;
 if(game.coop||start==null||game.phase!=='playing')return dt;
 const overlap=Math.max(0,Math.min(now,start+150)-Math.max(now-dt*1000,start))/1000;
 return dt-overlap*.72;
}
function nuclearAge(game,whiteout=false){
 if(game.reducedMotion??motionPreference?.matches)return Infinity;
 const hit=game.effects?.findLast(e=>e.kind==='radioImpact'&&e.strike==='nuke'&&(!whiteout||e.screenFlash!==false));
 if(!hit)return Infinity;
 const age=Number.isFinite(hit.at)?game.time-hit.at:hit.max-hit.t;
 if(!root.FrontCoopClient?.active||!Number.isFinite(hit.at))return age;
 // The networking interval is longer than the flash. Play a fresh, confirmed impact once
 // on the display clock, including when the server has already advanced past 50 ms.
 const timeline=whiteout?networkFlashes:networkImpacts;
 const now=root.performance.now(),seen=timeline.get(game);
 if(seen&&seen.at===hit.at&&seen.x===hit.x&&seen.y===hit.y)return (now-seen.first)/1000;
 if(age<0||age>.25)return age;
 timeline.set(game,{at:hit.at,x:hit.x,y:hit.y,first:now});
 return 0;
}
function nuclearShake(game,age=nuclearAge(game)){
 if(age<0||age>=.30)return{x:0,y:0};
 const strength=(1-age/.30)**1.5;
 return{x:Math.sin(age*88+.8)*11*strength,y:Math.cos(age*109)*13*strength};
}
function screenFlash(c,game){
 const sacrifice=moments.get(game)?.sacrificeAt;
 if(sacrifice!=null&&game.phase==='playing'){
  const fade=Math.max(0,1-(root.performance.now()-sacrifice)/380);
  if(fade>0){
   const w=c.canvas.width,h=c.canvas.height;
   c.save();c.setTransform(1,0,0,1,0,0);c.translate(w/2,h/2);c.scale(w/2,h/2);
   const gradient=c.createRadialGradient(0,0,.46,0,0,1.35);
   gradient.addColorStop(0,'#8d123000');gradient.addColorStop(.65,'#97193066');gradient.addColorStop(1,'#8f173bdc');
   c.globalAlpha=fade*((game.reducedMotion??motionPreference?.matches) ? .38 : .76);
   c.fillStyle=gradient;c.fillRect(-1,-1,2,2);c.restore();
  }
 }
 const age=nuclearAge(game,true);
 if(age<0||age>=.05||game.phase!=='playing')return;
 c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=.55*(1-(age/.05)**2);
 c.fillStyle='#fff';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.restore();
}
function shake(game){
 if(game.reducedMotion??motionPreference?.matches)return{x:0,y:0};
 const ageNuke=nuclearAge(game);
 if(ageNuke>=0&&ageNuke<.30)return nuclearShake(game,ageNuke);
 const moment=moments.get(game);
 if(moment?.shakeAt!=null){
  const age=(root.performance.now()-moment.shakeAt)/1000;
  if(age>=0&&age<.2){const force=moment.power*(1-age/.2)**2;return{x:Math.cos(age*93)*force,y:Math.sin(age*121+.55)*force};}
 }
 const jackpot=game.effects?.findLast(e=>e.kind==='summonJackpot');
 const ageJackpot=jackpot?game.time-jackpot.at:Infinity;
 if(ageJackpot>=0&&ageJackpot<.27&&Math.hypot(jackpot.x-game.camera.x,jackpot.y-game.camera.y)<=600){
  const force=(1-ageJackpot/.27)**1.6;
  return{x:Math.sin(ageJackpot*92+1)*8*force,y:Math.cos(ageJackpot*108)*6*force};
 }
 const h=game.impactPulse;if(!h)return{x:0,y:0};const age=game.time-h.at;if(age<0||age>=.18||Math.hypot(h.x-game.camera.x,h.y-game.camera.y)>650)return{x:0,y:0};const k=(1-age/.18)*Math.min(3,h.power*1.6);return{x:Math.sin(age*103)*k,y:Math.cos(age*87)*k*.65};
}
function install(Effects){const p=Effects.prototype,draw=p.drawEvent,emit=p.emit;p.emit=function(e){emit.call(this,e);if(e.kind==='hit')this.impactSound?.(e);};
 p.drawEvent=function(c,e){
  if(e.kind==='awakeningImpact'){
   const q=clamp(1-e.t/e.max,0,1),r=e.radius*(.13+.87*(1-(1-q)**2));
   c.save();c.translate(e.x,e.y);c.scale(1,.56);c.globalAlpha=1-q*q;c.lineWidth=2+5*(1-q);
   c.strokeStyle='#f9b94d';c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
   c.lineWidth=2;c.strokeStyle='#fff5bf';c.beginPath();c.arc(0,0,Math.max(2,r-5),0,TAU);c.stroke();
   for(let i=0;i<10;i++){
    const a=i*TAU/10,x=Math.cos(a),y=Math.sin(a);
    c.beginPath();c.moveTo(x*(r+3),y*(r+3));c.lineTo(x*(r+11*(1-q)),y*(r+11*(1-q)));c.stroke();
   }
   c.restore();return true;
  }
  if(e.kind==='evolutionLink'){const k=e.t/e.max,color=({radioPrecision:'#a1e4da',gamblers:'#ffcb74',chainBombard:'#ffac70',mark:'#88e2ff',precision:'#9cecff',barrage:'#ffd58b',breach:'#ffae86',suppress:'#ffe66b',medicalFire:'#9dffd8',fieldRepair:'#9dffd8',volatile:'#ffbe87',escort:'#c8eaff',mobileBarrage:'#c8eaff',ambulance:'#9dffd8'})[e.link]||'#d9c4ff';c.save();c.globalAlpha=k;c.strokeStyle=color;c.fillStyle=color;c.lineWidth=2;c.setLineDash([5,5]);c.beginPath();c.moveTo(e.x,e.y-20);c.lineTo(e.tx,e.ty-20);c.stroke();c.setLineDash([]);c.beginPath();c.arc(e.tx,e.ty-20,16+(1-k)*12,0,TAU);c.stroke();c.textAlign='center';c.font='bold 12px system-ui';if(!e.hideCaption)c.fillText(({radioPrecision:'정밀 좌표 수신',gamblers:'행운의 핫라인',chainBombard:'초토화 포격',mark:'표적',precision:'정밀 폭격',barrage:'집중 포화',breach:'장갑 분쇄',suppress:'제압 포화',crossfire:'교차 탄막',escort:'기동 호위',pursuit:'표적 추격',medicalFire:'전선 유지',volatile:'연쇄 폭약',mobileBarrage:'이동 탄막',fieldRepair:'야전 수리',ambulance:'구급 수송'})[e.link]||'연계',e.tx,e.ty-45-(1-k)*10);c.restore();return true;}
  if(e.kind==='hit'&&e.power){const age=e.max-e.t,k=clamp(e.t/e.max,0,1),r=(e.armor?13:10)*e.power,x=e.x-Math.cos(e.angle)*8,y=e.y-(e.lift||20)-Math.sin(e.angle)*5;
   c.save();c.translate(x,y);c.rotate(e.angle+age*3);c.globalCompositeOperation='lighter';c.globalAlpha=k;c.fillStyle=e.armor?'#fff7c8':'#e8ffe1';c.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,d=i%2?r*.18:r*(i%4?1:.75);if(i)c.lineTo(Math.cos(a)*d,Math.sin(a)*d);else c.moveTo(Math.cos(a)*d,Math.sin(a)*d);}c.closePath();c.fill();c.globalAlpha=k*.6;c.lineWidth=1.4;c.strokeStyle=e.armor?'#ffd58c':'#b9e3bc';c.beginPath();c.arc(0,0,r*(1.1+(1-k)*1.7),-.7,.7);c.stroke();c.restore();return true;
  }
  if(e.kind==='supplyStrikeWarning'){const k=e.t/e.max;c.save();c.translate(e.x,e.y);c.strokeStyle='#ffca73';c.fillStyle='#ffb94818';c.lineWidth=2;c.setLineDash([10,7]);c.beginPath();c.arc(0,0,e.radius,0,TAU);c.fill();c.stroke();c.setLineDash([]);c.beginPath();c.arc(0,0,e.radius*k,0,TAU);c.stroke();c.font='bold 16px system-ui';c.textAlign='center';c.fillStyle='#ffe6ad';c.fillText('지원 포격',0,-e.radius-14);c.restore();return true;}
  if(e.kind==='fieldSupply'){const k=e.t/e.max,special=['special','spectre','titan','airdrop'].includes(e.reward),color=special?'#e5c0ff':e.reward==='medkit'?'#b4ffd9':e.reward==='artillery'?'#ffce8e':'#ffe6a7';c.save();c.translate(e.x,e.y);c.globalAlpha=k;c.strokeStyle=color;c.lineWidth=special?3:2;c.beginPath();c.ellipse(0,0,35+(1-k)*110,15+(1-k)*42,0,0,TAU);c.stroke();for(let i=0;i<8;i++){const a=i*TAU/8;c.fillStyle=color;c.fillRect(Math.cos(a)*(24+(1-k)*65),Math.sin(a)*(15+(1-k)*35)-25-(1-k)*60,3,special?14:7);}c.fillStyle=color;c.font='bold '+(special?22:15)+'px system-ui';c.textAlign='center';c.fillText(({support:'+400 지원 보급',airdrop:'희귀 보급 도착',medkit:'힐팩 저장',boost:'전투 강화 60초',artillery:'포격 지원권',special:'블랙베어 특전병',spectre:'고스트 특임저격수',titan:'ELITE · 타이탄 강습병'})[e.reward]||'보급',0,-75-(1-k)*30);c.restore();return true;}
  return draw.call(this,c,e);
 };
}
root.FrontHitFeedback={pose,transform,shake,airborne,nuclearShake,screenFlash,momentCue,soloDelta,install};if(root.FrontEffects)install(root.FrontEffects);if(typeof module!=='undefined'&&module.exports)module.exports=root.FrontHitFeedback;
})(typeof window==='undefined'?globalThis:window);
