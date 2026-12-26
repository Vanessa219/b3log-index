import {pad} from "./airways.js";
import {railX} from "./route.js";

// 骑行道在内、外两排树池之间。桥墩和路灯也要落在这两排内，不能穿过骑行道或斑马线。
export const roadCenter = 0.685;
export const cycleOffset = 9.94;
export const cycleHalfWidth = 0.937;
export const bedWidth = 1.727;
export const footingLip = 0.29;
export const crossings = [58.82, 128.6];
export const viaducts = [54, 122, 151];
const strip = (side, outer = false) => roadCenter + side * (outer ? 11.84 : 7.46);

export const railPiers = new Map();
for (let i = -32; i < 176; i += 16) {
    // 绕过横向绿廊和第二处斑马线。
    const s = i === 48 ? 43 : i === 128 ? 133 : i;
    // 弯道外侧的大承台比树池宽，额外退到外排树池之后。
    const x = railX(s) < -9.4 ? -12.05 : strip(-1);
    railPiers.set(s, {x, s, r: 1.152});
}
export const roadPiers = new Map();
for (let s = 88; s < 234; s += 22) roadPiers.set(s, {x: strip(1), s, r: 0.79});
export const farmPiers = [-1, 1].flatMap(side =>
    [62, 72, 83].map(s => ({x: strip(side), s, side, r: 0.82}))
);
export const crossPiers = viaducts.flatMap(s =>
    [-78, -56, -34, -12, 13.6, 32, 54, 76].map(x => ({x, s, r: 1.07}))
);
export const padPiers = [-1, 1].map(side => ({x: pad.x + 6.433, s: pad.s - side * 2.243, r: 0.9, side}));
export const depotPier = {x: -11.81, s: 140.3, r: 0.76};
export const piers = [...railPiers.values(), ...roadPiers.values(), ...farmPiers, ...crossPiers, ...padPiers, depotPier];

// 把原地块裁到最近的墩台或过街通道为止。短到容不下树根的地块留作通行空间。
export function treeBeds(rand) {
    const beds = [];
    for (const side of [-1, 1]) {
        for (const outer of [false, true]) {
            const x = strip(side, outer);
            const gaps = piers.filter(p => Math.abs(p.x - x) < p.r + footingLip + bedWidth / 2 + 0.14)
                .map(p => [p.s, p.r + footingLip + 0.31]);
            for (const s of crossings) gaps.push([s, 2.52]);
            if (outer) gaps.push([46.626, 2.42]);
            if (outer && side > 0) gaps.push([31, 9.48]);
            if (outer && side < 0) gaps.push([72.311, 2.28], [100.396, 3.25]);
            for (let s = 6 + rand() * 5; s < 215; s += 6.82 + rand() * 5.1) {
                const half = 1.822 + rand() * 1.158;
                let start = s - half, end = s + half;
                for (const [at, gap] of gaps) {
                    if (s < at) end = Math.min(end, at - gap);
                    else start = Math.max(start, at + gap);
                }
                if (end - start < 2.28) continue;
                beds.push({x, s: (start + end) * 0.5, depth: end - start, offset: (rand() - 0.5) * 1.36});
            }
        }
    }
    return beds;
}
