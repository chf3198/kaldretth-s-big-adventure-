'use strict';
/* Contact sheet: every companion (both walk frames), boss, and consumable icon, drawn without smoothing. */
(()=>{
  const cv=document.getElementById('sheet'),g=cv.getContext('2d');
  const COMP=[['comp_kaedryn','Kaedryn','Shadar-kai'],['comp_dargath',"Dar'gath",'Gith Monk'],['comp_thorne','Thorne Thunderhoof','Bariaur Bard'],['comp_cog','Cog & SecUnit','Modron + Steel Defender'],['comp_ocosc','Ocosc','Earth Genasi'],['comp_many','One of Many','Myconid Druid']];
  const BOSS=['necromancer','terista','ooze','otyugh','slaad','hezrou','stalker','husk'];
  const BOSSNAME={necromancer:'Necromancer of Gristral',terista:'Terista',ooze:'Warehouse Ooze',otyugh:'Sewer Otyugh',slaad:'Red Slaad',hezrou:'Hezrou',stalker:'Invisible Stalker',husk:'Mother Husk'};
  const ICONS=[['wrap','Bandage'],['tonic_haste','Quicksilver Tonic'],['elixir_might',"Giant's Might"],['salve_ward','Stoneskin Salve']];
  const W=1180,cellW=390,cellH=262,S=5;
  cv.width=W;cv.height=cellH*2+330+160+60;g.imageSmoothingEnabled=false;
  g.fillStyle='#0b0e1a';g.fillRect(0,0,cv.width,cv.height);
  g.font='16px monospace';g.textBaseline='top';
  const label=(t,x,y,c='#ffd58a',size=16)=>{g.font=size+'px monospace';g.fillStyle=c;g.fillText(t,x,y)};
  COMP.forEach(([id,name,sub],i)=>{
    const cx=(i%3)*cellW,cy=Math.floor(i/3)*cellH;
    g.fillStyle='#161b2e';g.fillRect(cx+6,cy+6,cellW-12,cellH-12);
    g.fillStyle='#0f1322';g.fillRect(cx+6,cellH*0+cy+cellH-44,cellW-12,38);
    const m=Art.meta[id];
    [0,1].forEach(f=>{const img=Art.pics[id+f];const sc=Math.floor(Math.min(170/img.width,190/img.height)*1)||4;const s=Math.min(6,sc);const w=img.width*s,h=img.height*s;
      g.drawImage(img,cx+14+f*(cellW/2-4)+(cellW/2-24-w)/2,cy+14+(200-h),w,h)});
    label(name,cx+14,cy+cellH-40,'#ffe6a8',17);label(sub,cx+14,cy+cellH-20,'#9fb4d8',13);
  });
  let y0=cellH*2;
  label('BOSSES (idle frame 0 / 1 at 3x)',10,y0+4);
  BOSS.forEach((id,i)=>{const x=10+i*145,y=y0+30;const a=Art.pics['boss_'+id+'0'],b=Art.pics['boss_'+id+'1'];
    g.fillStyle='#161b2e';g.fillRect(x-4,y-4,140,168);g.drawImage(a,x,y,a.width*3,a.height*3>150?150:a.height*3);label(BOSSNAME[id],x,y+152,'#ffe6a8',11)});
  y0+=210;
  label('BUFF CONSUMABLE ICONS (6x)',10,y0);
  ICONS.forEach(([id,name],i)=>{const x=10+i*270;g.drawImage(Art.pics[id],x,y0+24,96,96);label(name,x+106,y0+64,'#ffe6a8',16)});
  y0+=150;
  label('GAMEPLAY SCALE (hero 1.4x vs companions as drawn in-game)',10,y0);
  const hero=Art.pics.herofront00;let x=20;
  g.drawImage(hero,x,y0+22,Math.round(hero.width*1.4),Math.round(hero.height*1.4));x+=90;
  COMP.forEach(([id])=>{const img=Art.pics[id+'0'],m=Art.meta[id];const w=Math.round(img.width*m.scale),h=Math.round(img.height*m.scale);g.drawImage(img,x,y0+22+(60-h),w,h);x+=w+14});
})();
