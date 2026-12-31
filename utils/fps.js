// 自适应帧率（v1.2.1-canvas-60）：默认冲 60FPS，连续掉帧降档 45→30，
// 稳定后周期性探升一档。纯函数状态机，页面层只喂真实帧间隔。
export const FPS_TIERS = [60, 45, 30];
export const tierIntervalMs = tier => 1000 / tier;
// 游戏 dt 钳制：高帧率不加速、卡顿不跳变（30FPS 帧 33ms 在窗内，hitch 最多算 50ms）
export const clampDt = sec => Math.max(0, Math.min(0.05, sec || 0));

export function createGovernor(nowMs = 0) {
  return { tierIdx: 0, emaMs: tierIntervalMs(60), slowStreak: 0, lastChangeMs: nowMs };
}
export const governorTier = gov => FPS_TIERS[gov.tierIdx];
export const measuredFps = gov => Math.round(1000 / Math.max(1, gov.emaMs));

// intervalMs = 上一绘制帧到本帧的真实间隔；nowMs = 当前时刻
export function updateGovernor(gov, intervalMs, nowMs) {
  if (!(intervalMs > 0)) return gov;
  gov.emaMs = gov.emaMs * 0.9 + intervalMs * 0.1;
  const target = tierIntervalMs(governorTier(gov));
  if (intervalMs > target * 1.5) gov.slowStreak++;
  else gov.slowStreak = Math.max(0, gov.slowStreak - 2);
  // 连续掉帧降档（约 20 帧慢帧触发，降档后至少稳 1s）
  if (gov.slowStreak >= 20 && gov.tierIdx < FPS_TIERS.length - 1
      && nowMs - gov.lastChangeMs > 1000) {
    gov.tierIdx++; gov.slowStreak = 0; gov.lastChangeMs = nowMs;
    gov.emaMs = tierIntervalMs(governorTier(gov));
    return gov;
  }
  // 低档稳定 5s 后探升一档；探升后若掉帧，上面降档逻辑会打回
  if (gov.tierIdx > 0 && gov.slowStreak === 0 && nowMs - gov.lastChangeMs > 5000) {
    gov.tierIdx--; gov.lastChangeMs = nowMs;
    gov.emaMs = tierIntervalMs(governorTier(gov));
  }
  return gov;
}
