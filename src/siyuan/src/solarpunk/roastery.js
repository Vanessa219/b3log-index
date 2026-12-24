import {tau, random} from "../forest/math.js";
import {Block, finish, v} from "./geometry.js";
import {Store, shopCenters} from "./retail.js";
import {print, wrap} from "./packaging.js";
import {blade, dye} from "./bouquets.js";

const {sin, cos, PI} = Math;
const {chrome, porcelain, metal, timber, lamp} = finish;
const brass = 0xe0ac68, steel = 0xd2d6d0, dark = 0x211e1c, walnut = 0x97532c, cream = 0xffedcf;
const ceramics = [0xeedfc8, 0x457372, 0x664536, 0x2e414b];
const paper = [0xc99d67, 0x4c201a, 0xb86938, 0x2e484e, 0x181f24, 0xb88668];

function ring(b, x, y, z, radius, tube, tint) {
    let last = v(x, y, z + radius);
    for (let j = 1; j <= 24; j++) {
        const a = tau * j / 24;
        const p = v(x + radius * sin(a), y, z + radius * cos(a));
        b.rod(last, p, tube, tint, chrome, tube, 6);
        last = p;
    }
}

function vessel(b, x, y, z, profile, tone = steel, material = chrome) {
    b.lathe(x, z, profile.map(([r, h, color, kind]) => [r, y + h, color ?? tone, kind ?? material]), 22);
}

function cup(b, x, y, z, tone, turn, filled = false) {
    vessel(b, x, y, z, [
        [0.026, 0], [0.031, 0.005], [0.032, 0.014], [0.044, 0.019], [0.053, 0.038],
        [0.054, 0.084], [0.055, 0.086], [0.053, 0.089, cream], [0.049, 0.089, cream],
        [0.048, 0.084, 0xc19c77], [0.047, filled ? 0.073 : 0.039, filled ? 0x663010 : 0x89694b],
        [0, filled ? 0.073 : 0.018],
    ], tone, porcelain);
    const arc = (a) => {
        const r = 0.051 + 0.031 * sin(a);
        return v(x + r * sin(turn), y + 0.051 + 0.026 * cos(a), z + r * cos(turn));
    };
    for (let j = 0; j < 12; j++) {
        const a = (j - 1) * PI / 10;
        b.rod(arc(a), arc(a + PI / 10), 0.006, tone, porcelain, 0.006, 8);
    }
}

// 两侧收褶的自立袋。封口向一侧倾斜，侧缝、阀和纸标随袋身宽度变化。
function bag(b, x, y, z, id, rng) {
    const half = 0.097 + 0.009 * rng(), h = 0.316 + 0.037 * rng();
    const tone = paper[id], tilt = (rng() - 0.5) * 0.056;
    const heights = [0, 0.024, 0.09, 0.31, 0.59, 0.686, 0.794, 0.918, 0.943, 1];
    const depths = [0.052, 0.063, 0.071, 0.074, 0.074, 0.064, 0.043, 0.005, 0.004, 0.005];
    const edge = (i, j) => {
        const t = heights[i], a = j * tau / 16;
        const side = Math.sign(sin(a)) * Math.pow(Math.abs(sin(a)), 0.42);
        const across = Math.sign(cos(a)) * Math.pow(Math.abs(cos(a)), 0.357);
        const seam = (j % 8 === 0 ? 0.014 : 0) * sin(t * PI);
        return v(x + side * depths[i] + tilt * t ** 4, y + t * h + t * across * tilt * 0.14,
            z + across * (half - seam + 0.008 * sin(3.77 * t + id)));
    };
    b.loft(heights.length, 16, edge, (i) => [i === 7 ? dark : tone]);
    b.box(x + tilt, y + h, z, 0.014, 0.009, 2.04 * half, dye(tone, cream, 0.283));
    print(b, "bean" + id, x - 0.077, y + h * 0.365, z, 0.139, 0.145);
    const valve = v(x - 0.058, y + h * 0.71, z - half * 0.43);
    b.rod(valve, valve.clone().add(v(-0.012, 0, 0)), 0.012, 0x302921, metal, 0.009);
}

