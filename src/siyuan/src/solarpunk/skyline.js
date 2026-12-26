import {random, yieldToPage} from "../forest/math.js";
import {Block, finish, ice, ink, steel, v} from "./geometry.js";
import {gardens} from "./gardens.js";
import {roofGarden} from "./trees.js";
import {sign} from "./signs.js";
import {towerAds} from "./billboards.js";
import {plaza} from "./plaza.js";
import {bedWidth, crossings, crossPiers, depotPier, roadCenter, treeBeds, viaducts} from "./street.js";
import {atrium, curvedTower, skyDeck} from "./terraces.js";
import {glazedFloors} from "./curtain.js";
import {serviceRiser} from "./mechanical.js";

const {tower, garden, utility, mirror, lamp, metal, trim} = finish;
const dark = 0x36414b,
    pearl = 0xc8cfcc,
    copper = 0xc09663;
const colors = [0x48ebff, 0xffbe77, 0xff4178, 0x7accff];

// 两条横向空廊和一条纵向空廊贯通。控制各块的进深，留出远处双塔的视线。
// 中心 X、沿街里程、长、深、相对人行层的高度、幕墙类型。
export const lots = [
    [-25, 5, 20, 24, 58, utility],
    [21, 4, 19, 16, 70, mirror],
    [-34, 30, 21, 19, 22, garden],
    [22, 31, 18, 18, 50, tower],
    [-48, 14, 17, 19, 87, tower],
    [-61, 31, 21, 18, 38, mirror],
    [-49.5, 69, 24, 20, 43, utility],
    [36, 69, 22, 22, 76, garden],
    [-26.45, 78, 17, 18, 16, garden],
    [24, 88, 17, 15, 34, utility],
    [-45, 92, 25, 17, 66, mirror],
    [-25, 97, 17, 11, 12, tower],
    [43, 93, 18, 15, 59, tower],
    [-66, 77, 15, 29, 21, garden],
    [-22, 140, 17, 19, 2, utility],
    [35, 141, 17, 19, 15, garden],
    [-43, 141, 19, 20, 40, tower],
    [56, 139, 18, 16, 63, mirror],
    [-35, 185, 18, 21, 8, garden],
    [55, 186, 15, 22, 13, utility],
    [-58, 184, 18, 20, 45, mirror],
    [77, 184, 19, 19, 54, tower],
    [-20, 182, 15, 15, -9, tower],
    [22.3, 184, 14, 16, -6, utility],
];

function penthouse(b, x, y, z, w, d, rand, solar) {
    const deck = 0.43 * w,
        depth = 0.42 * d;
    b.slab(x, y, z, 1.42 * deck, 1.49, depth, 0.62, dark, utility, 0.946, 0, 2);
    for (let j = -1; j <= 1; j++) {
        b.box(x + deck * 0.37 * j, y + 1.93, z, deck * 0.248, 1.19, depth * 0.64, steel, finish.machinery);
        b.box(x + deck * 0.37 * j, y + 2.61, z, deck * 0.258, 0.19, depth * 0.68, pearl);
    }
    const a = x + deck * 0.47,
        r = y + 5 + rand() * 8;
    b.rod(v(a, y, z), v(a, r, z), 0.192, steel, metal, 0.043, 5);
    b.ball(a, r, z, 0.134, 0.134, 0.134, 0xff513d, finish.beacon, 5);
    for (let j = 0; j < 3; j++) b.box(a - 0.27, r - 1.33 - 0.49 * j, z, 0.7, 0.096, 0.22, dark);
    if (!solar) return;
    // 斜置光伏阵列的主梁、背板和承重桁架。
    const dir = x > 0 ? 1 : -1;
    const p = v(x - dir * 0.386 * w, y + 1.34, z + 0.34 * d),
        q = v(x + dir * 0.38 * w, y + 0.72 * w, z + 0.27 * d);
    const back = v(0, 0, -d * 0.59);
    for (let j = 0; j < 7; j++) {
        const a = p.clone().lerp(q, j / 7),
            c = p.clone().lerp(q, (j + 1) / 7);
        b.quad(a, c, c.clone().add(back), a.clone().add(back), 0x173048, finish.solar, 0, 0, 2, 8);
        b.rod(a, a.clone().add(back), 0.082, pearl);
        if (j % 2 === 0) b.rod(a, v(a.x, y, a.z), 0.113, dark);
    }
    for (const r of [v(0, 0, 0), back]) {
        const tip = q.clone().add(r);
        b.rod(p.clone().add(r), tip, 0.21, pearl);
        b.rod(v(tip.x, y, tip.z), tip, 0.31, steel, metal, 0.17);
        b.rod(v(tip.x, y + 1, tip.z + 0.32), tip.clone().add(v(0, 0, 0.19)), 0.069, ice, trim);
    }
}

