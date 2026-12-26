import {Line3} from "three";
import {Block, finish, ink, steel, ivory, v} from "./geometry.js";
import {curvedFloors, glazedFloors} from "./curtain.js";
import {random, tau} from "../forest/math.js";
import {gardenRow} from "./trees.js";

const {sin, cos, abs, min} = Math;
const {metal, trim, window: glazing, tower, mirror, garden, utility} = finish;
const white = 0xeae6d9,
    bronze = 0xb37545,
    slate = 0x37485b;

// 花园平台的种植带、栏杆、遮阳廊架和承重斜撑都沿挑檐外轮廓布置。
function pergola(b, x, y, z, w, d, copper) {
    for (const k of [-1, 1]) {
        for (const j of [-1, 1]) {
            const foot = v(x + k * w * 0.432, y, z + j * d * 0.402);
            b.rod(foot, foot.clone().add(v(k * 0.19, 2.92, j * 0.145)), 0.098, slate, metal, 0.067, 5);
        }
        b.box(x, y + 2.89, z + k * d * 0.428, w, 0.144, 0.143, copper, metal);
    }
    for (let i = 0; i < 9; i++) b.box(x + (w * (i - 4)) / 8, y + 3, z, w * 0.068, 0.136, d, copper, metal);
    b.slab(x, y, z, w * 0.526, 0.459, d * 0.316, 0.16, 0x7c6041, finish.timber);
    b.slab(x, y + 0.458, z, w * 0.563, 0.063, d * 0.371, 0.17, white);
}

