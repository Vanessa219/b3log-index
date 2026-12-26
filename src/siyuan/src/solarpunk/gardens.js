import {random, tau} from "../forest/math.js";
import {terraceTree, leaflet} from "./trees.js";
import {finish, v} from "./geometry.js";
import {axis} from "./route.js";

const {sin, cos} = Math;
const leaves = [0x458244, 0x6d9e37, 0x94bc38, 0x23604a, 0x569944, 0xb6d74a, 0x3c7852];
// 与作物图集逐格对应，保留紫苏、羽衣甘蓝、龙舌兰等不同的叶色。
const basal = [
    0x427633, 0x699639, 0x802d4c, 0x83a25b, 0x527332, 0x8db641, 0x645275, 0x51762a,
    0x507834, 0x60805e, 0x638234, 0x4f722c, 0x547147, 0x72998b, 0x94ae3a, 0x596c30,
];

// 小片匍匐地被沿土面延伸，局部翻过盆沿。枝条比花箱窄，不会挤出石材侧壁。
function underplant(b, x, y, z, w, length, rng, style) {
    const pigment = [
        [0x6a942a, 0x90ad48, 0x598842],
        [0x6c9b56, 0x91b063, 0x3d7246],
        [0x919337, 0xaba64d, 0x788435],
        [0x42714c, 0x689352, 0x64a05a],
    ][style];
    const trails = Math.max(3, Math.round(length * (1.35 + rng() * 2)));
    for (let i = 0; i < trails; i++) {
        const side = i % 2 ? 1 : -1;
        const reach = w * 0.524 + 0.046;
        const root = v(x + side * (reach - 0.25), y + 0.005, z + (length - 0.818) * (rng() - 0.5));
        const hanging = rng() < 0.37;
        const turn = rng() * tau;
        const n = hanging ? 9 + Math.floor(5 * rng()) : 5;
        let p = root;
        for (let j = 1; j <= n; j++) {
            const t = j / n;
            const h = hanging && j > 5 ? 0.047 * (j - 5) : 0;
            const dx = hanging ? Math.min(j, 5) * 0.053 : 0.084 * t + 0.032 * sin(4 * t);
            const q = v(
                root.x + side * dx,
                root.y + sin(Math.min(1, j / 5) * 2.8) * 0.061 - h,
                root.z + 0.057 * sin(turn + 5 * t) + t * 0.101
            );
            b.rod(p, q, 0.0036, 0x597235, 0, 0.003, 3);
            const angle = (side > 0 ? 0 : Math.PI) + 0.38 * sin(j * 3 + turn);
            for (const k of [-1, 1]) {
                const l = (0.068 + 0.058 * rng()) * (1.14 - 0.47 * t);
                const shade = pigment[Math.floor(3 * rng())];
                leaflet(
                    b,
                    q,
                    angle + k * (0.84 + 0.611 * rng()),
                    l,
                    l * (0.33 + 0.12 * rng()),
                    l * (h > 0 ? -0.61 + 0.37 * rng() : 0.57 * rng()),
                    l * (0.174 + rng() * 0.25),
                    shade
                );
            }
            p = q;
        }
    }
}

