import {axis} from "./route.js";
import {farmPiers} from "./street.js";
import {Block, finish, ice, gold, ink, ivory, steel, v} from "./geometry.js";
import {concourse, shops} from "./fixtures.js";
import {interchange} from "./interchange.js";
import {beds} from "./nursery.js";
import {sign, wayfinding} from "./signs.js";
import {arch, canopy} from "./structure.js";
import {gardens} from "./gardens.js";

// 扶手的套管两端收口到圆管，深色垫圈压在接缝处。随附近的玻璃夹一起裁剪。
function sleeve(b, a, c) {
    const left = a.clone().lerp(c, 0.055), right = c.clone().lerp(a, 0.055);
    b.rod(a, left, 0.036, 0x2f3839, finish.metal, 0.041, 16);
    b.rod(left, right, 0.041, 0x97a7a7, finish.handrail, 0.041, 16);
    b.rod(right, c, 0.041, 0x2f3839, finish.metal, 0.036, 16);
}

function balcony(b, glass, from, to, side, half) {
    const n = Math.ceil((to - from) / 1.45);
    const trim = (b.detail ??= new Block());
    for (let j = 0; j < n; j++) {
        const a = from + (j * (to - from)) / n,
            c = from + ((j + 1) * (to - from)) / n;
        const p = (s, y) => v(axis(s) + side * half, y, -s);
        const alloy = finish.metal;
        b.rod(p(a, 0.03), p(a, 1.042), 0.031, steel, alloy);
        b.rod(p(a, 1.072), p(c, 1.072), 0.037, 0x41535e, finish.handrail, 0.037, 16);
        b.rod(p(a, 1.101), p(c, 1.101), 0.011, 0xa9b5ad, alloy, 0.011, 6);
        // 玻璃底边落进铝槽。光带藏在槽内，圆扶手以套筒连接。
        b.rod(p(a, 0.057), p(c, 0.057), 0.055, 0x3d4b51, alloy, 0.055, 6);
        b.rod(p(a, 0.112), p(c, 0.112), 0.011, ice, finish.trim, 0.011, 5);
        b.light(p((a + c) / 2, 0.22).add(v(-side * 0.092, 0, 0)), 0x7ad6e8, 1.869, 0.296, v(-side, -0.316, 0));
        glass.quad(p(a, 0.094), p(a, 1.025), p(c, 1.025), p(c, 0.094), 0x51d5e6, finish.barrier);
        const x = p(a, 0).x;
        trim.box(x, 0.041, -a, 0.167, 0.072, 0.184, 0x344044, alloy);
        trim.rod(p(a, 0.074), p(a, 0.178), 0.056, steel, alloy, 0.045, 7);
        // 起点与横栏相交，套筒收在封闭的弯头上，避免从桥侧看见空管口。
        if (j === 0) b.ball(x, 1.072, -a, 0.046, 0.046, 0.046, steel, alloy, 10);
        sleeve(trim, p(j ? a - 0.052 : a, 1.072), p(a + 0.052, 1.072));
        for (const h of [0.284, 0.914]) {
            trim.box(x, h, -a, 0.057, 0.061, 0.173, 0x3f5158, alloy);
            trim.box(x - side * 0.033, h, -a, 0.015, 0.046, 0.158, steel, alloy);
            for (const k of [-1, 1]) {
                const head = v(x - side * 0.046, h, -a + 0.054 * k);
                trim.rod(v(x - side * 0.04, h, head.z), head, 0.009, 0x354147, alloy, 0.008, 6);
                trim.rod(head, v(x - side * 0.047, h, head.z), 0.008, steel, alloy, 0.003, 6);
            }
        }
        trim.rod(p(a, 0.997), p(a, 1.041), 0.04, 0x273037, alloy, 0.042, 8);
        if (j === n - 1) {
            b.rod(p(c, 0.026), p(c, 1.062), 0.032, steel, alloy);
            b.ball(p(c, 0).x, 1.072, -c, 0.043, 0.043, 0.043, steel, alloy);
            trim.box(p(c, 0).x, 0.047, -c, 0.16, 0.089, 0.164, 0x38444c, alloy);
        }
    }
}

