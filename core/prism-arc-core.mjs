// 《棱镜弧光 Prism Arc》玩法核心（纯逻辑，零依赖）
// 依据 neon v2 设计要点（2026-12-27）：转头转动棱镜弧，把光矢折回去。
// 本模块只算规则，不碰传感器/渲染/音效；输入是已校准的 yaw 角与点头事件，
// 触控兜底走同一入口。真机标定参数（增益/死区/阈值）由 calibration 注入。

export const TRACK_ANGLES = [-66, -33, 0, 33, 66]; // neon定版轨道角0/±33/±66（策划案四轨道扇面收至±66防转头疲劳）
export const MAX_BOLTS = 9; // 同屏密度提升上限9支
// 光线变种trait可叠加:疾行速度x1.45/迟滞普通偏折不碎减速再压/分裂普通偏折裂两支小矢/反弹普通偏折弹至边缘镜像再来
// 完美偏斜对所有变种直接反杀(含贯穿),不触发trait;普通偏折按分裂>迟滞>反弹顺序逐个触发
export const TRAITS = ['swift','lag','split','bounce'];
export function rollTraits(rng,t,bias=null){
  const chance=t<20?0.18:t<35?0.30:t<50?0.42:0.50;
  if(rng()>=chance)return [];
  const pool=[...TRAITS];const out=[pool.splice(Math.floor(rng()*pool.length),1)[0]];
  const doubleChance=t<35?0.15:0.30;
  if(rng()<doubleChance)out.push(pool[Math.floor(rng()*pool.length)]);
  if(bias&&TRAITS.includes(bias)&&rng()<0.5&&!out.includes(bias))out[0]=bias; // 地图trait偏置
  return out;
}
// 前10秒钩子编排：首矢偏置24°(正视=边缘偏折)->第二矢正中完美->反杀同轨第三矢->连挡升x2
export const BOLT_SPEED_SCALE = 1.5; // v1.3.3 光线加速1.5倍
// 像素判定几何（判定与渲染共用同一套坐标，v1.3.6）：核心+护盾收小腾空间，
// 光矢尖端像素到达弧盾外缘像素(40px)的那一帧判定，不提前、不滞后、无逼近提示。
export const SCREEN_W = 480, SCREEN_H = 352;
export const CORE_CX = 240, CORE_CY = 286;      // 核心中心像素（v1.4.1再下移至画面81.3%，上方全给光矢）
export const CORE_R_PX = 13;                    // 核心半径（再收小）
export const SHIELD_R_PX = 36;                  // 弧盾中心线半径（v1.4.2贴合护盾环外侧，核心13/护盾环27）
export const SHIELD_BAND_PX = 8;                // 弧盾带宽：所有弧层都画在 36±4 内（旧12对13px核心过粗）
export const SHIELD_CONTACT_R = SHIELD_R_PX + SHIELD_BAND_PX / 2; // 40 弧盾外缘像素=像素判定
export const HP_RING_R_PX = 27;                 // 护盾格环半径（外缘30.5，弧内缘32，间隙1.5贴合不重叠）
export const BOLT_REACH_PX = 410;
export function boltRadiusPx(dist, kind = 'normal', small = false) {
  const d = Math.max(0, Math.min(1, dist)), grow = Math.pow(1 - d, 2);
  const r = (kind === 'heavy' ? 4 : 2.5) + grow * (kind === 'heavy' ? 15 : 10);
  return small ? r * 0.65 : r;
}
// 光矢像素几何：中心距核心 reach、半径 r、尖端距核心 tipReach（尖端朝核心）
export function boltGeometry(angleDeg, dist, kind = 'normal', small = false) {
  const d = Math.max(0, Math.min(1, dist));
  const reach = SHIELD_R_PX + Math.pow(d, 1.2) * BOLT_REACH_PX;
  const r = boltRadiusPx(d, kind, small);
  const a = angleDeg * Math.PI / 180, dir = { x: Math.sin(a), y: -Math.cos(a) };
  const tipReach = reach - r * 1.25;
  return { reach, r, tipReach, dir,
    x: CORE_CX + dir.x * reach, y: CORE_CY + dir.y * reach,
    tipX: CORE_CX + dir.x * tipReach, tipY: CORE_CY + dir.y * tipReach };
}
export const boltTipReach = (dist, kind = 'normal', small = false) => boltGeometry(0, dist, kind, small).tipReach;
// 尖端刚碰到弧盾外缘时的 dist（普通矢约0.08）：仅作兼容/说明，判定直接比像素
export const JUDGE_BAND = (() => { let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2;
    if (boltTipReach(m) > SHIELD_CONTACT_R) hi = m; else lo = m; } return (lo + hi) / 2; })();
