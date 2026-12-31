<script def>{"navigationBarTitleText":"通道自查"}</script>
<script setup>
// 四象限对照自查页（诊断入口，非正式菜单默认项）：一次打开定通道。
// 左上文字 / 右上 view色块 / 左下裸canvas（无class、仅width/height）/ 右下 image。
// 用全局 wx，不引入 wx 模块；onReady 取 ctx 并 flush；diag 行报 ctx 状态与版本。
export default { data:{diag:'ctx未取',tick:0},
 onReady(){let ctx=null;try{ctx=wx.createCanvasContext('sc');}catch(e){}
   this.ctx=ctx;
   this.setData({diag:(ctx?'ctxOK':'ctxNULL')+' wx='+(typeof wx)+' v1.4.9-meteor-blend'});
   const draw=()=>{if(!this.ctx)return;const c=this.ctx;
     c.fillStyle='#052412';c.fillRect(0,0,232,140);
     c.fillStyle='#2bff62';c.fillRect(16,16,88,52);
     c.beginPath();c.arc(168,42,30,0,6.2832);c.fill();
     c.fillStyle='#baffc9';c.font='bold 24px sans-serif';c.fillText('CANVAS',52,108);
     c.flush();};
   draw();this.timer=setInterval(()=>{draw();this.setData({tick:this.data.tick+1});},1000);},
 onUnload(){clearInterval(this.timer);},
 onKeyUp(e){if(e&&e.code==='Backspace')wx.navigateBack();} };
</script>
<template><view class="page">
<view class="row"><view class="cell"><text class="t">1文字 TEXT OK</text><text class="t">v1.4.9-meteor-blend</text></view>
<view class="cell"><view class="block"></view><text class="t">2色块view</text></view></view>
<view class="row"><view class="cell"><canvas id="sc" width="232" height="140"></canvas><text class="t">3裸canvas</text></view>
<view class="cell"><image src="../../assets/check.png" class="img"></image><text class="t">4image本地图</text></view></view>
<text class="diag">{{diag}} t{{tick}} · 双击返回</text>
</view></template>
<style>.page{width:480px;height:352px;background:#052412;display:flex;flex-direction:column;align-items:center}.row{display:flex;flex-direction:row}.cell{width:240px;display:flex;flex-direction:column;align-items:center}.t{color:#eaffef;font-size:20px}.block{width:120px;height:64px;background:#2bff62;margin:10px}.img{width:160px;height:110px}.diag{color:#baffc9;font-size:17px;margin-top:6px}</style>