// 桥面两端的横向护栏也要落在底槽里，扶手和纵向栏杆共用转角柱。
function returnRail(b, glass, s, side, inner, outer) {
    const p = (k, h) => v(axis(s) + k * side, h, -s);
    const spans = Math.ceil((outer - inner) / 1.52);
    b.rod(p(inner, 1.072), p(outer, 1.072), 0.037, 0x41535e, finish.handrail, 0.037, 16);
    b.box(p((inner + outer) / 2, 0).x, 0.065, -s, outer - inner, 0.112, 0.086, 0x445055, finish.metal);
    for (let j = 1; j <= spans; j++) {
        const k = inner + ((outer - inner) * j) / spans;
        const a = k - (outer - inner) / spans;
        glass.quad(p(a, 0.114), p(k, 0.114), p(k, 1.022), p(a, 1.022), 0x6cb6c6, finish.barrier);
        b.rod(p(k, 0.086), p(k, 1.067), 0.032, steel, finish.metal);
        b.ball(p(k, 1.072).x, 1.072, -s, 0.041, 0.041, 0.041, steel, finish.metal, 8);
        b.box(p(k, 0).x, 0.055, -s, 0.143, 0.109, 0.161, 0x37444b, finish.metal);
    }
}

function joint(b, s, half) {
    const x = axis(s);
    b.box(x, 0.004, -s, 2 * half, 0.016, 0.082, 0x3e4446);
    for (const side of [-1, 1]) {
        b.box(x, 0.011, -s + side * 0.032, half * 2, 0.009, 0.026, 0x95968e, finish.metal);
        b.box(x + side * (half - 0.129), 0.012, -s, 0.231, 0.011, 0.136, 0x6a757b, finish.metal);
        const detail = (b.detail ??= new Block());
        for (const d of [-1, 1]) {
            const p = v(x + side * (half - 0.129) + d * 0.062, 0.017, -s);
            detail.rod(p, p.clone().add(v(0, 0.006, 0)), 0.012, 0x394245, finish.metal, 0.002, 6);
        }
    }
}

// 取连续实心铺装内缩约 9 厘米的矩形。弯桥与站台逐渐放宽的外沿不作遮挡物。
const decks = [
    [-3.61, 4.21, -30.91, 15.91],
    [-0.51, 10.51, -94.91, -60.09],
    [-2.31, 12.31, -94.91, -84.09],
];

export function hiddenByDeck({min, max}, eye) {
    if (max.y >= 0 || eye.y <= 0) return false;
    // 镜头和包围盒顶面四角的投影都在同一块地板内时，更低的点只会投得更靠近镜头。
    const t = eye.y / (eye.y - max.y);
    for (const [left, right, far, near] of decks) {
        if (eye.z <= far || eye.z >= near || eye.x <= left || eye.x >= right) continue;
        if (eye.x + (min.x - eye.x) * t > left && eye.x + (max.x - eye.x) * t < right &&
            eye.z + (min.z - eye.z) * t > far && eye.z + (max.z - eye.z) * t < near) return true;
    }
    return false;
}

