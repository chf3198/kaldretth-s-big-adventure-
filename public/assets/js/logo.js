/* Draw the two-line title on a low-resolution pixel grid. */
(function makeLogo() {
  const glyphs = {
    K:[31,'M0 0H14L10 3V15L21 3L18 0H31L25 4L16 14L26 29L32 33L31 34L21 32L10 17V29L14 32H0L3 29V3Z'],
    A:[29,'M0 32L3 29L12 3L10 0H19L28 29L31 32H17L20 29L18 22H9L7 29L10 32ZM10 19H17L14 7Z'],
    L:[24,'M0 0H14L10 3V29H17L24 22L22 32H0L3 29V3Z'],
    D:[27,'M0 0H17L23 3L26 9V23L23 29L17 32H0L3 29V3ZM10 3V29H14L18 26L19 22V10L18 6L14 3Z'],
    R:[29,'M0 0H19L25 4V13L19 18H16L26 30L30 32H20L10 19V29L14 32H0L3 29V3ZM10 3V16H14L18 13V6L15 3Z'],
    E:[24,'M0 0H22L23 9L17 3H10V14H15L19 10V21L15 17H10V29H17L24 23L22 32H0L3 29V3Z'],
    T:[27,'M0 0H26L27 10L20 3H17V29L21 32H6L10 29V3H6L0 10Z'],
    H:[29,'M0 0H13L10 3V14H19V3L16 0H29L26 3V29L29 32H16L19 29V17H10V29L13 32H0L3 29V3Z'],
    "'":[6,'M0 2L3 0L6 2V8L0 13L2 7L0 6Z'],
    S:[24,'M2 5L9 0H18L22 2V10L16 4L11 3L7 6V10L21 18L23 21V27L16 32H6L1 30V21L7 28L13 29L17 26V23L3 15L1 12Z'],
    B:[26,'M0 0H19L24 4V11L19 15L25 19V27L19 32H0L3 29V3ZM10 3V14H14L17 11V6L14 3ZM10 17V29H15L18 26V20L14 17Z'],
    I:[14,'M0 0H14L10 3V29L14 32H0L4 29V3Z'],
    G:[28,'M26 1V10L19 4L14 3L10 6L8 12V22L10 27L14 29L19 28V20L15 17H29L26 20V31H22L13 32L5 29L1 22V11L5 4L13 0L20 1L24 2Z'],
    V:[29,'M0 0H14L11 3L17 24L23 3L20 0H30L27 3L17 32H12L3 3Z'],
    N:[28,'M0 0H10L22 21V3L18 0H29L26 3V32H21L7 8V29L11 32H0L3 29V3Z'],
    U:[30,'M0 0H14L10 3V25L14 29H18L22 25V3L18 0H30L26 3V26L20 32H10L3 26V3Z'],
    ' ':[10,'']
  };
  const logo=document.getElementById('logo'), c=logo.getContext('2d',{willReadFrequently:true});
  const w=logo.width=294,h=logo.height=101;
  const lines=[
    {str:"KALDRETH'S",top:28,sc:1.02,gap:1.15,h:37},
    {str:"BIG ADVENTURE",top:75,sc:.555,gap:2.2,h:18}
  ];
  const mask=document.createElement('canvas'); mask.width=w;mask.height=h;
  const m=mask.getContext('2d',{willReadFrequently:true});
  const rect=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),a,b)};
  const diamond=(x,y,r,color)=>{for(let i=-r;i<=r;i++)rect(x-r+Math.abs(i),y+i,2*(r-Math.abs(i))+1,1,color)};
  const d='#100d19',copper='#a36230',amber='#e7a044',lemon='#ffe49b',pale='#fff1bf';
  function trim(x,y,len,spread,side=1) {
    for(let j=2;j>=0;j--){
      let color=[lemon,copper,d][j];
      rect(x+(side>0?4:-len-4),y+j,len,1,color);
      diamond(x,y+j,3,color);
      diamond(x+side*(len+6),y+j,1,color);
      if(spread)for(let i=1;i<=5;i++) rect(x+side*(5+i),y+j+1,1,6-i,color);
    }
    diamond(x,y,1,copper);
    rect(x,y,1,1,pale);
  }
  const mid=w/2;
  trim(mid-17,11,49,0,-1);trim(mid+17,11,49,0);
  function crest(yy,col,shade) {
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30;rect(mid+Math.cos(a)*8,yy+Math.sin(a)*8,1,1,i>28?col:shade)
    }
    for(let s of [-1,1]){
      rect(mid,yy+(s>0?8:-12),1,5,col);
      for(let v of [-1,1])for(let i=0;i<4;i++)rect(mid+(6+i)*s,yy+(6+i)*v,1,1,shade)
      for(let i=0;i<7;i++){
        const b=3-Math.floor(i*.5);
        rect(mid-b,yy+s*i,b*2+1,1,s<0?col:shade)
      }
    }
    rect(mid-11,yy,23,1,col);diamond(mid,yy,2,d);diamond(mid,yy,1,lemon);
  }
  crest(13,d,d);crest(11,lemon,amber);
  for (const [row,line] of lines.entries()){
    const letters=Array.from(line.str).map((ch,i)=>{let [cw,def]=glyphs[ch];const large=row===0&&(i===0||i===9);let sx=line.sc*(large?1.15:1),sy=line.h/32*(large?1.22:1);return {cw,def,sx,sy,large}});
    let len=letters.reduce((n,g)=>n+g.cw*g.sx,0)+(letters.length-1)*line.gap;
    let x=(w-len)*.5;
    if(row===1){trim(Math.round(x)-8,84,Math.round(x)-26,true,-1);trim(w-Math.round(x)+8,84,Math.round(x)-26,true)}
    m.clearRect(0,0,w,h);
    for(let {cw,def,sx,sy,large} of letters){
      m.save();m.translate(Math.round(x),line.top-(large?4:0));m.scale(sx,sy);
      m.fill(new Path2D(def),'evenodd');m.restore();x+=cw*sx+line.gap;
    }
    let data=m.getImageData(0,0,w,h).data;
    const at=(x,y)=>data[(y*w+x)*4+3]>105;
    const face=row===0?['#fff8d7','#fff0bf','#f8e1aa','#edd19a','#e6c089','#cf985c','#bc7746']:['#ffda72','#ffcb5b','#ffb941','#f4972e','#e07822','#c85916','#b2451b'];
    for(let layer=0;layer<4;layer++){
      for(let yy=1;yy<h-1;yy++)for(let xx=1;xx<w-1;xx++){
        if(!at(xx,yy))continue;
        if(!layer)rect(xx-2,yy-2,5,9-row,'#05060f');
        if(layer===1)rect(xx-1,yy+1,3,4-row,'#44231c');
        if(layer===2)rect(xx,yy+1,1,2,'#864020');
        if(layer===3){
          let v=(yy-line.top)/line.h;
          let i=Math.max(0,Math.min(6,Math.floor((v+.05)*5+(v>.55?1:0))));
          let col=face[i];
          if(!at(xx+1,yy)||!at(xx,yy+1))col=row?'#ae5018':'#996134';
          if(!at(xx-1,yy))col=row?'#ffdf82':'#fff3c5';
          if(!at(xx,yy-1))col=row?'#fff4a9':'#ffffed';
          if(at(xx,yy-1)&&at(xx+1,yy)&&at(xx-1,yy)&&((xx*31+yy*601)%71===0))col=face[Math.min(6,i+2)];
          rect(xx,yy,1,1,col)
        }
      }
    }
  }
})();