export function skyDeck(b, plants, rand, x, h, z, w, d, dir, depth, proportion, canopy = true, setback = 0, wall = 0) {
    const width = w * proportion,
        projection = depth + 0.81;
    const right = dir !== 0;
    const origin = setback ? w / 2 + setback + projection / 2 - 0.137 : w / 2 + depth / 2 - 0.466;
    const X = x + (right ? dir * origin : 0),
        Z = z + (right ? 0 : d * 0.5 + depth * 0.5 - 0.466);
    const dx = right ? projection : width,
        dz = right ? d * 0.689 : projection;
    const r = min(2.67, projection * 0.444);
    b.slab(X, h - 0.98, Z, dx * 0.958, 0.42, dz * 0.958, r * 0.966, slate, metal, 1.012, 0, 10);
    b.slab(X, h - 0.616, Z, dx, 0.519, dz, r, white, finish.precast, 1, 0, 12);
    b.slab(X, h - 0.152, Z, dx + 0.019, 0.062, dz + 0.019, r + 0.01, 0x867560, metal, 1, 0, 12);
    b.slab(X, h - 0.11, Z, dx - 0.124, 0.113, dz - 0.124, r - 0.042, 0xa58a68, finish.timber, 1, 0, 5);
    const edge = (u, level, f) => v(X + (right ? dir * f * dx : u * dx), h + level, Z + (right ? u * dz : f * dz));
    for (const u of [-0.286, 0.286]) {
        const anchor = edge(u, -3.65, 0);
        if (right) anchor.x = x + dir * (w / 2 + wall + 0.093);
        else anchor.z = z + d / 2 + 0.093;
        const head = edge(u, -0.741, 0.37);
        // 立座贴住悬挑下方的幕墙，接到梁底。端箍与支杆共轴。
        if (setback) b.casing(anchor.x, anchor.y, anchor.z, 0.414, 0.914, 0.571, 0.047, slate);
        else b.box(anchor.x, anchor.y, anchor.z, right ? 0.414 : 0.571, 0.816, right ? 0.571 : 0.414, slate, metal);
        b.box(anchor.x, anchor.y + 1.395, anchor.z, 0.298, 2.918, 0.298, steel, metal);
        b.rod(anchor, head, 0.219, steel, metal, 0.158, 10);
        b.rod(head.clone().lerp(anchor, 0.071), head.clone().lerp(anchor, 0.123), 0.19, ink);
    }
    // 扶手沿挑板圆角连续回到楼体。每次转折都有底座、立柱和夹层玻璃。
    const widthAlong = right ? dz : dx;
    const across = widthAlong / 2 - r, along = projection / 2 - r, curve = r - 0.182;
    const railing = b.panes ??= new Block();
    let last;
    function post(u, f) {
        const foot = edge(u / widthAlong, 0.002, f / projection);
        const at = (p, y) => v(p.x, p.y + y, p.z);
        b.rod(foot, at(foot, 0.087), 0.094, slate, metal, 0.069, 8);
        b.rod(at(foot, 0.078), at(foot, 1.124), 0.042, slate, metal, 0.035, 9);
        b.ball(foot.x, foot.y + 1.123, foot.z, 0.055, 0.054, 0.055, steel, metal, 8);
        if (setback) {
            b.rod(at(foot, 1.016), at(foot, 1.071), 0.048, bronze, metal, 0.054, 9);
            for (const rise of [0.216, 0.944]) {
                b.rod(at(foot, rise), at(foot, rise + 0.063), 0.061, steel, metal, 0.061, 8);
                b.ball(foot.x + dir * 0.06, foot.y + rise + 0.032, foot.z, 0.014, 0.019, 0.019, bronze, metal, 6);
            }
        }
        if (last) {
            b.rod(at(last, 1.123), at(foot, 1.123), 0.051, steel, metal, 0.051, 8);
            b.rod(at(last, 0.107), at(foot, 0.107), 0.026, slate, metal, 0.026, 5);
            railing.quad(at(last, 0.119), at(foot, 0.119), at(foot, 1.102), at(last, 1.102), 0x9dcbd3, finish.barrier);
        }
        last = foot;
    }
    for (const side of [-1, 1]) {
        const count = Math.ceil(across * 2 / 1.42);
        if (side > 0) for (let i = 1; i < count; i++) post(across * (2 * i / count - 1), along + curve);
        const stations = Math.max(1, Math.ceil(2 * along / 1.42));
        if (side < 0) {
            for (let i = 3; i >= 1; i--) {
                const a = i * tau / 16;
                post(-across - curve * cos(a), -along - curve * sin(a));
            }
            for (let i = 0; i < stations; i++) post(-across - curve, along * (2 * i / stations - 1));
        }
        for (let i = 0; i <= 5; i++) {
            const a = (side < 0 ? i : 5 - i) * tau / 20;
            post(side * (across + curve * cos(a)), along + curve * sin(a));
        }
        if (side > 0) {
            for (let i = stations - 1; i >= 0; i--) post(across + curve, along * (2 * i / stations - 1));
            for (let i = 1; i <= 3; i++) {
                const a = i * tau / 16;
                post(across + curve * cos(a), -along - curve * sin(a));
            }
        }
    }
    for (let j = 0; j <= 8; j++) {
        const t = (j - 4) * 0.096;
        if (j % 2 === 1) {
            const a = edge(t, 0.068, 0.239);
            b.slab(a.x, h, a.z, right ? 1.115 : 1.648, 0.081, right ? 1.728 : 1.186, 0.274, slate, metal, 1, 0, 2);
            b.slab(a.x, a.y, a.z, right ? 1.23 : 1.79, 0.448, right ? 1.84 : 1.31, 0.32, ivory, finish.precast);
            if (setback) {
                b.slab(a.x, a.y + 0.446, a.z, 1.064, 0.02, 1.657, 0.258, 0x403326, finish.soil);
                const spot = v(a.x + dir * 0.432, a.y + 0.469, a.z);
                b.slab(spot.x, spot.y - 0.024, spot.z, 0.146, 0.04, 0.146, 0.071, bronze, metal);
                b.slab(spot.x, spot.y + 0.013, spot.z, 0.106, 0.007, 0.106, 0.052, 0xffda96, finish.lamp);
                // 四盏埋地灯等间距排列。用实际灯位计算叶背、栏杆和树皮上的暖光。
                b.deck = [spot.x, spot.y, Z, 0.192 * dz];
            }
            plants.tree(b, a.x, a.y + 0.414, a.z, 1.864 + rand() * 2.314);
        }
        if (j % 3 === 0) {
            const bed = j === 3 ? t : (j === 0 ? -0.288 : 0.288);
            const along = Math.max(-across, min(across, bed * widthAlong)) / widthAlong;
            const root = edge(bed, 0.514, 0.239 + 0.422 / projection);
            const rail = edge(along, 1.123, 0.5 - 0.182 / projection);
            const end = edge(along, 0.168, 0.5 + 0.075 / projection);
            plants.vine(b, end.x, end.y, end.z, 1.294 + rand() * 2.86, root, rail);
        }
    }
    b.rod(edge(-0.392, -0.678, 0.481), edge(0.392, -0.678, 0.481), 0.057, 0xffca83, trim);
    if (canopy) {
        const p = edge(0.107, 0, -0.141);
        pergola(b, p.x, h, p.z, right ? dx * 0.503 : 5.31, right ? 5.27 : dz * 0.521, bronze);
    }
}