function pavement(b, from, to, half) {
    // 站台边缘与车身留出伸缩踏板间隙，轨道转弯后再逐渐放宽。
    const left = (s) => (from < 31 ? -3.711 - 0.589 * Math.max(0, Math.min(1, (s - 16) / 5)) : -half);
    for (let s = from; s < to; s++) {
        const p = (i, k, y = 0) => v(axis(i) + k, y, -i);
        const strip = (a, c, y, color, type) =>
            b.quad(p(s, a, y), p(s, c, y), p(s + 1, c, y), p(s + 1, a, y), color, type);
        b.quad(p(s, left(s)), p(s, half), p(s + 1, half), p(s + 1, left(s + 1)), 0xd8dcd6, finish.paving);
        for (const side of [-1, 1]) {
            const edge = (i) => (side < 0 ? left(i) : half);
            const corner = (i, y, d = 0) => p(i, edge(i) - side * d, y);
            b.quad(corner(s, 0), corner(s + 1, 0), corner(s + 1, -0.6), corner(s, -0.6), 0xaaa99e, finish.metal);
            b.quad(
                corner(s, -0.519, -0.014),
                corner(s + 1, -0.519, -0.014),
                corner(s + 1, -0.585, -0.014),
                corner(s, -0.585, -0.014),
                0x485764,
                finish.metal
            );
            if (half < 2) {
                // 桥上用可拆卸的拉丝金属排水盖板，只有栏杆基座内保留连续导光条。
                const k = side * (half - 0.241);
                strip(k - 0.069, k + 0.069, 0.004, 0x82867e, finish.grate);
            } else if (side > 0 || from >= 60) {
                const k = side * (half - 0.18);
                strip(k - 0.123, k + 0.123, 0.007, 0x455053, finish.metal);
                strip(k - 0.019, k + 0.019, 0.013, ice, finish.trim);
            }
        }
        if (s < 94) strip(-0.871, -0.704, 0.007, 0xe6a141, finish.tactile);
    }
    if (from >= 31) joint(b, from, from === 84 ? 5.54 : 1.812);
    for (const s of [from, to]) {
        // 只封住宽度差露在外面的端面。
        const inner = s === 31 || s === 60 ? 1.94 : s === 84 ? 5.6 : s === 95 ? 0 : half;
        if (inner >= half) continue;
        for (const side of [-1, 1])
            b.box(
                axis(s) + side * (half + inner) * 0.5,
                -0.306,
                -s,
                half - inner,
                0.586,
                0.028,
                0x697476,
                finish.metal
            );
    }
}

export function station(place) {
    const b = new Block(),
        glass = new Block(),
        plants = gardens(320);
    pavement(b, -6, 14, 4.3);
    const suspend = canopy(b, glass, -1.6, -11.2, 7, 3.6, 6.4, 3.3, 2.52);
    const hall = new Block(), rails = new Block();
    pavement(hall, -16, -6, 4.3);
    balcony(hall, rails, -10.15, -5, -1, 3.1);
    balcony(hall, rails, -10.15, 0, 1, 4.235);
    interchange(place, gardens(814), suspend);
    place(hall);
    place(rails, false, true);
    balcony(b, glass, -5, 6.92, -1, 3.1);
    balcony(b, glass, 8.56, 14, -1, 3.1);
    b.rod(v(-3.1, 1.072, -14), v(-3.28, 1.072, -14), 0.037, 0x41535e, finish.metal);
    for (const s of [6.92, 8.56]) {
        b.casing(-3.148, 0.596, -s, 0.217, 1.178, 0.143, 0.027, 0x4b5861);
        b.casing(-3.146, 0.093, -s, 0.236, 0.182, 0.161, 0.024, 0x2a3740);
        b.casing(-3.028, 1.021, -s, 0.032, 0.244, 0.102, 0.013, 0x1a282d);
        b.casing(-3.012, 1.021, -s, 0.012, 0.137, 0.043, 0.005, 0x7adcd1, finish.signal);
        b.box(-3.032, 0.859, -s, 0.016, 0.014, 0.101, steel, finish.metal);
        for (const h of [0.27, 0.756, 1.152]) {
            const p = v(-3.037, h, -s);
            b.rod(p, p.clone().add(v(0.007, 0, 0)), 0.012, 0x96a29f, finish.metal, 0.002, 6);
        }
    }
    for (const s of [6.5, 8.98]) {
        b.casing(-3.324, 0.046, -s, 0.158, 0.055, 0.859, 0.012, 0x3a484e);
        b.box(-3.324, 0.071, -s, 0.071, 0.009, 0.846, 0x1e2931);
    }
    b.box(-3.332, 0.009, -4, 0.763, 0.018, 20, 0x526774);
    b.box(-2.81, 0.004, -4, 0.22, 0.008, 20, gold, finish.tactile);
    for (const s of [3, 11]) {
        plants.planter(b, 3.46, 0, -s, 1.36, 2.88, true);
        for (const offset of [-1.55, 1.55]) {
            const x = 3.6 + offset * 0.33;
            suspend(x, s + offset, 3.36);
            b.rod(v(x, 0, -s - offset), v(x, 3.422, -s - offset), 0.058, steel, finish.metal, 0.042);
            b.rod(v(x - 0.052, 0.74, -s - offset), v(x - 0.052, 3.32, -s - offset), 0.019, ice, finish.lamp);
        }
    }
    concourse(b, suspend);
    for (const s of [2, 6, 10]) {
        b.rod(v(4.31, 0.2, -s), v(4.31, 3.15, -s), 0.046, steel);
        glass.quad(
            v(4.32, 0.05, -s + 2),
            v(4.32, 0.05, -s - 2),
            v(4.32, 3.15, -s - 2),
            v(4.32, 3.15, -s + 2),
            0x55a9c7,
            finish.glass
        );
    }
    for (const [x, s, w, idx] of [
        [-3.76, 5.85, 2.45, 0],
        [1.32, 12.6, 2.2, 1],
    ]) {
        b.slab(x, 3.25, -s, w + 0.1, w * 0.222, 0.27, 0.1, ink);
        sign(b, idx, x, 3.25 + w * 0.111, -s + 0.142, w);
        sign(b, idx === 0 ? 8 : 16, x, 3.25 + w * 0.111, -s - 0.142, w, 0, true);
        for (const side of [-1, 1]) suspend(x + side * w * 0.37, s, 3.231 + w * 0.222);
    }
    place(b);
    place(glass, false, true);
}

