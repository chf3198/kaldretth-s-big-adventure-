'use strict';
const scene=(()=>{
 const screen=document.getElementById('screen'), c=screen.getContext('2d'),cover=document.getElementById('cover'),city=new Image();
 city.src="/assets/img/hive-ward.png";
 const pics=Art.pics,reduce=window.matchMedia('(prefers-reduced-motion:reduce)').matches;
 const lanterns=[[139,84],[352,87],[842,84],[1153,96],[1333,84],[1460,181],[110,246],[295,344],[566,306],[1076,328],[1183,327],[1455,473],[84,490],[346,714],[507,716],[1134,724],[1441,694],[144,969],[577,983],[891,984],[1329,984]];
 let W,H,camX=0,camY=0,vignette,pxScale=1,coverX=0,coverY=0,coverW=0,coverH=0;
 const glowCache={};
 const round=Math.round;
 const draw=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(round(x),round(y),w,h)};
 const sprite=(img,x,y,scale=1,flip=false)=>{
   c.save();c.translate(round(x),round(y));if(flip)c.scale(-1,1);
   let w=round(img.width*scale),h=round(img.height*scale);
   c.drawImage(img,-round(w/2),-round(h/2),w,h);c.restore()
 };
 function light(x,y,r,color,alpha){
   if(alpha<=0)return;
   let cache=glowCache[color];
   if(!cache){
     cache=glowCache[color]=Art.mk(128);let g=cache.getContext('2d'),gradient=g.createRadialGradient(64,64,0,64,64,64);
     gradient.addColorStop(0,color);gradient.addColorStop(.24,color+'98');gradient.addColorStop(.57,color+'34');gradient.addColorStop(1,color+'00');g.fillStyle=gradient;g.fillRect(0,0,128,128)
   }
   c.save();c.globalAlpha=alpha;c.globalCompositeOperation='lighter';c.drawImage(cache,round(x-r),round(y-r),r*2,r*2);c.restore()
 }
 function star(x,y,r,col='#ffe391'){
   r=Math.ceil(r);if(r<1)return;
   draw(x-r,y,r*2+1,1,col);draw(x,y-r,1,r*2+1,col);
   if(r>2){draw(x-1,y-1,3,3,'#fff5b2');draw(x,y,1,1,'#ffffff')}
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
      coverY=r.top/pxScale+(r.height/pxScale-coverH)*pos[1]/100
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
      draw(x,y,k>.93?2:1,k>.75?2:1,k>.46?'#ff9a38':'#ffd47a')
    }
    c.globalAlpha=1;
    for(let [x,y,p] of [[1183,365,0],[1146,639,2.4],[1271,578,4.8],[1100,814,6.2],[1320,362,8]]){
      let b=(t+p)%9.9;if(b<.77)star(px(x),py(y),Math.sin(Math.PI*b/.77)*4)
    }
 }
 function shadow(x,y,w=19,h=6,a=.55){
   c.save();c.fillStyle='#030613';c.globalAlpha=a;
   c.beginPath();c.ellipse(round(x),round(y),w,h,0,0,tau);c.fill();c.restore()
 }
 function rainLayer(t){
   if(reduce)return;
   let count=Math.min(220,W*H/1920);
   for(let i=0;i<count;i++){
     let [a,b,k,z]=rain[i];
     let lifetime=(t*(.56+z*.48)+b)%1;
     let x=(a*W-lifetime*76-camX*.32+3*W)%W,y=(lifetime*H-camY*.32+H*3)%H;
     c.globalAlpha=.07+.19*k;
     draw(x,y,1,3+Math.floor(z*4),'#c6e2ff');draw(x-1,y+4,1,4,'#9bbce8');
     if(i<39){
       let u=(t*(1.42+z)+a)%1,rx=round(b*W),ry=round(z*H);
       if(u<.53&&!blocked(rx+camX,ry+camY,0)){
         let xx=Math.floor(u*11);
         c.globalAlpha=.38*(1-u/.53);
         draw(rx-xx,ry,2,1,'#bcd7ef');draw(rx+xx,ry,2,1,'#bcd7ef');
         if(xx>1){draw(rx-1,ry+1,4,1,'#bcd7ef');draw(rx-1,ry-1,4,1,'#bcd7ef')}
       }
     }
   }c.globalAlpha=1
 }
 function text(str,x,y,size,color,bg=false){
    c.save();c.font=size+'px Hive,monospace';c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    let w=Math.ceil(c.measureText(str).width);
    x=round(limit(x,camX+w*.5+9,camX+W-w*.5-9));y=round(y);
    if(bg){draw(x-w/2-6,y-size*.64-1,w+12,round(size*1.31)+2,'#0a0a16ec');draw(x-w/2-4,y+size*.65,w+8,1,'#af8250')}
    c.strokeStyle='#0b0a16';c.lineWidth=3;c.strokeText(str,x,y);
    c.fillStyle=color;c.fillText(str,x,y);c.restore()
 }
 function wedge(x,y,a,half,r,internal,fill,stroke){
   c.beginPath();c.arc(x,y,r,a-half,a+half);c.arc(x,y,internal,a+half,a-half,true);c.closePath();
   c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.4;c.stroke()}
 }
 function forecast(e){
    if(e.wind<=0)return;
    const f=1-e.wind/e.cast;
    if(e.type==='imp'){
      c.save();c.setLineDash([5,5]);c.strokeStyle='#ff844ac0';c.lineWidth=2;
      c.beginPath();c.moveTo(e.x,e.y-17);c.lineTo(e.x+Math.cos(e.angle)*220,e.y-17+Math.sin(e.angle)*220);c.stroke();c.restore();
    }else wedge(e.x,e.y,e.angle,e.type==='rat'?1.15:1.45,57,3,'#d3232444','#ff816f');
    light(e.x,e.y-9,42,'#ff2915',.15+.18*f)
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
    c.restore()
 }
 function actor(e,t,player=false){
    const type=player?'hero':e.type;
    let sx=round(e.x),sy=round(e.y),step=e.moving?Math.floor(e.step)%4:0,act=e.atk>0;
    let bob=reduce?0:round(Math.sin(t*3+e.x*.01)*.75);
    c.save();
    if(player&&e.inv>0&&Math.floor(e.inv*12)%2===0)c.globalAlpha=.52;
    if(!player&&e.flash>0&&e.flash<.1)c.globalAlpha=.7;
    if(type==='rat'){
      let locs=[[-16,-12],[10,-16],[21,-1],[-16,1],[2,-6],[1,5]];
      const n=e.hp===1?4:6;
      for(let i=0;i<n;i++){
        let a=e.seed+i+t*4,dx=round(locs[i][0]+3*Math.sin(a+i)),dy=round(locs[i][1]+3*Math.cos(2*a+i));
        shadow(sx+dx,sy+dy+2,10,3);
        sprite(pics['rat'+(Math.floor(7*t+i)%2)],sx+dx,sy+dy-4,1.14,e.face<0);
      }
      light(sx,sy-10,31,'#bc4fd9',.18)
    }else if(type==='imp'){
      let y=sy-35+(reduce?0:round(4*Math.sin(t*5+e.id)));
      sprite(pics['imp'+(Math.floor(t*7+e.id)%4)],sx,y,1.54,e.face<0);
      light(sx,y,13,'#ff2811',.31);if(e.wind>0)fire(sx+Math.cos(e.angle)*13,y+8,t);
    }else{
      let view=type==='tough'?'front':!act&&Math.sin(e.angle)<-.65?'back':Math.abs(Math.cos(e.angle))>.62?'side':'front';
      const anim=type+view+step+Number(act),flip=e.face<0;
      let capY=sy-25+(e.moving?0:bob);
      if(player&&e.hp===0){
        c.translate(sx,sy-10);c.rotate(Math.PI*.5);sprite(pics[anim],0,0,1.25,flip);c.restore();return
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
        c.restore()
      }
      if(player)slash(e);
    }
    if(!player&&e.flash>.064){
      light(sx,sy-20,30,'#fff0bb',.8);star(sx,sy-19,7)
    }
    c.restore()
 }
 function enemyInfo(e,t){
    let x=round(e.x),y=round(e.y)-(e.type==='rat'?36:e.type==='imp'?65:58);
    if(e.wake||e.visible>0||e.wind>0){
      const size=pxScale<1.45?14:12;
      text(e.name,x,y-11,size,'#fff0cc');
      draw(x-19,y,38,6,'#120f1b');draw(x-18,y+1,36,4,'#46202b');
      draw(x-18,y+1,round(36*e.hp/e.max),4,'#bb2432');draw(x-18,y+1,round(36*e.hp/e.max),2,'#ff5748');
      if(e.wind>0){text('!',x,y-30,21,'#ffcd4c');draw(x-18,y+4,round(36*(1-e.wind/e.cast)),1,'#ffdd68')}
    }
 }
 function fire(x,y,t){
    light(x,y,27,'#ff5517',.7);
    const v=round(Math.sin(20*t)*1.8);
    draw(x-5,y-6,10,13,'#b02d29');draw(x-7,y-4,14,9,'#ed4e13');draw(x-4,y-8+v,8,13,'#ff7823');draw(x-3,y-3,6,7,'#ffe867');draw(x-1,y-6,3,9,'#fff2ad')
 }
 function chest(b,t){
    let {x,y,opened}=b;
    sprite(opened?pics.opened:pics.box,x,y-(opened?15:13),1.67);
    if(!opened){
      light(x,y-14,28,'#ffba35',.12+.09*Math.sin(t*3));
      for(let i=0;i<3;i++){let v=((t*1.1+i*.68)%1.89);if(v<1)star(x+[15,-12,0][i],y-[24,19,33][i]-v*9,4*Math.sin(Math.PI*v))}
    }
 }
 function world(game,mobile,instant=false){
    const {p,t}=game;let sx=reduce?0:rand(-game.shake,game.shake),sy=reduce?0:rand(-game.shake,game.shake);
    const tx=limit(p.x-W/2,0,1536-W),ty=limit(p.y-H*(mobile?(W>H?.49:.43):.493),Math.min(0,154-H*.277),1024-H+Math.max(0,H*.32-150));
    if(instant){camX=tx;camY=ty}
    const follow=instant?1:.18;camX+=(tx-camX)*follow;camY+=(ty-camY)*follow;
    let x=round(camX+sx),y=round(camY+sy);
    c.save();c.translate(-x,-y);
    draw(x,y,W,H,'#070a16');
    if(city.naturalWidth){
      c.drawImage(city,0,0);
      if(y<0||y+H>1024){
        c.save();c.scale(1,-1);c.globalAlpha=.39;
        if(y<0)c.drawImage(city,0,0);
        if(y+H>1024)c.drawImage(city,0,-2048);
        c.restore()
      }
    }
    draw(x,y,W,H,'#0d162c36');
    for(let [a,b] of lanterns)if(a>x-110&&a<x+W+110&&b>y-110&&b<y+H+110){
      const f=reduce?.3:.29+Math.sin(t*4.2+a)*.047+Math.sin(t*8.8+b)*.022;
      light(a,b,69,'#ff861e',f);light(a,b+42,66,'#ff8328',f*.53)
    }
    light(p.x,p.y-15,86,'#e2edff',.095);
    const onScreen=u=>u.x>x-98&&u.x<x+W+98&&u.y>y-64&&u.y<y+H+115;
    const mobs=game.enemies.filter(e=>e.hp&&onScreen(e)),chests=game.boxes.filter(onScreen);
    for(let e of mobs)forecast(e);
    for(let d of game.supply)if(!d.used&&onScreen(d)){
      shadow(d.x,d.y,15,4);light(d.x,d.y-10,32,'#66e6aa',.18);
      sprite(pics.wrap,d.x,d.y-14+Math.sin(t*3)*1.7,1.9);star(d.x+10,d.y-24,Math.max(0,Math.sin(t*4))*3,'#fffba8')
    }
    for(let e of [...mobs,p,...chests])shadow(e.x,e.y-1,e.gold&&!e.hp?24:19,7,e.type==='imp'?.45:.56);
    for(let u of [...mobs,p,...chests].sort((a,b)=>a.y-b.y)){
      if('opened' in u){c.save();if(u.y>p.y&&dist(u,p)<32)c.globalAlpha=.52;chest(u,t);c.restore()}else actor(u,t,u===p)
    }
    for(let s of game.bolts)if(onScreen(s)){
      for(let i=1;i<=4;i++)light(s.x-s.vx*.027*i,s.y-20-s.vy*.027*i,11,'#ff480f',.58-i*.1);fire(s.x,s.y-20,t)
    }
    for(let s of game.particles){c.globalAlpha=Math.min(1,2*s.life/s.max);draw(s.x,s.y,s.size,s.size,s.col)}
    c.restore();c.globalAlpha=1;rainLayer(t);
    c.drawImage(vignette,0,0);
    if(game.heat||game.flare||p.hp<=3){
      c.save();
      let u=game.heat?game.heat:game.flare?game.flare*.46:.105+.045*Math.sin(t*4);
      c.globalAlpha=reduce?.08:u;c.fillStyle=game.flare&&!game.heat?'#36e27c':'#ad1222';c.fillRect(0,0,W,H);c.restore()
    }
    c.save();c.translate(-x,-y);
    mobs.forEach(e=>enemyInfo(e,t));
    if(game.near&&(!game.target||!mobile))text(mobile?'Open chest':'E  Open chest',game.near.x,Math.min(game.near.y-51,p.y-68),pxScale<1.48?16:13,'#ffdc81',true);
    for(let v of game.words){
      c.globalAlpha=Math.min(1,v.life*4);text(v.msg,v.x,v.y,pxScale<1.45?17:14,v.color,true)
    }c.restore();
 }
 function chart(g){
   let a=document.getElementById('map'),m=a.getContext('2d');
   m.fillStyle='#11121e';m.fillRect(0,0,384,256);
   if(city.naturalWidth){m.globalAlpha=.65;m.drawImage(city,0,0,384,256);m.globalAlpha=1}
   const pin=(e,col,sz=8)=>{
     let x=round(e.x/4)-sz/2,y=round(e.y/4)-sz/2;
     m.fillStyle='#0d0c17';m.fillRect(x-2,y-2,sz+4,sz+4);m.fillStyle=col;m.fillRect(x,y,sz,sz)
   };
   for(let e of g.enemies)if(e.hp)pin(e,'#ff5156');
   for(let b of g.boxes)if(!b.opened)pin(b,'#ffd254');
   for(let b of g.supply)if(!b.used)pin(b,'#8ff3a5',6);
   pin(g.p,'#71f7ff',12);m.fillStyle='#fff';m.fillRect(round(g.p.x/4)-3,round(g.p.y/4)-3,6,6)
 }
 function cursor(x,y,p){return Math.atan2(y/pxScale+camY-p.y+19,x/pxScale+camX-p.x)}
 return {resize,title,world,chart,cursor,city}
})();
