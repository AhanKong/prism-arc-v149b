// 传感器层 v2（真机标定 2026-12-27：50.6Hz、绝对yaw115°、噪声3σ达18°、漂移5-18°、点头20计4）
// 对策（参考开源「下100层」参数）：相对校准基准四元数 + 低通平滑0.28 + 死区滞回8°进/5°出
// + 满速34° smoothstep 映射 + 近中位漂移慢速回正 + 点头阈值降低(7°/3.5°)
export const YAW_SMOOTH=0.28, DEAD_ENTER=8, DEAD_EXIT=5, YAW_FULL=34;
export const NOD_ENTER=7, NOD_EXIT=3.5, NOD_COOLDOWN=500;
const D=180/Math.PI;
export function quatToYawPitch(q){const[x,y,z,w]=q;const yaw=Math.atan2(2*(w*y+x*z),1-2*(y*y+x*x))*D;const s=2*(w*x-y*z);const pitch=Math.asin(Math.max(-1,Math.min(1,s)))*D;return{yaw,pitch};}
export function quatInv(q){const[x,y,z,w]=q;const n=x*x+y*y+z*z+w*w||1;return[-x/n,-y/n,-z/n,w/n];}
export function quatMul(a,b){const[ax,ay,az,aw]=a,[bx,by,bz,bw]=b;return[aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz];}
export function relativeYawPitch(base,q){return quatToYawPitch(quatMul(quatInv(base),q));}
const wrap=a=>((a+180)%360+360)%360-180;
export function smoothstep(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);}
export function createHeadTracker(){return{base:null,baseYaw:0,basePitch:0,yaw:0,pitch:0,active:false,drift:0,armed:false,lastNodT:-1e9,pitchPeak:0,nods:0,calibrated:false,seen:false};}
export function calibrate(tr,q){if(q){tr.base=q.slice();const yp=quatToYawPitch(q);tr.baseYaw=yp.yaw;tr.basePitch=yp.pitch;}
 tr.yaw=0;tr.pitch=0;tr.active=false;tr.drift=0;tr.armed=false;tr.pitchPeak=0;tr.calibrated=true;tr.seen=false;return tr;}
export function feedHead(tr,{q,yaw,pitch,t}){
 let ry,rp;
 if(q){if(!tr.base)calibrate(tr,q);const r=relativeYawPitch(tr.base,q);ry=wrap(r.yaw-tr.drift);rp=r.pitch;}
 else{ry=wrap(yaw-tr.baseYaw-tr.drift);rp=pitch-tr.basePitch;}
 if(!tr.seen){tr.yaw=ry;tr.pitch=rp;tr.seen=true;}
 else{tr.yaw+=wrap(ry-tr.yaw)*YAW_SMOOTH;tr.pitch+=(rp-tr.pitch)*YAW_SMOOTH;}
 if(!tr.active&&Math.abs(tr.yaw)<DEAD_ENTER)tr.drift+=tr.yaw*0.004;
 if(!tr.active&&Math.abs(tr.yaw)>DEAD_ENTER)tr.active=true;
 if(tr.active&&Math.abs(tr.yaw)<DEAD_EXIT)tr.active=false;
 const dev=tr.pitch;let nod=false;
 if(Math.abs(dev)>NOD_ENTER){tr.armed=true;tr.pitchPeak=Math.max(tr.pitchPeak,Math.abs(dev));}
 if(tr.armed&&Math.abs(dev)<NOD_EXIT&&t-tr.lastNodT>NOD_COOLDOWN){nod=true;tr.nods++;tr.lastNodT=t;tr.armed=false;tr.pitchPeak=0;}
 return{yaw:tr.yaw,pitch:tr.pitch,shield:shieldOf(tr),nod,active:tr.active};}
export function shieldOf(tr){if(!tr.active)return 0;const m=Math.abs(tr.yaw);
 const t=smoothstep((m-DEAD_EXIT)/(YAW_FULL-DEAD_EXIT));return Math.sign(tr.yaw)*t*90;}
export function mapYawToShield(yaw,zero=0){const d=wrap(yaw-zero);const m=Math.abs(d);
 if(m<=DEAD_ENTER)return 0;return Math.sign(d)*smoothstep((m-DEAD_EXIT)/(YAW_FULL-DEAD_EXIT))*90;}
export function createProbe(){return{samples:0,firstT:null,lastT:null,yaws:[],pitches:[],nods:0,lastNodT:-1e9,pitchPeak:0,pitchMax:0,armed:false};}
export function feedSample(p,{yaw,pitch,t}){if(p.firstT===null)p.firstT=t;p.lastT=t;p.samples++;p.yaws.push(yaw);p.pitches.push(pitch);if(p.yaws.length>1800){p.yaws.shift();p.pitches.shift();}
 p.pitchMax=Math.max(p.pitchMax,Math.abs(pitch));
 if(Math.abs(pitch)>NOD_ENTER){p.armed=true;p.pitchPeak=Math.max(p.pitchPeak,Math.abs(pitch));}
 if(p.armed&&Math.abs(pitch)<NOD_EXIT&&t-p.lastNodT>NOD_COOLDOWN){p.nods++;p.lastNodT=t;p.armed=false;p.pitchPeak=0;}
 return p;}
function stats(a){if(!a.length)return{mean:0,sigma:0,peak:0};const m=a.reduce((s,v)=>s+v,0)/a.length;const sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/a.length);return{mean:m,sigma:sd,peak:Math.max(...a.map(v=>Math.abs(v-m)))};}
export function probeReport(p){const dur=(p.lastT!==null&&p.firstT!==null)?(p.lastT-p.firstT)/1000:0;const ys=stats(p.yaws);const drift=p.yaws.length>10?Math.abs(p.yaws[p.yaws.length-1]-p.yaws[0]):0;
 return{hz:dur>0?+(p.samples/dur).toFixed(1):0,samples:p.samples,yawMean:+ys.mean.toFixed(1),noise3Sigma:+(3*ys.sigma).toFixed(2),peak:+ys.peak.toFixed(2),drift:+drift.toFixed(2),nods:p.nods,pitchMax:+p.pitchMax.toFixed(1),
 pass:{hz:dur>0&&p.samples/dur>=30,noise:3*ys.sigma<=2,peak:ys.peak<3}};}
export function pitchSpark(p,n=36){const a=p.pitches.slice(-n);const B='▁▂▃▄▅▆▇█';
 return a.map(v=>B[Math.min(7,Math.floor(Math.abs(v)/2))]).join('');}