export function avenue(place) {
    const b = new Block(),
        glass = new Block(),
        plants = gardens(610);
    pavement(b, 14, 31, 4.3);
    balcony(b, glass, 14, 31, -1, 3.28);
    for (const s of [16, 22, 29]) plants.planter(b, -2.52, 0, -s, 1.25, 2.84, true);
    shops(b, glass, plants);
    for (const side of [-1, 1]) returnRail(b, glass, 31, side, 1.83, side < 0 ? 3.28 : 4.21);
    place(b);
    place(glass, false, true);
}

export function crossing(place) {
    const b = new Block(),
        glass = new Block(),
        plants = gardens(361);
    pavement(b, 31, 60, 1.94);
    wayfinding(b, glass, axis(36) - 1.68, -36);
    for (const side of [-1, 1]) {
        balcony(b, glass, 31, 60, side, 1.83);
        arch(b, side);
        returnRail(b, glass, 60, side, 1.83, 5.41);
        for (const s of [32, 58]) plants.planter(b, axis(s) + side * 1.45, 0, -s, 0.81, 2.03);
    }
    place(b);
    place(glass, false, true);
}

// 吊盆四角的吊杆固定在玻璃顶的纵梁间，底下两道托梁承重。近处才能看清木格栅和紧固件。
function cradle(b, suspend, s) {
    const detail = b.detail;
    for (const side of [-1, 1]) {
        const z = -s + 0.668 * side;
        b.box(5, 5.012, z, 3.51, 0.135, 0.129, 0x6f7773, finish.metal);
        for (const x of [3.53, 6.47]) {
            suspend(x, -z, 5.44);
            detail.slab(x, 5.46, z, 0.205, 0.074, 0.205, 0.101, 0x465048, finish.metal);
            detail.slab(x, 4.929, z, 0.11, 0.021, 0.11, 0.055, 0x323735, finish.metal);
            detail.slab(x, 4.902, z, 0.067, 0.031, 0.067, 0.033, steel, finish.metal, 1, 0, 2);
        }
        detail.box(5, 4.942, z, 2.53, 0.027, 0.089, 0x232e2e, finish.metal);
        detail.box(5, 4.925, z, 2.46, 0.012, 0.046, 0xffedc8, finish.trim);
    }
    // 两端的切口沿托盘内缘收弧，贴住底板的背面不用再封一层。
    const slat = (x, end) => {
        const edge = Math.max(0, Math.abs(x) - 0.787);
        return v(5 + x, 5.009, -s + end * Math.sqrt(1.145 ** 2 - edge ** 2));
    };
    const up = v(0, 0.067, 0);
    const wood = [0xb58758, 0xc09669, 0xc59966, 0xba9165, 0xb68153];
    for (let i = -13; i <= 13; i++) {
        const a = i * 0.141 - 0.061, c = a + 0.122;
        const rim = [slat(a, -1), slat(c, -1), slat(c, 1), slat(a, 1)];
        const tone = wood[(i + 13) % wood.length];
        detail.quad(...rim, tone, finish.plank);
        for (let j = 0; j < 4; j++) {
            const p = rim[j], q = rim[(j + 1) % 4];
            detail.quad(q, p, p.clone().add(up), q.clone().add(up), tone, finish.plank);
        }
    }
}