function link(b, x, y, z, w, d) {
    b.slab(x, y, z, w, 0.711, d, 0.621, white);
    b.slab(x, y + 0.689, z, w - 0.25, 3.246, d - 0.437, 0.626, 0x5c8098, glazing);
    b.slab(x, y + 3.93, z, w, 0.262, d, 0.671, steel, metal);
    b.box(x, y + 0.137, z + d * 0.504, w - 0.926, 0.114, 0.047, 0xffc578, trim);
    const n = Math.round(w / 2);
    for (let i = 0; i < n; i++) {
        const a = x + (i / n - 0.5) * (w - 0.87),
            c = x + ((i + 1) / n - 0.5) * (w - 0.87);
        b.rod(v(a, y + 0.69, z + d * 0.411), v(c, y + 3.93, z + d * 0.411), 0.083, bronze, metal, 0.064, 5);
    }
}

// 双塔从同一座裙楼升起，挑空处保留不同宽度的空中庭院和连通层。
export function atrium(b, lot, index, plants) {
    const [x, s, w, d, top] = lot;
    const z = -s,
        base = -15.5,
        rise = top - base,
        rand = random(index * 2437);
    const suites = index === 3 || index === 9;
    const gap = w * 0.228,
        half = (w - gap) * 0.5;
    const accent = index === 9 ? 0x91f2ee : 0xf0bd84;
    b.slab(x, -30, z, w, base + 30, d, 2.47, 0xd0e2ed, utility);
    b.slab(x, base - 0.547, z, w + 1.22, 0.547, d + 1.16, 2.86, white);
    for (const side of [-1, 1]) {
        const height = rise * (side === 1 ? 1 : 0.826);
        const lean = side * min(1.92, w * 0.109);
        const cx = x + side * (gap + half) * 0.5;
        const shift = side * d * 0.065;
        const levels = 4;
        for (let i = 0; i < levels; i++) {
            const t = i / levels,
                y = base + height * t,
                h = height / levels;
            const step = lean / levels;
            const X = cx + lean * t;
            const radius = half * (side === 1 ? 0.373 : 0.209);
            if (suites) {
                const skin = {
                    frame: side > 0 ? 0x81969e : 0xbd9363,
                    trim: side > 0 ? 0x436270 : 0x504a3e,
                    coating: index === 9 ? 0x80acb4 : 0x6a909f,
                    lining: index === 9 ? 0xe3ca9f : 0x9eaab3,
                    pitch: side < 0 ? 1.58 : 1.446,
                    cool: index === 9 ? 0.184 : 0.519,
                    transom: side > 0,
                };
                const floors = Math.round((h - 0.46) / 3.32);
                glazedFloors(b, X, y, z + shift, half, h - 0.46, d * 0.827, radius, floors, skin,
                    index * 1131 + (side + 1) * 1503 + i * 9161, 0.98, step);
            } else {
                b.slab(X, y, z + shift, half, h, d * 0.827, radius, side > 0 ? 0xb7cedd : 0xe7b582,
                    i % 3 === 1 ? tower : mirror, 0.98, step, 6);
            }
            b.slab(
                X + step,
                y + h - 0.524,
                z + shift,
                half + 0.482,
                0.568,
                d * 0.827 + 0.413,
                radius + 0.113,
                side === 1 ? steel : white,
                side === 1 ? metal : finish.precast,
                1,
                0,
                suites ? 10 : 5
            );
            for (let j = -1; j <= 1; j++) {
                const x1 = X + j * 0.151 * half;
                const off = z + shift + d * 0.414;
                b.rod(
                    v(x1, y, off),
                    v(x1 + step, y + h, off - 0.137),
                    j === 0 ? 0.143 : 0.081,
                    j === 0 ? bronze : slate,
                    metal,
                    0.086,
                    6
                );
            }
            const p = v(X + side * half * 0.5, y, z + shift + 0.19 * d);
            b.rod(p, p.clone().add(v(step, h, 0)), 0.132, white, 0, 0.111);
            b.rod(
                p.clone().add(v(side * 0.132, 0, 0)),
                p.clone().add(v(step + side * 0.132, h, 0)),
                0.046,
                accent,
                trim
            );
        }
        const X = cx + lean,
            Y = base + height;
        b.slab(X, Y, z + shift, half * 0.784, 2.113, d * 0.602, half * 0.372, slate, utility, 0.887);
        b.rod(v(X, Y, z), v(X, Y + 5.619, z), 0.132, steel, metal, 0.042, 5);
        b.ball(X, Y + 5.612, z, 0.147, 0.147, 0.147, 0xff513d, finish.beacon, 5);
        for (let j = -1; j <= 1; j++)
            plants.tree(b, X + 0.25 * half * j, Y + 0.066, z + shift + 0.329 * d, 2.19 + rand() * 1.1);
    }
    for (const q of [0.16, 0.631]) {
        const y = base + rise * q;
        link(b, x, y, z - 0.016 * d, w * 0.732, d * 0.604);
        for (let i = -1; i <= 1; i++) plants.tree(b, x + i * 1.79, y + 4.19, z + 1.27, 2.9 + rand() * 1.63);
    }
    // 两翼各自向外倾斜，支座跟随当前层的真实外缘，不能穿过窗面。
    const dir = x < 0 ? 1 : -1;
    const height = rise * (dir === 1 ? 1 : 0.826);
    const lean = min(1.92, w * 0.109);
    const level = rise * 0.391;
    const setback = suites ? lean * level / height - 0.057 : 0;
    const foot = (level - 3.65) / height;
    const wall = lean * foot - (4 * foot % 1) * half * 0.01;
    skyDeck(b, plants, rand, x, base + level, z, w, d, dir, 3.68, 0.862, true, setback, wall);
}

