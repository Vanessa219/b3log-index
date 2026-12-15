// 只统计实际绘制后紧接着的一次刷新，排除主动限帧、后台停顿和首帧编译。
export function frameBudget() {
    let suggested = false;
    let warmup = 3, elapsed = 0, frames = 0, slow = 0, fast = 0;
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
            elapsed = frames = slow = fast = 0;
        },
        sample(ms) {
            if (warmup > 0) {
                warmup--;
                return;
            }
            // 单次长任务最多占四分之一窗口，但持续的超慢帧仍能触发降级。
            elapsed += Math.min(ms, 125);
            frames++;
            if (elapsed < 500) return;
            const fps = 1000 * frames / elapsed;
            elapsed = frames = 0;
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