export const HOOK_SCRIPT = [
  { at: 1.2, track: 2, angle: 24, dist: 0.90, speed: 0.36 },
  { at: 3.2, track: 2, dist: 0.95, speed: 0.33 },
  { at: 4.0, track: 2, dist: 1.00, speed: 0.30 },
  { at: 5.6, track: 1, dist: 0.80, speed: 0.38 },
  { at: 6.8, track: 3, dist: 0.80, speed: 0.42 },
  { at: 8.4, track: 0, dist: 0.85, speed: 0.36 },
];
export const PERFECT_WINDOW_DEG = 14;            // neon v2：弧心 14° 完美偏斜
export const DEFLECT_WINDOW_DEG = 34;            // 普通偏折容错窗
export const GAME_SECONDS = 60;
export const MAX_HP = 3;
// 段位解锁弧盾变体（手感差异自洽：窗口/贯穿/倍率节奏互有取舍，不做关卡制）
export const SHIELD_VARIANTS = [
  { id:'standard', name:'标准弧', rank:'微光', unlockAt:0, perfect:14, deflect:34, counterCap:2, multEvery:4, desc:'均衡' },
  { id:'fold', name:'折光弧', rank:'折光', unlockAt:1500, perfect:16, deflect:36, counterCap:2, multEvery:4, desc:'完美窗+2°' },
  { id:'serrated', name:'锯齿刃弧', rank:'棱镜', unlockAt:3500, perfect:18, deflect:34, counterCap:2, multEvery:5, desc:'完美窗+4° 倍率涨慢' },
  { id:'twin', name:'双生弧', rank:'弧光', unlockAt:6500, perfect:14, deflect:40, counterCap:2, multEvery:4, desc:'偏折窗+6°' },
  { id:'core-ring', name:'炽核环弧', rank:'炽核', unlockAt:10000, perfect:15, deflect:36, counterCap:3, multEvery:4, desc:'反杀贯穿+1支' },
];
export function variantById(id){return SHIELD_VARIANTS.find(v=>v.id===id)||SHIELD_VARIANTS[0];}
export function unlockedVariants(bestScore){return SHIELD_VARIANTS.filter(v=>bestScore>=v.unlockAt);}
export function bestVariant(bestScore){const u=unlockedVariants(bestScore);return u[u.length-1];}
export function nextVariant(bestScore){return SHIELD_VARIANTS.find(v=>bestScore<v.unlockAt)||null;}