// 连桥旁的温室由弧形玻璃和铝肋合围，屋脊留一道采光天窗。
function conservatory(b, x, y, z, w, d) {
    const at = (i, j) => {
        const a = (i * tau) / 24,
            t = j * 0.196,
            r = cos(t);
        return v(x + w * 0.339 * r * cos(a), y + 5.63 * sin(t), z + d * 0.312 * r * sin(a));
    };
    for (let i = 0; i < 24; i++) {
        for (let j = 0; j < 7; j++) {
            const p = at(i, j),
                q = at(i + 1, j),
                r = at(i, j + 1);
            b.quad(p, q, at(i + 1, j + 1), r, 0x669293, glazing);
            b.rod(p, r, i % 3 ? 0.057 : 0.115, i % 3 ? slate : white, metal, 0.055, 5);
            if (j % 2 === 0) b.rod(p, q, 0.051, bronze, metal, 0.051, 4);
        }
        b.rod(at(i, 7), at(i + 1, 7), 0.093, 0xffd489, trim);
    }
    b.slab(x, y + 5.36, z, 2.35, 0.16, 2.35, 1.17, slate, metal);
}

// 海洋馆的屋顶向北扬起，光伏翼片之间露出下方的环形桁架。
function solarWings(b, x, y, z, w, d) {
    const point = (i, t) => {
        const a = (tau * i) / 28 + t * 0.27;
        const span = 0.189 + 0.304 * t + 0.052 * sin(3 * a) * t;
        const h = 3.3 + t * t * (1.69 - 2.01 * sin(a) + 0.47 * sin(3 * a));
        return v(x + w * span * cos(a), y + h, z + d * span * sin(a));
    };
    b.slab(x, y, z, w * 0.37, 3.316, d * 0.385, w * 0.173, 0x96b7c5, mirror);
    for (let i = 0; i < 28; i++) {
        const foot = point(i, 0),
            a = point(i, 0.68);
        if (i % 4 === 0) b.rod(v(x + 0.48 * (a.x - x), y, z + 0.48 * (a.z - z)), a, 0.197, bronze, metal, 0.119, 6);
        b.rod(foot, point(i + 1, 0), 0.152, steel, metal);
        b.rod(a, point(i + 1, 0.68), 0.082, 0x93ebe4, trim, 0.082, 4);
        for (let j = 0; j < 3; j++) {
            const t = j / 3,
                next = (j + 1) / 3;
            const p = point(i, t),
                q = point(i, next);
            b.quad(p, q, point(i + 0.81, next), point(i + 0.81, t), 0x19374b, finish.solar);
            b.rod(p, q, 0.071, white, metal, 0.06, 5);
        }
    }
}