// 从压力表的朝向确定刻度平面，刻度、表针和表圈分开。
function gauge(b, x, y, z, r, reading) {
    const point = (d, a, scale) => v(x - d, y + r * cos(a) * scale, z + r * sin(a) * scale);
    b.rod(v(x, y, z), v(x - 0.023, y, z), r, brass, chrome, r, 24);
    for (let j = 0; j < 28; j++) {
        const a = tau * j / 28, step = tau / 28;
        b.quad(point(0.022, a, 0.99), point(0.022, a + step, 0.99), v(x - 0.022, y, z), point(0.022, a, 0.99), cream);
        b.rod(point(0.023, a, 0.96), point(0.023, a + step, 0.96), 0.0037, steel, chrome, 0.0037, 5);
        if (Math.abs(a - PI) > 0.986)
            b.rod(point(0.024, a, 0.839), point(0.024, a, j % 3 ? 0.728 : 0.568), 0.0019, dark, 0, 0.0017, 4);
    }
    b.rod(point(0.025, reading, -0.227), point(0.025, reading, 0.72), 0.0031, 0x9f2e11, 0, 0.0012, 6);
    b.ball(x - 0.027, y, z, 0.006, 0.006, 0.006, dark);
}

function machine(b, x, y, z) {
    const enamel = 0x3e5150;
    const deck = y + 0.081;
    b.casing(x, y + 0.042, z, 0.625, 0.083, 1.469, 0.024, dark);
    b.casing(x - 0.019, y + 0.062, z, 0.622, 0.032, 1.453, 0.009, steel, chrome);
    for (let i = 0; i < 97; i++)
        b.box(x - 0.168, deck, z + (i - 48) * 0.0146, 0.287, 0.005, 0.0057, dark);
    b.casing(x + 0.164, y + 0.311, z, 0.336, 0.513, 1.414, 0.026, steel, chrome);
    b.casing(x + 0.07, y + 0.492, z, 0.563, 0.173, 1.494, 0.039, enamel, porcelain);
    b.casing(x - 0.198, y + 0.491, z, 0.066, 0.151, 1.416, 0.018, steel, chrome);
    b.box(x - 0.239, y + 0.546, z, 0.017, 0.009, 1.383, brass, chrome);
    b.box(x - 0.156, y + 0.403, z, 0.038, 0.008, 1.304, 0xffe1b4, lamp);
    b.box(x + 0.093, y + 0.584, z, 0.441, 0.018, 1.361, 0x4d4237, metal);
    for (const side of [-1, 1]) {
        const c = z + 0.706 * side;
        b.casing(x + 0.082, y + 0.284, c, 0.489, 0.509, 0.076, 0.023, enamel, porcelain);
        for (let i = 0; i < 6; i++) b.box(x - 0.166, y + 0.122 + 0.029 * i, c, 0.007, 0.012, 0.041, dark);
        const q = z + 0.62 * side;
        gauge(b, x - 0.224, y + 0.477, q, 0.057, side * 0.63);
        const pivot = v(x - 0.142, y + 0.392, q);
        const bend = v(x - 0.283, y + 0.323, q - 0.022 * side);
        const nozzle = v(x - 0.268, y + 0.157, q - 0.078 * side);
        b.rod(pivot, bend, 0.013, steel, chrome);
        b.rod(bend, nozzle, 0.009, steel, chrome);
        b.rod(bend, bend.clone().lerp(nozzle, 0.441), 0.017, dark);
        b.ball(nozzle.x, nozzle.y, nozzle.z, 0.015, 0.019, 0.015, steel, chrome);
        b.rod(v(x - 0.119, y + 0.652, z + side * 0.645), v(x + 0.281, y + 0.652, z + side * 0.645), 0.007, brass, chrome);
        for (const d of [-0.119, 0.281])
            b.rod(v(x + d, y + 0.587, z + 0.645 * side), v(x + d, y + 0.652, z + 0.645 * side), 0.0062, brass, chrome);
    }
    for (let i = -1; i <= 1; i++) {
        const c = z + 0.372 * i;
        const gx = x - 0.119;
        b.casing(x - 0.232, y + 0.482, c, 0.019, 0.061, 0.274, 0.009, dark);
        for (let j = -2; j <= 2; j++) {
            const q = c + j * 0.047;
            b.rod(v(x - 0.239, y + 0.481, q), v(x - 0.257, y + 0.481, q), 0.0167, steel, chrome, 0.013);
            b.ball(x - 0.259, y + 0.481, q, 0.004, 0.009, 0.009, j === i ? 0xffc586 : 0xbbebef, lamp);
        }
        vessel(b, gx, y + 0.279, c, [
            [0, 0.001], [0.063, 0.002], [0.077, 0.017], [0.078, 0.041],
            [0.074, 0.047, dark], [0.067, 0.057], [0.092, 0.072], [0.094, 0.134],
        ]);
        const lock = v(gx - 0.058, y + 0.311, c);
        const end = lock.clone().add(v(-0.142, -0.027, 0.08 * (i || 1)));
        b.rod(lock, end, 0.018, steel, chrome, 0.013, 10);
        b.rod(lock.clone().lerp(end, 0.33), end, 0.016, dark, 0, 0.023, 12);
        b.rod(v(gx, y + 0.287, c), v(gx, y + 0.213, c), 0.013, brass, chrome, 0.009);
        if (i !== 1) cup(b, gx, deck + 0.004, c, cream, 0.157, true);
    }
    b.rod(v(x - 0.119, y + 0.652, z - 0.645), v(x - 0.119, y + 0.652, z + 0.645), 0.007, brass, chrome);
    for (let i = 0; i < 7; i++)
        cup(b, x - 0.027, y + 0.593, z - 0.517 + 0.157 * i, i < 3 ? cream : ceramics[1], i % 2 ? 0.2 : -0.53);
}

