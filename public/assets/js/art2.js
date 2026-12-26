'use strict';
/* Kaldreth v2 art: higher-clarity companion sprites, consumable icons and boss art.
   Everything is drawn pixel-by-pixel on tiny canvases (no smoothing) with an auto-outline pass,
   so it keeps JJ's chunky 16-bit look. Sprites are registered in Art.pics; Art.meta holds draw scale/anchor. */
(()=>{
  const {pics,mk}=Art;
  const meta=Art.meta={};
  const hexRgb=h=>{h=h.replace('#','');return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]};
  function outline(a,ink,minAlpha=1){
    const g=a.getContext('2d'),w=a.width,h=a.height,d=g.getImageData(0,0,w,h),s=d.data,out=new Uint8ClampedArray(s),[r,gg,b]=hexRgb(ink);
    const solid=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&s[(y*w+x)*4+3]>=minAlpha;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      if(s[i+3]>=minAlpha)continue;
      if(solid(x-1,y)||solid(x+1,y)||solid(x,y-1)||solid(x,y+1)){out[i]=r;out[i+1]=gg;out[i+2]=b;out[i+3]=255}
    }
    g.putImageData(new ImageData(out,w,h),0,0);
  }
  function build(w,h,fn,ink='#0b0a14'){
    const a=mk(w,h),g=a.getContext('2d');g.imageSmoothingEnabled=false;
    const P=(x,y,c)=>{x=Math.floor(x);y=Math.floor(y);if(x<0||y<0||x>=w||y>=h)return;g.fillStyle=c;g.fillRect(x,y,1,1)};
    const R=(x,y,ww,hh,c)=>{g.fillStyle=c;g.fillRect(Math.floor(x),Math.floor(y),ww,hh)};
    const E=(cx,cy,rx,ry,c)=>{for(let y=Math.floor(cy-ry);y<=Math.ceil(cy+ry);y++)for(let x=Math.floor(cx-rx);x<=Math.ceil(cx+rx);x++){const dx=(x+.5-cx)/rx,dy=(y+.5-cy)/ry;if(dx*dx+dy*dy<=1)P(x,y,c)}};
    // shaded ellipse: base + light crescent (upper-left) + dark crescent (lower-right)
    const SE=(cx,cy,rx,ry,base,lt,dk)=>{for(let y=Math.floor(cy-ry);y<=Math.ceil(cy+ry);y++)for(let x=Math.floor(cx-rx);x<=Math.ceil(cx+rx);x++){const dx=(x+.5-cx)/rx,dy=(y+.5-cy)/ry;if(dx*dx+dy*dy<=1){const t=-.62*dx-.78*dy;P(x,y,t>.5?lt:t<-.5?dk:base)}}};
    const L=(x0,y0,x1,y1,c)=>{x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);let dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1,e=dx+dy;for(;;){P(x0,y0,c);if(x0===x1&&y0===y1)break;const e2=2*e;if(e2>=dy){e+=dy;x0+=sx}if(e2<=dx){e+=dx;y0+=sy}}};
    const T=(rows,x,y,map)=>rows.forEach((r,j)=>{for(let i=0;i<r.length;i++){const ch=r[i];if(ch!=='.'&&map[ch])P(x+i,y+j,map[ch])}});
    // symmetrical trapezoid body: rows y0..y1, half-width from hw0 to hw1 around cx; 3-tone shading
    const TR=(cx,y0,y1,hw0,hw1,base,lt,dk)=>{for(let y=y0;y<=y1;y++){const hw=Math.round(hw0+(hw1-hw0)*(y-y0)/Math.max(1,y1-y0));for(let x=cx-hw;x<cx+hw;x++){const u=(x-(cx-hw))/(2*hw);P(x,y,u<.22?lt:u>.74?dk:base)}}};
    fn({P,R,E,SE,L,T,TR,w,h,g});
    if(ink)outline(a,ink);
    return a;
  }
  const reg=(name,w,h,fn,scale,feet,ink)=>{pics[name]=build(w,h,fn,ink);meta[name]={scale,feet:feet??(h-2)};return pics[name]};
  const crystal=(P,x,y,h,c1,c2)=>{for(let k=0;k<h;k++){const wd=k<1?1:k>h-2?1:2;for(let i=0;i<wd;i++)P(x+i,y+k,i?c2:c1)}};

  /* ---------- Kaedryn: Shadar-kai, hooded shadow-weaver with twin shadow daggers ---------- */
  function kaedryn(f){return build(32,32,({P,R,E,SE,L,TR})=>{
    const by=f?1:0,cl='#3b2a68',cl2='#2a1d4d',cl3='#1a1033',trim='#a070ff',glow='#e2c8ff',skin='#cfc9e2',skin2='#a9a2c6',hair='#f0eefb';
    [[4,22],[7,26],[25,26],[28,21],[26,13],[5,14]].forEach(([x,y],i)=>{const v=(i+f)%2;P(x,y-v,'#6a45b8');P(x+1,y+1-v,'#3b2878')});
    TR(16,13+by,27+by,6,13,cl,'#54408a',cl3);
    for(let y=14;y<=26;y+=3){P(15,y+by,trim);P(16,y+by,trim)}
    R(3+0,26+by,0,0,cl);for(let x=3;x<29;x++){if((x+f)%3)P(x,27+by,cl3);P(x,26+by,x%4<2?trim:cl2)}
    // legs/boots peeking out
    const lo=f?1:0;R(11+lo,28,4,2,'#150f26');R(18-lo,28,4,2,'#150f26');
    // sleeves + hands + daggers
    R(8,15+by,4,6,cl2);R(20,15+by,4,6,cl2);
    P(8,21+by,skin);P(9,21+by,skin);P(22,21+by,skin);P(23,21+by,skin);
    L(7,20+by,3,11+by,'#f2e6ff');L(8,20+by,4,11+by,'#b88cff');L(24,20+by,28,11+by,'#f2e6ff');L(23,20+by,27,11+by,'#b88cff');
    P(2,10+by,'#ffffff');P(28,10+by,'#ffffff');P(3,12+by,glow);P(27,12+by,glow);
    // hood
    SE(16,8+by,7,7.4,'#32245a','#46347c',cl3);
    for(let y=0;y<4;y++){const hw=1+y;for(let x=16-hw;x<16+hw;x++)P(x,y+by-1,y<2?cl2:'#32245a')}
    E(16,9+by,3.9,4.4,'#0b0716');
    R(13,11+by,6,2,skin);P(13,11+by,skin2);P(18,11+by,skin2);R(15,13+by,2,1,skin2);
    P(14,9+by,glow);P(15,9+by,'#9b6bff');P(18,9+by,glow);P(17,9+by,'#9b6bff');
    // pointed ears + silver hair
    P(10,10+by,skin);P(9,9+by,skin);P(8,8+by,skin);P(22,10+by,skin);P(23,9+by,skin);P(24,8+by,skin);
    R(11,12+by,1,3,hair);R(20,12+by,1,3,hair);R(10,13+by,1,2,hair);R(21,13+by,1,2,hair);
    // clasp
    P(15,13+by,'#ffd24a');P(16,13+by,'#ffd24a');
  })}

  /* ---------- Dar'gath: Gith monk, ochre skin, saffron gi, ki-wreathed fists ---------- */
  function dargath(f){return build(32,32,({P,R,E,SE,L,TR})=>{
    const by=f?1:0,sk='#cdbd4f',sk2='#a6962f',skL='#e6d777',gi='#e8801c',gi2='#b25a10',giL='#ffa73a',sash='#7a1c24',pant='#d9b24a',pant2='#a8822a',wrap='#efe6cf',hair='#1b1522',ki='#8ff3ff',kiG='#ffe07d';
    // legs: wide martial stance
    const sp=f?1:0;
    for(let y=22;y<=28;y++){const o=Math.round((y-22)*.55)+sp;R(16-5-o,y,5,1,pant);R(16+o,y,5,1,pant);P(16-5-o,y,pant2);P(16+o+4,y,pant2)}
    R(7-sp,28,6,2,'#6a4a2a');R(19+sp,28,6,2,'#6a4a2a');R(7-sp,27,6,1,wrap);R(19+sp,27,6,1,wrap);
    // torso gi with open chest, sash
    TR(16,13+by,21+by,7,5,gi,giL,gi2);
    for(let y=13;y<=18;y++){const w=Math.max(0,3-Math.floor((y-13)/2));R(16-w,y+by,w*2,1,sk)}
    R(11,21+by,10,2,sash);R(20,22+by,2,4,sash);P(21,26+by,'#5a1218');
    // shoulders + arms raised in guard
    R(8,14+by,3,3,sk);R(21,14+by,3,3,sk);
    R(6,12+by,3,9,sk);R(23,12+by,3,9,sk);R(6,16+by,3,5,wrap);R(23,16+by,3,5,wrap);P(6,16+by,'#cfc6aa');P(25,16+by,'#cfc6aa');
    R(6,10+by,3,3,skL);R(23,10+by,3,3,skL);
    const pulse=f?1:0;
    E(7.5,9+by,3+pulse*.6,3+pulse*.6,'#35c4de');E(7.5,9+by,2,2,ki);P(7,8+by,'#fff');E(24.5,9+by,3+pulse*.6,3+pulse*.6,'#35c4de');E(24.5,9+by,2,2,ki);P(24,8+by,'#fff');
    P(3,6+by-pulse,kiG);P(11,5+by+pulse,kiG);P(28,6+by-pulse,kiG);P(20,5+by+pulse,kiG);
    // head: gaunt, pointed ears, topknot
    SE(16,8+by,4.6,5.3,sk,skL,sk2);
    P(10,8+by,sk);P(9,7+by,sk);P(8,6+by,sk);P(7,5+by,sk);P(22,8+by,sk);P(23,7+by,sk);P(24,6+by,sk);P(25,5+by,sk);
    R(12,2+by,9,2,hair);E(16,0.5+by,2.2,2,hair);
    R(13,7+by,3,1,'#5a4a14');R(17,7+by,3,1,'#5a4a14');
    P(14,8+by,'#120a0a');P(15,8+by,'#d83a2a');P(18,8+by,'#120a0a');P(17,8+by,'#d83a2a');
    P(16,10+by,sk2);P(13,10+by,sk2);P(19,10+by,sk2);R(15,12+by,3,1,'#5a3a14');
  })}

  /* ---------- Thorne Thunderhoof: Bariaur bard (ram horns, goat-quadruped body, lute) ---------- */
  function thorne(f){return build(40,32,({P,R,E,SE,L})=>{
    const fur='#a35e30',furL='#c47a40',furD='#6e3a1c',hoof='#241610',cream='#efe3c2',tunic='#27b86a',tunicD='#1a8a4e',gold='#f5c542',cape='#c83a32',capeD='#8f2420',skin='#e8b68a';
    const bob=f?1:0;
    // tail
    R(3,17,3,2,furD);P(2,16,cream);P(2,15,cream);P(3,18,cream);
    // legs (hind pair back, fore pair front), diagonal gait
    const legs=[[8,f?-1:0],[12,f?0:-1],[20,f?0:-1],[24,f?-1:0]];
    legs.forEach(([x,lift],i)=>{R(x,22,3,6+lift,i%2?furD:fur);R(x,27+lift,3,2,cream);R(x,29+lift,3,1,hoof);if(lift<0)R(x,29+lift,3,1,hoof)});
    // barrel body
    SE(16,19+bob,11,5.6,fur,furL,furD);
    SE(25,17+bob,5.2,5,fur,furL,furD);
    R(12,23+bob,10,1,'#d8b48a');
    // cape trailing behind
    for(let y=9;y<=22;y++){const w=3+Math.round((y-9)*.7);R(21-w,y+bob,w,1,y%4===0?capeD:cape)}
    // torso (tunic) rising from the front
    R(21,10+bob,10,8,tunic);R(21,10+bob,2,8,'#4fe08e');R(29,10+bob,2,8,tunicD);R(21,16+bob,10,1,gold);P(25,10+bob,gold);P(26,11+bob,gold);P(27,12+bob,gold);
    R(21,13+bob,10,1,gold);
    // arm strumming lute
    R(26,13+bob,5,2,skin);
    E(33,16+bob,4.4,3.7,'#c47a2c');E(33,16+bob,3,2.4,'#a85f1e');E(33,16+bob,1.3,1.3,'#2a1408');R(32,19+bob,3,1,'#6a3a14');
    L(35,14+bob,38,7+bob,'#5a3a1a');L(36,14+bob,39,7+bob,'#8a5a2a');R(37,5+bob,3,3,'#3a2210');P(34,16+bob,'#fff0b0');P(36,15+bob,'#fff0b0');
    // head
    SE(26,5+bob,4.5,4.7,skin,'#f6cfa6','#c08c62');
    P(28,5+bob,'#1b1210');P(28,4+bob,'#1b1210');P(29,5+bob,'#1b1210');P(30,7+bob,'#c08c62');P(30,8+bob,'#c08c62');R(28,9+bob,3,2,'#5a3a1a');
    R(22,0+bob,8,3,'#4d311c');P(22,2+bob,'#4d311c');P(22,3+bob,'#4d311c');P(23,4+bob,'#4d311c');P(24,-1,'#4d311c');
    // ram horns: big curled spiral
    const horn=[[26,2],[24,1],[22,0],[20,1],[19,3],[18,5],[18,7],[19,9],[21,10],[22,9]];
    horn.forEach(([x,y],i)=>{const yy=y+bob,c1=i%3===2?'#b8a77c':cream,c2=i%3===2?'#a09068':'#d8cba4';P(x,yy,c1);P(x,yy+1,c2);P(x+1,yy,c2);P(x-1,yy+1,c1)});
    P(21,4+bob,cream);P(21,5+bob,'#d8cba4');P(20,3+bob,cream);
    // bardic hat feather
    L(23,-0,19,-1,'#ff5a8a');
    // musical shimmer
    const n=f?0:1;
    const note=(x,y)=>{P(x,y,'#ffe066');P(x+1,y,'#ffe066');P(x+1,y-1,'#ffe066');P(x+1,y-2,'#ffe066');P(x+2,y-2,'#ffe066')};
    note(31,3+n);note(36,22-n);P(30,9-n,'#ffe066');P(38,15+n,'#fff0b0');
  })}

  /* ---------- Cog (Modron fixer) — mod27: drawn alone; SecUnit is its own independent entity (secunit0/1) ---------- */
  function cog(f){return build(32,32,({P,R,E,SE,L})=>{
    const br='#cf9440',brL='#f0c878',brD='#8a5a22',brDD='#5e3d16',steel='#c5cbd6',steelD='#7d8798',cy='#5ce1e6',cyD='#1c8fa0';
    const bob=f?1:0;
    // Modron — cubic brass body, big lens eye, stubby clockwork wings
    const ox=7;
    // wings (back)
    R(ox-3,10+bob,4,7,brD);R(ox-3,11+bob,4,1,brL);R(ox-3,13+bob,4,1,brDD);R(ox-3,15+bob,4,1,brDD);P(ox-2,12+bob,steel);
    R(ox+18,10+bob,4,7,brD);R(ox+18,11+bob,4,1,brL);R(ox+18,13+bob,4,1,brDD);R(ox+18,15+bob,4,1,brDD);P(ox+20,12+bob,steel);
    // legs
    const lo=f?1:0;
    R(ox+4,23+bob,4,5-lo,brD);R(ox+4,28-lo,5,2,brDD);R(ox+11,23+bob,4,4+lo,brD);R(ox+11,27+lo,5,3-lo,brDD);
    // torso cube
    R(ox+1,13+bob,16,10,br);R(ox+1,13+bob,16,2,brL);R(ox+1,13+bob,2,10,brL);R(ox+15,13+bob,2,10,brD);R(ox+1,21+bob,16,2,brD);
    SE(ox+9,18+bob,3.8,3.8,brD,br,brDD);
    for(let k=0;k<8;k++){const a=k*Math.PI/4+(f?.4:0);P(ox+9+Math.round(Math.cos(a)*4.4),18+bob+Math.round(Math.sin(a)*4.4),brDD)}
    E(ox+9,18+bob,1.4,1.4,cy);P(ox+9,17+bob,'#fff');
    P(ox+3,15+bob,brDD);P(ox+14,15+bob,brDD);P(ox+3,21+bob,brDD);P(ox+14,21+bob,brDD);
    // head cube with big lens
    R(ox+3,3+bob,12,9,br);R(ox+3,3+bob,12,2,brL);R(ox+3,3+bob,2,9,brL);R(ox+13,3+bob,2,9,brD);R(ox+3,10+bob,12,2,brD);
    E(ox+9,7.5+bob,3.6,3.6,'#0d2230');E(ox+9,7.5+bob,2.5,2.5,cyD);E(ox+9,7.5+bob,1.7,1.7,cy);P(ox+8,6+bob,'#fff');P(ox+9,6+bob,'#d8ffff');
    R(ox+9,0+bob,1,3,steel);P(ox+8,0+bob,brL);P(ox+10,0+bob,brL);P(ox+9,-1,brL);
    // arms; right arm lifts a wrench
    R(ox-2,15+bob,4,2,brD);P(ox-3,16+bob,steel);
    R(ox+16,15+bob,4,2,brD);
    R(ox+20,5+bob,2,12,steel);R(ox+20,5+bob,1,12,'#e9edf5');
    R(ox+19,2+bob,4,3,steel);P(ox+20,2+bob,'#00000000');R(ox+20,2+bob,2,2,'#0b0a14');P(ox+19,2+bob,steelD);P(ox+22,2+bob,steelD);
    P(ox+20,0+bob+(f?1:0),cy);P(ox+22,1+bob,'#fff');
  })}

  /* ---------- SecUnit (Battle Smith Steel Defender): steel-grey construct mastiff, side view facing right ---------- */
  function secunit(f){return build(26,22,({P,R,L})=>{
    const sb='#8fa3ba',sL='#c9d8e8',sD='#52637a',sDD='#33405a',cy='#5ce1e6',cyL='#d8ffff',brass='#c98f3a';
    const bob=f?1:0;
    // legs: diagonal pairs alternate between frames
    const lg=[[5,f?-1:0,0],[8,f?0:-1,1],[15,f?0:-1,1],[18,f?-1:0,0]];
    lg.forEach(([x,l,back])=>{R(x,14,2,6+l,back?sD:sb);R(x,20+l,3,1,sDD);if(!back)P(x,15,sL)});
    // tail with glowing tip
    L(4,10+bob,2,6+bob,'#7d8798');L(2,6+bob,1,4+bob,'#7d8798');P(1,3+bob,cy);P(0,3+bob,cyL);
    // body plates
    R(3,9+bob,16,7,sb);R(3,9+bob,16,2,sL);R(3,14+bob,16,2,sD);
    R(4,11+bob,14,1,sD);
    for(let x=5;x<18;x+=3)P(x,12+bob,sDD);
    // glowing arcane core in the chest
    R(9,11+bob,4,3,cy);P(10,12+bob,cyL);P(11,11+bob,'#fff');R(8,10+bob,6,1,sDD);
    // brass collar with antenna crystal
    R(16,7+bob,3,4,brass);P(17,7+bob,'#f0c878');P(17,4+bob,cy);P(18,3+(f?1:0),cyL);P(16,5+bob,cy);
    // mastiff head, heavy brow, muzzle
    R(17,6+bob,7,7,sb);R(17,6+bob,7,2,sL);R(17,6+bob,2,7,sL);
    R(19,4+bob,3,2,sD);P(20,4+bob,sDD);
    R(22,10+bob,4,3,sD);R(22,10+bob,4,1,sb);P(25,10+bob,'#1b2230');
    P(21,8+bob,'#ff4a3a');P(22,8+bob,'#ffd0c4');
    R(22,13+bob,3,1,sDD);
  })}

  /* ---------- Ocosc: Earth Genasi, craggy slate body with glowing amber mineral veins ---------- */
  function ocosc(f){return build(34,32,({P,R,E,SE,L,TR})=>{
    const st='#857b6c',stL='#aaa08c',stD='#4d463c',crack='#26211c',am='#ffb133',amL='#ffe58a',amD='#c47a12',wood='#6a4524';
    const by=f?1:0;
    // thick stone legs + feet
    const lo=f?1:0;
    SE(12,25,4.6,4,st,stL,stD);SE(22,25,4.6,4,st,stL,stD);
    R(8,28-lo,8,3,stD);R(18,28+lo-1,8,3,stD);R(8,28-lo,8,1,stL);R(18,27+lo,8,1,stL);
    // torso
    TR(17,13+by,23+by,8,6,st,stL,stD);
    R(11,22+by,12,2,'#5c4128');P(16,22+by,am);P(17,22+by,amL);
    L(13,15+by,16,18+by,am);L(16,18+by,13,22+by,am);L(21,15+by,18,19+by,amD);P(14,16+by,amL);
    E(17,18+by,1.6,1.6,am);P(17,17+by,amL);
    // shoulders (big rocks) with crystals
    SE(8,15+by,5,4.4,st,stL,stD);SE(26,15+by,5,4.4,st,stL,stD);
    crystal(P,6,8+by,6,am,amL);crystal(P,9,10+by,4,amD,am);crystal(P,25,9+by,5,am,amL);crystal(P,28,11+by,3,amD,am);
    // left arm + fist
    R(3,17+by,4,8,st);R(3,17+by,1,8,stL);R(6,17+by,1,8,stD);SE(5,26+by,3.2,3,st,stL,stD);L(4,19+by,5,23+by,am);
    // right arm + maul
    R(27,17+by,4,6,st);R(30,17+by,1,6,stD);SE(29,24+by,3,2.8,st,stL,stD);
    R(28,8+by,2,16,wood);P(28,12+by,'#8a6034');P(29,18+by,'#8a6034');
    R(23,1+by,10,7,st);R(23,1+by,10,2,stL);R(23,6+by,10,2,stD);R(26,3+by,4,3,am);P(27,4+by,amL);P(23,3+by,crack);P(32,5+by,crack);
    // head
    SE(17,8+by,5.4,5.6,st,stL,stD);
    crystal(P,13,0+by,5,am,amL);crystal(P,16,-1,4,amD,am);crystal(P,19,0+by,5,am,amL);crystal(P,22,2+by,3,amD,am);
    R(13,7+by,3,1,stD);R(18,7+by,3,1,stD);P(14,8+by,amL);P(15,8+by,am);P(19,8+by,am);P(20,8+by,amL);
    P(17,5+by,crack);P(18,6+by,crack);P(15,11+by,crack);P(16,11+by,crack);P(17,11+by,crack);P(12,10+by,amD);P(21,10+by,amD);
  })}

  /* ---------- One of Many: Myconid druid ---------- */
  function many(f){return build(32,32,({P,R,E,SE,L})=>{
    const cap='#8e50b8',capL='#b985dc',capD='#5c2f7e',spot='#f6edd2',stalk='#e9dec4',stL='#f8f1de',stD='#c6b894',gill='#d9c4a0',gillD='#9a7f9c',wood='#6b4423',woodL='#8c6034',teal='#4fe3b4',tealL='#b4ffe6';
    const by=f?1:0;
    // staff (left), gnarled with crook and glowing orb
    for(let y=6;y<=29;y++)P(5+((y*7)%5===0?1:0),y+by,y%6<3?wood:woodL);
    E(6,5+by,3,3,wood);E(6,5+by,1.5,1.5,'#00000000');
    E(7,3+by,1.7,1.7,teal);P(6,2+by,tealL);P(7,2+by,tealL);
    // stalk
    R(11,15+by,10,9,stalk);R(11,15+by,2,9,stL);R(19,15+by,2,9,stD);
    R(10,23+by,12,4,stalk);R(10,23+by,2,4,stL);R(20,23+by,2,4,stD);
    P(13,21+by,stD);P(19,19+by,stD);P(16,24+by,stD);P(12,25+by,stD);
    // eyes + mouth
    P(14,18+by,'#10382e');P(14,17+by,teal);P(18,18+by,'#10382e');P(18,17+by,teal);P(16,21+by,'#9a8a68');P(15,21+by,'#9a8a68');
    // arms
    R(8,17+by,3,5,stalk);R(8,17+by,1,5,stL);R(21,17+by,3,6,stalk);R(23,17+by,1,6,stD);P(7,19+by,stL);P(8,22+by,stD);
    // feet/roots
    const lo=f?1:0;R(11,27,4,3-lo,'#b8a67e');R(17,27,4,2+lo,'#b8a67e');P(10,29,'#9a8a68');P(21,29,'#9a8a68');
    // cap (big dome) with gills underside
    for(let y=1;y<=13;y++)for(let x=2;x<=29;x++){
      const dx=(x+.5-15.5)/13.6,dy=(y+.5-13.5)/12.6;
      if(dx*dx+dy*dy<=1){const t=-.62*dx-.78*dy;P(x,y+by,t>.5?capL:t<-.55?capD:cap)}
    }
    R(3,13+by,26,1,capD);
    for(let x=4;x<=27;x++){P(x,14+by,x%2?gill:gillD)}
    for(let x=6;x<=25;x++){P(x,15+by,x%2?gillD:gill)}
    [[9,6,2.4,1.8],[16,3.6,2.4,1.7],[22,7,2.6,1.8],[12,10,1.4,1.1],[26,10,1.2,1],[5,10,1.2,1],[19,11,1.2,1]].forEach(([x,y,rx,ry])=>E(x,y+by,rx,ry,spot));
    // spore motes
    const m=f?1:0;
    [[3,14],[27,6],[29,17],[9,2],[24,22],[2,24]].forEach(([x,y],i)=>{const yy=y-(i+f)%2*2;P(x,yy,i%2?teal:tealL);P(x+1,yy+1,'#2a9c7c')});
    P(15,0+m,tealL);P(22,1,teal);
  })}

  const companions={comp_kaedryn:[kaedryn,32,32,1.65,29],comp_dargath:[dargath,32,32,1.65,29],comp_thorne:[thorne,40,32,1.55,29],comp_cog:[cog,32,32,1.45,29],comp_ocosc:[ocosc,34,32,1.6,30],comp_many:[many,32,32,1.65,29]};
  for(const [name,[fn,w,h,scale,feet]] of Object.entries(companions)){
    for(const f of [0,1]){pics[name+f]=fn(f)}
    meta[name]={scale,feet,w,h};meta[name+'0']=meta[name+'1']=meta[name];
  }

  // mod27: independent SecUnit sprite (2 walk frames)
  for(const f of [0,1])pics['secunit'+f]=secunit(f);
  meta.secunit={scale:1.55,feet:21,w:26,h:22};meta.secunit0=meta.secunit1=meta.secunit;

  /* ---------- consumable icons (16x16) ---------- */
  const potion=(liq,liqL,glass,cork,mark)=>({rows:[
    '................',
    '.....kkkkkk.....',
    '.....kcCCck.....',
    '......kggk......',
    '......kgwk......',
    '.....kgggwk.....',
    '....kgLLLLgk....',
    '...kgLLmmLLgk...',
    '...kglLmmlLgk...',
    '...kgllmlllgk...',
    '...kgllmmllgk...',
    '...kgllllllgk...',
    '....kgllllgk....',
    '.....kkkkkk.....',
    '................',
    '................'],map:{k:'#0b0a14',g:glass,l:liq,L:liqL,c:cork,C:'#a77a3c',w:'#ffffff',m:mark}});
  const stampIcon=(name,{rows,map})=>{const a=mk(16,16),g=a.getContext('2d');rows.forEach((r,j)=>{for(let i=0;i<r.length;i++){const v=map[r[i]];if(v){g.fillStyle=v;g.fillRect(i,j,1,1)}}});pics[name]=a};
  stampIcon('tonic_haste',potion('#4fd6ff','#b5f1ff','#cfe6f0','#8a5a2a','#ffffff'));
  stampIcon('elixir_might',potion('#ff6a2a','#ffb066','#e8d6cc','#8a5a2a','#ffe07a'));
  stampIcon('salve_ward',{rows:[
    '................',
    '................',
    '....kkkkkkkk....',
    '...kccccccccck..',
    '...kCCCCCCCCk...',
    '..kkggggggggkk..',
    '..kgssssssssgk..',
    '..kgsSSSSSSsgk..',
    '..kgsSSyySSsgk..',
    '..kgsSyYYySsgk..',
    '..kgsSSyySSsgk..',
    '..kgssssssssgk..',
    '...kggggggggk...',
    '....kkkkkkkk....',
    '................',
    '................'],map:{k:'#0b0a14',c:'#6b6f80',C:'#8a8fa2',g:'#9aa0b4',s:'#c8ccd9',S:'#9a9fb4',y:'#ffd24a',Y:'#fff3a8'}});

  /* ---------- Boss art (40x40 and larger) ---------- */
  const B={};
  B.necromancer=f=>build(40,42,({P,R,E,SE,L,TR})=>{
    const by=f?1:0,rb='#2d1b4e',rbL='#4a3080',rbD='#150c28',bone='#ece6d0',boneD='#b8b095',grn='#7fff8a',grnD='#2fa84a';
    TR(20,14+by,40,8,15,rb,rbL,rbD);
    for(let x=6;x<34;x++){P(x,40,bone);if(x%3)P(x,39,boneD)}
    for(let y=18;y<=25;y+=2)R(16,y+by,8,1,boneD);R(19,17+by,2,10,boneD);
    // pauldrons (bone)
    SE(9,16+by,3.6,3,bone,'#fffbe8',boneD);SE(31,16+by,3.6,3,bone,'#fffbe8',boneD);
    // hood + skull face
    SE(20,10+by,8,8,'#1f1238','#30205a','#0e0720');
    E(20,11+by,4.8,5.4,bone);R(16,15+by,8,2,bone);for(let x=16;x<24;x+=2)P(x,16+by,'#40304a');
    R(16,9+by,3,3,'#0b0714');R(21,9+by,3,3,'#0b0714');P(17,10+by,grn);P(22,10+by,grn);P(16,9+by,grnD);P(23,9+by,grnD);P(20,13+by,'#40304a');
    // staff with skull and green flame
    R(33,12+by,2,28,'#5a4630');E(34,9+by,3,3.2,bone);P(33,9+by,'#0b0714');P(35,9+by,'#0b0714');P(34,11+by,'#40304a');
    E(34,4+by,2.4,3.4,grnD);E(34,4+by,1.4,2.4,grn);P(34,2+by-(f?1:0),'#d8ffd8');
    // left hand + soul orb
    R(7,22+by,3,3,'#cfc7b0');E(6,19+by-(f?1:0),3,3,'#2fa84a');E(6,19+by-(f?1:0),1.6,1.6,grn);
    [[2,28],[36,26],[4,34],[30,32]].forEach(([x,y],i)=>{P(x,y-(i+f)%2*2,'#a8f0b8');P(x,y+1-(i+f)%2*2,'#5ac078')});
  });
  B.terista=f=>build(40,42,({P,R,E,SE,L,TR,g})=>{
    const by=f?1:0,leather='#242030',leatherL='#3e3858',gold='#e8c040',skin='#f3dcc4',hair='#eef0fb',hairD='#b9bfd8',steel='#dfe6f2';
    // halo
    for(let a=0;a<28;a++){const t=a/28*Math.PI*2;P(20+Math.cos(t)*7,2+by+Math.sin(t)*2,'#ffe27a')}
    // long hair
    TR(20,8+by,26,7,9,hair,'#ffffff',hairD);
    // torso (leather) + gold trim
    TR(20,14+by,26,6,7,leather,leatherL,'#14111e');
    R(14,17+by,12,1,gold);R(19,14+by,2,12,gold);
    // head
    SE(20,9+by,4.4,5,skin,'#fff0e0','#d6b79a');
    R(14,5+by,12,3,hair);R(13,6+by,2,9,hair);R(25,6+by,2,9,hair);
    P(18,9+by,'#3a2a6a');P(22,9+by,'#3a2a6a');P(17,8+by,'#2a1c50');P(23,8+by,'#2a1c50');P(20,12+by,'#c98a8a');
    // shoulders/arms and curved poison daggers
    R(11,15+by,4,3,leatherL);R(25,15+by,4,3,leatherL);R(9,18+by,3,7,leather);R(28,18+by,3,7,leather);
    P(9,25+by,skin);P(30,25+by,skin);
    [[8,24,2,12],[32,24,37,12]].forEach(([x0,y0,x1,y1])=>{const s=x1>x0?1:-1;L(x0+(s>0?1:0),y0+by,x1,y1+by,steel);L(x0+(s>0?1:0)+1,y0+by,x1+1,y1+by-0,'#7fe0a0');P(x1,y1-1+by,'#ffffff');P(x1+s,y1+2+by,'#7fe0a0')});
    // legs fade out (dither)
    TR(20,27+by,40,5,4,leather,leatherL,'#14111e');
    // fade: remove pixels in dithered pattern with increasing density
    for(let y=28;y<42;y++){const dens=(y-28)/14;for(let x=0;x<40;x++){if(((x*7+y*13+(f?5:0))%10)/10<dens*1.15){g.clearRect(x,y,1,1)}}}
    [[12,34],[27,37],[19,39]].forEach(([x,y])=>P(x,y,'#ffe27a'));
  },null);
  B.ooze=f=>build(44,40,({P,R,E,SE,L})=>{
    const gr='#3fae4a',grL='#8fe27a',grD='#1f6a34',slime='#9af08a';
    SE(22,26,19,13,gr,grL,grD);R(3,32,38,8,gr);R(3,32,3,8,grL);R(38,32,3,8,grD);R(5,38,34,2,grD);
    // vines
    [[8,14,2,2],[34,12,2,3],[22,8,0,0]].forEach(([x,y])=>{L(x,y+14,x-3+(f?1:0),y,'#2c5a22');L(x+1,y+14,x-2+(f?1:0),y,'#3f7a30');P(x-3+(f?1:0),y-1,'#9a6a40')});
    // debris inside: bones + skull
    R(10,26,6,1,'#e6dfc4');R(30,22,5,1,'#e6dfc4');E(31,29,2.4,2.2,'#e6dfc4');P(30,29,'#1f6a34');P(32,29,'#1f6a34');R(14,31,1,4,'#e6dfc4');
    // eyes + maw
    E(15,20,3.4,3.4,'#f2f8a0');E(15,20,2.2,2.2,'#d8e850');R(15,19,1,3,'#10300f');
    E(27,19,3.4,3.4,'#f2f8a0');E(27,19,2.2,2.2,'#d8e850');R(27,18,1,3,'#10300f');
    R(12,26,20,6,'#10301a');for(let x=13;x<32;x+=3){P(x,26,'#f0f0e0');P(x,27,'#f0f0e0');P(x+1,31,'#f0f0e0');P(x+1,30,'#f0f0e0')}
    // bubbles + drips
    [[8,22],[36,24],[20,12],[26,14]].forEach(([x,y],i)=>{E(x,y-(i+f)%2,1.6,1.6,slime);P(x-1,y-1-(i+f)%2,'#ffffff')});
    R(6,40-1,2,1,slime);
  });
  B.otyugh=f=>build(44,42,({P,R,E,SE,L})=>{
    const sk='#6f8050',skL='#96aa6c',skD='#3e4c2c';
    // legs
    R(10,32,6,8,skD);R(28,32,6,8,skD);R(19,34,6,6,skD);R(9,39,8,2,'#2a3420');R(27,39,8,2,'#2a3420');R(18,39,8,2,'#2a3420');
    SE(22,26,14,11,sk,skL,skD);
    // warts
    [[12,20],[30,22],[16,33],[27,31],[9,27],[34,28]].forEach(([x,y])=>{P(x,y,skL);P(x+1,y,skD)});
    // maw
    E(22,29,9,5.5,'#2a0e1a');E(22,29,7,3.6,'#5a1a2c');for(let a=0;a<16;a++){const t=a/16*Math.PI*2;P(22+Math.cos(t)*8.4,29+Math.sin(t)*5,'#f2f2e2')}
    // eyestalk
    L(22,16,22,9,sk);L(23,16,23,9,skL);E(22.5,7,3.6,3.4,'#f4f0dc');E(22.5,7,1.7,1.7,'#c02a20');P(22,6,'#fff');
    // tentacles with leaf barbs
    const sw=f?1:0;
    [[9,24,-1],[35,24,1]].forEach(([x,y,s])=>{for(let k=0;k<12;k++){const px=x+s*Math.round(k*.9)+0,py=y-k*1;R(px,py+Math.round(Math.sin(k*.6+sw)*1.4),2,2,k%3?sk:skL)}
      const tx=x+s*10,ty=y-12;E(tx,ty,3,2.4,skD);P(tx-1,ty-1,'#c8d8a0');P(tx+s*2,ty,skL)});
    [[6,34,-1],[38,34,1]].forEach(([x,y,s])=>{for(let k=0;k<6;k++)R(x+s*k,y+Math.round(k*.3),2,2,skD)});
  });
  B.slaad=f=>build(44,44,({P,R,E,SE,L,TR})=>{
    const rd='#c2432c',rdL='#ec6a46',rdD='#852a1c',belly='#e8a070',claw='#f3e6c8';
    // legs
    R(11,32,7,8,rdD);R(26,32,7,8,rdD);R(8,40,10,3,rd);R(26,40,10,3,rd);[8,11,14,26,29,32].forEach(x=>P(x,43,claw));
    SE(22,26,11,11,rd,rdL,rdD);E(22,28,6,7,belly);
    // violet slaad egg in belly
    E(22,27,2.4,3,'#c9a0ff');P(21,26,'#ffffff');
    // arms
    R(6,18,5,16,rd);R(6,18,2,16,rdL);R(33,18,5,16,rd);R(36,18,2,16,rdD);
    [[5,34],[8,35],[34,34],[37,35]].forEach(([x,y])=>{P(x,y,claw);P(x,y+1,claw);P(x,y+2,claw)});
    // head
    SE(22,11,10,7,rd,rdL,rdD);
    R(13,13,18,1,'#2a0a0a');for(let x=14;x<30;x+=2){P(x,14,claw);P(x,12,claw)}
    E(15,7,2.6,2.6,'#ffe14a');E(29,7,2.6,2.6,'#ffe14a');R(15,5,1,5,'#1a0a0a');R(29,5,1,5,'#1a0a0a');
    [[16,2],[19,0],[22,-1],[25,0],[28,2]].forEach(([x,y])=>{P(x,y+3+(f?0:0),rdL);P(x,y+4,rd)});
    [[12,20],[30,18],[26,32],[16,31],[20,22]].forEach(([x,y])=>P(x,y,rdD));
    P(40,2,'#ff9a3a');P(3,4,'#ff9a3a');
  });
  B.hezrou=f=>build(44,46,({P,R,E,SE,L,TR})=>{
    const ol='#6f805a',olL='#98ab78',olD='#3f4c34',pale='#b4b494',horn='#e0d8b8';
    R(10,34,8,9,olD);R(28,34,8,9,olD);R(7,42,12,3,ol);R(27,42,12,3,ol);
    SE(22,28,14,13,ol,olL,olD);E(22,31,8,8,pale);for(let y=26;y<38;y+=3)R(16,y,12,1,'#9a9a7c');
    // spines
    [[10,14],[14,10],[30,10],[34,14]].forEach(([x,y])=>{crystal(P,x,y,5,'#4a5638','#6a7a52')});
    // arms (thick) with claws
    R(3,20,7,18,ol);R(3,20,2,18,olL);R(36,20,7,18,ol);R(41,20,2,18,olD);
    [[3,38],[6,39],[36,38],[39,39]].forEach(([x,y])=>{R(x,y,2,3,horn)});
    // head, horns, mouth
    SE(22,12,11,8,ol,olL,olD);
    L(12,6,6,-1,horn);L(13,6,7,-1,horn);L(32,6,38,-1,horn);L(31,6,37,-1,horn);P(6,-1,'#ffffff');P(38,-1,'#ffffff');
    E(16,9,2.2,2.2,'#ff5030');E(28,9,2.2,2.2,'#ff5030');P(15,8,'#ffd0a0');P(27,8,'#ffd0a0');
    R(13,15,18,3,'#220a0a');for(let x=14;x<30;x+=2){P(x,15,'#f2eed8');P(x,17,'#f2eed8')}
    [[16,22],[28,25],[14,32],[30,34]].forEach(([x,y])=>{P(x,y,olD);P(x+1,y,olL)});
    // stench fumes
    [[2,10],[40,8],[1,28],[42,30]].forEach(([x,y],i)=>{const yy=y-(i+f)%2*3;P(x,yy,'#a8f070');P(x+1,yy-1,'#7ad84a');P(x,yy-2,'#c8ff98')});
  });
  B.stalker=f=>build(40,44,({P,R,E,L,g})=>{
    const W='#e6f4ff',Wm='#9fd0f4',Wd='#5a8ccc',cy='#8ff3ff';
    g.globalAlpha=.9;
    // funnel of whirling arcs
    for(let k=0;k<9;k++){const y=44-3-k*4,rad=3+k*1.55,ph=(k*1.1+(f?1.3:0));for(let a=0;a<22;a++){const t=a/22*Math.PI*2+ph;const x=20+Math.cos(t)*rad,yy=y+Math.sin(t)*rad*.28;if(Math.sin(t)>-.2)P(x,yy,k%2?Wm:W);else P(x,yy,Wd)}}
    // faint humanoid core
    g.globalAlpha=.45;E(20,11,5.4,5.8,Wm);R(14,17,12,12,Wm);R(10,18,4,9,Wm);R(26,18,4,9,Wm);
    g.globalAlpha=1;
    E(17.5,10,1.6,1.9,'#ffffff');E(22.5,10,1.6,1.9,'#ffffff');P(17,10,cy);P(23,10,cy);
    // lightning arcs
    [[3,6],[34,16],[6,26]].forEach(([x,y],i)=>{const o=(i+f)%2;L(x,y,x+3,y+3+o,cy);L(x+3,y+3+o,x+1,y+6,cy);L(x+1,y+6,x+4,y+10,cy)});
  },null);
  B.husk=f=>build(44,48,({P,R,E,SE,L,TR})=>{
    const rb='#ddd6bc',rbL='#f6f1de',rbD='#a49c80',gold='#d4aa30',skin='#7f9280',skinD='#566656',hair='#eeeeea',hairD='#b0b0a8',grn='#9dff6a';
    // frayed lower robe fading into wisps
    TR(22,18+(f?1:0),44,9,15,rb,rbL,rbD);
    for(let x=7;x<37;x++){if((x+f)%3===0)R(x,45,1,2,'#a49c80');if((x+f)%4===0)P(x,47,'#6f8a62')}
    R(14,26,16,2,gold);R(21,18,2,26,gold);
    // wild hair
    TR(22,6,26,12,15,hair,'#ffffff',hairD);
    [[5,14],[3,20],[39,16],[41,22]].forEach(([x,y],i)=>{L(x,y,x+4-(i%2)*8,y-6+(f?1:0),hair)});
    // head: ghoul face
    SE(22,10,5.4,6.2,skin,'#a5bba4',skinD);
    E(19,9,1.8,2,'#0a140a');E(25,9,1.8,2,'#0a140a');P(19,9,grn);P(25,9,grn);P(18,8,grn);P(26,8,grn);
    R(19,13,6,2,'#1a2418');for(let x=19;x<25;x+=2)P(x,13,'#e8e8d8');P(22,11,skinD);
    // arms raised with claws
    R(7,20,4,10,rb);R(33,20,4,10,rb);R(6,12,3,10,skin);R(35,12,3,10,skin);
    [[5,8],[7,7],[9,8],[34,8],[36,7],[38,8]].forEach(([x,y])=>{L(x,y+4,x,y,'#d8d2b8')});
    E(7,10,4,4,'rgba(157,255,106,.35)');E(37,10,4,4,'rgba(157,255,106,.35)');
    // broken sun pendant
    E(22,20,2,2,gold);P(20,20,gold);P(24,20,gold);P(22,18,gold);P(22,22,gold);P(22,20,'#0a140a');
    [[1,30],[42,32],[3,40],[40,42]].forEach(([x,y],i)=>{const yy=y-(i+f)%2*3;P(x,yy,grn);P(x+1,yy+1,'#4a9a30')});
  });
  B.rat_king=f=>build(44,44,({P,R,E,L})=>{const rb='#302039',dk='#1b1229',lt='#64516c',gd='#e89632',pk='#fc1aa0',pu='#9339db';E(22,30,15,12,dk);E(22,26,13,10,rb);E(22,15,9,8,lt);E(15,10,3,3,'#d3547c');E(29,10,3,3,'#d3547c');P(19,14,pk);P(25,14,pk);R(16,5,12,4,gd);P(18,4,'#ffdb65');P(22,3,'#eb76ff');P(26,4,'#ffdb65');E(22,24,4,4,pu);R(7,20+f,5,10,rb);R(32,20-f,5,10,rb);});
  const bossDefs={rat_king:[44,1.8],necromancer:[42,1.75],terista:[42,1.75],ooze:[40,1.85],otyugh:[42,1.85],slaad:[44,1.75],hezrou:[46,1.75],stalker:[44,1.75],husk:[48,1.65]};
  for(const [id,[h,scale]] of Object.entries(bossDefs)){
    for(const f of [0,1]){const a=B[id](f);pics['boss_'+id+f]=a}
    const a0=pics['boss_'+id+'0'];
    meta['boss_'+id]={scale,feet:a0.height-3,w:a0.width,h:a0.height};
  }

  /* aspect-fit portrait of any registered sprite onto a fresh canvas (tavern rows, cut-scenes) */
  Art.portrait=(name,w,h)=>{
    const src=pics[name+'0']||pics[name];const c=mk(w,h),g=c.getContext('2d');g.imageSmoothingEnabled=false;
    if(!src)return c;
    const s=Math.max(1,Math.floor(Math.min(w/src.width,h/src.height)*4)/4);
    const dw=Math.round(src.width*Math.min(w/src.width,h/src.height)),dh=Math.round(src.height*Math.min(w/src.width,h/src.height));
    g.drawImage(src,Math.round((w-dw)/2),h-dh,dw,dh);return c;
  };
})();
