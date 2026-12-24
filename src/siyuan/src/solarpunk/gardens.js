import {random, tau} from "../forest/math.js";
import {terraceTree, leaflet} from "./trees.js";
import {finish, v} from "./geometry.js";

const {sin, cos} = Math;
const leaves = [0x458244, 0x6d9e37, 0x94bc38, 0x23604a, 0x569944, 0xb6d74a, 0x3c7852];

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
    function crop(b, x, y, z, size, kind) {
        const first = rand() * tau;
        const u = (kind % 4) * 0.25,
            t = (3 - Math.floor(kind / 4)) * 0.25;
        const tint = [0xfff6cb, 0xe1ecda, 0xf6f6fa, 0xdef4e5][Math.floor(rand() * 4)];
        const stalk = kind === 3 || kind === 9 || kind === 12;
        const tall = kind === 4 || stalk;
        const squat = [5, 6, 7, 13].includes(kind);
        const breadth = size * (stalk ? 0.8 : squat ? 1.26 : 1.03);
        const height = size * (tall ? 1.19 : squat ? 0.735 : 1) * (0.89 + 0.198 * rand());
        const planes = stalk ? 3 : 2;
        for (let n = 0; n < planes; n++) {
            const a = first + n * ((tau * 0.5) / planes) + 0.095 * rand(),
                reach = breadth * (0.9 + rand() * 0.18);
            const dir = v(cos(a), 0, sin(a)),
                out = v(-sin(a), 0, cos(a));
            const q = (i, k) => {
                const h = k * 0.5,
                    r = (i * 0.5 - 0.5) * reach * (k === 0 ? 0.293 : 1);
                const turn = h * h * 0.179 - 0.08 * h + (k === 0 ? 0.013 : 0.146) * (i - 1) ** 2;
                return v(x, y + h * height - 0.048 * size, z)
                    .addScaledVector(dir, r)
                    .addScaledVector(out, turn * size);
            };
            const reverse = rand() < 0.5;
            const tx = (i) => u + 0.003 + (reverse ? 2 - i : i) * 0.122;
            for (let i = 0; i < 2; i++)
                for (let j = 0; j < 2; j++) {
                    b.quad(
                        q(i, j),
                        q(i + 1, j),
                        q(i + 1, j + 1),
                        q(i, j + 1),
                        tint,
                        finish.crop,
                        tx(i),
                        t + 0.003 + j * 0.122,
                        tx(i + 1),
                        t + 0.003 + (j + 1) * 0.122
                    );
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
                for (let j = 0; j < 5; j++) {
                    const t = (j * tau) / 5;
                    detail.ball(
                        top.x + 0.019 * cos(t),
                        top.y + 0.003 * sin(t),
                        top.z + 0.019 * sin(t),
                        0.017,
                        0.009,
                        0.017,
                        c,
                        0,
                        4
                    );
                }
                detail.ball(top.x, top.y + 0.007, top.z, 0.011, 0.007, 0.011, 0xe6b72a, 0, 5);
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
        const root = v(x, y, z),
            fork = v(x + h * (rand() - 0.5) * 0.089, y + h * 0.43, z);
        const offset = rand() * tau,
            width = (0.63 + rand() * 0.55) * h;
        if (Math.hypot(x - 2.5, y - 1.6, Math.max(0, z, -z - 93)) < 35 ||
            (offset > 1.44 && y < 43 && Math.abs(x) < 66 && z > -168)) {
            const type = Math.floor(rand() * 4);
            terraceTree(b, root, fork, h, type, Math.round(offset * 10235));
            return;
        }
        b.rod(root, fork, 0.034 * h, 0x705036, finish.timber, 0.019 * h, 6);
        for (let k = 0; k < 3; k++)
            spray(b, root, width, h * (1 + rand() * 0.213), offset + k * 1.047, 0.073, 0, 1, green());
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
        if (tall) tree(b, x, y + 0.59, z, (z > -14 ? 3.67 : 3.99) + (0.32 + 0.91 * rand()), true);
    }
    function vine(b, x, y, z, length) {
        const shade = green();
        const a = rand() * tau;
        for (let j = 0; j < length * 7; j++) {
            const h = j / 7,
                r = 0.16 * (1 - (0.62 * h) / length);
            const p = v(x + 0.088 * sin(h * 3 + a), y - h, z + 0.06 * cos(4 * h));
            if (j > 0)
                b.rod(
                    p,
                    v(x + 0.088 * sin((h - 1 / 7) * 3 + a), y - h + 1 / 7, z + 0.06 * cos(4 * h)),
                    0.018,
                    0x396738,
                    0,
                    0.018,
                    3
                );
            for (let k = 0; k < 3; k++)
                spray(b, p, r * 3.9, -r * 3.1, k + rand() * 0.42, r * 1.8, 1, 0, rand() > 0.45 ? green() : shade);
        }
    }
    return {tree, rosette, planter, vine, crop};
}
