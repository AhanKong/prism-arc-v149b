// 纯文本网格伪3D透视渲染：真机只验证过 text 通道，canvas/style绑定/wx:for 均黑屏。
// 赛道纵深：地平线+透视路沿+车道虚线滚动+路边光点外扩；
// 光矢迎面冲来：dist 1=远处地平线小点，0=贴脸放大并向外扩散到车道位置；
// 棱镜弧在画面底部（玩家平面），转头变道左右移动。
export const COLS=33,ROWS=11,CX=16,HORIZON=1,BASE=10;
export function renderGrid(g){
 const grid=Array.from({length:ROWS},()=>Array(COLS).fill(' '));
 const put=(x,y,ch)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&x<COLS&&y>=0&&y<ROWS)grid[y][x]=ch;};
 const t=g.t||0, mult=g.multiplier||1;
 const scroll=t*(3+mult*1.5); // 连击越高速度感越强
 for(let x=0;x<COLS;x++)put(x,HORIZON,'-');
 const vpx=CX-Math.sin((g.shieldAngle||0)*Math.PI/180)*5;put(vpx,HORIZON,'+');
 for(let y=HORIZON+1;y<ROWS;y++){
  const d=(y-HORIZON)/(ROWS-1-HORIZON);
  const half=2+d*d*13, rc=vpx+(CX-vpx)*d;
  put(rc-half,y,'/');put(rc+half,y,'\\');
  if((y+Math.floor(scroll))%3===0){put(rc-half-2,y,'.');put(rc+half+2,y,'.');}
  if(((y+Math.floor(scroll*1.6))%2)===0){put(rc-half*0.38,y,':');put(rc+half*0.38,y,':');}
 }
 for(let i=0;i<4;i++){const yy=2+((i*3+Math.floor(scroll*2))%9);put(1+(i%2)*2,yy,'-');put(COLS-2-(i%2)*2,yy,'-');}
 for(const r of (g.rings||[])){
  const d=1-Math.max(0,Math.min(1,r.dist));
  const y=HORIZON+1+d*(BASE-HORIZON-1), half=3+d*12;
  for(let x=CX-half;x<=CX+half;x+=2)put(x,y,'o');
 }
 for(const b of (g.bolts||[])){
  const d=1-Math.max(0,Math.min(1,b.dist));
  const laneX=Math.sin(b.angle*Math.PI/180)*14;
  const x=CX+laneX*(0.15+0.85*d*d);
  const y=HORIZON+1+d*d*(BASE-HORIZON-1);
  const ch=b.kind==='heavy'?(d>0.6?'@':'#'):(d>0.75?'@':d>0.45?'#':d>0.2?'*':'.');
  put(x,y,ch);
  if(d>0.45){put(x-1,y,ch);put(x+1,y,ch);}
  if(d>0.75){put(x,y-1,'^');put(x-1,y-1,'/');put(x+1,y-1,'\\');}
  else if(d>0.2)put(x,y-1,'|');
 }
 const sx=CX+Math.sin((g.shieldAngle||0)*Math.PI/180)*14;
 const arcHalf=mult>=3?4:3;
 for(let dx=-arcHalf;dx<=arcHalf;dx++)put(sx+dx,BASE,dx===0?'O':'=');
 put(sx-arcHalf-1,BASE-1,'/');put(sx+arcHalf+1,BASE-1,'\\');
 if(mult>=2){put(sx-arcHalf,BASE-1,'=');put(sx+arcHalf,BASE-1,'=');}
 return grid.map(r=>r.join(''));
}