// 各楼层按实际的展开长度取样。错层平台与塔芯共享同一组退台尺寸。
function highRise(b, lot, i, rand, plants) {
    let [x, s, w, d, top, kind] = lot;
    const z = -s,
        inward = x > 5 ? -1 : 1,
        residential = kind === garden,
        service = kind === utility;
    const glazed = kind === mirror,
        hard = service || kind === tower;
    const color = colors[i % colors.length],
        edge = service ? dark : glazed ? steel : pearl;
    const tint = [0xa4d2ef, 0xffdab4, 0x7ba4da, 0xf0b19f, 0xb5d9e1][i % 5];
    const tiers = Math.min(4, Math.max(1, Math.round((top + 30) / (residential ? 14 : 27))));
    const h = (top + 30) / tiers;
    for (let j = 0; j < tiers; j++) {
        const y = -30 + j * h,
            level = y + h,
            r = Math.min(w, d) * (hard ? 0.04 : residential ? 0.226 : 0.126);
        const crown = j === tiers - 1;
        const deck = (i === 2 || i === 11 || i === 14 || i === 18) && level > -14;
        if (deck) {
            skyDeck(
                b,
                plants,
                rand,
                x,
                level,
                z,
                w,
                d,
                j % 2 === 0 ? inward : 0,
                3.5 + rand() * 1.72,
                0.854,
                j % 2 === 0
            );
        }
        if (i === 6 && level > 16.8) skyDeck(b, plants, rand, x, level, z, w, d, 1, 4.53, 0.795);
        const style = j === 0 && tiers > 2 && !service ? tower : kind;
        if ((i === 2 || i === 11 || i === 0) && level > -16 && y < 29) {
            const skin = {
                frame: residential ? 0x947453 : 0x7797a1, trim: residential ? 0x485149 : 0x3d535d,
                coating: residential ? 0x96a593 : 0x6592a8, lining: residential ? 0xd2af83 : 0x9fada8,
                pitch: residential ? 1.816 : 1.441, cool: residential ? 0.108 : 0.47,
                boxes: residential ? 0.595 : 0.092, transom: !residential,
            };
            glazedFloors(b, x, y - 0.08, z, w, h - 0.968, d, r, Math.round(h / 3.376), skin, i * 6907 + j * 6113);
        } else {
            b.slab(x, y, z, w, h - 0.93, d, r, tint, style, 1, 0, hard ? 2 : 6);
        }
        // 幕墙收进腰线，顶盖不能高出上一层的露台。
        const lip = residential ? 1.52 : service ? 0.31 : 0.75;
        b.slab(x, level - 0.85, z, w + lip * 2, 0.85, d + lip * 2, r + lip, edge, 0, 1, 0, 3);
        b.slab(x, level - 1.13, z, w + lip * 1.77, 0.29, d + lip * 1.8, r + lip * 0.8, dark, metal, 1, 0, 3);
        if (!residential || j % 2 === 0)
            b.slab(x, level - 0.93, z, w + lip * 1.93, 0.072, d + lip * 1.93, r + lip * 0.94, color, trim, 1, 0, 3);
        // 楼角分开的管束、外置电梯、隔热竖鳍。
        if (service) {
            const x1 = x + inward * (w / 2 + 0.18);
            for (let k = 0; k < 5; k++) {
                const X = x + (0.23 + k * 0.031) * w;
                b.rod(
                    v(X, y, z + d / 2 + 0.114),
                    v(X, level, z + d / 2 + 0.114),
                    k === 0 ? 0.31 : 0.143,
                    k === 1 ? copper : steel,
                    metal,
                    0.142,
                    7
                );
            }
            b.box(x1, y + h / 2, z - 0.27 * d, 1.57, h, d * 0.2, 0x2b3f54, finish.window);
            b.box(x1 + inward * 0.81, y + h / 2, z - 0.195 * d, 0.088, h - 0.38, 0.094, color, trim);
            serviceRiser(b, x1, y, z + d * 0.273, h, d * 0.212, inward, 291 * i + j * 13 + 1);
        } else if (!residential) {
            const n = glazed ? 12 : 7;
            for (let k = 0; k <= n; k++) {
                const X = x + w * (k / n - 0.5) * (glazed ? 0.706 : 0.9);
                const Z = z + d * (k / n - 0.5) * (glazed ? 0.706 : 0.9);
                const mullion = glazed ? copper : dark;
                b.box(X, y + h / 2, z + d / 2, 0.122, h, 0.42, mullion, metal);
                b.box(x + (inward * w) / 2, y + h / 2, Z, 0.394, h, 0.127, mullion, metal);
                if (k === n || k === 0) b.box(X, y + h / 2, z + d / 2 + 0.226, 0.061, h - 0.8, 0.044, color, trim);
            }
        }
        if (residential || (!service && j % 2 === 1)) {
            // 两排长槽避开圆角与花园平台入口。等分槽内的根区，冠幅、前后排距和树高各自变化。
            for (const front of [false, true]) {
                const open = deck && front === (j % 2 === 1);
                const length = (front ? w : d) - 1.57 * r;
                const width = lip * 0.72, rise = residential ? 0.52 : 0.39;
                const cx = front ? x : x + inward * (w / 2 + lip * 0.584);
                const cz = front ? z + d / 2 + lip * 0.584 : z;
                if (!open) {
                    const dx = front ? length : width, dz = front ? width : length;
                    b.slab(cx, level, cz, dx, rise, dz, 0.22, 0x737c74, finish.precast, 1, 0, 2);
                    b.slab(cx, level + rise - 0.01, cz, dx - 0.16, 0.039, dz - 0.16, 0.16, 0x48552d, finish.turf, 1, 0, 2);
                }
                const count = front ? 3 : 4;
                for (let k = 0; k < count; k++) {
                    const along = length * ((k + 0.27 + rand() * 0.46) / count - 0.5);
                    const across = (rand() - 0.5) * width * 0.37;
                    const height = 1.51 + rand() * (residential ? 3.51 : 2.14);
                    const vine = front ? 1.73 + rand() * 2.51 : 0;
                    if (open) continue;
                    const X = cx + (front ? along : across), Z = cz + (front ? across : along);
                    plants.tree(b, X, level + rise, Z, height);
                    if (vine) plants.vine(b, X, level + rise, z + d / 2 + lip + 0.07, vine,
                        v(X, level + rise + 0.04, cz + width * 0.36));
                }
            }
        }
        if (!crown) {
            x += (j % 2 ? 1 : -1) * w * 0.057;
            w *= residential ? 0.922 : 0.864;
            d *= 0.924;
        }
    }
    penthouse(b, x, top, z, w, d, rand, (i === 2 || i === 7 || i === 14 || i === 18) && top > 9);
}

