import {Block, finish, gold, ice, ink, ivory, steel, v} from "./geometry.js";
import {sign} from "./signs.js";

const {metal, timber, trim, lamp} = finish;
const dark = 0x303d44, mint = 0x54ffcf, oak = 0xb17a4c;

// 向街面出口看，闸机按服务车的实际轮距留宽通道。扫码玻璃、读卡器和指示灯分开安装。
function reader(b, glass, x, open) {
    const p = (u, h, dz) => v(x + u, h, 4.64 + dz);
    const color = open ? mint : 0xff7652;
    b.slab(x, 0, 4.64, 0.298, 0.097, 1.441, 0.146, dark, metal);
    b.slab(x, 0.082, 4.64, 0.259, 0.829, 1.375, 0.124, steel, metal);
    b.slab(x, 0.894, 4.64, 0.264, 0.034, 1.401, 0.121, color, trim);
    b.slab(x, 0.922, 4.64, 0.288, 0.088, 1.425, 0.137, ink, metal);
    b.casing(x, 1.009, 4.131, 0.185, 0.021, 0.289, 0.009, 0x14252d);
    for (const k of [-1, 1]) {
        const u = x + k * 0.131;
        b.box(u, 0.493, 4.64, 0.013, 0.71, 0.608, dark, metal);
        b.box(u, 0.18, 4.637, 0.038, 0.041, 0.616, steel, metal);
        b.box(u, 0.874, 4.637, 0.038, 0.035, 0.616, steel, metal);
        b.box(x + k * 0.077, 1.023, 4.13, 0.008, 0.005, 0.182, color, lamp);
        glass.box(u + k * 0.012, 0.523, 4.571, 0.019, 0.627, 0.462, 0x8ecac9, finish.barrier);
        for (const y of [0.236, 0.815]) b.box(u + k * 0.026, y, 4.726, 0.046, 0.041, 0.092, steel, metal);
    }
    b.casing(x, 0.578, 3.963, 0.154, 0.481, 0.047, 0.021, ink);
    b.ball(x, 0.469, 3.936, 0.042, 0.042, 0.013, 0x081119, metal, 10);
    b.ball(x, 0.47, 3.925, 0.02, 0.02, 0.007, 0x49b9b4, trim, 10);
    if (open) {
        for (const k of [-1, 1]) b.rod(p(0, 0.742, -0.705), p(k * 0.042, 0.696, -0.705), 0.009, mint, lamp);
        b.box(x, 0.693, 3.935, 0.016, 0.085, 0.009, mint, lamp);
    } else b.box(x, 0.714, 3.935, 0.096, 0.021, 0.009, color, lamp);
    for (let j = 0; j < 3; j++) {
        const r = 0.023 + j * 0.017;
        const arc = (a) => p(r * Math.sin(a), 1.023, -0.486 - r * Math.cos(a));
        for (let i = -3; i < 3; i++) b.rod(arc(i * 0.27), arc((i + 1) * 0.27), 0.0023, ivory, trim, 0.0023, 4);
    }
}

function liftBank(b) {
    // 电梯前室。木格栅之间留金属门套、呼梯开关、地坎和到层指示。
    b.box(0.273, 2.172, 15.24, 8.194, 4.51, 0.589, dark, finish.machinery);
    for (let i = 0; i < 81; i++) {
        const x = -3.6 + i * 0.098;
        const across = Math.abs(x - 0.32);
        const base = across < 0.394 || across > 2.437 ? 0 : 2.713;
        b.box(x, (4.12 + base) * 0.5, 14.84, 0.068, 4.12 - base, 0.14, i % 3 ? oak : 0x935b39, timber);
    }
    for (const x of [-1.09, 1.73]) {
        b.box(x, 1.315, 14.751, 2.041, 2.63, 0.167, ink, metal);
        for (const k of [-1, 1]) {
            const edge = x + k * 0.967;
            b.box(edge, 1.314, 14.618, 0.139, 2.624, 0.306, steel, metal);
            b.box(edge - k * 0.076, 1.309, 14.612, 0.013, 2.443, 0.031, ice, trim);
            b.box(x + k * 0.445, 1.158, 14.67, 0.872, 2.289, 0.041, 0x9bafaf, metal);
            for (const y of [0.117, 1.26]) b.box(x + k * 0.445, y, 14.641, 0.871, 0.024, 0.027, dark);
        }
        b.box(x, 0.012, 14.521, 1.818, 0.024, 0.319, steel, metal);
        b.box(x, 2.452, 14.632, 1.763, 0.262, 0.036, ink);
        b.box(x, 2.596, 14.568, 1.736, 0.036, 0.038, 0xffeac8, lamp);
        for (const k of [-1, 1]) b.rod(v(x, 2.392, 14.585), v(x + k * 0.082, 2.483, 14.585), 0.019, mint, lamp);
    }
    b.casing(0.32, 1.169, 14.739, 0.211, 0.572, 0.087, 0.029, ink);
    for (const y of [1.063, 1.241]) b.ball(0.32, y, 14.691, 0.059, 0.059, 0.028, mint, trim, 9);
    sign(b, 18, 0.32, 3.284, 14.687, 3.32, 0, true);
}