export function gardens(seed) {
    const rand = random(seed);
    let treeIndex = 0,
        bedIndex = 0;
    const green = () => leaves[Math.floor(rand() * leaves.length)];

    // 复用森林的枝叶图集，交错的枝条分别朝向不同方向，叶片可以透光。
    function spray(b, p, w, h, a, lean, col, row, color) {
        const r = v(cos(a) * w * 0.5, 0, sin(a) * w * 0.5);
        const q = p.clone().add(v(-sin(a) * lean, h, cos(a) * lean));
        const u = col * 0.25,
            t = row * 0.25;
        b.quad(
            p.clone().sub(r),
            p.clone().add(r),
            q.clone().add(r),
            q.clone().sub(r),
            color,
            finish.sprig,
            u + 0.002,
            t + 0.002,
            u + 0.248,
            t + 0.248
        );
    }
    // 植株的两层叶冠沿弧面展开，基部贴合种植槽。交叠方向和高度由每株的生长角决定。
    function crop(b, x, y, z, size, kind, side = 0) {
        // 层架内侧背光，较高的枝叶向外侧灯带倾斜，露天花箱则向四周展开。
        const first = side ? side * (Math.PI / 2 + (rand() - 0.5) * 1.24) : rand() * tau;
        const u = (kind % 4) * 0.25,
            t = (3 - Math.floor(kind / 4)) * 0.25;
        const tint = [0xfff6cb, 0xe1ecda, 0xf6f6fa, 0xdef4e5][Math.floor(rand() * 4)];
        const stalk = kind === 3 || kind === 9 || kind === 12;
        const tall = kind === 4 || stalk;
        const squat = [5, 6, 7, 13].includes(kind);
        const breadth = size * (stalk ? 0.8 : squat ? 1.26 : 1.03);
        const height = size * (tall ? 1.19 : squat ? 0.735 : 1) * (0.89 + 0.198 * rand());
        const planes = stalk ? 3 : 2;
        const scatter = random(first * 1e8);
        for (let n = 0; n < planes; n++) {
            const a = first + n * ((tau * 0.5) / planes) + 0.095 * rand(),
                reach = breadth * (0.9 + rand() * 0.18);
            const dir = v(cos(a), 0, sin(a)),
                out = v(-sin(a), 0, cos(a));
            const reverse = rand() < 0.5;
            const lift = height * (n ? 0.64 + 0.249 * scatter() : 1);
            const bend = side && !n ? 0.066 + scatter() * 0.096 : (scatter() - 0.5) * 0.204;
            const fold = (n % 2 ? -1 : 1) * (0.107 + 0.076 * scatter());
            // 九个共享顶点组成有弯度的叶丛。两侧向外舒展，各层高低、朝向和卷曲方向不同。
            for (let j = 0; j <= 2; j++) {
                const h = j * 0.5;
                for (let i = -1; i <= 1; i++) {
                    const span = reach * (j === 0 ? 0.322 : j === 1 ? 0.558 : 0.5);
                    const turn = h * (fold * i * i + bend * h) + h * (1 - h) * 0.317 * i;
                    const p = v(x, y + h * lift * (1 + bend * i - 0.124 * i * i) - 0.047 * size, z)
                        .addScaledVector(dir, span * i)
                        .addScaledVector(out, turn * size);
                    const slope = h * (2 * fold * i + (1 - h) * 0.317);
                    const normal = out.clone().addScaledVector(dir, -slope * size / span);
                    normal.y = -(fold * i * i + 2 * bend * h + (1 - 2 * h) * 0.317 * i) * size / lift;
                    const k = b.count;
                    b.point(p, normal.normalize(), tint, finish.crop,
                        u + 0.125 + (reverse ? -i : i) * 0.122, t + 0.003 + j * 0.122);
                    if (j && i > -1) b.faces.push(k - 4, k - 3, k, k - 4, k, k - 1);
                }
            }
        }
        // 只给步道近景补贴地的独立叶片。根部埋入基质，叶尖可越过盆沿，远景沿用同一株的叶冠。
        if (b.detail) {
            const root = v(x, y + 0.012, z);
            const count = 4 + Math.floor(scatter() * 4);
            for (let i = 0; i < count; i++) {
                const a = first + i * 2.4 + scatter() * 0.5;
                const length = size * (0.25 + scatter() * 0.31);
                const width = length * (stalk ? 0.055 : squat ? 0.335 : 0.175 + scatter() * 0.112);
                const rise = length * (0.16 + scatter() * (stalk ? 1.3 : 0.6));
                leaflet(b.detail, root, a, length, width, rise, length * (0.16 + scatter() * 0.31),
                    basal[kind], scatter() - 0.5);
            }
        }
        const detail = b.detail ?? b;
        if (kind === 13 || kind === 0 || kind === 14 || kind === 3)
            rosette(detail, x, y, z, breadth * 0.612, kind === 3 ? 8 : 5);
        if (kind >= 8 && kind <= 11 && rand() < 0.49) {
            const c = [0xff991d, 0xa682ef, 0xfff9ed, 0xf66390][kind - 8];
            for (let i = 0; i < 3; i++) {
                const a = first + i * 2.39;
                const top = v(x + 0.19 * size * cos(a), y + height * (0.63 + rand() * 0.401), z + 0.23 * size * sin(a));
                detail.rod(v(x, y, z), top, 0.004, 0x577738, 0, 0.002, 3);
                // 薰衣草沿茎分节开花，雏菊和万寿菊围绕倾斜的花托展开。
                if (kind === 9) {
                    for (let j = 0; j < 6; j++) {
                        const t = a + j * 2.4, r = 0.013 - j * 0.0014;
                        detail.ball(top.x + r * cos(t), top.y - 0.063 + j * 0.014, top.z + r * sin(t),
                            r, 0.015, r, j < 3 ? 0x795796 : c, 0, 4);
                    }
                    continue;
                }
                const petals = kind === 10 ? 11 : 8;
                const radius = size * (0.053 + 0.032 * scatter());
                const axis = v(0.76 * cos(a), 1, 0.76 * sin(a)).normalize();
                const side = v(-sin(a), 0, cos(a)), front = side.clone().cross(axis);
                for (let j = 0; j < petals; j++) {
                    const t = (j * tau) / petals;
                    const along = front.clone().multiplyScalar(cos(t)).addScaledVector(side, sin(t));
                    const edge = axis.clone().cross(along);
                    const length = radius * (0.88 + scatter() * 0.2);
                    const point = (u, w, h) => top.clone().addScaledVector(along, u * length)
                        .addScaledVector(edge, w * length).addScaledVector(axis, h * length);
                    const lift = (kind === 10 ? 0.04 : 0.38) + 0.24 * scatter();
                    const left = point(0.62, -0.224, lift), right = point(0.62, 0.224, lift);
                    detail.quad(top, left, right, top, c);
                    detail.quad(left, point(1, -0.146, lift * 0.637), point(1, 0.146, lift * 0.637), right, c);
                }
                const r = radius * 0.311;
                detail.ball(top.x, top.y, top.z, r, r * 0.82, r, 0xe6a124, 0, 5);
            }
        }
    }
    // 每片叶子都有不同的倾角和弧度，在近处也能从侧面观察。
    function rosette(b, x, y, z, size, count = 14) {
        const origin = v(x, y, z);
        if (count >= 10) {
            for (let j = 0; j < 6; j++) {
                const a = tau * rand(),
                    grass = j < 2;
                spray(
                    b,
                    origin,
                    size * (0.82 + 0.53 * rand()),
                    size * (0.56 + 0.82 * rand()),
                    a,
                    size * (0.2 + 0.56 * rand()),
                    grass ? 1 : 2,
                    grass ? 3 : 1,
                    grass ? 0xb2ce75 : green()
                );
            }
            count = 5;
        }
        for (let j = 0; j < count; j++) {
            const a = tau * rand(),
                length = size * (0.46 + 0.61 * rand());
            const w = length * (0.07 + rand() * 0.105);
            const l = length * (0.32 + rand() * 0.68);
            const h = length * (1.24 - (0.83 * l) / length) * (0.64 + rand() * 0.5);
            // 成对叶缘沿中脉展开，弧顶、下垂和扭转各不同，近看时有真实的横截面。
            const shade = green();
            const first = b.xyz.length / 3;
            const ca = cos(a),
                sa = sin(a);
            for (let i = 0; i <= 4; i++) {
                const t = i * 0.25,
                    lift = sin(t * Math.PI),
                    curve = t * (1 - t) * length;
                const lean = curve * 0.281 * sin(a * 5);
                const ht = t * h + curve * (0.876 + 0.211 * ca);
                const along = h + (1 - 2 * t) * length * (0.876 + 0.211 * ca);
                const normal = v(-along * ca, l, -along * sa).normalize();
                for (const k of [-1, 1]) {
                    const reach = lean + w * (0.018 + 0.968 * lift) * k;
                    const tip = v(
                        x + l * t * ca + reach * sa,
                        y + ht + k * w * 0.26 * lift * cos(a + t * 3),
                        z + l * t * sa - reach * ca
                    );
                    const n = normal
                        .clone()
                        .addScaledVector(v(sa, 0, -ca), k * (0.37 + t * 0.53))
                        .normalize();
                    b.point(tip, n, shade, finish.leaf, (k + 1) / 2, t);
                }
                if (i) {
                    const base = first + (i - 1) * 2;
                    b.faces.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
                }
            }
        }
    }
    function tree(b, x, y, z, h, detailed = false) {
        if (detailed) {
            const type = [2, 0, 1, 3][(treeIndex++ + seed) % 4];
            b.plantings ??= [];
            b.plantings.push([x, y, z, h, type, seed + Math.round(2323 * x - 1325 * z)]);
            return;
        }
        // 每株树单独取种，增加枝叶不会改变相邻花箱的植株。
        terraceTree(b, v(x, y, z), h, seed + Math.round(2323 * x + 1741 * y - 1325 * z));
    }
    function planter(b, x, y, z, w, length, tall = false) {
        b.slab(x, y, z, w - 0.12, 0.112, length - 0.1, 0.38, 0x283334, finish.metal);
        b.slab(x, y + 0.085, z, w - 0.029, 0.062, length - 0.017, 0.386, 0x564e48, finish.metal);
        b.slab(x, y + 0.132, z, w, 0.377, length, 0.4, 0xd2c8b7, finish.mineral, 1.043, 0, 7);
        b.slab(x, y + 0.505, z, w * 1.018, 0.022, length * 1.028, 0.397, 0x3d4140, finish.metal);
        b.slab(x, y + 0.525, z, w * 1.046, 0.062, length * 1.046, 0.406, 0xc4b69e, finish.mineral, 0.997, 0, 7);
        b.slab(x, y + 0.587, z, w * 1.041, 0.009, length * 1.041, 0.401, 0xd4c9ae, finish.mineral, 0.983, 0, 7);
        b.slab(x, y + 0.591, z, w - 0.078, 0.009, length - 0.103, 0.368, 0x433327, finish.soil);
        // 枯叶和树皮覆盖物落在土表，保留原来的植株随机序列。
        const scatter = random(seed + bedIndex * 411 + 621);
        for (let j = 0; j < w * length * 8; j++) {
            const u = (w - 0.224) * (scatter() - 0.5),
                l = (length - 0.225) * (scatter() - 0.5);
            if (
                Math.hypot(Math.max(0, Math.abs(u) - w / 2 + 0.403), Math.max(0, Math.abs(l) - length / 2 + 0.403)) >
                0.283
            )
                continue;
            const r = 0.019 + scatter() * 0.054;
            const a = scatter() * tau;
            const center = v(x + u, y + 0.605 + scatter() * 0.007, z + l);
            const p = (dl, dw, h) =>
                v(center.x + r * (dl * cos(a) - dw * sin(a)), center.y + h, center.z + r * (dl * sin(a) + dw * cos(a)));
            const tone = [0x9d8059, 0x997750, 0x74712e, 0x73685c, 0xb59f75, 0x786354][Math.floor(scatter() * 6)];
            const detail = b.detail ?? b;
            const spike = p(0.03, 0.04, 0.007 + scatter() * 0.011);
            const rim = [p(-1, 0, -0.004), p(0.11, 0.46, -0.005), p(1, 0, -0.005), p(-0.19, -0.42, -0.003)];
            for (let k = 0; k < 4; k++) detail.quad(spike, rim[k], rim[(k + 1) % 4], spike, tone);
        }
        // 一侧为主要植株，另一侧以低矮灌草铺底，每个花箱有独立的混植比例。
        const palette = [
            [0, 1, 14, 3, 2, 12],
            [9, 1, 12, 13, 10, 3],
            [11, 14, 8, 2, 3, 1],
            [13, 0, 12, 3, 2, 9],
        ][(bedIndex++ + seed) % 4];
        underplant(b.detail ?? b, x, y + 0.6, z, w, length, scatter, (bedIndex + seed) % 4);
        const rows = Math.max(2, Math.round(w / 0.438)),
            cols = Math.ceil(length / 0.521);
        for (let i = 0; i < cols; i++)
            for (let j = 0; j < rows; j++) {
                const a = x + ((j + 0.29 + 0.42 * rand() - rows * 0.5) * (w - 0.08)) / rows;
                const c = z + ((i + 0.27 + 0.46 * rand() - cols * 0.5) * (length - 0.11)) / cols;
                const central = Math.hypot(a - x, c - z);
                if (tall && central < 0.33) continue;
                const size = (0.331 + 0.28 * rand()) * (tall && central > 0.714 ? 1.13 : 1);
                const species = palette[(i * 2 + j + Math.floor(i / 2)) % palette.length];
                const margin = Math.min(w / 2 - Math.abs(x - a), length / 2 - Math.abs(z - c));
                const inset = Math.max(0, 0.43 * size - margin);
                const px = a + Math.sign(x - a) * inset * 0.71;
                const pz = c + Math.sign(z - c) * inset * 0.66;
                crop(b, px, y + 0.579, pz, size * (0.918 + scatter() * 0.182), species);
                if (rand() < 0.46) rosette(b.detail ?? b, px + 0.057, y + 0.583, pz - 0.061, size * 0.69, 7);
            }
        if (!tall) return;
        tree(b, x, y + 0.59, z, (z > -14 ? 3.67 : 3.99) + (0.32 + 0.91 * rand()), true);
        // 少量落叶聚在背风的盆脚，沿用花箱自己的随机序列，不占用导向砖。
        const side = Math.sign(axis(-z) - x);
        const tints = [0x879043, 0xa18437, 0xbe833d, 0x687432, 0x956738];
        const center = z + (scatter() - 0.5) * length * 0.64;
        const count = 4 + Math.floor(scatter() * 5);
        for (let i = 0; i < count; i++) {
            const px = x + side * (w * 0.52 + 0.09 + scatter() ** 2 * 0.61);
            const pz = i < 3 ? center + 0.28 * (scatter() - 0.5) : z + length * (scatter() - 0.5);
            const l = 0.076 + 0.081 * scatter();
            const tone = tints[Math.floor(scatter() * tints.length)];
            leaflet(b, v(px, y + 0.002, pz), scatter() * tau, l, l * 0.217,
                0.009 * scatter(), l * 0.097, tone, 0.16 * scatter() - 0.08);
        }
    }
    function vine(b, x, y, z, length, root, rail) {
        const shade = green();
        const a = rand() * tau;
        let previous = root;
        if (rail) {
            // 花池在玻璃内侧。茎先攀过扶手，搭在圆管顶端，再沿外侧下垂。
            const peak = rail.clone().add(v(0, 0.087, 0));
            const inward = root.clone().sub(rail).setY(0).normalize();
            const inner = peak.clone().addScaledVector(inward, 0.146).add(v(0, -0.035, 0));
            const outer = peak.clone().addScaledVector(inward, -0.174).add(v(0, -0.047, 0));
            const end = v(x, y, z);
            const nodes = [root.clone().lerp(inner, 0.54), inner, peak, outer,
                outer.clone().lerp(end, 0.36), outer.clone().lerp(end, 0.71)];
            for (const [i, p] of nodes.entries()) {
                b.rod(previous, p, 0.009, 0x43522a, finish.stem, 0.008, 3);
                previous = p;
                for (const side of [-1, 1]) {
                    const angle = a + i * 2.19 + side * 1.42;
                    spray(b, p, 0.278 + 0.091 * sin(angle), i < 2 ? 0.223 : -0.368, angle, 0.12, 1, 0, shade);
                }
            }
        }
        for (let j = 0; j < length * 7; j++) {
            const h = j / 7, t = h / length;
            const r = (0.158 - 0.092 * t) * (1 + 0.173 * sin(2.31 * j + a));
            const sway = Math.min(1, h * 2.6);
            const drift = t * (0.23 * sin(a) + 0.094 * sin(2.64 * h + a));
            const p = v(x + drift + 0.086 * sway * sin(h * 3 + a), y - h, z + 0.099 * sway * cos(4 * h + a));
            if (previous) b.rod(previous, p, 0.007 - t * 0.003, 0x43522a, finish.stem, 0.006 - t * 0.003, 3);
            previous = p;
            // 沿节间螺旋错开，两侧短枝自重下垂，末端只留窄小的新梢。
            for (let k = 0; k < 3; k++) {
                const angle = a + j * 2.4 + k * 2.094 + rand() * 0.4;
                const drop = r * (2.52 + 0.9 * sin(angle + h));
                spray(b, p, r * (k ? 2.43 : 3.01), -drop, angle, r * (k ? 1.26 : 0.37),
                    1, 0, rand() > 0.45 ? green() : shade);
            }
        }
    }
    return {tree, rosette, planter, vine, crop};
}
