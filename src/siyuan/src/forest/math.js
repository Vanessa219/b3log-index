export const tau = Math.PI * 2;
export function random(seed) {
    return () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296;
}

export const yieldToPage = () => globalThis.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0));

// 相机沿负 Z 方向行进。越过警戒线后按场景时钟连续播放动作，退到远处才重新等待下一次靠近。
export function encounter(near, far) {
    let start;
    return (time, z) => {
        if (z > far || time < start) start = undefined;
        if (z <= near) start ??= time;
        return start === undefined ? -1 : time - start;
    };
}
