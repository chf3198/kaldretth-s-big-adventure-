'use strict';
const tau=Math.PI*2,dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y),aim=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),limit=(v,l,r)=>Math.max(l,Math.min(r,v)),rand=(a,b)=>a+Math.random()*(b-a),turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const walls=[
  [93,137,1441,866],
  [0,0,154,190],[0,0,122,227],[0,0,106,356],[0,800,128,999],[0,843,159,999],
  [1408,0,1536,160],[1420,0,1536,259],[1426,384,1536,515],[1395,819,1536,1024],
  [1380,850,1536,1024],
  [244,239,603,357],[253,356,553,383],[273,215,575,256],[330,188,464,222],[494,218,526,243],
  [916,250,1297,370],[956,336,1280,384],[980,211,1284,265],[1010,190,1271,242],
  [232,617,615,748],[270,748,600,768],[255,586,541,634],[289,558,526,595],[366,552,466,568],
  [906,646,1284,756],[955,757,1260,771],[930,620,1247,652],[977,599,1216,631],[1116,576,1178,629]
];
function blocked(x,y,r){
  let b=walls[0];
  if(x<b[0]+r||x>b[2]-r||y<b[1]+r||y>b[3]-r)return true;
  if(((x-761)/(55+r))**2+((y-489)/(46+r))**2<1)return true;
  for(let i=1;i<walls.length;i++){
    let a=walls[i];if(x>a[0]-r&&x<a[2]+r&&y>a[1]-r&&y<a[3]+r)return true
  }return false
}
function clear(a,b,r=2){
  let n=Math.ceil(dist(a,b)/8);
  for(let i=1;i<n;i++)if(blocked(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,r))return false;
  return true
}
function slide(u,dx,dy){
  if(!blocked(u.x+dx,u.y,u.r))u.x+=dx;
  if(!blocked(u.x,u.y+dy,u.r))u.y+=dy
}
function displace(u,a,d){slide(u,Math.cos(a)*d,Math.sin(a)*d)}
const foes={
  tough:{name:'City Tough',hp:3,range:49,aggro:196,spd:57,reload:1.24,cast:.53,power:2,r:12,worth:4},
  rat:{name:'Cranium Rat Swarm',hp:2,range:54,aggro:200,spd:88,reload:1.06,cast:.32,power:1,r:13,worth:3},
  imp:{name:'Imp',hp:3,range:184,aggro:222,spd:51,reload:1.78,cast:.61,power:2,r:11,worth:6}
};
class Ward{
  constructor(playSound=()=>{},say=()=>{}){
    this.sound=playSound;this.note=say;
    this.t=0;this.shake=0;this.heat=0;this.flare=0;this.finish='';this.ending=0;this.ready=false;this.active=false;
    this.p={x:570,y:477,r:11,hp:12,cloth:1,gold:0,kills:0,looted:0,angle:Math.PI/2,face:1,step:0,moving:false,inv:0,cd:0,atk:0,kx:0,ky:0,buffer:0};
    this.enemies=[
      ['tough',440,480],['rat',184,290],['imp',636,206],
      ['tough',1168,163],['rat',857,365],['imp',1218,446],
      ['rat',1095,819],['tough',353,820],['imp',767,713]
    ].map(([type,x,y],id)=>({type,id,...foes[type],x,y,homeX:x,homeY:y,seed:rand(0,tau),angle:0,face:id%2?-1:1,max:foes[type].hp,step:0,moving:false,
        wake:false,atk:0,cd:.45,wind:0,stun:0,flash:0,kx:0,ky:0,visible:0}));
    this.boxes=[[547,416,13],[189,167,26],[1365,197,19],[1350,795,23],[166,820,18]].map(([x,y,gold])=>({x,y,gold,opened:false}));
    this.supply=[[176,622],[865,179],[1370,513],[686,796]].map(([x,y])=>({x,y,used:false}));
    this.bolts=[];this.particles=[];this.words=[];this.near=null;this.target=null;this.walkTimer=0;
  }
  loot(){
    let b=this.near;if(!b||b.opened)return false;
    b.opened=true;this.near=null;this.p.looted++;this.p.gold+=b.gold;this.p.cloth++;
    this.sound('chest');this.word(b,'+'+b.gold+' gold   +1 bandage','#ffdb72',1.4,Math.max(43,b.y-this.p.y+68));
    this.scatter(b,20,['#ffe179','#fffdd6','#e47b26'],95,20);
    return true
  }
  heal(){
    const p=this.p;
    if(this.ending||p.hp<=0)return;
    if(p.hp>=12)return this.note('Already at full health');
    if(p.cloth<=0)return this.note('Find a bandage in a chest');
    let gain=Math.min(12-p.hp,4);p.hp+=gain;p.cloth--;this.flare=.5;
    this.sound('heal');this.word(p,'+'+gain/2+' '+(gain===2?'heart':'hearts'),'#96ffa5',1,52);
    this.scatter(p,20,['#74ec9a','#a0ff79','#f1ffd6'],70,18)
  }
  word(u,msg,color,life=1,h=45){this.words.push({x:u.x,y:u.y-h,msg,color,life,max:life})}
  scatter(u,n,colors,speed,up){
    for(let i=0;i<n;i++){
      let a=rand(0,tau),v=rand(speed*.24,speed),life=rand(.17,.56);
      this.particles.push({x:u.x+rand(-5,5),y:u.y-up+rand(-5,5),vx:Math.cos(a)*v,vy:Math.sin(a)*v-42,life,max:life,col:colors[i%colors.length],size:Math.random()<.26?4:2})
    }
  }
  damage(n,a){
    let p=this.p;
    if(p.inv>0||p.hp<=0||this.ending)return;
    p.hp=Math.max(0,p.hp-n);p.inv=1.06;p.kx=159*Math.cos(a);p.ky=159*Math.sin(a);this.shake=4;this.heat=.36;
    this.scatter(p,11,['#f46e5c','#ffdca0','#d03139'],69,21);this.sound('hurt');
    if(!p.hp){this.finish='lost';this.ending=.94}
    else if(p.hp<=6&&p.cloth&&!this.low){this.low=true;this.note('Use a bandage to heal',2)}
  }
  swing(angle){
    const p=this.p;
    if(this.near&&!this.target){this.loot();p.cd=.32;return}
    p.atk=.275;p.cd=.401;p.hit=new Set();p.attackAngle=this.target?aim(p,this.target):angle??p.angle;
    p.angle=p.attackAngle;
    p.face=Math.cos(p.angle)<-.04?-1:Math.cos(p.angle)>.04?1:p.face;
    this.sound('swing')
  }
  slash(){
    const p=this.p;
    for(let e of this.enemies){
      if(e.hp<=0||p.hit.has(e)||dist(p,e)>78||!clear(p,e))continue;
      let dir=aim(p,e);
      if(Math.abs(turn(p.attackAngle,dir))>1.42&&dist(p,e)>27)continue;
      p.hit.add(e);e.hp--;e.flash=.128;e.stun=e.type==='tough'?.15:.25;e.visible=2.4;e.wake=true;
      e.kx=Math.cos(dir)*123;e.ky=Math.sin(dir)*123;this.shake=1.9;
      if(e.type!=='tough'&&e.wind>0){e.wind=0;e.cd=.43}
      this.sound('hit');this.scatter(e,10,['#ffffe4','#fac057','#eb782c'],105,24);
      if(e.hp<=0){
        e.wind=0;p.kills++;p.gold+=e.worth;
        this.scatter(e,22,['#655775','#272030','#efb547','#cc5d45'],81,20);this.word(e,'+'+e.worth+' gold','#ffdb75',.9,47)
      }
    }
  }
  player(dt,input){
    const p=this.p;
    p.inv-=dt;p.cd-=dt;p.atk=Math.max(0,p.atk-dt);
    const dx=input.dx||0,dy=input.dy||0,mag=Math.hypot(dx,dy);
    p.moving=mag>.1;
    if(p.moving){
      let vel=dt*(p.atk>.12?91:147)/Math.max(1,mag);
      if(!p.atk){p.angle=Math.atan2(dy,dx);if(Math.abs(dx)>.1)p.face=Math.sign(dx)}
      slide(p,dx*vel,dy*vel);
      p.step+=dt*11;this.walkTimer-=dt;
      if(this.walkTimer<=0){this.sound('move');this.walkTimer=.285}
    }else p.step=0;
    slide(p,p.kx*dt,p.ky*dt);p.kx*=Math.exp(-10*dt);p.ky*=Math.exp(-10*dt);
    this.near=this.boxes.find(b=>!b.opened&&dist(p,b)<=57&&clear(p,b))||null;
    this.target=null;let nearest=95;
    for(let e of this.enemies)if(e.hp>0){
      let d=dist(p,e);
      if(d<nearest&&clear(p,e)){nearest=d;this.target=e}
    }
    for(let b of this.supply)if(!b.used&&dist(p,b)<29){
      this.sound('bag');b.used=true;p.cloth++;this.word(p,'+1 bandage','#fcf2cf',1,57);
      this.scatter(b,9,['#e9ead2','#a0f492'],44,12)
    }
    if(input.use){
      if(!this.loot())this.note('Move closer to a chest',1.2)
    }
    if(input.heal)this.heal();
    if(input.tap)p.buffer=.147;else p.buffer-=dt;
    if((input.attack||p.buffer>0)&&p.cd<=0){
      this.swing(input.angle);p.buffer=0
    }
    if(p.atk>.047&&p.atk<.228)this.slash();
  }
  enemy(e,dt){
    let p=this.p;
    let d=dist(e,p),a=aim(e,p),los=d<320&&clear(e,p,4);
    const imp=e.type==='imp',rat=e.type==='rat';
    e.cd-=dt;e.atk-=dt;e.flash-=dt;e.stun-=dt;e.visible-=dt;
    e.moving=false;
    slide(e,e.kx*dt,e.ky*dt);e.kx*=Math.exp(-9*dt);e.ky*=Math.exp(-9*dt);
    if(e.stun>0&&!(e.type==='tough'&&e.wind>0))return;
    if(this.active&&los&&d<e.aggro&&this.t>1.85)e.wake=true;
    if(!los||d>304)e.wake=false;
    if(e.wind>0){
      e.wind-=dt;
      if(e.wind<=0){
        e.atk=.28;e.cd=e.reload;
        if(imp){
          let x=e.x+Math.cos(e.angle)*15,y=e.y+Math.sin(e.angle)*15;
          this.bolts.push({x,y,vx:Math.cos(e.angle)*145,vy:Math.sin(e.angle)*145,life:2.17});
          this.sound('throw')
        }else{
          displace(e,e.angle,rat?18:10);d=dist(e,p);
          const before=aim(e,p);
          if(d<(rat?47:55)&&clear(e,p)&&Math.abs(turn(e.angle,before))<1.68)this.damage(e.power,e.angle);
          else this.sound('swing')
        }
      }return
    }
    if(e.atk>.1)return;
    if(e.wake){
      e.angle=a;if(Math.abs(Math.cos(a))>.1)e.face=Math.cos(a)<0?-1:1;
      if(d<e.range&&e.cd<=0){
        e.wind=e.cast;e.visible=1.7;this.sound(rat?'rat':'warn');return
      }
      let speed=0;
      if(d>e.range*.75)speed=e.spd;
      else if(imp&&d<96)speed=-31;
      else if(d<(rat?24:30))speed=-e.spd*.6;
      if(speed){
        let dir=a+(rat?.16*Math.sin(this.t*6+e.seed):0);
        displace(e,dir,dt*speed);e.moving=true
      }
    }else{
      let to={x:e.homeX+Math.cos(this.t*.72+e.seed)*22,y:e.homeY+Math.sin(this.t*.87+e.seed)*12};
      if(dist(e,to)>7){let dir=aim(e,to);displace(e,dir,Math.min(21,dist(e,to)*.65)*dt);e.moving=true;e.face=Math.cos(dir)<0?-1:1}
    }
    if(e.moving)e.step+=dt*(rat?13:7);
    if(dist(p,e)<22)displace(e,a,-Math.min(94*dt,23-dist(p,e)));
    for(let other of this.enemies)if(other!==e&&other.hp>0&&dist(e,other)<35)displace(e,aim(e,other),-36*dt)
  }
  update(dt,input={}){
    this.t+=dt;this.shake=Math.max(0,this.shake-dt*25);this.heat=Math.max(0,this.heat-dt);this.flare=Math.max(0,this.flare-dt);
    for(let s of this.particles){s.x+=s.vx*dt;s.y+=s.vy*dt;s.vy+=165*dt;s.life-=dt}
    this.particles=this.particles.filter(s=>s.life>0);
    for(let v of this.words){v.y-=dt*23;v.life-=dt}this.words=this.words.filter(v=>v.life>0);
    if(this.ending){
      this.ending-=dt;if(this.ending<=0)this.ready=true;
      return
    }
    if(input.dx||input.dy||input.use||input.attack||input.tap)this.active=true;
    this.player(dt,input);
    const p=this.p;
    for(let e of this.enemies)if(e.hp>0)this.enemy(e,dt);
    for(let f of this.bolts){
      f.x+=f.vx*dt;f.y+=f.vy*dt;f.life-=dt;
      if(blocked(f.x,f.y,2))f.life=0;
      else if(dist(f,p)<21){this.damage(2,Math.atan2(f.vy,f.vx));f.life=0}
      if(f.life<=0)this.scatter(f,14,['#fc8134','#fdda57','#fd4938'],96,20)
    }
    this.bolts=this.bolts.filter(f=>f.life>0);
    if(p.hp&&p.kills===this.enemies.length&&p.looted===this.boxes.length){this.finish='won';this.ending=1.15}
    else if(!this.hinted&&p.looted+p.kills>=11){this.note('Check the map for what’s left',2.5);this.hinted=true}
  }

