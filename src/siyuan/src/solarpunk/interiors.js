import {finish, v} from "./geometry.js";

const {interior, roomLight} = finish;
const walnut = 0x986342, linen = 0xe8e1cd, iron = 0x293742;

// 沿窗台局部坐标装配。+X 顺幕墙，+Z 进深，+Y 从本层完成面向上。
// 遮阳帘随玻璃的倾角变化，桌椅和悬灯则始终保持铅直。
export function furnish(b, left, right, h, power, plan, rand) {
    const len = left.distanceTo(right);
    const c = (right.x - left.x) / len, s = (right.z - left.z) / len;
    const mid = left.clone().lerp(right, 0.5);
    const start = b.xyz.length;
    const box = (x, y, z, w, height, d, color, type = interior) => b.box(x, y, z, w, height, d, color, type);
    const half = Math.min(0.76, len * 0.41);
    const table = rand() < 0.47 ? linen : 0xb88150;
    const ceiling = h - 0.035;
    const strip = rand() < 0.4;
    if (strip) {
        box(0, ceiling, 1.06, half * 2.19, 0.067, 0.169, 0x645a4b);
        box(0, ceiling - 0.04, 1.06, half * 2.11, 0.016, 0.12, 0xffedd0, roomLight);
    } else {
        const y = ceiling - 0.417 - 0.286 * rand();
        const x = (rand() - 0.5) * half;
        b.rod(v(x, ceiling + 0.05, 0.894), v(x, y, 0.894), 0.014, iron, interior, 0.014, 5);
        b.lathe(x, 0.894, [
            [0, y + 0.08, iron, interior], [0.057, y + 0.08, 0xb8783e, interior],
            [0.186, y - 0.043, iron, interior], [0.182, y - 0.067, 0xffe7c3, roomLight], [0, y - 0.067],
        ], 9);
    }
    if (plan === 0) {
        // 窗边的阅读区。有靠背的长椅、两个错位的靠垫和一张矮几。
        const wool = rand() < 0.5 ? 0x607f80 : 0xb65c35;
        box(0, 0.134, 1.283, half * 1.84, 0.26, 0.61, walnut);
        box(0, 0.36, 1.216, half * 2, 0.199, 0.698, wool);
        box(0, 0.634, 1.532, half * 2, 0.491, 0.154, wool);
        for (const t of [-1, 1])
            box(t * half * 0.51, 0.623, 1.374, half * (0.643 + rand() * 0.23), 0.352, 0.16, t < 0 ? linen : 0x304348);
        box(-0.08, 0.252, 0.528, 0.076, 0.504, 0.07, iron);
        box(-0.08, 0.5, 0.528, half * 1.18, 0.052, 0.422, table);
        box(0, 0.544, 0.58, 0.217, 0.036, 0.278, 0xa95644);
    } else if (plan === 1) {
        const stone = rand() < 0.43 ? 0x43463c : 0xe0c3a0;
        b.lathe(0, 0.85, [
            [0.187, 0, stone, interior], [0.256, 0.528, stone, interior],
            [0.244, 0.56, 0x362721, interior], [0, 0.538],
        ], 10);
        const tall = 0.48 + rand() * 0.917;
        for (let k = 0; k < 8; k++) {
            const a = k * 2.39996;
            const reach = (k + 3) * 0.049;
            const stem = v(Math.cos(a) * reach, 0.498 + tall * (1.103 - 0.083 * k), 0.85 + Math.sin(a) * reach);
            b.rod(v(0, 0.43, 0.85), stem, 0.016, 0x49613b, interior, 0.008, 4);
            const p = v(0.215 * Math.cos(a), 0.113, 0.215 * Math.sin(a));
            const tip = stem.clone().addScaledVector(p, 1.76);
            tip.y -= 0.198;
            const leaf = k % 2 ? 0x618745 : 0x365c39;
            const fold = stem.clone().add(p);
            for (const t of [-1, 1]) {
                const edge = fold.clone().add(v(t * p.z * 0.65, -0.102, -t * p.x * 0.65));
                b.quad(stem, edge, tip, fold, leaf, interior);
            }
        }
    } else if (plan === 2) {
        const levels = 2 + Math.floor(rand() * 3);
        box(0, 0.214 * levels, 1.51, 2 * half, 0.428 * levels, 0.075, walnut);
        for (const t of [-1, 1])
            box(t * half, 0.214 * levels, 1.306, 0.052, 0.428 * levels, 0.462, table);
        for (let k = 0; k <= levels; k++) {
            box(0, 0.027 + k * 0.428, 1.309, 2 * half, 0.056, 0.463, table);
            if (k === levels) continue;
            let x = -half + 0.054 + rand() * 0.165;
            const colors = [0xb0704c, 0x8a987c, 0x253b4c, 0xe1d2b5, 0x6c4545];
            while (x < half - 0.186) {
                const w = 0.048 + 0.122 * rand(), height = 0.203 + 0.149 * rand();
                box(x + w / 2, 0.053 + height / 2 + k * 0.428, 1.265, w, height, 0.214 + 0.094 * rand(),
                    colors[Math.floor(rand() * 5)]);
                x += w + 0.018 + 0.146 * rand();
            }
        }
    } else {
        const side = rand() < 0.45 ? -1 : 1;
        for (const t of [-1, 1]) box(t * half * 0.882, 0.364, 0.897, 0.059, 0.728, 0.578, iron);
        box(0, 0.75, 0.897, half * 2, 0.058, 0.749, table);
        const x = side * half * 0.286;
        box(x, 0.9, 0.746, 0.07, 0.265, 0.065, 0x72797a);
        box(x, 1.109, 0.689, half * 0.936, 0.389, 0.041, iron);
        box(x, 1.104, 0.665, half * 0.81, 0.288, 0.012, 0x425762);
        box(-x, 0.858, 0.928, 0.246, 0.169, 0.214, 0xe1cba9);
        box(-x, 0.248, 1.465, 0.063, 0.496, 0.063, iron);
        box(-x, 0.493, 1.465, 0.482, 0.107, 0.442, 0x43606b);
        box(-x, 0.784, 1.651, 0.462, 0.603, 0.082, 0x38444a);
    }
    const {xyz, uv} = b;
    for (let i = start; i < xyz.length; i += 3) {
        const x = xyz[i], z = xyz[i + 2], nx = b.normals[i], nz = b.normals[i + 2];
        const value = 0.891 + 0.069 * xyz[i + 1] - 0.124 * z;
        xyz[i] = mid.x + x * c - z * s;
        xyz[i + 1] += mid.y;
        xyz[i + 2] = mid.z + x * s + z * c;
        b.normals[i] = nx * c - nz * s;
        b.normals[i + 2] = nx * s + nz * c;
        uv[i / 3 * 2] = value;
        uv[i / 3 * 2 + 1] = power;
    }
}

