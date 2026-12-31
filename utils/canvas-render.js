// 《棱镜弧光》Canvas 守核心立体特效渲染（v1.4.9-meteor-blend）
// v1.4.9：流星头尾一体(单条连续宽度曲线+亮度单调渐弱,无菱形头/圆光晕/尾根拼接),反弹激光干净利落(白芯+薄晕两层,起收干脆)；v1.4.8流星深底；v1.4.6拉长拖尾；v1.4.2光弧比例修正(半径36/带宽8/完美区6)；v1.4.1核心下移81.3%；v1.4留存包；v1.3.6降闪、去逼近圆圈、像素判定与画面对齐。
// 骨架按已过审策划案：核心悬浮画面下部，光矢四轨道射向核心，转头转弧盾迎击
// 完美偏斜反杀 / 点头震波。赛道变道版（v1.2.x）作废。
// 单绿明度阶梯、Canvas2D 伪3D 纵深、自适应冲 60FPS（utils/fps.js）。
// 纯逻辑：只吃 ctx 接口，本地可记录回放成演示帧，测试可数绘制操作。
// 特效状态（粒子池/震屏/光束/顿帧）由 createFx 持有，页面层每帧 feedEvents+updateFx。
import { boltGeometry, effectiveWindows, SCREEN_W, SCREEN_H, CORE_CX, CORE_CY,
  CORE_R_PX, SHIELD_R_PX, SHIELD_BAND_PX, SHIELD_CONTACT_R, HP_RING_R_PX, BOLT_REACH_PX } from './prism-core.js';
