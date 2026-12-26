export const tau = Math.PI * 2;
export function random(seed) {
    return () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296;
}

// 大片林地分批生成。用户可能在任一批之间切换场景，恢复时先检查画布是否还在使用。
export async function yieldToPage(signal) {
    await (globalThis.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0)));
    if (signal?.aborted) throw signal.reason;
}

// 每只动物有独立的警戒线。首次越过后只按场景时钟计时，回滚不重置。
export function encounter(near, fled) {
    if (fled?.has(near)) return () => Infinity;
    let start;
    return (time, z) => {
        if (start === undefined && z <= near) {
            start = time;
            fled?.add(near);
        }
        return start === undefined ? -1 : time - start;
    };
}