// 侧墙在转角处尤其明显。实木压条、内嵌门和墙面装饰分层安装，保留靠窗的检修缝。
export function partition(b, a, p, q, d, power, plan, detail) {
    const shell = plan === 0 ? 0xa5825a : plan === 1 ? 0x929b96 : 0xe3d9c7;
    const normal = p.clone().sub(a).normalize();
    normal.set(-normal.z, 0, normal.x);
    const at = (x, y, off = 0) => a.clone().lerp(p, x).lerp(d.clone().lerp(q, x), y).addScaledVector(normal, off);
    const fill = (start, end, y, top, off, color, value = 0.746) =>
        b.quad(at(start, y, off), at(end, y, off), at(end, top, off), at(start, top, off),
            color, interior, value, power, value * 0.529, power);
    fill(0.054, 1, 0, 1, 0, shell);
    if (!detail) return;
    for (const side of [-1, 1]) {
        fill(0.05, 0.077, 0, 1, side * 0.048, iron);
        fill(0.055, 1, 0, 0.044, side * 0.021, 0x68594a);
        fill(0.055, 1, 0.952, 1, side * 0.021, 0x65594d);
        if (plan === 0 || plan === 2) {
            for (let k = 0; k < 6; k++) fill(0.147 + k * 0.054, 0.174 + k * 0.054, 0.041, 0.961, side * 0.052, walnut);
            fill(0.539, 0.923, 0, 0.817, side * 0.028, iron);
            fill(0.557, 0.905, 0.012, 0.788, side * 0.043, 0x977357);
            fill(0.581, 0.603, 0.29, 0.429, side * 0.071, 0xbeb090);
        } else {
            fill(0.333, 0.812, 0.29, 0.8, side * 0.027, 0x46392c);
            fill(0.345, 0.8, 0.307, 0.783, side * 0.033, linen);
            fill(0.387, 0.758, 0.351, 0.746, side * 0.036, plan === 1 ? 0x456b70 : 0x976449);
            fill(0.47, 0.651, 0.351, 0.517, side * 0.038, 0xceb47c);
        }
    }
    b.quad(at(0.05, 0, -0.048), at(0.05, 1, -0.048), at(0.05, 1, 0.048), at(0.05, 0, 0.048),
        iron, interior, 0.8, power, 0.831, power);
}