// ---- v1.4 留存包：3张差异化地图（不做关卡制，轮换/解锁与段位错峰）----
// 差异只在轨道权重/事件组合/trait偏置/风景层次，不改四轨道基本肌肉记忆与像素判定。
export const MAPS = [
  { id:'prism-well', name:'棱镜井', unlockAt:0, scenery:'well',
    trackWeights:[1,1,1.2,1,1], traitBias:null, desc:'均衡 · 井底星空',
    events:[{at:15,type:'heavy',label:'慢速重矢'},{at:25,type:'pincer',label:'双侧夹袭'},
            {at:38,type:'overload',label:'护盾过载'},{at:48,type:'pincer',label:'双侧夹袭'}] },
  { id:'cliff-wind', name:'断崖风廊', unlockAt:2500, scenery:'cliff',
    trackWeights:[1.8,1.1,0.6,1.1,1.8], traitBias:'bounce', desc:'两侧来袭 · 山峦云海',
    events:[{at:15,type:'pincer',label:'双侧夹袭'},{at:28,type:'heavy',label:'慢速重矢'},
            {at:38,type:'pincer',label:'双侧夹袭'},{at:50,type:'overload',label:'护盾过载'}] },
  { id:'stardust', name:'星尘回廊', unlockAt:5500, scenery:'aurora',
    trackWeights:[0.7,1.2,1.7,1.2,0.7], traitBias:'swift', desc:'中路疾行 · 极光星尘',
    events:[{at:18,type:'heavy',label:'慢速重矢'},{at:30,type:'overload',label:'护盾过载'},
            {at:42,type:'heavy',label:'慢速重矢'},{at:50,type:'pincer',label:'终局夹袭'}] },
];
export function mapById(id){return MAPS.find(m=>m.id===id)||MAPS[0];}
export function unlockedMaps(progress){return MAPS.filter(m=>progress>=m.unlockAt);}
export function nextMap(progress){return MAPS.find(m=>progress<m.unlockAt)||null;}
// 已解锁地图按局数轮换（不做关卡制，每局换一张保持新鲜）
export function mapForRun(progress,runCount=0){const u=unlockedMaps(progress);return u[Math.abs(runCount)%u.length];}
export function pickTrack(rng,map){const w=(map||MAPS[0]).trackWeights;
  let x=rng()*w.reduce((a,b)=>a+b,0);
  for(let i=0;i<w.length;i++){x-=w[i];if(x<0)return i;}return w.length-1;}

// ---- v1.4 核心构筑：4核心带代价。弧盾管判定窗，核心管护盾/震波/倍率被动 ----
// 红线：不加完美窗、不改像素判定；强构筑分数折算封顶防刷段位（scoreFactor<1）。
export const CORE_BUILDS = [
  { id:'ironwall', name:'铁壁核', unlockAt:0, hp:4, multCap:3, perfectScore:1, deflectScore:1,
    counterScore:1, shockScore:1, scoreFactor:1, desc:'护盾+1 · 倍率上限x3' },
  { id:'hunter', name:'猎核', unlockAt:2000, hp:3, multCap:4, perfectScore:1.1, deflectScore:0.8,
    counterScore:2, shockScore:0.6, scoreFactor:0.92, desc:'反杀双倍分 · 震波分减半' },
  { id:'tide', name:'震潮核', unlockAt:4500, hp:3, multCap:4, perfectScore:0.85, deflectScore:1,
    counterScore:1, shockScore:1.8, scoreFactor:0.95, desc:'震波分x1.8 · 完美分-15%' },
  { id:'blaze', name:'炽倍核', unlockAt:8000, hp:2, multCap:5, perfectScore:1, deflectScore:0.7,
    counterScore:1, shockScore:1, scoreFactor:0.85, desc:'倍率上限x5 · 护盾-1' },
];
export const NONE_CORE = { id:'none', name:'标准核', unlockAt:0, hp:3, multCap:4, perfectScore:1,
  deflectScore:1, counterScore:1, shockScore:1, scoreFactor:1, desc:'均衡 · 三格护盾' };
export function coreById(id){return CORE_BUILDS.find(c=>c.id===id)||NONE_CORE;}
export function unlockedCores(progress){return CORE_BUILDS.filter(c=>progress>=c.unlockAt);}
export function nextCore(progress){return CORE_BUILDS.find(c=>progress<c.unlockAt)||null;}
export function bestCore(progress){const u=unlockedCores(progress);return u[u.length-1];}

