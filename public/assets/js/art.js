'use strict';
const Art=(()=>{
  const mk=(w,h=w)=>{const a=document.createElement('canvas');a.width=w;a.height=h;return a};
  const ink='#0b0a14', outline='#140f19';
  const colors={k:ink,d:'#422133',a:'#7e3c21',g:'#ce7421',G:'#ffb733',y:'#ffdf65',w:'#fff8cb',W:'#fff',s:'#c5d6ed',b:'#687f9f',D:'#324263',r:'#d83039',R:'#ff6455',p:'#7a192a',q:'#d1ae78',u:'#875437',l:'#e8d2a9',h:'#614034',f:'#a17649',o:'#fa952d',c:'#a09ea9',n:'#26304b'};
  const icons={
   sword:[
    '...........kkkk.',
    '..........ksWwk.',
    '.........ksWwbk.',
    '........ksWwbk..',
    '.......ksWwbk...',
    '..kk..ksWwbk....',
    '..kykksWwbk.....',
    '..kGyGWwbk......',
    '...kGygbk.......',
    '....kGgGyk......',
    '...kukkkGyyk....',
    '..kukk..kkk.....',
    '.kygk...........',
    '.kwGk...........',
    '..kk............',
    '................'],
   chest:[
    '................',
    '................',
    '..kkkkkkkkkkkk..',
    '.kyyGyyyyyyGyyk.',
    'kyGukggggggkuGyk',
    'kGkGuaaaaaauGkGk',
    'kGkGugggggguGkGk',
    'kyyyyyGyyGyyyyyk',
    'kkkgkkGkkGkkgkkk',
    'kyGGgaGywGagGGyk',
    'kGkaaaaaaaaaakGk',
    'kGkggggggggggkGk',
    'kgyyyyyyyyyyyygk',
    '.kkkkkkkkkkkkkk.',
    '................',
    '................'],
   coin:[
    '................',
    '.....kkkkkk.....',
    '...kkgGyyGgkk...',
    '..kgGwwwwyGGgk..',
    '..kGwygggggyGk..',
    '.kgwygyyGGagyGk.',
    '.kGwygyGGaagyGk.',
    '.kGyggGyGaagyGk.',
    '.kGyggGGgaagyGk.',
    '.kgGygGgaaagyGk.',
    '.kagGygggggyGak.',
    '..kgGGyyyyGGgk..',
    '...kgGGGGGGgk...',
    '....kkgaagkk....',
    '......kkkk......',
    '................'],
   wrap:[
    '................',
    '.........kkk....',
    '........klwWk...',
    '.......klwwWWk..',
    '......klrrwwWk..',
    '.....klwrrwwwk..',
    '....klwrrrrwlk..',
    '...klwwrrrrlk...',
    '..kkklwwrrlk....',
    '.kwwlklwrlk.....',
    '.kWklwklqk......',
    '.klqklkqk.......',
    '..klwlkk........',
    '...kkk..........',
    '................',
    '................'],
   skull:[
    '................',
    '.....kkkkkk.....',
    '...kkwwwwwlkk...',
    '..kwwwwwwwwllk..',
    '..kwwwwwwwwllk..',
    '.kwwwwwwwwwwlqk.',
    '.klwkkkwlkkkwqk.',
    '.klwkkkwlkkkqqk.',
    '.kqlkkkwlkkklqk.',
    '..klwlwkkwlwqk..',
    '...kkwlkkwqkk...',
    '....kwlwlwqk....',
    '....kqkqkqkk....',
    '.....kkkkkk.....',
    '................',
    '................'],
   sound:[
    '................',
    '.......w........',
    '......ww....w...',
    '.....www.....w..',
    '....wwww..w..w..',
    '.wwwwwww...w..w.',
    '.wwwwwww...w..w.',
    '.wwwwwww...w..w.',
    '.wwwwwww...w..w.',
    '.wwwwwww...w..w.',
    '.wwwwwww...w..w.',
    '....wwww..w..w..',
    '.....www.....w..',
    '......ww....w...',
    '.......w........',
    '................'],
   pad:[
    '................',
    '................',
    '................',
    '...wwww..wwww...',
    '..wwwwwwwwwwww..',
    '..wwkwwwwwwGww..',
    '.wwwkwwwwwwGwww.',
    '.wkkkkkwwswwwsw.',
    '.wwwkwwwwswwwsw.',
    'lwwwkwwwwwwwwwwl',
    'lwwwwwwwwwwwwwwl',
    'lwwwl......lwwwl',
    'lwwl........lwwl',
    '.ll..........ll.',
    '................',
    '................'],
   heart:[
    '..............',
    '..kkkk..kkkk..',
    '.kRRRRkkRRRRk.',
    'kRwwRRRRRRRRrk',
    'kRwrRRRrrrrrrk',
    'kRRRrrrrrrrrpk',
    'kRrrrrrrrrrppk',
    '.krrrrrrrrppk.',
    '..krrrrrrppk..',
    '...krrrrppk...',
    '....krrppk....',
    '.....kppk.....',
    '......kk......',
    '..............']
  };
  const pics={};
  function stamp(c,rows,pal,x=0,y=0,mirror=false){
    rows.forEach((r,j)=>{for(let i=0;i<r.length;i++){let v=pal[r[i]];if(v){c.fillStyle=v;c.fillRect(x+(mirror?r.length-i-1:i),y+j,1,1)}}});
  }
  function makePic(name,rows,pal=colors){
    let a=mk(rows[0].length,rows.length);stamp(a.getContext('2d'),rows,pal);pics[name]=a;return a
  }
  for(let [name,rows] of Object.entries(icons))makePic(name,rows);
  for(let i=0;i<2;i++){
    const half=icons.heart.map(r=>r.split('').map((ch,j)=>j>=i*7&&ch!=='.'&&ch!=='k'?(ch==='p'?'D':'n'):ch).join(''));
    makePic(i?'half':'empty',half)
  }
  let mute=icons.sound.map(row=>row.slice(0,8)+'........');for(let j=0;j<5;j++){
    let chars=mute[5+j].split('');chars[9+j]='w';chars[13-j]='w';mute[5+j]=chars.join('');
  }makePic('mute',mute);
  for (const name of ['pause','expand','collapse','close']){
    let a=pics[name]=mk(16),g=a.getContext('2d');g.fillStyle=colors.w;
    if(name==='pause'){g.fillRect(3,2,4,12);g.fillRect(9,2,4,12)}
    if(name==='close'){for(let j=0;j<10;j++){g.fillRect(2+j,2+j,3,3);g.fillRect(11-j,2+j,3,3)}}
    if(name==='expand'||name==='collapse')for(let j=0;j<4;j++){
      g.save();g.translate(8,8);g.rotate(j*Math.PI/2);g.translate(-8,-8);
      g.fillRect(1,name==='expand'?1:5,6,2);g.fillRect(name==='expand'?1:5,1,2,6);g.restore()
    }
  }
  function set(el,name){
    if(el.dataset.drawn===name)return;
    let source=pics[name],a=mk(source.width,source.height);a.getContext('2d').drawImage(source,0,0);
    el.replaceChildren(a);el.dataset.drawn=name;
  }
  // Extra icons for XP and Tavern
  makePic('xp',[
    '................',
    '.......kk.......',
    '......kyyk......',
    '......kwwk......',
    '.....kGyyGk.....',
    '..kkkGyyyyGkkk..',
    '.kyyyywwwwyyyyk.',
    'kGyywwwwwwwwyyGk',
    '.kGyywwwwwwyyGk.',
    '..kkkGyyyyGkkk..',
    '.....kGyyGk.....',
    '....kGykkyGk....',
    '....kyk..kyk....',
    '...kkk....kkk...',
    '................',
    '................'
  ],{...colors,y:'#72f3ff',G:'#2ea8d4',w:'#ffffff'});
  makePic('tavern',[
    '................',
    '....kkkkkkkk....',
    '...kwwwwwwwwk...',
    '..kwwyyyyyywwk..',
    '..kGGGGGGGGGGkk.',
    '..kGggyyyyggGkGk',
    '..kGggyyyyggGkGk',
    '..kGggyyyyggGkGk',
    '..kGggyyyyggGkGk',
    '..kGggyyyyggGkk.',
    '..kGggyyyyggGk..',
    '..kGggggggggGk..',
    '..kGGGGGGGGGGk..',
    '...kkkkkkkkkk...',
    '................',
    '................'
  ],colors);

  document.querySelectorAll('[data-art]').forEach(el=>set(el,el.dataset.art));
  let hp=document.getElementById('hp');
  for(let j=0;j<6;j++)hp.appendChild(mk(14));
  function hearts(value,maxHp=12){
    const slots=Math.max(1,Math.ceil(maxHp/2));
    hp.setAttribute('aria-valuemax',maxHp);
    hp.setAttribute('aria-valuenow',value);
    while(hp.children.length<slots)hp.appendChild(mk(14));
    while(hp.children.length>slots)hp.lastChild.remove();
    [...hp.children].forEach((el,j)=>{let g=el.getContext('2d');g.clearRect(0,0,14,14);g.drawImage(value>j*2+1?pics.heart:value===j*2+1?pics.half:pics.empty,0,0)})
  }
  const pal={...colors, __:null,
    H:'#271821',B:'#482821',M:'#78432c',L:'#ac6639',v:'#914a37',t:'#ca7854',T:'#f1a86e',F:'#ffcd8f',A:'#9fa6bc',
    N:'#141833',V:'#232855',C:'#394a8b',X:'#647ab8',z:'#b7c6e4',m:'#565970',e:'#c08447',j:'#8d4429',J:'#e3ae6c'
  };
  const face=[
    '......kkkkkk......',
    '....kkBBMMBBkk....',
    '...kBMMBBHBBMBk...',
    '..kBMLMBHMBHBBBk..',
    '..kBMBHBBMBBHBBk..',
    '.kHMHBMHBTtMBBHBk.',
    '.kBBHBHtTFFTtBMHk.',
    '.kHHBtTTTTTFFtBHk.',
    'kBBHBHBBTTTHHHBHkk',
    'kHBHvTwwkFTkwtBHkk',
    'kBHtvtTtTTTTttvHBk',
    'kHBBvttTTTFTtvHBHk',
    '.kHBHvtvBBvvtHHBk.',
    '..kHHBvvTTvvBHHk..',
    '...kkkBBBBBBkkk...',
    '......kkkkkk......'
  ];
  const hair=[
    '......kkkkkk......',
    '....kkBBMMBBkk....',
    '...kBMMBBHBBMBk...',
    '..kBMLMBHMBHBBBk..',
    '..kBMBHBBMBBHBBk..',
    '.kHMHBMHBBBMBMHBk.',
    '.kBBHBHBBHMHBBBHk.',
    '.kHHBHBMBBHBHHBHk.',
    'kBBHBHBMBBHHBHBHkk',
    'kHBHBBHBHBBHBHBHkk',
    'kBHBBHBHHHHHBHHHBk',
    'kHBBHBHHBHHHHHHBHk',
    '.kHBHHHHHHHBHHHBk.',
    '..kHHHHBHHHHHHHk..',
    '...kkHHHHHHHHkk...',
    '.....kkkHHkkk.....'
  ];
  const side=[
    '......kkkkkk......',
    '....kkBBMMBBkk....',
    '...kBMMBBHBBMBk...',
    '..kBMLMBHMBHBBBk..',
    '..kBMBHBBMBBHBBk..',
    '.kHMHBMHBtMBBHBk..',
    '.kBBHBHHBBtBttFBk.',
    '.kHHBHBMBBBtTTTFk.',
    'kBBHBHBBHtTHHHHHk.',
    'kHBHBBHBtvtTwwkkk.',
    'kBHBBHBHtvtTTTTFFk',
    'kHBBHBHHBvvtttttk.',
    '.kHBHHHHHBvtvBBBk.',
    '..kHHBHHHHvvvTTBk.',
    '...kkkkkkBBBBBBk..',
    '.........kkkkkk...'
  ];
  const thug=[
    '.......kkkk.......',
    '.....kkmAADkk.....',
    '....kDDmDkDDnk....',
    '...knnnnknDDnnk...',
    '...kRRRrrrrrrrk...',
    '..kRrrrRrRRrrrpk..',
    '.krrppprrrrppppk..',
    '.kppBtTTttttttBk..',
    'krpkvBBBBttBBBBtk.',
    'kpkvtTwkkttkkwtvk.',
    '.kkvtttttTTtttvkk.',
    '..kHvvvtvrvtvHBk..',
    '...kBvvvvvvvvHk...',
    '...kHHBHHHHBHHk...',
    '....kHHBBBBHkk....',
    '.....kkkkkkk......'
  ];
  const armor=[
    '...kkNNNNNNkk...',
    '..kXCCCVVCCCCk..',
    '.kCCXXCCVCXCCVk.',
    'kVCCVCCGyGVVCVVk',
    'kNVVmBMgGgzmVNVk',
    'knDzAmMBHAmzADnk',
    'kDmAmzMjBmmAmDmk',
    '.kAzAmzMBBmzADk.',
    '..kmAmzABjBAmk..',
    '..kDmAmzAmMBBk..',
    '..kMBHHGyGHBMk..',
    '..kBBMMGgGMBHk..',
    '.kBDmAmDHDmABBk.',
    '.kHDmDmmHDmDHHk.',
    '.kkHDmDDHDDHkkk.'
  ];
  const coat=[
    '..kkBBBBBBBBkk..',
    '.kMBHHHppHHHMBk.',
    'kLMBHprrrrpHBMMk',
    'kMBHBBpprpBBHBMk',
    'kBMBLBpprpBLBMBk',
    'kHBLBMHprHBMBHHk',
    'kHBMBBHpHBMBMHHk',
    '.kBBMHBHMBHBMBk.',
    '..kHBMBMBHBHBk..',
    '..kBBHMBHBMBHk..',
    '..kHHHHAAAHDHk..',
    '..kBBHHAkAHHBk..',
    '.kHMBHHHHHHBMHk.',
    '.kBBHBHHHHBHBHk.',
    '..kkHHHHHHHHkk..'
  ];
  const cape=[
    '....kVVVVVVk....',
    '..kkCXXXXCCCkk..',
    '.kVXCCCCCCCCVVk.',
    'kCVCVVVVVVVVVCVk',
    'kVCVVCVVCVVVVCVk',
    'kVVCVCVVCVVCVVVk',
    'kVCVVVVCVVVCVNVk',
    'kVCVVVVCVVCVNNVk',
    'kVVVVVCVVVCVNNNk',
    'kVVVVCVVNCVNNNNk',
    'kVVVCVVNVCNNVNNk',
    'kVVCVVNNVVNNVNNk',
    'kVCVVNNVVNNNVNNk',
    'kVVVVNNVNNNNVNNk',
    'kVVVNNNVNNNNNNNk',
    'kVVNNNVNNNNNNNNk'
  ];
  const boot=['kHHHk','kBmHk','kHBHk','kMBHk','kHBHk','kMMHkk','kBBHHk','kkkkkk'];
  const sleeve=['.kkkk.','kzAmmk','kAmDnk','kmDnnk','kHBBHk','kMLMBk','kHBHHk','kMMBHk','kBBHHk','.kkkk.'];
  const walkCycle=[0,1,0,-1];
  for(const type of ['hero','tough']){
    const thugMode=type==='tough';
    for(const dir of ['front','back','side'])for(let step=0;step<4;step++)for(let act=0;act<2;act++){
      let a=mk(38,40),g=a.getContext('2d'),v=walkCycle[step],bounce=v?1:0;
      if(dir==='side')bounce=v?0:1;
      const yy=1+bounce;
      if(!thugMode){
        for(let y=0;y<17;y++){
          let x=dir==='side'?-1-Math.floor(y*.27):0;
          x+=Math.round(Math.sin(y*.22+step*1.2)*y*.08);
          const wid=8+(y>>2);
          g.fillStyle=ink;g.fillRect(19-wid+x,yy+13+y,wid*2,2);
          g.fillStyle=y>14?pal.N:pal.V;g.fillRect(20-wid+x,yy+13+y,wid*2-2,1);
          g.fillStyle=y>13?pal.V:pal.C;g.fillRect(20-wid+x,yy+13+y,1+(y%6===2),1);
        }
      }
      for(let s of [-1,1]){
        let shift=dir==='side'?Math.max(1,2+3*v):4;
        stamp(g,boot,pal,16+s*shift,30-(v*s===1?2:0),dir!=='side'&&s<0)
      }
      stamp(g,thugMode?coat:armor,pal,11,yy+14);
      for(let s of [-1,1]){
        let sx=16+s*(dir==='side'?5:8),sy=yy+17+v*s;
        if(act&&s===1){sx+=3;sy-=4}
        if(thugMode)stamp(g,sleeve,{...pal,z:pal.L,A:pal.M,m:pal.B,D:pal.t,n:pal.v},sx,sy,s>0);
        else stamp(g,sleeve,pal,sx,sy,s>0)
      }
      if(dir==='back'&&!thugMode)stamp(g,cape,pal,11,yy+13);
      stamp(g,thugMode?thug:dir==='back'?hair:dir==='side'?side:face,pal,10,yy);
      pics[type+dir+step+act]=a;
    }
  }
  makePic('blade',[
    '....k....','...kwk...','...kwk...','..kwzsk..','..kwzsk..','..kwzsk..','..kwzsk..','..kwzsk..','..kwzsk..','..kwzsk..','..kwzsk..','..kwGsk..','..kwysk..','..kwzsk..','..kwGsk..','..kwzsk..','..kwzsk..','..kwGsk..','..kwzsk..','..kwzsk..','..kwzsk..','k.kGygk.k','kyGwWwGyk','kgkGyGkgk','k..kgk..k','...kBk...','...kMk...','...kBk...','...kGk...','....k....'
  ],{...pal,s:'#758492',z:'#d6e1df'});
  makePic('club',[
    '.kkkkk.','kAMLBmk','kMMBLBk','kbAzAbk','kBMBHBk','kMLBBHk','kbAAmnk','kBMBHBk','.kMBHk.','.kbAbk.','..kBk..','..kMk..','..kBk..','..kBk..','..kMk..','..kMk..','..kBk..','..kkk..'
  ],pal);
  const imp=[
    '..k...........k..','..kk.........kk..','..kGk..kkk..kGk..','..kakkkrrrkkkak..','..kprrRRRrrrrpk..','k..krRrRRrrrprk.k','kRkkpprrrrrppkkRk','.krrkywrrrwykrpk.','..kpryykrkyyrpk..','...kkrrrrrrrkk...','....kpwkkkwpk....','.....kkpppkk.....','.....krRRrrk.....','...kkprrrrppkk...','..krkrrRrrppkrk..','..kpkprrrpppkpk..','.kGkkpprppppkkGk.','.kk.kprppprpk.kk.','...krpkk.kkprk...','...kpk.....kpk...','..kGkk.....kkGk..','...kk.......kk...'
  ];
  const wing=['............kk','.........kkkrk','.......kkrrrpk','......krrrprk.','....kkrrppprk.','...krrpprprk..','..krppprpprk..','.krppprppprk..','.kprprpppkkk..','krpprppkk..k..','krprpkk.......','krprk.........','kppk..........','krk...........','.k............'];
  for(let f=0;f<4;f++){
    let a=mk(44,38),g=a.getContext('2d'),wave=[-1,0,1,0][f];
    for(let s of [1,-1]){
      g.save();g.translate(22,20);g.scale(s,1);
      for(let j=0;j<wing.length;j++){
        let y=Math.round(1+(j-13)*wave*.87);
        if(wave===-1)y=1+(j-13);
        if(wave===1)y=1+13-j;
        if(wave===0)y=1+Math.floor((j-13)/1.6);
        for(let i=0;i<14;i++){
          let v=pal[wing[j][i]];if(v){g.fillStyle=v;g.fillRect(i+6,y+(wave===0?Math.floor(i*.3):0),1,1)}
        }
      }
      g.restore()
    }
    for(let j=0;j<17;j++){
      let x=22+Math.floor(Math.sin(j/8)*13),y=23+Math.floor(Math.sin(j/4)*6)+Math.round(j/11*wave);
      g.fillStyle=ink;g.fillRect(x-1,y-1,4,4);g.fillStyle=pal.r;g.fillRect(x,y,2,2)
    }
    stamp(g,['..k..','.krk.','krRrk','kkpkk','..k..'],pal,32,15+wave);
    stamp(g,imp,pal,14,7);pics['imp'+f]=a;
  }
  let rat=[
    '.......kkkkk.....','......kPoPPPk.k..','.....kPQQPoPkkQk.','....kkxPPPxkkxkk.','....kDmmDmmADnDkk','...knnDDmDnnyyDnk','..knDDnnnDnnrrnkk','..knnnnnnnnnnkk..','...kkQkkkkkQk....','....kk.....kk....'
  ];
  for(let j of [0,1]){
    let a=mk(23,14),g=a.getContext('2d');
    stamp(g,j?['p......','hpp...p','..hppph']:['...hppp','phpp..h','hp.....'],{h:'#31172b',p:'#e2849f'},0,6);
    stamp(g,rat,{...pal,P:'#ef70c2',Q:'#ffbad9',x:'#723584',o:'#b23c88'},6,2+j);pics['rat'+j]=a;
  }
  const edge=[
    '..kkkkkkkkkkkkkkkkkkkk..',
    '.kGyyyyyyyyyyyyyyyyyyGk.',
    'kGyggggggggggggggggggyGk',
    'kyGkaGGkaeeeeeeeGGgkGyGk',
    'kGakGyGkeMMMMMMkGyGkaGak',
    'kGakGyGkMMMMMMMkGyGkaGak',
    'kGakGyGkLLLLLLLkGyGkaGak',
    'kyyyyyyyyyyyyyyyyyyyyyyk',
    'kGgggggggGwwwwGgggggggGk',
    'kkkkkkkkkGykkwGkkkkkkkkk',
    'kGykaGykMGykkwGMkGykayGk',
    'kGGkaGGkLGGkkGGLkGGkaGGk',
    'kGabkGgkLMGggGMLkGgkaGak',
    'kGakkgakMMMMMMMMkgakGgak',
    'kGakGygkBBBBBBBBkgyaagak',
    'kyGyyyyyyyyyyyyyyyyyyGyk',
    'kggggggggggggggggggggggk',
    '.kkkkkkkkkkkkkkkkkkkkkk.'
  ];
  makePic('box',edge,pal);
  makePic('opened',[
    '.kkkkkkkkkkkkkkkkkkkkkk.',
    'kgGGGGGGGGGGGGGGGGGGGGgk',
    'kgBBBBBBBBBBBBBBBBBBBBgk',
    'kgBHHHHHHHHHHHHHHHHHHBgk',
    'kgBHBBBBBBBBBBBBBBBBHBgk',
    'kgBBBBBBBBBBBBBBBBBBBBgk',
    'kgGGGGGGGGGGGGGGGGGGGGgk',
    'kBBBBBBBBBBBBBBBBBBBBBBk',
    'kBkkkkkkkkkkkkkkkkkkkkBk',
    'kBkkkkkkkkkkkkkkkkkkkkBk',
    'kBkkkkkkkkkkkkkkkkkkkkBk',
    'kBBBBBBBBBBBBBBBBBBBBBBk',
    ...edge.slice(7)
  ],{...pal,y:'#b48a48',G:'#aa703c',g:'#73422a',w:'#d59149'});


  // Palette-tinted 16-bit variants for Levels 2-4 enemy archetypes
  function tintCopy(srcName, dstName, tintHex, alpha){
    const src=pics[srcName];if(!src)return;
    const a=mk(src.width,src.height),g=a.getContext('2d');
    g.drawImage(src,0,0);
    g.globalCompositeOperation='source-atop';
    g.fillStyle=tintHex;g.globalAlpha=alpha;
    g.fillRect(0,0,a.width,a.height);
    pics[dstName]=a;
  }
  const toughVariants=[['cultist','#6b1f4a',0.46],['dustman','#5c6270',0.52],['bone','#e6dcc6',0.58]];
  for(const [vName,hex,al] of toughVariants){
    for(let s=0;s<4;s++)for(let act of [0,1])tintCopy('toughfront'+s+act,vName+'front'+s+act,hex,al);
  }
  const impVariants=[['vargouille','#4d8f5b',0.46],['fiend','#3a246b',0.52],['planar_imp','#26a69a',0.44]];
  for(const [vName,hex,al] of impVariants){
    for(let f=0;f<4;f++)tintCopy('imp'+f,vName+f,hex,al);
  }
  const ratVariants=[['shadow','#1e1538',0.64],['wererat','#8c5d3c',0.46]];
  for(const [vName,hex,al] of ratVariants){
    for(let f=0;f<2;f++)tintCopy('rat'+f,vName+f,hex,al);
  }

  // Warehouse Ooze 2-frame 16-bit pixel sprite
  const oozePal={k:'#0d1c16',d:'#1b5e3c',m:'#34a862',l:'#77e68c',w:'#d7ffcf'};
  const ooze0=[
    '......kkkkkkkk......',
    '....kkmmmmmmmmkk....',
    '...kmmllllllmmmmk...',
    '..kmllwwllwlllmmmk..',
    '.kmllwllllllmmmmddk.',
    '.kmmllllmmmmmmddddk.',
    'kmmmmmmmmmmmdddddddk',
    'kmmdddmmmmmddmdddddk',
    'kddddddddddddddddddk',
    '.kdddddkddddkdddddk.',
    '..kkkkkkkkkkkkkkkk..'
  ];
  const ooze1=[
    '.....kkkkkkkkkk.....',
    '...kkmmmmmmmmmmkk...',
    '..kmmllllllmmmmmmk..',
    '.kmllwwllwllllmmmmk.',
    'kmllwlllllllmmmmdddk',
    'kmmllllmmmmmmmdddddk',
    'kmmmmmmmmmmddddddddk',
    'kmmdddmmmmddmmdddddk',
    'kddddddddddddddddddk',
    '.kkkkkkkkkkkkkkkkkk.',
    '....................'
  ];
  makePic('ooze0',ooze0,oozePal);
  makePic('ooze1',ooze1,oozePal);

  // 16-bit Companion pixel sprites (2-frame walk/idle each)
  function makeCompanion(prefix, cPal, crestRows){
    const body0=[
      '....kkkkkk....',
      '...kHHHHHHk...',
      '..kHHSSSSHHk..',
      '..kHSkSSkSHk..',
      '..kHSSSSSSHk..',
      '...kkSSSSkk...',
      '..kkAAAAAAkk..',
      '.kAAABBBBAAAk.',
      '.kAAABBBBAAAk.',
      '.kSSABBBBASSk.',
      '..kkBBBBBBkk..',
      '...kBBkkBBk...',
      '...kLLkkLLk...',
      '...kLL..LLk...',
      '...kkk..kkk...'
    ];
    const body1=[
      '....kkkkkk....',
      '...kHHHHHHk...',
      '..kHHSSSSHHk..',
      '..kHSkSSkSHk..',
      '..kHSSSSSSHk..',
      '...kkSSSSkk...',
      '..kkAAAAAAkk..',
      '.kAAABBBBAAAk.',
      '.kAAABBBBAAAk.',
      '.kSSABBBBASSk.',
      '..kkBBBBBBkk..',
      '...kBBkkBBk...',
      '..kLLk..kLLk..',
      '..kLL....LLk..',
      '..kkk....kkk..'
    ];
    for(const [idx,rows] of [[0,body0],[1,body1]]){
      const a=mk(16,18),g=a.getContext('2d');
      if(crestRows)stamp(g,crestRows,cPal,1,0);
      stamp(g,rows,cPal,1,3);
      pics[prefix+idx]=a;
    }
  }
  // Kaedryn: Shadar-kai Shadowblade (ashen skin, violet-black cloak, silver hair)
  makeCompanion('comp_kaedryn',{k:'#0a0814',H:'#cfd4e6',S:'#b7b4c9',A:'#362552',B:'#6b42a8',L:'#241a33',C:'#b48cff'},[
    '.....kkkk.....',
    '....kCCCCk....',
    '.....kkkk.....'
  ]);
  // Dar'gath: Gith Monk (ochre-olive skin, saffron-gold monk robes)
  makeCompanion('comp_dargath',{k:'#120d0a',H:'#2d251e',S:'#b4b06b',A:'#8a4b1f',B:'#e3a63b',L:'#4d2c15',C:'#ffe07d'},[
    '....kkkkkk....',
    '...kCCCCCCk...',
    '....kkkkkk....'
  ]);
  // Thorne Thunderhoof: Bariaur Bard (ram horns, emerald-gold bard cloak)
  makeCompanion('comp_thorne',{k:'#0f120d',H:'#7a4827',S:'#e6b383',A:'#225c3c',B:'#4ab86b',L:'#4d311c',C:'#d9b26f'},[
    '..kk......kk..',
    '.kCCk....kCCk.',
    '..kkk....kkk..'
  ]);
  // Cog & SecUnit: Modron Fixer (brass/bronze geometry, glowing cyan eye/core)
  makeCompanion('comp_cog',{k:'#091118',H:'#c98f3a',S:'#e3ba68',A:'#39546b',B:'#5ce1e6',L:'#5e472a',C:'#8bf5ff'},[
    '.....kkkk.....',
    '....kCHHCk....',
    '.....kkkk.....'
  ]);
  // Ocosc: Earth Genasi (stone-brown skin, ochre crystal crest, earthen robes)
  makeCompanion('comp_ocosc',{k:'#120c08',H:'#6e4a2e',S:'#a8703f',A:'#4a3a2a',B:'#b8864a',L:'#3a2a1c',C:'#e8c27a'},[
    '......kk......',
    '.....kCCk.....',
    '....kCCCCk....',
    '.....kkkk.....'
  ]);
  // One of Many: Myconid Druid (broad violet-tan mushroom cap, pale stalk body, teal spores)
  makeCompanion('comp_many',{k:'#0c0a10',H:'#7a5a8c',S:'#d8ccb0',A:'#3f6b5a',B:'#6fb89a',L:'#8c8068',C:'#b48cd0'},[
    '..kkkkkkkkkk..',
    '.kCHHCCHHHCCk.',
    'kCHHHHHHHHHHCk',
    '.kkkkkkkkkkkk.'
  ]);

  return {pics,hearts,set,mk,colors}
})();
