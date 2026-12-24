import {finish, v} from "./geometry.js";
import {tau, random} from "../forest/math.js";

const {metal, shell, trim} = finish;
const {cos, sin} = Math;
const dark = 0x172024, frame = 0x526068, cool = 0x8becff, gold = 0xffb56c;
const steel = 0x98a8ad, beige = 0xc8c7ba;

// 风筒按半径放样。叶轮在格栅后面，各叶片的弦线向外缘扭转，轴心写入该构件的 UV。
function blower(b, x, y, z, r, side) {
    const section = [[0.011, 1], [0.167, 1], [0.206, 0.956], [0.206, 0.872], [0.173, 0.848], [0, 0.848]];
    const point = (a, radius, depth) =>
        v(x + side * r * depth, y + r * radius * cos(a), z + r * radius * sin(a));
    const casing = (a, i) => point(a, section[i][1], section[i][0]);
    const count = 32;
    for (let i = 0; i < count; i++) {
        const a = tau * i / count, c = tau * (i + 1) / count;
        for (let k = 0; k < section.length - 1; k++)
            b.quad(casing(a, k), casing(c, k), casing(c, k + 1), casing(a, k + 1),
                [frame, steel, beige, frame, dark][k], metal);
        for (const radius of [0.406, 0.642, 0.844])
            b.rod(point(a, radius, 0.211), point(c, radius, 0.211), r * 0.009, frame, metal, r * 0.009, 4);
        if (i % 4 === 0) b.rod(point(a, 0.135, 0.221), point(a, 0.881, 0.221), 0.016 * r, frame, metal);
    }
    b.ball(x + side * r * 0.136, y, z, r * 0.142, r * 0.213, r * 0.213, frame, metal, 13);
    b.ball(x + side * r * 0.245, y, z, r * 0.063, r * 0.115, r * 0.115, steel, metal, 10);
    for (let k = 0; k < 7; k++) {
        const start = k * tau / 7;
        const blade = (i, u) => {
            const t = i / 5;
            const angle = start - 0.372 * t * t + u * (0.226 - 0.127 * t);
            return point(angle, 0.173 + t * 0.641, 0.085 + 0.048 * u * (1 - t * 0.319));
        };
        for (let i = 0; i < 5; i++)
            b.quad(blade(i, -1), blade(i, 1), blade(i + 1, 1), blade(i + 1, -1),
                0x7e8c92, finish.impeller, y, z, y, z);
    }
}

function conduit(b, points, radius, color) {
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], c = points[i];
        b.rod(a, c, radius, color, metal);
        if (i < points.length - 1) b.ball(c.x, c.y, c.z, radius, radius, radius, color, metal, 8);
    }
}

// 设备列沿结构柱安装。每个检修平台有自己的百叶、风筒或换热管，管束跨层相接。
export function serviceRiser(b, x, y, z, height, width, side, seed) {
    const rand = random(seed);
    const point = (d, h, u) => v(x + side * d, y + h, z + u);
    const panel = (d, h, u, depth, size, span, color, kind = metal) =>
        b.box(x + side * d, y + h, z + u, depth, size, span, color, kind);
    const count = Math.max(1, Math.round(height / 3.934));
    const pitch = height / count;
    const span = width * 0.5;
    panel(0, height / 2, 0, 0.424, height, width, dark);
    for (const t of [-1, 1]) {
        panel(0.241, height / 2, t * span, 0.538, height, 0.186, frame);
        panel(0.524, height / 2, t * span, 0.066, height, 0.163, steel);
        const u = t * (span - 0.293);
        b.rod(point(0.34, 0.01, u), point(0.34, height, u), 0.105, t > 0 ? 0x935d33 : steel, metal);
    }
    for (let i = 0; i < count; i++) {
        const level = i * pitch;
        const center = level + pitch / 2;
        const type = (i + seed) % 4;
        panel(0.477, level + 0.292, 0, 0.645, 0.126, width, 0x64665f);
        for (const t of [-1, 1]) {
            const at = t * (span - 0.292);
            b.rod(point(0.34, level + 0.208, at), point(0.34, level + 0.476, at), 0.158, frame, metal);
        }
        if (type === 0 || type === 3) {
            const n = type === 0 ? 2 : 1;
            const r = Math.min(1.056, (span - 0.47) / n);
            for (let j = 0; j < n; j++)
                blower(b, x + side * 0.218, y + center + 0.258, z + (2 * j - n + 1) * (r + 0.044), r, side);
        } else if (type === 1) {
            for (let j = 0; j < 7; j++) {
                const t = level + 0.916 + (pitch - 1.58) * j / 7;
                b.quad(point(0.318, t, 0.51 - span), point(0.318, t, span - 0.51),
                    point(0.651, t - 0.203, span - 0.51), point(0.651, t - 0.203, 0.51 - span), steel, metal);
                panel(0.648, t - 0.183, 0, 0.04, 0.064, width - 0.992, beige);
            }
        } else {
            for (let j = 0; j < 6; j++) {
                const u = (span - 0.564) * (2 * j / 5 - 1);
                const left = u - 0.174, right = u + 0.174;
                conduit(b, [point(0.301, level + 0.45, left), point(0.388, center + 0.802, left),
                    point(0.392, center + 0.976, u), point(0.388, center + 0.802, right),
                    point(0.301, level + 0.45, right)], 0.076, j % 2 ? 0xb17642 : frame);
            }
            for (const t of [-0.895, 0.48]) panel(0.482, center + t, 0, 0.089, 0.083, width - 0.428, steel);
        }
        panel(0.308, level + pitch - 0.253, 0, 0.284, 0.354, width - 0.936, frame);
        const u = (rand() - 0.5) * 0.463;
        panel(0.462, level + pitch - 0.205, u, 0.029, 0.054, width * (0.194 + 0.248 * rand()), i % 2 ? cool : gold, trim);
    }
}