function skybridge(b, x, s, y, width, plants, rand) {
    const z = -s;
    b.box(x, y, z, width, 0.98, 4.44, dark, metal);
    b.box(x, y + 0.38, z, width, 0.39, 4.65, pearl);
    b.box(x, y + 0.59, z + 2.33, width, 0.097, 0.04, 0xffab71, trim);
    b.box(x, y + 2.02, z, width, 3.02, 3.91, 0x397490, finish.window);
    b.box(x, y + 3.65, z, width, 0.45, 4.46, steel);
    // 桥底分出两边的承重槽，中间是检修通道。顶层步道的遮阳翅片与桁架对齐。
    for (const side of [-1, 1]) {
        b.box(x, y - 0.503, z + side * 1.896, width, 0.214, 0.279, steel, metal);
        b.box(x, y - 0.519, z + side * 1.682, width, 0.089, 0.217, 0x38454e, metal);
    }
    b.box(x, y + 3.382, z + 2.083, width, 0.158, 0.568, dark, metal);
    b.box(x, y + 0.925, z + 2.024, width, 0.061, 0.147, steel, metal);
    for (let j = 1; j < width; j += 3.9) {
        const X = x - width / 2 + j;
        b.box(X, y + 2, z + 2, 0.165, 3.15, 0.27, dark);
        const h = Math.min(3.9, width - j);
        const reverse = Math.floor(j / 3.9) % 2 === 0;
        b.rod(
            v(X, y + (reverse ? 0.54 : 3.4), z + 2.065),
            v(X + h, y + (reverse ? 3.4 : 0.54), z + 2.065),
            0.092,
            pearl,
            metal,
            0.091,
            6
        );
        b.box(X, y - 0.532, z, 0.153, 0.094, 3.53, 0x69777a, metal);
        b.box(X + h * 0.5, y + 2.069, z + 1.995, 0.058, 2.56, 0.087, steel, metal);
        if (reverse) {
            b.box(X + h * 0.5, y - 0.506, z, h * 0.646, 0.092, 0.574, 0x747f80, metal);
            b.box(X + h * 0.5, y - 0.561, z, h * 0.573, 0.038, 0.111, 0xffd9a7, trim);
            b.box(X + h * 0.5, y + 3.109, z + 2.165, h - 0.13, 0.05, 0.434, 0x947964, metal);
        }
        if (rand() > 0.49) {
            b.slab(X, y + 3.854, z, 1.446, 0.388, 1.972, 0.372, 0x636e6a, metal, 1, 0, 2);
            const height = 1.8 + rand() * 1.4;
            // 下层连廊在弯道桥底经过，檐下只种低矮树种。
            plants.tree(b, X, y + 4.211, z, s === 93 && Math.abs(X - 1.58) < 4.62 ? height * 0.46 : height);
        }
    }
}