export function farm(place) {
    const b = new Block(),
        glass = new Block(),
        plants = gardens(90);
    pavement(b, 60, 84, 5.6);
    const suspend = canopy(b, glass, 5, 60, 6, 4, 5.35, 5, 3.3);
    beds(b, glass, plants);
    for (const [x, s] of [
        [2.86, 63.8],
        [7.49, 71.9],
    ]) {
        b.box(x, 0.003, -s, 0.136, 0.006, 0.77, ink);
        for (const side of [-1, 1]) b.box(x + side * 0.065, 0.006, -s, 0.013, 0.008, 0.79, steel, finish.metal);
        for (let i = -10; i <= 10; i++) b.box(x, 0.007, -s + i * 0.036, 0.124, 0.009, 0.015, steel, finish.metal);
    }
    plants.planter(b, 1.2, 0, -74, 2.22, 3.4, true);
    for (const s of [63, 71, 79]) {
        b.slab(5, 5.34, -s, 4.75, 0.135, 3, 1.46, ivory, finish.metal, 1, 0, 9);
        b.slab(5, 5.471, -s, 4.54, 0.021, 2.79, 1.38, 0x40362b, finish.soil, 1, 0, 9);
        b.slab(5, 5.14, -s, 4.42, 0.208, 2.76, 1.36, ink, finish.metal, 1, 0, 9);
        b.slab(5, 5.09, -s, 4.3, 0.073, 2.65, 1.31, 0xffdfad, finish.lamp, 1, 0, 9);
        b.slab(5, 5.071, -s, 4.06, 0.026, 2.43, 1.204, 0x53575a, finish.metal, 1, 0, 9);
        const fill = gardens(170 + s);
        for (let i = 0; i < 16; i++) {
            const a = (Math.PI * i) / 8;
            const x = 5 + 2.08 * Math.cos(a),
                z = -s + 1.227 * Math.sin(a);
            const leaves = [1, 9, 3, 11, 0, 14, 2, 10, 12, 8];
            plants.crop(b, x, 5.472, z, 0.71 + 0.194 * Math.sin(i * 2.7 + s), leaves[(i + s) % leaves.length]);
            const offset = a + 0.21;
            fill.crop(b, 5 + 2.12 * Math.cos(offset), 5.47, -s + 1.296 * Math.sin(offset),
                0.446 + 0.107 * Math.cos(s + 4.521 * i), [1, 7, 14][i % 3]);
            if (i % 2) plants.vine(b, 5 + 2.41 * Math.cos(a), 5.515, -s + 1.529 * Math.sin(a),
                1.11 + 0.66 * Math.sin(s + i * 7.24), v(x, 5.489, z));
        }
        cradle(b, suspend, s);
        b.light(v(5, 4.898, -s), 0xffecc9, 6.37, 0.77);
    }
    for (const side of [-1, 1]) {
        b.box(5 + side * 3.8, -0.55, -72, 3.68, 1, 24, steel);
        b.box(5 + side * 3.8, -0.94, -60, 3.78, 0.24, 0.19, ivory);
    }
    for (const {x, s, side, r} of farmPiers) {
        b.rod(v(x, -30, -s), v(x, -11, -s), r, steel, finish.metal, r, 12);
        b.rod(v(x, -11, -s), v(5 + side * 3.43, -0.8, -s), 0.84, steel, finish.metal, 0.74, 12);
        b.slab(x, -11.55, -s, 2.04, 1.26, 2.04, 0.76, 0x596b72, finish.metal);
    }
    for (const [idx, x, s, width] of [
        [2, 5, 60.05, 2.84],
        [7, 5, 82.03, 2.32],
    ]) {
        const height = 0.218 * width + 0.072;
        b.slab(x, 3.1 - height / 2, -s - 0.116, width + 0.09, height, 0.206, 0.067, ink, finish.metal);
        sign(b, idx, x, 3.1, -s, width);
        sign(b, idx === 2 ? 17 : 2, x, 3.1, -s - 0.232, width, 0, true);
        for (const k of [-1, 1]) suspend(x + k * width * 0.386, s + 0.116, 3.079 + height / 2);
    }
    place(b);
    place(glass, false, true);
}

