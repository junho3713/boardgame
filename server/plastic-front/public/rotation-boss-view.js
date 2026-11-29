/* World-space telegraphs use the same front position and lane boundaries as collision. */
(function(root){
'use strict';
const TAU=Math.PI*2,water=root.FrontTideRules,burstRules=root.FrontNinjaBurst;
function oval(c,x,y,rx,ry,fill){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=fill;c.fill();
}
// Cells share a foot pivot at (128,240). The last six cells interpolate the two planted steps.
const figureScale=1.22,cell=256,reduce=root.matchMedia?.('(prefers-reduced-motion: reduce)');
function sheet(name,version=1){
 const art=new Image();art.decoding='async';art.fetchPriority='low';
 art.src='assets/models/'+name+'-v'+version+'.webp';return art;
}
const krakenSheet=sheet('kraken-boss'),ninjaSheet=sheet('ninja-assassin-boss');
const headings=new WeakMap();
function facing(u,time){
 const cosine=Math.cos(u.face??0);
 let h=headings.get(u);
 if(!h){h={side:cosine>0?-1:1,since:-Infinity};headings.set(u,h);}
 if(cosine*h.side>.22){h.side=-h.side;h.since=time;}
 const q=clamp((time-h.since)/.15);
 return h.side*(q<.5?-1:1)*(reduce?.matches?1:1-.25*Math.sin(q*Math.PI));
}
function clamp(n){return Math.min(1,Math.max(0,n));}
function stamp(c,sheet,frame,size){
 c.drawImage(sheet,frame%4*cell,Math.floor(frame/4)*cell,cell,cell,-size/2,-240*size/cell,size,size);
}
function stride(walk,start,between){
 const step=Math.round((1-Math.cos(walk*.78))*.5*7);
 return step===0?start:step===7?start+1:between+step-1;
}
function kraken(c,u,time,hazards){
 loadSurfArt();
 c.save();c.scale(figureScale,figureScale);
 if(!krakenSheet.naturalWidth){krakenFallback(c,u,time);c.restore();return;}
 const wave=hazards?.find(h=>h.kind==='tide'&&h.source?.id===u.id&&time<h.start+.65);
 const gathering=hazards?.some(h=>(h.kind==='foam'||h.kind==='geyser')&&h.source?.id===u.id&&time<h.at);
 const shieldAge=time-(u.bubbleInflatedAt??-Infinity),guarding=gathering||shieldAge>=0&&shieldAge<.45;
 const crest=wave&&tideWarningProgress(wave,time),walk=u.walk||0;
 const frame=wave?(crest>.35?3:2):guarding?2:stride(walk,0,4);
 const angry=u.hp<=u.maxHp*.5,breath=reduce?.matches?0:Math.sin(time*(angry?4:2.6));
 const shadow=c.createRadialGradient(0,0,2,0,0,54);shadow.addColorStop(0,'#25192aad');shadow.addColorStop(1,'#25192a00');
 c.save();c.translate(3,4);c.scale(1,.33);oval(c,0,0,55,55,shadow);c.restore();
 if(angry){const aura=c.createRadialGradient(0,-37,12,0,-37,69+breath*3);
  aura.addColorStop(0,'#ac2675a3');aura.addColorStop(.6,'#bf337e68');aura.addColorStop(1,'#892e8c00');oval(c,0,-37,73,73,aura);}
 c.scale(facing(u,time),1);
 if(!reduce?.matches){c.rotate(.018*Math.sin(walk*.78)+.026*(crest||0));c.scale(1-.012*breath,1+.014*breath);}
 stamp(c,krakenSheet,frame,u.miniBoss?130:151);c.restore();
}
function ninja(c,u,time,miniBoss=u.miniBoss){
 if(!ninjaSheet.naturalWidth){
  c.save();const scale=1.38*figureScale*(miniBoss?117/137:1);c.scale(scale,scale);root.FrontAssassinView.body(c,u,time);c.restore();return;
 }
 const action=u.assassinAction;
 const phase=action?.phase,throwing=phase==='throw',warn=phase==='warn',dash=phase==='dash',burst=phase==='burst';
 const charge=throwing||warn?clamp(1-(action.until-time)/(throwing?.45:.7)):0;
 const burstCharge=burst?clamp(1-(action.until-time)/burstRules.warning):0;
 const release=time-(u.assassinReleasedAt??-Infinity),released=release>=0&&release<.34;
 const cutAge=time-(u.ninjaStrikeAt??-Infinity),slashing=cutAge>=0&&cutAge<.24;
 const moving=time-(u.assassinStepAt??-Infinity)<.12,walk=u.walk||0;
 const frame=dash||slashing?5:throwing?3:warn?0:burst||released?4:moving?stride(walk,1,6):0;
 const size=(miniBoss?117:137)*figureScale;
 c.save();
 c.scale(slashing?(Math.cos(u.face)>0?-1:1):facing(u,time),1);
 if(!reduce?.matches){
  const lift=moving&&!phase?Math.sin(walk*.78)**2:0;
  c.translate(0,-2*lift);
  if(throwing||warn){c.rotate((throwing?.08:-.075)*charge);c.scale(1+.035*charge,1-.065*charge);}
  if(burst){c.rotate(.13*burstCharge);c.translate(5*burstCharge,3*Math.sin(burstCharge*Math.PI));}
  if(released)c.rotate(-.05*(1-release/.34));
  if(slashing){const follow=1-cutAge/.24;c.translate(-5*follow,2*follow);c.rotate(-.055*follow);}
 }
 c.save();c.globalAlpha*=root.FrontAssassinView.blinkOpacity(u,time);
 stamp(c,ninjaSheet,frame,size);c.restore();
 if(burst){
  const x=-.34*size,y=-.46*size,r=8+9*burstCharge;
  const glow=c.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,'#fff0d8');glow.addColorStop(.3,'#f73959ae');glow.addColorStop(1,'#ff405000');
  oval(c,x,y,r,r,glow);
  shuriken(c,x,y,burstCharge*TAU,4+burstCharge*2,false);
 }
 if(throwing||warn){
  // Coordinates are relative to the foot pivot, on the raised star or the dagger's bevel.
  const x=(throwing?-.19:.24)*size,y=(throwing?-.66:-.24)*size;
  const radius=(4+charge*9)*size/137,glow=c.createRadialGradient(x,y,0,x,y,radius);
  glow.addColorStop(0,'#ffdad3');glow.addColorStop(.3,'#ff42529a');
  glow.addColorStop(1,'#ff405000');oval(c,x,y,radius,radius,glow);
 }
 c.restore();
}
function krakenFallback(c,u,time){
 c.save();c.scale(1.95,1.95);
 const angry=u.hp<=u.maxHp*.5,pulse=Math.sin(time*5);
 if(angry){
  const aura=c.createRadialGradient(0,-17,7,0,-17,40+pulse*2);
  aura.addColorStop(0,'#b3226aa0');aura.addColorStop(.68,'#ab22616a');aura.addColorStop(1,'#6f1eb900');
  oval(c,0,-17,42,42,aura);
 }
 for(const side of [-1,1]){
  const bend=3*Math.sin(time*3+side);
  c.lineCap='round';c.lineWidth=6;c.strokeStyle=angry?'#9c508e':'#9671b0';
  c.beginPath();c.moveTo(side*10,-5);c.bezierCurveTo(side*29,2,side*31,-24+bend,side*23,-19+bend);c.stroke();
  for(let i=0;i<3;i++)oval(c,side*(20+i*2.8),-6-i*2.1+bend*.25,1.3,1.6,'#e9b6d0');
 }
 root.FrontBubbleOctopusView.model(c,u,time);
 c.translate(-1,-37-Math.abs(Math.sin((u.walk||0)+time*2+(u.id||0)))*1.65);
 c.rotate(-.1);
 const gold=c.createLinearGradient(-10,-8,10,3);gold.addColorStop(0,'#ad701c');gold.addColorStop(.32,'#fff2ac');gold.addColorStop(.68,'#e8af40');gold.addColorStop(1,'#a46027');
 c.fillStyle=gold;c.beginPath();c.moveTo(-10,-10);c.lineTo(-5,-5);c.lineTo(0,-14);c.lineTo(5,-5);c.lineTo(10,-10);c.lineTo(8,0);c.quadraticCurveTo(0,4,-8,0);c.closePath();c.fill();
 oval(c,0,-2,2.6,2.8,'#b92454');oval(c,-.7,-3,1,.8,'#ffe0ce');c.restore();
}
let breakerSheet;
function loadSurfArt(){
 if(breakerSheet)return;
 breakerSheet=sheet('kraken-surf',2);
 const prepare=()=>root.FrontKrakenSwash.prepare(breakerSheet);
 if(root.requestIdleCallback)root.requestIdleCallback(prepare,{timeout:900});
 else root.setTimeout(prepare,0);
}
function tideWarningProgress(h,time){
 const duration=h.warnAt==null?1.2:h.start-h.warnAt;
 return clamp(1-(h.start-time)/duration);
}
function tideWarning(c,left,right,low,high,h,time){
 const progress=tideWarningProgress(h,time),middle=(low+high)/2;
 c.fillStyle='rgba(56,176,255,'+(.45+.12*progress)+')';c.fillRect(left,low,right-left,high-low);
 c.strokeStyle='#9dddff';c.lineWidth=2;
 c.beginPath();c.moveTo(left,low+1);c.lineTo(right,low+1);c.moveTo(left,high-1);c.lineTo(right,high-1);c.stroke();
 c.strokeStyle='#d2f1ff';c.lineWidth=2.4;c.lineJoin='round';c.beginPath();
 const spacing=116,drift=time*54*h.sign%spacing;
 for(let x=Math.floor(left/spacing)*spacing+drift-spacing;x<right+12;x+=spacing){
  c.moveTo(x-8*h.sign,middle-7);c.lineTo(x,middle);c.lineTo(x-8*h.sign,middle+7);
 }
 c.stroke();
 if(h.origin!=null&&time<h.start){
  const edge=h.origin+h.sign*4;
  c.strokeStyle='rgba(203,248,255,'+(.6+.4*progress)+')';c.lineWidth=3;
  c.beginPath();c.moveTo(edge,low+3);c.lineTo(edge,high-3);c.stroke();
 }
}
let refraction;
function refractFloor(c,h,mid,phase,terrain,bounds){
 if(!terrain?.width||!terrain.height)return;
 const span=water.wet,depth=140,half=span/2,sign=h.sign;
 if(!refraction){
  const tile=document.createElement('canvas');tile.width=depth;tile.height=span;
  const ctx=tile.getContext('2d');
  ctx.save();ctx.scale(depth/2,half);
  const mask=ctx.createRadialGradient(1,1,.05,1,1,1);
  mask.addColorStop(0,'#fff');mask.addColorStop(.55,'#ffffffdc');mask.addColorStop(1,'#ffffff00');
  // Rasterize the soft edge once so it never cuts a hard notch into a floorboard.
  ctx.fillStyle=mask;ctx.fillRect(0,0,2,2);ctx.restore();
  const feather=document.createElement('canvas');feather.width=depth;feather.height=span;
  feather.getContext('2d').drawImage(tile,0,0);
  refraction={tile,ctx,feather};
 }
 const {tile,ctx,feather}=refraction;
 const start=h.front+(sign>0?-101:-39),rx=terrain.width/bounds.width,ry=terrain.height/bounds.height;
 ctx.clearRect(0,0,depth,span);ctx.save();
 if(!h.horizontal)ctx.transform(0,1,1,0,0,0);
 // Refract a small patch of map texture in four-pixel strips. The simulation and
 // fog continue in world space and the browser never has to read screen pixels.
 for(let across=0;across<span;across+=4){
  const u=(across+2)/span,y=mid-half+across,w=Math.sin(Math.PI*u);
  const offset=(5+6*Math.sin(9*u+phase*TAU))*w*sign,lateral=2*w*Math.sin(15*u-phase*TAU);
  const dw=h.horizontal?depth:4,dh=h.horizontal?4:depth;
  const sx=h.horizontal?start+offset:y+lateral,sy=h.horizontal?y+lateral:start+offset;
  ctx.drawImage(terrain,sx*rx,sy*ry,dw*rx,dh*ry,h.horizontal?0:across,h.horizontal?across:0,dw,dh);
 }
 ctx.restore();ctx.globalCompositeOperation='destination-in';ctx.drawImage(feather,0,0);
 ctx.globalCompositeOperation='source-over';
 c.save();c.globalAlpha*=.68;c.drawImage(tile,start,mid-half);c.restore();
}
function smooth01(t){
 t=clamp(t);return t*t*(3-2*t);
}
function drawBreakerFace(c,h,mid,phase,motion,mirrored,top){
 const {height,fall}=motion,sign=h.sign,span=water.wet;
 const opacity=1-smooth01((fall-.62)/.38);
 if(opacity<=0)return;
 const turn=smooth01(fall/.91),reach=68*turn-19*height;
 const tile=288,frame=reduce?.matches?0:Math.floor(phase*16)%16;
 const direction=h.direction??(h.horizontal?(sign>0?0:2):(sign>0?1:3));
 const tx=(frame%8)*tile,ty=(direction*2+Math.floor(frame/8))*tile;
 const depth=h.horizontal?span*.53:60+18*(1-height);
 const footY=h.horizontal?mid+span*.43:h.front+(sign>0?20:84);
 const maxLift=h.profile&&!h.horizontal&&sign>0?Math.max(0,footY-depth-top-24):Infinity;
 const lift=Math.min((h.horizontal?78:132)*height,maxLift);
 c.save();
 // Undo the lane transform: water height always projects up the screen.
 if(!h.horizontal)c.transform(0,1,1,0,0,0);
 c.globalAlpha*=opacity;
 if(!breakerSheet?.naturalWidth){
  const footX=h.horizontal?h.front:mid;
  const fallback=c.createLinearGradient(0,footY-depth-lift,0,footY);
  fallback.addColorStop(0,'#deffff');fallback.addColorStop(.24,'#43bfc7');fallback.addColorStop(1,'#128d9e44');
  oval(c,footX,footY-(depth+lift)*.5,h.horizontal?45:span*.49,(depth+lift)*.5,fallback);
  c.restore();return;
 }
 // Project a vertical section of the water sheet. The foot stays on the floor.
 // Its lip first leans upstream, then overtakes the middle of the falling face.
 const bands=24,srcH=tile/bands;
 if(mirrored){c.translate(2*mid,0);c.scale(-1,1);}
 function rowY(upper){
  const projection=footY-depth*upper-lift*upper*(.72+.28*upper);
  if(h.horizontal)return projection;
  return projection+sign*reach*upper**2.6;
 }
 let previous=rowY(0);
 for(let row=bands-1;row>=0;row--){
  const upper=1-row/bands,center=upper-.5/bands,next=rowY(upper);
  const w=h.horizontal?111+43*height+43*turn*(1-center):span*(.99-.035*height*center);
  const x=h.horizontal?h.front-w*(sign>0?.84:.16)+sign*reach*center**2.6:mid-w/2;
  // Paint from the foot toward the lip so overturned water covers the hollow.
  const y=Math.min(next,previous),dh=Math.abs(next-previous)+.45;
  c.drawImage(breakerSheet,tx,ty+row*srcH,tile,srcH,x,y,w,dh);
  previous=next;
 }
 c.restore();
}
function tideCrest(c,h,laneStart,time,terrain,bounds,motion,top){
 const mid=laneStart+water.wet/2,sign=h.sign;
 const phase=(time-h.start)*1.15+.5+.5*Math.sin(laneStart*.071);
 const mirrored=!h.horizontal&&Math.round((laneStart-h.offset)/water.period)%2!==0;
 refractFloor(c,h,mid,phase,terrain,bounds);
 c.save();c.translate(h.front,mid);c.scale(sign,1);
 // A darkening trough anchors the rising wall. Its shadow contracts at impact.
 c.translate(-27-16*motion.height,0);c.scale(.72,1);
 const shade=c.createRadialGradient(0,0,3,0,0,water.wet*.5);
 shade.addColorStop(0,'rgba(5,62,76,'+(.16+.26*motion.height)+')');
 shade.addColorStop(.68,'#489ea02e');shade.addColorStop(1,'#76cdd600');
 oval(c,0,0,water.wet*.5,water.wet*.5,shade);
 c.restore();
 drawBreakerFace(c,h,mid,phase,motion,mirrored,top);
 c.save();c.translate(h.front,mid);c.scale(sign,1);
 root.FrontKrakenSwash.draw(c,{span:water.wet,phase,sign,horizontal:h.horizontal,
  fall:motion.fall,wash:motion.wash,impact:motion.impact});
 c.restore();
}
function tide(c,g,h,terrain){
 loadSurfArt();
 const bounds=g.bounds(),horizontal=h.horizontal,cross=horizontal?bounds.height:bounds.width;
 const pos=horizontal?g.camera.x:g.camera.y,view=g.viewport||{width:1200,height:860};
 const half=(horizontal?view.width:view.height)/2+40,left=pos-half,right=pos+half;
 const crossPos=horizontal?g.camera.y:g.camera.x,crossHalf=(horizontal?view.height:view.width)/2+50;
 const lo=Math.max(0,crossPos-crossHalf),hi=Math.min(cross,crossPos+crossHalf);
 const warning=g.time<h.start;
 const crestVisible=!warning&&h.front>=left-225&&h.front<=right+225;
 // New casts lock their warning to the visible sweep. Legacy waves still cross the entire map.
 const oldWave=h.origin==null||h.end==null;
 const warnLeft=oldWave?(warning||h.sign<0?left:Math.max(left,h.front+water.width)):Math.max(left,Math.min(h.origin,h.end));
 const warnRight=oldWave?(warning||h.sign>0?right:Math.min(right,h.front-water.width)):Math.min(right,Math.max(h.origin,h.end));
 if(!crestVisible&&warnRight<=warnLeft)return;
 const motion=crestVisible?water.motion(h):null;
 c.save();if(!horizontal)c.transform(0,1,1,0,0,0);
 for(let y=h.offset+Math.floor((lo-h.offset)/water.period)*water.period;y<hi;y+=water.period){
  const low=Math.max(0,y),high=Math.min(cross,y+water.wet);
  if(high<=lo||low>=high)continue;
  c.save();c.beginPath();c.rect(left,low,right-left,high-low);c.clip();
  if((warning||oldWave)&&warnRight>warnLeft){
   c.save();if(!warning)c.globalAlpha*=.48;
   c.beginPath();c.rect(warnLeft,low,warnRight-warnLeft,high-low);c.clip();
   tideWarning(c,warnLeft,warnRight,low,high,h,g.time);c.restore();
  }
  if(crestVisible)tideCrest(c,h,y,g.time,terrain,bounds,motion,g.camera.y-view.height/2);
  c.restore();
 }
 c.restore();
}
function ground(c,g,terrain){
 for(const h of g.roomCampaign?.rotation?.hazards||[]){
  if(h.source?.hp<=0)continue;
  if(h.kind==='tide'){tide(c,g,h,terrain);continue;}
  if(h.kind!=='foam'&&h.kind!=='geyser')continue;
  const q=Math.max(0,Math.min(1,(g.time-h.start)/(h.at-h.start))),r=h.kind==='foam'?180:water.bombRadius;
  for(const p of h.points||[h]){
   c.save();c.translate(p.x,p.y);oval(c,0,0,r,r,'#176ca73a');oval(c,0,0,r*q,r*q,'#54dce64f');
   c.strokeStyle='#c2f8ff';c.lineWidth=2;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();c.restore();
  }
 }
 for(const u of g.units){
  const a=u.assassinAction;
  if(u.type!=='ninjaAssassin'||u.hp<=0)continue;
  if(a?.phase==='burst'){
   const charge=clamp(1-(a.until-g.time)/burstRules.warning);
   c.save();c.translate(u.x,u.y);c.rotate(a.angle);c.strokeStyle=root.FrontAssassinView.warningColor;
   c.globalAlpha=.35+charge*.55;c.lineWidth=1.5;c.setLineDash([5,5]);
   for(let i=0;i<burstRules.count;i++){
    c.beginPath();c.moveTo(22,0);c.lineTo(66+32*charge,0);c.stroke();c.rotate(TAU/burstRules.count);
   }
   c.restore();continue;
  }
  if(a?.phase!=='cross')continue;
  const charge=clamp(1-(a.until-g.time)/.55),r=21-8*charge;
  c.save();c.translate(a.point.x,a.point.y);c.lineCap='round';
  // The broken circle follows the actual 58px strike radius; the X stays screen-aligned.
  c.strokeStyle='#e8384e';c.fillStyle='#ed2b4419';c.lineWidth=1.5;
  c.beginPath();c.arc(0,0,58,0,TAU);c.fill();
  for(let i=0;i<4;i++){
   const heading=i*TAU/4;c.beginPath();c.arc(0,0,58,heading-.2-.43*charge,heading+.2+.43*charge);c.stroke();
  }
  c.beginPath();c.moveTo(-r,-r);c.lineTo(r,r);c.moveTo(r,-r);c.lineTo(-r,r);
  c.strokeStyle='#651d31';c.lineWidth=6;c.stroke();
  c.strokeStyle=root.FrontAssassinView.warningColor;c.lineWidth=3+charge;c.stroke();c.restore();
 }
}
function shuriken(c,x,y,spin,radius,clone){
 c.save();c.translate(x,y);c.rotate(spin);c.scale(radius,radius);
 const metal=c.createLinearGradient(-1,-1,1,1);
 metal.addColorStop(0,'#f6f2ea');metal.addColorStop(.42,clone?'#c6b2dd':'#c7ccd4');
 metal.addColorStop(.72,clone?'#7b6893':'#555b6a');metal.addColorStop(1,'#e4deed');
 c.fillStyle=metal;c.strokeStyle=clone?'#b9a5d5':'#ff7989';c.lineWidth=.11;
 c.beginPath();
 for(let i=0;i<4;i++){
  if(i===0)c.moveTo(0,-1);else c.lineTo(0,-1);
  c.lineTo(.28,-.45);c.lineTo(.44,-.18);c.rotate(TAU/4);
 }
 c.closePath();c.fill();c.stroke();
 oval(c,0,0,.21,.21,clone?'#524567':'#463749');c.restore();
}
function air(c,g){
 for(const h of g.roomCampaign?.rotation?.hazards||[]){
  if(h.kind!=='windmill'&&h.kind!=='star')continue;
  const clone=h.source.assassinClone;
  c.save();c.translate(h.x,h.y-14);
  c.globalAlpha=clone?.75:1;c.shadowColor=clone?'#c6b5d8':'#ff364d';
  if(h.kind==='windmill'){
   c.scale(2.6,2.6);c.shadowBlur=clone?2:6;
   root.FrontAssassinView.throwingStar(c,0,0,g.time*14+h.angle,clone);
  }else{
   c.rotate(h.angle);c.shadowBlur=clone?1.5:4;
   const trail=c.createLinearGradient(-18,0,0,0);
   trail.addColorStop(0,'#f04a6800');trail.addColorStop(1,clone?'#bca7da8c':'#ff627eb2');
   c.fillStyle=trail;c.fillRect(-18,-1,18,2);shuriken(c,0,0,g.time*25,7,clone);
  }
  c.restore();
 }
}
let puffArt;
function inkPuffArt(){
 if(puffArt)return puffArt;
 const image=document.createElement('canvas');image.width=image.height=80;
 const ink=image.getContext('2d');
 const lobes=[[39,47,27],[23,43,18],[36,31,20],[54,36,16],[58,49,14]];
 for(const [x,y,r] of lobes){
  const g=ink.createRadialGradient(x-r*.3,y-r*.4,r*.13,x,y,r);
  g.addColorStop(0,'#b6aebc');g.addColorStop(.53,'#887c90');g.addColorStop(.85,'#62566c');g.addColorStop(1,'#574c5e00');
  oval(ink,x,y,r,r,g);
 }
 puffArt=image;return image;
}
function smokeBomb(c,e){
 const age=e.max-e.t,size=(e.mini?117:137)*figureScale,dx=Math.cos(e.angle),dy=Math.sin(e.angle);
 const handSide=dx>=0?1:-1,handX=handSide*size*.19,handY=-size*.66;
 const landX=handSide*11+dx*31,landY=dy*22,impact=.34;
 // The caster is already untargetable; its last throwing pose dissolves inside the smoke.
 if(age<.48&&ninjaSheet.naturalWidth){
  c.save();c.globalAlpha*=1-clamp((age-impact)/.14);
  oval(c,1,2,size*.16,size*.042,'#342b3745');
  const wind=Math.sin(Math.PI*clamp(age/impact));
  c.scale(-handSide,1);if(!reduce?.matches)c.rotate(.035*wind);
  stamp(c,ninjaSheet,age<.11?3:4,size);c.restore();
 }
 if(age<impact){
  const t=clamp((age-.085)/(impact-.085)),z=-handY*(1-t)+24*4*t*(1-t);
  const x=handX+(landX-handX)*t,y=landY*t;
  c.save();c.globalAlpha*=.4+.6*t;oval(c,x+2,y,7,2.4,'#332e3a80');c.restore();
  c.save();c.translate(x,y-z);c.rotate(handSide*(-.42+t*3.6));
  // Two raised metal hoops and an orange fuse keep the charcoal toy readable on wood.
  c.fillStyle='#20202a';c.beginPath();c.roundRect(-6.8,-8.8,13.6,17.6,3);c.fill();
  c.fillStyle='#43414d';c.fillRect(-4.6,-8.1,3,15.6);
  c.fillStyle='#93909b';c.fillRect(-6.7,-5.9,13.4,1.8);c.fillRect(-6.7,4.2,13.4,1.8);
  oval(c,0,-8.3,4.6,1.9,'#565460');
  c.strokeStyle='#cc9256';c.lineWidth=1.9;c.beginPath();c.moveTo(0,-8.6);c.quadraticCurveTo(-1,-13,4,-13);c.stroke();
  const flare=2+Math.sin(age*110)*.8;
  c.strokeStyle='#ffc25f';c.lineWidth=1;c.beginPath();c.moveTo(4,-13-flare*2);c.lineTo(4,-13+flare*2);c.moveTo(4-flare*2,-13);c.lineTo(4+flare*2,-13);c.stroke();
  oval(c,4,-13,flare,flare,'#fff3b9');c.restore();return;
 }
 const t=clamp((age-impact)/(e.max-impact)),spread=1-(1-t)**3;
 c.save();c.translate(landX,landY);
 if(t<.54){
  c.save();c.globalAlpha*=1-t/.54;c.strokeStyle='#e7d7c9';c.lineWidth=2.7-2*t;
  c.beginPath();c.ellipse(0,0,6+43*spread,3+16*spread,0,0,TAU);c.stroke();c.restore();
 }
 const puff=inkPuffArt();
 c.globalAlpha*=(1-clamp((t-.24)/.76))*.91;
 for(let i=0;i<8;i++){
  const a=e.seed*.73+i*2.4,side=Math.cos(a),up=Math.sin(a);
  const x=side*(8+31*spread)-landX*.3*spread,y=up*spread*13-(8+i%4*9)*spread-17*t;
  const radius=11+18*spread+i%3*2;
  c.drawImage(puff,x-radius,y-radius,radius*2,radius*2);
 }
 c.restore();
}
function assassinationCut(c,e,q){
 const age=e.max-e.t,size=(e.mini?117:137)*figureScale,dx=Math.cos(e.angle),dy=Math.sin(e.angle);
 if(ninjaSheet.naturalWidth&&!reduce?.matches&&q<.70){
  c.save();c.globalAlpha*=.24*(1-q/.70);
  c.translate(-dx*(24+8*q),-dy*(24+8*q));c.scale(dx>=0?-1:1,1);stamp(c,ninjaSheet,5,size);c.restore();
 }
 const sweep=1-(1-clamp(age/.17))**2,fade=1-clamp((age-.09)/(e.max-.09));
 c.save();c.translate(0,-13);c.rotate(e.angle);c.globalAlpha*=fade;
 c.beginPath();c.rect(-46,-50,22+91*sweep,100);c.clip();
 c.fillStyle=e.clone?'#93879dbb':'#b31a4cba';
 c.beginPath();c.moveTo(-43,13);c.bezierCurveTo(-7,19,44,1,66,-32);c.bezierCurveTo(43,13,-6,28,-43,13);c.fill();
 c.fillStyle=e.clone?'#d5ccd7':'#ff607d';
 c.beginPath();c.moveTo(-42,13);c.bezierCurveTo(-9,17,42,-1,66,-32);c.bezierCurveTo(37,10,-12,23,-42,13);c.fill();
 c.fillStyle=e.clone?'#e7dfe9':'#fff1e8';
 c.beginPath();c.moveTo(-20,15);c.quadraticCurveTo(34,8,66,-32);c.quadraticCurveTo(34,13,-20,15);c.fill();
 if(age<.20){
  const glintX=-24+86*sweep,glintY=15-39*sweep*sweep,size=2+3*Math.sin(sweep*Math.PI);
  c.translate(glintX,glintY);c.rotate(-.45);
  c.beginPath();c.moveTo(-size*2,0);c.lineTo(-.9,-.8);c.lineTo(0,-size);c.lineTo(.8,-.6);
  c.lineTo(size*2,0);c.lineTo(.6,.8);c.lineTo(0,size);c.lineTo(-.8,.5);c.fill();
 }
 c.restore();
}
function event(c,e){
 if(e.kind!=='substitutionLog'&&e.kind!=='waterColumn'&&e.kind!=='ninjaCut'&&e.kind!=='ninjaSmokeBomb')return false;
 const q=1-e.t/e.max;c.save();c.translate(e.x,e.y);
 if(e.kind==='substitutionLog'){
  const age=e.max-e.t,roll=1-(1-Math.min(age/1.45,1))**2;
  const x=Math.cos(e.angle)*47*roll,y=Math.sin(e.angle)*22*roll;
  // Drop, then two progressively shorter rebound arcs with distinct ground contacts.
  const bounce=(t,duration,height)=>4*height*(t/duration)*(1-t/duration);
  const z=age<.22?24*(1-(age/.22)**2):age<.74?bounce(age-.22,.52,22):age<1.10?bounce(age-.74,.36,8):0;
  c.translate(x,y);c.save();c.globalAlpha=(1-z/66)*Math.min(1,(1-q)*6);oval(c,3,3,17-z*.12,4,'#33232a60');c.restore();
  c.save();c.translate(0,-7-z);c.rotate(.24+roll*3.2);
  c.globalAlpha=Math.min(1,(1-q)*6);const wood=c.createLinearGradient(0,-8,0,8);
  wood.addColorStop(0,'#edc38b');wood.addColorStop(.4,'#b77742');wood.addColorStop(1,'#704332');
  c.fillStyle=wood;c.fillRect(-15,-8,30,16);oval(c,15,0,4.5,8,'#f2c794');oval(c,15,0,2.9,5.6,'#a26946');oval(c,15,0,1.6,3.5,'#edbd88');
  c.strokeStyle='#835130';c.beginPath();c.moveTo(-13,-2);c.quadraticCurveTo(-3,-5,10,-2);c.stroke();
  c.restore();
  if(q>.72){const smoke=(q-.72)/.28;c.globalAlpha=Math.sin(smoke*Math.PI);for(let i=0;i<6;i++){const a=i*2.4;oval(c,Math.cos(a)*23*smoke,Math.sin(a)*10*smoke-14*smoke,3+8*smoke,3+6*smoke,'#ae9bacbe');}}
 }else if(e.kind==='waterColumn'){
  const z=Math.sin(q*Math.PI)*93;c.globalAlpha=1-q*q;
  for(let i=0;i<7;i++){
   const a=i*2.4,x=Math.cos(a)*(10+q*16),y=Math.sin(a)*8;
   const grad=c.createLinearGradient(0,y-z-4,0,y+4);grad.addColorStop(0,'#e6ffff');grad.addColorStop(.45,'#68e0f2cf');grad.addColorStop(1,'#2789c78c');
   oval(c,x,y-z*.48,4+i%4,Math.max(2,z*(.38+i%3*.07)),grad);
   oval(c,x*1.5,y-z-5,2+i%3,3,'#b8f6ff');
  }
 }else if(e.kind==='ninjaSmokeBomb')smokeBomb(c,e);
 else assassinationCut(c,e,q);
 c.restore();return true;
}
root.FrontRotationView={kraken,ninja,ground,air,event,figureScale};
})(window);