function depot(b) {
    // 车库架在沿街墩列上，整层退到车道和骑行道的净空以上。
    const base = -24.6;
    const {x, s, r} = depotPier;
    b.rod(v(x, -30, -s), v(x, base, -s), r, steel, finish.mineral, 0.574, 10);
    b.slab(-6.8, base - 0.56, -145, 12.26, 0.62, 12.83, 0.67, dark, metal);
    // 轨道深入车库，两侧立面与上盖包围出洞口。
    for (const side of [-1, 1]) {
        const x = -6.8 + side * 4;
        b.slab(x, base, -145, 4, 6.43 - base, 12.4, 0.41, 0x768898, utility);
        b.box(-6.8 + side * 2.14, 1.35, -138.81, 0.31, 4.9, 0.49, steel, metal);
        b.box(-6.8 + side * 2.36, 1.31, -138.54, 0.107, 4.37, 0.09, 0xff764b, lamp);
        b.box(x, 2.71, -138.68, 2.2, 5.48, 0.28, pearl, finish.machinery);
    }
    b.box(-6.8, (base - 0.5) / 2, -145, 4, -base - 0.5, 12.44, ink, finish.window);
    b.box(-6.8, 4.96, -145, 12.2, 3.16, 12.74, ink, finish.window);
    b.slab(-6.8, 6.46, -145, 13.23, 0.72, 13.81, 1.1, steel);
    // 轨道穿过两端敞开的检修厅。端部扩口，各段检修门内缩，露出通长的顶灯和侧廊。
    const cx = -6.8;
    b.slab(cx, 3.26, -138.41, 6.76, 0.262, 2.412, 0.382, pearl, metal);
    b.box(cx, 3.156, -137.296, 5.41, 0.078, 0.116, ice, lamp);
    b.box(cx, 4.181, -138.46, 5.864, 1.39, 0.36, dark, metal);
    sign(b, 12, cx, 4.181, -138.265, 5.711);
    for (const k of [-1, 1]) {
        const edge = cx + k * 1.852;
        b.box(edge, 0.011, -145, 0.348, 0.241, 12.59, steel, metal);
        b.box(edge, 0.212, -145, 0.168, 0.115, 12.54, 0x8af7f5, trim);
        b.box(cx + k * 0.953, 3.183, -145, 0.143, 0.081, 12.73, 0xffefc9, lamp);
        for (let j = 0; j < 8; j++) {
            const z = -138.85 - j * 1.72;
            b.box(edge, 1.51, z, 0.17, 2.974, 0.135, pearl, metal);
            b.rod(v(edge, 2.486, z), v(cx + k * 1.181, 3.194, z), 0.117, steel, metal, 0.108, 6);
            b.box(edge - k * 0.112, 1.521, z, 0.078, 1.792, 0.136, j % 2 ? ice : 0xffc982, lamp);
            if (j === 7) continue;
            b.box(cx + k * 1.961, 1.433, z - 0.856, 0.121, 1.7, 1.442, 0x708c9d, finish.machinery);
            b.box(cx + k * 1.885, 2.407, z - 0.856, 0.094, 0.175, 1.325, 0x97c3cf, trim);
        }
        const p = cx + k * 2.418;
        b.box(p, 2.667, -138.127, 0.49, 0.964, 0.235, ink);
        for (let j = 0; j < 2; j++)
            b.ball(
                p,
                2.456 + 0.42 * j,
                -137.985,
                0.154,
                0.154,
                0.07,
                j ? 0x243334 : 0x49f9a3,
                j ? metal : finish.signal,
                8
            );
        b.rod(v(p, 2.176, -138.281), v(cx + k * 3.216, 3.268, -137.813), 0.097, steel, metal);
    }
    for (let j = 0; j < 8; j++) {
        const z = -138.85 - j * 1.72;
        b.box(cx, 3.262, z, 3.824, 0.163, 0.169, dark, metal);
        b.box(cx, 3.152, z, 2.53, 0.112, 0.175, j % 2 ? 0xc2f3ff : 0xffe8b5, lamp);
    }
}