function outlookRail(b, glass) {
    const trim = (b.detail ??= new Block());
    const z = -94.889;
    const left = 5 - 7.27,
        right = 5 + 7.27;
    const alloy = finish.metal;
    // 观景中心整块通透玻璃，两侧由较窄的板块转接侧栏。
    b.box(5, 0.058, z, 14.563, 0.116, 0.127, 0x475158, alloy);
    b.box(5, 0.112, z + 0.049, 14.534, 0.022, 0.023, 0x939993, alloy);
    b.box(5, 0.066, z + 0.066, 14.524, 0.019, 0.009, 0xffd199, finish.trim);
    b.rod(v(left, 1.072, z), v(right, 1.072, z), 0.037, 0x41535e, finish.handrail, 0.037, 16);
    b.rod(v(left, 1.032, z), v(right, 1.032, z), 0.015, 0x8c9a9a, alloy, 0.015, 7);
    const cuts = [-7.27, -5.731, -4.217, -2.801, -1.372, 1.372, 2.801, 4.217, 5.731, 7.27];
    for (let j = 1; j < cuts.length; j++) {
        const x = 5 + cuts[j],
            a = 5 + cuts[j - 1];
        glass.quad(v(a, 0.114, z), v(x, 0.114, z), v(x, 1.031, z), v(a, 1.031, z), 0x89b7cf, finish.barrier);
        if (j === cuts.length - 1) continue;
        b.casing(x, 0.165, z, 0.123, 0.168, 0.116, 0.018, 0x64747b);
        b.rod(v(x, 0.19, z), v(x, 1.071, z), 0.026, steel, alloy);
        sleeve(trim, v(x - 0.059, 1.072, z), v(x + 0.059, 1.072, z));
        for (const h of [0.241, 0.907]) {
            trim.casing(x, h, z, 0.12, 0.059, 0.064, 0.012, 0x53626a);
            for (const side of [-1, 1]) {
                const p = v(x + side * 0.038, h, z + 0.031);
                trim.rod(p, p.clone().add(v(0, 0, 0.006)), 0.01, steel, alloy, 0.001, 6);
            }
        }
        b.light(v(x, 0.166, z + 0.093), 0xffd199, 1.647, 0.259, v(0, -0.37, 1));
    }
    // 导向砖在离栏杆约一米处切换成点状提示砖。
    const x = 5 - 0.7875;
    b.box(x, 0.006, -94.157, 0.562, 0.013, 0.32, 0xba7e39);
    for (let i = -4; i <= 4; i++) {
        for (let j = -2; j <= 2; j++) {
            trim.ball(x + i * 0.061, 0.014, -94.157 + j * 0.061, 0.016, 0.007, 0.016, 0xe8aa4d, 0, 6);
        }
    }
}

export function terrace(place) {
    const b = new Block(),
        glass = new Block(),
        plants = gardens(79);
    pavement(b, 84, 95, 7.4);
    for (const side of [-1, 1]) {
        balcony(b, glass, 84, 94.889, side, 7.27);
        returnRail(b, glass, 84, side, 5.415, 7.27);
        plants.planter(b, 5 + side * 4.36, 0, -87, 2.44, 4.26, true);
        plants.planter(b, 5 + side * 5.17, 0, -93.78, 3.93, 1.91);
        b.box(5 + side * 3.137, 0.491, -87, 0.035, 0.036, 3.456, 0xffd891, finish.trim);
        b.box(5 + side * 5.17, 0.49, -92.82, 3.156, 0.029, 0.033, 0xffd891, finish.trim);
        for (const s of [85.61, 88.39]) {
            const x = 5 + side * 3.42;
            b.slab(x, 0.593, -s, 0.128, 0.137, 0.128, 0.065, ink, finish.metal);
            b.ball(x, 0.723, -s, 0.056, 0.025, 0.056, 0xffdf9a, finish.lamp);
            b.light(v(x, 0.861, -s), 0xffce88, 3.02, 1.17, v(side * 0.42, 1, 0));
        }
    }
    outlookRail(b, glass);
    place(b);
    place(glass, false, true);
}