// ---- 每日种子：同一天同一波次可比；每日奖励独立账本，不计段位分 ----
export function dailySeed(dateStr){let h=2166136261;const s=String(dateStr);
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
export function dailyInfo(dateStr){const seed=dailySeed(dateStr);
  const dayNum=Math.floor(Date.parse(dateStr+'T00:00:00Z')/86400000)||0;
  return { date:dateStr, seed, map:MAPS[Math.abs(dayNum)%MAPS.length] };}
export function dailyReward(score){return Math.min(300,Math.floor(Math.max(0,score)/20));} // 封顶300，不通胀

// 确定性 RNG（mulberry32），同种子同波次，便于回放与测试
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// yaw 校准：零点偏移 + 死区 + 增益，输出弧盾角（钳制在轨道范围外留余量）
export function calibrateYaw(rawYawDeg, cal = {}) {
  const { zero = 0, deadzone = 2, gain = 1.6, clamp = 72 } = cal;
  const d = rawYawDeg - zero;
  const mag = Math.max(0, Math.abs(d) - deadzone);
  const v = Math.sign(d) * mag * gain;
  return Math.max(-clamp, Math.min(clamp, v));
}

export function createGame({ seed = 1, calibration = {}, variant = 'standard',
  map = 'prism-well', core = 'none', assist = 0, daily = false } = {}) {
  const coreBuild = coreById(core);
  return {
    seed, calibration, variant: variantById(variant),
    map: mapById(map), core: coreBuild, assist, daily,
    rng: makeRng(seed),
    t: 0, score: 0, hp: coreBuild.hp, maxHp: coreBuild.hp, multiplier: 1, streak: 0,
    shieldAngle: 0, bolts: [], rings: [], nextBoltId: 1,
    spawnTimer: 0, ringTimer: 18, hookIdx: 0, over: false, overReason: null, firedEvents: [], overloadUntil: -1, lastNodT: -9,
    stats: { perfect: 0, deflect: 0, miss: 0, counterKills: 0, shockwaves: 0, limitShockwaves: 0, splits: 0, lags: 0, bounces: 0 },
    events: [], // 本 tick 事件，供渲染/音效层消费（顿帧、音阶、后坐等）
  };
}

// 波次节奏：前 10s 钩子（慢、单发、给完美机会），中段加密，终局高压。
// 返回 {interval 秒, speed 单位/秒, doubleChance}
export function waveProfile(t) {
  if (t < 10) return { interval: 1.6, speed: 0.24, doubleChance: 0 };
  if (t < 30) return { interval: 1.25, speed: 0.33, doubleChance: 0.12 };
  if (t < 50) return { interval: 1.0, speed: 0.42, doubleChance: 0.22 };
  return { interval: 0.8, speed: 0.51, doubleChance: 0.3 };
}

function spawnBolt(g, track, kind = 'normal', opt = {}) {
  if (g.bolts.filter(b => !b.dead).length >= MAX_BOLTS) return null;
  const traits = opt.traits ? [...opt.traits] : [];
  const bolt = {
    id: g.nextBoltId++, track, angle: opt.angle ?? TRACK_ANGLES[track],
    dist: opt.dist ?? 1, // 1=远处生成，0=贴核心
    speed: (opt.speed ?? waveProfile(g.t).speed * (kind === 'heavy' ? 0.55 : 1)) * (traits.includes('swift') ? 1.45 : 1) * (g.assist ? 0.92 : 1),
    kind, traits, small: !!opt.small,
    hp: kind === 'heavy' ? 2 : 1,
  };
  g.bolts.push(bolt); return bolt;
}

// input: { rawYawDeg } 或 { shieldAngle }（触控兜底直给）；{ nod:true } 点头震波
export function tick(g, dt, input = {}) {
  g.events = [];
  if (g.over) return g;
  g.t += dt;
  if (g.t >= GAME_SECONDS) { g.over = true; g.overReason = 'time'; return g; }

  g.shieldAngle = input.shieldAngle !== undefined
    ? input.shieldAngle
    : calibrateYaw(input.rawYawDeg ?? 0, g.calibration);

  // 三事件导演：到点必发（重矢/夹袭/过载）
  for (const ev of (g.map?.events || EVENT_SCHEDULE)) {
    if (g.t >= ev.at && !g.firedEvents.includes(ev.at)) {
      g.firedEvents.push(ev.at);
      if (ev.type === 'heavy') spawnBolt(g, Math.floor(g.rng() * TRACK_ANGLES.length), 'heavy');
      if (ev.type === 'pincer') { const tr = Math.floor(g.rng() * 2); spawnBolt(g, tr); spawnBolt(g, TRACK_ANGLES.length - 1 - tr, 'normal', { dist: 1.22 }); }
      if (ev.type === 'overload') g.overloadUntil = g.t + OVERLOAD_SECONDS;
      g.events.push({ type: ev.type === 'overload' ? 'overload' : 'event', label: ev.label });
    }
  }

  // 前10秒钩子编排（确定性，不走随机）
  if (g.t >= 10) g.hookIdx = HOOK_SCRIPT.length;
  while (g.hookIdx < HOOK_SCRIPT.length && g.t >= HOOK_SCRIPT[g.hookIdx].at) {
    const h = HOOK_SCRIPT[g.hookIdx++]; spawnBolt(g, h.track, 'normal', h);
  }
  // 生成光矢（10秒后随机，上限6支）
  g.spawnTimer -= dt;
  if (g.t >= 10 && g.spawnTimer <= 0) {
    const p = waveProfile(g.t);
    g.spawnTimer = p.interval * (0.85 + g.rng() * 0.3) * (g.assist ? 1.15 : 1); // 连败台阶:生成放缓,分数折算见结算
    const track = pickTrack(g.rng, g.map);
    spawnBolt(g, track, g.t > 20 && g.rng() < 0.1 ? 'heavy' : 'normal', { traits: rollTraits(g.rng, g.t, g.map?.traitBias) });
    if (g.rng() < p.doubleChance) { // 双侧夹袭：对侧轨道同来一发
      spawnBolt(g, TRACK_ANGLES.length - 1 - track, 'normal', { dist: 1.22, traits: rollTraits(g.rng, g.t, g.map?.traitBias) });
      g.events.push({ type: 'pincer' });
    }
  }

  // 脉冲环：约每 18s 一圈，点头震波清；贴近释放=极限震波加倍
  g.ringTimer -= dt;
  if (g.ringTimer <= 0) { g.rings.push({ dist: 1 }); g.ringTimer = 18; }
  for (const r of g.rings) r.dist -= dt * 0.14;
  if (input.nod && g.t - g.lastNodT >= 0.7 && g.rings.length) { g.lastNodT = g.t;
    const nearest = Math.min(...g.rings.map(r => r.dist));
    const limit = nearest < 0.25;
    const gained = Math.round((limit ? 300 : 120) * g.multiplier * (g.core?.shockScore ?? 1));
    g.score += gained;
    g.stats.shockwaves++; if (limit) g.stats.limitShockwaves++;
    g.rings = [];
    g.events.push({ type: 'shockwave', limit, gained, hitstopMs: 55 });
  }
  for (const r of g.rings) {
    if (r.dist <= 0) { hitCore(g, 'ring'); }
  }
  g.rings = g.rings.filter(r => r.dist > 0);

  // 光矢推进与判定：dist<=JUDGE_BAND 进入弧盾判定带
  const survivors = [];
  const spawned = [];
  for (const b of g.bolts) {
    if (b.dead) continue; // 已被反击光束贯穿，同 tick 不再判定
    if (b.bounceOut) { // 反弹:弹向屏幕边缘,到边镜像角度再压回来
      b.dist += b.speed * 1.25 * dt;
      if (b.dist >= 0.85) { b.bounceOut = false; b.angle = -b.angle; b.track = TRACK_ANGLES.reduce((bi,a,i)=>Math.abs(a-b.angle)<Math.abs(TRACK_ANGLES[bi]-b.angle)?i:bi,0); b.angle = TRACK_ANGLES[b.track]; }
      survivors.push(b); continue;
    }
    b.dist -= b.speed * dt;
    // 像素判定：尖端像素未到弧盾外缘像素（40px）不判；到达当帧按角度窗口判
    if (boltTipReach(b.dist, b.kind, b.small) > SHIELD_CONTACT_R) { survivors.push(b); continue; }
    const off = Math.abs(g.shieldAngle - b.angle);
    if (off <= (g.variant?.perfect ?? PERFECT_WINDOW_DEG)) {
      // 完美偏斜：反击光束贯穿同轨道后续光矢
      g.streak++; g.multiplier = Math.min(g.core?.multCap ?? 4, 1 + Math.floor(g.streak / (g.variant?.multEvery || 4)));
      const lateBonus = boltTipReach(b.dist, b.kind, b.small) <= SHIELD_R_PX ? 2 : 1; // 尖端压进弧盾中心线=贴身晚偏斜加倍
      const gained = Math.round(100 * g.multiplier * lateBonus * (g.core?.perfectScore ?? 1));
      g.score += gained; g.stats.perfect++;
      // 反击光束贯穿同轨道后续光矢，上限 2 发（全清会抽掉压力，待真机调参）
      const behind = g.bolts
        .filter(o => o !== b && o.track === b.track && o.dist > b.dist && !o.dead)
        .sort((x, y) => x.dist - y.dist).slice(0, effectiveWindows(g).counterCap);
      let kills = 0; const killDists = [];
      for (const o of behind) { o.dead = true; kills++; killDists.push(o.dist); }
      g.stats.counterKills += kills;
      g.score += Math.round(kills * 50 * g.multiplier * (g.core?.counterScore ?? 1));
      g.events.push({ type: 'perfect', track: b.track, gained, kills, killDists, hitstopMs: 40, pitchStep: Math.min(8, g.streak) });
    } else if (off <= effectiveWindows(g).deflect) {
      const traits = b.traits || [];
      if (traits.includes('split') && !b.splitDone) { // 分裂:裂两支小矢再压,继承其余trait
        b.splitDone = true; g.stats.splits++;
        for (const da of [-12, 12]) {
          if (g.bolts.filter(o=>!o.dead).length + spawned.length < MAX_BOLTS + 2)
            spawned.push({ id: g.nextBoltId++, track: b.track, angle: Math.max(-66, Math.min(66, b.angle + da)),
              dist: 0.38, speed: b.speed * 0.85, kind: 'normal', small: true,
              traits: traits.filter(x => x !== 'split'), hp: 1 });
        }
        g.streak++; g.multiplier = Math.min(g.core?.multCap ?? 4, 1 + Math.floor(g.streak / (g.variant?.multEvery || 4)));
        g.score += Math.round(40 * g.multiplier * (g.core?.deflectScore ?? 1)); g.stats.deflect++;
        g.events.push({ type: 'split', track: b.track, gained: 40 * g.multiplier });
      } else if (traits.includes('lag') && !b.lagged) { // 迟滞:不碎,减速滞留再压
        b.lagged = true; b.dist = 0.30; b.speed *= 0.55; g.stats.lags++;
        survivors.push(b); g.events.push({ type: 'lag', track: b.track });
      } else if (traits.includes('bounce') && !b.bounced) { // 反弹:弹向边缘
        b.bounced = true; b.bounceOut = true; g.stats.bounces++;
        survivors.push(b); g.events.push({ type: 'bounce', track: b.track });
      } else if ((b.hp = (b.hp ?? 1) - 1) > 0) { b.dist = 0.45; survivors.push(b); g.events.push({ type: 'crack', track: b.track }); }
      else {
        g.streak++; g.multiplier = Math.min(g.core?.multCap ?? 4, 1 + Math.floor(g.streak / (g.variant?.multEvery || 4)));
        const gained = Math.round(40 * g.multiplier * (g.core?.deflectScore ?? 1));
        g.score += gained; g.stats.deflect++;
        g.events.push({ type: 'deflect', track: b.track, gained });
      }
    } else { // 尖端已碰弧盾外缘但角度不在弧宽内：看着漏就是漏，当帧判漏
      hitCore(g, 'bolt');
      g.events.push({ type: 'miss', track: b.track });
    }
  }
  g.bolts = survivors.filter(b => !b.dead).concat(spawned).slice(0, MAX_BOLTS + 2);
  return g;
}

function hitCore(g, _src) {
  g.hp--; g.streak = 0; g.multiplier = 1; g.stats.miss++;
  if (g.hp <= 0) { g.over = true; g.overReason = 'core'; }
}

// 结算段位与距下一段位分差（结算钩子）
const RANKS = [
  [0, '微光'], [1500, '折光'], [3500, '棱镜'], [6500, '弧光'], [10000, '炽核'],
];
export function rankOf(score) {
  let cur = RANKS[0], next = null;
  for (const r of RANKS) { if (score >= r[0]) cur = r; else { next = r; break; } }
  return { rank: cur[1], nextRank: next?.[1] ?? null, toNext: next ? next[0] - score : 0 };
}

// ---- Step3: 三事件导演（确定性时刻，保证每局都体验到）----
export const EVENT_SCHEDULE = [
  { at: 15, type: 'heavy', label: '慢速重矢' },
  { at: 25, type: 'pincer', label: '双侧夹袭' },
  { at: 38, type: 'overload', label: '护盾过载' },
  { at: 48, type: 'pincer', label: '双侧夹袭' },
];
export const OVERLOAD_SECONDS = 6;
// 过载期：偏折窗扩大、反击贯穿上限+1（核心暴走的收益面，压力面是波次已加密）
export function effectiveWindows(g) {
  const over = g.overloadUntil !== undefined && g.t < g.overloadUntil;
  const v=g.variant||SHIELD_VARIANTS[0];
  return { deflect: over ? v.deflect+8 : v.deflect, counterCap: over ? v.counterCap+1 : v.counterCap, overload: over };
}
export function wavePhase(t) {
  if (t < 10) return '钩子';
  if (t < 25) return '升温';
  if (t < 38) return '事件轮换';
  if (t < 50) return '过载高压';
  return '终局';
}

// ---- Step4: 倍率形态化（不用飘字，弧本身变形态）----
export function multiplierForm(mult) {
  return [
    null,
    { form: '单线细弧', lines: 1, trail: 0, beamWidth: 1 },
    { form: '弧尾残影', lines: 1, trail: 2, beamWidth: 1 },
    { form: '双线呼吸', lines: 2, trail: 2, beamWidth: 2 },
    { form: '核心虚线环', lines: 2, trail: 3, beamWidth: 3 },
  ][Math.max(1, Math.min(4, mult))];
}

// ---- v1.4 结算钩子：段位→距下一变体→替代目标/差一点→单击再来（时序见 settlementLines）----
// 账本分离：段位分只来自对局（强构筑/台阶折算封顶）；每日奖励与保底进度不计段位分，
// 保底进度只补解锁进度条，输了也往前挪一点，不施舍、不通胀。
export function settlement(g, prevBest = 0, opts = {}) {
  const { prevPity = 0, lossStreak = 0 } = opts;
  const factor = (g.core?.scoreFactor ?? 1) * (g.assist ? 0.95 : 1); // 强构筑/台阶折算
  const rankScore = Math.floor(g.score * factor);
  const best = Math.max(prevBest, rankScore);
  const lost = g.overReason === 'core';
  const pityEarned = lost ? Math.min(150, Math.floor(g.score * 0.05) + lossStreak * 30) : 0;
  const pity = prevPity + pityEarned;
  const progress = best + pity; // 解锁进度（段位最佳+保底），解锁判定用它
  const prevProgress = prevBest + prevPity;
  const newly = unlockedVariants(progress).filter(v => !unlockedVariants(prevProgress).some(o => o.id === v.id));
  const newlyMaps = unlockedMaps(progress).filter(m => !unlockedMaps(prevProgress).some(o => o.id === m.id));
  const newlyCores = unlockedCores(progress).filter(c => !unlockedCores(prevProgress).some(o => o.id === c.id));
  const nv = nextVariant(progress), nm = nextMap(progress), nc = nextCore(progress);
  const nextUnlock = [nv && { kind: '弧盾', name: nv.name, to: nv.unlockAt - progress },
    nm && { kind: '地图', name: nm.name, to: nm.unlockAt - progress },
    nc && { kind: '核心', name: nc.name, to: nc.unlockAt - progress }]
    .filter(Boolean).sort((a, b) => a.to - b.to)[0] || null;
  const newLossStreak = lost ? lossStreak + 1 : 0;
  return { score: g.score, rankScore, factor, best, newBest: rankScore > prevBest, ...rankOf(rankScore),
    variants: unlockedVariants(progress), newlyUnlocked: newly, equipped: bestVariant(progress),
    nextVariant: nv, toNextVariant: nv ? nv.unlockAt - progress : 0,
    maps: unlockedMaps(progress), newlyMaps, nextMap: nm, toNextMap: nm ? nm.unlockAt - progress : 0,
    cores: unlockedCores(progress), newlyCores, equippedCore: bestCore(progress),
    nextCore: nc, toNextCore: nc ? nc.unlockAt - progress : 0,
    nextUnlock, progress, pity, pityEarned, lost, lossStreak: newLossStreak,
    nextAssist: newLossStreak >= 2 ? 1 : 0, // 连败台阶：下局生成放缓+速度-8%，分数折算0.95
    dailyReward: g.daily ? dailyReward(g.score) : 0, // 独立账本，不计段位
    map: g.map, core: g.core, stats: g.stats };
}
// 结算页元素顺序/时序：段位(0s)→解锁仪式/距下一目标(0.6s)→差一点/替代目标(1.2s)→单击再来(1.8s)
export function settlementLines(st) {
  const lines = [{ at: 0, text: '段位 ' + st.rank + ' · ' + st.score + (st.factor < 1 ? '（折算' + st.rankScore + '）' : '') }];
  const unlocked = [...st.newlyUnlocked.map(v => '弧盾·' + v.name),
    ...st.newlyMaps.map(m => '地图·' + m.name), ...st.newlyCores.map(c => '核心·' + c.name)];
  if (unlocked.length) lines.push({ at: 0.6, text: '★ 解锁 ' + unlocked.join(' / ') + ' ★', ceremony: true });
  else if (st.nextUnlock) lines.push({ at: 0.6, text: '距' + st.nextUnlock.kind + '「' + st.nextUnlock.name + '」还差 ' + st.nextUnlock.to });
  else lines.push({ at: 0.6, text: '全部解锁 · 冲最高分' });
  if (st.nextUnlock && st.nextUnlock.to <= 300)
    lines.push({ at: 1.2, text: '只差一点！再来一局就解锁' });
  else if (st.pityEarned > 0)
    lines.push({ at: 1.2, text: '保底进度 +' + st.pityEarned + ' · 输了也往前挪' });
  else if (st.nextUnlock && st.nextUnlock.to > 1200)
    lines.push({ at: 1.2, text: '小目标：本局完美 ' + Math.max(0, (st.stats?.perfect || 0) + 3) + ' 次' }); // 差太多给替代目标
  if (st.dailyReward > 0) lines.push({ at: 1.5, text: '每日种子奖励 +' + st.dailyReward + '（不计段位）' });
  if (st.nextAssist) lines.push({ at: 1.5, text: '连败台阶已备好：下局节奏放缓' });
  lines.push({ at: 1.8, text: '单击再来' });
  return lines;
}

// ---- Step4: 反馈映射（单绿闪烁+震动，API缺失时页面层降级为纯闪烁）----
export function feedbackForEvent(ev) {
  switch (ev.type) {
    case 'perfect': return { flashMs: 40, flashLevel: 1, vibrateMs: 30, hitstopMs: 40 };
    case 'deflect': return { flashMs: 30, flashLevel: 0, vibrateMs: 15, hitstopMs: 0 };
    case 'split': case 'lag': case 'bounce': return { flashMs: 40, flashLevel: 1, vibrateMs: 25, hitstopMs: 0 };
    case 'crack': return { flashMs: 40, flashLevel: 1, vibrateMs: 20, hitstopMs: 0 };
    case 'shockwave': return { flashMs: ev.limit ? 70 : 50, flashLevel: 1, vibrateMs: ev.limit ? 80 : 50, hitstopMs: 55 };
    case 'miss': return { flashMs: 140, flashLevel: 0, vibrateMs: 100, hitstopMs: 0 };
    case 'overload': return { flashMs: 80, flashLevel: 1, vibrateMs: 60, hitstopMs: 0 };
    default: return { flashMs: 0, flashLevel: 0, vibrateMs: 0, hitstopMs: 0 };
  }
}
