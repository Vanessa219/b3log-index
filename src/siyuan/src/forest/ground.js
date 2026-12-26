import {MathUtils} from "three";
import {nearest} from "./byways.js";
import {v} from "./geometry.js";
import {bend, level, beach, bridge, span, streamWidth, streamZ, trailWidth} from "./route.js";

const {lerp, smoothstep} = MathUtils;
const {abs, sin, cos} = Math;

// 小径、草木和岩石都取样同一片连续的地表。溪水横切林地，水面与终点的湖泊保持同一标高。
export function ground(x, z) {
    const offset = x - bend(z);
    const d = abs(offset);
    const shoulder = smoothstep(d, 0.56, 2.7);
    const undulation =
        0.053 * sin(x * 3.7 + z * 2.15) + 0.071 * cos(x * 2.9 - z * 0.84) + 0.073 * sin(z * 0.96 - x * 0.51);
    const hill =
        smoothstep(d, 1.3, 11) * (1.35 + 0.68 * sin(z * 0.54 + x * 0.37) + 0.29 * cos(x * 1.63 - z * 0.21)) +
        smoothstep(d, 6, 24) * (1.89 + 1.36 * sin(0.47 * x + z * 0.18));
    // 倒木对面的岔路绕上低矮的山脊，正路仍从谷底通过。
    const rise =
        0.35 *
        smoothstep(-offset, 1.1, 2.61) *
        (1 - smoothstep(abs(z + 47.78), 0.52, 4.16)) *
        (1 - smoothstep(abs(x + 5.41), 1.47, 4.35));
    let levelGround = level(z) + shoulder * (0.055 + undulation) + rise + hill + 0.038 * sin(x * 2.1 + z * 0.48);
    // 沿小径中心线取标高，在路面保留少量起伏，出路肩后再平滑接回山坡。
    const path = nearest(x, z);
    if (path) {
        const junction = smoothstep(d - trailWidth(z), -0.32, 0.61);
        const edge = smoothstep(path.distance - path.r, -0.09, 0.72);
        const crown = 0.014 * (1 - smoothstep(path.distance, 0, path.r + 0.1));
        levelGround = lerp(levelGround, path.height + crown, 0.95 * junction * (1 - edge));
    }
    const bank = abs(z - streamZ(x)) - streamWidth(x);
    // 离开桥头后河谷逐渐变宽，两侧山坡在水面上方留出缓滩。
    const valley = smoothstep(d, 3.8, 9.5) * (1 - smoothstep(bank, 0.1, 4.7));
    const shoal = Math.min(levelGround, 0.43 + undulation + 0.13 * cos(x * 1.41 + z));
    let ledge = lerp(-0.58, lerp(levelGround, shoal, valley), smoothstep(bank, -1, 1.42));
    // 桥面下方的河岸稍作下挖，桥头两端用缓坡接回小径。
    if (d < 1.75 && abs(z - bridge) < span + 0.55) {
        const cut = Math.max(smoothstep(d, 1.23, 1.75), smoothstep(abs(z - bridge), span - 0.06, span + 0.55));
        ledge = Math.min(ledge, level(z) - 0.134 + 0.26 * cut);
    }
    const strand = z - beach(x);
    const slope = lerp(-0.72, ledge, smoothstep(strand, -1.2, 1.15));
    // 走到水边的最后两米是一片缓滩。坡度小于视线的俯角，退水后的湿沙不会被坡顶挡住。
    if (d >= 3.2 || strand <= -1.46 || strand >= 2.2) return slope;
    const shelf = 0.19 * (strand - 0.19) + 0.017 * sin(3.4 * x + z) + 0.008 * cos(6.1 * x - 1.8 * z);
    const blend = smoothstep(strand, -1.46, -0.08) * (1 - smoothstep(strand, 1.32, 2.2));
    return lerp(slope, shelf, blend * (1 - smoothstep(d, 1.48, 3.2)));
}

export const at = (x, z) => v(x, ground(x, z), z);

// 枝叶向最近的路肩退让，保持种子序列和其余林相不变。尽头让草丛逐渐盖过泥路。
export function makeRoom(p, margin) {
    const near = nearest(p.x, p.z);
    if (!near || near.r < 0.18 || near.distance >= near.r + margin) return p;
    const k = (near.r + margin) / Math.max(near.distance, 0.0001);
    const x = (p.x - near.x) * k,
        z = (p.z - near.z) * k;
    const side = Math.abs(near.x + x - bend(near.z + z)) < trailWidth(near.z + z) + margin * 0.6 ? -1 : 1;
    return at(near.x + side * x, near.z + side * z);
}