// 两座装配臂背后的工作壁。电源轨、线缆、驱动器与通风口分列，保留机械臂的运动包络。
export function workbench(b, z) {
    const box = (x, y, u, d, h, w, col, type = metal, radius = 0.012) =>
        b.casing(x, y, z + u, d, h, w, radius, col, type);
    for (const t of [-1, 1]) {
        const c = t * 1.657;
        box(5.562, 1.625, c, 0.165, 2.956, 1.981, 0x364047);
        box(5.46, 1.637, c, 0.054, 2.416, 1.743, 0x141e25);
        for (const side of [-1, 1]) {
            const u = c + 0.921 * side;
            box(5.418, 1.526, u, 0.204, 2.965, 0.064, steel);
            for (const y of [0.923, 1.372, 1.914, 2.687])
                box(5.312, y, u, 0.044, 0.072, 0.079, frame);
        }
        for (const y of [0.883, 1.328, 2.021, 2.535])
            box(5.323, y, c, 0.126, 0.071, 1.801, steel);
        for (let j = 0; j < 4; j++) {
            const u = -0.603 + j * 0.397 + c;
            const color = j % 3 === 0 ? beige : 0x8b9a9f;
            box(5.393, 1.625, u, 0.16, 0.419, 0.319, color, shell, 0.026);
            box(5.304, 1.692, u, 0.028, 0.154, 0.256, dark);
            box(5.287, 1.715, u - 0.053, 0.011, 0.028, 0.092, j === 1 ? gold : cool, trim);
            for (let k = -1; k <= 1; k++)
                box(5.311, 1.542 + k * 0.031, u, 0.011, 0.009, 0.18, frame);
            const to = u - 0.073 * t;
            conduit(b, [v(5.337, 1.438, z + u), v(5.336, 1.38, z + u), v(5.361, 1.285, z + to),
                v(5.38, 1.254, z + to), v(5.434, 1.25, z + to)], 0.016, j === 2 ? 0xc48231 : dark);
        }
        if (t < 0) {
            for (const u of [-0.557, 0, 0.557]) blower(b, 5.428, 2.284, z + c + u, 0.211, -1);
        } else {
            for (let i = 0; i < 5; i++) {
                const y = 2.091 + i * 0.086;
                box(5.411, y, c, 0.114, 0.058, 1.642, 0x747e82);
                box(5.353, y + 0.018, c, 0.008, 0.014, 1.635, steel);
            }
        }
        box(5.344, 2.678, c, 0.138, 0.121, 1.837, frame);
        box(5.264, 2.68, c, 0.025, 0.047, 1.514, t < 0 ? cool : 0xffe2b1, finish.lamp);
        b.light(v(5.214, 2.648, z + c), t < 0 ? cool : 0xffdfae, 1.78, 0.75, v(-0.34, -1, 0));
        box(4.387, 1.654, t * 0.429, 0.086, 3.247, 0.073, frame);
    }
    box(4.412, 0.189, 0, 0.476, 0.332, 1.268, dark, metal, 0.037);
    box(4.388, 0.366, 0, 0.424, 0.042, 1.154, steel);
    box(4.402, 0.483, 0, 0.195, 0.197, 0.932, frame);
    box(4.15, 0.203, 0, 0.009, 0.022, 0.781, cool, trim);
}
