'use strict';
const scene=(()=>{
 const screen=document.getElementById('screen'),c=screen.getContext('2d'),cover=document.getElementById('cover'),city=new Image();
 city.src="/assets/img/hive-ward.png";
 const pics=Art.pics,reduce=window.matchMedia('(prefers-reduced-motion:reduce)').matches;
 const defaultLanterns=[[139,84],[352,87],[842,84],[1153,96],[1333,84],[1460,181],[110,246],[295,344],[566,306],[1076,328],[1183,327],[1455,473],[84,490],[346,714],[507,716],[1134,724],[1441,694],[144,969],[577,983],[891,984],[1329,984]];
 let currentLevel=null,currentBossRef=null;
 const mapCache=new Map(),artCache=new Map();
 const imgCache=new Map();
 imgCache.set("/assets/img/hive-ward.png",city);

 let W,H,camX=0,camY=0,vignette,pxScale=1,coverX=0,coverY=0,coverW=0,coverH=0;
 const glowCache={};
 const round=Math.round;
 const draw=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(round(x),round(y),w,h);};
 const feetSprite=(img,m,x,y,flip=false)=>{
   if(!img)return;
   const w=round(img.width*m.scale),h=round(img.height*m.scale),fy=round(m.feet*m.scale);
   c.save();c.translate(round(x),round(y));if(flip)c.scale(-1,1);
   c.drawImage(img,-round(w/2),-fy,w,h);c.restore();
 };
 const sprite=(img,x,y,scale=1,flip=false)=>{
   if(!img)return;
   c.save();c.translate(round(x),round(y));if(flip)c.scale(-1,1);
   let w=round(img.width*scale),h=round(img.height*scale);
   c.drawImage(img,-round(w/2),-round(h/2),w,h);c.restore();
 };

 function hash2d(x,y){
   let n=Math.sin(x*127.1+y*311.7)*43758.5453;
   return n-Math.floor(n);
 }

 // Procedural 16-bit tiled map canvas for modular levels without a custom PNG backdrop
 function buildProceduralMap(lvl){
   if(mapCache.has(lvl.id))return mapCache.get(lvl.id);
   if(lvl.biome&&typeof BiomeArt!=='undefined'){const art=BiomeArt.build(lvl,Art.mk);if(art){artCache.set(lvl.id,art);mapCache.set(lvl.id,art.canvas);return art.canvas;}}
   const mw=(lvl.map&&lvl.map.width)||1536,mh=(lvl.map&&lvl.map.height)||1024;
   const th=lvl.theme||{};
   const off=Art.mk(mw,mh),g=off.getContext('2d');
   g.imageSmoothingEnabled=false;
   const bg=th.bgColor||'#090812';
   const fBase=th.floorBase||'#1e1a28';
   const fAlt=th.floorAlt||'#262134';
   const fAcc=th.floorAccent||'#14111c';
   const wTop=th.wallTop||'#3a334a';
   const wFace=th.wallFace||'#241f31';
   const wTrim=th.wallTrim||'#6b5d80';
   const style=th.style||'tombs';

   g.fillStyle=bg;g.fillRect(0,0,mw,mh);

   // Playable floor area tiled in crisp 32x32 16-bit stone/slate/sewer tiles
   const b=(lvl.map&&lvl.map.bounds)||[96,128,1440,896];
   const tile=32;
   for(let ty=b[1]-32;ty<b[3]+32;ty+=tile){
     for(let tx=b[0]-32;tx<b[2]+32;tx+=tile){
       const h=hash2d(tx,ty);
       g.fillStyle=((tx/tile+ty/tile)%2===0)?fBase:fAlt;
       g.fillRect(tx,ty,tile,tile);
       // Mortar border
       g.fillStyle=fAcc;
       g.fillRect(tx,ty,tile,2);
       g.fillRect(tx,ty,2,tile);
       // Subtle 16-bit texture pixels (cracks, grates, puddles, flagstones)
       if(h<.22){
         g.fillStyle=fAcc;
         g.fillRect(tx+6,ty+10,8,2);
         g.fillRect(tx+12,ty+12,2,6);
       }else if(style==='sewers'&&h>.78){
         g.fillStyle='#10383a';
         g.fillRect(tx+5,ty+5,tile-10,tile-10);
         g.fillStyle='#2a6a66';
         for(let k=8;k<tile-8;k+=5)g.fillRect(tx+k,ty+7,2,tile-14);
       }else if(style==='mortuary'&&h>.82){
         g.fillStyle='#3c424f';
         g.fillRect(tx+4,ty+4,tile-8,2);
       }else if(h>.86){
         g.fillStyle=wTrim;g.globalAlpha=.16;
         g.fillRect(tx+10,ty+14,6,3);
         g.globalAlpha=1;
       }
     }
   }

   // Outer perimeter walls around bounds
   const drawWall=(x1,y1,x2,y2)=>{
     const w=x2-x1,h=y2-y1;
     if(w<=0||h<=0)return;
     // Floor drop shadow
     g.fillStyle='#04050c';g.globalAlpha=.52;
     g.fillRect(x1+4,y2,w,10);
     g.fillRect(x2,y1+4,8,h+6);
     g.globalAlpha=1;
     // Wall base & face
     g.fillStyle=wFace;g.fillRect(x1,y1,w,h);
     const topH=Math.max(8,h-16);
     g.fillStyle=wTop;g.fillRect(x1,y1,w,topH);
     // Brick seams on top & face
     g.fillStyle=fAcc;
     for(let bx=x1;bx<x2;bx+=32)g.fillRect(bx,y1,2,h);
     for(let by=y1;by<y2;by+=24)g.fillRect(x1,by,w,2);
     // Top highlight trim & outer dark ink
     g.fillStyle=wTrim;
     g.fillRect(x1+2,y1+2,w-4,3);
     g.fillRect(x1+2,y1+topH-2,w-4,2);
     g.strokeStyle='#070812';g.lineWidth=3;
     g.strokeRect(x1+1,y1+1,w-2,h-2);
   };

   // Outer border frame
   drawWall(0,0,mw,b[1]);
   drawWall(0,b[3],mw,mh);
   drawWall(0,b[1],b[0],b[3]);
   drawWall(b[2],b[1],mw,b[3]);

   // Interior walls
   for(const w of (lvl.map&&lvl.map.walls)||[]){
     drawWall(w[0],w[1],w[2],w[3]);
   }

   // Circular obstacles (pillars, braziers, altars, cisterns)
   for(const ci of (lvl.map&&lvl.map.circles)||[]){
     g.save();
     g.fillStyle='#04050c';g.globalAlpha=.55;
     g.beginPath();g.ellipse(ci.x+3,ci.y+7,ci.rx+4,ci.ry+4,0,0,tau);g.fill();
     g.globalAlpha=1;
     g.fillStyle=wFace;
     g.beginPath();g.ellipse(ci.x,ci.y+4,ci.rx,ci.ry,0,0,tau);g.fill();
     g.fillStyle=wTop;
     g.beginPath();g.ellipse(ci.x,ci.y-3,ci.rx-3,ci.ry-4,0,0,tau);g.fill();
     g.strokeStyle=wTrim;g.lineWidth=3;
     g.beginPath();g.ellipse(ci.x,ci.y-3,ci.rx-5,ci.ry-6,0,0,tau);g.stroke();
     if(ci.kind==='brazier'){
       g.fillStyle='#d95b26';g.beginPath();g.ellipse(ci.x,ci.y-5,ci.rx*.45,ci.ry*.45,0,0,tau);g.fill();
       g.fillStyle='#ffd27a';g.beginPath();g.ellipse(ci.x,ci.y-6,ci.rx*.24,ci.ry*.24,0,0,tau);g.fill();
     }else if(ci.kind==='cistern'){
       g.fillStyle='#134e4a';g.beginPath();g.ellipse(ci.x,ci.y-4,ci.rx*.62,ci.ry*.62,0,0,tau);g.fill();
       g.fillStyle='#34d399';g.globalAlpha=.4;g.beginPath();g.ellipse(ci.x-4,ci.y-6,ci.rx*.25,ci.ry*.18,0,0,tau);g.fill();
     }else if(ci.kind==='altar'){
       g.fillStyle='#8f8574';g.fillRect(ci.x-16,ci.y-10,32,12);
       g.fillStyle='#ffd27a';g.fillRect(ci.x-12,ci.y-14,4,6);g.fillRect(ci.x+8,ci.y-14,4,6);
     }
     g.restore();
   }

   mapCache.set(lvl.id,off);
   return off;
 }

 function getBackdropSurface(lvl){
   const bd=lvl&&lvl.theme&&lvl.theme.backdrop;
   if(bd){
     let img=imgCache.get(bd);
     if(!img){img=new Image();img.src=bd;imgCache.set(bd,img);}
     return img.naturalWidth?img:null;
   }
   return lvl?buildProceduralMap(lvl):(city.naturalWidth?city:null);
 }

 function setLevel(lvl){
   currentLevel=lvl;
   if(lvl&&lvl.theme&&lvl.theme.backdrop){
     const bd=lvl.theme.backdrop;
     if(!imgCache.has(bd)){const img=new Image();img.src=bd;imgCache.set(bd,img);}
   }else if(lvl){
     buildProceduralMap(lvl);
   }
 }

 function isReady(lvl){
   const bd=lvl&&lvl.theme&&lvl.theme.backdrop;
   if(!bd)return true;
   const img=imgCache.get(bd)||city;
   return Boolean(img.complete&&img.naturalWidth);
 }

 function light(x,y,r,color,alpha){
   if(alpha<=0)return;
   let cache=glowCache[color];
   if(!cache){
     cache=glowCache[color]=Art.mk(128);let g=cache.getContext('2d'),gradient=g.createRadialGradient(64,64,0,64,64,64);
     gradient.addColorStop(0,color);gradient.addColorStop(.24,color+'98');gradient.addColorStop(.57,color+'34');gradient.addColorStop(1,color+'00');g.fillStyle=gradient;g.fillRect(0,0,128,128);
   }
   c.save();c.globalAlpha=alpha;c.globalCompositeOperation='lighter';c.drawImage(cache,round(x-r),round(y-r),r*2,r*2);c.restore();
 }
 function star(x,y,r,col='#ffe391'){
   r=Math.ceil(r);if(r<1)return;
   draw(x-r,y,r*2+1,1,col);draw(x,y-r,1,r*2+1,col);
   if(r>2){draw(x-1,y-1,3,3,'#fff5b2');draw(x,y,1,1,'#ffffff');}
 }
 let rain=Array.from({length:256},()=>[Math.random(),Math.random(),Math.random(),Math.random()]);
 function resize(title){
    const w=screen.clientWidth,h=screen.clientHeight;
    if(w<2||h<2)return;
    pxScale=title?Math.max(1.3,Math.min(3,w/615)):Math.min(w/352,h/315,Math.max(w/730,h/422));
    W=screen.width=Math.round(w/pxScale);H=screen.height=Math.round(h/pxScale);
    c.imageSmoothingEnabled=false;
    vignette=Art.mk(W,H);
    let vg=vignette.getContext('2d');vg.save();vg.scale(W,H);
    let grd=vg.createRadialGradient(.5,.5,.16,.5,.5,.69);grd.addColorStop(0,'#090c1c00');grd.addColorStop(.61,'#04082229');grd.addColorStop(1,'#0003129c');vg.fillStyle=grd;vg.fillRect(0,0,1,1);vg.restore();
    if(title){
      let r=cover.getBoundingClientRect(),pos=getComputedStyle(cover).objectPosition.split(' ').map(parseFloat);
      let scale=Math.max(r.width/1672,r.height/941);
      coverW=1672*scale/pxScale;coverH=941*scale/pxScale;
      coverX=r.left/pxScale+(r.width/pxScale-coverW)*pos[0]/100;
      coverY=r.top/pxScale+(r.height/pxScale-coverH)*pos[1]/100;
    }
 }
 function title(t){
    c.clearRect(0,0,W,H);if(reduce)return;
    const px=x=>coverX+x/1672*coverW,py=y=>coverY+y/941*coverH;
    const f=.25+.04*Math.cos(t*4)+.02*Math.sin(t*8);
    light(px(109),py(727),coverW*.1,'#ff8517',f);
    light(px(1182),py(608),coverW*.045,'#ff9e2d',f*.31);
    for(let i=0;i<69;i++){
      let [a,b,k,z]=rain[i],u=(b+t*(.055+k*.105))%1;
      let x=(a*1.09-.04+u*.06+.013*Math.sin(9*u+z*76))*W;
      let y=H*(1.02-u*(.32+.73*z));
      if(x>W*.13&&x<W*.52&&y<H*.8&&y>H*.19)continue;
      c.globalAlpha=Math.sin(Math.PI*u)*(.42+.55*Math.sin(t*(2+z)+b*52)**2);
      draw(x,y,k>.93?2:1,k>.75?2:1,k>.46?'#ff9a38':'#ffd47a');
    }
    c.globalAlpha=1;
    for(let [x,y,p] of [[1183,365,0],[1146,639,2.4],[1271,578,4.8],[1100,814,6.2],[1320,362,8]]){
      let b=(t+p)%9.9;if(b<.77)star(px(x),py(y),Math.sin(Math.PI*b/.77)*4);
    }
 }
 function shadow(x,y,w=19,h=6,a=.55){
   c.save();c.fillStyle='#030613';c.globalAlpha=a;
   c.beginPath();c.ellipse(round(x),round(y),w,h,0,0,tau);c.fill();c.restore();
 }
 function rainLayer(t,rainColor='#c6e2ff'){
   if(reduce)return;
   let count=Math.min(220,W*H/1920);
   for(let i=0;i<count;i++){
     let [a,b,k,z]=rain[i];
     let lifetime=(t*(.56+z*.48)+b)%1;
     let x=(a*W-lifetime*76-camX*.32+3*W)%W,y=(lifetime*H-camY*.32+H*3)%H;
     c.globalAlpha=.07+.19*k;
     draw(x,y,1,3+Math.floor(z*4),rainColor);draw(x-1,y+4,1,4,'#9bbce8');
     if(i<39){
       let u=(t*(1.42+z)+a)%1,rx=round(b*W),ry=round(z*H);
       if(u<.53&&!blocked(rx+camX,ry+camY,0)){
         let xx=Math.floor(u*11);
         c.globalAlpha=.38*(1-u/.53);
         draw(rx-xx,ry,2,1,'#bcd7ef');draw(rx+xx,ry,2,1,'#bcd7ef');
         if(xx>1){draw(rx-1,ry+1,4,1,'#bcd7ef');draw(rx-1,ry-1,4,1,'#bcd7ef');}
       }
     }
   }c.globalAlpha=1;
 }
 function text(str,x,y,size,color,bg=false){
    c.save();c.font=size+'px Hive,monospace';c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    let w=Math.ceil(c.measureText(str).width);
    x=round(limit(x,camX+w*.5+9,camX+W-w*.5-9));y=round(y);
    if(bg){draw(x-w/2-6,y-size*.64-1,w+12,round(size*1.31)+2,'#0a0a16ec');draw(x-w/2-4,y+size*.65,w+8,1,'#af8250');}
    c.strokeStyle='#0b0a16';c.lineWidth=3;c.strokeText(str,x,y);
    c.fillStyle=color;c.fillText(str,x,y);c.restore();
 }
 function wedge(x,y,a,half,r,internal,fill,stroke){
   c.beginPath();c.arc(x,y,r,a-half,a+half);c.arc(x,y,internal,a+half,a-half,true);c.closePath();
   c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.4;c.stroke();}
 }
 function forecast(e){
    if(e.wind<=0)return;
    const f=1-e.wind/e.cast;
    if(e.style==='ranged'){
      c.save();c.setLineDash([5,5]);c.strokeStyle='#ff844ac0';c.lineWidth=2;
      c.beginPath();c.moveTo(e.x,e.y-17);c.lineTo(e.x+Math.cos(e.angle)*220,e.y-17+Math.sin(e.angle)*220);c.stroke();c.restore();
    }else wedge(e.x,e.y,e.angle,e.style==='swarm'?1.15:1.45,57,3,'#d3232444','#ff816f');
    light(e.x,e.y-9,42,'#ff2915',.15+.18*f);
 }
 function slash(e){
    if(!e.atk)return;
    let f=1-e.atk/.275,a=e.attackAngle;
    let s=e.face,front=a+s*(-1.6+3.35*f);
    c.save();c.translate(round(e.x),round(e.y)-19);c.scale(1,.79);
    c.rotate(front);c.scale(1,s);
    let fade=Math.min(1,(1-f)*3);
    c.globalAlpha=fade;
    for(let i=0;i<6;i++)wedge(0,0,-.13-i*.265,.143,66-i*.4,44+3*i,'rgba(251,167,48,'+(.61-i*.09)+')');
    wedge(0,0,-.49,.55,67,62,'#ffe58d');
    wedge(0,0,-.43,.5,66,64,'#fffdf1');
    c.rotate(Math.PI/2);
    c.drawImage(pics.blade,-9,-62,18,59);
    c.restore();
 }
 // mod20: prone rendering — rotate the sprite ~90° onto its side on the floor plane (crisp, no smoothing).
 function proneSprite(img,m,x,y,flip){
    if(!img)return;
    const w=round(img.width*m.scale),h=round(img.height*m.scale),fy=round(m.feet*m.scale);
    c.save();
    c.imageSmoothingEnabled=false;
    c.globalAlpha*=.88;
    c.translate(round(x),round(y)-3);
    c.rotate(flip?-Math.PI/2:Math.PI/2);
    c.drawImage(img,-round(w/2),-fy+round(fy/2),w,h);
    c.restore();
 }
 function proneShadow(x,y,len){
    c.save();c.globalAlpha=.5;c.fillStyle='#05060c';
    c.beginPath();c.ellipse(round(x),round(y)+1,len,4,0,0,tau);c.fill();c.restore();
 }
 function proneCompanion(comp){
    const sx=round(comp.x),sy=round(comp.y);
    const img=pics[comp.def.sprite+'0']||pics.comp_kaedryn0,m=(Art.meta&&Art.meta[comp.def.sprite])||{scale:1.85,feet:img.height-2};
    proneShadow(sx,sy,Math.max(20,round(img.height*m.scale*.62)));
    proneSprite(img,m,sx,sy,comp.face<0);
 }
 function pronePlayer(p){
    const sx=round(p.x),sy=round(p.y);
    const img=pics.herofront00||pics.heroside00||pics.hero0;if(!img)return false;
    const sc=1.4,w=round(img.width*sc),h=round(img.height*sc);
    proneShadow(sx,sy,Math.max(22,round(h*.55)));
    c.save();c.imageSmoothingEnabled=false;c.globalAlpha*=.9;
    c.translate(sx,sy-round(w/2)+2);c.rotate(p.face<0?-Math.PI/2:Math.PI/2);
    if(p.face<0)c.scale(-1,1);
    c.drawImage(img,-round(w/2),-round(h/2),w,h);
    c.restore();
    return true;
 }
 function scrapSecUnit(u,t){
    const sx=round(u.x),sy=round(u.y);
    c.save();
    // scorched floor mark
    c.globalAlpha=.75;c.fillStyle='#0a0705';c.beginPath();c.ellipse(sx,sy+2,26,8,0,0,tau);c.fill();
    c.globalAlpha=.4;c.fillStyle='#3d2414';c.beginPath();c.ellipse(sx+2,sy+2,18,5,0,0,tau);c.fill();
    c.globalAlpha=1;
    const plate=(cx,cy,rot,w,h,base,hi)=>{
      c.save();c.translate(sx+cx,sy+cy);c.rotate(rot);
      draw(-w/2-1,-h/2-1,w+2,h+2,'#141b24');
      draw(-w/2,-h/2,w,h,base);draw(-w/2,-h/2,w,2,hi);
      draw(w/2-4,-h/2+3,2,2,'#0e141b');
      c.restore();
    };
    plate(-6,-4,-.42,20,9,'#5d7590','#a9c3da');
    plate(7,-2,.5,15,8,'#6a829c','#b6cde2');
    plate(0,-9,.15,12,6,'#526a84','#9db8d0');
    // detached mastiff head plate, tilted
    c.save();c.translate(sx+17,sy-6);c.rotate(.8);
    draw(-4,-4,8,8,'#141b24');draw(-3,-3,6,6,'#7d9ab6');draw(-3,-3,6,1,'#b6cde2');draw(-2,-2,1,1,'#1b2a36');draw(0,-1,2,2,'#1b2a36');
    c.restore();
    // detached limb
    c.save();c.translate(sx-18,sy-1);c.rotate(1.0);
    draw(-3,-7,6,14,'#141b24');draw(-2,-6,4,12,'#5a7390');draw(-1,-5,2,4,'#a9c3da');
    c.restore();
    // fallen gears / bolts
    draw(sx+11,sy+4,4,4,'#9aa4ad');draw(sx+12,sy+5,2,2,'#2b3138');
    draw(sx-10,sy+5,3,3,'#b3bcc4');draw(sx+3,sy+6,2,2,'#8a939c');
    // cracked dim core
    draw(sx-2,sy-5,5,3,'#2c6d74');draw(sx,sy-5,1,3,'#0e141b');
    // occasional crisp sparks
    const ph=Math.floor(t*10)%7;
    if(ph===0||ph===1){draw(sx+2,sy-15,2,2,'#9ffcff');draw(sx+5,sy-18,1,2,'#ffffff');draw(sx-2,sy-17,1,1,'#72f3ff');}
    if(ph===3){draw(sx-11,sy-11,2,1,'#ffd166');draw(sx-13,sy-14,1,2,'#ffe9a8');}
    if(ph===5){draw(sx+12,sy-15,2,2,'#ffbe7a');draw(sx+14,sy-18,1,1,'#ffffff');}
    c.restore();
 }
 function companionActor(comp,t){
    const sx=round(comp.x),sy=round(comp.y);
    const wasDown=Boolean(comp.downed);
    if(wasDown){proneCompanion(comp);return;}
    const frame=comp.moving?(Math.floor(comp.step)%2):0;
    const bob=reduce?0:round(Math.sin(t*3.5+comp.slotIdx*2)*.9);
    const img=pics[comp.def.sprite+frame]||pics.comp_kaedryn0,m=(Art.meta&&Art.meta[comp.def.sprite])||{scale:1.85,feet:img.height-2};
    const hh=img.height*m.scale;
    light(sx,sy-hh*.42,26,comp.def.color,comp.castFx>0?.42:.16);
    feetSprite(img,m,sx,sy+bob,comp.face<0);
    if(comp.id==='dargath'&&typeof JJArt!=='undefined'){
      JJArt.drawLance(c,comp,t,{light,star,sprite,draw,shadow,reduce,wedge});
    }
    if(comp.castFx>0)star(sx,sy-hh*.95,5*comp.castFx,comp.def.color);
    if(wasDown)c.restore();
 }
 function bossActor(e,t){
    if(e.kind==='rat_king'&&typeof JJArt!=='undefined'){
      JJArt.Tyrant.body(c,e,{light,star,sprite,draw,shadow,reduce,wedge});
      return;
    }
    const sx=round(e.x),sy=round(e.y),frame=e.moving?(Math.floor(e.step)%2):(Math.floor(t*2)%2);
    const img=pics[e.sprite+frame]||pics[e.sprite+'0'],m=(Art.meta&&Art.meta[e.sprite])||{scale:1.7,feet:(img?img.height-3:40)};
    if(!img)return;
    const hh=img.height*m.scale;
    shadow(sx,sy-1,e.r*1.15,e.r*.36,.6);
    let al=1;
    if(e.cloak)al=(e.reveal>0||e.flash>0||e.act)?.92:.4;
    const bob=reduce?0:round(Math.sin(t*2.4+e.seed)*1.6);
    c.save();c.globalAlpha=al*(e.flash>0&&e.flash<.1?.75:1);
    light(sx,sy-hh*.45,e.r*2.1,e.color,.2+(e.act?.12:0));
    feetSprite(img,m,sx,sy-(e.cloak?0:0)+bob,e.face<0);
    c.restore();
    if(e.inv>0){c.save();c.globalAlpha=.55;c.strokeStyle='#ffffff';c.lineWidth=2;c.setLineDash([6,5]);c.beginPath();c.ellipse(sx,sy-hh*.45,e.r*1.25,hh*.55,0,0,tau);c.stroke();c.restore();}
    if(e.flash>.064){light(sx,sy-hh*.45,e.r*1.7,'#fff0bb',.7);star(sx,sy-hh*.5,8);}
 }
 function hazards(list,t){
    for(const h of list){
      if(h.kind==='pool'){
        const f=Math.min(1,h.life/1.2),pulse=reduce?0:Math.sin(t*6+h.x)*.04;
        c.save();c.globalAlpha=(.34+pulse)*f;c.fillStyle=h.color||'#7af08a';
        c.beginPath();c.ellipse(round(h.x),round(h.y),h.r,h.r*.78,0,0,tau);c.fill();
        c.globalAlpha=.8*f;c.strokeStyle=h.color||'#7af08a';c.lineWidth=2;c.stroke();
        c.globalAlpha=.5*f;for(let i=0;i<4;i++){const a=t*1.2+i*1.57;draw(h.x+Math.cos(a)*h.r*.5,h.y+Math.sin(a)*h.r*.4-3,3,3,'#ffffff');}
        c.restore();continue;
      }
      const f=Math.max(0,Math.min(1,1-h.t/h.dur)),danger=h.kind!=='ring'||h.damages!==false;
      const col=danger?'#ff3b2f':(h.color||'#c9a0ff');
      c.save();
      if(h.kind==='ring'){
        const flick=reduce?1:(.8+.2*Math.sin(t*28));
        c.globalAlpha=(.12+.2*f)*flick;c.fillStyle=col;
        c.beginPath();c.ellipse(round(h.x),round(h.y),h.r,h.r*.8,0,0,tau);c.fill();
        c.globalAlpha=.9;c.strokeStyle=danger?'#ffb0a0':col;c.lineWidth=2;c.setLineDash(danger?[7,5]:[3,4]);
        c.beginPath();c.ellipse(round(h.x),round(h.y),h.r,h.r*.8,0,0,tau);c.stroke();c.setLineDash([]);
        c.globalAlpha=.85;c.strokeStyle=h.color||col;c.lineWidth=3;
        c.beginPath();c.ellipse(round(h.x),round(h.y),Math.max(2,h.r*f),Math.max(2,h.r*f*.8),0,0,tau);c.stroke();
        if(h.bolt&&f>.6)light(h.x,h.y-30,h.r*1.3,'#8ff3ff',.4);
      }else if(h.kind==='line'){
        c.translate(round(h.x),round(h.y));c.rotate(h.angle);
        c.globalAlpha=.13+.22*f;c.fillStyle='#ff3b2f';c.fillRect(0,-h.w/2,h.len,h.w);
        c.globalAlpha=.95;c.strokeStyle='#ffb0a0';c.lineWidth=2;c.setLineDash([8,6]);c.strokeRect(0,-h.w/2,h.len,h.w);c.setLineDash([]);
        c.globalAlpha=.8;c.fillStyle='#ffe0a0';c.fillRect(0,-h.w/2,h.len*f,2);c.fillRect(0,h.w/2-2,h.len*f,2);
      }else if(h.kind==='fan'){
        c.globalAlpha=.14+.2*f;c.fillStyle='#ff3b2f';
        c.beginPath();c.moveTo(h.x,h.y);c.arc(h.x,h.y,h.len,h.angle-h.spread/2-.08,h.angle+h.spread/2+.08);c.closePath();c.fill();
        c.globalAlpha=.9;c.strokeStyle='#ffb0a0';c.lineWidth=2;c.setLineDash([7,5]);c.stroke();
      }
      c.restore();
    }
 }
 function actor(e,t,player=false){
    if(e.isBoss){bossActor(e,t);return;}
    if(e.healer&&typeof JJArt!=='undefined'){
      JJArt.Tyrant.mender(c,e,currentBossRef,t,{light,star,sprite,draw,shadow,reduce,wedge});
      return;
    }
    const spr=player?'hero':(e.sprite||e.type);
    const style=player?'hero':(e.style||'melee');
    let sx=round(e.x),sy=round(e.y),step=e.moving?Math.floor(e.step)%4:0,act=e.atk>0;
    let bob=reduce?0:round(Math.sin(t*3+e.x*.01)*.75);
    c.save();
    if(player&&e.inv>0&&Math.floor(e.inv*12)%2===0)c.globalAlpha=.52;
    if(!player&&e.flash>0&&e.flash<.1)c.globalAlpha=.7;
    if(spr==='ooze'){
      const img=pics['ooze'+(Math.floor(t*4+e.id)%2)]||pics.ooze0;
      sprite(img,sx,sy-12+bob,1.85,e.face<0);
      light(sx,sy-10,28,'#34d399',.22);
    }else if(style==='swarm'){
      let locs=[[-16,-12],[10,-16],[21,-1],[-16,1],[2,-6],[1,5]];
      const n=e.hp===1?4:6;
      for(let i=0;i<n;i++){
        let a=e.seed+i+t*4,dx=round(locs[i][0]+3*Math.sin(a+i)),dy=round(locs[i][1]+3*Math.cos(2*a+i));
        shadow(sx+dx,sy+dy+2,10,3);
        const key=pics[spr+(Math.floor(7*t+i)%2)]?spr:'rat';
        sprite(pics[key+(Math.floor(7*t+i)%2)],sx+dx,sy+dy-4,1.14,e.face<0);
      }
      light(sx,sy-10,31,spr==='shadow'?'#5c3bc4':'#bc4fd9',.18);
    }else if(style==='ranged'){
      let y=sy-35+(reduce?0:round(4*Math.sin(t*5+e.id)));
      const key=pics[spr+'0']?spr:'imp';
      sprite(pics[key+(Math.floor(t*7+e.id)%4)],sx,y,1.54,e.face<0);
      light(sx,y,13,spr==='fiend'?'#7c3aed':'#ff2811',.31);
      if(e.wind>0)fire(sx+Math.cos(e.angle)*13,y+8,t);
    }else{
      let view=player?(!act&&Math.sin(e.angle)<-.65?'back':Math.abs(Math.cos(e.angle))>.62?'side':'front'):'front';
      const baseKey=pics[spr+view+step+Number(act)]?spr:(player?'hero':'tough');
      const anim=baseKey+view+step+Number(act),flip=e.face<0;
      let capY=sy-25+(e.moving?0:bob);
      if(player&&e.hp===0){
        c.translate(sx,sy-10);c.rotate(Math.PI*.5);sprite(pics[anim],0,0,1.25,flip);c.restore();return;
      }
      sprite(pics[anim],sx,capY,1.4,flip);
      if(!act||!player){
        c.save();
        const blade=player?pics.blade:pics.club;
        c.translate(sx+e.face*(player?11:13),capY+3);
        const swing=e.wind>0?-.55:act&&!player?1.83:player?(view==='back'?2.43:1.05):.52;
        c.rotate(swing*e.face+Math.sin(t*3)*.023);
        if(player)c.drawImage(blade,-6,-33,12,39);
        else c.drawImage(blade,-6,-25,12,30);
        c.restore();
      }
      if(player)slash(e);
    }
    if(!player&&e.slow>0)light(sx,sy-18,22,'#a46bff',.28);
    if(!player&&e.rift){light(sx,sy-22,54,'#c9a0ff',.35);light(sx,sy-22,34,'#ffe179',.3);}
    if(!player&&e.flash>.064){
      light(sx,sy-20,30,'#fff0bb',.8);star(sx,sy-19,7);
    }
    c.restore();
 }
 function enemyInfo(e,t){
    let x=round(e.x),y=round(e.y)-(e.style==='swarm'?36:e.style==='ranged'?65:58);
    if(e.wake||e.visible>0||e.wind>0){
      const size=pxScale<1.45?14:12;
      text(e.name,x,y-11,size,'#fff0cc');
      draw(x-19,y,38,6,'#120f1b');draw(x-18,y+1,36,4,'#46202b');
      draw(x-18,y+1,round(36*e.hp/e.max),4,'#bb2432');draw(x-18,y+1,round(36*e.hp/e.max),2,'#ff5748');
      if(e.wind>0){text('!',x,y-30,21,'#ffcd4c');draw(x-18,y+4,round(36*(1-e.wind/e.cast)),1,'#ffdd68');}
    }
 }
 function fire(x,y,t){
    light(x,y,27,'#ff5517',.7);
    const v=round(Math.sin(20*t)*1.8);
    draw(x-5,y-6,10,13,'#b02d29');draw(x-7,y-4,14,9,'#ed4e13');draw(x-4,y-8+v,8,13,'#ff7823');draw(x-3,y-3,6,7,'#ffe867');draw(x-1,y-6,3,9,'#fff2ad');
 }
 function friendlyBolt(s,t){
    const col=s.color||'#72f3ff';
    light(s.x,s.y-20,22,col,.65);
    draw(s.x-4,s.y-24,8,8,col);
    draw(s.x-2,s.y-22,4,4,'#ffffff');
 }
 function chest(b,t){
    let {x,y,opened}=b;
    sprite(opened?pics.opened:pics.box,x,y-(opened?15:13),1.67);
    if(!opened){
      light(x,y-14,28,'#ffba35',.12+.09*Math.sin(t*3));
      for(let i=0;i<3;i++){let v=((t*1.1+i*.68)%1.89);if(v<1)star(x+[15,-12,0][i],y-[24,19,33][i]-v*9,4*Math.sin(Math.PI*v));}
    }
 }

 // 16-bit glowing tavern doorway or campfire + tent entrance for in-map doors
 function doorSprite(d,t,combat){
   const x=round(d.x),y=round(d.y);
   const pulse=reduce?.6:.55+.25*Math.sin(t*3);
   c.save();
   c.fillStyle='#030613';c.globalAlpha=.5;c.beginPath();c.ellipse(x,y+4,34,10,0,0,tau);c.fill();c.globalAlpha=1;
   if(d.kind==='camp'){
     c.fillStyle='#1a120c';c.beginPath();c.moveTo(x-34,y+2);c.lineTo(x-12,y-46);c.lineTo(x+10,y+2);c.closePath();c.fill();
     c.fillStyle='#8a5a34';c.beginPath();c.moveTo(x-30,y);c.lineTo(x-12,y-42);c.lineTo(x+6,y);c.closePath();c.fill();
     c.fillStyle='#5a3820';c.beginPath();c.moveTo(x-12,y-42);c.lineTo(x+6,y);c.lineTo(x-4,y);c.closePath();c.fill();
     c.fillStyle='#2a1a10';c.beginPath();c.moveTo(x-17,y);c.lineTo(x-12,y-20);c.lineTo(x-7,y);c.closePath();c.fill();
     c.fillStyle='#4a4a52';for(let i=0;i<6;i++){const a=i*tau/6;c.fillRect(round(x+18+Math.cos(a)*11)-2,round(y-2+Math.sin(a)*5)-2,5,4);}
     const v=reduce?0:round(Math.sin(t*14)*1.6);
     c.fillStyle='#b02d29';c.fillRect(x+13,y-12,12,10);c.fillStyle='#ed4e13';c.fillRect(x+15,y-18+v,8,15);
     c.fillStyle='#ff9a2a';c.fillRect(x+17,y-22-v,4,16);c.fillStyle='#ffe867';c.fillRect(x+18,y-16,2,9);
     light(x+19,y-12,58,'#ff8a2a',.45*pulse+.2);
     light(x-12,y-20,40,'#ffb060',.18);
   }else{
     c.fillStyle='#0b0a12';c.fillRect(x-30,y-62,60,66);
     c.fillStyle='#5a4a3c';c.fillRect(x-28,y-58,56,60);
     c.fillStyle='#7a6652';c.fillRect(x-28,y-58,56,6);c.fillRect(x-28,y-58,6,60);c.fillRect(x+22,y-58,6,60);
     c.fillStyle='#2a1408';c.fillRect(x-18,y-46,36,48);
     const g=c.createLinearGradient(0,y-46,0,y+2);
     g.addColorStop(0,'#ffcf6a');g.addColorStop(1,'#c8621c');
     c.fillStyle=g;c.globalAlpha=.75+.2*pulse;c.fillRect(x-15,y-42,30,44);c.globalAlpha=1;
     c.fillStyle='#fff0b0';c.fillRect(x-4,y-30,8,30);
     c.fillStyle='#3a2414';c.fillRect(x-20,y-76,40,14);
     c.fillStyle='#c89a52';c.fillRect(x-18,y-74,36,10);
     c.fillStyle='#3a2414';c.fillRect(x-12,y-71,24,2);c.fillRect(x-8,y-68,16,2);
     c.fillStyle='#2a1a10';c.fillRect(x+30,y-66,2,10);
     c.fillStyle='#ffb347';c.fillRect(x+27,y-56,8,10);
     light(x,y-24,70,'#ffae42',.5*pulse+.2);
     light(x+31,y-51,26,'#ffb347',.4);
   }
   if(combat){c.globalAlpha=.35;c.fillStyle='#200810';if(d.kind==='camp')c.fillRect(x-36,y-48,74,52);else c.fillRect(x-30,y-78,64,82);c.globalAlpha=1;}
   c.restore();
 }

 function riftSprite(a,t){
   const x=round(a.x),y=round(a.y);
   const pulse=reduce?.6:.5+.3*Math.sin(t*6);
   if(a.kind==='treasure'){
     light(x,y-14,64,'#b48cff',.45*pulse+.2);
     light(x,y-14,40,'#ffe179',.35*pulse);
     c.save();
     // hovering planar reliquary: violet crystal coffer with gold bands, floating above a rift ring
     const fy=reduce?0:round(Math.sin(t*3)*3);
     c.save();c.globalAlpha=.6+.25*pulse;c.strokeStyle='#c9a0ff';c.lineWidth=2;
     c.beginPath();c.ellipse(x,y+4,30,10,0,0,tau);c.stroke();c.strokeStyle='#ffe179';
     c.beginPath();c.ellipse(x,y+4,20,7,0,0,tau);c.stroke();c.restore();
     const ry=y-12+fy;
     c.fillStyle='#160c28';c.fillRect(x-17,ry-24,34,28);
     c.fillStyle='#5b3a9e';c.fillRect(x-15,ry-22,30,24);
     c.fillStyle='#8a62d8';c.fillRect(x-15,ry-22,30,8);
     c.fillStyle='#ffe179';c.fillRect(x-15,ry-13,30,3);c.fillRect(x-2,ry-24,4,28);
     c.fillStyle='#ffffff';c.fillRect(x-3,ry-15,6,7);
     c.fillStyle='#d8b8ff';c.fillRect(x-11,ry-34,22,8);
     c.fillStyle='#ffffff';c.fillRect(x-3,ry-32,6,4);
     c.restore();
     for(let i=0;i<5;i++){const v=((t*1.3+i*.41)%1.7);if(v<1)star(x+[20,-18,4,-6,14][i],y-[30,26,44,36,40][i]-v*12,4*Math.sin(Math.PI*v),i%2?'#d8b8ff':'#ffe391');}
   }else{
     light(x,y-22,70,'#c9a0ff',.4*pulse+.15);
     light(x,y-22,46,'#ffe179',.3*pulse);
     c.save();c.globalAlpha=.55+.25*pulse;c.strokeStyle='#ffe179';c.lineWidth=2;
     c.beginPath();c.ellipse(x,y-4,26,9,0,0,tau);c.stroke();
     c.strokeStyle='#c9a0ff';c.beginPath();c.ellipse(x,y-4,34,12,0,0,tau);c.stroke();
     c.restore();
   }
 }

 function world(game,mobile,instant=false){
    const {p,t}=game;
    const lvl=game.level||currentLevel;
    const th=(lvl&&lvl.theme)||{};
    const mw=game.mapW||1536,mh=game.mapH||1024;
    let sx=reduce?0:rand(-game.shake,game.shake),sy=reduce?0:rand(-game.shake,game.shake);
    const tx=limit(p.x-W/2,0,mw-W),ty=limit(p.y-H*(mobile?(W>H?.49:.43):.493),Math.min(0,154-H*.277),mh-H+Math.max(0,H*.32-150));
    if(instant){camX=tx;camY=ty;}
    const follow=instant?1:.18;camX+=(tx-camX)*follow;camY+=(ty-camY)*follow;
    let x=round(camX+sx),y=round(camY+sy);
    c.save();c.translate(-x,-y);
    draw(x,y,W,H,th.bgColor||'#070a16');
    const surf=getBackdropSurface(lvl);
    if(surf){
      c.drawImage(surf,0,0);
      if(y<0||y+H>mh){
        c.save();c.scale(1,-1);c.globalAlpha=.39;
        if(y<0)c.drawImage(surf,0,0);
        if(y+H>mh)c.drawImage(surf,0,-mh*2);
        c.restore();
      }
    }
    draw(x,y,W,H,th.ambientTint||'#0d162c36');
    const art=lvl?artCache.get(lvl.id):null;
    if(art){BiomeArt.animate(c,art,t,x,y,W,H,reduce);BiomeArt.drawLights(art,t,x,y,W,H,light,reduce);}
    const lList=art?[]:(th.lanterns||defaultLanterns);
    const lCol1=th.lanternColor||'#ff861e';
    const lCol2=th.lanternSecondary||'#ff8328';
    for(let [a,b] of lList)if(a>x-110&&a<x+W+110&&b>y-110&&b<y+H+110){
      const f=reduce?.3:.29+Math.sin(t*4.2+a)*.047+Math.sin(t*8.8+b)*.022;
      light(a,b,69,lCol1,f);light(a,b+42,66,lCol2,f*.53);
    }
    light(p.x,p.y-15,86,'#e2edff',.095);
    const onScreen=u=>u.x>x-98&&u.x<x+W+98&&u.y>y-64&&u.y<y+H+115;
    currentBossRef=game.boss||null;
    const jjApi={light,star,sprite,draw,shadow,reduce,wedge};
    if(typeof JJArt!=='undefined'){
      if(game.brassDoor)JJArt.drawBrassDoor(c,game.brassDoor,t,game.brassDoor.glow||0,game.enteringBrassDoor,jjApi);
      for(const g of (game.gates||[]))JJArt.drawGate(c,g,t,jjApi);
      if(game.boss&&game.boss.kind==='rat_king'){
        JJArt.Tyrant.floor(c,game,game.boss,jjApi);
        if(game.boss.wellCenter)JJArt.drawOldWell(c,game.boss.wellCenter,t,jjApi,game.boss.rkMode==='charge'&&game.boss.aimAtWell);
      }else if(game.gates&&game.gates.length){
        JJArt.drawGuidance(c,game,jjApi);
      }
      if(game.dargathNpc&&!game.dargathNpc.joined&&onScreen(game.dargathNpc)){
        const dn=game.dargathNpc;
        c.save();c.beginPath();c.ellipse(round(dn.x),round(dn.y-1),17,5,0,0,tau);
        c.strokeStyle='#ffcf54cc';c.lineWidth=1.5;c.stroke();c.restore();
        const img=pics.comp_dargath0,m=(Art.meta&&Art.meta.comp_dargath)||{scale:1.85,feet:img?img.height-2:28};
        if(img)feetSprite(img,m,round(dn.x),round(dn.y),dn.face<0);
        JJArt.drawLance(c,dn,t,jjApi);
        JJArt.marker(c,dn.x,dn.y-64,t,'#ffdf76',jjApi);
      }
    }
    if(game.door)doorSprite(game.door,t,game.nearDoor&&game.inCombat&&game.inCombat());
    if(game.anomaly)riftSprite(game.anomaly,t);
    const mobs=game.enemies.filter(e=>(e.hp||(e.kind==='rat_king'&&e.rkMode==='death'))&&onScreen(e)&&!(game.isShrouded&&game.isShrouded(e.x,e.y))),chests=game.boxes.filter(b=>onScreen(b)&&(!b.hidden||b.revealed)&&!(game.isShrouded&&game.isShrouded(b.x,b.y)));
    const comps=(game.companions||[]).filter(onScreen);
    for(let e of mobs)if(!e.isBoss)forecast(e);
    if(game.hazards&&game.hazards.length)hazards(game.hazards,t);
    if(game.traps&&game.traps.length){
      for(const tr of game.traps){
        if(!onScreen(tr)||(!tr.spotted&&!tr.disarmed&&!tr.triggered)||(game.isShrouded&&game.isShrouded(tr.x,tr.y)))continue;
        c.save();
        const col=tr.disarmed?'#6ee7b7':(tr.triggered?'#6b7280':'#ff9e57');
        c.strokeStyle=col;c.lineWidth=2;
        c.strokeRect(round(tr.x-13),round(tr.y-9),26,18);
        c.globalAlpha=.22;c.fillStyle=col;c.fillRect(round(tr.x-12),round(tr.y-8),24,16);
        c.globalAlpha=.9;c.fillStyle=col;
        c.font='bold 9px monospace';c.textAlign='center';
        c.fillText(tr.disarmed?'✓':(tr.triggered?'×':'!'),round(tr.x),round(tr.y+3));
        c.restore();
      }
    }
    for(let d of game.supply)if(!d.used&&onScreen(d)&&!(game.isShrouded&&game.isShrouded(d.x,d.y))){
      shadow(d.x,d.y,15,4);light(d.x,d.y-10,32,'#66e6aa',.18);
      const cdef=(Levels.getManifest().consumables||{})[d.item||'bandage'],icon=pics[(cdef&&cdef.icon)||'wrap']||pics.wrap;
      if(cdef&&d.item!=='bandage')light(d.x,d.y-14,26,cdef.color||'#fff',.32);
      sprite(icon,d.x,d.y-14+Math.sin(t*3)*1.7,1.9);star(d.x+10,d.y-24,Math.max(0,Math.sin(t*4))*3,cdef&&cdef.color||'#fffba8');
    }
    for(let e of [...mobs,p,...comps,...chests])shadow(e.x,e.y-1,e.gold&&!e.hp&&!e.def?24:(e.def?14:19),e.def?5:7,e.style==='ranged'?.45:.56);
    const suList=game.secUnit&&onScreen(game.secUnit)?[game.secUnit]:[];
    for(let u of [...mobs,p,...comps,...suList,...chests].sort((a,b)=>a.y-b.y)){
      if('opened' in u){
        c.save();if(u.y>p.y&&dist(u,p)<32)c.globalAlpha=.52;chest(u,t);
        if(u.trapped&&u.trapSpotted&&!u.trapDisarmed&&!u.opened){
          c.globalAlpha=.95;c.fillStyle='#ff9e57';c.font='bold 10px monospace';c.textAlign='center';
          c.fillText('! TRAP [E]',round(u.x),round(u.y-34));
        }
        c.restore();
      }else if(u===game.secUnit){
        // Independent SecUnit (Battle Smith Steel Defender construct mastiff)
        if(u.offline){scrapSecUnit(u,t);}
        else{
        const sx=round(u.x),sy=round(u.y),bob=u.moving?Math.sin(u.step)*2:Math.sin(t*3)*1;
        shadow(sx,sy,15,5,.55);
        light(sx,sy-12,28,'#5ce1e6',u.fx>0?.5:.22);
        c.save();
        // mod27: dedicated steel-grey / glowing-blue Steel Defender mastiff sprite (faces right; mirrored when facing left)
        const suImg=pics['secunit'+(u.moving?(Math.floor(u.step)%2):0)];
        if(suImg){
          const m=Art.meta.secunit||{scale:1.55,feet:21};
          feetSprite(suImg,m,sx,sy+round(bob*.6),u.face<0);
        }else{
          draw(sx-10,sy-16+bob,20,12,'#36495e');
          draw(sx-8,sy-14+bob,16,8,'#6889a8');
          draw(sx-4,sy-12+bob,8,4,'#5ce1e6');
          draw(sx+(u.face>0?7:-13),sy-20+bob,6,7,'#52718f');
          draw(sx+(u.face>0?10:-12),sy-18+bob,2,2,'#9ffcff');
          draw(sx-9,sy-4,4,4,'#253342');draw(sx+5,sy-4,4,4,'#253342');
        }
        if(u.rendFx>0){
          c.strokeStyle='#72f3ff';c.lineWidth=3;
          c.beginPath();c.arc(sx,sy-10,22,u.rendAngle-.9,u.rendAngle+.9);c.stroke();
        }
        c.restore();
        }
      }else if(u.def)companionActor(u,t);
      else{
        c.save();
        if(u.sneaky&&!u.revealed)c.globalAlpha=.14;
        if(u===p&&p.downed&&pronePlayer(p)){}else actor(u,t,u===p);
        if(u.isNamed&&u.hp>0){
          c.globalAlpha=.95;
          c.fillStyle='#120d1acc';
          const lbl='★ '+u.name;
          c.font='bold 9px monospace';c.textAlign='center';
          const tw=c.measureText(lbl).width+10;
          c.fillRect(round(u.x-tw/2),round(u.y-64),round(tw),13);
          c.strokeStyle='#ffd166';c.lineWidth=1;
          c.strokeRect(round(u.x-tw/2),round(u.y-64),round(tw),13);
          c.fillStyle='#ffe89c';
          c.fillText(lbl,round(u.x),round(u.y-54));
        }
        c.restore();
      }
    }
    // mod19: Kaldreth downed ring, badge and death-save pips
    if(p.downed){
      c.save();
      const x=round(p.x),y=round(p.y),pulse=.55+.35*Math.sin(t*6);
      c.globalAlpha=.35*pulse+.25;c.strokeStyle='#ffb347';c.lineWidth=2;
      c.beginPath();c.ellipse(x,y-1,20,8,0,0,tau);c.stroke();
      c.globalAlpha=.25*pulse;c.strokeStyle='#ff5a5a';c.lineWidth=1;
      c.beginPath();c.ellipse(x,y-1,25,10,0,0,tau);c.stroke();
      c.globalAlpha=1;
      const txt='0 HP · DOWNED';
      c.font='bold 8px monospace';c.textAlign='center';
      const tw=Math.ceil(c.measureText(txt).width)+6,ty=y+13;
      c.fillStyle='#120a0ee0';c.fillRect(x-tw/2,ty,tw,10);
      c.strokeStyle='#ffb347';c.lineWidth=1;c.strokeRect(x-tw/2,ty,tw,10);
      c.globalAlpha=.75+.25*Math.sin(t*6);c.fillStyle='#ffd27a';c.fillText(txt,x,ty+8);c.globalAlpha=1;
      for(let i=0;i<3;i++){
        const px=x-10+i*8,py=ty+12;
        c.fillStyle=i<(p.dsS||0)?'#74ec9a':'#1a1a24';c.fillRect(px,py,3,3);
        c.fillStyle=i<(p.dsF||0)?'#ff5a5a':'#1a1a24';c.fillRect(px+3,py,3,3);
      }
      c.restore();
    }
    // mod17: companion / SecUnit mini HP bars, downed badges, death-save pips, field-revive progress
    if(game.compName){
      const bar=(u,label)=>{
        if(typeof u.hp!=='number'||typeof u.maxHp!=='number')return;
        const down=Boolean(u.downed||u.offline);
        const x=round(u.x),y=round(u.y);
        const w=26,h=4,bx=x-w/2,by=y-(u.isSec?30:50);
        c.save();
        if(down){
          const pulse=.55+.35*Math.sin(t*6);
          c.globalAlpha=.35*pulse+.2;c.strokeStyle=u.critical?'#ff4d4d':'#ffb347';c.lineWidth=2;
          c.beginPath();c.ellipse(x,y-1,u.isSec?24:28,u.isSec?8:9,0,0,tau);c.stroke();
          c.globalAlpha=1;
        }
        c.fillStyle='#07060ccc';c.fillRect(bx-1,by-1,w+2,h+2);
        const frac=Math.max(0,Math.min(1,u.hp/u.maxHp));
        c.fillStyle=down?'#5a1d22':frac>.5?'#6fe08a':frac>.25?'#ffd166':'#ff6b6b';
        c.fillRect(bx,by,Math.round(w*frac),h);
        if(u.temp>0&&!down){c.fillStyle='#ffe179';c.fillRect(bx,by,Math.min(w,3*u.temp),1);}
        if(u.flash>0){c.globalAlpha=.7;c.fillStyle='#ffffff';c.fillRect(bx,by,w,h);c.globalAlpha=1;}
        if(down){
          const txt=u.isSec?'SCRAP · 0 HP':u.critical?'CRITICAL':u.stabilized?'STABLE':'DOWNED';
          c.font='bold 8px monospace';c.textAlign='center';
          const tw=Math.ceil(c.measureText(txt).width)+6;
          const ty=y+(u.isSec?8:13); // mod20: below the prone body / scrap pile
          c.fillStyle='#120a0ee0';c.fillRect(x-tw/2,ty,tw,10);
          c.strokeStyle=u.critical?'#ff4d4d':'#ffb347';c.lineWidth=1;c.strokeRect(x-tw/2,ty,tw,10);
          c.globalAlpha=.75+.25*Math.sin(t*6);c.fillStyle=u.isSec?'#ffbe7a':'#ffd27a';
          c.fillText(txt,x,ty+8);c.globalAlpha=1;
          if(!u.isSec&&!u.stabilized&&!u.critical){
            for(let i=0;i<3;i++){
              const px=x-10+i*8,py=ty+12;
              c.fillStyle=i<(u.dsS||0)?'#74ec9a':'#1a1a24';c.fillRect(px,py,3,3);
              c.fillStyle=i<(u.dsF||0)?'#ff5a5a':'#1a1a24';c.fillRect(px+3,py,3,3);
            }
          }
          if(u.isSec&&Math.floor(t*8)%3===0){c.fillStyle='#ffe179';c.fillRect(x+12,y-18,2,2);c.fillStyle='#ffffff';c.fillRect(x-14,y-12,2,2);}
        }
        c.restore();
      };
      for(const comp of (game.companions||[]))if(onScreen(comp))bar(comp);
      if(game.secUnit&&onScreen(game.secUnit))bar(Object.assign(game.secUnit,{isSec:true}));
      const rc=game.reviveChannel;
      if(rc&&rc.target){
        const u=rc.target,k=Math.min(1,rc.t/(game.compHpCfg?game.compHpCfg().fieldChannel:1.5));
        c.save();c.strokeStyle='#96ffa5';c.lineWidth=3;
        c.beginPath();c.arc(round(u.x),round(u.y-30),14,-Math.PI/2,-Math.PI/2+tau*k);c.stroke();
        c.fillStyle='#d8ffe4';c.font='bold 8px monospace';c.textAlign='center';c.fillText('REVIVING',round(u.x),round(u.y-27));
        c.restore();
      }
    }
    // Solid walled-off sight-blocking dungeon doors & opaque fog-of-war room shrouds (mod25)
    if(game.sightDoors&&game.sightDoors.length){
      for(const sd of game.sightDoors){
        const alpha=sd.shroudAlpha!==undefined?sd.shroudAlpha:(sd.opened?0:1);
        if(alpha>0.01&&sd.room){
          const rx=round(sd.room.x),ry=round(sd.room.y),rw=round(sd.room.w),rh=round(sd.room.h);
          c.save();
          c.globalAlpha=alpha;
          // Fully opaque dark stone/shadow shroud covering the enclosed chamber
          c.fillStyle='#08080f';
          c.fillRect(rx,ry,rw,rh);
          // Subtle dark dungeon stone vignette & faint seam along inner walls
          c.strokeStyle='#1b1826';c.lineWidth=3;
          c.strokeRect(rx+1.5,ry+1.5,Math.max(1,rw-3),Math.max(1,rh-3));
          c.fillStyle='rgba(28,25,40,0.22)';
          for(let gy=ry+18;gy<ry+rh-12;gy+=28){
            c.fillRect(rx+6,gy,rw-12,1);
          }
          c.restore();
        }
        const cx=round(sd.x+sd.w/2),cy=round(sd.y+sd.h/2);
        if(onScreen({x:cx,y:cy},Math.max(sd.w,sd.h)+48)){
          c.save();
          const dx=round(sd.x),dy=round(sd.y),dw=round(sd.w),dh=round(sd.h);
          const near=game.nearSightDoor===sd;
          const horiz=sd.orientation==='horizontal';
          if(!sd.opened){
            if(near)light(cx,cy,36,'#ffd166',.28);
            if(horiz){
              // Stone side jamb pillars flush with left/right walls
              draw(dx,dy,6,dh,'#4c4654');
              draw(dx+dw-6,dy,6,dh,'#4c4654');
              draw(dx+1,dy+1,4,dh-2,'#342f3d');
              draw(dx+dw-5,dy+1,4,dh-2,'#342f3d');
              // Heavy timber & iron door slab spanning the doorway
              draw(dx+6,dy+2,dw-12,dh-4,'#4e3220');
              draw(dx+6,dy+2,dw-12,4,'#69452d');
              draw(dx+6,dy+dh-6,dw-12,4,'#311e13');
              // Vertical timber plank lines
              for(let px=dx+14;px<dx+dw-10;px+=8)draw(px,dy+4,1,dh-8,'#2c1b11');
              // Iron reinforcement bands & rivets
              draw(dx+6,dy+9,dw-12,3,'#231d29');
              draw(dx+6,dy+dh-12,dw-12,3,'#231d29');
              draw(dx+10,dy+10,2,2,'#6e687a');draw(dx+dw-12,dy+10,2,2,'#6e687a');
              // Brass ring handle on approach face
              draw(cx-3,dy+dh-16,6,5,near?'#ffe88a':'#c99c4a');
              draw(cx-1,dy+dh-15,2,3,'#3a2614');
            }else{
              // Vertical doorway: stone jamb caps flush with top/bottom walls
              draw(dx,dy,dw,6,'#4c4654');
              draw(dx,dy+dh-6,dw,6,'#4c4654');
              draw(dx+1,dy+1,dw-2,4,'#342f3d');
              draw(dx+1,dy+dh-5,dw-2,4,'#342f3d');
              // Heavy timber & iron door slab filling [dx..dx+dw, dy+6..dy+dh-6]
              draw(dx+4,dy+6,dw-8,dh-12,'#4e3220');
              draw(dx+4,dy+6,5,dh-12,'#69452d');
              draw(dx+dw-9,dy+6,5,dh-12,'#311e13');
              // Horizontal timber plank grooves
              for(let py=dy+14;py<dy+dh-10;py+=9)draw(dx+5,py,dw-10,1,'#2c1b11');
              // Iron straps & rivets
              draw(dx+4,dy+12,dw-8,3,'#231d29');
              draw(dx+4,dy+dh-15,dw-8,3,'#231d29');
              draw(dx+8,dy+13,2,2,'#6e687a');draw(dx+dw-10,dy+13,2,2,'#6e687a');
              // Brass ring handle on west (approach) face
              draw(dx+7,cy-3,5,6,near?'#ffe88a':'#c99c4a');
              draw(dx+8,cy-1,3,2,'#3a2614');
            }
          }else{
            // Open doorway: threshold stone + jambs + swung-open door leaf tucked against jamb
            if(horiz){
              draw(dx+6,dy+dh-5,dw-12,3,'#383340');
              draw(dx,dy,6,dh,'#4c4654');
              draw(dx+dw-6,dy,6,dh,'#4c4654');
              // Swung-open door leaf tucked into top-left side
              draw(dx+6,dy-14,6,20,'#4e3220');
              draw(dx+6,dy-8,6,3,'#231d29');
            }else{
              draw(dx+4,dy+6,4,dh-12,'#383340');
              draw(dx,dy,dw,6,'#4c4654');
              draw(dx,dy+dh-6,dw,6,'#4c4654');
              // Swung-open door leaf tucked cleanly against top-east jamb
              draw(dx+dw-4,dy+6,20,6,'#4e3220');
              draw(dx+dw+4,dy+6,3,6,'#231d29');
            }
          }
          c.restore();
        }
      }
    }
    // Kaldreth Riposte stance & status condition tint
    if(p.riposte>0){
      c.save();c.strokeStyle='#b48cff';c.lineWidth=2.5;
      c.beginPath();c.ellipse(round(p.x),round(p.y-20),22,28,0,0,tau);c.stroke();c.restore();
    }
    if(game.buffs){
      const b=game.buffs;
      if(b.might>0)light(p.x,p.y-22,40,'#ff8a3a',.28+(reduce?0:.08*Math.sin(t*9)));
      if(b.haste>0){light(p.x,p.y-20,34,'#4fd6ff',.26);if(p.moving&&!reduce)for(let i=1;i<=3;i++){c.save();c.globalAlpha=.16;draw(p.x-Math.cos(p.angle||0)*i*7-6,p.y-34,12,26,'#4fd6ff');c.restore();}}
      if(b.ward>0&&p.shield>0){
        c.save();c.globalAlpha=.5+(reduce?0:.18*Math.sin(t*6));c.strokeStyle='#e6b27a';c.lineWidth=3;
        c.beginPath();c.ellipse(round(p.x),round(p.y-20),20,27,0,0,tau);c.stroke();
        c.globalAlpha=.14;c.fillStyle='#d9a066';c.fill();c.restore();
      }
    }
    for(let w of (game.waves||[])){
      c.save();c.globalAlpha=Math.max(0,w.life/w.max);
      c.strokeStyle=w.color||'#ffe066';c.lineWidth=3;
      c.beginPath();c.arc(round(w.x),round(w.y),round(w.r),0,tau);c.stroke();
      c.restore();
    }
    for(let s of game.bolts)if(onScreen(s)){
      if(s.friendly){
        for(let i=1;i<=3;i++)light(s.x-s.vx*.02*i,s.y-20-s.vy*.02*i,9,s.color||'#72f3ff',.45-i*.1);
        friendlyBolt(s,t);
      }else{
        for(let i=1;i<=4;i++)light(s.x-s.vx*.027*i,s.y-20-s.vy*.027*i,11,'#ff480f',.58-i*.1);
        fire(s.x,s.y-20,t);
      }
    }
    for(let s of game.particles){c.globalAlpha=Math.min(1,2*s.life/s.max);draw(s.x,s.y,s.size,s.size,s.col);}
    c.restore();c.globalAlpha=1;
    if(th.rain!==false)rainLayer(t,th.rainColor||'#c6e2ff');
    if(art&&lvl.atmosphere)BiomeArt.particles(c,lvl,t,camX,camY,W,H,rain,(px,py,pw,ph,col)=>draw(px,py,pw,ph,col),light,reduce);
    c.drawImage(vignette,0,0);
    if(game.heat||game.flare||p.hp<=3){
      c.save();
      let u=game.heat?game.heat:game.flare?game.flare*.46:.105+.045*Math.sin(t*4);
      c.globalAlpha=reduce?.08:u;c.fillStyle=game.flare&&!game.heat?'#36e27c':'#ad1222';c.fillRect(0,0,W,H);c.restore();
    }
    c.save();c.translate(-x,-y);
    mobs.forEach(e=>{
      if(!e.isBoss){
        enemyInfo(e,t);
        if(e.gateId&&typeof JJArt!=='undefined'){
          const g=(game.gates||[]).find(x=>x.id===e.gateId);
          if((g&&!g.open)||(e.gateId===3&&game.brassDoor&&!game.brassDoor.open)){
            JJArt.marker(c,e.x,e.y-58,t,'#ffdf76',{light,star,sprite,draw,shadow,reduce,wedge});
          }
        }
      }
    });
    if(game.nearAnomaly&&game.anomaly)text(mobile?'Open reliquary':'E  Open reliquary',game.anomaly.x,game.anomaly.y-58,pxScale<1.48?16:13,'#e6ccff',true);
    else if(game.near&&(!game.target||!mobile))text(mobile?'Open chest':'E  Open chest',game.near.x,Math.min(game.near.y-51,p.y-68),pxScale<1.48?16:13,'#ffdc81',true);
    else if(game.nearBrassDoor&&game.brassDoor){
      text((mobile?'Tap: ':'E: ')+game.brassDoor.label,game.brassDoor.x,game.brassDoor.y-108,pxScale<1.48?16:13,'#96fff5',true);
    }
    else if(game.nearDoor&&game.door){
      const combat=game.inCombat();
      text(combat?'In combat - cannot enter':((mobile?'Tap Enter: ':'E: Enter ')+game.door.label),game.door.x,game.door.y-(game.door.kind==='camp'?62:90),pxScale<1.48?16:13,combat?'#ff9a8a':'#ffe0a0',true);
    }
    for(let v of game.words){
      c.globalAlpha=Math.min(1,v.life*4);text(v.msg,v.x,v.y,pxScale<1.45?17:14,v.color,true);
    }c.restore();
 }
 function chart(g){
   let a=document.getElementById('map'),m=a.getContext('2d');
   m.fillStyle='#11121e';m.fillRect(0,0,384,256);
   const surf=getBackdropSurface(g.level||currentLevel);
   if(surf){m.globalAlpha=.68;m.drawImage(surf,0,0,384,256);m.globalAlpha=1;}
   const pin=(e,col,sz=8)=>{
     let x=round(e.x/4)-sz/2,y=round(e.y/4)-sz/2;
     m.fillStyle='#0d0c17';m.fillRect(x-2,y-2,sz+4,sz+4);m.fillStyle=col;m.fillRect(x,y,sz,sz);
   };
   if(g.goldRoute&&g.goldRoute.length>1){
     m.save();m.strokeStyle='#ffcf54';m.lineWidth=2.2;m.setLineDash([5,4]);
     m.beginPath();g.goldRoute.forEach((pt,idx)=>{const rx=round(pt.x/4),ry=round(pt.y/4);if(idx===0)m.moveTo(rx,ry);else m.lineTo(rx,ry);});
     m.stroke();m.restore();
   }
   if(g.dargathNpc&&!g.dargathNpc.joined)pin(g.dargathNpc,'#6ef0ff',10);
   if(g.brassDoor)pin(g.brassDoor,g.brassDoor.open?'#5bffde':'#e8a84a',11);
   const sh=(o)=>Boolean(g.isShrouded&&g.isShrouded(o.x,o.y));
   if(g.sightDoors&&g.sightDoors.length){
     for(const sd of g.sightDoors){
       if(!sd.opened&&sd.room){
         m.fillStyle='#08080f';
         m.fillRect(round(sd.room.x/4),round(sd.room.y/4),round(sd.room.w/4),round(sd.room.h/4));
       }
       if(!sd.opened)pin({x:sd.x+sd.w/2,y:sd.y+sd.h/2},'#c99c4a',8);
     }
   }
   for(let e of g.enemies)if(e.hp&&!sh(e))pin(e,e.isBoss?'#ffd84a':e.healer?'#5eff9b':'#ff5156',e.isBoss?14:8);
   for(let b of g.boxes)if(!b.opened&&!sh(b)&&(!(b.hidden||b.optional)||b.revealed))pin(b,'#ffd254');
   for(let b of g.supply)if(!b.used&&!sh(b))pin(b,'#8ff3a5',6);
   for(let comp of (g.companions||[]))pin(comp,comp.def.color||'#b48cff',8);
   if(g.door){
     const dx=round(g.door.x/4),dy=round(g.door.y/4);
     m.fillStyle='#0d0c17';m.fillRect(dx-7,dy-7,14,14);
     m.fillStyle=g.door.kind==='camp'?'#ff9a3a':'#ffb347';m.fillRect(dx-5,dy-5,10,10);
     m.fillStyle='#fff4c8';m.fillRect(dx-2,dy-2,4,4);
   }
   if(g.anomaly){
     const ax=round(g.anomaly.x/4),ay=round(g.anomaly.y/4);
     m.fillStyle='#0d0c17';m.fillRect(ax-7,ay-7,14,14);
     m.fillStyle='#c9a0ff';m.fillRect(ax-5,ay-5,10,10);
     m.fillStyle='#ffe179';m.fillRect(ax-2,ay-2,4,4);
   }
   pin(g.p,'#71f7ff',12);m.fillStyle='#fff';m.fillRect(round(g.p.x/4)-3,round(g.p.y/4)-3,6,6);
 }
 function cursor(x,y,p){return Math.atan2(y/pxScale+camY-p.y+19,x/pxScale+camX-p.x);}
 return {resize,title,world,chart,cursor,city,setLevel,isReady};
})();