// 迎着观景台的三条花池跟随栏杆的折线。错开树冠，给翼板和大屏下方留出净空。
const terraces = [
    {start: 7, end: 17, vines: [2, 6, 7], trees: [
        [0.067, 0.47, 1.37, 0.56, 2], [0.222, 0.63, 2.06, 0.41, 1],
        [0.348, 0.41, 2.28, 0.54, 0], [0.518, 0.68, 1.56, 0.58, 1],
        [0.634, 0.36, 3.18, 0.49, 2], [0.768, 0.71, 2.37, 0.38, 0],
        [0.91, 0.35, 2.06, 0.57, 1],
    ]},
    {start: 12, end: 17, vines: [1, 4], trees: [
        [0.105, 0.41, 1.74, 0.66, 1], [0.342, 0.72, 2.83, 0.48, 0],
        [0.564, 0.34, 1.76, 0.42, 2], [0.869, 0.55, 2.33, 0.53, 1],
    ]},
    {start: 5, end: 13, vines: [2, 5], trees: [
        [0.105, 0.36, 1.53, 0.48, 2], [0.307, 0.67, 1.96, 0.54, 0],
        [0.556, 0.55, 1.29, 0.51, 1], [0.669, 0.4, 1.84, 0.44, 2],
        [0.914, 0.57, 1.72, 0.56, 1],
    ]},
];

// 玻璃为相邻立柱之间的平面。沿实际管段插值绕过立柱，不沿挑檐的理想圆弧估算位置。
function drape(b, plants, rim, j, depth, i, t, root, length) {
    const along = (height, edge) => rim(j, i, height, edge).lerp(rim(j, i + 1, height, edge), t);
    const rail = along(1.11, depth - 0.31);
    const out = along(0.314, depth);
    out.addScaledVector(rail.clone().sub(root).setY(0).normalize(), 0.164);
    plants.vine(b, out.x, out.y, out.z, length, root, rail);
}

function solarGarden(b, plants, rim, j, depth, {start, end, vines, trees}) {
    const rows = [];
    for (let i = start; i <= end; i++) {
        const outside = rim(j, i, 0, depth - 0.31);
        const inside = rim(j, i, 0, 0);
        const axis = inside.sub(outside);
        const span = min(axis.length() - 0.26, 1.71);
        axis.normalize();
        rows.push([outside.clone().addScaledVector(axis, span), outside.addScaledVector(axis, 0.156)]);
    }
    const lift = (p) => p.clone().add(v(0, 0.482, 0));
    for (const [k, [l, r]] of rows.entries()) {
        if (k === 0 || k === end - start) b.quad(l, r, lift(r), lift(l), slate, metal);
        if (!k) continue;
        const [a, c] = rows[k - 1];
        b.quad(a, l, lift(l), lift(a), slate, metal);
        b.quad(c, r, lift(r), lift(c), 0x7b8179, finish.precast, 0, 0, c.distanceTo(r), 0.482);
        b.quad(lift(a), lift(l), lift(r), lift(c), 0x43362a, finish.soil);
    }
    const at = (t, u) => {
        const along = t * (end - start), k = min(end - start - 1, Math.floor(along));
        const on = ([l, r]) => l.clone().lerp(r, u);
        return lift(on(rows[k]).lerp(on(rows[k + 1]), along - k));
    };
    gardenRow(b, at, trees, j * 479);
    for (const k of vines) {
        const length = 1.42 + 0.81 * sin(j + 2.1 * k);
        drape(b, plants, rim, j, depth, k + start, 0.1, at((k + 0.1) / (end - start), 0.9), length);
        if (k % 2 === 0)
            drape(b, plants, rim, j, depth, k + start - 1, 0.9, at((k - 0.1) / (end - start), 0.9), length * 0.62);
    }
}

