'use strict';
/* BiomeArt: declarative, offscreen-cached 16-bit procedural terrain for Kaldreth maps 2-28.
   Level JSON fields it reads: biome, theme.wallStyle, map.walls (4th+ entries = [x1,y1,x2,y2,kind]),
   map.circles (kind), zones, props, atmosphere.  See docs/LEVEL_AUTHORING_GUIDE.md. */
const BiomeArt=(()=>{
 const tau=Math.PI*2,round=Math.round,Props={};
 const R=(g,c,x,y,w,h,a)=>{if(w<=0||h<=0)return;if(a!==undefined){g.save();g.globalAlpha=a;g.fillStyle=c;g.fillRect(round(x),round(y),round(w),round(h));g.restore();return;}g.fillStyle=c;g.fillRect(round(x),round(y),round(w),round(h));};
 const E=(g,c,x,y,rx,ry,a)=>{g.save();g.globalAlpha=a===undefined?1:a;g.fillStyle=c;g.beginPath();g.ellipse(round(x),round(y),Math.max(.5,rx),Math.max(.5,ry),0,0,tau);g.fill();g.restore();};
 const mkRng=(seed)=>{let s=(seed>>>0)||123456789;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};};
 const strSeed=(s)=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};
 const rgb=(h)=>{const n=parseInt(h.slice(1,7),16);return[n>>16,(n>>8)&255,n&255];};
 const hx=(r,g,b)=>'#'+((1<<24)+(Math.max(0,Math.min(255,round(r)))<<16)+(Math.max(0,Math.min(255,round(g)))<<8)+Math.max(0,Math.min(255,round(b)))).toString(16).slice(1);
 const shade=(h,a)=>{const[r,g,b]=rgb(h),f=a<0?0:255,p=Math.abs(a);return hx(r+(f-r)*p,g+(f-g)*p,b+(f-b)*p);};
 const mix=(a,b,t)=>{const x=rgb(a),y=rgb(b);return hx(x[0]+(y[0]-x[0])*t,x[1]+(y[1]-x[1])*t,x[2]+(y[2]-x[2])*t);};
 const pick=(r,a)=>a[Math.floor(r()*a.length)%a.length];
 const LIQUIDS={canal:1,pool:1,chasm:1,pit:1,rift:1};

 /* ------------------------------ biome palettes ------------------------------ */
 const BIOMES={
  hive:{ground:'cobble',wall:'tenement',tint:'#0a122a3a',pal:{cob:['#74737f','#6c6b77','#7d7c88','#65646f','#86858f','#6f6e79'],mortar:'#2b2a34',puddle:'#2a3a58',puddleHi:'#9fbbe0',roof:['#2c3142','#262a3a','#333849','#222534'],roofDark:'#0e0d14',plaster:'#6e5e4a',plasterDark:'#463a30',beam:'#1e150f',lit:'#ffc65a',trim:'#8a7056',ink:'#07070c',vine:true,road:'darkcobble'},atmos:{kind:'rain',color:'#9bbce8',count:150}},
  tombs:{ground:'flag',wall:'crypt',tint:'#140e0a44',pal:{flag:['#6a6256','#605a4e','#746b5c','#564f44'],mortar:'#22201a',moss:'#4a6a3a',top:'#7a7060',face:'#554c3e',dark:'#2a251d',trim:'#a39878',ink:'#0c0c10',road:'flag'},atmos:{kind:'dust',color:'#cfc8b0',count:70}},
  mortuary:{ground:'plates',wall:'iron_furnace',tint:'#14080a40',pal:{plate:['#2e313d','#282b37','#343846'],groove:'#14151c',rivet:'#5c6475',top:'#3d4151',face:'#252833',dark:'#12131a',glow:'#ff7a1c',copper:'#b06a3c',ash:'#74747e',trim:'#6a7288',ink:'#07070b',road:'plates'},atmos:{kind:'embers',color:'#ff9a3c',count:90,tint2:'#c8c8d0'}},
  ragpickers:{ground:'mud',wall:'shanty',tint:'#120c0640',pal:{mud:['#4c3b2a','#41321f','#574430','#3a2c1e'],rut:'#2a2017',plank:['#76562f','#654a29','#86633a'],iron:['#7e5c3a','#5d6e6c','#8e4c34','#6c6c64','#4f5a58'],canvas:'#b39d6c',dark:'#2a1e16',ink:'#0c0806',vine:true,road:'plank'},atmos:{kind:'soot',color:'#2a2623',count:80}},
  clerks:{ground:'marble',wall:'marble_civic',tint:'#ffe5a022',pal:{cream:['#d4c8ae','#cdbfa5'],rose:['#c9ae9f','#c2a596'],grout:'#a98c4c',vein:'#e6c97e',top:'#ebdfc4',face:'#d3c5a5',dark:'#8a7c5e',trim:'#d9ac40',cap:'#f2e9d0',glass:'#3c5a7c',ink:'#3a2e1c',road:'marble'},atmos:{kind:'motes',color:'#ffe6a0',count:60}},
  sewers:{ground:'brick',wall:'sewer_brick',tint:'#04201a50',pal:{brick:['#35544a','#2f4b42','#3b5d52','#2a4038'],mortar:'#12201b',moss:'#4e8048',water:'#1d4c4a',water2:'#2b7a6a',waterHi:'#7fe8c0',top:'#40604f',face:'#2b4439',dark:'#13231d',trim:'#7d9d6c',ink:'#07110e',road:'brick'},atmos:{kind:'bubbles',color:'#8fe8b8',count:70}},
  buried:{ground:'earth',wall:'sunken_tenement',tint:'#1a0c0440',pal:{earth:['#4b3b2d','#42342a','#554331','#3c2f25'],cob:['#5d5045','#4f433a','#665a4e'],mortar:'#231a14',roof:['#4f3a30','#44302a','#5a4234'],roofDark:'#22140f',plaster:'#5e5043',plasterDark:'#3d332b',beam:'#2a1c12',lit:'#ffb347',trim:'#7e6446',ink:'#0b0705',mound:true,road:'sunkcobble',top:'#5e4c3c',face:'#3b2f25',dark:'#1a130e',hi:'#81694f'},atmos:{kind:'sparks',color:'#ffb347',count:60}},
  githyanki:{ground:'steel',wall:'astral_steel',tint:'#140c3050',pal:{plate:['#4c4a69','#464463','#545172'],hi:'#9b97c4',lo:'#25233c',glow:'#9a5cff',cyan:'#4fe6ff',top:'#6c688f',face:'#3f3c5c',dark:'#1c1a2f',trim:'#bcb7ea',ink:'#08071a',road:'steel'},atmos:{kind:'astral',color:'#c59cff',count:80}},
  undersigil:{ground:'cave',wall:'cavern_rock',tint:'#041a2a50',pal:{rock:['#2c303d','#262a36','#343947','#212430'],moss:'#2f6c5c',glow:'#3ef0c8',violet:'#a45cff',top:'#4c5162',face:'#2b2e3a',dark:'#13141c',hi:'#6c7388',ink:'#07080d',road:'cave'},atmos:{kind:'spores',color:'#5ef2d0',count:80}},
  xorn:{ground:'basalt',wall:'crystal_mine',tint:'#1a100840',pal:{rock:['#2a2930','#302f38','#222128','#28262e'],top:'#403e4a',face:'#24222b',dark:'#100f14',hi:'#6a6676',timber:'#80582e',timberDark:'#4a321a',amethyst:'#b46cff',gold:'#ffcf4a',quartz:'#dff6ff',ink:'#060508',road:'cave'},atmos:{kind:'glints',color:'#e8d8ff',count:55}},
  bridge:{ground:'flag',wall:'parapet',tint:'#05061a58',outer:'void',pal:{flag:['#3e4458','#373d50','#474e64','#323849'],mortar:'#161a26',moss:'#3b5348',top:'#6e7494',face:'#454b66',dark:'#1a1d2c',trim:'#9097b8',rock:'#2a2d3c',ink:'#05060c',void:'#03040a',road:'flag'},atmos:{kind:'mist',color:'#9fb4d8',count:40}},
  deadnations:{ground:'bonemosaic',wall:'necropolis',tint:'#04202a50',pal:{flag:['#5e6b69','#566360','#6a7670','#4e5a58'],mortar:'#212a2a',bone:'#dcd8c2',teal:'#3ee0c8',top:'#7b8781',face:'#4d5a58',dark:'#1d2727',trim:'#b9c5b7',banner:'#2f6e6a',ink:'#060c0c',road:'flag'},atmos:{kind:'wisps',color:'#7fe8ff',count:55}},
  sanctum:{ground:'obsidian',wall:'obsidian_sanctum',tint:'#02161a50',pal:{obs:['#16151f','#1b1a25','#12111a'],gold:'#d8a838',goldDark:'#8a6820',emerald:'#35f0a0',top:'#2a2838',face:'#13121c',dark:'#07070d',trim:'#d8a838',ink:'#030308',road:'obsidian'},atmos:{kind:'emerald',color:'#6dffc0',count:70}}
 };

 /* JJ Map 1 style irregular cobblestones: varied sizes, chipped corners, per-stone tone,
    top-left rim light, bottom-right shade, dark ink seams, moss/grime in the joints. */
 function cobbles(g,X,Y,W,H,cols,mortar,r,sunken){
  R(g,mortar,X,Y,W,H);
  const hiK=sunken?-.06:0;
  // jittered staggered rows of rounded, irregular hand-laid stones (JJ Map 1 cobbles)
  let row=0;
  for(let y=Y-6;y<Y+H;y+=12+((r()*3)|0),row++){
   let x=X-24+((r()*20)|0);
   while(x<X+W){
    const w=13+((r()*11)|0),h=9+((r()*4)|0),jy=((r()*3)|0)-1;
    const c=shade(pick(r,cols),hiK+(r()-.5)*.16);
    const sx=x,sy=y+jy;
    // stone body with clipped corners (rounded cobble silhouette)
    const put=(px,py,pw,ph,col,al)=>{const x0=Math.max(X,px),y0=Math.max(Y,py),x1=Math.min(X+W,px+pw),y1=Math.min(Y+H,py+ph);if(x1>x0&&y1>y0)R(g,col,x0,y0,x1-x0,y1-y0,al);};
    put(sx+1,sy+2,w-2,h-3,c);
    put(sx+2,sy+1,w-4,1,c);
    put(sx+2,sy+h-1,w-4,1,c);
    // rim light top-left, shade bottom-right
    put(sx+3,sy+1,w-6,1,shade(c,.26));
    put(sx+1,sy+2,1,h-4,shade(c,.14));
    put(sx+2,sy+h-1,w-4,1,shade(c,-.32));
    put(sx+w-2,sy+3,1,h-5,shade(c,-.22));
    // ink seam under the stone
    put(sx+2,sy+h,w-4,1,shade(mortar,-.5),.8);
    const q=r();
    if(q<.3)put(sx+3+((r()*Math.max(1,w-8))|0),sy+3,2+((r()*3)|0),1,shade(c,.12));
    else if(q<.45)put(sx+4+((r()*Math.max(1,w-8))|0),sy+3,1,3,shade(c,-.2));
    else if(q<.55)put(sx+2,sy+2,2,1,shade(c,-.25));
    // occasional moss in the joint beside the stone
    if(r()<.16){const mx=sx+w-((r()*3)|0),my=sy+2+((r()*h)|0);put(mx,my,2,1,'#3f5a34',.8);if(r()<.5)put(mx+1,my+1,1,1,'#4a6a3a',.8);}
    x+=w+1;
   }
  }
  // moss clumps & grime
  for(let k=0;k<(W*H)/9000;k++){const mx=X+r()*W,my=Y+r()*H;for(let i=0;i<5+((r()*7)|0);i++)R(g,pick(r,['#3f5a34','#4a6a3a','#354d2c','#56743f']),mx+(r()-.5)*14,my+(r()-.5)*7,1+((r()*2)|0),1,.8);}
  for(let k=0;k<(W*H)/14000;k++)E(g,'#1a1822',X+r()*W,Y+r()*H,10+r()*26,5+r()*10,.16);
 }

 /* ------------------------------ ground painters ------------------------------ */
 function groundFill(g,B,P,r,mw,mh){
  const kind=B.ground,pal=B.pal;
  const W=mw,H=mh;
  if(kind==='cobble'||kind==='sunkcobble'){
   cobbles(g,0,0,W,H,pal.cob,pal.mortar,r,kind==='sunkcobble');
  }else if(kind==='flag'||kind==='bonemosaic'){
   R(g,pal.mortar,0,0,W,H);
   for(let y=0,row=0;y<H;y+=32,row++){let x=-((r()*30)|0);while(x<W){
    const w=40+((r()*34)|0),c=pick(r,pal.flag);
    R(g,c,x+1,y+1,w-1,31);R(g,shade(c,.14),x+1,y+1,w-1,1);R(g,shade(c,.14),x+1,y+1,1,31);R(g,shade(c,-.28),x+1,y+31,w-1,1);R(g,shade(c,-.2),x+w-1,y+1,1,31);
    for(let k=0;k<3;k++)if(r()<.5){R(g,shade(c,r()<.5?-.12:.08),x+4+((r()*(w-12))|0),y+4+((r()*22)|0),2+((r()*3)|0),1);}
    // mottled wear: small tone flecks, chipped corners, worn edge notches
    for(let k=0;k<5;k++){const q=r();R(g,shade(c,q<.4?.09:q<.8?-.1:-.2),x+3+((r()*(w-8))|0),y+3+((r()*25)|0),1+((r()*4)|0),1+((r()*2)|0),.8);}
    if(r()<.35){R(g,pal.mortar,x+1,y+1,2,1);R(g,pal.mortar,x+2,y+1,1,1);}
    if(r()<.3){R(g,pal.mortar,x+w-3,y+30,2,1);}
    if(r()<.25){const nx=x+6+((r()*(w-14))|0);R(g,shade(c,-.22),nx,y+29,3+((r()*4)|0),2);}
    if(r()<.18){E(g,shade(c,-.16),x+w*.5,y+16,w*.3,8,.25);}
    if(r()<.22){let cx=x+6+r()*(w-14),cy=y+3;g.fillStyle=pal.mortar;for(let k=0;k<12;k++){g.fillRect(round(cx),round(cy),1,2);cx+=(r()-.45)*3;cy+=2;}}
    if(pal.moss&&r()<.12){for(let k=0;k<9;k++)R(g,pal.moss,x+2+((r()*w*.5)|0),y+26+((r()*5)|0),2,1+((r()*2)|0));}
    if(kind==='bonemosaic'&&r()<.28){const bx=x+8+r()*(w-24),by=y+8+r()*14;R(g,pal.bone,bx,by,10,2);R(g,pal.bone,bx-1,by-1,2,4);R(g,pal.bone,bx+9,by-1,2,4);g.globalAlpha=.4;R(g,pal.mortar,bx+1,by+2,10,1);g.globalAlpha=1;}
    x+=w;}}
  }else if(kind==='plates'){
   R(g,pal.groove,0,0,W,H);
   for(let y=0;y<H;y+=64)for(let x=0;x<W;x+=64){
    const c=pick(r,pal.plate);R(g,c,x+2,y+2,60,60);R(g,shade(c,.14),x+2,y+2,60,2);R(g,shade(c,.1),x+2,y+2,2,60);R(g,shade(c,-.3),x+2,y+60,60,2);
    for(const[a,b]of[[6,6],[54,6],[6,54],[54,54]]){R(g,pal.rivet,x+a,y+b,3,3);R(g,pal.groove,x+a+1,y+b+2,3,1);}
    R(g,pal.groove,x+30,y+10,2,44);R(g,pal.groove,x+10,y+30,44,2);
    if(r()<.12){for(let k=0;k<5;k++)R(g,pal.groove,x+14+k*7,y+12,3,38);}
   }
  }else if(kind==='mud'){
   R(g,pal.mud[0],0,0,W,H);
   for(let y=0;y<H;y+=4)for(let x=0;x<W;x+=4){const q=r();if(q<.35)R(g,pick(r,pal.mud),x,y,4,4);else if(q>.93)R(g,shade(pal.mud[2],.15),x+1,y+1,2,2);}
   for(let k=0;k<34;k++){let y=r()*H,x=r()*W;g.fillStyle=pal.rut;for(let i=0;i<30;i++){g.fillRect(round(x),round(y),4,2);x+=4;y+=Math.sin(i*.6+k)*1.3;}}
   for(let k=0;k<170;k++){R(g,pick(r,['#6a5a46','#2e2418','#5a4a38']),r()*W,r()*H,2+((r()*3)|0),1+((r()*2)|0));}
  }else if(kind==='marble'){
   R(g,pal.grout,0,0,W,H);
   for(let y=0,j=0;y<H;y+=48,j++)for(let x=0,i=0;x<W;x+=48,i++){
    const c=pick(r,((i+j)%2)?pal.rose:pal.cream);R(g,c,x+1,y+1,46,46);R(g,shade(c,.3),x+1,y+1,46,1);R(g,shade(c,.2),x+1,y+1,1,46);R(g,shade(c,-.18),x+1,y+46,46,1);
    g.fillStyle=pal.vein;g.globalAlpha=.5;let vx=x+4+r()*30,vy=y+2;for(let k=0;k<22;k++){g.fillRect(round(vx),round(vy),1,2);vx+=(r()-.2)*2;vy+=2;}g.globalAlpha=1;
    if(r()<.4){g.fillStyle=shade(c,-.16);g.globalAlpha=.5;let vx2=x+2,vy2=y+10+r()*26;for(let k=0;k<20;k++){g.fillRect(round(vx2),round(vy2),2,1);vx2+=2;vy2+=(r()-.5)*1.6;}g.globalAlpha=1;}
   }
  }else if(kind==='brick'){
   R(g,pal.mortar,0,0,W,H);
   for(let y=0,row=0;y<H;y+=8,row++){const off=(row%2)*8;for(let x=-16+off;x<W;x+=16){const c=pick(r,pal.brick);R(g,c,x+1,y+1,15,7);R(g,shade(c,.15),x+1,y+1,15,1);if(r()<.08)R(g,pal.moss,x+2,y+3,6,3);else if(r()<.1)R(g,shade(c,.2),x+4,y+3,5,1);}}
  }else if(kind==='earth'||kind==='cave'||kind==='basalt'){
   const base=pal.earth||pal.rock;R(g,base[0],0,0,W,H);
   for(let k=0;k<(W*H)/420;k++){E(g,pick(r,base),r()*W,r()*H,6+r()*20,4+r()*12,.9);}
   for(let k=0;k<(W*H)/160;k++){R(g,pick(r,[shade(base[0],.18),shade(base[0],-.3),shade(base[1],.1)]),r()*W,r()*H,1+((r()*3)|0),1+((r()*2)|0));}
   if(kind==='cave'&&pal.moss)for(let k=0;k<46;k++){const cx=r()*W,cy=r()*H;for(let i=0;i<9;i++)E(g,pick(r,[pal.moss,shade(pal.moss,-.3)]),cx+(r()-.5)*44,cy+(r()-.5)*20,2+r()*4,1.5+r()*2.5,.4);for(let i=0;i<3;i++)R(g,pal.glow,cx+(r()-.5)*40,cy+(r()-.5)*16,1,1,.8);}
   if(kind==='basalt'){g.fillStyle='#0c0b10';for(let k=0;k<70;k++){let x=r()*W,y=r()*H;for(let i=0;i<10;i++){g.fillRect(round(x),round(y),2,1);x+=(r()-.5)*5;y+=(r()-.3)*4;}}}
  }else if(kind==='steel'){
   R(g,pal.lo,0,0,W,H);
   for(let y=0;y<H;y+=48)for(let x=0;x<W;x+=48){
    const c=pick(r,pal.plate);R(g,c,x+2,y+2,44,44);R(g,pal.hi,x+2,y+2,44,1);R(g,pal.hi,x+2,y+2,1,44);R(g,shade(c,-.35),x+2,y+45,44,1);R(g,shade(c,-.3),x+45,y+2,1,44);
    g.fillStyle=shade(c,.12);for(let i=0;i<8;i++)g.fillRect(x+6+i*2,y+6+i*2,2,2);
    if(r()<.25){R(g,pal.glow,x+8,y+22,32,1);g.globalAlpha=.25;R(g,pal.glow,x+8,y+21,32,3);g.globalAlpha=1;}
    R(g,shade(c,-.3),x+4,y+4,2,2);R(g,shade(c,-.3),x+42,y+42,2,2);
   }
  }else if(kind==='obsidian'){
   R(g,'#0a0910',0,0,W,H);
   for(let y=0;y<H;y+=32)for(let x=0;x<W;x+=32){
    const c=shade(pick(r,pal.obs),.12);R(g,c,x+1,y+1,31,31);R(g,shade(c,.3),x+1,y+1,31,1);R(g,shade(c,.18),x+1,y+1,1,31);R(g,shade(c,-.4),x+1,y+31,31,1);
    if(r()<.35){g.fillStyle=shade(c,.5);g.globalAlpha=.4;for(let i=0;i<10;i++)g.fillRect(x+4+i*2,y+26-i*2,2,1);g.globalAlpha=1;}
    if(r()<.04)R(g,pal.emerald,x+6+((r()*18)|0),y+6+((r()*18)|0),2,2,.8);
    if((x/32)%3===0)R(g,pal.goldDark,x,y,2,32);if((y/32)%3===0)R(g,pal.goldDark,x,y,32,2);
    if((x/32)%3===0&&(y/32)%3===0){g.fillStyle=pal.gold;g.beginPath();g.moveTo(x+1,y-5);g.lineTo(x+6,y+1);g.lineTo(x+1,y+7);g.lineTo(x-4,y+1);g.closePath();g.fill();R(g,'#fff2b0',x,y,2,2);}
   }
  }
 }

 /* ------------------------------ liquids & voids ------------------------------ */
 function liquid(g,w,kind,B,P,r,biomeId){
  const [x1,y1,x2,y2]=w,W=x2-x1,H=y2-y1,pal=B.pal;
  g.save();
  if(kind==='canal'||kind==='pool'){
   const c1=pal.water||'#1c3c4a',c2=pal.water2||'#2a6a6a',hi=pal.waterHi||'#6fd0c0';
   const rad=kind==='pool'?Math.min(26,H/2,W/2):0;
   g.beginPath();if(rad)g.roundRect(x1,y1,W,H,rad);else g.rect(x1,y1,W,H);g.clip();
   const gr=g.createLinearGradient(0,y1,0,y2);gr.addColorStop(0,c2);gr.addColorStop(1,c1);g.fillStyle=gr;g.fillRect(x1,y1,W,H);
   for(let k=0;k<(W*H)/260;k++){g.globalAlpha=.35;R(g,r()<.5?hi:c1,x1+r()*W,y1+r()*H,3+((r()*8)|0),1);}
   g.globalAlpha=.55;R(g,'#000',x1,y1,W,6);g.globalAlpha=.3;R(g,'#000',x1,y1+6,W,4);
   g.globalAlpha=1;
   if(kind==='canal'){for(let k=0;k<(W*H)/1900;k++)E(g,'#a8c060',x1+r()*W,y1+10+r()*(H-14),5+r()*8,2+r()*2,.4);}
   g.restore();g.save();
   // stone curb
   const curb=pal.top||'#566';R(g,curb,x1-2,y1-4,W+4,5);R(g,shade(curb,.25),x1-2,y1-4,W+4,1);R(g,shade(curb,-.4),x1-2,y1+1,W+4,1);
   R(g,shade(curb,-.15),x1-3,y1-4,2,H+9);R(g,shade(curb,-.15),x2+1,y1-4,2,H+9);
   R(g,shade(curb,-.1),x1-2,y2,W+4,4);R(g,shade(curb,.15),x1-2,y2,W+4,1);
  }else if(kind==='chasm'||kind==='rift'){
   g.beginPath();g.rect(x1,y1,W,H);g.clip();
   const rift=kind==='rift';
   const gr=g.createLinearGradient(0,y1,0,y2);
   if(rift){gr.addColorStop(0,'#1a0f3a');gr.addColorStop(.5,'#0b0620');gr.addColorStop(1,'#05030f');}
   else{gr.addColorStop(0,'#0c0e1c');gr.addColorStop(.35,'#06070f');gr.addColorStop(1,'#010103');}
   g.fillStyle=gr;g.fillRect(x1,y1,W,H);
   if(rift){for(let k=0;k<(W*H)/500;k++){const a=.3+r()*.7;g.globalAlpha=a;R(g,pick(r,['#ffffff','#c9a0ff','#7fe8ff','#ff9ae6']),x1+r()*W,y1+r()*H,1,1);}
    g.globalAlpha=.3;for(let k=0;k<5;k++)E(g,pick(r,['#5a2cb0','#2c6ab0','#8a2c9a']),x1+r()*W,y1+r()*H,40+r()*60,12+r()*24);g.globalAlpha=1;}
   else{for(let k=0;k<7;k++){g.globalAlpha=.25;E(g,'#1b2038',x1+r()*W,y1+r()*H,30+r()*70,8+r()*18);}g.globalAlpha=1;
    // far cliff ledges for depth
    for(let k=0;k<Math.floor(W/90);k++){const bx=x1+20+r()*(W-40),by=y1+H*.45+r()*H*.45;R(g,'#10121f',bx,by,18+r()*30,3);R(g,'#1a1d30',bx,by,18,1);}}
   // rock face dropping from north rim
   g.restore();g.save();
   const fc=pal.face||'#33384c',tc=pal.top||'#555a77';
   const fh=Math.min(22,H*.4);
   const gr2=g.createLinearGradient(0,y1,0,y1+fh);gr2.addColorStop(0,fc);gr2.addColorStop(1,fc+'00');g.fillStyle=gr2;g.fillRect(x1,y1,W,fh);
   R(g,shade(tc,.1),x1-2,y1-2,W+4,3);R(g,shade(tc,-.35),x1-2,y1+1,W+4,2);
   for(let x=x1+4;x<x2-4;x+=9+((r()*10)|0)){R(g,shade(fc,-.3),x,y1+3,2,5+((r()*(fh-6))|0));}
   R(g,shade(tc,-.1),x1-3,y1-2,3,H+4);R(g,shade(tc,-.1),x2,y1-2,3,H+4);R(g,shade(tc,.05),x1-3,y2-1,W+6,3);
  }else if(kind==='pit'){
   g.beginPath();g.rect(x1,y1,W,H);g.clip();
   const gr=g.createLinearGradient(0,y1,0,y2);gr.addColorStop(0,'#140a0c');gr.addColorStop(.6,'#5a1a0a');gr.addColorStop(1,'#e25a12');g.fillStyle=gr;g.fillRect(x1,y1,W,H);
   for(let k=0;k<(W*H)/200;k++){g.globalAlpha=.5;R(g,pick(r,['#ffb040','#ff6a1c','#3a1208']),x1+r()*W,y1+r()*H,2+((r()*5)|0),1);}g.globalAlpha=1;
   g.restore();g.save();
   R(g,'#454a5c',x1-4,y1-5,W+8,6);R(g,'#7a8298',x1-4,y1-5,W+8,1);R(g,'#1c1e28',x1-4,y1+1,W+8,2);R(g,'#2a2d3a',x1-4,y2,W+8,5);R(g,'#5a6076',x1-4,y2,W+8,1);
   R(g,'#2a2d3a',x1-5,y1-5,5,H+10);R(g,'#2a2d3a',x2,y1-5,5,H+10);
   for(let x=x1;x<x2;x+=14)R(g,'#14151c',x,y1+2,2,H-2);
  }
  g.restore();
 }


 /* chasm / astral rift: drawn from a cell mask so merged rects never show seams; rims only where land meets void */
 function voidMask(g,rects,kind,B,P,r,mw,mh){
  const C=8,cw=Math.ceil(mw/C),ch=Math.ceil(mh/C),rift=kind==='rift';
  const m=new Uint8Array(cw*ch);
  for(const q of rects){for(let cy=Math.floor(q[1]/C);cy<Math.ceil(q[3]/C);cy++)for(let cx=Math.floor(q[0]/C);cx<Math.ceil(q[2]/C);cx++)if(cx>=0&&cy>=0&&cx<cw&&cy<ch)m[cy*cw+cx]=1;}
  const d=new Uint8Array(cw*ch).fill(30);
  for(let i=0;i<m.length;i++)if(!m[i])d[i]=0;
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const i=y*cw+x;if(!m[i])continue;let v=d[i];if(x>0)v=Math.min(v,d[i-1]+1);if(y>0)v=Math.min(v,d[i-cw]+1);d[i]=v;}
  for(let y=ch-1;y>=0;y--)for(let x=cw-1;x>=0;x--){const i=y*cw+x;if(!m[i])continue;let v=d[i];if(x<cw-1)v=Math.min(v,d[i+1]+1);if(y<ch-1)v=Math.min(v,d[i+cw]+1);d[i]=v;}
  const near=rift?'#2a1858':'#161b30',far=rift?'#05030f':'#010206';
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const i=y*cw+x;if(!m[i])continue;g.fillStyle=mix(near,far,Math.min(1,d[i]/7));g.fillRect(x*C,y*C,C,C);}
  // soft clouds & stars for depth
  for(let k=0;k<(mw*mh)/16000;k++){const x=r()*mw,y=r()*mh,i=Math.floor(y/C)*cw+Math.floor(x/C);if(!m[i]||d[i]<3)continue;g.globalAlpha=.16;E(g,rift?pick(r,['#5a2cb0','#2c6ab0','#8a2c9a']):'#1b2038',x,y,30+r()*60,6+r()*14);}
  g.globalAlpha=1;
  for(let k=0;k<(mw*mh)/(rift?400:2600);k++){const x=Math.floor(r()*mw),y=Math.floor(r()*mh),i=Math.floor(y/C)*cw+Math.floor(x/C);if(!m[i]||d[i]<2)continue;if(rift){R(g,pick(r,['#ffffff','#c9a0ff','#7fe8ff','#ff9ae6']),x,y,1,1,.3+r()*.7);}else if(r()<.5){R(g,'#10121f',x,y,10+r()*26,2);R(g,'#1a1d30',x,y,10,1);}}
  const fc=P.face||'#33384c',tc=P.top||'#555a77',rim=shade(tc,.1);
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const i=y*cw+x;if(!m[i])continue;const px=x*C,py=y*C;
   const up=y>0&&!m[i-cw],dn=y<ch-1&&!m[i+cw],lf=x>0&&!m[i-1],rt=x<cw-1&&!m[i+1];
   if(up){const gr=g.createLinearGradient(0,py,0,py+22);gr.addColorStop(0,rift?'#3a3470':fc);gr.addColorStop(1,(rift?'#3a3470':fc)+'00');g.fillStyle=gr;g.fillRect(px,py,C,22);R(g,rim,px,py-3,C,3);R(g,shade(tc,-.4),px,py,C,2);if(((x*7+y)%3)===0)R(g,shade(fc,-.4),px+2,py+3,2,8+((x*13)%10));}
   if(dn){R(g,'#000',px,py+C-4,C,4,.55);R(g,shade(tc,.15),px,py+C,C,2);}
   if(lf){R(g,'#000',px,py,3,C,.5);R(g,rim,px-2,py,2,C);}
   if(rt){R(g,'#000',px+C-3,py,3,C,.5);R(g,rim,px+C,py,2,C);}
  }
 }

 /* ------------------------------ wall painters ------------------------------ */
 const F_OF={tenement:30,shanty:28,crypt:26,iron_furnace:28,marble_civic:34,sewer_brick:26,astral_steel:26,cavern_rock:26,crystal_mine:28,parapet:16,necropolis:28,obsidian_sanctum:30,sunken_tenement:28};
 function brickRows(g,x,y,w,h,bh,bw,cols,mortar,r,hl){
  R(g,mortar,x,y,w,h);
  for(let yy=0,row=0;yy<h;yy+=bh,row++){const off=(row%2)*(bw/2);for(let xx=-bw+off;xx<w;xx+=bw){const x0=Math.max(0,xx),x1=Math.min(w,xx+bw);if(x1-x0<2)continue;const c=pick(r,cols);R(g,c,x+x0+1,y+yy+1,x1-x0-1,Math.min(bh-1,h-yy-1));if(hl)R(g,shade(c,.14),x+x0+1,y+yy+1,x1-x0-1,1);}}
 }
 const WALL={};
 WALL.tenement=WALL.sunken_tenement={
  top(g,x,y,w,h,r,P,ctx){
   const slate=!P.mound; // hive: JJ's dark slate; buried village keeps its earthen roofs
   R(g,P.roofDark,x,y,w,h);
   for(let yy=0,row=0;yy<h;yy+=5,row++){const off=(row%2)*4;for(let xx=-8+off;xx<w;xx+=8){const c=pick(r,P.roof),x0=Math.max(0,xx),x1=Math.min(w,xx+8);if(x1-x0<2)continue;
    R(g,c,x+x0,y+yy,x1-x0-1,Math.min(4,h-yy));R(g,shade(c,slate?.26:.22),x+x0,y+yy,x1-x0-1,1);R(g,shade(c,-.4),x+x0,y+yy+Math.min(4,h-yy)-1,x1-x0-1,1);
    if(slate&&r()<.18)R(g,shade(c,.4),x+x0+1,y+yy+1,1,2);}}
   if(w>=h){R(g,shade(P.roof[0],slate?.34:.3),x,y+h*.45|0,w,2);R(g,P.roofDark,x,(y+h*.45|0)+2,w,2);
    if(slate)for(let xx=6;xx<w-4;xx+=22+((r()*14)|0)){R(g,P.roofDark,x+xx,y+(h*.45|0)-7,2,7);R(g,shade(P.roof[0],.3),x+xx-1,y+(h*.45|0)-8,3,2);} }
   else{R(g,shade(P.roof[0],slate?.34:.3),x+(w*.45|0),y,2,h);R(g,P.roofDark,x+(w*.45|0)+2,y,2,h);}
   if(w>70&&h>36&&r()<.65){const cx=x+10+r()*(w-34),cy=y+6+r()*(h-26);R(g,'#000',cx+3,cy+3,14,14,.5);R(g,slate?'#4a3a36':'#5a3a30',cx,cy,14,14);R(g,slate?'#6e564c':'#7a5040',cx,cy,14,2);R(g,'#1a1010',cx+3,cy+3,8,8);for(let k=0;k<3;k++)R(g,slate?'#5a4440':'#6a3a30',cx,cy+4*k+3,14,1);}
   R(g,P.roofDark,x,y+h-4,w,4);R(g,shade(P.trim,-.1),x,y+h-5,w,1);
   if(slate&&w>40){ // warm eave lanterns like JJ's street lamps
    for(let xx=18+((r()*20)|0);xx<w-14;xx+=70+((r()*40)|0)){const lx=x+xx,ly=y+h-3;R(g,'#0a0a10',lx-2,ly-3,6,7);R(g,'#ffb347',lx-1,ly-2,4,5);R(g,'#fff0b0',lx,ly-1,2,2);ctx.glows.push([lx+1,ly+4,52,'#ffb347',.22]);}
   }
  },
  face(g,x,y,w,h,r,P,ctx){
   R(g,P.plaster,x,y,w,h);for(let k=0;k<w*h/90;k++)R(g,pick(r,[P.plasterDark,shade(P.plaster,.1)]),x+r()*w,y+r()*h,2+((r()*5)|0),1+((r()*2)|0));
   R(g,P.plasterDark,x,y,w,4);
   const bays=Math.max(1,Math.round(w/52)),bw=w/bays;
   for(let i=0;i<=bays;i++)R(g,P.beam,x+Math.min(w-3,i*bw),y,3,h);
   R(g,P.beam,x,y+(h*.4|0),w,2);
   for(let i=0;i<bays;i++){const cx=x+i*bw+bw/2;
    if(h>=24&&r()<.14&&i>0){R(g,P.beam,cx-8,y+h-24,16,24);R(g,'#0b0806',cx-6,y+h-22,12,22);R(g,'#7a5a30',cx-6,y+h-22,12,2);continue;}
    const lit=r()<.45;R(g,P.beam,cx-8,y+7,16,15);R(g,lit?P.lit:'#141824',cx-6,y+9,12,11);
    if(lit){R(g,'#fff0b0',cx-5,y+10,4,5);g.globalAlpha=.5;R(g,'#ffae3a',cx-6,y+17,12,3);g.globalAlpha=1;ctx.glows.push([cx,y+16,40,'#ffb347',.14]);}
    R(g,P.beam,cx-1,y+9,2,11);R(g,P.beam,cx-6,y+14,12,1);R(g,shade(P.trim,-.2),cx-9,y+22,18,2);}
   R(g,shade(P.plasterDark,-.3),x,y+h-5,w,5);for(let xx=0;xx<w;xx+=9)R(g,shade(P.plasterDark,.1),x+xx,y+h-5,7,1);
   if(P.vine)vineBase(g,x,y+h,w,r);
   if(P.mound)mound(g,x,y+h,w,r);
  }
 };
 function vineBase(g,x,y,w,r){
  for(let xx=0;xx<w;xx+=5){if(r()<.45)continue;const hh=4+((r()*8)|0);let vx=x+xx,vy=y+3;for(let k=0;k<hh;k++){R(g,r()<.7?'#2d5a2a':'#3d7a36',vx,vy-k,2,1);vx+=(r()<.5?1:-1)*(r()<.4?1:0);}
   if(r()<.4)R(g,'#b03040',x+xx+1,y-hh+1,1,1);if(r()<.3)R(g,'#b03040',x+xx-1,y-2,1,1);}
 }
 function mound(g,x,y,w,r){
  for(let xx=-4;xx<w+4;xx+=7){E(g,pick(r,['#4b3b2d','#3a2c22','#5a4635']),x+xx+3,y,6+r()*5,4+r()*5,1);}
  for(let k=0;k<w/10;k++)R(g,pick(r,['#6a5a4a','#5a4a3c']),x+r()*w,y-3+r()*5,2+((r()*3)|0),2);
 }
 WALL.shanty={
  top(g,x,y,w,h,r,P){
   R(g,P.dark,x,y,w,h);
   for(let px=0;px<w;){const pw=Math.min(w-px,16+((r()*28)|0)),c=pick(r,P.iron);
    for(let xx=0;xx<pw;xx+=3){R(g,(xx/3|0)%2?shade(c,-.18):c,x+px+xx,y,Math.min(3,pw-xx),h);}
    if(r()<.3){R(g,P.canvas,x+px+2,y+3,pw-4,Math.min(h-6,10+((r()*14)|0)));R(g,shade(P.canvas,-.25),x+px+2,y+3,pw-4,1);for(let s=4;s<pw-4;s+=6)R(g,P.dark,x+px+s,y+5,1,2);}
    px+=pw;}
   R(g,'#000',x,y+h-5,w,5,.5);R(g,P.dark,x,y+h-4,w,4);
  },
  face(g,x,y,w,h,r,P,ctx){
   R(g,P.dark,x,y,w,h);
   for(let xx=0;xx<w;xx+=6){const c=pick(r,['#5e4630','#6c5236','#4a3624','#76603c']);R(g,c,x+xx,y+((r()*3)|0),5,h);R(g,shade(c,.15),x+xx,y,1,h);}
   for(let k=0;k<Math.max(1,w/70);k++){const px=x+10+r()*(w-34);R(g,pick(r,P.iron),px,y+5+r()*6,18,9);R(g,'#1a1210',px,y+14,18,1);}
   if(w>50&&r()<.7){const dx=x+8+r()*(w-26);R(g,'#0b0806',dx,y+h-20,12,20);R(g,'#3a2a1a',dx,y+h-20,12,2);}
   if(r()<.6){const lx=x+10+r()*(w-20);R(g,'#ffb347',lx,y+8,3,3);ctx.glows.push([lx+1,y+9,34,'#ffb347',.16]);}
   R(g,'#1a120c',x,y+h-4,w,4);
   if(P.vine)vineBase(g,x,y+h,w,r);
  }
 };
 WALL.crypt=WALL.necropolis={
  top(g,x,y,w,h,r,P){brickRows(g,x,y,w,h,12,30,[P.top,shade(P.top,-.1),shade(P.top,.08),shade(P.top,-.18)],P.dark,r,true);
   for(let k=0;k<w*h/900;k++){let cx=x+r()*w,cy=y+r()*h;g.fillStyle=P.dark;for(let i=0;i<8;i++){g.fillRect(round(cx),round(cy),1,2);cx+=(r()-.5)*2;cy+=2;}}
   if(P.moss)for(let k=0;k<w/18;k++)R(g,P.moss,x+r()*w,y+r()*h,3+((r()*4)|0),2);R(g,P.trim,x,y+h-3,w,2);R(g,shade(P.dark,-.2),x,y+h-1,w,1);},
  face(g,x,y,w,h,r,P,ctx){brickRows(g,x,y,w,h,9,20,[P.face,shade(P.face,-.12),shade(P.face,.07)],P.dark,r,true);
   R(g,P.trim,x,y,w,3);R(g,shade(P.trim,-.3),x,y+3,w,1);
   const bone=(P.bone||'#d8d2bc');
   for(let xx=14;xx<w-22;xx+=54){if(r()<.75&&h>=22){R(g,P.dark,xx+x,y+7,18,h-7);R(g,'#07070a',xx+x+2,y+9,14,h-9);E(g,'#07070a',xx+x+9,y+9,7,3);if(r()<.6){R(g,bone,xx+x+6,y+h-10,6,5);R(g,'#07070a',xx+x+7,y+h-9,1,1);R(g,'#07070a',xx+x+10,y+h-9,1,1);}}}
   if(P.moss)for(let k=0;k<w/7;k++)R(g,P.moss,x+r()*w,y+h-4-((r()*4)|0),2+((r()*3)|0),2+((r()*3)|0));
   if(P.banner&&w>60&&r()<.6){const bx=x+10+r()*(w-30);R(g,P.banner,bx,y+3,10,h-6);R(g,shade(P.banner,-.3),bx,y+h-8,10,2);R(g,P.dark,bx+4,y+h-4,2,2);R(g,shade(P.banner,.3),bx+4,y+8,2,6);R(g,P.dark,bx,y+3,10,1);}
   R(g,shade(P.dark,-.1),x,y+h-3,w,3);}
 };
 WALL.iron_furnace={
  top(g,x,y,w,h,r,P){R(g,P.dark,x,y,w,h);for(let xx=0;xx<w;xx+=40)for(let yy=0;yy<h;yy+=40){const ww=Math.min(38,w-xx),hh=Math.min(38,h-yy);R(g,P.top,x+xx+1,y+yy+1,ww,hh);R(g,shade(P.top,.15),x+xx+1,y+yy+1,ww,1);R(g,P.trim,x+xx+3,y+yy+3,2,2);if(ww>10)R(g,P.trim,x+xx+ww-3,y+yy+3,2,2);
    if(ww>=30&&hh>=30&&r()<.2){for(let k=0;k<4;k++){R(g,P.dark,x+xx+8,y+yy+8+k*6,22,3);R(g,P.glow,x+xx+9,y+yy+9+k*6,20,1);}}}
   R(g,P.copper,x,y+h-3,w,2);},
  face(g,x,y,w,h,r,P,ctx){R(g,P.face,x,y,w,h);R(g,P.dark,x,y,w,3);
   for(let xx=0;xx<w;xx+=32){R(g,shade(P.face,-.35),x+xx,y,1,h);R(g,P.trim,x+xx+3,y+5,2,2);R(g,P.trim,x+xx+3,y+h-7,2,2);}
   for(let xx=10;xx<w-26;xx+=64){R(g,P.dark,x+xx,y+8,26,h-16);for(let k=0;k<3;k++){R(g,P.glow,x+xx+2,y+10+k*5,22,2);}g.globalAlpha=.32;R(g,P.glow,x+xx-2,y+7,30,h-12);g.globalAlpha=1;ctx.glows.push([x+xx+13,y+h/2,50,P.glow,.3]);}
   R(g,P.copper,x,y+h-6,w,2);R(g,'#000',x,y+h-4,w,4,.4);}
 };
 WALL.marble_civic={
  top(g,x,y,w,h,r,P){R(g,P.top,x,y,w,h);for(let k=0;k<w*h/500;k++){let cx=x+r()*w,cy=y+r()*h;g.fillStyle=shade(P.top,-.14);for(let i=0;i<9;i++){g.fillRect(round(cx),round(cy),2,1);cx+=2;cy+=(r()-.5)*1.5;}}
   R(g,P.trim,x+2,y+2,w-4,2);R(g,P.trim,x+2,y+h-5,w-4,2);R(g,P.trim,x+2,y+2,2,h-4);R(g,P.trim,x+w-4,y+2,2,h-4);
   for(let xx=6;xx<w-6;xx+=6)R(g,P.dark,x+xx,y+h-3,3,2);
   if(w>90&&h>40){const cx=x+w/2,cy=y+h/2;E(g,P.trim,cx,cy,14,9);E(g,P.top,cx,cy,11,6);E(g,P.dark,cx,cy,3,2);}},
  face(g,x,y,w,h,r,P,ctx){R(g,P.face,x,y,w,h);R(g,P.cap,x,y,w,2);R(g,P.dark,x,y+h-3,w,3);
   const n=Math.max(1,Math.round(w/56)),bw=w/n;
   for(let i=0;i<=n;i++){const px=x+Math.min(w-8,Math.max(0,i*bw-4));R(g,P.cap,px-1,y+2,10,3);R(g,P.top,px,y+5,8,h-10);R(g,P.dark,px+2,y+5,1,h-10);R(g,P.dark,px+5,y+5,1,h-10);R(g,P.cap,px-1,y+h-6,10,3);}
   for(let i=0;i<n;i++){const cx=x+i*bw+bw/2;if(h>=26){E(g,P.trim,cx,y+13,8,8);R(g,P.trim,cx-8,y+13,16,h-18);R(g,P.glass,cx-6,y+13,12,h-20);E(g,P.glass,cx,y+13,6,6);R(g,'#8cb4de',cx-5,y+8,2,10);R(g,'#ffe49a',cx+1,y+17,3,3);}}
   R(g,P.trim,x,y+2,w,1);}
 };
 WALL.sewer_brick={
  top(g,x,y,w,h,r,P){brickRows(g,x,y,w,h,8,16,[P.top,shade(P.top,-.14),shade(P.top,.1)],P.dark,r,true);for(let k=0;k<w*h/500;k++)R(g,'#5f8f4a',x+r()*w,y+r()*h,3+((r()*5)|0),2);R(g,P.trim,x,y+h-2,w,2);},
  face(g,x,y,w,h,r,P,ctx){brickRows(g,x,y,w,h,8,16,[P.face,shade(P.face,-.14),shade(P.face,.08)],P.dark,r,true);R(g,P.trim,x,y,w,2);
   for(let xx=16;xx<w-30;xx+=72){if(r()<.6&&h>=22){E(g,P.dark,x+xx+11,y+h-1,11,h-6);R(g,'#05100c',x+xx+2,y+h-12,18,12);for(let b=0;b<4;b++)R(g,'#6a7a70',x+xx+4+b*4,y+8,1,h-8);E(g,'#2d6a5a',x+xx+11,y+h-2,9,2,.8);}}
   for(let k=0;k<w/9;k++){const sx=x+r()*w;R(g,'#4f8a4a',sx,y+3,1,5+((r()*(h-8))|0));}
   R(g,'#0a1612',x,y+h-3,w,3);}
 };
 WALL.astral_steel={
  top(g,x,y,w,h,r,P){R(g,P.dark,x,y,w,h);const pw=48;for(let xx=0;xx<w;xx+=pw)for(let yy=0;yy<h;yy+=pw){const ww=Math.min(pw-2,w-xx-1),hh=Math.min(pw-2,h-yy-1);if(ww<3||hh<3)continue;
    R(g,P.top,x+xx+1,y+yy+1,ww,hh);g.fillStyle=P.trim;g.fillRect(x+xx+1,y+yy+1,ww,1);g.fillRect(x+xx+1,y+yy+1,1,hh);g.fillStyle=shade(P.top,-.35);g.fillRect(x+xx+1,y+yy+hh,ww,1);g.fillRect(x+xx+ww,y+yy+1,1,hh);
    g.fillStyle=shade(P.top,-.18);for(let i=0;i<Math.min(ww,hh)-6;i+=3)g.fillRect(x+xx+4+i,y+yy+4+i,2,2);}
   if(w>30&&h>12){R(g,P.glow,x+4,y+(h>>1),w-8,1);g.globalAlpha=.3;R(g,P.glow,x+4,y+(h>>1)-1,w-8,3);g.globalAlpha=1;for(let xx=8;xx<w-8;xx+=12)R(g,P.cyan,x+xx,y+(h>>1)-2,2,5);}},
  face(g,x,y,w,h,r,P,ctx){R(g,P.face,x,y,w,h);R(g,P.trim,x,y,w,1);
   for(let xx=0;xx<w;xx+=24){g.fillStyle=shade(P.face,.18);g.beginPath();g.moveTo(x+xx,y+h-3);g.lineTo(x+xx+12,y+4);g.lineTo(x+xx+24,y+h-3);g.closePath();g.fill();g.fillStyle=shade(P.face,-.3);g.beginPath();g.moveTo(x+xx+12,y+4);g.lineTo(x+xx+24,y+h-3);g.lineTo(x+xx+12,y+h-3);g.closePath();g.fill();}
   R(g,P.dark,x,y+h-4,w,4);R(g,P.cyan,x,y+h-3,w,1);g.globalAlpha=.35;R(g,P.cyan,x,y+h-5,w,3);g.globalAlpha=1;ctx.glows.push([x+w/2,y+h,Math.min(90,w*.5+20),P.cyan,.1]);}
 };
 function rockPoly(g,x,y,w,h,r,jit,fill){
  const pts=[];const step=13;
  for(let xx=0;xx<=w;xx+=step)pts.push([x+Math.min(w,xx),y+(r()*jit)-(xx===0||xx>=w-step?0:0)]);
  for(let yy=step;yy<=h;yy+=step)pts.push([x+w-(r()*jit),y+Math.min(h,yy)]);
  for(let xx=w-step;xx>=0;xx-=step)pts.push([x+xx,y+h-(r()*jit*.6)]);
  for(let yy=h-step;yy>0;yy-=step)pts.push([x+(r()*jit),y+yy]);
  g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(round(pts[i][0]),round(pts[i][1]));g.closePath();g.fillStyle=fill;g.fill();return pts;
 }
 WALL.cavern_rock=WALL.crystal_mine={
  whole:true,
  draw(g,x,y,w,h,r,P,ctx,mine){
   const F=Math.min(26,h*.5);
   const pts=rockPoly(g,x,y,w,h,r,9,P.face);
   g.save();g.clip();
   // layered strata
   for(let yy=y+F*.5;yy<y+h;yy+=7+r()*6){g.globalAlpha=.55;R(g,shade(P.face,r()<.5?.1:-.2),x,yy,w,2);}
   g.globalAlpha=1;
   // lit top plateau
   const topH=Math.max(6,h-F);
   g.fillStyle=P.top;g.beginPath();g.rect(x,y,w,topH);g.fill();
   for(let k=0;k<w*topH/120;k++){R(g,pick(r,[P.hi,shade(P.top,-.2),shade(P.top,.1)]),x+r()*w,y+r()*topH,2+((r()*5)|0),1+((r()*2)|0));}
   for(let k=0;k<5+w*h/2500;k++){E(g,pick(r,[shade(P.top,.12),shade(P.top,-.15)]),x+r()*w,y+r()*h,6+r()*14,3+r()*6,.5);}
   R(g,'#000',x,y+topH,w,4,.4);
   // stalactite teeth along the face bottom
   g.fillStyle=P.dark;for(let xx=0;xx<w;xx+=8+r()*8){const th=3+r()*6;g.beginPath();g.moveTo(x+xx,y+h);g.lineTo(x+xx+4,y+h-th);g.lineTo(x+xx+8,y+h);g.fill();}
   g.restore();
   g.save();g.strokeStyle=P.ink;g.lineWidth=2;g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(round(pts[i][0]),round(pts[i][1]));g.closePath();g.stroke();g.strokeStyle=P.hi;g.lineWidth=1;g.beginPath();g.moveTo(pts[0][0]+1,pts[0][1]+2);for(let i=1;i<=Math.floor(w/13);i++)g.lineTo(round(pts[i][0]),round(pts[i][1])+2);g.stroke();g.restore();
   if(mine){
    for(let xx=18;xx<w-14;xx+=46+r()*30){R(g,P.timberDark,x+xx,y+topH,5,F-3);R(g,P.timber,x+xx,y+topH,3,F-3);R(g,P.timber,x+xx-8,y+topH-1,21,4);R(g,P.timberDark,x+xx-8,y+topH+3,21,1);if(r()<.35){R(g,'#ffb347',x+xx+10,y+topH+8,3,4);ctx.glows.push([x+xx+11,y+topH+9,46,'#ffb347',.2]);}}
    const cc=[P.amethyst,P.gold,P.quartz];
    for(let k=0;k<Math.max(1,w*h/11000);k++){const c=pick(r,cc),cx=x+14+r()*(w-28),cy=y+8+r()*(h-20);crystalShard(g,cx,cy+8,1.3+r()*.9,c);if(r()<.5)ctx.glows.push([cx,cy,34,c,.14]);}
   }else if(P.glow&&r()<.7){for(let k=0;k<Math.max(1,w/60);k++){const cx=x+8+r()*(w-16),cy=y+topH+5+r()*(F-10);R(g,P.moss,cx-3,cy,7,2);R(g,P.glow,cx-1,cy-1,3,1);ctx.glows.push([cx,cy,28,P.glow,.14]);}}
  }
 };
 function crystalShard(g,x,y,s,c){
  const sh=(dx,h,w)=>{g.fillStyle=shade(c,-.25);g.beginPath();g.moveTo(x+dx-w*s,y);g.lineTo(x+dx,y-h*s);g.lineTo(x+dx+w*s,y);g.closePath();g.fill();g.fillStyle=c;g.beginPath();g.moveTo(x+dx-w*s,y);g.lineTo(x+dx,y-h*s);g.lineTo(x+dx,y);g.closePath();g.fill();g.fillStyle=shade(c,.5);g.fillRect(round(x+dx-1),round(y-h*s+3),1,Math.max(1,round(h*s*.4)));};
  sh(-5,10,3);sh(4,13,3);sh(0,18,4);
 }
 WALL.parapet={
  top(g,x,y,w,h,r,P){R(g,P.top,x,y,w,h);R(g,shade(P.top,.2),x,y,w,1);
   for(let xx=0;xx<w;xx+=36){R(g,P.dark,x+xx,y,1,h);}for(let yy=0;yy<h;yy+=14)R(g,P.dark,x,y+yy,w,1);},
  face(g,x,y,w,h,r,P){brickRows(g,x,y,w,h,8,20,[P.face,shade(P.face,-.12),shade(P.face,.08)],P.dark,r,true);R(g,P.trim,x,y,w,1);
   if(w>=h*2)for(let xx=2;xx<w-8;xx+=14)R(g,shade(P.top,.15),x+xx,y-5,8,5);}
 };
 WALL.obsidian_sanctum={
  top(g,x,y,w,h,r,P){R(g,P.top,x,y,w,h);g.fillStyle='#ffffff';g.globalAlpha=.08;for(let k=0;k<w*h/260;k++){const cx=x+r()*w,cy=y+r()*h;for(let i=0;i<6;i++)g.fillRect(round(cx+i),round(cy-i),1,1);}g.globalAlpha=1;
   R(g,P.gold,x+3,y+3,w-6,1);R(g,P.gold,x+3,y+h-4,w-6,1);R(g,P.gold,x+3,y+3,1,h-6);R(g,P.gold,x+w-4,y+3,1,h-6);
   for(let xx=8;xx<w-10;xx+=10){R(g,P.goldDark,x+xx,y+6,4,1);R(g,P.goldDark,x+xx+2,y+7,1,3);}
   if(w>60&&h>30){const cx=x+w/2,cy=y+h/2;g.fillStyle=P.emerald;g.beginPath();g.moveTo(cx,cy-9);g.lineTo(cx+6,cy);g.lineTo(cx,cy+9);g.lineTo(cx-6,cy);g.closePath();g.fill();R(g,'#d8ffe8',cx-1,cy-4,2,5);ctx_glow(g,cx,cy);}},
  face(g,x,y,w,h,r,P,ctx){R(g,P.face,x,y,w,h);R(g,P.gold,x,y,w,2);R(g,P.goldDark,x,y+2,w,1);R(g,P.gold,x,y+h-5,w,2);
   for(let xx=10;xx<w-10;xx+=40){g.fillStyle=P.emerald;g.beginPath();g.moveTo(x+xx,y+8);g.lineTo(x+xx+5,y+h/2);g.lineTo(x+xx,y+h-9);g.lineTo(x+xx-5,y+h/2);g.closePath();g.fill();R(g,'#d8ffe8',x+xx-1,y+h/2-4,2,5);R(g,P.gold,x+xx-6,y+h/2-1,12,1);ctx.glows.push([x+xx,y+h/2,36,P.emerald,.2]);}
   R(g,'#000',x,y+h-3,w,3,.5);}
 };
 function ctx_glow(){}
 WALL.low_default=WALL.parapet;

 /* kind-specific obstacles drawn from walls */
 function drawJunk(g,x1,y1,x2,y2,r,P){
  const W=x2-x1,H=y2-y1;E(g,'#000',x1+W/2+3,y2-2,W/2+6,Math.min(14,H/3),.5);
  const items=[];for(let k=0;k<Math.max(6,W*H/420);k++)items.push([x1+8+r()*(W-16),y1+10+r()*(H-14),r()]);
  items.sort((a,b)=>a[1]-b[1]);
  for(const[x,y,q]of items){
   if(q<.25){E(g,'#5a3e22',x,y,9,10);R(g,'#7a5a34',x-8,y-7,16,13);R(g,'#2a1a0c',x-8,y-3,16,1);R(g,'#2a1a0c',x-8,y+3,16,1);E(g,'#3a2614',x,y-8,8,3);}
   else if(q<.45){R(g,pick(r,P.iron),x-10,y-6,20,10);R(g,'#1a1410',x-10,y+4,20,1);for(let i=0;i<20;i+=3)R(g,'#00000030',x-10+i,y-6,1,10);}
   else if(q<.62){g.save();g.translate(x,y);g.rotate((r()-.5)*1.2);R(g,P.plank[1],-14,-2,28,4);R(g,P.plank[2],-14,-2,28,1);R(g,'#2a1a0c',-12,0,1,1);g.restore();}
   else if(q<.78){R(g,pick(r,['#6a5a40','#7a6a4a']),x-9,y-8,18,15);R(g,'#2a2014',x-9,y-8,18,1);R(g,'#2a2014',x-9,y-8,1,15);R(g,'#2a2014',x-9,y+6,18,1);R(g,'#4a3a26',x-8,y-7,16,1);}
   else if(q<.9){g.strokeStyle='#8a8a90';g.lineWidth=2;g.beginPath();g.ellipse(x,y-2,7,7,0,0,tau);g.stroke();g.strokeStyle='#40404a';g.beginPath();g.moveTo(x-7,y-2);g.lineTo(x+7,y-2);g.moveTo(x,y-9);g.lineTo(x,y+5);g.stroke();}
   else{R(g,P.canvas,x-8,y-9,16,12);R(g,shade(P.canvas,-.3),x-8,y+2,16,1);R(g,'#2a1e16',x-1,y-5,2,2);}
  }
 }
 function drawVineWall(g,x1,y1,x2,y2,r){
  const W=x2-x1,H=y2-y1;E(g,'#000',x1+W/2,y2,W/2+4,5,.4);
  R(g,'#1c2e1a',x1,y1+4,W,H-4);
  for(let k=0;k<(W*H)/38;k++){const x=x1+r()*W,y=y1+4+r()*(H-4);g.fillStyle=pick(r,['#2d5a2a','#3d7a36','#244a24','#1a3418']);g.fillRect(round(x),round(y),2+((r()*4)|0),1);if(r()<.12)R(g,'#c23a48',x,y-1,1,1);}
  for(let k=0;k<W/10;k++){E(g,'#2d5a2a',x1+r()*W,y1+6+r()*(H-8),5+r()*5,3+r()*3,.9);}
  for(let k=0;k<W*H/180;k++)R(g,'#d03a50',x1+r()*W,y1+4+r()*(H-6),1,1);
 }
 function drawHedge(g,x1,y1,x2,y2,r,P){
  const W=x2-x1,H=y2-y1;E(g,'#000',x1+W/2+2,y2+1,W/2+4,5,.35);
  R(g,P.trim,x1,y2-9,W,10);R(g,P.cap,x1,y2-9,W,2);R(g,P.dark,x1,y2-1,W,2);
  for(let k=0;k<W*(H-8)/50;k++){const x=x1+2+r()*(W-6),y=y1+r()*(H-10);E(g,pick(r,['#3a6a38','#2d5a2e','#4a7a40','#264a28']),x,y+4,4+r()*4,3+r()*3);}
  for(let k=0;k<W/10;k++)R(g,pick(r,['#c87890','#f0c850','#e8e0d0']),x1+3+r()*(W-6),y1+2+r()*(H-12),2,2);
 }

 /* ------------------------------ zones ------------------------------ */
 const ZONE={};
 ZONE.road=(g,z,B,r)=>{
  const [x1,y1,x2,y2]=z.r,W=x2-x1,H=y2-y1,P=B.pal,st=z.style||P.road||'flag';
  if(st==='darkcobble'||st==='sunkcobble'){
   const cc=P.cob||P.flag;R(g,P.mortar,x1,y1,W,H);
   for(let y=y1,row=0;y<y2;y+=10,row++){const off=(row%2)*7;for(let x=x1-14+off;x<x2;x+=14){const c=shade(pick(r,cc),st==='darkcobble'?-.2:-.05),a=Math.max(x,x1),b=Math.min(x+13,x2);if(b-a<2)continue;R(g,c,a,y,b-a,Math.min(9,y2-y));R(g,shade(c,.2),a,y,b-a,1);}}
   R(g,shade(P.mortar,.2),x1,y1,W,2);R(g,shade(P.mortar,.2),x1,y2-2,W,2);
  }else if(st==='plank'){
   const vert=H>W;R(g,'#2a1a0c',x1,y1,W,H);
   if(vert){for(let x=x1;x<x2;x+=7){R(g,pick(r,P.plank),x,y1,6,H);R(g,'#00000030',x+5,y1,1,H);}for(let y=y1+10;y<y2;y+=26)R(g,'#2a1a0c',x1,y,W,2);}
   else{for(let y=y1;y<y2;y+=7){R(g,pick(r,P.plank),x1,y,W,6);R(g,'#00000030',x1,y+5,W,1);}for(let x=x1+12+((r()*20)|0);x<x2;x+=30)R(g,'#2a1a0c',x,y1,2,H);}
   for(let k=0;k<W*H/600;k++)R(g,'#1a1008',x1+r()*W,y1+r()*H,1,1);
  }else if(st==='marble'||st==='obsidian'){
   const rose=st==='marble';R(g,rose?'#e3cfa0':'#1c1a26',x1,y1,W,H);
   for(let y=y1;y<y2;y+=24)for(let x=x1;x<x2;x+=24){R(g,rose?(((x-x1)/24+(y-y1)/24)%2?'#e2b8aa':'#efe2c0'):(((x-x1)/24+(y-y1)/24)%2?'#201e2c':'#17151f'),x+1,y+1,Math.min(23,x2-x-1),Math.min(23,y2-y-1));}
   R(g,P.trim||P.gold,x1,y1,W,2);R(g,P.trim||P.gold,x1,y2-2,W,2);
  }else if(st==='brick'){brickRows(g,x1,y1,W,H,8,16,[shade(P.brick[0],.1),P.brick[1]],P.mortar,r,true);R(g,shade(P.mortar,.4),x1,y1,W,1);}
  else if(st==='plates'||st==='steel'){R(g,P.groove||P.lo,x1,y1,W,H);for(let x=x1;x<x2;x+=32)for(let y=y1;y<y2;y+=32){R(g,shade(pick(r,P.plate),.08),x+1,y+1,Math.min(30,x2-x-1),Math.min(30,y2-y-1));}}
  else{ // generic flag/cave
   const cc=P.flag||P.rock;R(g,shade(P.mortar||'#111111',0),x1,y1,W,H);for(let y=y1;y<y2;y+=16)for(let x=x1;x<x2;x+=24){const c=shade(pick(r,cc),.08);R(g,c,x+1,y+1,Math.min(22,x2-x-1),Math.min(14,y2-y-1));R(g,shade(c,.18),x+1,y+1,Math.min(22,x2-x-1),1);}
  }
 };
 ZONE.rug=(g,z,B,r)=>{
  const [x1,y1,x2,y2]=z.r,W=x2-x1,H=y2-y1,c=z.color||'#7a1f2c',gold=z.trim||'#d8a838';
  R(g,'#000',x1+3,y1+3,W,H,.3);R(g,shade(c,-.35),x1,y1,W,H);R(g,gold,x1+2,y1+2,W-4,H-4);R(g,c,x1+4,y1+4,W-8,H-8);R(g,shade(c,-.3),x1+9,y1+9,W-18,H-18);
  for(let y=y1+12;y<y2-12;y+=12)for(let x=x1+12;x<x2-12;x+=12){if(((x-x1)/12+(y-y1)/12)%2===0){g.fillStyle=gold;g.beginPath();g.moveTo(x+5,y);g.lineTo(x+10,y+5);g.lineTo(x+5,y+10);g.lineTo(x,y+5);g.closePath();g.globalAlpha=.7;g.fill();g.globalAlpha=1;}}
  for(let x=x1;x<x2;x+=4)R(g,gold,x,y1-2,2,2),R(g,gold,x,y2,2,2);
 };
 ZONE.inlay=(g,z,B,r)=>{
  const {x,y,r:rad}=z,col=z.color||'#d9ac40';g.save();g.translate(x,y);g.scale(1,z.squash||1);g.lineWidth=2;g.strokeStyle=col;
  g.beginPath();g.arc(0,0,rad,0,tau);g.stroke();g.lineWidth=1;g.beginPath();g.arc(0,0,rad-7,0,tau);g.stroke();g.beginPath();g.arc(0,0,rad*.35,0,tau);g.stroke();
  const n=z.points||8;g.beginPath();for(let i=0;i<n*2;i++){const a=i*Math.PI/n-Math.PI/2,rr=i%2?rad*.4:rad-9;g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);}g.closePath();g.stroke();
  g.fillStyle=col;g.globalAlpha=.25;g.beginPath();g.arc(0,0,rad*.35,0,tau);g.fill();g.restore();
 };
 ZONE.rune=(g,z,B,r)=>{
  const {x,y,r:rad}=z,col=z.color||'#9a5cff';g.save();g.translate(x,y);g.scale(1,z.squash||.75);
  g.fillStyle=col;g.globalAlpha=.1;g.beginPath();g.arc(0,0,rad,0,tau);g.fill();g.globalAlpha=1;
  g.strokeStyle=col;g.lineWidth=2;g.beginPath();g.arc(0,0,rad,0,tau);g.stroke();g.lineWidth=1;g.beginPath();g.arc(0,0,rad-8,0,tau);g.stroke();
  const n=z.points||5;g.beginPath();for(let i=0;i<=n;i++){const a=(i*2%n)*tau/n-Math.PI/2;g.lineTo(Math.cos(a)*(rad-8),Math.sin(a)*(rad-8));}g.stroke();
  for(let i=0;i<16;i++){const a=i*tau/16;R(g,'#ffffff',Math.cos(a)*(rad-4)-1,Math.sin(a)*(rad-4)-1,2,2);}
  g.restore();
 };
 ZONE.rails=(g,z,B,r)=>{
  const [x1,y1,x2,y2]=z.r,W=x2-x1,H=y2-y1,vert=H>W;
  if(!vert){const cy=y1+H/2;for(let x=x1;x<x2;x+=12)R(g,'#5a3a1c',x,cy-9,5,18),R(g,'#3a2410',x+4,cy-9,1,18);R(g,'#8a8a96',x1,cy-7,W,2);R(g,'#2a2a32',x1,cy-5,W,1);R(g,'#8a8a96',x1,cy+5,W,2);R(g,'#2a2a32',x1,cy+7,W,1);}
  else{const cx=x1+W/2;for(let y=y1;y<y2;y+=12)R(g,'#5a3a1c',cx-9,y,18,5),R(g,'#3a2410',cx-9,y+4,18,1);R(g,'#8a8a96',cx-7,y1,2,H);R(g,'#2a2a32',cx-5,y1,1,H);R(g,'#8a8a96',cx+5,y1,2,H);R(g,'#2a2a32',cx+7,y1,1,H);}
 };
 function polyline(g,pts,col,w,glowCol){
  g.save();g.lineCap='square';g.lineJoin='miter';
  g.strokeStyle='#07060e';g.lineWidth=w+4;g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();
  g.strokeStyle=shade(col,-.4);g.lineWidth=w+1;g.stroke();
  g.globalAlpha=.35;g.strokeStyle=glowCol||col;g.lineWidth=w+6;g.stroke();g.globalAlpha=1;
  g.strokeStyle=col;g.lineWidth=Math.max(1,w-2);g.stroke();g.strokeStyle='#ffffff';g.globalAlpha=.55;g.lineWidth=1;g.stroke();g.restore();
 }
 ZONE.conduit=(g,z,B,r)=>polyline(g,z.pts,z.color||'#4fe6ff',z.w||4,z.glow);
 ZONE.ley=(g,z,B,r)=>polyline(g,z.pts,z.color||'#35f0a0',z.w||3,z.glow||'#d8a838');
 ZONE.bridge=(g,z,B,r,biomeId)=>{
  const [x1,y1,x2,y2]=z.r,W=x2-x1,H=y2-y1,vert=z.dir?z.dir==='v':H>W,P=B.pal,style=z.style||(biomeId==='bridge'||biomeId==='githyanki'?'stone':'wood');
  if(style==='wood'){
   R(g,'#000',x1+2,y1+3,W,H,.35);
   if(vert){for(let x=x1;x<x2;x+=8){R(g,pick(r,['#7a5a34','#6a4c2a','#8a6a3c']),x,y1,7,H);R(g,'#2a1a0c',x+7,y1,1,H);}R(g,'#3a2410',x1-3,y1,4,H);R(g,'#3a2410',x2-1,y1,4,H);for(let y=y1;y<y2;y+=30){R(g,'#5a3a1c',x1-3,y,5,5);R(g,'#5a3a1c',x2-2,y,5,5);}}
   else{for(let y=y1;y<y2;y+=8){R(g,pick(r,['#7a5a34','#6a4c2a','#8a6a3c']),x1,y,W,7);R(g,'#2a1a0c',x1,y+7,W,1);}R(g,'#3a2410',x1,y1-3,W,4);R(g,'#3a2410',x1,y2-1,W,4);for(let x=x1;x<x2;x+=30){R(g,'#5a3a1c',x,y1-3,5,5);R(g,'#5a3a1c',x,y2-2,5,5);}}
  }else{
   const stone=P.flag?P.flag:[P.top];R(g,'#000',x1+2,y1+3,W,H,.4);
   R(g,P.mortar||'#111',x1,y1,W,H);
   for(let y=y1;y<y2;y+=16)for(let x=x1;x<x2;x+=(vert?24:32)){const c=shade(pick(r,stone),.12);R(g,c,x+1,y+1,Math.min((vert?22:30),x2-x-1),Math.min(14,y2-y-1));R(g,shade(c,.2),x+1,y+1,Math.min(22,x2-x-1),1);}
   const rail=P.trim||'#9aa';
   if(vert){R(g,rail,x1-2,y1,4,H);R(g,P.dark||'#111',x1+2,y1,1,H);R(g,rail,x2-2,y1,4,H);R(g,P.dark||'#111',x2-3,y1,1,H);for(let y=y1;y<y2;y+=24){R(g,shade(rail,.2),x1-3,y,6,6);R(g,shade(rail,.2),x2-3,y,6,6);}}
   else{R(g,rail,x1,y1-2,W,4);R(g,P.dark||'#111',x1,y1+2,W,1);R(g,rail,x1,y2-2,W,4);R(g,P.dark||'#111',x1,y2-3,W,1);for(let x=x1;x<x2;x+=24){R(g,shade(rail,.2),x,y1-3,6,6);R(g,shade(rail,.2),x,y2-3,6,6);}}
  }
 };
 ZONE.plaza=(g,z,B,r)=>{ // sunken paved patch, softened edge
  const [x1,y1,x2,y2]=z.r,W=x2-x1,H=y2-y1;ZONE.road(g,{r:z.r,style:z.style||'sunkcobble'},B,r);
  R(g,'#000',x1,y1,W,3,.4);R(g,'#000',x1,y1,3,H,.3);R(g,B.pal.mortar,x1-1,y1-1,W+2,1);R(g,B.pal.mortar,x1-1,y2,W+2,1);R(g,B.pal.mortar,x1-1,y1-1,1,H+2);R(g,B.pal.mortar,x2,y1-1,1,H+2);
 };
 ZONE.patch=(g,z,B,r)=>{ // organic decal blob: moss, fungus, slime, ash, bones, blood...
  const [x1,y1,x2,y2]=z.r,W=x2-x1,H=y2-y1,col=z.color||'#2f6c5c';
  for(let k=0;k<(z.n||Math.max(8,W*H/220));k++)E(g,k%3?col:shade(col,.25),x1+W/2+(r()-.5)*W,y1+H/2+(r()-.5)*H,3+r()*(W/8+3),2+r()*(H/8+2),z.alpha||.7);
 };

 /* ------------------------------ JJ-style finishing passes (mod26) ------------------------------ */
 // deterministic value noise for broad tonal mottling
 function vnoise(seed){
  const h=(x,y)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)+seed;n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296;};
  return (x,y)=>{const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
   const a=h(xi,yi),b=h(xi+1,yi),c=h(xi,yi+1),d=h(xi+1,yi+1);return (a+(b-a)*sx)+((c+(d-c)*sx)-(a+(b-a)*sx))*sy;};
 }
 const BAYER=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
 // broad mottled light/dark patches + ordered-dither grain, clipped to walkable floor (outside solids)
 function mottle(g,lvl,B,mw,mh,seed){
  const n1=vnoise(seed),n2=vnoise(seed^0x9e3779b9),C=6;
  const mask=floorMask(lvl,mw,mh);
  const cw=Math.ceil(mw/C);
  for(let y=0;y<mh;y+=C)for(let x=0;x<mw;x+=C){
   if(!mask[(y/C|0)*cw+(x/C|0)])continue;
   const v=n1(x/150,y/150)*.65+n2(x/52,y/52)*.35;
   if(v>.58)R(g,'#d8d4e0',x,y,C,C,Math.min(.13,(v-.58)*.34));
   else if(v<.42)R(g,'#07060e',x,y,C,C,Math.min(.2,(.42-v)*.5));
  }
  // ordered dither grain (retro pixel texture, never blur)
  const rr=mkRng(seed^0x51f3);
  for(let k=0;k<(mw*mh)/70;k++){
   const x=(rr()*mw)|0,y=(rr()*mh)|0;if(!mask[(y/C|0)*cw+(x/C|0)])continue;
   const t=BAYER[y&3][x&3]/16;
   if(rr()<t)R(g,rr()<.5?'#ffffff':'#000000',x,y,1,1,.07);
  }
 }
 // 1 = floor cell that is not inside a solid wall / liquid
 function floorMask(lvl,mw,mh){
  const C=6,cw=Math.ceil(mw/C),ch=Math.ceil(mh/C),m=new Uint8Array(cw*ch).fill(1),map=lvl.map||{},b=map.bounds||[96,128,1440,896];
  const B=biomeOf(lvl);
  const mark=(x1,y1,x2,y2)=>{for(let cy=Math.max(0,Math.floor(y1/C));cy<Math.min(ch,Math.ceil(y2/C));cy++)for(let cx=Math.max(0,Math.floor(x1/C));cx<Math.min(cw,Math.ceil(x2/C));cx++)m[cy*cw+cx]=0;};
  if(!(B&&B.outer==='void')){mark(0,0,mw,b[1]);mark(0,b[3],mw,mh);mark(0,b[1],b[0],b[3]);mark(b[2],b[1],mw,b[3]);}
  for(const w of map.walls||[])mark(w[0],w[1],w[2],w[3]);
  return m;
 }
 function solidRects(lvl){
  const map=lvl.map||{},mw=map.width||1536,mh=map.height||1024,b=map.bounds||[96,128,1440,896],B=biomeOf(lvl),out=[];
  if(!(B&&B.outer==='void'))out.push([0,0,mw,b[1],'outer'],[0,b[3],mw,mh,'outer'],[0,b[1],b[0],b[3],'outer'],[b[2],b[1],mw,b[3],'outer']);
  for(const w of map.walls||[])if(!LIQUIDS[w[4]]&&w[4]!=='vine'&&w[4]!=='hedge')out.push([w[0],w[1],w[2],w[3],w[4]||'wall']);
  return out;
 }
 function inAnySolid(rects,x,y,pad){
  for(const q of rects)if(x>q[0]-pad&&x<q[2]+pad&&y>q[1]-pad&&y<q[3]+pad)return true;
  return false;
 }
 // strong ambient-occlusion contact shadow where each wall meets the floor (south base + east side)
 function contactShadows(g,lvl){
  const rects=solidRects(lvl),map=lvl.map||{},mw=map.width||1536,mh=map.height||1024;
  const liquids=(map.walls||[]).filter(w=>LIQUIDS[w[4]]);
  for(const q of rects){
   const [x1,y1,x2,y2]=q,W=x2-x1;
   if(y2<mh-2){
    const bands=[[0,4,.34],[4,9,.22],[9,15,.12],[15,22,.05]];
    for(const [a,b2,al] of bands)R(g,'#000000',x1+2,y2+a,W-2,b2-a,al);
   }
   if(x2<mw-2){R(g,'#000000',x2,y1+6,5,y2-y1+6,.26);R(g,'#000000',x2+5,y1+6,5,y2-y1+4,.12);}
  }
  // AO where floor meets liquid curbs
  for(const w of liquids){R(g,'#000000',w[0]-4,w[3]+4,w[2]-w[0]+8,5,.18);}
 }
 // non-blocking decorative dressing tucked against wall bases
 const DRESS={
  hive:['rubble','tuft','crate','barrel','puddle','tuft'],
  buried:['rubble','tuft','crate','barrel'],
  ragpickers:['rubble','crate','barrel','sack','tuft'],
  tombs:['rubble','skull','bones','moss','candle'],
  sanctum:['rubble','candle','bones','skull'],
  deadnations:['bones','skull','moss','candle','rubble'],
  mortuary:['ash','rubble','crate','bones'],
  clerks:['rubble','tuft','crate'],
  sewers:['moss','rubble','puddle','bones'],
  githyanki:['rubble','crystal'],
  undersigil:['moss','rubble','fungus','crystal'],
  xorn:['rubble','crystal','timber'],
  bridge:['rubble','bones']
 };
 function dressItem(g,kind,x,y,r,P,ctx,biome){
  const stone=P.top||'#6a665c';
  if(kind==='rubble'){
   E(g,'#000',x+1,y+2,11,3,.3);
   for(let k=0;k<4+((r()*3)|0);k++){const sx=x+(r()-.5)*20,sy=y+(r()-.5)*5,w=3+((r()*5)|0),h=2+((r()*3)|0),c=shade(stone,(r()-.5)*.3);R(g,shade(c,-.45),sx,sy+1,w,h);R(g,c,sx,sy,w,h-1);R(g,shade(c,.25),sx,sy,w,1);}
  }else if(kind==='tuft'){
   for(let k=0;k<6;k++){const sx=x+(r()-.5)*12;R(g,pick(r,['#3d5e30','#4d7238','#2f4a26']),sx,y-2-((r()*5)|0),1,3+((r()*4)|0));}
  }else if(kind==='moss'){
   for(let k=0;k<8;k++)E(g,pick(r,[P.moss||'#4a6a3a',shade(P.moss||'#4a6a3a',-.25),shade(P.moss||'#4a6a3a',.15)]),x+(r()-.5)*22,y+(r()-.5)*5,2+r()*4,1.5+r()*2,.7);
  }else if(kind==='crate'){
   const c='#76562f';E(g,'#000',x+2,y+3,11,3,.35);R(g,'#0c0806',x-8,y-14,17,16);R(g,c,x-7,y-13,15,14);R(g,shade(c,.2),x-7,y-13,15,1);R(g,shade(c,-.3),x-7,y-2,15,2);
   R(g,shade(c,-.35),x-7,y-7,15,1);R(g,shade(c,.1),x-1,y-13,2,14);g.strokeStyle=shade(c,-.4);g.lineWidth=1;g.beginPath();g.moveTo(x-6,y-12);g.lineTo(x+6,y-2);g.stroke();
  }else if(kind==='barrel'){
   const c='#6a4a2a';E(g,'#000',x+2,y+3,9,3,.35);R(g,'#0c0806',x-7,y-15,15,17);R(g,c,x-6,y-14,13,15);for(let k=0;k<3;k++)R(g,shade(c,k%2?.12:-.18),x-5+k*4,y-14,3,15);
   R(g,'#2a2a30',x-6,y-11,13,2);R(g,'#2a2a30',x-6,y-5,13,2);E(g,shade(c,.25),x,y-14,6,2);
  }else if(kind==='sack'){
   E(g,'#000',x+1,y+2,8,3,.3);E(g,'#8a7650',x,y-5,7,6);E(g,'#a08a60',x-2,y-7,3,2);R(g,'#4a3a24',x-2,y-12,4,2);
  }else if(kind==='skull'){
   const b=P.bone||'#d8d2bc';E(g,'#000',x+1,y+1,5,2,.35);E(g,b,x,y-4,4,3.5);R(g,b,x-2,y-2,5,3);R(g,'#0a0a0e',x-2,y-5,2,2);R(g,'#0a0a0e',x+1,y-5,2,2);
  }else if(kind==='bones'){
   const b=P.bone||'#cfcab4';R(g,b,x-6,y-2,11,2);R(g,b,x-7,y-3,2,4);R(g,b,x+5,y-3,2,4);R(g,shade(b,-.2),x-2,y+1,8,1);R(g,b,x+5,y,2,3);
  }else if(kind==='candle'){
   R(g,'#d8d0b0',x-1,y-7,3,7);R(g,'#fff0b0',x,y-10,1,3);R(g,'#ffb347',x-1,y-9,3,2);E(g,'#e8e0c0',x,y,4,1.5,.6);ctx.glows.push([x,y-8,34,'#ffb347',.2]);
  }else if(kind==='ash'){
   for(let k=0;k<10;k++)E(g,pick(r,['#74747e','#5a5a64','#8a8a94']),x+(r()-.5)*22,y+(r()-.5)*5,2+r()*3,1+r()*1.5,.5);
  }else if(kind==='puddle'){
   const c=P.puddle||'#26405e';E(g,'#000',x,y+1,13,5,.35);E(g,c,x,y,12,4.5);E(g,shade(c,.25),x-2,y-1,7,2,.7);R(g,P.puddleHi||'#9fbbe0',x-6,y-2,5,1);R(g,'#ffd9a0',x+2,y,3,1,.55);
  }else if(kind==='crystal'){
   const c=biome==='xorn'?pick(r,[P.amethyst||'#b46cff',P.gold||'#ffcf4a']):pick(r,[P.glow||'#3ef0c8',P.violet||'#a45cff']);crystalShard(g,x,y+2,.7,c);ctx.glows.push([x,y-4,26,c,.14]);
  }else if(kind==='fungus'){
   for(let k=0;k<3;k++){const sx=x+(k-1)*5;R(g,'#b8c8c0',sx,y-4,1,4);E(g,pick(r,['#3ef0c8','#a45cff']),sx,y-5,3,2);}
  }else if(kind==='timber'){
   R(g,'#000',x-9,y+1,20,2,.3);R(g,P.timberDark||'#4a321a',x-10,y-4,20,4);R(g,P.timber||'#80582e',x-10,y-5,20,3);
  }
 }
 function edgeDressing(g,lvl,B,P,r,ctx){
  const biome=lvl.biome,kinds=DRESS[biome]||['rubble'];
  const rects=solidRects(lvl),map=lvl.map||{},mw=map.width||1536,mh=map.height||1024,b=map.bounds||[96,128,1440,896];
  const avoid=[];
  const add=(o,rad)=>{if(o&&typeof o.x==='number')avoid.push([o.x,o.y,rad]);};
  for(const c of lvl.chests||[])add(c,40);
  for(const c of lvl.supplies||[])add(c,34);
  add(map.spawn,60);add(lvl.door,60);add(lvl.exit,50);
  if(lvl.tavern)add(lvl.tavern.door||lvl.tavern,60);
  for(const sd of lvl.sightDoors||[])avoid.push([sd.x+sd.w/2,sd.y+sd.h/2,Math.max(sd.w,sd.h)+34]);
  for(const c of map.circles||[])avoid.push([c.x,c.y,Math.max(c.rx,c.ry)+22]);
  for(const pr of lvl.props||[])add(pr,22);
  const liquids=(map.walls||[]).filter(w=>LIQUIDS[w[4]]);
  const ok=(x,y)=>{
   if(x<b[0]+6||x>b[2]-6||y<b[1]+4||y>b[3]-6)return false;
   if(inAnySolid(rects,x,y,3)||inAnySolid(rects,x,y-6,1))return false;
   if(liquids.some(w=>x>w[0]-12&&x<w[2]+12&&y>w[1]-12&&y<w[3]+12))return false;
   return !avoid.some(a=>Math.hypot(a[0]-x,a[1]-y)<a[2]);
  };
  for(const q of rects){
   const [x1,y1,x2,y2]=q,W=x2-x1,H=y2-y1;
   // south base of the wall (the visible foot of the 3/4 wall)
   for(let x=x1+12;x<x2-10;x+=26+r()*30){
    if(r()<.38)continue;
    const px=x+(r()-.5)*10,py=y2+6+r()*5;
    if(!ok(px,py))continue;
    dressItem(g,pick(r,kinds),px,py,r,P,ctx,biome);
   }
   // east/west side bases for tall vertical walls
   if(H>W*1.5){
    for(let y=y1+16;y<y2-8;y+=40+r()*40){
     for(const sx of [x2+9,x1-9]){if(r()<.5)continue;const py=y+(r()-.5)*8;if(ok(sx,py))dressItem(g,pick(r,kinds),sx,py,r,P,ctx,biome);}
    }
   }
  }
 }
 // baked warm light pools on the floor under lanterns / windows / candles (warm vs cool contrast)
 function bakeLightPools(g,lights){
  for(const L of lights){
   const col=L[3]||'';if(!/^#(ff|f[a-f]|e[a-f])/i.test(col))continue;
   const rad=Math.min(70,(L[2]||40)*1.05);
   const grd=g.createRadialGradient(L[0],L[1],2,L[0],L[1],rad);
   grd.addColorStop(0,'rgba(255,176,80,0.20)');grd.addColorStop(.55,'rgba(255,150,60,0.08)');grd.addColorStop(1,'rgba(255,140,50,0)');
   g.fillStyle=grd;g.fillRect(L[0]-rad,L[1]-rad,rad*2,rad*2);
  }
 }

 /* ------------------------------ bake ------------------------------ */
 function biomeOf(lvl){return BIOMES[lvl.biome]||null;}
 function wallStyleOf(lvl,B){return (lvl.theme&&lvl.theme.wallStyle)||B.wall;}
 function block(g,x1,y1,x2,y2,style,r,P,ctx){
  const st=WALL[style]||WALL.crypt,W=x2-x1,H=y2-y1;if(W<=0||H<=0)return;
  if(st.whole){
   E(g,'#000',x1+W/2+4,y2+2,W/2+6,Math.min(12,H/2),.45);
   st.draw(g,x1,y1,W,H,r,P,ctx,style==='crystal_mine');return;
  }
  const FF=F_OF[style]||26,F=H<=FF+10?Math.max(6,round(H*.72)):FF,topH=H-F;
  R(g,'#000',x1+5,y2,W,10,.42);R(g,'#000',x2,y1+8,8,H+2,.3);R(g,'#000',x2,y2,8,8,.2);
  let PP=P;if(P.roof&&P.roof.length>1){const k=Math.floor(r()*P.roof.length);PP=Object.assign({},P,{roof:P.roof.slice(k).concat(P.roof.slice(0,k)).map(c=>shade(c,(r()-.5)*.25)),vine:P.vine&&r()<.8});}
  st.top(g,x1,y1,W,topH,r,PP,ctx);st.face(g,x1,y1+topH,W,F,r,PP,ctx);
  R(g,'#fff',x1,y1,W,1,.18);R(g,'#000',x1,y1+topH,W,1,.4);
  g.strokeStyle=P.ink||'#070810';g.lineWidth=2;g.strokeRect(x1+1,y1+1,W-2,H-2);
 }
 function build(lvl,mk){
  const B=biomeOf(lvl);if(!B)return null;
  const map=lvl.map||{},mw=map.width||1536,mh=map.height||1024,b=map.bounds||[96,128,1440,896];
  const P=B.pal,r=mkRng(strSeed(lvl.id||'x')),off=mk(mw,mh),g=off.getContext('2d');
  g.imageSmoothingEnabled=false;
  const ctx={glows:[]};const style=wallStyleOf(lvl,B);
  groundFill(g,B,P,r,mw,mh);
  const zones=lvl.zones||[],walls=map.walls||[],circles=map.circles||[];
  for(const z of zones)if(ZONE[z.t]&&z.t!=='bridge')ZONE[z.t](g,z,B,r,lvl.biome);
  const outerVoid=B.outer==='void'?[[0,0,mw,b[1]],[0,b[3],mw,mh],[0,b[1],b[0],b[3]],[b[2],b[1],mw,b[3]]]:[];
  for(const k of ['chasm','rift']){const rs=walls.filter(w=>w[4]===k).map(w=>w.slice(0,4));if(k==='chasm')rs.push(...outerVoid);if(rs.length)voidMask(g,rs,k,B,P,r,mw,mh);}
  for(const w of walls)if(LIQUIDS[w[4]]&&w[4]!=='chasm'&&w[4]!=='rift')liquid(g,w,w[4],B,P,r,lvl.biome);
  for(const z of zones)if(z.t==='bridge')ZONE.bridge(g,z,B,r,lvl.biome);
  const props=lvl.props||[];
  for(const pr of props){const f=Props[pr.t];if(f&&f.ground)f.draw(g,pr,B,r,ctx);}
  // outer frame
  const outer=B.outer==='void';
  if(outer){
  }else{
   const o=[[0,0,mw,b[1]],[0,b[3],mw,mh],[0,b[1],b[0],b[3]],[b[2],b[1],mw,b[3]]];
   for(const w of o)block(g,w[0],w[1],w[2],w[3],style,r,P,ctx);
  }
  // interior obstacles (back to front)
  const solids=[];
  for(const w of walls){if(LIQUIDS[w[4]])continue;solids.push({y:w[3],w});}
  for(const c of circles)solids.push({y:c.y+c.ry,c});
  for(const pr of props){const f=Props[pr.t];if(f&&!f.ground)solids.push({y:pr.y,p:pr});}
  solids.sort((a,b2)=>a.y-b2.y);
  for(const s of solids){
   if(s.w){const w=s.w,k=w[4];
    if(k==='junk')drawJunk(g,w[0],w[1],w[2],w[3],r,P);
    else if(k==='vine')drawVineWall(g,w[0],w[1],w[2],w[3],r);
    else if(k==='hedge')drawHedge(g,w[0],w[1],w[2],w[3],r,P);
    else if(k==='rock')block(g,w[0],w[1],w[2],w[3],'cavern_rock',r,Object.assign({top:'#4a4540',face:'#2c2824',dark:'#14110f',hi:'#6a645a',ink:'#07070a'},P),ctx);
    else if(k==='parapet')block(g,w[0],w[1],w[2],w[3],'parapet',r,P,ctx);
    else block(g,w[0],w[1],w[2],w[3],style,r,P,ctx);
   }else if(s.c){const c=s.c,f=Props[c.kind]||Props.pillar;f.draw(g,{x:c.x,y:c.y,rx:c.rx,ry:c.ry,solid:true},B,r,ctx);}
   else if(s.p){Props[s.p.t].draw(g,s.p,B,r,ctx);}
  }
  // mod26: JJ Map 1 finishing — contact shadows, edge dressing, mottling, baked warm light pools
  contactShadows(g,lvl);
  edgeDressing(g,lvl,B,P,r,ctx);
  mottle(g,lvl,B,mw,mh,strSeed((lvl.id||'x')+'m'));
  bakeLightPools(g,ctx.glows);
  const lights=ctx.glows.slice();
  for(const pr of props){const f=Props[pr.t];if(f&&f.light)lights.push([pr.x+(f.light[0]||0),pr.y+(f.light[1]||0),f.light[2],pr.color&&f.tintable?pr.color:f.light[3],f.light[4],f.flicker===false?0:1]);}
  for(const c of circles){const f=Props[c.kind];if(f&&f.light)lights.push([c.x+(f.light[0]||0),c.y+(f.light[1]||0),f.light[2],f.light[3],f.light[4],1]);}
  const liquids=walls.filter(w=>LIQUIDS[w[4]]).concat(outerVoid.map(q=>[q[0],q[1],q[2],q[3],'chasm']));
  return {canvas:off,lights,liquids,B};
 }

 /* ------------------------------ dynamic layers ------------------------------ */
 // animated liquid shimmer / chasm mist / pit glow, drawn inside the camera-translated world context
 function animate(c,art,t,vx,vy,W,H,reduce){
  if(!art||reduce)return;
  for(const w of art.liquids){
   const x1=w[0],y1=w[1],x2=w[2],y2=w[3],k=w[4];
   if(x2<vx||x1>vx+W||y2<vy||y1>vy+H)continue;
   const ax=Math.max(x1,vx),ay=Math.max(y1,vy),bx=Math.min(x2,vx+W),by=Math.min(y2,vy+H);
   c.save();c.beginPath();c.rect(x1,y1+(k==='canal'||k==='pool'?3:0),x2-x1,y2-y1-3);c.clip();
   if(k==='canal'||k==='pool'){
    const hi=art.B.pal.waterHi||'#7fd8d0',n=Math.min(80,((bx-ax)*(by-ay))/420);
    for(let i=0;i<n;i++){const s=(i*7919)%1000/1000,u=(i*104729)%997/997;const px=ax+((u*(bx-ax)+t*(8+s*12)*(k==='canal'?1:.4))%(bx-ax||1)),py=ay+s*(by-ay);
     c.globalAlpha=.25+.35*Math.abs(Math.sin(t*1.7+i));c.fillStyle=hi;c.fillRect(Math.round(px),Math.round(py),3+(i%4),1);}
   }else if(k==='chasm'){
    for(let i=0;i<7;i++){const px=ax+((i*173+t*(10+i*3))%(bx-ax+120))-60,py=ay+((i*97)%Math.max(1,by-ay));c.globalAlpha=.05+.04*Math.sin(t*.4+i);c.fillStyle='#8fa4d8';c.beginPath();c.ellipse(px,py,70+i*8,10+i*2,0,0,tau);c.fill();}
   }else if(k==='rift'){
    for(let i=0;i<24;i++){const px=ax+((i*131)%Math.max(1,bx-ax)),py=ay+((i*89)%Math.max(1,by-ay));c.globalAlpha=.4+.5*Math.abs(Math.sin(t*2+i));c.fillStyle='#fff';c.fillRect(px,py,1,1);}
   }else if(k==='pit'){
    for(let i=0;i<20;i++){const px=ax+((i*113)%Math.max(1,bx-ax)),py=by-((t*(14+i%5*5)+i*31)%Math.max(8,by-ay));c.globalAlpha=.7;c.fillStyle=i%2?'#ffb040':'#ff6a1c';c.fillRect(Math.round(px),Math.round(py),2,2);}
    c.globalAlpha=.1+.05*Math.sin(t*3);c.fillStyle='#ff6a1c';c.fillRect(ax,ay,bx-ax,by-ay);
   }
   c.restore();
  }
  c.globalAlpha=1;
 }
 // lights from props with flicker; lightFn is scene.light(x,y,r,color,alpha)
 function drawLights(art,t,vx,vy,W,H,lightFn,reduce){
  if(!art)return;
  for(const L of art.lights){
   const x=L[0],y=L[1],r=L[2];
   if(x<vx-r||x>vx+W+r||y<vy-r||y>vy+H+r)continue;
   const f=reduce||!L[5]?1:1+Math.sin(t*5+x*.13)*.1+Math.sin(t*11+y*.07)*.05;
   lightFn(x,y,r,L[3],Math.min(.9,L[4]*f));
  }
 }
 const ATMOS={
  dust:{dx:-4,dy:3,size:1,alpha:.35,sway:6,cols:['#cfc8b0','#aaa592']},
  embers:{dx:6,dy:-18,size:2,alpha:.85,sway:8,cols:['#ff9a3c','#ffd27a','#ff6a1c','#9a9aa6'],twinkle:1},
  soot:{dx:8,dy:-9,size:2,alpha:.5,sway:10,cols:['#1a1614','#3a3430','#524a42']},
  motes:{dx:3,dy:-3,size:1,alpha:.7,sway:9,cols:['#fff0b0','#ffe27a','#ffffff'],twinkle:1},
  bubbles:{dx:0,dy:-12,size:2,alpha:.5,sway:5,cols:['#8fe8b8','#c4f8d8','#5fc890'],ring:1},
  sparks:{dx:4,dy:-20,size:1,alpha:.9,sway:6,cols:['#ffb347','#ffe08a','#ff7a2a'],twinkle:1},
  astral:{dx:-9,dy:-6,size:1,alpha:.85,sway:7,cols:['#c59cff','#7fe8ff','#ffffff','#ff9ae6'],twinkle:1},
  spores:{dx:2,dy:-7,size:2,alpha:.7,sway:12,cols:['#5ef2d0','#a45cff','#9ffff0'],twinkle:1},
  glints:{dx:0,dy:0,size:1,alpha:.9,sway:0,cols:['#ffffff','#e0c8ff','#ffe9a0'],twinkle:2},
  mist:{dx:12,dy:1,size:0,alpha:.1,sway:3,cols:['#9fb4d8'],big:1},
  wisps:{dx:2,dy:-8,size:2,alpha:.6,sway:16,cols:['#7fe8ff','#a8fff0','#d8ffff'],twinkle:1,trail:1},
  emerald:{dx:3,dy:-8,size:1,alpha:.8,sway:8,cols:['#6dffc0','#ffe27a','#d8ffe8'],twinkle:1}
 };
 // screen-space ambient particles; drawFn(x,y,w,h,color) draws in screen space (pixels); glowFn is scene.light
 function particles(c,lvl,t,camX,camY,W,H,seeds,drawFn,glowFn,reduce){
  const at=lvl.atmosphere;if(!at||at.kind==='rain'||reduce)return;
  const cfg=ATMOS[at.kind];if(!cfg)return;
  const n=Math.min(at.count||60,seeds.length,Math.round(W*H/1700)+10),cols=at.colors||[at.color||cfg.cols[0]].concat(cfg.cols);
  const cs=cfg.cols;
  for(let i=0;i<n;i++){
   const[a,b,k,z]=seeds[i];
   const sp=.6+z*.8,wx=((a*W*1.4+(cfg.dx||0)*t*sp-camX*(.35+k*.4))%(W*1.4)+W*1.4)%(W*1.4)-W*.2;
   const wy=((b*H*1.4+(cfg.dy||0)*t*sp-camY*(.35+k*.4))%(H*1.4)+H*1.4)%(H*1.4)-H*.2;
   const sx=wx+Math.sin(t*.8*sp+i)*cfg.sway,sy=wy+Math.cos(t*.6*sp+i*1.7)*(cfg.sway*.35);
   if(cfg.big){c.save();glowFn(sx,sy,60+z*60,at.color||cfg.cols[0],at.alpha||cfg.alpha);c.restore();continue;}
   let al=(at.alpha||cfg.alpha)*(.4+.6*k);
   if(cfg.twinkle)al*=.35+.65*Math.abs(Math.sin(t*(1.5+z*2.5)+i*3));
   c.globalAlpha=Math.min(1,al);
   const col=at.color&&!at.colors?(k>.55?at.color:cs[Math.floor(z*cs.length)%cs.length]):cols[Math.floor(z*cols.length)%cols.length];
   const sz=cfg.size+(k>.85?1:0);
   if(cfg.ring){drawFn(sx,sy,3,1,col);drawFn(sx,sy+2,3,1,col);drawFn(sx-1,sy+1,1,1,col);drawFn(sx+3,sy+1,1,1,col);}
   else drawFn(sx,sy,sz,sz,col);
   if(cfg.trail&&k>.5){c.globalAlpha=al*.4;drawFn(sx-1,sy+3,1,2,col);}
  }
  c.globalAlpha=1;
 }
 return {BIOMES,Props,ZONE,WALL,LIQUIDS,build,animate,drawLights,particles,helpers:{R,E,mkRng,strSeed,shade,mix,pick,crystalShard,tau}};
})();
