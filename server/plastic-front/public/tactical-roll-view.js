/* Render in world units, with the origin at the captain's feet. */
(function(root){
 'use strict';
 const {duration,cooldown}=root.FrontTacticalRollRules;
 function curled(ctx,step,direction){
  const wave=Math.sin(Math.PI*step);
  ctx.translate(0,-16-5*wave);
  ctx.rotate((direction<0?-1:1)*step*Math.PI*2);
  ctx.scale(1-.13*wave,1-.28*wave);
  ctx.translate(0,16);
 }
 function pose(ctx,u,now,reduced){
  const r=u.tacticalRoll;
  if(!reduced&&r&&r.landedAt==null)curled(ctx,Math.min(1,Math.max(0,(now-r.at)/duration)),r.dx);
 }
 function trail(ctx,u,now,drawModel,reduced){
  const r=u.tacticalRoll;if(!r)return;
  const age=now-r.at,land=now-r.landedAt;
  ctx.save();
  if(age>=0&&age<.38){
   const k=age/.38;
   ctx.beginPath();ctx.ellipse(r.x-u.x,r.y-u.y,17+60*k,8+28*k,0,0,Math.PI*2);
   ctx.globalAlpha=.76*(1-k);ctx.strokeStyle='#b7fff0';ctx.lineWidth=2.4-k;ctx.stroke();
  }
  ctx.restore();
  if(reduced)return;
  for(const sample of r.trail){
   const age=now-sample.at;if(age<0||age>=.15)continue;
   ctx.save();ctx.translate(sample.x-u.x,sample.y-u.y);ctx.globalAlpha*=.29*(1-age/.15);
   curled(ctx,sample.step,r.dx);drawModel();ctx.restore();
  }
  if(r.landedAt==null||land<0||land>.3)return;
  const k=land/.3;
  ctx.save();ctx.translate(r.endX-u.x,r.endY-u.y+5);ctx.globalAlpha*=.56*(1-k);
  for(let i=0;i<5;i++){
   const a=i*2.4,radius=7+15*k;
   ctx.beginPath();ctx.ellipse(Math.cos(a)*radius,Math.sin(a)*radius*.36-Math.sin(k*Math.PI)*6,
    3+k*4,2+k*2,a*.2,0,Math.PI*2);ctx.fillStyle=i%2?'#ad997f':'#dbc5a3';ctx.fill();
  }
  ctx.restore();
 }
 function cooldownBar(ctx,captain,now,{x,y,width,blocked=false}){
  const remaining=(captain.rollReadyAt||0)-now;
  const ready=remaining<=1e-8;
  const charge=ready?1:Math.max(0,1-remaining/cooldown);
  ctx.save();
  // The co-op team tint belongs to the figurine. Both players read the same blue gauge.
  ctx.filter='none';
  ctx.fillStyle='#101d2b';ctx.fillRect(x-1,y,width+2,5);
  ctx.fillStyle='#223c54';ctx.fillRect(x,y+1,width,3);
  if(charge>0){
   const fill=width*charge;
   ctx.fillStyle=blocked?'#698499':ready?'#45baff':'#278deb';
   ctx.fillRect(x,y+1,fill,3);
   ctx.fillStyle=blocked?'#91a4b0':ready?'#b4edff':'#70c4ff';
   ctx.fillRect(x,y+1,fill,1);
  }
  ctx.restore();
 }
 root.FrontTacticalRollView={pose,trail,cooldownBar};
})(typeof window==='undefined'?globalThis:window);