// 圆弧玻璃幕墙与挑檐分别放样。露台并非同心圆，每隔几层向另一个方向外挑形成可种植的宽台。
export function curvedTower(b, lot, index, plants) {
    const [x, s, w, d, top] = lot,
        z = -s;
    const central = index === 8,
        light = index === 15,
        rand = random(index * 7919);
    const floors = central ? 6 : Math.max(4, Math.round((top + 30) / (light ? 9.5 : 8)));
    const step = (top + 30) / floors,
        sides = 32;
    const rgb = index % 3 === 1 ? 0xd2aa80 : 0x96bace;
    const tint = central ? 0xffd18c : light ? 0x9ae8ff : index === 7 ? 0xffb388 : 0x79e4ed;
    const place = (t, a, y, edge = 0) => {
        const theta = t * (index % 2 ? 2.76 : -3.46) + index;
        const lobe = 0.91 + 0.08 * sin(3 * a + theta) + 0.069 * cos(2 * a - theta);
        const offset = 0.85 * theta;
        const wave = 0.5 + 0.5 * sin(2 * a - t * 6.24 + index);
        let lip = edge * (0.46 + wave * wave);
        // 到大屏背面逐渐收窄，避免加密挑檐后在屏幕两侧出现断崖式折角。
        if (light && y < 10) lip = min(lip, 1.08 + 16 * Math.max(0, 0.38 - sin(a)));
        const rx = w * (central ? 0.388 : 0.438) * lobe * (1 - 0.106 * t),
            rz = d * 0.418 * lobe * (1 - 0.043 * t);
        return v(x + (rx + lip) * cos(a) + 1.13 * cos(offset), y, z + (rz + lip) * sin(a) + 0.893 * sin(offset));
    };
    const rim = (j, i, lift, amount) => place(j / floors, (i * tau) / sides, -30 + step * j + lift, amount);
    const living = central || index === 7;
    const skin = {
        frame: living ? 0x989079 : 0x829ba7, trim: living ? 0x4c5350 : 0x314b59,
        coating: living ? 0x9aaaa1 : 0x6f99b9, lining: living ? 0xe1cb95 : 0xacbcc0,
        transom: !living, cool: living ? 0.13 : 0.461, boxes: living ? 0.43 : 0.138,
    };
    const suites = (j) => (living || index === 1 || index === 24) && j > 1 && step * j < 58;
    const start = b.uv.length;
    b.loft(
        floors * 2 + 1,
        sides,
        (i, j) => rim(i * 0.5, j, 0, 0),
        (i) => suites(Math.floor(i / 2)) ? null : [rgb, i < 2 ? utility : living ? garden : index % 2 ? mirror : tower],
        (i) => step * i * 0.5
    );
    const perimeter = 0.398 * (w + d) * Math.PI;
    for (let i = start; i < b.uv.length; i += 2) b.uv[i] *= perimeter;
    for (let j = 1; j <= floors; j++) {
        if (suites(j - 1)) curvedFloors(b, rim, j - 1, sides, skin, index * 21649 + 4367 * j);
        const depth = central ? 3.34 : light ? 2.715 : 1.898 + 0.72 * sin(j * 2.9);
        const steps = [
            [-1.052, 0.041],
            [-0.736, depth - 0.11],
            [-0.584, depth - 0.13],
            [-0.489, depth],
            [-0.08, depth],
            [0, depth - 0.18],
            [0.003, 0],
        ];
        const edgeColor = j % 3 === 0 && !central ? bronze : white;
        const planted = light && terraces[floors - j];
        if (planted) solarGarden(b, plants, rim, j, depth, planted);
        const detailed = !!planted || (central && j >= 3);
        const finishes = [
            detailed ? [0x98775a, finish.soffit] : [0x594d42, finish.timber],
            [slate, metal],
            [tint, trim],
            [edgeColor, detailed && edgeColor === white ? finish.precast : 0],
            [steel, metal],
            [0xa7a294, 0],
        ];
        // 近处只细分挑檐曲线，玻璃和立柱仍按整块面板安装。
        const divisions = detailed ? 3 : 1;
        const first = b.uv.length;
        b.loft(
            steps.length,
            sides * divisions,
            (row, i) => rim(j, i / divisions, ...steps[row]),
            (i) => finishes[i],
            (row) => row < 2 ? row : steps[row][0] + 0.489
        );
        if (detailed) {
            // 檐底沿幕墙的分格排板，径向从窗面量到外沿。立面仍按米展开石材。
            const length = perimeter + tau * depth;
            for (let i = first; i < b.uv.length; i += 2)
                b.uv[i] *= b.colors[i * 2 + 3] === finish.soffit ? sides : length;
        }
        for (let i = 0; i < sides; i++) {
            const a = rim(j, i, 1.11, depth - 0.31),
                c = rim(j, i + 1, 1.11, depth - 0.31);
            b.rod(a, c, 0.051, steel, metal, 0.051, 6);
            if (suites(j) || planted) {
                b.panes ??= new Block();
                const foot = rim(j, i, 0.076, depth - 0.31);
                const next = rim(j, i + 1, 0.076, depth - 0.31);
                b.panes.quad(foot, next, c, a, 0x86aab2, finish.barrier);
                if (detailed) {
                    b.rod(foot, next, 0.036, slate, metal, 0.036, 4);
                    if (i % 2 === 0) b.rod(rim(j, i, 0, depth - 0.31), foot, 0.091, steel, metal, 0.076, 6);
                }
            }
            if (i % 2 === 0) b.rod(rim(j, i, -0.016, depth - 0.31), a, 0.044, slate, metal, 0.044, 4);
            if (i % 4 === 0) {
                const p = rim(j - 1, i, 0, 0.165),
                    q = rim(j, i, -0.878, 0.165);
                b.rod(p, q, 0.139, index === 5 ? bronze : steel, metal, 0.102, 5);
                if (i % 8 === 0)
                    b.rod(
                        p.clone().add(v(0.084, 0, 0.097)),
                        q.clone().add(v(0.084, 0, 0.097)),
                        0.039,
                        tint,
                        trim,
                        0.039,
                        4
                    );
            }
            if ((i + j) % 3 !== 0 || (planted && i >= planted.start && i <= planted.end)) continue;
            // 以窗面和栏杆之间的净宽定位。小阳台的两条轮廓有时被限制在同一挑出量。
            const wall = rim(j, i, 0, 0), rail = rim(j, i, 0, depth - 0.31);
            const bed = wall.clone().lerp(rail, 0.54);
            const clearance = (edge, inset) => min(...[-1, 1].map(side => {
                const segment = new Line3(edge, rim(j, i + side, 0, inset));
                return segment.closestPointToPoint(bed, true, v()).distanceTo(bed);
            }));
            const radius = min(0.927, clearance(rail, depth - 0.31) - 0.143,
                clearance(wall, 0) - (i % 4 ? 0.18 : 0.347));
            if (radius < 0.376) continue;
            if (central && abs(bed.x - x) < 3.38 && bed.z > z) continue;
            const size = 2 * radius;
            b.slab(bed.x, bed.y, bed.z, size, 0.489, size, radius, slate, metal, 0.942, 0, 3);
            b.slab(bed.x, bed.y + 0.476, bed.z, size - 0.18, 0.029, size - 0.18, radius - 0.09, 0x47392d, finish.soil, 1, 0, 2);
            const height = min(1.34 + rand() * 2.07, 4.2 * radius);
            plants.tree(b, bed.x, bed.y + 0.487, bed.z, height);
            if ((i + j) % 6 === 0) {
                const root = bed.add(v(0, 0.492, 0)), length = 1.25 + rand() * 2.4;
                if (suites(j) || planted) drape(b, plants, rim, j, depth, i, 0.1, root, length);
                else {
                    const p = rim(j, i, 0.052, depth + 0.046);
                    plants.vine(b, p.x, p.y, p.z, length, root);
                }
            }
        }
        if (central && j % 2 === 0) {
            const y = -30 + step * j;
            b.slab(x, y - 0.609, z + 0.38 * d, 5.648, 0.579, d * 0.528, 1.349, white);
            for (const k of [-1, 1]) b.box(x + 2.547 * k, y + 0.57, z + 0.456 * d, 0.105, 1.208, 4.239, steel, metal);
        }
    }
    // 屋顶外沿和机房之间也有实体楼板，俯视低楼时看不到中空的塔芯。
    const center = v(x, top, z);
    for (let i = 0; i < sides; i++) {
        b.quad(center, rim(floors, i + 1, 0.003, 0), rim(floors, i, 0.003, 0), center, 0xa7a294);
    }
    if (central) return conservatory(b, x, top, z, w, d);
    if (light) return solarWings(b, x, top, z, w, d);
    const roof = place(1, 0, top);
    b.slab(x, top, z, w * 0.46, 2.682, d * 0.396, w * 0.211, 0x556674, utility, 0.948);
    const peak = v(x + w * 0.153, top + 4.81, z + 0.92);
    const span = (i, h) =>
        v(
            x + 0.412 * w * cos((tau * i) / 18),
            top + 5.275 + h + 0.093 * w * sin((tau * i) / 18),
            z + 0.353 * d * sin((tau * i) / 18)
        );
    for (let i = 0; i < 18; i++) {
        const a = span(i, 0),
            c = span(i + 1, 0);
        b.quad(peak, a, c, peak, 0x365173, finish.solar, 0, 0, 3.51, 4);
        b.rod(a, c, 0.115, white, 0, 0.115, 5);
        if (i % 3 === 0) b.rod(v(x + (a.x - x) * 0.65, top, z + (a.z - z) * 0.65), a, 0.112, bronze, metal, 0.082, 5);
    }
    b.rod(roof, roof.clone().add(v(0, 3.68, 0)), 0.076, steel, metal, 0.042, 5);
}