function grinder(b, glass, x, y, z, tone, rng) {
    b.casing(x, y + 0.022, z, 0.438, 0.044, 0.296, 0.016, dark);
    b.casing(x + 0.069, y + 0.258, z, 0.227, 0.451, 0.218, 0.037, tone, porcelain);
    vessel(b, x, y + 0.361, z, [
        [0, 0], [0.131, 0.009], [0.137, 0.024], [0.138, 0.119],
        [0.142, 0.123, steel, chrome], [0.14, 0.145, dark, finish.ribbed], [0.134, 0.175],
        [0.078, 0.19], [0.078, 0.21],
    ], tone, metal);
    const base = y + 0.564;
    vessel(glass, x, base, z, [[0.061, 0], [0.142, 0.174], [0.149, 0.28]], 0x987557, finish.glass);
    vessel(b, x, base + 0.277, z, [[0.152, 0], [0.151, 0.021], [0.144, 0.027], [0, 0.029]], dark, porcelain);
    const level = 0.124 + 0.105 * rng();
    const radius = (h) => 0.047 + Math.min(h * 0.44, 0.076);
    vessel(b, x, base, z, [[0.052, 0], [radius(level), level], [0, level]], 0x49291c, 0);
    for (let i = 0; i < 185; i++) {
        const a = tau * rng(), h = rng() * level;
        const r = radius(h);
        b.ball(x + r * cos(a), base + h, z + r * sin(a), 0.012, 0.009, 0.011,
            dye(0x2d190e, 0x925839, rng()), 0, 6);
    }
    b.casing(x - 0.138, y + 0.439, z, 0.021, 0.092, 0.139, 0.009, dark);
    b.box(x - 0.15, y + 0.457, z, 0.007, 0.023, 0.083, 0x70e4df, lamp);
    b.rod(v(x - 0.069, y + 0.371, z), v(x - 0.125, y + 0.271, z), 0.033, steel, chrome, 0.022);
    vessel(b, x - 0.131, y + 0.044, z, [[0.043, 0], [0.069, 0.138], [0.065, 0.145], [0.059, 0.118, dark]]);
}

function kettle(b, x, y, z, col, side) {
    vessel(b, x, y, z, [
        [0.088, 0], [0.116, 0.012], [0.122, 0.037], [0.112, 0.111], [0.086, 0.2],
        [0.077, 0.215], [0.076, 0.232, dark], [0.085, 0.238], [0.067, 0.249],
        [0.014, 0.256], [0.014, 0.271, dark], [0.024, 0.274, dark], [0.024, 0.289, dark], [0, 0.293],
    ], col);
    const spout = (t) => v(x - 0.044 * t, y + 0.053 + 0.218 * t - 0.027 * sin(t * tau),
        z + side * (0.109 + 0.162 * t + 0.031 * sin(t * tau)));
    const handle = (a) => v(x, y + 0.128 + 0.085 * cos(a), z - side * (0.077 + 0.117 * sin(a)));
    for (let j = 0; j < 18; j++) {
        b.rod(spout(j / 18), spout((j + 1) / 18), 0.013 - 0.00036 * j, col, chrome, 0.013 - 0.00036 * (j + 1), 8);
        b.rod(handle(j * PI / 18), handle((j + 1) * PI / 18), 0.012, dark, 0, 0.012, 8);
    }
}

