<script def>{"navigationBarTitleText":"棱镜弧光"}</script>
<script setup>
import wx from 'wx';
export default { data:{sel:0,items:['开始游戏','字符画版','传感器探针','通道自查']},
 onKeyDown(e){const c=e&&e.code;if(c==='ArrowDown'||c==='ArrowRight')this.setData({sel:(this.data.sel+1)%4});if(c==='ArrowUp'||c==='ArrowLeft')this.setData({sel:(this.data.sel+3)%4});},
 onKeyUp(e){if(e&&(e.code==='Enter'||e.code==='Space')){wx.navigateTo({url:['/pages/canvas/canvas','/pages/game/game','/pages/probe/probe','/pages/selfcheck/selfcheck'][this.data.sel]});}} };
</script>
<template><view class="page"><text class="title">棱镜弧光</text><text class="sub">转头转弧盾 · 把光矢折回去反杀</text>
<view class="item {{sel===0?'on':''}}"><text>开始游戏</text></view>
<view class="item {{sel===1?'on':''}}"><text>字符画版</text></view>
<view class="item {{sel===2?'on':''}}"><text>传感器探针</text></view>
<view class="item {{sel===3?'on':''}}"><text>通道自查</text></view>
<text class="foot">滑动选择 · 单击确认 · v1.4.9-meteor-blend</text></view></template>
<style>.page{width:480px;height:352px;background:#052412;display:flex;flex-direction:column;align-items:center;justify-content:center}.title{color:#eaffef;font-size:40px}.sub{color:#baffc9;font-size:17px;margin:6px}.item{border:2px solid #7dff9a;padding:7px 36px;margin:5px}.item text{color:#eaffef;font-size:23px}.on{border-color:#ffffff;background:#17a844}.foot{color:#baffc9;font-size:14px;margin-top:10px}</style>