// 步行街上方的退台。下层檐口承托种植槽，外挑的公共露台压在楼层边梁上。
// 在较高的航道侧收回檐口，保留机翼与楼角之间的空隙。
export function gallery(b, plants) {
    const x = 9.15,
        z = -22.513,
        w = 8.379,
        d = 16.902;
    const face = x - w * 0.5;
    const skin = {frame: 0xa3aaa6, trim: 0x334049, coating: 0x86adb0, lining: 0xcdb394,
        pitch: 1.562, cool: 0.23, transom: true};
    glazedFloors(b, x, 3.853, z, w, 3.183 * 5, d, 1.515, 5, skin, 13907);
    b.slab(x, 19.74, z, w, 1.41, d, 1.515, 0x415460, metal, 1, 0, 7);
    b.slab(5.274, 4.214, z, 4.348, 0.176, 16.982, 0.157, slate, metal);
    b.box(3.195, 4.354, z, 0.163, 0.123, 16.861, 0xb9ad97, finish.mineral);
    b.box(3.743, 4.305, z, 1.048, 0.036, 16.768, 0x534636, finish.soil);
    for (let j = 0; j < 6; j++) {
        const y = 3.853 + j * 3.183;
        b.slab(x, y, z, w + 0.203, 0.116, d + 0.209, 1.589, slate, metal, 1, 0, 6);
        b.slab(x, y + 0.115, z, w + 0.192, 0.054, d + 0.187, 1.577, 0xb4b7ae, metal, 1, 0, 6);
        if (j === 0 || j === 5) continue;
        for (let k = -4; k <= 4; k++) {
            const at = z + k * 1.559;
            const louver = k < 4 && ((j === 1 && k > 1) || (j === 4 && k < 0) || (j === 3 && k > 2));
            if (!louver) continue;
            for (let i = 0; i < 4; i++) {
                const az = at + 0.147 + i * 0.362;
                const a = v(face - 0.075, y + 0.216, az),
                    c = v(face - 0.334, y + 0.216, az + 0.156);
                const h = v(0, 2.876, 0);
                b.quad(a, c, c.clone().add(h), a.clone().add(h), 0xb0875b, metal);
                b.rod(c, c.clone().add(h), 0.021, bronze, metal, 0.021, 4);
            }
            for (const height of [0.191, 3.097])
                b.box(face - 0.174, y + height, at + 0.734, 0.341, 0.043, 1.568, slate, metal);
        }
    }
    b.slab(x, 21.042, z, w + 0.456, 0.303, d + 0.443, 1.702, white, metal);
    const balconyZ = z + 0.485;
    b.slab(4.42, 9.656, balconyZ, 2.643, 0.223, 11.52, 1.31, slate, metal);
    b.slab(4.42, 9.863, balconyZ, 2.689, 0.281, 11.594, 1.316, 0xdfcfb5, finish.mineral);
    for (const k of [-1, 0, 1]) {
        const az = balconyZ + 3.682 * k;
        b.rod(v(5.07, 7.065, az), v(3.484, 9.734, az), 0.143, 0x7a8482, metal, 0.087, 9);
        b.box(3.842, 9.642, az, 0.953, 0.049, 1.023, 0x344351, metal);
        b.box(3.819, 9.617, az, 0.706, 0.016, 0.068, 0xffe2a8, trim);
        b.slab(3.693, 10.139, az, 0.739, 0.524, 2.462, 0.318, slate, metal);
        for (let i = -2; i <= 2; i++)
            plants.crop(b, 3.648, 10.622, az + i * 0.472, 0.69 + 0.132 * cos(k + i * 1.568), [1, 2, 3, 13, 12][i + 2]);
        plants.vine(b, 3.28, 10.624, az + 0.678 * cos(k * 4.08), 1.52 + 0.577 * k);
    }
    // 扶手沿露台圆头回转，在墙面收口。
    let last;
    for (let i = 0; i <= 16; i++) {
        const turn = ((i < 4 ? i - 4 : Math.max(0, i - 12)) * Math.PI) / 8;
        const p = v(
            4.42 - 1.184 * cos(turn),
            11.25,
            balconyZ + Math.max(-4, Math.min(4, i - 8)) * 1.12 + 1.174 * sin(turn)
        );
        b.rod(p.clone().add(v(0, -1.158, 0)), p, 0.023, steel, metal, 0.023, 6);
        if (last) b.rod(last, p, 0.042, slate, metal, 0.042, 7);
        if (!i || i === 16) b.rod(p, v(face, 11.25, p.z), 0.042, slate, metal);
        last = p;
    }
}
