'use strict';
/* BiomeArt props: every entry is {draw(g,o,B,r,ctx), ground?:true, light?:[dx,dy,radius,color,alpha], tintable?}.
   o = {x,y,rx,ry,color,s,...}. Used for level "props" (decor) and map.circles "kind" (solid obstacles). */
(()=>{
 const H=BiomeArt.helpers,R=H.R,E=H.E,shade=H.shade,pick=H.pick,tau=H.tau,P=BiomeArt.Props;
 const sh=(g,x,y,rx,ry,a)=>E(g,'#000',x+3,y+2,rx,ry,a||.42);
 const flame=(g,x,y,s,c1,c2,c3)=>{c1=c1||'#c8321e';c2=c2||'#ff8a1c';c3=c3||'#ffe27a';R(g,c1,x-4*s,y-5*s,8*s,7*s);R(g,c2,x-3*s,y-9*s,6*s,9*s);R(g,c2,x-1*s,y-12*s,3*s,4*s);R(g,c3,x-2*s,y-6*s,4*s,6*s);R(g,'#fff6c0',x-1*s,y-4*s,2*s,3*s);};
 const lit=(B,d)=>(B.pal.lit||d||'#ffc65a');

 P.lamp={draw(g,o,B,r){const c=o.color||lit(B),gold=B.wall==='marble_civic',s=o.s||1;sh(g,o.x,o.y,7,3);
  R(g,gold?'#b88a2c':'#1b1b24',o.x-1,o.y-38*s,3,38*s);R(g,gold?'#e6bc4c':'#2a2a36',o.x-4,o.y-4,9,4);R(g,gold?'#8a6420':'#101018',o.x-3,o.y-8,7,4);
  R(g,gold?'#8a6420':'#15151d',o.x-6,o.y-48*s,13,11);R(g,shade(c,-.2),o.x-4,o.y-46*s,9,8);R(g,c,o.x-3,o.y-45*s,7,6);R(g,'#fff4c0',o.x-1,o.y-44*s,3,3);R(g,gold?'#d9ac40':'#101018',o.x-7,o.y-50*s,15,3);R(g,gold?'#d9ac40':'#101018',o.x-2,o.y-53*s,5,3);},
  light:[0,-44,84,'#ffb54a',.36],tintable:true};
 P.hanglamp={draw(g,o,B,r){const c=o.color||lit(B);R(g,'#2a2018',o.x-1,o.y-30,2,18);R(g,'#222',o.x-4,o.y-14,9,2);R(g,'#18181e',o.x-4,o.y-12,9,9);R(g,c,o.x-3,o.y-11,7,7);R(g,'#fff4c0',o.x-1,o.y-9,3,3);},light:[0,-8,62,'#ffb54a',.32],tintable:true};
 P.crate={draw(g,o,B,r){const s=o.s||1,w=20*s,h=15*s;sh(g,o.x,o.y+h/2,w/2+2,4);R(g,'#5e4528',o.x-w/2,o.y-h/2-6,w,h+6);R(g,'#7e5e36',o.x-w/2,o.y-h/2-6,w,6);R(g,'#2a1a0c',o.x-w/2,o.y-h/2,w,1);R(g,'#3a2614',o.x-w/2,o.y-h/2-6,1,h+6);R(g,'#3a2614',o.x+w/2-1,o.y-h/2-6,1,h+6);R(g,'#2a1a0c',o.x-w/2+2,o.y-h/2+2,w-4,1);R(g,'#8e6e44',o.x-w/2,o.y-h/2-6,w,1);if(o.stack)P.crate.draw(g,{x:o.x+2,y:o.y-10,s:.8},B,r);}};
 P.barrel={draw(g,o,B,r){sh(g,o.x,o.y+3,10,4);R(g,'#4e361c',o.x-8,o.y-13,16,17);E(g,'#4e361c',o.x,o.y+3,8,3.5);E(g,'#6e4e2a',o.x,o.y-13,8,3.5);E(g,'#3a2614',o.x,o.y-13,6,2.4);R(g,'#2c2c34',o.x-8,o.y-9,16,2);R(g,'#2c2c34',o.x-8,o.y-1,16,2);R(g,'#7a5a34',o.x-5,o.y-12,1,14);}};
 P.stall={draw(g,o,B,r){const rx=o.rx||34,x=o.x,y=o.y,cols=o.color?[o.color,'#e8dcc0']:pick(r,[['#a63a3a','#e8dcc0'],['#2f5f7a','#e8dcc0'],['#7a6a22','#e8dcc0']]);sh(g,x,y+8,rx,8);
  R(g,'#4a3420',x-rx+4,y-4,rx*2-8,14);R(g,'#6e4e2a',x-rx+4,y-4,rx*2-8,3);R(g,'#2a1a0c',x-rx+4,y+8,rx*2-8,2);
  for(let i=-rx+6;i<rx-10;i+=9){R(g,'#caa268',x+i,y-8,5,5);R(g,'#8a6a3a',x+i+5,y-7,3,4);}
  R(g,'#2a1a0c',x-rx+4,y-30,3,28);R(g,'#2a1a0c',x+rx-7,y-30,3,28);
  for(let i=0;i<rx*2;i+=8){R(g,(i/8|0)%2?cols[1]:cols[0],x-rx+i,y-34,8,12);R(g,shade(cols[0],-.3),x-rx+i,y-23,8,2);}
  R(g,'#00000060',x-rx,y-22,rx*2,1);}};
 P.old_well={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||55,ry=o.ry||46;sh(g,x,y+6,rx+4,ry*.78,.55);g.fillStyle='#2d2938';g.beginPath();g.ellipse(x,y+2,rx,ry*.82,0,0,Math.PI*2);g.fill();g.fillStyle='#534e63';g.beginPath();g.ellipse(x,y-4,rx-2,ry*.74,0,0,Math.PI*2);g.fill();g.strokeStyle='#171322';g.lineWidth=3;g.stroke();g.fillStyle='#090614';g.beginPath();g.ellipse(x,y-5,rx*.66,ry*.48,0,0,Math.PI*2);g.fill();g.strokeStyle='#c96bff';g.lineWidth=1.6;g.stroke();for(const sx of [-42,42]){g.fillStyle='#23161a';g.fillRect(x+sx-4,y-52,8,48);g.fillStyle='#6e4934';g.fillRect(x+sx-2,y-51,4,46);}g.fillStyle='#23161a';g.fillRect(x-48,y-56,96,8);g.fillStyle='#8a5d3f';g.fillRect(x-46,y-54,92,4);}},
  P.fountain={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||56,ry=o.ry||40;sh(g,x,y+ry*.5,rx+4,ry*.8,.4);
  E(g,'#8a7a5a',x,y+4,rx,ry);E(g,'#efe2c0',x,y-2,rx,ry-2);E(g,'#d9ac40',x,y-2,rx-3,ry-5);E(g,'#efe2c0',x,y-2,rx-5,ry-7);
  E(g,'#3f8aa8',x,y-2,rx-9,ry-11);E(g,'#7fd0e8',x-6,y-5,rx*.55,ry*.3,.6);E(g,'#c8f0ff',x+10,y-1,rx*.3,ry*.12,.7);
  R(g,'#d9c8a0',x-9,y-26,18,24);R(g,'#efe2c0',x-9,y-26,6,24);E(g,'#efe2c0',x,y-26,13,5);E(g,'#d9ac40',x,y-27,10,3.5);E(g,'#7fd0e8',x,y-27,8,2.5);
  R(g,'#d9c8a0',x-4,y-40,8,14);E(g,'#efe2c0',x,y-40,8,3);for(let i=0;i<9;i++){R(g,'#c8f0ff',x-2+(i%3-1)*3,y-46-i*1.5,1,3);}R(g,'#ffffff',x-1,y-50,2,4);
  for(let a=0;a<tau;a+=tau/8)R(g,'#efe2c0',x+Math.cos(a)*(rx-4)-2,y-2+Math.sin(a)*(ry-6)-3,4,4);}};
 P.puddle={ground:true,draw(g,o,B,r){const c=o.color||B.pal.puddle||'#26405e',hi=B.pal.puddleHi||'#7fa8d8',rx=o.rx||18,ry=o.ry||8;E(g,'#000',o.x,o.y+1,rx+1,ry+1,.4);E(g,c,o.x,o.y,rx,ry);E(g,shade(c,.2),o.x-2,o.y-ry*.3,rx*.7,ry*.45,.7);R(g,hi,o.x-rx*.5,o.y-ry*.4,rx*.5,1);R(g,hi,o.x+rx*.1,o.y+ry*.1,rx*.3,1);}};
 P.slime=Object.assign({},P.puddle,{draw(g,o,B,r){const c=o.color||'#3f7a2a',rx=o.rx||16,ry=o.ry||7;E(g,'#0a1a08',o.x,o.y+1,rx+1,ry+1,.5);E(g,c,o.x,o.y,rx,ry);E(g,shade(c,.35),o.x-3,o.y-ry*.3,rx*.5,ry*.35,.8);for(let i=0;i<3;i++)E(g,'#b8e870',o.x-rx*.4+i*rx*.4,o.y-1,2,1.2);}});
 P.vine={ground:true,draw(g,o,B,r){for(let k=0;k<14;k++){const x=o.x+(r()-.5)*(o.rx||22)*2,y=o.y+(r()-.5)*(o.ry||8)*2;g.fillStyle=pick(r,['#2d5a2a','#3d7a36','#244a24']);for(let i=0;i<6;i++)g.fillRect(Math.round(x+i),Math.round(y+Math.sin(i+k)*2),2,1);if(r()<.4)R(g,'#c23a48',x+3,y-2,1,1);}}};
 P.junkheap={draw(g,o,B,r){const rx=o.rx||34,ry=o.ry||22,x=o.x,y=o.y;sh(g,x,y+ry*.4,rx+4,ry*.7);E(g,'#2e2216',x,y+3,rx,ry);
  const items=[];for(let k=0;k<20;k++){const a=r()*tau,d=Math.sqrt(r());items.push([x+Math.cos(a)*d*rx*.8,y+Math.sin(a)*d*ry*.7-4,r()]);}items.sort((a,b)=>a[1]-b[1]);
  for(const[ix,iy,q]of items){if(q<.3){R(g,'#5a3e22',ix-6,iy-7,12,12);R(g,'#2a1a0c',ix-6,iy-3,12,1);E(g,'#3a2614',ix,iy-7,6,2.5);}else if(q<.55){R(g,pick(r,['#7e5c3a','#5d6e6c','#8e4c34','#6c6c64']),ix-8,iy-5,16,8);R(g,'#00000050',ix-8,iy+2,16,1);}else if(q<.75){g.save();g.translate(ix,iy);g.rotate((r()-.5)*1.3);R(g,'#76562f',-12,-2,24,4);R(g,'#2a1a0c',-8,0,1,1);g.restore();}else{R(g,'#6a5a40',ix-7,iy-7,14,12);R(g,'#2a2014',ix-7,iy-7,14,1);R(g,'#2a2014',ix-7,iy+4,14,1);}}
  R(g,'#b39d6c',x-4,y-ry*.6-6,9,6);R(g,'#8a7a50',x-4,y-ry*.6,9,1);}};
 P.shanty={draw(g,o,B,r){const rx=o.rx||30,x=o.x,y=o.y;sh(g,x,y+8,rx+3,8);R(g,'#2a1a0c',x-rx,y-14,rx*2,26);
  for(let i=0;i<rx*2;i+=5){R(g,pick(r,['#6c5236','#5e4630','#76603c']),x-rx+i,y-14,4,26);}
  R(g,'#0b0806',x-6,y-2,12,14);R(g,'#3a2a1a',x-6,y-2,12,2);R(g,'#1a1210',x-rx,y+10,rx*2,3);
  for(let i=0;i<rx*2+8;i+=3){R(g,(i/3|0)%2?'#7e5c3a':'#5d6e6c',x-rx-4+i,y-28+Math.abs(i-rx-4)*.0,3,16);}
  R(g,'#2a1e16',x-rx-4,y-12,rx*2+8,2);R(g,P.lampc||'#ffb347',x+rx-9,y-8,3,3);},light:[8,-2,34,'#ffb347',.16]};
 P.sarcophagus={draw(g,o,B,r){const rx=o.rx||36,ry=o.ry||18,x=o.x,y=o.y,t=B.pal.top||'#8a8676';sh(g,x,y+ry*.6,rx+4,ry*.9);
  R(g,shade(t,-.4),x-rx,y-ry*.4,rx*2,ry*1.4);R(g,shade(t,-.2),x-rx,y-ry*.4,rx*2,ry*.5);R(g,t,x-rx-2,y-ry*1.2,rx*2+4,ry*1.1);R(g,shade(t,.25),x-rx-2,y-ry*1.2,rx*2+4,2);R(g,shade(t,-.35),x-rx-2,y-ry*.1-1,rx*2+4,2);
  R(g,shade(t,-.25),x-rx+6,y-ry*1.0,rx*2-12,ry*.6);R(g,shade(t,.15),x-rx+6,y-ry*1.0,rx*2-12,1);R(g,shade(t,.2),x-3,y-ry*1.0,6,ry*.6);R(g,shade(t,.2),x-8,y-ry*.85,16,3);
  for(let i=0;i<4;i++)R(g,B.pal.dark||'#222',x-rx+8+r()*(rx*2-16),y-ry*1.1+r()*ry,1,3);}};
 P.brazier={draw(g,o,B,r){const x=o.x,y=o.y,c=o.color;sh(g,x,y+2,10,4);R(g,'#1c1c24',x-6,y-10,2,12);R(g,'#1c1c24',x+4,y-10,2,12);R(g,'#1c1c24',x-1,y-10,2,12);R(g,'#2a2a34',x-9,y-16,18,6);E(g,'#0e0e14',x,y-16,9,3.5);
  if(c){flame(g,x,y-16,1,shade(c,-.4),c,'#ffffff');}else flame(g,x,y-16,1);},light:[0,-22,78,'#ff8a2b',.4],tintable:true};
 P.soul_brazier=Object.assign({},P.brazier,{draw(g,o,B,r){P.brazier.draw(g,Object.assign({},o,{color:'#3ee0c8'}),B,r);},light:[0,-22,76,'#3ee0c8',.38]});
 P.emerald_brazier=Object.assign({},P.brazier,{draw(g,o,B,r){const x=o.x,y=o.y;sh(g,x,y+2,10,4);R(g,'#d8a838',x-7,y-12,14,3);R(g,'#13121c',x-5,y-10,10,10);R(g,'#d8a838',x-6,y-1,12,3);E(g,'#0b0a10',x,y-14,8,3);flame(g,x,y-14,1,'#117a50','#35f0a0','#d8ffe8');},light:[0,-22,78,'#35f0a0',.4]});
 P.candles={ground:true,draw(g,o,B,r){for(let i=0;i<4;i++){const x=o.x+(i-1.5)*5+r()*2,y=o.y+(r()-.5)*5;R(g,'#e8e0c8',x,y-4,2,5);R(g,'#ffd27a',x,y-6,2,2);}},light:[0,-4,34,'#ffb347',.22]};
 P.skulls=P.bones={ground:true,draw(g,o,B,r){const n=o.n||5,bone=B.pal.bone||'#d8d2bc';for(let i=0;i<n;i++){const x=o.x+(r()-.5)*(o.rx||16)*2,y=o.y+(r()-.5)*(o.ry||7)*2;if(r()<.5){E(g,bone,x,y-2,3,2.6);R(g,bone,x-2,y,4,2);R(g,'#101010',x-2,y-3,1,1);R(g,'#101010',x+1,y-3,1,1);}else{g.save();g.translate(x,y);g.rotate(r()*tau);R(g,bone,-5,0,10,1.5);R(g,bone,-6,-1,2,3);R(g,bone,4,-1,2,3);g.restore();}}}};
 P.urn={draw(g,o,B,r){sh(g,o.x,o.y+2,7,3);E(g,'#7a4a2a',o.x,o.y-6,6,8);R(g,'#7a4a2a',o.x-3,o.y-16,6,4);R(g,'#4a2a16',o.x-4,o.y-17,8,2);R(g,'#c88a50',o.x-4,o.y-8,2,6);R(g,'#2a160a',o.x-6,o.y-7,12,1);}};
 P.crack={ground:true,draw(g,o,B,r){g.fillStyle=(B.pal.mortar||'#111');let x=o.x,y=o.y;for(let i=0;i<(o.n||16);i++){g.fillRect(Math.round(x),Math.round(y),2,1);x+=(r()-.3)*4;y+=(r()-.5)*3;}}};
 P.ash={ground:true,draw(g,o,B,r){const c=B.pal.ash||'#74747e';for(let i=0;i<16;i++)E(g,pick(r,[c,shade(c,-.3),'#2a2a32']),o.x+(r()-.5)*(o.rx||24)*2,o.y+(r()-.5)*(o.ry||10)*2,2+r()*5,1+r()*2,.6);}};
 P.statue=P.weeping={draw(g,o,B,r){const x=o.x,y=o.y,t=B.pal.top||'#8a8676',gl=!!B.pal.glow;sh(g,x,y+4,16,6);R(g,shade(t,-.3),x-13,y-6,26,10);R(g,t,x-13,y-10,26,5);R(g,shade(t,.2),x-13,y-10,26,1);
  R(g,shade(t,-.15),x-6,y-34,12,24);E(g,shade(t,-.1),x,y-38,6,6);R(g,shade(t,-.4),x-4,y-40,8,5);R(g,shade(t,.15),x-6,y-34,3,22);R(g,shade(t,-.2),x-10,y-30,5,14);R(g,shade(t,-.2),x+5,y-30,5,14);R(g,shade(t,-.4),x-2,y-36,1,6);R(g,'#7ab4d0',x-3,y-34,1,5,.0);}};
 P.furnace={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||30,gl=B.pal.glow||'#ff7a1c';sh(g,x,y+14,rx+4,10);
  R(g,'#1c1e28',x-rx,y-34,rx*2,46);E(g,'#2a2d3a',x,y+12,rx,10);R(g,'#3d4151',x-rx,y-34,rx*2,5);E(g,'#3d4151',x,y-34,rx,9);E(g,'#14151c',x,y-34,rx-6,6);
  R(g,'#0a0a0e',x-14,y-12,28,22);E(g,'#0a0a0e',x,y-12,14,7);R(g,gl,x-11,y-8,22,16);E(g,gl,x,y-9,11,6);R(g,'#ffd27a',x-7,y-2,14,8);E(g,'#fff0b0',x,y,5,3);
  for(let i=0;i<3;i++)R(g,'#5c6475',x-rx+4,y-28+i*12,rx*2-8,1);R(g,'#b06a3c',x-rx,y-3,rx*2,2);R(g,'#1c1e28',x+rx-12,y-60,10,28);R(g,'#3d4151',x+rx-12,y-60,10,3);},
  light:[0,0,92,'#ff7a1c',.42]};
 P.grate={ground:true,draw(g,o,B,r){const w=o.w||56,h=o.h||34,x=o.x-w/2,y=o.y-h/2,gl=B.pal.glow||'#ff7a1c';R(g,'#0c0c10',x-3,y-3,w+6,h+6);R(g,'#4a4f62',x-3,y-3,w+6,1);const gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,'#c8420c');gr.addColorStop(1,'#ffb040');g.fillStyle=gr;g.fillRect(x,y,w,h);
  for(let i=3;i<w;i+=6)R(g,'#15151c',x+i,y,3,h);for(let j=6;j<h;j+=10)R(g,'#15151c',x,y+j,w,2);g.globalAlpha=.3;R(g,'#ffb040',x-6,y-6,w+12,h+12);g.globalAlpha=1;},light:[0,0,70,'#ff7a1c',.3]};
 P.slab=P.embalm={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||30;sh(g,x,y+8,rx+3,7);R(g,'#4a4f5c',x-rx+4,y-2,rx*2-8,14);R(g,'#2a2d38',x-rx+4,y+10,rx*2-8,3);R(g,'#c8c4b8',x-rx,y-12,rx*2,12);R(g,'#e8e4d8',x-rx,y-12,rx*2,1);R(g,'#a8a498',x-rx,y-2,rx*2,2);
  E(g,'#e0dccc',x-rx*.2,y-12,rx*.7,5);R(g,'#c8c4b8',x-rx*.9,y-14,rx*.35,4);R(g,'#8a8678',x-rx*.2,y-9,rx*.9,1);}};
 P.banner=(()=>{const f={draw(g,o,B,r){const x=o.x,y=o.y,c=o.color||B.pal.banner||'#14141a',bone=B.pal.bone||'#d8d2bc';sh(g,x,y+2,10,3);R(g,'#2a2018',x-11,y-54,2,56);R(g,'#2a2018',x+9,y-54,2,56);R(g,'#2a2018',x-12,y-56,24,3);
   g.fillStyle=c;g.beginPath();g.moveTo(x-9,y-52);g.lineTo(x+9,y-52);g.lineTo(x+9,y-14);g.lineTo(x+4,y-18);g.lineTo(x,y-12);g.lineTo(x-4,y-18);g.lineTo(x-9,y-14);g.closePath();g.fill();
   R(g,shade(c,-.4),x-9,y-52,2,36);R(g,shade(c,.2),x-6,y-50,12,1);R(g,B.pal.trim||bone,x-9,y-46,18,1);
   E(g,bone,x,y-37,4,4);R(g,bone,x-2,y-34,4,3);R(g,c,x-2,y-38,1,2);R(g,c,x+1,y-38,1,2);R(g,bone,x-5,y-28,10,1);R(g,B.pal.trim||bone,x-9,y-20,18,1);}};return f;})();
 P.planter=P.hedge_pot={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||22;sh(g,x,y+8,rx+2,6);R(g,'#b7a47c',x-rx,y-6,rx*2,16);R(g,'#d9c8a0',x-rx,y-6,rx*2,3);R(g,'#8a7a58',x-rx,y+7,rx*2,3);R(g,'#d9ac40',x-rx,y-3,rx*2,1);
  for(let k=0;k<rx*1.6;k++){E(g,pick(r,['#3a6a38','#2d5a2e','#4a7a40']),x+(r()-.5)*rx*1.8,y-9+(r()-.5)*8,4+r()*3,3+r()*3);}for(let k=0;k<6;k++)R(g,pick(r,['#c87890','#f0c850','#c23a48']),x+(r()-.5)*rx*1.6,y-14+r()*8,2,2);}};
 P.column=P.pillar={draw(g,o,B,r){const x=o.x,y=o.y,rx=Math.min(o.rx||16,22),bio=B.wall,pal=B.pal;let sc=pal.top||'#999',cap=pal.cap||pal.trim||shade(sc,.2),dk=pal.dark||'#222',band=null,glow=null;
   if(bio==='obsidian_sanctum'){sc='#1d1b28';band=pal.gold;cap=pal.gold;glow=pal.emerald;}else if(bio==='astral_steel'){sc='#4a4770';cap=pal.trim;glow=pal.cyan;}
   sh(g,x,y+6,rx+4,6);E(g,shade(sc,-.35),x,y+5,rx+2,6);R(g,shade(sc,-.15),x-rx,y-44,rx*2,50);R(g,sc,x-rx+3,y-44,rx*2-8,50);R(g,shade(sc,.2),x-rx+4,y-44,3,50);
   for(let i=-rx+8;i<rx-3;i+=7)R(g,shade(sc,-.3),x+i,y-42,1,46);
   E(g,shade(sc,-.3),x,y+5,rx,5);E(g,cap,x,y-44,rx+4,6);R(g,cap,x-rx-4,y-50,rx*2+8,6);E(g,shade(cap,.2),x,y-50,rx+4,5);R(g,shade(cap,-.4),x-rx-4,y-45,rx*2+8,1);
   if(band){R(g,band,x-rx,y-30,rx*2,2);R(g,band,x-rx,y-8,rx*2,2);}
   if(glow){R(g,glow,x-2,y-36,4,22);}}, light:null};
 P.bench={draw(g,o,B,r){const x=o.x,y=o.y;sh(g,x,y+4,20,4);R(g,'#b7a47c',x-18,y-8,36,5);R(g,'#d9c8a0',x-18,y-8,36,1);R(g,'#8a7a58',x-16,y-3,5,8);R(g,'#8a7a58',x+11,y-3,5,8);}};
 P.bonfire={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||26;sh(g,x,y+8,rx+3,10);for(let a=0;a<tau;a+=tau/10)E(g,pick(r,['#5a5048','#6a6058']),x+Math.cos(a)*(rx-4),y+4+Math.sin(a)*(rx*.4),5,3.5);
  g.save();g.translate(x,y);for(let i=0;i<4;i++){g.save();g.rotate(i*tau/4+.4);R(g,'#4a3018',-14,-2,28,5);R(g,'#2a1a0c',-14,2,28,1);g.restore();}g.restore();
  flame(g,x,y+2,2,'#a8281a','#ff7a1c','#ffe27a');}, light:[0,-6,128,'#ff8a2b',.5]};
 P.rubble={ground:true,draw(g,o,B,r){for(let i=0;i<(o.n||8);i++){const x=o.x+(r()-.5)*(o.rx||20)*2,y=o.y+(r()-.5)*(o.ry||8)*2,c=pick(r,['#6a6258','#58504a','#7a7268']);R(g,c,x,y,3+((r()*5)|0),2+((r()*3)|0));R(g,shade(c,.25),x,y,3,1);}}};
 P.beam=P.post={draw(g,o,B,r){const x=o.x,y=o.y;sh(g,x,y+2,6,2);R(g,'#4a321a',x-3,y-44,6,46);R(g,'#80582e',x-3,y-44,2,46);R(g,'#4a321a',x-14,y-42,28,5);R(g,'#80582e',x-14,y-42,28,1);}};
 P.crystal=P.crystals={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||20,col=o.color||B.pal.cyan||B.pal.amethyst||'#4fe6ff';sh(g,x,y+6,rx+2,rx*.5);E(g,'#15131f',x,y+3,rx*.8,rx*.35);
  H.crystalShard(g,x-rx*.5,y+4,.9+(r()*.3),col);H.crystalShard(g,x+rx*.45,y+5,.8+(r()*.3),col);H.crystalShard(g,x,y+6,1.35,col);},light:[0,-14,70,'#4fe6ff',.3],tintable:true};
 P.amethyst=Object.assign({},P.crystal,{draw(g,o,B,r){P.crystal.draw(g,Object.assign({color:'#b46cff'},o),B,r);},light:[0,-14,66,'#b46cff',.3]});
 P.goldore=Object.assign({},P.crystal,{draw(g,o,B,r){P.crystal.draw(g,Object.assign({color:'#ffcf4a'},o),B,r);},light:[0,-14,60,'#ffcf4a',.26]});
 P.quartz=Object.assign({},P.crystal,{draw(g,o,B,r){P.crystal.draw(g,Object.assign({color:'#dff6ff'},o),B,r);},light:[0,-14,60,'#dff6ff',.24]});
 P.portal={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||40;sh(g,x,y+6,rx,8);R(g,'#25233c',x-rx,y-8,rx*2,14);R(g,'#bcb7ea',x-rx,y-8,rx*2,1);
  R(g,'#3f3c5c',x-rx,y-70,12,64);R(g,'#3f3c5c',x+rx-12,y-70,12,64);R(g,'#bcb7ea',x-rx,y-70,3,64);R(g,'#bcb7ea',x+rx-3,y-70,3,64);E(g,'#3f3c5c',x,y-70,rx,16);E(g,'#0c0a24',x,y-70,rx-12,10);
  g.fillStyle='#0c0a24';g.fillRect(x-rx+12,y-70,rx*2-24,62);
  for(let i=0;i<14;i++){E(g,pick(r,['#9a5cff','#4fe6ff','#d8b8ff','#5a2cb0']),x+(r()-.5)*(rx*1.5),y-56+(r()-.5)*42,3+r()*8,2+r()*6,.55);}
  g.strokeStyle='#d8b8ff';g.lineWidth=1;g.beginPath();g.ellipse(x,y-38,rx*.5,22,0,0,tau);g.stroke();g.beginPath();g.ellipse(x,y-38,rx*.3,13,0,0,tau);g.stroke();
  E(g,'#ffffff',x,y-38,3,3);R(g,'#4fe6ff',x-rx+12,y-70,2,60);R(g,'#4fe6ff',x+rx-14,y-70,2,60);},light:[0,-40,110,'#9a5cff',.45]};
 P.mushroom={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||26,col=o.color||'#3ef0c8';sh(g,x,y+6,rx*.9,rx*.35);
  const w=rx+10,capY=y-34-rx*.4,h=rx*.75;
  R(g,shade('#c8d0c0',-.45),x-6,capY,12,y-capY+2);R(g,'#c8d0c0',x-5,capY,9,y-capY);R(g,'#eef4e6',x-4,capY,2,y-capY);E(g,'#c8d0c0',x,y+4,10,4);E(g,shade('#c8d0c0',-.3),x+2,y+5,6,2.5);
  g.save();g.globalAlpha=.22;E(g,col,x,capY+4,w+8,h*.9);g.restore();
  g.fillStyle=shade(col,-.6);g.beginPath();g.ellipse(x,capY+2,w,h*.28,0,0,tau);g.fill();
  for(let i=-w+3;i<w-2;i+=3)R(g,shade(col,-.35),x+i,capY,1,4);
  g.fillStyle=shade(col,-.3);g.beginPath();g.ellipse(x,capY,w,h,0,Math.PI,0);g.fill();
  g.fillStyle=col;g.beginPath();g.ellipse(x-2,capY-1,w*.86,h*.9,0,Math.PI,0);g.fill();
  g.fillStyle=shade(col,.35);g.beginPath();g.ellipse(x-w*.22,capY-h*.3,w*.4,h*.45,0,Math.PI*1.05,Math.PI*1.8);g.fill();
  for(let i=0;i<6;i++){const a=Math.PI+r()*Math.PI,d=.25+r()*.6;E(g,'#eafffb',x+Math.cos(a)*w*d*.9,capY+Math.sin(a)*h*d*.9,1.6+r()*1.8,1.2+r()*1.2,.9);}
  R(g,shade(col,.6),x-w+2,capY-1,w*2-4,1,.5);},light:[0,-34,90,'#3ef0c8',.36],tintable:true};
 P.moss={ground:true,draw(g,o,B,r){const c=B.pal.moss||'#3f6a38';for(let i=0;i<14;i++)E(g,pick(r,[c,shade(c,-.3),shade(c,.2)]),o.x+(r()-.5)*(o.rx||26)*2,o.y+(r()-.5)*(o.ry||10)*2,2+r()*5,1.5+r()*2.5,.55);}};
 P.glowmoss={ground:true,draw(g,o,B,r){const c=o.color||'#2f6c5c';for(let i=0;i<12;i++)E(g,pick(r,[c,shade(c,.2),'#3ef0c8']),o.x+(r()-.5)*(o.rx||24)*2,o.y+(r()-.5)*(o.ry||10)*2,3+r()*6,2+r()*3,.5);for(let i=0;i<7;i++)R(g,'#9ffff0',o.x+(r()-.5)*(o.rx||24)*2,o.y+(r()-.5)*(o.ry||10)*2,1,1);},light:[0,0,44,'#3ef0c8',.16],tintable:true};
 P.stalagmite={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||14,c=B.pal.top||'#4c5162';sh(g,x,y+4,rx,5);for(const[dx,h,w]of[[-rx*.5,24,6],[rx*.4,30,7],[0,44,8]]){g.fillStyle=shade(c,-.3);g.beginPath();g.moveTo(x+dx-w,y+4);g.lineTo(x+dx,y+4-h);g.lineTo(x+dx+w,y+4);g.fill();g.fillStyle=c;g.beginPath();g.moveTo(x+dx-w,y+4);g.lineTo(x+dx,y+4-h);g.lineTo(x+dx,y+4);g.fill();R(g,shade(c,.3),x+dx-1,y-h+8,1,6);}}};
 P.plea_statue={draw(g,o,B,r){const x=o.x,y=o.y,t='#7e8498';sh(g,x,y+8,36,12,.45);
  R(g,'#3a3e50',x-30,y-2,60,14);R(g,'#5a6078',x-30,y-8,60,8);R(g,shade(t,.25),x-30,y-8,60,1);R(g,'#2a2e3c',x-26,y+8,52,4);
  R(g,'#9aa0b4',x-14,y-4,28,2);
  E(g,shade(t,-.2),x,y-26,12,16);R(g,shade(t,-.15),x-10,y-30,20,24);E(g,t,x,y-44,8,9);R(g,shade(t,-.35),x-4,y-46,8,3);R(g,'#2a2e3c',x-3,y-43,2,2);R(g,'#2a2e3c',x+1,y-43,2,2);R(g,'#2a2e3c',x-1,y-38,3,1);
  g.save();g.strokeStyle=shade(t,-.05);g.lineWidth=5;g.lineCap='round';g.beginPath();g.moveTo(x-9,y-30);g.lineTo(x-20,y-42);g.lineTo(x-18,y-54);g.moveTo(x+9,y-30);g.lineTo(x+20,y-42);g.lineTo(x+18,y-54);g.stroke();g.restore();
  R(g,'#b8c0d8',x-20,y-56,4,3);R(g,'#b8c0d8',x+16,y-56,4,3);R(g,'#3a4a2a',x-24,y-4,6,3);R(g,'#3a4a2a',x+16,y-4,8,3);R(g,'#d8c890',x-8,y+1,16,5);R(g,'#2a2e3c',x-6,y+3,12,1);},light:[0,-30,70,'#a8b8ff',.14],flicker:false};
 P.stone_faces=P.faces={draw(g,o,B,r){const x=o.x,y=o.y,t='#6e748a';sh(g,x,y+14,86,16,.45);
  for(const s of[-1,1]){const fx=x+s*40;E(g,'#2a2e3c',fx,y+6,36,12);R(g,shade(t,-.25),fx-30,y-46,60,56);E(g,shade(t,-.1),fx,y-46,30,14);R(g,t,fx-26,y-46,52,50);R(g,shade(t,.2),fx-26,y-46,52,2);
   R(g,'#1a1c26',fx-20,y-32,13,7);R(g,'#1a1c26',fx+7,y-32,13,7);R(g,'#3ef0c8',fx-15,y-30,3,3);R(g,'#3ef0c8',fx+12,y-30,3,3);
   R(g,shade(t,-.3),fx-3,y-28,6,18);R(g,'#1a1c26',fx-12,y-8,24,5);R(g,shade(t,.1),fx-12,y-10,24,2);
   for(let k=0;k<5;k++)R(g,'#1a1c26',fx-22+r()*44,y-44+r()*44,1,4);R(g,'#3a5a3a',fx-24,y-4,18,5);}
  R(g,'#2a2e3c',x-12,y-16,24,24);R(g,'#8a90a4',x-14,y-18,28,3);},light:[0,-30,100,'#3ef0c8',.16],flicker:false};
 P.founders_door=P.door_landmark={draw(g,o,B,r){const x=o.x,y=o.y,t='#6a7088';sh(g,x,y+8,52,10,.4);
  R(g,'#2a2e3c',x-48,y-8,96,16);R(g,t,x-48,y-12,96,5);R(g,shade(t,-.25),x-42,y-86,18,76);R(g,shade(t,-.25),x+24,y-86,18,76);R(g,t,x-44,y-86,8,76);R(g,t,x+28,y-86,8,76);
  E(g,shade(t,-.25),x,y-86,42,20);E(g,t,x,y-88,40,18);E(g,'#0e0c1a',x,y-84,26,13);R(g,'#0e0c1a',x-26,y-84,52,76);
  g.save();g.beginPath();g.rect(x-26,y-100,52,92);g.clip();for(let i=0;i<26;i++){E(g,pick(r,['#9a5cff','#4fe6ff','#d8b8ff','#5a2cb0']),x+(r()-.5)*44,y-48+(r()-.5)*80,3+r()*8,2+r()*6,.5);}g.restore();
  for(let i=0;i<8;i++)R(g,'#d8c890',x-24+i*6,y-100+Math.abs(i-3.5)*2,2,3);
  R(g,'#d8c890',x-3,y-60,6,26);R(g,'#0e0c1a',x-1,y-56,2,18);E(g,'#d8c890',x,y-62,6,5);R(g,'#bcb7ea',x-26,y-84,2,76);R(g,'#bcb7ea',x+24,y-84,2,76);},light:[0,-48,100,'#9a5cff',.34]};
 P.minecart={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||26;sh(g,x,y+8,rx,6);R(g,'#3a3e4a',x-rx,y-14,rx*2,20);R(g,'#5a5f70',x-rx,y-14,rx*2,3);R(g,'#22252e',x-rx,y+3,rx*2,3);for(let i=-rx+4;i<rx-3;i+=9)R(g,'#2a2d38',x+i,y-10,1,14);
  for(let i=0;i<10;i++){const c=pick(r,['#b46cff','#ffcf4a','#dff6ff','#6a6676']);R(g,c,x-rx+3+r()*(rx*2-10),y-20+r()*6,5,5);R(g,'#ffffff',x-rx+3+r()*(rx*2-10),y-19,1,1);}
  E(g,'#14131a',x-rx+8,y+7,6,6);E(g,'#8a8a96',x-rx+8,y+7,3,3);E(g,'#14131a',x+rx-8,y+7,6,6);E(g,'#8a8a96',x+rx-8,y+7,3,3);},light:[0,-14,44,'#ffcf4a',.12],flicker:false};
 P.bonecolumn={draw(g,o,B,r){const x=o.x,y=o.y,rx=Math.min(o.rx||16,20),bone=B.pal.bone||'#dcd8c2';sh(g,x,y+6,rx+3,6);E(g,shade(bone,-.45),x,y+5,rx,5);R(g,shade(bone,-.35),x-rx+2,y-46,rx*2-4,52);
  for(let j=0;j<7;j++){const yy=y-44+j*7;E(g,j%2?bone:shade(bone,-.12),x,yy+3,rx-3,3.5);R(g,shade(bone,-.4),x-2,yy,4,3);}
  E(g,bone,x,y-52,rx,7);R(g,bone,x-9,y-60,18,9);R(g,'#10181a',x-6,y-57,4,4);R(g,'#10181a',x+2,y-57,4,4);R(g,'#10181a',x-1,y-52,2,3);R(g,'#3ee0c8',x-5,y-56,2,2);R(g,'#3ee0c8',x+3,y-56,2,2);},light:[0,-56,36,'#3ee0c8',.14],flicker:false};
 P.coffin=P.starmoon={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||40,ry=o.ry||22,gold='#d8a838';sh(g,x,y+ry*.6,rx+4,ry*.9);
  R(g,'#07070d',x-rx,y-ry*.2,rx*2,ry*1.0);R(g,gold,x-rx,y-ry*.2,rx*2,1);R(g,'#3a3858',x-rx-2,y-ry*1.2,rx*2+4,ry*1.0);R(g,'#4a4870',x-rx-2,y-ry*1.2+3,rx*2+4,2);R(g,gold,x-rx-2,y-ry*1.2,rx*2+4,2);R(g,gold,x-rx-2,y-ry*.2-2,rx*2+4,2);R(g,'#3a3850',x-rx-2,y-ry*1.2+2,rx*2+4,1);
  R(g,gold,x-rx-2,y-ry*1.2,2,ry);R(g,gold,x+rx,y-ry*1.2,2,ry);
  const cx=x-rx*.35,cy=y-ry*.7;g.fillStyle=gold;g.beginPath();g.arc(cx,cy,7,Math.PI*.35,Math.PI*1.65);g.arc(cx+3,cy,5.5,Math.PI*1.6,Math.PI*.4,true);g.fill();
  const sx=x+rx*.4,sy=y-ry*.7;g.fillStyle='#35f0a0';g.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,rr=i%2?2.6:7;g.lineTo(sx+Math.cos(a)*rr,sy+Math.sin(a)*rr);}g.closePath();g.fill();R(g,'#d8ffe8',sx-1,sy-1,2,2);
  R(g,'#35f0a0',x-rx+4,y-ry*.35,rx*2-8,1);},light:[0,-8,64,'#35f0a0',.2],flicker:false};
 P.heart=P.crystalline_heart={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||56,ry=o.ry||34;sh(g,x,y+ry*.6,rx+6,ry*.9,.5);
  E(g,'#07070d',x,y+8,rx,ry);E(g,'#d8a838',x,y+2,rx,ry);E(g,'#1b1a25',x,y,rx-4,ry-4);E(g,'#d8a838',x,y,rx-12,ry-12);E(g,'#13121c',x,y-1,rx-15,ry-15);
  for(let a=0;a<tau;a+=tau/12){R(g,'#35f0a0',x+Math.cos(a)*(rx-8)-1,y+Math.sin(a)*(ry-8)-1,3,2);}
  const c='#35f0a0';g.fillStyle='#0a6a48';g.beginPath();g.moveTo(x,y-90);g.lineTo(x+22,y-52);g.lineTo(x+16,y-14);g.lineTo(x,y-4);g.lineTo(x-16,y-14);g.lineTo(x-22,y-52);g.closePath();g.fill();
  g.fillStyle=c;g.beginPath();g.moveTo(x,y-90);g.lineTo(x-22,y-52);g.lineTo(x-16,y-14);g.lineTo(x,y-4);g.lineTo(x,y-50);g.closePath();g.fill();
  g.fillStyle='#8dffcf';g.beginPath();g.moveTo(x,y-90);g.lineTo(x-8,y-56);g.lineTo(x,y-50);g.lineTo(x+8,y-56);g.closePath();g.globalAlpha=.8;g.fill();g.globalAlpha=1;
  R(g,'#e8fff4',x-12,y-64,2,22);R(g,'#d8a838',x-1,y-50,2,40,.0);g.strokeStyle='#d8ffe8';g.lineWidth=1;g.beginPath();g.moveTo(x-22,y-52);g.lineTo(x,y-50);g.lineTo(x+22,y-52);g.moveTo(x,y-50);g.lineTo(x,y-4);g.stroke();
  for(let i=0;i<10;i++)R(g,'#d8ffe8',x+(r()-.5)*40,y-80+r()*70,1,1);},light:[0,-50,150,'#35f0a0',.5]};
 P.trapplate={ground:true,draw(g,o,B,r){const x=o.x,y=o.y,s=o.s||18;R(g,'#10121c',x-s-2,y-s*.6-2,s*2+4,s*1.2+4);R(g,'#a07a3a',x-s,y-s*.6,s*2,s*1.2);R(g,'#c89a50',x-s,y-s*.6,s*2,2);R(g,'#5a3e1a',x-s,y+s*.6-2,s*2,2);
  g.strokeStyle='#5a3e1a';g.lineWidth=1;g.strokeRect(x-s+4,y-s*.6+4,s*2-8,s*1.2-8);for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]])R(g,'#e8c070',x+a*(s-6)-1,y+b*(s*.6-5)-1,2,2);R(g,'#7a1e1e',x-3,y-2,6,4);R(g,'#c83a3a',x-1,y-1,2,2);}};
 P.torchpost=Object.assign({},P.brazier,{draw(g,o,B,r){const x=o.x,y=o.y;sh(g,x,y+2,8,3);R(g,'#2a2a38',x-2,y-36,4,38);R(g,'#40445a',x-7,y-4,14,5);R(g,'#40445a',x-8,y-42,16,6);R(g,'#15151f',x-6,y-40,12,3);flame(g,x,y-42,1);},light:[0,-48,86,'#ff8a2b',.42]});
 P.ore=P.orepile={ground:true,draw(g,o,B,r){for(let i=0;i<10;i++){const c=pick(r,['#b46cff','#ffcf4a','#dff6ff','#6a6676','#3a3946']);R(g,c,o.x+(r()-.5)*28,o.y+(r()-.5)*10,3+((r()*4)|0),3+((r()*3)|0));}}};
 P.cistern={draw(g,o,B,r){const x=o.x,y=o.y,rx=o.rx||56,ry=o.ry||48,w=B.pal.water||'#134e4a';sh(g,x,y+ry*.2,rx+4,ry*.9);E(g,'#2a3a38',x,y+4,rx,ry);E(g,B.pal.top||'#4a6a5a',x,y-3,rx-3,ry-4);E(g,w,x,y-4,rx*.65,ry*.65);E(g,B.pal.water2||'#2a7a6a',x-4,y-6,rx*.3,ry*.2,.6);R(g,'#8fe8b8',x-rx*.3,y-8,rx*.3,1);}};
 P.altar=P.brazier_altar={draw(g,o,B,r){const x=o.x,y=o.y;sh(g,x,y+6,24,8);R(g,'#5a5648',x-20,y-8,40,16);R(g,'#8f8574',x-22,y-14,44,8);R(g,'#c8c0a8',x-22,y-14,44,1);R(g,'#ffd27a',x-12,y-20,4,6);R(g,'#ffd27a',x+8,y-20,4,6);R(g,'#ff9a30',x-12,y-23,4,3);R(g,'#ff9a30',x+8,y-23,4,3);},light:[0,-18,50,'#ff9a30',.22]};
 P.glowrune=P.rune={ground:true,draw(g,o,B,r){BiomeArt.ZONE.rune(g,{x:o.x,y:o.y,r:o.rx||34,color:o.color||'#9a5cff',points:o.points||5,squash:o.squash||.7},B,r);},light:[0,0,70,'#9a5cff',.2],tintable:true};
 P.tent=P.camptent={draw(g,o,B,r){const x=o.x,y=o.y;sh(g,x,y+8,28,8);g.fillStyle='#6a4a2a';g.beginPath();g.moveTo(x-28,y+8);g.lineTo(x,y-30);g.lineTo(x+28,y+8);g.fill();g.fillStyle='#8a6a3a';g.beginPath();g.moveTo(x-28,y+8);g.lineTo(x,y-30);g.lineTo(x,y+8);g.fill();R(g,'#0b0806',x-5,y-8,10,16);}};
 P.cart={draw(g,o,B,r){const x=o.x,y=o.y;sh(g,x,y+8,24,6);R(g,'#5a3e22',x-20,y-12,40,16);R(g,'#7a5a34',x-20,y-12,40,3);E(g,'#2a1a0c',x-12,y+6,7,7);E(g,'#6a4a2a',x-12,y+6,4,4);E(g,'#2a1a0c',x+12,y+6,7,7);E(g,'#6a4a2a',x+12,y+6,4,4);R(g,'#3a2614',x-34,y-4,16,3);for(let i=0;i<4;i++)R(g,pick(r,['#a63a3a','#d8a838','#4a7a3a']),x-16+i*9,y-17,7,6);}};
 P.drain={ground:true,draw(g,o,B,r){const x=o.x,y=o.y;E(g,'#07110e',x,y,13,6);E(g,'#3a4a44',x,y-1,11,5);for(let i=-8;i<=8;i+=4)R(g,'#07110e',x+i,y-5,1,9);E(g,'#2d6a5a',x,y+2,9,2,.7);}};
 P.sluice=P.gate={draw(g,o,B,r){const x=o.x,y=o.y,w=o.w||64;sh(g,x,y+4,w/2,3);R(g,'#2a3a34',x-w/2,y-30,w,34);R(g,'#07110e',x-w/2+4,y-26,w-8,26);for(let i=-w/2+8;i<w/2-4;i+=8)R(g,'#8a9a8a',x+i,y-26,2,26);R(g,'#6a7a6a',x-w/2,y-30,w,3);R(g,'#4f8a4a',x-w/2+4,y-4,w-8,4);E(g,'#2d6a5a',x,y+2,w/2-4,3,.8);}};
 P.runeflag=P.glyph=P.rune;
 P.wisp_urn=P.urn;
 P.signpost={draw(g,o,B,r){const x=o.x,y=o.y;sh(g,x,y+2,6,2);R(g,'#3a2614',x-1,y-30,3,32);R(g,'#7a5a34',x-1,y-30,10,6);R(g,'#7a5a34',x-12,y-22,12,6);R(g,'#2a1a0c',x-10,y-20,8,1);}};
})();