// 站台后面的街面换乘层与列车通廊共用一片屋顶。轨道穿过楼体，灯槽延伸到遮挡线后。
export function interchange(place, plants, suspend) {
    const b = new Block(), glass = new Block();
    for (const x of [-2.325, -0.241, 0.392, 1.638, 2.886]) reader(b, glass, x, x !== 0.392);
    for (const z of [4.6, 7.2]) {
        b.box(-1.05, 4.681, z, 6.953, 0.091, 0.138, dark, metal);
        b.box(-1.05, 4.619, z, 6.736, 0.043, 0.085, 0xffe6bd, lamp);
        for (const x of [-4.1, -1.06, 2.14]) {
            suspend(x, -z, 4.69);
            b.light(v(x, 4.438, z), 0xffe6ca, 6.74, 1.72, v(0, -1, -0.113));
        }
    }
    for (const [x, w, index] of [[-1.319, 2.28, 16], [1.628, 2.32, 14]]) {
        b.slab(x, 2.787, 4.56, w + 0.084, 0.576, 0.177, 0.078, ink, metal);
        sign(b, index, x, 3.07, 4.457, w, 0, true);
        sign(b, index === 16 ? 8 : 1, x, 3.07, 4.663, w);
        for (const k of [-1, 1]) suspend(x + k * w * 0.398, -4.56, 3.317);
    }
    for (const [x, width] of [[-2.71, 0.671], [0.074, 0.463], [3.515, 1.092]]) {
        b.box(x, 1.047, 4.649, width, 0.048, 0.061, steel, metal);
        glass.box(x, 0.538, 4.65, width, 0.967, 0.021, 0x55dccd, finish.barrier);
    }
    for (const x of [-2.944, 3.669]) {
        b.rod(v(x, 0.045, 8.1), v(x, 3.611, 8.1), 0.097, steel, metal);
        plants.planter(b, x, 0, 8.1, 0.857, 2.516);
        b.light(v(x, 2.945, 7.986), 0xffd392, 4.06, 1.32, v(0, -1, -0.49));
    }
    plants.planter(b, 3.647, 0, 2.106, 1.156, 2.565, true);
    liftBank(b);
    b.box(0.293, 4.212, 12.973, 8.472, 0.506, 6.081, ivory, metal);
    for (let i = 0; i < 7; i++) {
        const z = 10.317 + i * 0.661;
        b.box(0.266, 3.932, z, 7.928, 0.136, 0.319, dark, metal);
        b.box(0.266, 3.843, z, 7.36, 0.047, 0.128, i % 2 ? 0xffe1aa : ice, lamp);
        if (i % 2) for (const x of [-1.37, 1.653]) b.light(v(x, 3.681, z), 0xffd395, 5.7, 2.04, v(0, -1, 0.231));
    }
    for (const x of [-3.553, 4.117]) {
        b.box(x, 1.978, 12.53, 0.214, 3.989, 5.428, 0x739293, finish.machinery);
        for (let j = 0; j < 7; j++) b.box(x, 1.981, 10.03 + 0.761 * j, 0.327, 3.973, 0.117, steel, metal);
    }
    // 高架站后端种植平台和夹层向城市支路退台。
    b.slab(-1.469, 4.168, 15.81, 13.713, 0.674, 11.565, 1.668, steel, metal);
    b.slab(-1.469, 4.68, 15.81, 13.749, 0.169, 11.571, 1.668, 0xffdd9b, trim);
    for (const x of [-6.48, -2.908, 1.086, 3.234]) plants.tree(b, x, 4.821, 11.04, x > 0 ? 2.974 : 4.71);
    for (const k of [-1, 1]) {
        const wall = -5.4 + 2.147 * k;
        b.box(wall, 1.941, 23.384, 0.317, 4.44, 25.248, dark, finish.machinery);
        for (let j = 0; j < 13; j++) {
            const z = 10.971 + 1.904 * j;
            b.box(wall - k * 0.176, 1.949, z, 0.152, 4.135, 0.167, ivory, metal);
            b.box(wall - k * 0.267, 2.451, z - 0.091, 0.046, 1.351, 0.152, j % 3 ? ice : 0xffbc64, lamp);
            b.box(wall - k * 0.863, 3.606, z, 0.126, 0.068, 1.512, 0xfff5d4, lamp);
        }
    }
    b.box(-5.4, 3.817, 23.384, 4.277, 0.324, 25.231, dark, metal);
    b.box(-5.4, 1.86, 35.521, 4.286, 4.139, 0.311, 0x1a272e, finish.machinery);
    place(b);
    place(glass, false, true);
}