export const W = SCREEN_W, H = SCREEN_H;
export const CX = CORE_CX, CY = CORE_CY;  // 核心下部：光矢只从上/两侧来，上方留纵深
export const CORE_R = CORE_R_PX, SHIELD_R = SHIELD_R_PX; // 核心+护盾收小，给光矢与界面腾空间
export const HP_RING_R = HP_RING_R_PX, HP_LINE_W = 7, SHIELD_LINE_W = 5, PERFECT_LINE_W = 6; // v1.4.2弧比例:带宽8内主线5/完美区6清晰不喧宾夺主
export const ARC_FORM_SCALE = [1, 1, 1, 1]; // 倍率x1-x4弧半径放大系数恒1:形态靠残影/中心线/端帽,不放大
export const BOLT_REACH = BOLT_REACH_PX;  // 光矢出生更远更靠边缘，飞来路径更长
export { SHIELD_CONTACT_R };
export const MAX_FLASH_ALPHA = 0.15;      // 全屏闪上限：降闪不刺眼，单绿久看不累
export const MAX_PARTICLES = 420;         // 粒子池上限（复用，不无限涨）
export const MAX_DRAW_PARTICLES = 44;   // 单帧绘制粒子上限（控绘制量，峰值≤500）
// 反馈强度定版（v1.3.2：画面反馈不够 -> 全面加码，测试断言下限）
export const PERFECT_HITSTOP_MS = 90, MISS_HITSTOP_MS = 70, LIMIT_HITSTOP_MS = 80;
export const PERFECT_PARTICLES = 72, DEFLECT_PARTICLES = 42, MISS_PARTICLES = 94, LIMIT_PARTICLES = 90;
export const VERSION = 'v1.4.9-meteor-blend';
// 光矢形态（v1.4.9流星头尾一体）：一颗完整流星，不是头+尾巴拼接。
// 旧版割裂根源：绿菱形头(暗)+圆光晕，与白色粗尾根(宽于头)在头尾交界硬拼。
// 新版：单条连续宽度曲线(尖端圆润长到最宽->一路收尖到尾尖)，亮度从头到尾单调渐弱，
// 分段只切同一条轮廓(相邻段共享边界宽度)，光晕拉长沿轴渐入尾部，亮脊线从头贯入尾中段渐灭。
// 尾远处就有（普通矢远端118px），随逼近平滑渐长到196px、速度越快尾越长（疾行+35%），
// 全程连续变化、贴近不突然拉长；尖端仍对齐像素判定尖端。深暗绿底上白核长尾最跳。
export const BOLT_HEAD_LEN_PX = 18, BOLT_HEAVY_HEAD_LEN_PX = 22, BOLT_SMALL_HEAD_LEN_PX = 14;
// 拖尾远端/近端长度（dist=1远 / dist=0贴核心，中间线性平滑）
export const BOLT_TRAIL_FAR_PX = 118, BOLT_TRAIL_NEAR_PX = 196;
export const BOLT_HEAVY_TRAIL_FAR_PX = 104, BOLT_HEAVY_TRAIL_NEAR_PX = 172;
export const BOLT_SMALL_TRAIL_FAR_PX = 84, BOLT_SMALL_TRAIL_NEAR_PX = 140;
export const BOLT_TRAIL_LEN_PX = BOLT_TRAIL_FAR_PX; // 兼容旧名：远端拖尾长
export const BOLT_LEN_PX = BOLT_HEAD_LEN_PX + BOLT_TRAIL_NEAR_PX;
export const BOLT_HEAVY_LEN_PX = BOLT_HEAVY_HEAD_LEN_PX + BOLT_HEAVY_TRAIL_NEAR_PX;
export const BOLT_SMALL_LEN_PX = BOLT_SMALL_HEAD_LEN_PX + BOLT_SMALL_TRAIL_NEAR_PX;
export const BOLT_HALF_W_PX = 6, BOLT_HEAVY_HALF_W_PX = 9, BOLT_SMALL_HALF_W_PX = 4;
export const METEOR_BODY_SEGMENTS = 9; // 流星本体分段：只切同一条连续轮廓,相邻段共享边界宽度无拼接缝
export const BOLT_TRAIL_SEGMENTS = METEOR_BODY_SEGMENTS; // 兼容旧名
// 本体亮度单调渐弱：头最白最实 -> 尾尖亮绿半透融入深底,头尾无亮度跳变
export const BOLT_TRAIL_SHADES = ['#ffffff','#f4fff6','#eaffef','#d2ffe0','#baffc9','#8fffab','#5cff85','#2bff62','#1fe055'];
export const BOLT_TRAIL_ALPHAS = [1,1,0.98,0.94,0.86,0.72,0.54,0.34,0.16];
export const METEOR_SPINE_SEGMENTS = 4; // 亮脊线段数：白芯从头贯入尾中段渐灭,头尾一体
export const METEOR_SPINE_FRACS = [0,0.14,0.27,0.39,0.5]; // 脊线覆盖本体前50%长度
export const METEOR_SPINE_SHADES = ['#ffffff','#ffffff','#f4fff6','#eaffef'];
export const METEOR_SPINE_ALPHAS = [0.95,0.8,0.55,0.25];
export const METEOR_SPINE_WIDTH_SCALE = 0.42; // 脊线半宽=本体半宽×0.42,随本体一起收尖
export const METEOR_HALO_SEGMENTS = 2; // 光晕拉长沿轴两段渐入尾部,不再是头上一个圆
export const METEOR_HALO_FRACS = [0,0.16,0.38]; // 光晕覆盖本体前38%,向尾渐灭
export const METEOR_HALO_WIDTH_SCALE = [1.9,1.45]; // 光晕半宽系数(×本体半宽),向尾收窄贴合本体
export const METEOR_HALO_ALPHAS = [0.16,0.08];
export const METEOR_SPARKS = 4; // 每颗流星尾迹火花/星尘数(沿尾散落,向后漂移渐灭)
export const METEOR_HEAD_GLOW_R = METEOR_HALO_WIDTH_SCALE[0]; // 兼容旧名:光晕最大半宽系数
export const COUNTER_LASER_LEN_PX = 470; // 反杀/反弹激光：长光束贯穿整条轨道
export const COUNTER_PULSE_LEN_PX = COUNTER_LASER_LEN_PX; // 兼容旧名
// 激光干净利落（v1.4.9）：只两层——薄晕+白芯,不毛不糊不多层拖沓;击杀数只微增线宽
export const LASER_LAYERS = [ // [基础线宽, 每击杀增宽, alpha, 颜色] 薄晕->白芯
  [6, 1.2, 0.28, '#3dff6e'],
  [2.4, 0.4, 1, '#ffffff'],
];
export const LASER_SOURCE_R = 4.5; // 弧盾处激光源小亮点,干脆不糊成一团
// 激光时序：瞬间满亮 -> 短暂保持 -> 快速收掉,起收干脆不拖沓
export function laserAlpha(k) {
  const x = Math.max(0, Math.min(1, k));
  return x < 0.5 ? 1 : Math.max(0, 1 - (x - 0.5) / 0.5);
}
// 流星连续宽度曲线：距尖端d处的半宽。尖端0 -> 头部峰值处最宽(圆润长成)
// -> 一路平滑收尖到尾尖0。头尾交界(d=headLen)只是曲线上普通一点,无宽度/亮度跳变。
export function meteorHalfWidthAt(d, headLen, trailLen, halfW) {
  const len = headLen + trailLen, peak = headLen * 0.5;
  const dd = Math.max(0, Math.min(len, d));
  if (dd <= peak) { const x = peak ? dd / peak : 1; return halfW * Math.sqrt(Math.max(0, 2 * x - x * x)); }
  const u = (dd - peak) / Math.max(1, len - peak);
  return halfW * Math.pow(1 - u, 1.28);
}
// 本体分段边界(距尖端距离)：头密尾疏,亮度变化快的头部切细、尾部切粗
export function meteorSegmentBounds(headLen, trailLen) {
  const len = headLen + trailLen, out = [];
  for (let i = 0; i <= METEOR_BODY_SEGMENTS; i++)
    out.push(len * Math.pow(i / METEOR_BODY_SEGMENTS, 1.45));
  return out;
}
// 拖尾长度：dist平滑渐长 x 速度系数（speed约0.24慢..0.74疾行，系数0.9..1.25）
export function boltTrailLen(dist = 1, kind = 'normal', small = false, speed = 0.36) {
  const d = Math.max(0, Math.min(1, dist));
  const far = small ? BOLT_SMALL_TRAIL_FAR_PX : kind === 'heavy' ? BOLT_HEAVY_TRAIL_FAR_PX : BOLT_TRAIL_FAR_PX;
  const near = small ? BOLT_SMALL_TRAIL_NEAR_PX : kind === 'heavy' ? BOLT_HEAVY_TRAIL_NEAR_PX : BOLT_TRAIL_NEAR_PX;
  const speedK = Math.max(0.85, Math.min(1.35, 0.78 + (speed || 0.36) * 0.72)); // 流星:速度越快尾越长,疾行尾长+35%
  return (far + (near - far) * (1 - d)) * speedK;
}
export function boltShape(kind = 'normal', small = false, dist = 1, speed = 0.36) {
  const headLen = small ? BOLT_SMALL_HEAD_LEN_PX : kind === 'heavy' ? BOLT_HEAVY_HEAD_LEN_PX : BOLT_HEAD_LEN_PX;
  const halfW = small ? BOLT_SMALL_HALF_W_PX : kind === 'heavy' ? BOLT_HEAVY_HALF_W_PX : BOLT_HALF_W_PX;
  const trailLen = boltTrailLen(dist, kind, small, speed);
  return { len: headLen + trailLen, headLen, trailLen, halfW };
}
// 光矢绘制几何：尖端=判定尖端，拖尾沿轨道反向拉长（远处已有长拖尾、平滑渐长）
export function boltDrawGeometry(angleDeg, dist, kind = 'normal', small = false, speed = 0.36) {
  const p = boltPos(angleDeg, dist, kind, small), dir = dirOf(angleDeg);
  const { len, headLen, trailLen, halfW } = boltShape(kind, small, dist, speed);
  const at = d => ({ x: p.tipX + dir.x * d, y: p.tipY + dir.y * d });
  const headTail = at(headLen), tail = at(len);
  return { tipX: p.tipX, tipY: p.tipY, tailX: tail.x, tailY: tail.y,
    headTailX: headTail.x, headTailY: headTail.y,
    midX: p.tipX + dir.x * headLen * 0.45, midY: p.tipY + dir.y * headLen * 0.45,
    len, headLen, trailLen, halfW, dir };
}
const TAU = Math.PI * 2;

// 轨道角（度，0=正上方）-> 屏幕方向单位向量
export function dirOf(angleDeg) {
  const a = angleDeg * Math.PI / 180;
  return { x: Math.sin(a), y: -Math.cos(a) };
}
// 光矢 dist(1远..0贴核心) -> 屏幕位置与半径：远小近大、贴脸加速放大
export function boltPos(angleDeg, dist, kind = 'normal', small = false) {
  const geo = boltGeometry(angleDeg, dist, kind, small); // 与判定同一套像素坐标
  return { x: geo.x, y: geo.y, reach: geo.reach, r: geo.r,
    tipReach: geo.tipReach, tipX: geo.tipX, tipY: geo.tipY };
}
export const boltZ = dist => 1.1 + Math.max(0, Math.min(1, dist)) * 22; // 兼容旧接口
export const laneOf = angle => Math.sin(angle * Math.PI / 180) * 1.15;