  serialize(){
    return {
      version: 1,
      t: Math.round(this.t * 100) / 100,
      active: Boolean(this.active),
      low: Boolean(this.low),
      p: {
        x: Math.round(this.p.x * 100) / 100,
        y: Math.round(this.p.y * 100) / 100,
        hp: this.p.hp,
        cloth: this.p.cloth,
        gold: this.p.gold,
        kills: this.p.kills,
        looted: this.p.looted,
        angle: Math.round(this.p.angle * 1000) / 1000,
        face: this.p.face === -1 ? -1 : 1
      },
      enemies: this.enemies.map(e => ({
        id: e.id,
        type: e.type,
        x: Math.round(e.x * 100) / 100,
        y: Math.round(e.y * 100) / 100,
        hp: e.hp,
        wake: Boolean(e.wake),
        face: e.face === -1 ? -1 : 1
      })),
      boxes: this.boxes.map(b => ({ opened: Boolean(b.opened) })),
      supply: this.supply.map(s => ({ used: Boolean(s.used) }))
    };
  }
  restore(snap){
    if(!snap || snap.version !== 1 || !snap.p) return false;
    this.t = snap.t || 0;
    this.active = Boolean(snap.active);
    this.low = Boolean(snap.low);
    this.shake = 0; this.heat = 0; this.flare = 0; this.finish = ''; this.ending = 0; this.ready = false;
    Object.assign(this.p, {
      x: snap.p.x, y: snap.p.y, hp: snap.p.hp, cloth: snap.p.cloth,
      gold: snap.p.gold, kills: snap.p.kills, looted: snap.p.looted,
      angle: snap.p.angle, face: snap.p.face === -1 ? -1 : 1,
      step: 0, moving: false, inv: 0.75, cd: 0, atk: 0, kx: 0, ky: 0, buffer: 0
    });
    if(Array.isArray(snap.enemies) && snap.enemies.length === this.enemies.length){
      snap.enemies.forEach((se, i) => {
        const e = this.enemies[i];
        e.x = se.x; e.y = se.y; e.hp = se.hp; e.wake = Boolean(se.wake); e.face = se.face === -1 ? -1 : 1;
        e.atk = 0; e.cd = 0.6; e.wind = 0; e.stun = 0; e.flash = 0; e.kx = 0; e.ky = 0; e.visible = 0;
      });
    }
    if(Array.isArray(snap.boxes) && snap.boxes.length === this.boxes.length){
      snap.boxes.forEach((sb, i) => { this.boxes[i].opened = Boolean(sb.opened); });
    }
    if(Array.isArray(snap.supply) && snap.supply.length === this.supply.length){
      snap.supply.forEach((ss, i) => { this.supply[i].used = Boolean(ss.used); });
    }
    this.bolts = []; this.particles = []; this.words = []; this.near = null; this.target = null;
    return true;
  }

}