function viaduct(b, s) {
    b.slab(0, -7.505, -s, 180, 1.47, 4.11, 0.113, 0x797f87, finish.viaduct, 1, 0, 2);
    b.box(0, -6.36, -s + 2.043, 180, 0.37, 0.21, pearl);
    b.box(0, -6.08, -s + 2.159, 180, 0.099, 0.074, 0xffad6c, trim);
    b.box(0, -5.88, -s, 180, 0.21, 3.56, ink);
    for (const side of [-1, 1]) b.box(0, -5.746, -s + side * 1.31, 180, 0.21, 0.27, steel, metal);
    // 轨道穿入换乘站再收车，沿横街方向看不到梁端和车辆的循环边界。
    for (const side of [-1, 1]) {
        const x = 94 * side;
        b.slab(x, -30, -s, 27.421, 23.304, 7.425, 1.449, 0xbdc5c8, garden);
        b.box(x, -6.631, -s, 29.96, 0.753, 8.311, dark, metal);
        b.box(x, -5.92, -s, 31.784, 0.479, 5.191, ink);
        b.box(x, -1.917, -s, 31.784, 0.292, 8.479, steel, metal);
        for (const k of [-1, 1]) {
            b.box(x, -4.107, -s + k * 3.285, 29.632, 4.361, 0.319, 0x4d7882, finish.window);
            b.box(x, -3.608, -s + k * 3.411, 30.82, 0.291, 0.336, s === 54 ? 0xffb563 : ice, trim);
            for (let j = 0; j < 7; j++) {
                const u = side * (79.431 + j * 4.41);
                b.box(u, -4.018, -s + k * 2.485, 0.394, 4.221, 0.329, pearl, metal);
                b.box(u, -4.029, -s + k * 2.312, 0.15, 2.651, 0.073, ice, lamp);
                b.box(u, -2.167, -s + k * 1.472, 2.934, 0.142, 0.162, 0xffdebe, lamp);
            }
        }
        b.box(side * 104.67, -3.966, -s, 0.468, 4.214, 6.635, dark, finish.machinery);
        b.box(side * 78.109, -1.979, -s, 0.174, 0.361, 6.737, ink, metal);
        b.box(side * 78.014, -1.925, -s, 0.071, 0.074, 6.128, ice, lamp);
    }
    for (const {x, s: at, r} of crossPiers) {
        if (at !== s) continue;
        // 两侧支座托起箱梁，斜撑在盖梁下方收口。
        b.rod(v(x, -30, -s), v(x, -8.35, -s), r, steel, metal, 0.75, 12);
        b.slab(x, -8.39, -s, 6.18, 0.561, 2.715, 0.202, 0x919699, finish.precast, 1.073, 0, 2);
        for (const k of [-1, 1]) {
            const u = x + 2.325 * k;
            b.rod(v(x, -15, -s), v(u, -8.21, -s), 0.67, pearl, 0, 0.41);
            b.box(u, -7.664, -s, 1.183, 0.334, 2.391, ink, metal);
            b.box(u, -7.738, -s, 1.26, 0.074, 2.452, steel, metal);
        }
    }
}