// neon定版硬边明度分面17档：核心8/光矢6/背景3，不靠柔光晕与半透明拖尾
export const CORE_SHADES = ['#0f7a30','#12803a','#17a844','#1fe055','#2bff62','#3dff6e','#7dff9a','#eaffef']; // 核心暗面可见绿,深底上仍可读
export const BOLT_SHADES = ['#17a844','#1fe055','#2bff62','#7dff9a','#baffc9','#ffffff'];
export const BG_SHADES = ['#052412','#07331a','#0a4222']; // v1.4.8深暗绿底:流星白核长尾最跳;非纯黑,全程有画面不黑闪
export const MIN_BG_BRIGHTNESS = 36; // BG_SHADES[0]绿色通道:深暗但可见绿,非纯黑
export const NEAR_BLACK_LUM = 16; // 纯黑整屏定义:相对亮度<16视为黑屏像素,全场景须为0(深暗绿底亮度~28允许)
export const DEEP_BG_LUM = 28; // 深底背景亮度约28:黑一些但可见绿,菜单/切页/结算不黑闪
const GREENS = {
  bg0: BG_SHADES[0], nebula: BG_SHADES[2], glow: CORE_SHADES[1],
  track: '#1fe055', trackHot: '#2bff62', star: '#baffc9', faint: '#7dff9a',
  bolt: BOLT_SHADES[4], boltCore: BOLT_SHADES[5], heavy: BOLT_SHADES[2],
  arc: '#3dff6e', arcDim: '#12803a', core: CORE_SHADES[7], coreMid: CORE_SHADES[6],
  hud: '#eaffef', beam: '#eaffef',
};
export const TRACKS_RENDER = [-66, -33, 0, 33, 66];
export const SCENERY_MAX_ALPHA = 0.8; // 风景明度封顶:只用BG_SHADES暗档,不抢光矢与白区
export const SCENERY_PARALLAX_PX = 4;  // 动态视差限速:最大漂移4px,不跟随转头防晕

// ---------- 特效状态：粒子池 / 光束 / 震屏 / 闪光 / 顿帧 ----------
export function createFx(seed = 12345) {
  let a = seed >>> 0;
  const rng = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return {
    rng, particles: [], beams: [], ringsFx: [], diamonds: [], dimTrack: -1, dimT: 0,
    shake: 0, shakeT: 0, flash: 0, flashKind: 'hit', hitstopMs: 0,
    recoil: 0, coreHit: 0, shieldHist: [], multSeen: 1, t: 0,
    arcFlash: 0, vignette: 0, multPop: 0, ambientAcc: 0,
  };
}
function spawn(fx, n, x, y, opt = {}) {
  const { speed = 120, life = 0.55, size = 2.6, dir = null, spread = TAU, color = GREENS.coreMid, drag = 2.2, grav = 0 } = opt;
  for (let i = 0; i < n; i++) {
    if (fx.particles.length >= MAX_PARTICLES) fx.particles.shift(); // 池满回收最旧
    const ang = dir === null ? fx.rng() * TAU : dir + (fx.rng() - 0.5) * spread;
    const sp = speed * (0.35 + fx.rng() * 0.95);
    fx.particles.push({
      x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - grav,
      life: life * (0.6 + fx.rng() * 0.8), age: 0,
      size: size * (0.6 + fx.rng() * 0.9), color, drag,
    });
  }
}
const TRACKS = TRACKS_RENDER;
// core 事件 -> 打击感演出（震屏/粒子/光束/顿帧/后坐）
export function feedEvents(fx, events, g) {
  for (const ev of events || []) {
    const ang = ev.track !== undefined ? TRACKS[ev.track] : (g ? g.shieldAngle : 0);
    const dir = dirOf(ang || 0);
    const px = CX + dir.x * SHIELD_R, py = CY + dir.y * SHIELD_R;
    if (ev.type === 'perfect') {
      fx.beams.push({ angle: ang, age: 0, ttl: 0.34, kills: ev.kills || 0 }); if (fx.beams.length > 4) fx.beams.shift();
      // 反杀不压暗其余轨道
      for (const kd of (ev.killDists || [])) { const kp = boltPos(ang, kd); fx.diamonds.push({ x: kp.x, y: kp.y, age: 0, ttl: 0.45 }); if (fx.diamonds.length > 8) fx.diamonds.shift(); }
      spawn(fx, 52 + (ev.kills || 0) * 20, px, py, { speed: 230, life: 0.7, size: 3.4 });
      spawn(fx, 20, px, py, { speed: 320, life: 0.45, size: 2.2, dir: Math.atan2(dir.y, dir.x), spread: 0.7 });
      for (const kd of (ev.killDists || [])) { const kp = boltPos(ang, kd);
        spawn(fx, 30, kp.x, kp.y, { speed: 260, life: 0.75, size: 3.6 }); } // 被贯穿光矢大爆散
      fx.shake = Math.min(14, fx.shake + 5); fx.recoil = 1.6; fx.arcFlash = 0.35; fx.multPop = 1;
      fx.hitstopMs = Math.max(fx.hitstopMs, PERFECT_HITSTOP_MS);
      fx.flash = Math.max(fx.flash, 0.06); fx.flashKind = 'perfect';
    } else if (ev.type === 'deflect') {
      spawn(fx, 28, px, py, { speed: 190, life: 0.5, size: 2.6, color: GREENS.coreMid });
      spawn(fx, 14, px, py, { speed: 300, life: 0.55, size: 3.2, dir: Math.atan2(dir.y, dir.x), spread: 1.1, color: GREENS.bolt }); // 碎片飞散
      fx.shake = Math.min(14, fx.shake + 2.4); fx.recoil = Math.max(fx.recoil, 0.9); fx.arcFlash = Math.max(fx.arcFlash, 0.22);
    } else if (ev.type === 'crack') {
      spawn(fx, 34, px, py, { speed: 210, life: 0.55, size: 3.4, color: GREENS.heavy });
      spawn(fx, 12, px, py, { speed: 320, life: 0.5, size: 3, dir: Math.atan2(dir.y, dir.x), spread: 0.9 });
      fx.shake = Math.min(14, fx.shake + 3.6); fx.recoil = Math.max(fx.recoil, 1.1); fx.arcFlash = Math.max(fx.arcFlash, 0.28);
    } else if (ev.type === 'split' || ev.type === 'lag' || ev.type === 'bounce') {
      spawn(fx, ev.type==='split'?46:30, px, py, { speed: 240, life: 0.6, size: 3.2 });
      fx.shake = Math.min(14, fx.shake + 3); fx.recoil = Math.max(fx.recoil, 1.1); fx.arcFlash = Math.max(fx.arcFlash, 0.3);
    } else if (ev.type === 'miss') {
      spawn(fx, 60, CX, CY, { speed: 280, life: 0.9, size: 3.8, color: GREENS.bolt });
      spawn(fx, 34, CX, CY, { speed: 150, life: 1.1, size: 5, color: GREENS.heavy }); // 护盾碎裂喷
      fx.ringsFx.push({ age: 0, ttl: 0.6, kind: 'hit' });
      fx.shake = Math.min(16, fx.shake + 13); fx.coreHit = 1; fx.vignette = 1;
      fx.hitstopMs = Math.max(fx.hitstopMs, MISS_HITSTOP_MS);
      fx.flash = Math.max(fx.flash, 0.14); fx.flashKind = 'hit';
    } else if (ev.type === 'shockwave') {
      fx.ringsFx.push({ age: 0, ttl: ev.limit ? 0.85 : 0.55, kind: ev.limit ? 'limit' : 'wave' });
      spawn(fx, ev.limit ? LIMIT_PARTICLES : 48, CX, CY, { speed: ev.limit ? 400 : 290, life: 0.8, size: 3.2 });
      fx.shake = Math.min(16, fx.shake + (ev.limit ? 10 : 5));
      fx.hitstopMs = Math.max(fx.hitstopMs, ev.limit ? LIMIT_HITSTOP_MS : 55);
      if (ev.limit) { fx.flash = Math.max(fx.flash, 0.08); fx.flashKind = 'perfect'; fx.multPop = 1; }
    } else if (ev.type === 'overload') {
      spawn(fx, 64, CX, CY, { speed: 240, life: 1.0, size: 3.4, grav: 60 }); // 倍率/过载喷泉
      fx.flash = Math.max(fx.flash, 0.05); fx.flashKind = 'perfect';
    }
  }
  // 倍率升级粒子喷泉
  const mult = g ? (g.multiplier || 1) : 1;
  if (mult > fx.multSeen) { spawn(fx, 60, CX, CY + CORE_R, { speed: 210, life: 0.95, size: 3.4, dir: -Math.PI / 2, spread: 1.5, grav: 40 }); fx.multPop = 1; }
  fx.multSeen = mult;
  return fx;
}
export function updateFx(fx, dt) {
  const d = Math.max(0, Math.min(0.05, dt || 0));
  fx.t += d;
  fx.shake *= Math.exp(-7.5 * d); if (fx.shake < 0.05) fx.shake = 0;   // 震屏衰减
  fx.flash *= Math.exp(-9 * d); if (fx.flash < 0.01) fx.flash = 0;
  fx.recoil *= Math.exp(-8 * d);
  fx.coreHit *= Math.exp(-6 * d);
  fx.arcFlash *= Math.exp(-7 * d); if (fx.arcFlash < 0.02) fx.arcFlash = 0;
  fx.vignette *= Math.exp(-3.2 * d); if (fx.vignette < 0.02) fx.vignette = 0;
  fx.multPop *= Math.exp(-5 * d); if (fx.multPop < 0.02) fx.multPop = 0;
  // 高倍率环境粒子：连击越高画面越活
  if (fx.multSeen >= 3) { fx.ambientAcc += d * (fx.multSeen - 2) * 8;
    while (fx.ambientAcc >= 1) { fx.ambientAcc -= 1;
      spawn(fx, 1, CX + (fx.rng() - 0.5) * 460, CY - 80 + (fx.rng() - 0.5) * 320,
        { speed: 26, life: 1.1, size: 1.6, dir: -Math.PI / 2, spread: 0.8, color: GREENS.track }); } }
  fx.hitstopMs = Math.max(0, fx.hitstopMs - d * 1000);
  for (const p of fx.particles) {
    p.age += d;
    const dr = Math.exp(-p.drag * d);
    p.vx *= dr; p.vy *= dr; p.x += p.vx * d; p.y += p.vy * d;
  }
  fx.particles = fx.particles.filter(p => p.age < p.life);
  for (const b of fx.beams) b.age += d;
  fx.beams = fx.beams.filter(b => b.age < b.ttl);
  for (const r of fx.ringsFx) r.age += d;
  fx.ringsFx = fx.ringsFx.filter(r => r.age < r.ttl);
  for (const dm of fx.diamonds) dm.age += d;
  fx.diamonds = fx.diamonds.filter(dm => dm.age < dm.ttl);
  fx.dimT = Math.max(0, fx.dimT - d); if (!fx.dimT) fx.dimTrack = -1;
  return fx;
}
// 震屏偏移：高频衰减抖动，amp 有上限不晕
export function shakeOffset(fx) {
  if (!fx || !fx.shake) return { x: 0, y: 0 };
  const t = fx.t * 90;
  return { x: Math.sin(t * 1.7) * fx.shake, y: Math.cos(t * 2.3) * fx.shake * 0.75 };
}

