<script def>{"navigationBarTitleText":"传感器探针"}</script>
<script setup>
import wx from 'wx';
import { createProbe, feedSample, probeReport, quatToYawPitch, createHeadTracker, feedHead, calibrate, pitchSpark } from '../../config/sensors.js';
// 三路同时试: AbsoluteOrientation / Gyroscope / Accelerometer + 页面级 WorldAwareness 姿态
// 官方用法: onLoad 建实例挂监听, onShow start, onHide/onUnload stop, reading 里查 hasReading, error 事件看 event.error/message
export default { data:{big:'点头 0',yp:'yaw -- pitch --',freq:'频率 0Hz 样本 0',noise:'噪声3σ -- 峰值 --',
  spark:'pitch曲线',sAbs:'姿态: 检测中',sGyro:'陀螺: 检测中',sAcc:'加速: 检测中',sWa:'WA姿态: 检测中',simYaw:0},
 onLoad(){this.probe=createProbe();this.tr=createHeadTracker();this.ch={abs:{n:0,err:'',last:0},gyro:{n:0,err:'',last:0},acc:{n:0,err:'',last:0},wa:{n:0,err:'',last:0}};
  this.gy=0;this.yaw=null;this.pitch=null;this.sensors=[];
  this.mk('abs','AbsoluteOrientationSensor',s=>{if(!s.quaternion)return;this.lastQ=s.quaternion;const r=feedHead(this.tr,{q:s.quaternion,t:Date.now()});
    this.yaw=r.yaw;this.pitch=r.pitch;feedSample(this.probe,{yaw:r.yaw,pitch:r.pitch,t:Date.now()});});
  this.mk('gyro','Gyroscope',s=>{if(s.x==null)return;this.gy+=s.y*0.9;
    if(Date.now()-this.ch.abs.last>1000&&Date.now()-this.ch.wa.last>1000){this.yaw=this.gy;this.pitch=s.x*20;
      feedSample(this.probe,{yaw:this.gy,pitch:s.x*20,t:Date.now()});}});
  this.mk('acc','Accelerometer',s=>{if(s.x==null)return;this.acc=[s.x,s.y,s.z];
    if(Date.now()-this.ch.abs.last>1000&&Date.now()-this.ch.wa.last>1000&&Date.now()-this.ch.gyro.last>1000){
      const p=Math.atan2(-s.x,Math.sqrt(s.y*s.y+s.z*s.z))*180/Math.PI;this.pitch=p;
      feedSample(this.probe,{yaw:this.data.simYaw,pitch:p,t:Date.now()});}});
  try{const r=this.enableWorldAwareness&&this.enableWorldAwareness();
    if(r&&r.catch)r.catch(e=>{this.ch.wa.err=String(e&&e.message||e);});
    this.ch.wa.err=this.enableWorldAwareness?'':'无enableWorldAwareness';
  }catch(e){this.ch.wa.err=String(e&&e.message||e);}
  this.timer=setInterval(()=>this.refresh(),300);},
 mk(key,name,onRead){const C=globalThis[name];
  if(typeof C==='undefined'){this.ch[key].err='未定义';return;}
  try{const s=new C({frequency:30});this.sensors.push(s);this.ch[key].sensor=s;
    s.addEventListener('reading',()=>{if(s.hasReading===false)return;this.ch[key].n++;this.ch[key].last=Date.now();onRead(s);});
    s.addEventListener('error',ev=>{this.ch[key].err=String((ev&&(ev.message||ev.error))||'error');});
    s.addEventListener('activate',()=>{this.ch[key].act=true;});
  }catch(e){this.ch[key].err='构造:'+String(e&&e.message||e);}},
 onShow(){for(const s of this.sensors){try{s.start();}catch(e){}}},
 onHide(){for(const s of this.sensors){try{s.stop();}catch(e){}}},
 onUnload(){clearInterval(this.timer);for(const s of this.sensors){try{s.stop();}catch(e){}}
   try{this.disableWorldAwareness&&this.disableWorldAwareness();}catch(e){}},
 line(label,c,extra){return label+': '+(c.err?('✗'+c.err):(c.n>0?'✓有数据':'已启动无数据'))+' 样本'+c.n+(extra?' '+extra:'');},
 refresh(){const os=this.orientationSensor;
  if(os&&os.quaternion&&os.timestamp!==this.waTs){this.waTs=os.timestamp;const yp=quatToYawPitch(os.quaternion);
    if(Date.now()-this.ch.abs.last>1000){this.lastQ=os.quaternion;const r=feedHead(this.tr,{q:os.quaternion,t:Date.now()});this.yaw=r.yaw;this.pitch=r.pitch;
      feedSample(this.probe,{yaw:r.yaw,pitch:r.pitch,t:Date.now()});}
    this.ch.wa.n++;this.ch.wa.last=Date.now();}
  const r=probeReport(this.probe);
  this.setData({big:'点头 '+r.nods,
   yp:'相对yaw '+(this.yaw==null?'--':this.yaw.toFixed(0))+'° pitch '+(this.pitch==null?'--':this.pitch.toFixed(0))+'° 峰值'+r.pitchMax+'°',spark:'pitch '+pitchSpark(this.probe),
   freq:'频率 '+r.hz+'Hz 样本 '+r.samples,
   noise:'噪声3σ '+r.noise3Sigma+'° 峰值 '+r.peak+'° 漂移 '+r.drift+'°',
   sAbs:this.line('姿态',this.ch.abs),sGyro:this.line('陀螺',this.ch.gyro),
   sAcc:this.line('加速',this.ch.acc,this.acc?this.acc.map(v=>v.toFixed(1)).join(','):''),
   sWa:this.line('WA姿态',this.ch.wa)});},
 onKeyDown(e){const c=e&&e.code;let y=this.data.simYaw;if(c==='ArrowLeft'||c==='ArrowUp')y-=5;if(c==='ArrowRight'||c==='ArrowDown')y+=5;this.setData({simYaw:y});
  feedSample(this.probe,{yaw:y,pitch:0,t:Date.now()});this.refresh();},
 onKeyUp(e){const c=e&&e.code;if(c==='Enter'){if(this.lastQ){calibrate(this.tr,this.lastQ);this.probe=createProbe();this.refresh();return;}const t=Date.now();feedSample(this.probe,{yaw:this.data.simYaw,pitch:16,t});feedSample(this.probe,{yaw:this.data.simYaw,pitch:2,t:t+800});this.refresh();}
  if(c==='Backspace'){wx.navigateBack();}} };
</script>
<template><view class="page"><text class="big">{{big}}</text><text class="yp">{{yp}}</text><text class="l">{{freq}}</text><text class="l">{{noise}}</text><text class="s">{{spark}}</text><text class="s">{{sAbs}}</text><text class="s">{{sGyro}}</text><text class="s">{{sAcc}}</text><text class="s">{{sWa}}</text><text class="f">单击重新校准 · 滑动模拟转头 · 双击返回</text></view></template>
<style>.page{width:480px;height:352px;background:#052412;display:flex;flex-direction:column;align-items:center;justify-content:center}.big{color:#eaffef;font-size:64px;font-weight:bold}.yp{color:#eaffef;font-size:36px;margin:4px}.l{color:#eaffef;font-size:22px;margin:3px}.s{color:#eaffef;font-size:17px;margin:2px}.f{color:#eaffef;font-size:14px;margin-top:8px}</style>