function dripper(b, x, y, z, tone) {
    b.casing(x, y + 0.018, z, 0.29, 0.036, 0.275, 0.014, dark);
    vessel(b, x, y + 0.036, z, [
        [0, 0], [0.083, 0.006], [0.093, 0.021], [0.091, 0.05], [0.061, 0.145], [0.064, 0.171],
    ], tone, porcelain);
    ring(b, x, y + 0.21, z, 0.074, 0.006, brass);
    vessel(b, x, y + 0.207, z, [
        [0.066, 0], [0.071, 0.009], [0.034, 0.011], [0.099, 0.143],
        [0.107, 0.146], [0.104, 0.152], [0.092, 0.151, cream], [0.03, 0.017, walnut],
    ], tone, porcelain);
    for (let j = 0; j < 19; j++) {
        const p = (t, offset) => v(x + t * sin(j * tau / 19 + offset), y + (offset ? 0.346 : 0.228),
            z + t * cos(j * tau / 19 + offset));
        b.rod(p(0.041, 0), p(0.096, 0.12), 0.0039, tone, porcelain, 0.0034, 4);
    }
}

function vine(b, x, y, z, rng) {
    vessel(b, x, y, z, [[0.101, 0], [0.116, 0.02], [0.139, 0.189], [0.131, 0.194], [0.122, 0.167, 0x302017], [0, 0.167]],
        0x7f4d34, porcelain);
    for (let i = 0; i < 7; i++) {
        const a = PI + (i - 3) * 0.39;
        const length = 0.387 + rng() * 0.617;
        const point = (t) => {
            const r = 0.328 * (1 - Math.exp(-t * 7.2));
            return v(x + r * cos(a) - 0.146 * t, y + 0.165 + 0.126 * sin(t * PI * 1.94) - length * t,
                z + r * sin(a) + 0.03 * sin(13 * t + i));
        };
        let last = point(0);
        for (let j = 1; j <= 15; j++) {
            const p = point(j / 15), beta = a + (j % 2 ? 0.94 : -0.94);
            b.rod(last, p, 0.0027, 0x515725, 0, 0.0026, 4);
            const tone = dye(0x357038, 0xb5bd48, 0.76 * rng());
            blade(b, p, v(0.085 * cos(beta), 0.061 - 0.008 * j, 0.087 * sin(beta)), 0.044,
                0.037, tone, rng() * 1.344 - 0.615, true);
            last = p;
        }
    }
}

function tin(b, x, y, z, id, tall) {
    const h = tall ? 0.29 : 0.217;
    vessel(b, x, y, z, [
        [0.073, 0], [0.081, 0.011], [0.082, h - 0.03], [0.081, h - 0.027, dark],
        [0.085, h - 0.023, brass], [0.083, h, brass], [0.078, h + 0.004], [0, h + 0.004],
    ], id % 2 ? 0x453633 : steel, id % 2 ? porcelain : chrome);
    wrap(b, "bean" + id, x, y + (tall ? 0.073 : 0.033), z, 0.0833, 0.123, 0.37 * cos(z * 21.4), 1.591);
}

function rearShelves(b, z, rng) {
    // 与机械臂最高处相邻的板边始终在 x = 5.54 之后。
    for (const y of [1.914, 2.425, 2.962]) {
        b.casing(5.789, y - 0.036, z + 0.484, 0.468, 0.072, 4.316, 0.008, walnut, timber);
        b.box(5.553, y - 0.035, z + 0.484, 0.016, 0.012, 4.291, brass, chrome);
        b.strip(5.597, y - 0.087, z - 1.641, z + 2.609, 0xffc688, y < 2 ? 1.39 : 0.914);
    }
    for (const offset of [-1.613, -0.267, 1.178, 2.589]) {
        b.box(5.914, 2.394, z + offset, 0.036, 1.542, 0.035, brass, chrome);
        for (const y of [1.824, 2.335, 2.872])
            b.rod(v(5.881, y - 0.143, z + offset), v(5.647, y, z + offset), 0.011, brass, chrome);
    }
    for (let i = 0; i < 4; i++) {
        bag(b, 5.703 + 0.068 * rng(), 1.914, z - 1.476 + i * 0.231, i > 1 ? 1 : 0, rng);
        bag(b, 5.686 + 0.042 * rng(), 2.425, z + 0.348 + i * 0.223, i + 2, rng);
    }
    for (let i = 0; i < 3; i++) {
        tin(b, 5.769, 1.914, z - 0.541 + i * 0.189, (i + 3) % 6, i !== 2);
        tin(b, 5.767, 2.425, z + 1.263 + i * 0.186, (i + 1) % 6, i === 0);
    }
    for (let i = 0; i < 4; i++) {
        const count = i % 2 === 0 ? 3 : 2;
        for (let j = 0; j < count; j++)
            cup(b, 5.706, 1.914 + 0.082 * j, z + 0.157 + 0.166 * i, ceramics[i], 0.026 + j * 0.123);
    }
    kettle(b, 5.738, 1.914, z + 1.055, brass, 1);
    dripper(b, 5.753, 1.914, z + 1.578, cream);
    dripper(b, 5.729, 1.914, z + 1.916, 0x28716e);
    kettle(b, 5.726, 2.425, z - 0.661, steel, -1);
    kettle(b, 5.727, 2.425, z - 0.147, brass, 1);
    vine(b, 5.713, 2.425, z - 1.321, rng);
    vine(b, 5.712, 2.425, z + 2.284, rng);
    const card = z + 1.954;
    b.casing(5.827, 2.673, card, 0.018, 0.288, 0.429, 0.007, dark);
    print(b, "origin", 5.816, 2.673, card, 0.407, 0.265);
    for (const side of [-1, 1]) {
        const c = card + side * 0.14;
        b.casing(5.821, 2.435, c, 0.163, 0.018, 0.039, 0.006, brass, chrome);
        b.rod(v(5.821, 2.442, c), v(5.821, 2.543, c), 0.009, brass, chrome);
    }
}

