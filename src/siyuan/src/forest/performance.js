// 都市有多帧抗锯齿。慢帧时优先收回超采样，保留至少一个像素对应一个 CSS 像素，
// 超大窗口仍服从原画布上限。暂停后用完整分辨率累积所有子像素。
export function cityDensity(ratio, scale, active) {
    if (!active || scale === 1 || ratio <= 1) return ratio;
    return Math.max(1, ratio * (scale < 0.8 ? 0.75 : 0.9));
}

// ms 始终从上一帧实际绘制开始计算。跳过的刷新不单独计帧。
export function frameBudget() {
    let suggested = false;
    let warmup = 3, elapsed = 0, cost = 0, frames = 0, slow = 0, fast = 0;
    let skipped = 0, longest = 0;
    let level = 0;
    return {
        get scale() {
            return level === 0 ? 1 : level === 1 ? 0.84 : 0.68;
        },
        get economical() {
            return level === 2;
        },
        reset() {
            warmup = 3;
            skipped = longest = elapsed = cost = frames = slow = fast = 0;
        },
        sample(ms, minInterval = 0) {
            longest = Math.max(longest, ms - skipped);
            if (ms < minInterval) {
                skipped = ms;
                return "skip";
            }
            // 主动限帧期间，如果每次刷新仍达到 50 Hz，就扣除等待时间。
            // 如先收到一次 8 ms 的刷新、下一次却等到 67 ms，仍按完整的 67 ms 降级。
            const limited = skipped > 0 && longest <= 20;
            const frameCost = limited ? Math.max(1000 / 60, longest) : ms;
            skipped = longest = 0;
            if (warmup > 0) {
                warmup--;
                return;
            }
            // 单次长任务最多占四分之一窗口，但持续的超慢帧仍能触发降级。
            elapsed += Math.min(ms, 125);
            cost += Math.min(frameCost, 125);
            frames++;
            if (elapsed < 500) return;
            const fps = 1000 * frames / cost;
            elapsed = cost = frames = 0;
            slow = fps < 25 ? slow + 1 : 0;
            fast = fps >= 55 ? fast + 1 : 0;
            if (fps < 35) level = 2;
            else if (fps < 50 && level === 0) level = 1;
            else if (fast >= 4 && level > 0) {
                level--;
                fast = 0;
            }
            if (slow >= 3 && !suggested) {
                suggested = true;
                return "suggest";
            }
            if (!slow) return "ready";
        },
    };
}