// 星尘景深层（确定性伪随机，三层明度/漂移）
const STARS = (() => {
  let a = 987654321; const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: 72 }, () => ({ x: rnd() * W, y: rnd() * H, z: 0.3 + rnd() * 0.7, ph: rnd() * TAU }));
})();

// 渲染一帧。opts: {msg,sub,flash,eventLabel,diag,fx}
// 返回本帧绘制操作数。
export function renderFrame(ctx, g, opts = {}) {
  let ops = 0;
  const fillRect = (...a) => { ctx.fillRect(...a); ops++; };
  const fill = () => { ctx.fill(); ops++; };
  const stroke = () => { ctx.stroke(); ops++; };
  const text = (...a) => { ctx.fillText(...a); ops++; };
  const t = g.t || 0, mult = g.multiplier || 1;
  const shield = g.shieldAngle || 0;
  const fx = opts.fx || null;
  const sh = shakeOffset(fx);
  const cx = CX + sh.x, cy = Math.min(CY + 2, CY + sh.y); // 震屏向下钳制：下沿不裁切不压diag
  const breathe = 1 + Math.sin(t * 2.4) * 0.03 + (mult - 1) * 0.015; // 核心呼吸/倍率放大收敛,不与弧抢比例

  // 背景 + 微星云明度层
  ctx.globalAlpha = 1; ctx.fillStyle = BG_SHADES[0]; fillRect(0, 0, W, H);
  // 背景3档硬边分面：斜切多边形带，景深层次不用柔光晕
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = BG_SHADES[1 + (i % 2)];
    const y0 = i * 62 - 20 + sh.y * 0.2, skew = (i % 2 ? 90 : -70);
    ctx.beginPath(); ctx.moveTo(-20, y0); ctx.lineTo(W + 20, y0 + skew * 0.3);
    ctx.lineTo(W + 20, y0 + 30); ctx.lineTo(-20, y0 + 30 - skew * 0.3); ctx.closePath(); fill();
  }
  // 深空导轨扇面底纹（硬边三角分面）
  for (let i = 0; i < TRACKS.length - 1; i++) {
    const d0 = dirOf(TRACKS[i]), d1 = dirOf(TRACKS[i + 1]);
    ctx.fillStyle = BG_SHADES[1 + (i % 2)];
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + d0.x * 520, cy + d0.y * 520); ctx.lineTo(cx + d1.x * 520, cy + d1.y * 520);
    ctx.closePath(); fill();
  }
  // 风景美化（v1.4）：单绿明度分层剪影与地图绑定，暗档封顶不抢判定，视差限速不闪
  const scenery = g.map?.scenery || 'well';
  const par = Math.sin(t * 0.12) * SCENERY_PARALLAX_PX; // 慢漂移，不跟随转头
  ctx.globalAlpha = SCENERY_MAX_ALPHA;
  if (scenery === 'well') { // 棱镜井：井壁同心环 + 井口星空带
    ctx.strokeStyle = BG_SHADES[2]; ctx.lineWidth = 10;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(cx, cy, 120 + i * 74, Math.PI * 1.08, Math.PI * 1.92); stroke(); }
    ctx.fillStyle = BG_SHADES[2];
    for (let i = 0; i < 5; i++) fillRect(40 + i * 96 + par, 44 + (i % 2) * 16, 34, 3);
  } else if (scenery === 'cliff') { // 断崖风廊：两侧山峦剪影 + 云海横带
    ctx.fillStyle = BG_SHADES[2];
    for (const side of [0, 1]) {
      ctx.beginPath();
      const bx = side ? W : 0, sgn = side ? -1 : 1;
      ctx.moveTo(bx, H); ctx.lineTo(bx, 120);
      ctx.lineTo(bx + sgn * (54 + par), 190); ctx.lineTo(bx + sgn * 30, 250);
      ctx.lineTo(bx + sgn * (72 - par), 310); ctx.lineTo(bx + sgn * 44, H);
      ctx.closePath(); fill();
    }
    ctx.fillStyle = BG_SHADES[1];
    for (let i = 0; i < 4; i++) fillRect(((i * 150 + t * 3) % (W + 160)) - 80, 66 + i * 34, 110, 7); // 云海慢流
  } else { // 星尘回廊：极光缎带 + 回廊拱门剪影
    ctx.strokeStyle = BG_SHADES[2]; ctx.lineWidth = 13;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      for (let x = -20; x <= W + 20; x += 60)
        ctx.lineTo(x, 40 + i * 30 + Math.sin(x * 0.012 + t * 0.25 + i * 1.7) * 13);
      stroke();
    }
    ctx.strokeStyle = BG_SHADES[1]; ctx.lineWidth = 9;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(cx, cy + 130, 150 + i * 66, Math.PI * 1.12, Math.PI * 1.88); stroke(); }
  }
  ctx.globalAlpha = 1;
  // 星尘景深（近层亮且漂移快，远层暗）
  for (const s of STARS) {
    const drift = (t * 6 * s.z) % 24;
    const tw = 0.22 + 0.34 * Math.abs(Math.sin(t * (1 + s.z) + s.ph));
    ctx.globalAlpha = tw * s.z; ctx.fillStyle = GREENS.star;
    const sz = s.z > 0.75 ? 2.4 : 1.5;
    fillRect(s.x + sh.x * s.z * 0.5, (s.y + drift) % H + sh.y * s.z * 0.5, sz, sz);
  }
  ctx.globalAlpha = 1;

  // 四轨道引导光轨（流动虚线，从深处指向核心）
  for (let ti = 0; ti < TRACKS.length; ti++) {
    const ang = TRACKS[ti];
    const dimmed = false; // 不压暗轨道
    const dir = dirOf(ang);
    for (let i = 0; i < 7; i++) {
      const ph = ((i / 7 + t * 0.8) % 1);
      const r0 = SHIELD_R + 20 + ph * 380, r1 = r0 + 18 + ph * 40;
      ctx.globalAlpha = dimmed ? 0.04 : 0.07 + ph * 0.17; ctx.strokeStyle = dimmed ? BG_SHADES[2] : GREENS.track;
      ctx.lineWidth = 1 + ph * 2;
      ctx.beginPath();
      ctx.moveTo(cx + dir.x * r0, cy + dir.y * r0);
      ctx.lineTo(cx + dir.x * r1, cy + dir.y * r1); stroke();
    }
  }
  ctx.globalAlpha = 1;

  // 脉冲环：从远处扩来收向核心，贴近最亮（点头时机）
  for (const r of (g.rings || [])) {
    const rad = SHIELD_R + 16 + Math.max(0, r.dist) * 390;
    ctx.globalAlpha = r.dist < 0.25 ? 0.65 : 0.38;
    ctx.strokeStyle = r.dist < 0.25 ? GREENS.bolt : GREENS.trackHot;
    ctx.lineWidth = r.dist < 0.25 ? 4 : 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); stroke();
  }
  ctx.globalAlpha = 1;

  // 光矢=流星头尾一体（v1.4.9）：单条连续宽度曲线从尖端圆润长到最宽、一路收尖到尾尖，
  // 亮度单调渐弱；无菱形头、无圆光晕、无尾根拼接。远处已有长尾、平滑渐长、速度越快尾越长。
  const bolts = [...(g.bolts || [])].sort((a, b) => b.dist - a.dist);
  for (const b of bolts) {
    const geo = boltDrawGeometry(b.angle, b.dist, b.kind, b.small, b.speed);
    const dir = geo.dir, hw = geo.halfW;
    const tipx = geo.tipX + sh.x, tipy = geo.tipY + sh.y;       // 尖端=像素判定尖端
    const mx = geo.midX + sh.x, my = geo.midY + sh.y;           // 头部中心(trait标记锚点)
    const bodyW = d => meteorHalfWidthAt(d, geo.headLen, geo.trailLen, hw);
    // 沿轴梯形段：d0/d1距尖端距离,w0/w1对应半宽;相邻段共享边界宽度,轮廓无缝
    const segQuad = (d0, d1, w0, w1) => {
      const ax = tipx + dir.x * d0, ay = tipy + dir.y * d0;
      const bx2 = tipx + dir.x * d1, by2 = tipy + dir.y * d1;
      ctx.beginPath();
      ctx.moveTo(ax - dir.y * w0, ay + dir.x * w0);
      ctx.lineTo(bx2 - dir.y * w1, by2 + dir.x * w1);
      ctx.lineTo(bx2 + dir.y * w1, by2 - dir.x * w1);
      ctx.lineTo(ax + dir.y * w0, ay - dir.x * w0);
      ctx.closePath(); fill();
    };
    // 光晕拉长沿轴：从尖端向尾渐窄渐淡贴合本体,渐入尾部(不再是头上一个圆)
    for (let seg = 0; seg < METEOR_HALO_SEGMENTS; seg++) {
      const d0 = geo.len * METEOR_HALO_FRACS[seg], d1 = geo.len * METEOR_HALO_FRACS[seg + 1];
      const s0 = METEOR_HALO_WIDTH_SCALE[seg];
      const s1 = seg + 1 < METEOR_HALO_SEGMENTS ? METEOR_HALO_WIDTH_SCALE[seg + 1] : 1.15;
      ctx.globalAlpha = METEOR_HALO_ALPHAS[seg]; ctx.fillStyle = '#7dff9a';
      segQuad(d0, d1, Math.max(hw * 0.55, bodyW(d0) * s0), bodyW(d1) * s1);
    }
    // 本体9段：同一条轮廓切段上色,头白实->尾亮绿半透,亮度单调渐弱无跳变
    const bounds = meteorSegmentBounds(geo.headLen, geo.trailLen);
    for (let seg = 0; seg < METEOR_BODY_SEGMENTS; seg++) {
      ctx.globalAlpha = BOLT_TRAIL_ALPHAS[seg]; ctx.fillStyle = BOLT_TRAIL_SHADES[seg];
      segQuad(bounds[seg], bounds[seg + 1], bodyW(bounds[seg]), bodyW(bounds[seg + 1]));
    }
    // 亮脊线：白芯从尖端贯入尾中段渐灭,随本体一起收尖,头尾一体
    for (let seg = 0; seg < METEOR_SPINE_SEGMENTS; seg++) {
      const d0 = geo.len * METEOR_SPINE_FRACS[seg], d1 = geo.len * METEOR_SPINE_FRACS[seg + 1];
      ctx.globalAlpha = METEOR_SPINE_ALPHAS[seg]; ctx.fillStyle = METEOR_SPINE_SHADES[seg];
      segQuad(d0, d1, bodyW(d0) * METEOR_SPINE_WIDTH_SCALE, bodyW(d1) * METEOR_SPINE_WIDTH_SCALE);
    }
    ctx.globalAlpha = 1;
    // 流星尾迹火花/星尘：沿尾散落、向后漂移、越远越小越淡（确定性伪随机,不闪烁乱跳）
    for (let si = 0; si < METEOR_SPARKS; si++) {
      const seed = ((b.id || 7) * 131 + si * 57 + Math.round(b.angle) * 3) >>> 0;
      const h1 = ((seed * 2654435761) >>> 0) / 4294967296;
      const h2 = (((seed ^ 0x9e3779b9) * 2246822519) >>> 0) / 4294967296;
      const frac = (si / METEOR_SPARKS + h1 * 0.18 + t * (0.55 + (b.speed || 0.36))) % 1; // 向尾漂移
      const sd = geo.headLen + frac * geo.trailLen;
      const perp = (h2 - 0.5) * 2 * (2 + frac * hw * 1.7); // 越向尾散得越开
      const sx = tipx + dir.x * sd - dir.y * perp, sy = tipy + dir.y * sd + dir.x * perp;
      const sz = Math.max(0.8, (1 - frac) * 2.8);
      ctx.globalAlpha = (1 - frac) * 0.85;
      ctx.fillStyle = si % 3 === 0 ? '#ffffff' : si % 3 === 1 ? '#baffc9' : '#7dff9a';
      fillRect(sx - sz / 2, sy - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
    // 无逼近提示圆圈：流星本体尖端=像素判定尖端
    if (b.kind === 'heavy') { // 重矢裂纹感：暗色折线压在亮本体上
      ctx.strokeStyle = '#12803a'; ctx.lineWidth = 1.6; // 重矢裂纹:可见绿,不用近黑
      ctx.beginPath();
      ctx.moveTo(mx - hw * 0.9, my - hw * 0.5); ctx.lineTo(mx, my + hw * 0.1);
      ctx.lineTo(mx + hw * 0.7, my - hw * 0.3); stroke();
      ctx.beginPath();
      ctx.moveTo(mx, my + hw * 0.1); ctx.lineTo(mx + hw * 0.25, my + hw * 0.85); stroke();
    }
    // trait外观标记:迟滞方框/分裂双点/反弹菱形/疾行侧刻,一眼可辨
    const tr=b.traits||[];
    if(tr.includes('lag')){ctx.strokeStyle=BOLT_SHADES[3];ctx.lineWidth=2.5;const br=hw+4;
      ctx.beginPath();ctx.moveTo(mx-br,my-br);ctx.lineTo(mx+br,my-br);ctx.lineTo(mx+br,my+br);ctx.lineTo(mx-br,my+br);ctx.closePath();stroke();}
    if(tr.includes('split')){ctx.fillStyle='#ffffff';
      fillRect(mx-dir.y*(hw+5)-2,my+dir.x*(hw+5)-2,4,4);fillRect(mx+dir.y*(hw+5)-2,my-dir.x*(hw+5)-2,4,4);}
    if(tr.includes('bounce')){ctx.strokeStyle=BOLT_SHADES[4];ctx.lineWidth=2.5; // 反弹标记:小菱形框(不用圆圈)
      const br=hw+5;ctx.beginPath();ctx.moveTo(mx,my-br);ctx.lineTo(mx+br*0.72,my);ctx.lineTo(mx,my+br);ctx.lineTo(mx-br*0.72,my);ctx.closePath();stroke();}
    if(tr.includes('swift')){ctx.strokeStyle='#ffffff';ctx.lineWidth=2; // 疾行侧刻:本体两侧短刻
      for(const sgn of [-1,1]){ctx.beginPath();
        ctx.moveTo(mx+dir.y*sgn*(hw+3)-dir.x*5,my-dir.x*sgn*(hw+3)-dir.y*5);
        ctx.lineTo(mx+dir.y*sgn*(hw+3)+dir.x*5,my-dir.x*sgn*(hw+3)+dir.y*5);stroke();}}
  }
  ctx.globalAlpha = 1;

  // 反杀/反弹激光干净利落（v1.4.9）：单束两层(薄晕+白芯)沿原轨道贯穿整屏，
  // 瞬间满亮、短暂保持、快速收掉;不毛不糊,与来袭流星长尾一眼可分。
  if (fx) for (const bm of fx.beams) {
    const k = bm.age / bm.ttl, dir = dirOf(bm.angle);
    const r0 = SHIELD_R - 6, r1 = COUNTER_LASER_LEN_PX; // 贯穿：弧盾->屏外
    const fade = laserAlpha(k);
    for (const [lw0, lwKill, al, col] of LASER_LAYERS) {
      ctx.globalAlpha = fade * al; ctx.strokeStyle = col;
      ctx.lineWidth = lw0 + Math.min(3, bm.kills || 0) * lwKill;
      ctx.beginPath();
      ctx.moveTo(cx + dir.x * r0, cy + dir.y * r0);
      ctx.lineTo(cx + dir.x * r1, cy + dir.y * r1); stroke();
    }
    ctx.globalAlpha = fade; ctx.fillStyle = '#ffffff'; // 弧盾处激光源小亮点
    ctx.beginPath(); ctx.arc(cx + dir.x * SHIELD_R, cy + dir.y * SHIELD_R, LASER_SOURCE_R, 0, TAU); fill();
  }
  ctx.globalAlpha = 1;

  // 反杀爆菱形环（被贯穿光矢原地爆开，可读性）
  if (fx) for (const dm of fx.diamonds) {
    const k = dm.age / dm.ttl, rr = 8 + k * 42;
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = BOLT_SHADES[4]; ctx.lineWidth = 3 * (1 - k) + 1;
    ctx.beginPath(); ctx.moveTo(dm.x + sh.x, dm.y + sh.y - rr); ctx.lineTo(dm.x + sh.x + rr * 0.72, dm.y + sh.y);
    ctx.lineTo(dm.x + sh.x, dm.y + sh.y + rr); ctx.lineTo(dm.x + sh.x - rr * 0.72, dm.y + sh.y);
    ctx.closePath(); stroke();
  }
  ctx.globalAlpha = 1;
  // 震波/受击冲击环
  if (fx) for (const r of fx.ringsFx) {
    const k = r.age / r.ttl;
    const rad = CORE_R + k * (r.kind === 'limit' ? 330 : 240);
    ctx.globalAlpha = (1 - k) * 0.5;
    ctx.strokeStyle = r.kind === 'hit' ? GREENS.bolt : GREENS.trackHot;
    ctx.lineWidth = (r.kind === 'limit' ? 10 : 6) * (1 - k) + 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); stroke();
    ctx.globalAlpha = (1 - k) * 0.25; ctx.lineWidth = (r.kind === 'limit' ? 6 : 3) * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(4, rad - 22), 0, TAU); stroke();
  }
  ctx.globalAlpha = 1;

  // 弧盾：绕核心转动、有厚度、倍率形态化、后坐内缩
  const recoil = fx ? fx.recoil : 0;
  const arcR = SHIELD_R * ARC_FORM_SCALE[Math.min(3, mult - 1)]; // 弧半径恒36px=判定,倍率/后坐都不放大不移半径
  const mid = -Math.PI / 2 + shield * Math.PI / 180;
  const span = effectiveWindows(g).deflect * Math.PI / 180; // 弧宽像素=普通偏折窗口，过载/变体同步
  if (fx) { fx.shieldHist.push(shield); if (fx.shieldHist.length > 7) fx.shieldHist.shift(); }
  // 弧尾残影（倍率越高越长）
  if (fx && mult >= 2) {
    const ghosts = Math.min(fx.shieldHist.length - 1, mult); // x2起1道残影起,递增克制
    for (let i = 1; i <= ghosts; i++) {
      const ga = -Math.PI / 2 + fx.shieldHist[fx.shieldHist.length - 1 - i] * Math.PI / 180;
      ctx.globalAlpha = 0.12 - i * 0.025; ctx.strokeStyle = GREENS.arc;
      ctx.lineWidth = 4; // 残影细于主弧,不叠成粗弧
      ctx.beginPath(); ctx.arc(cx, cy, arcR, ga - span, ga + span); stroke();
    }
  }
  ctx.globalAlpha = 0.15; ctx.strokeStyle = GREENS.glow; ctx.lineWidth = SHIELD_BAND_PX;
  ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - span, mid + span); stroke();
  ctx.globalAlpha = 1; ctx.strokeStyle = GREENS.arcDim; ctx.lineWidth = SHIELD_BAND_PX;
  ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - span, mid + span); stroke();
  ctx.strokeStyle = GREENS.arc; ctx.lineWidth = SHIELD_LINE_W;
  ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - span, mid + span); stroke();
  if (fx && fx.arcFlash > 0.03) { // 打击闪白：整弧一瞬间烧白
    ctx.globalAlpha = fx.arcFlash; ctx.strokeStyle = '#baffc9'; ctx.lineWidth = SHIELD_BAND_PX;
    ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - span, mid + span); stroke();
    ctx.globalAlpha = 1;
  }
  // 弧心完美区高亮（14° 窗）
  const perfectHalf=(g.variant?.perfect||14)*Math.PI/180;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = PERFECT_LINE_W;
  ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - perfectHalf, mid + perfectHalf); stroke();
  // 变体形态:锯齿刃齿尖/双生双弧/炽核虚线环/折光宽完美区已由perfectHalf体现
  const vid=g.variant?.id||'standard';
  if(vid==='serrated'){ctx.strokeStyle=GREENS.bolt;ctx.lineWidth=3;
    for(let i=0;i<9;i++){const a=mid-span+ (2*span)*i/8;
      ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*(arcR+2),cy+Math.sin(a)*(arcR+2));
      ctx.lineTo(cx+Math.cos(a)*SHIELD_CONTACT_R,cy+Math.sin(a)*SHIELD_CONTACT_R);stroke();}} // 齿尖止于接触外缘
  if(vid==='twin'){ctx.globalAlpha=0.85;ctx.strokeStyle=GREENS.arc;ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(cx,cy,arcR,mid-span*0.92,mid+span*0.92);stroke();ctx.globalAlpha=1;} // 双生弧同半径叠线,不越接触外缘
  if(vid==='core-ring'){ctx.strokeStyle=GREENS.trackHot;ctx.lineWidth=3;
    for(let i=0;i<16;i++){const a0=t*0.9+i*TAU/16;
      ctx.beginPath();ctx.arc(cx,cy,CORE_R+10,a0,a0+0.22);stroke();}}
  if (mult >= 3) { // x3中心亮线:同半径同带宽内,不放大弧
    ctx.globalAlpha = 0.8; ctx.strokeStyle = GREENS.bolt; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - span * 0.92, mid + span * 0.92); stroke();
    ctx.globalAlpha = 1;
  }
  if (mult >= 4) { // x4弧端帽刻度:只在弧带36±4内,不外扩不盖核心
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    for (const sgn of [-1, 1]) { const a = mid + sgn * span;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (arcR - 4), cy + Math.sin(a) * (arcR - 4));
      ctx.lineTo(cx + Math.cos(a) * SHIELD_CONTACT_R, cy + Math.sin(a) * SHIELD_CONTACT_R); stroke(); }
  }

  // 核心：多层光晕 + 体积球 + 内芯高亮 + 护盾格环绕 + 受击抖闪
  const hit = fx ? fx.coreHit : 0;
  const jx = hit ? Math.sin(t * 140) * hit * 4 : 0, jy = hit ? Math.cos(t * 120) * hit * 3 : 0;
  const kx = cx + jx, ky = cy + jy, kr = CORE_R * breathe * (1 + hit * 0.12);
  // 八面体核心：硬边分面8档，左亮右暗，旋转框线
  const rot = t * 0.55;
  const top = [kx, ky - kr * 1.28], bot = [kx, ky + kr * 1.28];
  const left = [kx - kr * 1.05, ky], right = [kx + kr * 1.05, ky];
  const midL = [kx - kr * 0.42, ky - kr * 0.1], midR = [kx + kr * 0.42, ky - kr * 0.1];
  const facets = [
    [top, left, midL, CORE_SHADES[6]], [top, midL, [kx, ky - kr * 0.34], CORE_SHADES[7]],
    [top, [kx, ky - kr * 0.34], midR, CORE_SHADES[5]], [top, midR, right, CORE_SHADES[3]],
    [left, bot, midL, CORE_SHADES[2]], [midL, bot, [kx, ky + kr * 0.42], CORE_SHADES[4]],
    [[kx, ky + kr * 0.42], bot, midR, CORE_SHADES[1]], [midR, bot, right, CORE_SHADES[0]],
  ];
  ctx.globalAlpha = 1;
  for (const [a, b, c, col] of facets) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]);
    ctx.closePath(); fill();
  }
  // 外接旋转框线 + 顶点亮点
  ctx.strokeStyle = CORE_SHADES[5]; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a0 = rot + i * Math.PI / 2, a1 = rot + (i + 1) * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(kx + Math.cos(a0) * kr * 1.42, ky + Math.sin(a0) * kr * 1.42);
    ctx.lineTo(kx + Math.cos(a1) * kr * 1.42, ky + Math.sin(a1) * kr * 1.42); stroke();
    ctx.fillStyle = CORE_SHADES[7];
    fillRect(kx + Math.cos(a0) * kr * 1.42 - 2, ky + Math.sin(a0) * kr * 1.42 - 2, 4, 4);
  }
  ctx.fillStyle = BOLT_SHADES[5];
  ctx.beginPath(); ctx.arc(kx - kr * 0.2, ky - kr * 0.34, kr * 0.16, 0, TAU); fill();
  // 护盾格：核心下方三段弧，亮=存活
  const maxHp = g.maxHp ?? 3;
  for (let i = 0; i < maxHp; i++) { // 护盾格靠线宽/间隔看清,格数随核心构筑
    const a0 = Math.PI * 0.30 + i * (1.38 / maxHp);
    ctx.strokeStyle = i < (g.hp ?? 3) ? '#ffffff' : '#17a844'; // 空护盾格可见绿,不用近黑
    ctx.lineWidth = HP_LINE_W;
    ctx.beginPath(); ctx.arc(kx, ky, HP_RING_R, a0, a0 + 1.38 / maxHp - 0.12); stroke();
  }
  // 核心构筑形态：铁壁厚环/猎核尖刺/震潮波纹环/炽倍亮环（不越弧盾接触外缘）
  const coreId = g.core?.id || 'ironwall';
  if (coreId === 'ironwall') { ctx.strokeStyle = CORE_SHADES[3]; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(kx, ky, kr * 1.62, 0, TAU); stroke(); }
  else if (coreId === 'hunter') { ctx.strokeStyle = CORE_SHADES[6]; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { const a = rot * 1.6 + i * Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(kx + Math.cos(a) * kr * 1.3, ky + Math.sin(a) * kr * 1.3);
      ctx.lineTo(kx + Math.cos(a) * kr * 1.85, ky + Math.sin(a) * kr * 1.85); stroke(); } }
  else if (coreId === 'tide') { ctx.strokeStyle = CORE_SHADES[4]; ctx.lineWidth = 2.5;
    for (let i = 0; i < 2; i++) { const rr = kr * (1.55 + i * 0.34) + Math.sin(t * 3 + i) * 1.6;
      ctx.beginPath(); ctx.arc(kx, ky, rr, 0, TAU); stroke(); } }
  else if (coreId === 'blaze') { ctx.strokeStyle = CORE_SHADES[7]; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(kx, ky, kr * 1.7, rot, rot + TAU * 0.78); stroke(); }
  if (hit > 0.05) { // 受击高亮闪（单绿等效红闪）
    ctx.globalAlpha = hit * 0.25; ctx.fillStyle = GREENS.bolt;
    ctx.beginPath(); ctx.arc(kx, ky, kr * 1.25, 0, TAU); fill();
    ctx.globalAlpha = 1;
  }

  // 粒子（池复用，绘制封顶）
  if (fx) {
    const draw = fx.particles.slice(-MAX_DRAW_PARTICLES);
    for (const p of draw) {
      const k = 1 - p.age / p.life;
      ctx.globalAlpha = Math.min(0.8, k * 1.1); ctx.fillStyle = p.color;
      const sz = Math.max(1, p.size * k);
      fillRect(p.x + sh.x - sz / 2, p.y + sh.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  // 全屏闪（完美/极限微闪、受击强闪）+ 页面层 flash 兼容
  const flashA = Math.min(MAX_FLASH_ALPHA,
    Math.max(fx ? fx.flash : 0, opts.flash ? Math.min(0.09, opts.flash * 0.03) : 0));
  if (flashA > 0.01) {
    ctx.globalAlpha = flashA; ctx.fillStyle = GREENS.bolt; fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  // 受击不压黑暗角,反馈靠震屏/粒子/护盾碎裂
  // HUD（倍率跳动放大）
  const pop = fx ? fx.multPop : 0;
  ctx.fillStyle = GREENS.hud; ctx.textAlign = 'left'; ctx.font = 'bold 21px sans-serif';
  text('SCORE ' + (g.score || 0), 14, 28);
  ctx.textAlign = 'right'; ctx.font = 'bold ' + Math.round(21 + pop * 6) + 'px sans-serif';
  text('x' + mult + '  ' + Math.max(0, Math.ceil(60 - t)) + 's', W - 14, 28 + pop * 2); // 倍率跳动不闪白
  ctx.fillStyle = GREENS.hud;
  ctx.textAlign = 'center'; ctx.font = '16px sans-serif'; ctx.fillStyle = GREENS.faint;
  if (opts.eventLabel) text(opts.eventLabel, W / 2, 52);
  if (opts.msg) {
    ctx.fillStyle = GREENS.hud; ctx.font = 'bold '+(opts.msg.length>18?21:30)+'px sans-serif';
    text(opts.msg, W / 2, 104);
    if (opts.sub) { ctx.font = (opts.sub.length>30?14:17)+'px sans-serif'; text(opts.sub, W / 2, 132); }
  }
  if (opts.mapLabel) { ctx.textAlign = 'center'; ctx.font = '14px sans-serif'; ctx.fillStyle = GREENS.faint;
    text(opts.mapLabel, W / 2, 52); }
  if (opts.lines && opts.lines.length) { // 结算钩子分行(页面层按at时序传入已到行)
    ctx.textAlign = 'center';
    opts.lines.forEach((ln, i) => {
      ctx.fillStyle = ln.ceremony ? BOLT_SHADES[5] : GREENS.hud;
      ctx.font = (ln.ceremony || i === 0 ? 'bold ' : '') + (i === 0 ? 27 : 18) + 'px sans-serif';
      text(ln.text, W / 2, 92 + i * 30);
    });
  }
  ctx.font = '13px sans-serif'; ctx.fillStyle = GREENS.faint;
  text(opts.diag || VERSION, W / 2, H - 4);
  return ops;
}
