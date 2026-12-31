<script def>{"navigationBarTitleText":"棱镜弧光"}</script>
<script setup>
// Canvas 守核心留存版（v1.4.9-meteor-blend：3图风景/核心构筑/结算钩子/每日种子），按已过审策划案骨架。写法按调研报告官方口径与真机活的同类游戏：
// 裸 canvas 全屏、仅 width/height 定尺寸、无包裹 view、无 class 尺寸、
// 用全局 wx，不引入 wx 模块、onReady 里取 ctx、每帧 flush、rAF 自适应冲 60FPS（掉帧降 45/30）。
import { createGame, tick, settlement, settlementLines, feedbackForEvent, bestVariant, mapForRun, mapById, coreById, unlockedMaps, unlockedCores, dailyInfo } from '../../utils/prism-core.js';
import { createHeadTracker, feedHead, calibrate, mapYawToShield } from '../../config/sensors.js';
import { renderFrame, createFx, feedEvents, updateFx } from '../../utils/canvas-render.js';
import { createGovernor, updateGovernor, governorTier, measuredFps, tierIntervalMs, clampDt } from '../../utils/fps.js';
export default { data:{},
 onReady(){let ctx=null;try{ctx=wx.createCanvasContext('game');}catch(e){}
   this.ctx=ctx;this.phase='cal';this.msg='正视前方 · 单击开始';this.sub='转头转弧盾 · 点头震波';
   this.tr=createHeadTracker();this.shieldAng=0;this.yaw=0;this.nod=false;this.sensors=[];
   this.mkSensors();let savedBest=0,savedVar='standard';
   try{savedBest=wx.getStorageSync('prismBest')||0;savedVar=wx.getStorageSync('prismVariant')||bestVariant(savedBest).id;
     this.pity=wx.getStorageSync('prismPity')||0;this.lossStreak=wx.getStorageSync('prismLossStreak')||0;
     this.runs=wx.getStorageSync('prismRuns')||0;this.coreId=wx.getStorageSync('prismCore')||'none';
     this.mapId=wx.getStorageSync('prismMap')||mapForRun(savedBest+(this.pity||0),this.runs||0).id;
     this.dailyDate=wx.getStorageSync('prismDailyDate')||'';}catch(e){}
   this.pity=this.pity||0;this.lossStreak=this.lossStreak||0;this.runs=this.runs||0;
   this.coreId=this.coreId||'none';this.mapId=this.mapId||'prism-well';this.progress=savedBest+this.pity;
   this.variantId=savedVar;this.g=createGame({seed:7,variant:savedVar,map:this.mapId,core:this.coreId});
   this.fx=createFx();this.gov=createGovernor(Date.now());this.calMsg();
   if(!ctx){try{wx.redirectTo({url:'/pages/game/game'});}catch(e){}return;}
   this.draw(0);this.startLoop();},
 onShow(){for(const s of this.sensors||[]){try{s.start();}catch(e){}}},
 onHide(){this.stopLoop();for(const s of this.sensors||[]){try{s.stop();}catch(e){}}},
 onUnload(){this.stopLoop();for(const s of this.sensors||[]){try{s.stop();}catch(e){}}},
 mkSensors(){const mk=(name,fn)=>{const C=globalThis[name];if(typeof C==='undefined')return;
   try{const s=new C({frequency:60});this.sensors.push(s);
     s.addEventListener('reading',()=>{if(s.hasReading!==false)fn(s);});
     s.addEventListener('error',()=>{});}catch(e){}};
  mk('AbsoluteOrientationSensor',s=>{if(s.quaternion){this.lastQ=s.quaternion;
    const r=feedHead(this.tr,{q:s.quaternion,t:Date.now()});this.yaw=r.yaw;this.shieldAng=r.shield;
    if(r.nod)this.nod=true;this.absT=Date.now();}});
  this.gy=0;mk('Gyroscope',s=>{if(s.y!=null&&Date.now()-(this.absT||0)>1000){
    this.gy+=s.y*0.9;this.yaw=this.gy;}});},
 calMsg(){const m=mapById(this.mapId),c=coreById(this.coreId);
   this.msg='正视前方 · 单击开始';
   this.sub=m.name+' · '+c.name+'（'+c.desc+'）左右键换核心 上下键换地图';},
 begin(){const today=new Date().toISOString().slice(0,10);const isDaily=this.dailyDate!==today;
   const di=isDaily?dailyInfo(today):null; // 每日首局=今日种子(同日同波次可比,奖励不计段位)
   if(isDaily){this.dailyDate=today;this.mapId=di.map.id;
     try{wx.setStorageSync('prismDailyDate',today);}catch(e){}}
   this.g=createGame({seed:isDaily?di.seed:Date.now()%100000,variant:this.variantId||'standard',
     map:this.mapId,core:this.coreId,assist:this.lossStreak>=2?1:0,daily:isDaily});
   this.phase='count';this.count=3;this.lines=null;this.overAt=0;
   this.msg='3';this.sub=(isDaily?'今日种子 · ':'')+mapById(this.mapId).name+' · '+coreById(this.coreId).name;
   const cd=setInterval(()=>{this.count--;
     if(this.count<=0){clearInterval(cd);this.phase='play';this.msg='';this.sub='';}
     else this.msg=String(this.count);},700);},
 startLoop(){this.stopLoop();let last=Date.now(),lastDraw=0;
   const frame=()=>{this.raf=requestAnimationFrame(frame);
     const now=Date.now();
     if(now-lastDraw<tierIntervalMs(governorTier(this.gov))-1)return; // 自适应档位节流
     if(lastDraw)updateGovernor(this.gov,now-lastDraw,now);
     const dt=clampDt((now-last)/1000);last=now;lastDraw=now;
     if(this.fx&&this.fx.hitstopMs>0){updateFx(this.fx,dt);this.draw(now);return;}
     if(this.phase==='play'){
       if(this.orientationSensor&&this.orientationSensor.quaternion&&Date.now()-(this.absT||0)>1000){
         this.lastQ=this.orientationSensor.quaternion;
         const r=feedHead(this.tr,{q:this.lastQ,t:Date.now()});
         this.yaw=r.yaw;this.shieldAng=r.shield;if(r.nod)this.nod=true;}
       tick(this.g,dt,{shieldAngle:this.lastQ?this.shieldAng:mapYawToShield(this.yaw,this.zero||0),nod:this.nod});
       this.nod=false;this.flash=0;feedEvents(this.fx,this.g.events,this.g);
       for(const ev of this.g.events){const f=feedbackForEvent(ev);
         this.flash=Math.max(this.flash,f.flashLevel);
         if(ev.label)this.eventLabel=ev.label;
         if(f.vibrateMs){try{wx.vibrateShort&&wx.vibrateShort({});}catch(e){}}}
       if(this.g.over){this.phase='over';let prevBest=0;
         try{prevBest=wx.getStorageSync('prismBest')||0;}catch(e){}
         const st=settlement(this.g,prevBest,{prevPity:this.pity,lossStreak:this.lossStreak});
         this.variantId=st.equipped.id;this.pity=st.pity;this.lossStreak=st.lossStreak;
         this.progress=st.progress;this.runs=(this.runs||0)+1;
         this.mapId=mapForRun(st.progress,this.runs).id; // 下一局轮换地图
         try{wx.setStorageSync('prismBest',st.best);wx.setStorageSync('prismVariant',st.equipped.id);
           wx.setStorageSync('prismUnlocked',st.variants.map(v=>v.id).join(','));
           wx.setStorageSync('prismPity',st.pity);wx.setStorageSync('prismLossStreak',st.lossStreak);
           wx.setStorageSync('prismRuns',this.runs);wx.setStorageSync('prismCore',this.coreId);
           wx.setStorageSync('prismMap',this.mapId);}catch(e){}
         this.allLines=settlementLines(st);this.overAt=Date.now();this.msg='';this.sub='';}
     }
     if(this.fx)updateFx(this.fx,dt);
     this.draw(now);};
   this.raf=requestAnimationFrame(frame);},
 stopLoop(){if(this.raf&&typeof cancelAnimationFrame!=='undefined')cancelAnimationFrame(this.raf);this.raf=null;},
 draw(now){if(!this.ctx)return;
   const lines=(this.phase==='over'&&this.allLines)
     ?this.allLines.filter(l=>(now-(this.overAt||now))/1000>=l.at):null; // 结算钩子时序
   renderFrame(this.ctx,this.g||{bolts:[],rings:[],shieldAngle:0},
     {msg:this.msg,sub:this.sub,flash:this.flash||0,fx:this.fx,eventLabel:this.eventLabel||'',
      lines:lines,mapLabel:this.g&&this.g.map?this.g.map.name+' · '+this.g.core.name:'',
      diag:'v1.4.9-meteor-blend '+governorTier(this.gov)+'fps档 实测'+measuredFps(this.gov)+' ctxOK'});
   this.ctx.flush();},
 onKeyDown(e){const c=e&&e.code;
   if(this.phase==='cal'&&(c==='ArrowLeft'||c==='ArrowRight')){ // 换已解锁核心构筑
     const u=[{id:'none'},...unlockedCores(this.progress||0)];let i=u.findIndex(x=>x.id===this.coreId);if(i<0)i=0;
     i=(i+(c==='ArrowRight'?1:-1)+u.length)%u.length;this.coreId=u[i].id;
     this.g=createGame({seed:7,variant:this.variantId,map:this.mapId,core:this.coreId});this.calMsg();return;}
   if(this.phase==='cal'&&(c==='ArrowUp'||c==='ArrowDown')){ // 换已解锁地图
     const u=unlockedMaps(this.progress||0);let i=u.findIndex(x=>x.id===this.mapId);
     i=(i+(c==='ArrowDown'?1:-1)+u.length)%u.length;this.mapId=u[i].id;
     this.g=createGame({seed:7,variant:this.variantId,map:this.mapId,core:this.coreId});this.calMsg();return;}
   if(c==='ArrowLeft'||c==='ArrowUp')this.yaw-=6;
   if(c==='ArrowRight'||c==='ArrowDown')this.yaw+=6;},
 onKeyUp(e){const c=e&&e.code;
   if(c==='Enter'){if(this.phase==='cal'){this.zero=this.yaw;
       if(this.lastQ)calibrate(this.tr,this.lastQ);this.begin();}
     else if(this.phase==='play')this.nod=true;
     else if(this.phase==='over')this.begin();}
   if(c==='Backspace')wx.navigateBack();} };
</script>
<template><canvas id="game" width="480" height="352"></canvas></template>
<style>canvas{background:#052412}</style>