// 操作台、陈列架和菜单在吧台之后各占一层，台面以上的空档留给取杯机械臂。
export function roastery(place) {
    const z = shopCenters[1], rng = random(17133);
    const b = new Store(z), glass = new Block();
    b.box(5.788, 0.776, z, 0.569, 0.319, 5.394, walnut, timber);
    b.casing(5.645, 0.933, z, 0.77, 0.074, 5.403, 0.014, 0x534437, metal);
    b.box(5.252, 0.947, z, 0.017, 0.019, 5.37, brass, chrome);
    for (let j = 0; j < 79; j++) {
        const c = z - 2.653 + j * 0.068;
        b.box(6.003, 2.152, c, 0.083, 2.581, 0.052, dye(0x513828, 0x937057, rng() * 0.739), finish.plank);
    }
    // 机台后面用错缝陶砖接住灯下的光。
    for (let i = 0; i < 5; i++)
        for (let j = 0; j < 19; j++) {
            const c = z - 2.496 + 0.271 * j + 0.134 * (i % 2);
            const col = dye(0x2c433c, 0x4e655d, rng());
            b.casing(5.936, 1.061 + 0.162 * i, c, 0.057, 0.157, 0.265, 0.008, col, porcelain);
        }
    for (const side of [-1, 1]) {
        const c = z - 2.178 + 0.371 * side;
        b.box(5.918, 2.411, c, 0.146, 1.147, 0.037, dark, metal);
        b.rod(v(5.674, 3.039, c), v(5.994, 3.039, c), 0.009, brass, chrome);
    }
    b.casing(5.823, 2.386, z - 2.178, 0.089, 1.235, 0.939, 0.019, brass, chrome);
    b.box(5.774, 2.386, z - 2.178, 0.011, 1.212, 0.911, 0x3c2a1b);
    print(b, "menu", 5.766, 2.386, z - 2.178, 0.881, 1.17);
    b.strip(5.674, 3.027, z - 2.63, z - 1.721, 0xffcf8b, 1.507);
    b.strip(5.27, 2.839, z - 2.588, z + 2.535, 0xffdfb6, 2.68);
    for (const d of [-2.592, -0.35, 2.536])
        b.rod(v(5.27, 2.856, z + d), v(5.27, 3.453, z + d), 0.012, brass, chrome);
    for (let i = 0; i < 3; i++)
        grinder(b, glass, 5.543, 0.971, z - 2.471 + i * 0.372, i === 1 ? 0x4d332a : 0x232929, rng);
    machine(b, 5.609, 0.971, z - 0.628);
    b.casing(5.649, 1.019, z + 0.716, 0.49, 0.095, 0.93, 0.019, 0x353433);
    print(b, "orbit", 5.402, 1.019, z + 0.716, 0.437, 0.069);
    for (let i = 0; i < 3; i++) dripper(b, 5.637, 1.068, z + 0.416 + i * 0.301, i % 2 ? brass : cream);
    kettle(b, 5.673, 0.971, z + 1.487, dark, 1);
    for (let i = 0; i < 3; i++) tin(b, 5.598, 0.971, z + 1.928 + i * 0.231, i, true);
    rearShelves(b, z, rng);
    place(b);
    place(glass, false, true);
}
