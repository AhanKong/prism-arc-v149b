<script def>{"navigationBarTitleText":"棱镜弧光"}</script>
<script setup>
import wx from 'wx';
import { createGame, tick, rankOf, multiplierForm, settlement, feedbackForEvent, wavePhase } from '../../utils/prism-core.js';
import { quatToYawPitch, mapYawToShield, createHeadTracker, feedHead, calibrate } from '../../config/sensors.js';
import { renderGrid } from '../../utils/textgrid.js';
export default { data:{phase:'cal',count:3,score:0,hp:3,mult:1,shield:0,flash:0,form:'单线细弧',phaseLabel:'',eventLabel:'',msg:'正视前方校准 · 单击开始',rank:'',settle:'',boltsN:0,r0:'',r1:'',r2:'',r3:'',r4:'',r5:'',r6:'',r7:'',r8:'',r9:'',r10:''},
 drawGrid(g){const d={};renderGrid(g||{bolts:[],rings:[],shieldAngle:this.shieldAng||0}).forEach((row,i)=>d['r'+i]=row);this.setData(d);},
 onLoad(){this.drawGrid();this.tr=createHeadTracker();this.shieldAng=0;this.yaw=0;this.nod=false;this.sensors=[];this.mkSensors();
   try{const r=this.enableWorldAwareness&&this.enableWorldAwareness();if(r&&r.catch)r.catch(()=>{});}catch(e){}},
 onShow(){for(const s of this.sensors){try{s.start();}catch(e){}}},
 onHide(){for(const s of this.sensors){try{s.stop();}catch(e){}}},
 onUnload(){clearInterval(this.timer);for(const s of this.sensors){try{s.stop();}catch(e){}}
   try{this.disableWorldAwareness&&this.disableWorldAwareness();}catch(e){}},
 mkSensors(){const mk=(name,fn)=>{const C=globalThis[name];if(typeof C==='undefined')return;
   try{const s=new C({frequency:30});this.sensors.push(s);
     s.addEventListener('reading',()=>{if(s.hasReading!==false)fn(s);});
     s.addEventListener('error',()=>{});}catch(e){}};
  mk('AbsoluteOrientationSensor',s=>{if(s.quaternion){this.lastQ=s.quaternion;const r=feedHead(this.tr,{q:s.quaternion,t:Date.now()});this.yaw=r.yaw;this.shieldAng=r.shield;if(r.nod)this.nod=true;this.absT=Date.now();}});
  this.gy=0;mk('Gyroscope',s=>{if(s.y!=null&&Date.now()-(this.absT||0)>1000){this.gy+=s.y*0.9;this.yaw=this.gy;}});},
 begin(){this.g=createGame({seed:Date.now()%100000});this.drawGrid(this.g);this.setData({phase:'count',count:3,msg:'准备'});let n=3;
  const cd=setInterval(()=>{n--;if(n<=0){clearInterval(cd);this.setData({phase:'play',msg:''});this.loop();}else{this.setData({count:n});}},700);},
 loop(){let last=Date.now();this.timer=setInterval(()=>{const now=Date.now();const dt=Math.min(0.1,(now-last)/1000);last=now;
   if(this.orientationSensor&&this.orientationSensor.quaternion&&Date.now()-(this.absT||0)>1000){this.lastQ=this.orientationSensor.quaternion;const r=feedHead(this.tr,{q:this.lastQ,t:Date.now()});this.yaw=r.yaw;this.shieldAng=r.shield;if(r.nod)this.nod=true;}
   tick(this.g,dt,{shieldAngle:this.lastQ?this.shieldAng:mapYawToShield(this.yaw,this.zero||0),nod:this.nod});this.nod=false;
   let flash=0,eventLabel=this.data.eventLabel;
   for(const ev of this.g.events){const f=feedbackForEvent(ev);flash=Math.max(flash,f.flashLevel);
     if(ev.label)eventLabel=ev.label;
     if(f.vibrateMs){try{wx.vibrateShort&&wx.vibrateShort({});}catch(e){}}}
   this.flash=flash;
   // 纯文本网格：11行字符串setData，真机已验证文本通道
   if(now-(this.lastHud||0)>100){this.lastHud=now;
     const d={score:this.g.score,hp:this.g.hp,mult:this.g.multiplier,shield:Math.round(this.g.shieldAngle),flash,
       form:multiplierForm(this.g.multiplier).form,phaseLabel:wavePhase(this.g.t),eventLabel,boltsN:this.g.bolts.length};renderGrid(this.g).forEach((row,i)=>d['r'+i]=row);this.setData(d);}
   
   if(this.g.over){clearInterval(this.timer);let prevBest=0;try{prevBest=wx.getStorageSync('prismBest')||0;}catch(e){}
     const st=settlement(this.g,prevBest);
     try{wx.setStorageSync('prismBest',st.best);}catch(e){}
     this.setData({phase:'over',rank:st.rank,settle:'最佳 '+st.best+(st.newBest?' 新纪录':'')+(st.nextRank?' · 距'+st.nextRank+' '+st.toNext:'')+(st.newlyUnlocked.length?' · 解锁 '+st.newlyUnlocked.map(v=>v.name).join('/'):' · 弧盾 '+st.variants[st.variants.length-1].name),msg:'单击再来一局 · 双击返回'});}},50);},
 onKeyDown(e){const c=e&&e.code;if(c==='ArrowLeft'||c==='ArrowUp')this.yaw-=6;if(c==='ArrowRight'||c==='ArrowDown')this.yaw+=6;},
 onKeyUp(e){const c=e&&e.code;
  if(c==='Enter'){if(this.data.phase==='cal'){this.zero=this.yaw;if(this.lastQ)calibrate(this.tr,this.lastQ);this.begin();}else if(this.data.phase==='play'){this.nod=true;}else if(this.data.phase==='over'){this.begin();}}
  if(c==='Backspace'){wx.navigateBack();}} };
</script>
<page><view class="page"><text class="hud">分 {{score}} · 盾 {{hp}} · ×{{mult}} {{form}} · {{phaseLabel}}{{eventLabel?' · '+eventLabel:''}} 光矢{{boltsN}}</text><text class="msg" wx:if="{{phase!=='play'}}">{{phase==='count'?count:msg}}</text><text class="rank" wx:if="{{phase==='over'}}">段位 {{rank}} {{settle}}</text><text class="row">{{r0}}</text><text class="row">{{r1}}</text><text class="row">{{r2}}</text><text class="row">{{r3}}</text><text class="row">{{r4}}</text><text class="row">{{r5}}</text><text class="row">{{r6}}</text><text class="row">{{r7}}</text><text class="row">{{r8}}</text><text class="row">{{r9}}</text><text class="row">{{r10}}</text><text class="foot">转头/滑动移动弧盾 · 点头/单击震波 · 弧盾{{shield}}° v1.1.0</text></view></page>
<style>.page{width:480px;height:352px;background:#052412}.hud{color:#eaffef;font-size:19px;text-align:center;margin-top:6px}.msg{color:#eaffef;font-size:26px;text-align:center}.rank{color:#eaffef;font-size:19px;text-align:center}.row{color:#eaffef;font-size:14px;line-height:23px;font-family:monospace;white-space:pre;text-align:center}.foot{color:#eaffef;font-size:15px;text-align:center;margin-top:4px}</style>