// 沿着站后街区收住视线。轨道位于两幢建筑之间，跨线的商业楼层高于通廊。
function stationDistrict(place) {
    const rand = random(9312), plants = gardens(589);
    const east = new Block(), west = new Block(), row = new Block();
    curvedTower(east, [20, -23, 21, 19, 39], 24, plants);
    highRise(east, [48, -29, 24, 21, 62, tower], 25, rand, plants);
    atrium(west, [-21, -24, 19, 21, 58], 26, plants);
    highRise(west, [-46, -22, 21, 22, 28, garden], 27, rand, plants);
    skybridge(row, -1.3, -24.7, 17.6, 35, plants, rand);
    row.slab(-1.89, -30, 22.61, 11.6, 28.93, 17.46, 0.727, steel, utility);
    row.slab(-1.97, 4.07, 23.186, 12.3, 4.824, 14.072, 1.084, pearl, mirror);
    // 连廊下挑空两层。低空航班从此处进入站后通廊，反向航班在更高处出场。
    for (const y of [8.682, 16.676]) {
        row.slab(-1.94, y, 26.81, 14.75, 0.388, 21.61, 0.757, pearl);
        row.box(-1.94, y + 0.047, 15.989, 12.92, 0.124, 0.071, ice, trim);
    }
    for (const side of [-1, 1]) {
        const x = -1.94 + side * 7.337;
        row.box(x, 9.642, 26.861, 0.371, 14.794, 21.286, dark, finish.machinery);
        for (let j = 0; j < 8; j++) {
            const z = 16.37 + j * 2.83;
            row.box(x - side * 0.218, 12.726, z, 0.196, 7.623, 0.216, steel, metal);
            row.box(x - side * 0.334, 12.666, z, 0.056, 3.843, 0.083, j % 2 ? ice : 0xffcc8a, trim);
            row.box(x - side * 3.464, 16.545, z, 4.93, 0.077, 0.163, 0xffefc8, lamp);
        }
    }
    row.box(-1.94, 12.828, 37.451, 14.573, 7.81, 0.217, ink, utility);
    for (let j = 0; j < 11; j++) {
        const x = -133 + j * 26.715, z = 51 + rand() * 16.53;
        const height = 53.318 + rand() * 64, radius = j % 3 === 0 ? 6.7 : 1.84;
        row.slab(x, -30, z, 16 + rand() * 8, height, 17.19, radius, 0xbcd2d6,
            [tower, mirror, utility, garden][j % 4], 0.78 + rand() * 0.22, rand() * 5 - 2, 3);
        row.slab(x, height - 30, z, 11.6, 2.714, 9.253, 1.457, dark, metal);
        if (j % 2) {
            row.rod(v(x, height - 28, z), v(x, height - 18, z), 0.14, steel, metal, 0.045, 6);
            row.ball(x, height - 18, z, 0.16, 0.16, 0.16, 0xff6452, finish.beacon, 5);
        }
    }
    for (const b of [east, west, row]) place(b, false, false, false);
}

// 为近处的遮挡预绘制保留墙面、楼板等大三角形，使用原来的顶点和材质。
// 追加索引而不重排原表面，保留共面装饰的绘制顺序。玻璃、叶簇和广告屏仍各自独立。
export function buildingDepth(block) {
    const {xyz, faces} = block;
    const full = faces.length;
    const a = v(), ab = v(), ac = v();
    const indices = faces.array;
    for (let i = 0; i < full; i += 3) {
        const u = indices[i], w = indices[i + 1], k = indices[i + 2];
        a.fromArray(xyz, 3 * u);
        ab.fromArray(xyz, 3 * w).sub(a);
        ac.fromArray(xyz, 3 * k).sub(a);
        if (ab.cross(ac).lengthSq() > 4) faces.push(u, w, k);
    }
    if (faces.length > full) block.depthStart = full;
}

export async function skyline(insert, signal) {
    function place(block, shade, glass, reflect) {
        if (!glass) buildingDepth(block);
        insert(block, shade, glass, reflect);
    }
    stationDistrict(place);
    const rand = random(8825),
        plants = gardens(771);
    for (const [index, lot] of lots.entries()) {
        // 主线程回退时逐栋让出页面，独立的建模线程可直接终止。
        if (signal) {
            await yieldToPage();
            if (signal.aborted) return;
        }
        const b = new Block();
        if ([1, 5, 7, 8, 13, 15, 20, 22].includes(index)) curvedTower(b, lot, index, plants);
        else if ([3, 9, 10, 16, 17, 21].includes(index)) atrium(b, lot, index, plants);
        else highRise(b, lot, index, rand, plants);
        place(b, false, false, false);
    }
    // 远处在两侧加密楼群，主轴留给天际线。
    const far = new Block();
    for (const s of [9, 31, 73, 93, 141, 185]) {
        for (const side of [-1, 1]) {
            for (let k = 0; k < 4; k++) {
                const x = side * (87 + k * 27 + rand() * 5),
                    w = 13 + rand() * 9,
                    h = 33 + rand() * 78,
                    d = 12 + rand() * 5;
                const round = (s + k) % 3 === 0;
                const radius = round ? Math.min(w, d) * 0.493 : 0.7 + rand() * 3;
                const taper = 0.72 + rand() * 0.266, lean = side * (1 + rand() * 3.7);
                const style = (s + k + (side > 0 ? 1 : 3)) % 4;
                far.slab(x, -30, -s, w, h, d, radius, 0xd6e8ed,
                    [tower, utility, mirror, garden][style], taper, lean, round ? 5 : 2);
                // 远处的腰线、檐口和设备层沿楼体的收分偏移，不让屋顶悬在外墙以外。
                const top = x + lean;
                for (let y = 8.81 + 2.1 * style; y < h; y += [8.9, 16.45, 25.96, 6.91][style]) {
                    const t = y / h, u = x + lean * t, f = 1 - (1 - taper) * t;
                    const lip = style === 3 ? 2.427 : 0.791;
                    far.slab(u, y - 30, -s, w * f + lip, 0.46, d * f + lip, radius * f + lip * 0.5,
                        style % 2 ? pearl : dark, metal, 1, 0, round ? 4 : 2);
                    if (style !== 2) {
                        const edge = (side * (w * f + lip)) / 2;
                        far.box(u - edge, y - 29.736, -s, 0.124, 0.153, d * f * 0.45, colors[style], trim);
                    }
                }
                far.slab(top, h - 30, -s, w * taper * 0.76, 3, d * taper * 0.7, 0.5, steel, metal, 1, 0, 1);
                const peak = h - 20 + style * 2.3;
                far.rod(v(top, h - 30, -s), v(top, peak, -s), 0.19, steel, 0, 0.061, 4);
                far.box(top, peak, -s, 0.23, 0.32, 0.22, 0xff4343, finish.beacon);
            }
        }
    }
    // 骑行道在街区尽端接入一对退台建筑。门廊朝向来路，遮住远处铺装与全景之间的接缝。
    for (const side of [-1, 1]) {
        const x = side * 193, accent = side < 0 ? 0xffc278 : ice;
        far.slab(x, -30, -47, 34, 16.185, 36, 5.81, pearl, utility);
        far.slab(x + side * 2, -14.3, -47, 31, 15.482, 32, 8.37, pearl, mirror, 0.832);
        far.slab(x + side * 5, 0.12, -48, 24, side > 0 ? 19.57 : 34.7, 21, 9.72, steel, garden, 0.812, side * 3.61);
        for (const [dx, y, w, d] of [[0, -20, 39, 37], [0, -14, 37, 37], [2, -6, 32, 36], [2, 1, 31, 32]]) {
            far.slab(x + side * dx, y, -47, w, 0.61, d, 6.1, pearl, metal);
            far.box(x + side * (dx - w / 2), y + 0.182, -47, 0.199, 0.156, d - 12, accent, trim);
        }
        for (const k of [-1, 1]) far.box(side * 175, -25, -47 + k * 6, 1.273, 10, 1.314, steel, metal);
    }
    place(far, false, false, false);
    const b = new Block();
    b.box(0, -30.5, -122, 480, 1, 402, 0x38434b, finish.road);
    skybridge(b, 1, 71, 26, 76, plants, rand);
    skybridge(b, 4, 93, -19, 78, plants, rand);
    skybridge(b, -38, 141, 3, 32, plants, rand);
    for (const side of [-1, 1]) {
        const curb = roadCenter + side * 5.917;
        let start = -3.5;
        for (let i = 0; i <= crossings.length; i++) {
            const end = i < crossings.length ? crossings[i] - 2.02 : 217.5;
            b.box(curb, -29.942, -(start + end) / 2, 0.193, 0.145, end - start, pearl);
            start = end + 4.04;
        }
    }
    const beds = treeBeds(rand);
    for (const {x, s, depth, offset} of beds) {
        const size = depth - 0.324;
        b.slab(x, -30, -s, bedWidth, 0.351, depth, 0.662, 0x797f7e, 0, 1, 0, 5);
        b.slab(x, -29.66, -s, 1.45, 0.102, size, 0.611, 0x536435, finish.turf, 1, 0, 5);
        plants.tree(b, x, -29.58, -s + offset, 3.42 + size * 0.41);
    }
    plaza(place, gardens(511), lots, beds);
    depot(b);
    const roof = new Block();
    roofGarden(roof, -6.8, 7.18, -141);
    place(roof, false, false, false);
    for (const s of viaducts) viaduct(b, s);
    towerAds(b, lots);
    place(b, false, false, false);
}
