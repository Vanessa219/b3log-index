import {CatmullRomCurve3, MathUtils} from "three";
import {tau, random} from "../forest/math.js";
import {railX} from "./route.js";
import {Block, finish, v} from "./geometry.js";
import {Indices} from "../vertices.js";

const {sin, cos} = Math;
const trunks = [0xb5a596, 0xc2b7a2, 0xb4a69e, 0x948372];
const foliage = [0x536d70, 0x708a81, 0x91a591];
const shoots = [
    [0x374f2d, 0x496433, 0x537438, 0x72903e, 0x8f9d4c],
    [0x294d3f, 0x3c6252, 0x52734a, 0x6c844e, 0x91a863],
    [0x2e4a2c, 0x375936, 0x456834, 0x58823e, 0x7d9a4b],
    [0x334824, 0x42602f, 0x647936, 0x758f42, 0x92a44d],
];

// 对生小叶从叶柄展开。两条半叶带共用中脉，叶尖可以越过盆沿向下卷。
export function leaflet(b, p, angle, length, width, rise, arch, shade, twist = 0) {
    const front = v(cos(angle), 0, sin(angle));
    const across = v(-sin(angle), 0, cos(angle));
    const first = b.count;
    for (let j = 0; j <= 4; j++) {
        const t = j * 0.25;
        const along = 4 * t * (1 - t);
        const span = width * (0.016 + Math.pow(sin(t * Math.PI), 0.7) * (1.29 - 0.63 * t));
        const mid = p.clone().addScaledVector(front, t * length);
        mid.y += t * rise + along * arch;
        for (const side of [-1, 0, 1]) {
            const q = mid.clone().addScaledVector(across, span * (side + 0.185 * t));
            const tilt = 0.12 + twist * (1.43 * t - 0.35);
            q.y -= span * (0.37 * side * side + tilt * side);
            const grade = (rise + 4 * arch * (1 - 2 * t)) / length;
            const normal = v(0, 1, 0)
                .addScaledVector(front, -grade)
                .addScaledVector(across, 0.47 * side + tilt)
                .normalize();
            b.point(q, normal, shade, finish.leaf, 0.5 + 0.5 * side, t);
            if (j && side !== -1) {
                const i = first + 3 * j + side + 1;
                b.faces.push(i - 4, i - 1, i, i - 4, i, i - 3);
            }
        }
    }
}

// 沿枝条弧线传递截面方向。树皮按实际长度铺开，根颈和节瘤改变外轮廓而不拉伸纹理。
function limb(b, curve, radius, sides, pieces, color, seed) {
    const frames = [];
    let across = v(0.99, 0, 0.129);
    const length = curve.getLength();
    for (let i = 0; i <= pieces; i++) {
        const t = i / pieces,
            center = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const up = tan.clone().cross(across).normalize();
        across = up.clone().cross(tan).normalize();
        frames.push({center, across, up, r: radius(t), t});
    }
    const start = b.uv.length;
    b.loft(
        pieces + 1,
        sides,
        (i, j) => {
            const {center, across, up, r, t} = frames[i];
            const a = (j * tau) / sides;
            const grooves =
                0.091 * cos(a * 5 + seed + t * 1.37) + 0.047 * sin(11 * a + t * 3.17) +
                0.026 * cos(23 * a - t * 2.4) + 0.044 * sin(8 * t + seed) * cos(3 * a - t * 1.91);
            const w = r * (1 + grooves);
            return center
                .clone()
                .addScaledVector(across, w * cos(a))
                .addScaledVector(up, w * sin(a));
        },
        () => [color, finish.bark],
        (i) => seed + (i * length) / pieces
    );
    const {uv} = b;
    for (let i = start; i < uv.length; i += 2) uv[i] += seed;
}

// 对准图集里各树种的枝柄。沿主枝错开小片枝叶，给树冠内部和花箱底部补上暗部。
function spray(b, base, dir, size, spin, kind, tint, rand) {
    const shape = [0.428, 0.494, 0.476, 0.495][kind];
    const side = v(dir.z, 0, -dir.x).normalize().applyAxisAngle(dir, spin);
    const normal = dir.clone().cross(side);
    const width = size * (0.82 + 0.51 * rand());
    const lean = (rand() - 0.5) * 0.45;
    const bend = kind === 1 ? 0.32 : 0.149;
    const at = (i, t) => {
        const x = i - shape;
        const p = base
            .clone()
            .addScaledVector(side, x * width)
            .addScaledVector(dir, t * size)
            .addScaledVector(normal, size * (0.32 * x * x + lean * t));
        p.y -= size * bend * (t + 0.78 * x * x);
        return p;
    };
    const u = (kind % 2) * 0.5 + 0.003,
        w = (kind < 2 ? 0.5 : 0) + 0.003;
    b.quad(at(0, 0), at(1, 0), at(1, 1), at(0, 1), tint, finish.bough, u, w, u + 0.494, w + 0.494);
}

// 同侧相邻楼层的绿化单独合批。主楼可见时，背后的楼顶或镜头下方的花箱仍能独立裁剪。
export function grove(b, p) {
    const key = Math.floor(p.x / 12) + "/" + Math.floor(p.y / 11) + "/" + Math.floor(p.z / 12);
    const sections = b.groves ??= new Map();
    if (!sections.has(key)) sections.set(key, new Block());
    return sections.get(key);
}

// 中距离的窗台和露台也用逐片的叶子。每片叶沿中脉折起，两侧法线不同，逆光时保留叶间缝隙。
export function frond(b, root, tip, size, kind, rand, count = 9, colors = palette[kind], simple = false) {
    const spin = tau * rand();
    const width = [0.398, 0.174, 0.319, 0.463][kind];
    b.rod(root, tip, size * 0.058, 0x64552f, finish.stem, size * 0.019, simple ? 3 : 4);
    for (let i = 0; i < count; i++) {
        const t = (1 + i) / count;
        const a = spin + i * 2.39996 + 0.449 * rand();
        const p = root.clone().lerp(tip, t);
        const len = size * (0.893 + 0.44 * rand() - 0.25 * t);
        const slope = (kind === 1 ? -0.95 : -0.622) + 1.168 * rand() + 0.637 * t;
        const tipLeaf = p.clone().add(v(len * cos(a), slope * len, len * sin(a)));
        const lateral = v(-sin(a) * width * len, (rand() - 0.5) * 0.27 * len, cos(a) * width * len);
        const hue = colors[Math.min(4, Math.floor(2.05 * t + rand() * 2.667))];
        const normal = v(-cos(a) * slope, 1, -sin(a) * slope).normalize();
        const k = b.count;
        b.point(p, normal, hue, finish.canopyLeaf, 0.5, 0);
        // 远处保留每片叶的尖端和拱度，叶缘只取最宽的两个点。
        if (simple) {
            const mid = p.clone().lerp(tipLeaf, 0.44);
            mid.y += len * 0.137;
            b.point(mid.clone().sub(lateral), normal, hue, finish.canopyLeaf, 0, 0.44);
            b.point(mid.add(lateral), normal, hue, finish.canopyLeaf, 1, 0.44);
            b.point(tipLeaf, normal, hue, finish.canopyLeaf, 0.5, 1);
            b.faces.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
            continue;
        }
        for (const t of [0.308, 0.687]) {
            const fold = p.clone().lerp(tipLeaf, t);
            fold.y += len * (t < 0.4 ? 0.159 : 0.126);
            const span = t < 0.4 ? 0.91 : 0.857;
            for (const side of [-1, 0, 1]) {
                const edge = fold.clone().addScaledVector(lateral, side * span + t * 0.221);
                edge.y -= Math.abs(side) * len * 0.081;
                const n = normal.clone().addScaledVector(lateral, side * 0.49 / (width * len));
                n.x += (t - 0.46) * cos(a);
                n.z += (t - 0.46) * sin(a);
                b.point(edge, n.normalize(), hue, finish.canopyLeaf, (side + 1) / 2, t);
            }
        }
        b.point(tipLeaf, normal, hue, finish.canopyLeaf, 0.5, 1);
        for (const u of [1, 2]) {
            const j = k + u;
            b.faces.push(k, j + 1, j, j, j + 1, j + 3, j + 3, j + 1, j + 4, j + 3, j + 4, k + 7);
        }
    }
}

function balconyTree(b, root, fork, h, kind, rand) {
    const phase = tau * rand();
    const count = 13;
    const wing = [0.236, 0.245, 0.288, 0.201][kind] * h;
    const axis = new CatmullRomCurve3([
        root, root.clone().add(v(0.031 * h * cos(phase), 0.21 * h, 0.034 * h * sin(phase))),
        fork, fork.clone().add(v(-0.029 * h * cos(phase), 0.161 * h, -0.049 * h * sin(phase))),
        fork.clone().add(v(0.071 * h * cos(phase), 0.379 * h, 0.061 * h * sin(phase))),
    ]);
    const bark = trunks[kind];
    limb(b, axis, (t) => h * (0.029 - 0.024 * t + 0.013 * Math.exp(-t * 26)), 9, 12, bark, phase);
    for (let j = 0; j < count; j++) {
        const a = phase + j * 2.4 + rand() * 0.412;
        const f = j / (count - 1);
        const dy = h * (0.108 + 0.082 * rand() + 0.285 * f);
        const d = wing * (0.625 + rand() * 0.56) * (1 - 0.684 * f * f);
        const origin = axis.getPointAt(0.327 + 0.507 * f + 0.067 * rand());
        const end = fork.clone().add(v(d * cos(a), dy, d * sin(a)));
        const bend = origin.clone().lerp(end, 0.523);
        bend.y += (rand() - 0.68) * 0.105 * h;
        bend.x += 0.035 * h * sin(a);
        const curve = new CatmullRomCurve3([origin, bend, end]);
        limb(b, curve, (t) => h * (0.012 - 0.0098 * t) * (1 - 0.394 * f), 5, 4, bark, a);
        for (let k = 0; k < 7; k++) {
            const rotation = a + 2.46 * k;
            const length = h * (0.069 + 0.108 * rand());
            const base = curve.getPointAt(0.561 + 0.439 * rand());
            const rise = (kind === 1 ? -0.077 : -0.009) + 0.197 * rand();
            const tip = base.clone().add(v(length * cos(rotation), h * rise, length * sin(rotation)));
            frond(b, base, tip, h * 0.052, kind, rand, 14);
        }
    }
}

// 露台与车库屋顶共用偏冠树形。主枝沿弯曲的树干分层生长，内层叶簇衬出透光的细梢。
function gardenTree(b, root, h, width, kind, rand, {branches, tips, leaves, folded = false, scale = 1}) {
    const sides = folded ? 4 : 3;
    const clusterSize = h * (folded ? scale : 0.64);
    const leafSize = h * (folded ? scale : 1.27);
    const phase = tau * rand();
    const offset = (p, angle, span, rise) => p.clone().add(v(cos(angle) * span * h, rise * h, sin(angle) * span * h));
    const trunk = new CatmullRomCurve3([
        root, offset(root, phase, 0.034, 0.24), offset(root, phase + 0.67, 0.079, 0.49),
        offset(root, phase - 0.22, 0.117, 0.81),
    ]);
    limb(b, trunk, t => h * (0.026 - 0.022 * t), 6, 7, trunks[kind], phase);
    // 行道树把第一处分杈抬到行人和骑车者上方，保留冠层的自然外轮廓。
    const lowest = root.y < -28 ? Math.min(0.7, 2.34 / (h * 0.81)) : 0.24;
    for (let j = 0; j < branches; j++) {
        const t = j / (branches - 1);
        const a = phase + j * 2.4 + 0.64 * rand();
        const base = trunk.getPointAt(lowest + (0.92 - lowest) * t);
        const span = width * (0.43 + rand() * 0.37) * (1 - 0.81 * t * t);
        const rise = (0.245 + 0.128 * rand()) * (1 - 0.65 * t);
        const elbow = offset(base, a - 0.31, span * 0.46, rise * 0.58);
        const end = offset(base, a, span, rise);
        b.rod(base, elbow, h * 0.011, 0x605343, finish.stem, h * 0.007, sides);
        b.rod(elbow, end, h * 0.007, 0x605343, finish.stem, h * 0.002, sides);
        // 枝心用小片枝叶压暗，伸向天空的梢头逐片展开，避免剪影出现整块贴图的边缘。
        for (let k = 0; k < 4 + tips; k++) {
            const angle = a + k * 2.4 + rand();
            const p = elbow.clone().lerp(end, k / (3 + tips));
            if (k < 4) {
                const dir = v(cos(angle), 0.19 + rand(), sin(angle)).normalize();
                spray(b, p, dir, clusterSize * (0.153 + rand() * 0.091), angle, kind, foliage[k % 3], rand);
            } else {
                const tip = offset(p, angle, 0.071 + rand() * 0.119, rand() * 0.184 - (kind === 1 ? 0.092 : 0.051));
                frond(b, p, tip, leafSize * (0.039 + rand() * 0.024), kind, rand, leaves, shoots[kind], !folded);
            }
        }
    }
}

// 按离步道最近的距离建模。远楼也保留分枝和单叶，行走时不会切换树形。
export function terraceTree(b, root, h, seed) {
    const rand = random(seed);
    const kind = Math.floor(rand() * 4);
    const fork = root.clone().add(v(h * (rand() - 0.5) * 0.089, h * 0.43, 0));
    const distance = Math.hypot(fork.x - 2.5, fork.y - 1.6, Math.max(0, fork.z, -fork.z - 93));
    const block = distance < 35 ? grove(b, fork) : b;
    // 花箱边沿留一圈错落的低矮地被，遮住土面与根颈的交界。
    const cover = random(seed + 173);
    for (let j = 0; j < 9; j++) {
        const a = j * 2.4 + cover();
        const p = root.clone().add(v(0.198 * cos(a), 0.044, 0.198 * sin(a)));
        const dir = v(cos(a), 0.54 + cover(), sin(a)).normalize();
        spray(block, p, dir, 0.315 + 0.274 * cover(), a, j % 3, foliage[j % 3], cover);
    }
    if (distance < 19) return balconyTree(block, root, fork, h, kind, rand);
    const width = [0.44, 0.39, 0.48, 0.47][kind] + 0.123 * rand();
    // 仰视和俯视会缩短树冠的投影。限制大树的细节预算，避免桥下整条街都生成密集的叶梢。
    const range = Math.hypot(distance, 1.8 * (fork.y - 1.6)) / Math.min(h, 3.2);
    const crown = range < 19.5 ? {branches: 13, tips: 4, leaves: 7} :
        range < 32 ? {branches: 9, tips: 3, leaves: 6} : {branches: 7, tips: 1, leaves: 5};
    gardenTree(block, root, h, width, kind, rand, crown);
}

// 弧形露台的树冠和车库屋顶一样保留折叠叶缘。树丛之间用不等高的地被衔接。
export function gardenRow(b, at, trees, seed) {
    const rand = random(seed), fill = random(seed + 417);
    for (let j = 0; j < 32; j++) {
        const p = at((j + rand()) / 32, 0.08 + rand() * 0.84);
        // 低灌木成团长在树干之间，留出几段能看见土面和根颈的空隙。
        const size = 0.322 + rand() * 0.34 + 0.118 * sin(j * 0.812 + seed);
        for (let k = 0; k < 4; k++) {
            const a = k * 2.4 + rand();
            const dir = v(cos(a), 0.72 + rand(), sin(a)).normalize();
            spray(b, p, dir, size, a, j % 3, foliage[k % 3], rand);
            if (k < 2) {
                const tip = p.clone().addScaledVector(dir, size * (0.74 + fill() * 0.53));
                frond(b, p, tip, size * 0.262, j % 3, fill, 7, shoots[j % 3], true);
            }
        }
    }
    for (const [along, across, height, width, kind] of trees) {
        const crown = height > 2.2
            ? {branches: 13, tips: 4, leaves: 9, folded: true, scale: 0.78}
            : {branches: 10, tips: 4, leaves: 8, folded: true, scale: 0.74};
        gardenTree(b, at(along, across), height, width, kind, rand, crown);
    }
}

// 车库上盖从远处逆光观看。沿花池前后错开树丛，低灌木衔接树根和屋檐。
export function roofGarden(b, x, y, z) {
    const rand = random(1741);
    const bed = y + 0.19;
    b.slab(x, y - 0.02, z, 12.08, 0.24, 4.49, 0.52, 0x556462, finish.metal);
    b.slab(x, bed, z, 11.84, 0.053, 4.25, 0.43, 0x413e32, finish.soil);
    for (let i = 0; i < 48; i++) {
        const u = (rand() - 0.5) * 11.34;
        const p = v(x + u, bed, z + 1.17 + 0.74 * rand());
        const size = 0.46 + 0.34 * rand() + 0.21 * sin(u * 2.2);
        for (let k = 0; k < 5; k++) {
            const a = k * 2.4 + rand();
            spray(b, p, v(cos(a), 0.58 + rand(), sin(a)).normalize(), size, a, i % 3, foliage[k % 3], rand);
        }
    }
    // 偏冠小乔木与高树分成三组，逆光的冠缘保留叶片的折面。
    const crown = {branches: 13, tips: 4, leaves: 9, folded: true};
    for (const [dx, dz, h, width, kind] of [
        [-5.14, 0.31, 2.22, 0.47, 2], [-4.16, -1.18, 3.49, 0.42, 0],
        [-2.57, 0.91, 1.75, 0.59, 1], [-1.08, -0.51, 2.45, 0.57, 2],
        [0.38, -1.41, 3.82, 0.35, 1], [1.98, 0.64, 2.84, 0.57, 2],
        [4.14, -0.93, 2.92, 0.44, 0], [5.13, 0.88, 1.67, 0.49, 2],
    ]) {
        gardenTree(b, v(x + dx, bed, z + dz), h, width, kind, rand, crown);
    }
}

// 近路树冠直接长出单叶。曲线左、右两边独立起伏，中央折痕比叶缘高，叶尖和叶柄收窄。
const profiles = [
    [0, 0.91, 0.986, 0.687, 0.296, 0],
    [0, 0.77, 1, 0.866, 0.429, 0],
    [0, 0.693, 0.974, 0.932, 0.529, 0],
    [0, 0.764, 0.635, 1, 0.614, 0.747, 0.27, 0],
];
const palette = [
    [0x4c7030, 0x708f33, 0x8ca53a, 0xaabb39, 0xbcc964],
    [0x355942, 0x426f53, 0x618956, 0x719751, 0xa8b75d],
    [0x2b571e, 0x38692f, 0x53803c, 0x7b9e44, 0x95af56],
    [0x747423, 0x89922a, 0xb2a338, 0xb9a535, 0xe5bc46],
];
const types = [
    // 叶长、半宽、拱高、下垂量、每梢叶数、叶柄长。
    [0.109, 0.391, 0.151, 0.173, 7, 0.021],
    [0.164, 0.122, 0.166, 0.604, 10, 0.013],
    [0.119, 0.245, 0.157, 0.144, 8, 0.016],
    [0.117, 0.386, 0.121, 0.112, 7, 0.025],
];

function leaf(b, p, a, size, slope, kind, color, rand) {
    const [, width, arch, , , petiole] = types[kind];
    const l = size / Math.sqrt(1 + slope * slope);
    const x = cos(a) * l, z = sin(a) * l;
    const neck = petiole / l;
    const root = v(p.x + x * neck, p.y + petiole * (slope + 0.529), p.z + z * neck);
    b.rod(p, root, 0.00164, kind === 3 ? 0x8e5323 : 0x817537, finish.stem, 0.00084, 3);
    const rim = profiles[kind];
    const roll = (rand() - 0.5) * 1.856, curl = (rand() - 0.47) * 1.364;
    const skew = (rand() - 0.483) * 0.186;
    const rise = arch * (0.7 + rand() * 0.689);
    const cup = 0.19 + rand() * 0.327;
    const first = b.count;
    const across = v(-sin(a), 0, cos(a));
    const along = v(), edge = v(), normal = v(), q = v(), n = v();
    for (let j = 0; j < rim.length; j++) {
        const t = j / (rim.length - 1), tilt = roll + curl * t;
        const span = size * width * rim[j];
        along.set(x, l * slope + 4 * size * rise * (1 - 2 * t), z).normalize();
        edge.copy(across).applyAxisAngle(along, tilt);
        normal.crossVectors(edge, along).normalize();
        const offset = skew * size * t * t;
        // 叶柄和叶尖各收束到一个顶点，叶身仍分两侧起伏。
        const sides = span ? 1 : 0;
        for (let k = -sides; k <= sides; k++) {
            const side = span * k * (1 + k * 0.117 * sin(t * 7.424 + a));
            q.set(root.x + x * t, root.y + t * slope * l + size * rise * 4 * t * (1 - t), root.z + z * t);
            q.addScaledVector(edge, side + offset).addScaledVector(normal, -cup * Math.abs(side));
            n.copy(normal).addScaledVector(edge, k * cup).normalize();
            b.point(q, n, color, finish.canopyLeaf, 0.5 + k * 0.5, t);
        }
        if (!j) continue;
        if (j === 1) {
            b.faces.push(first, first + 1, first + 2, first, first + 2, first + 3);
        } else if (!sides) {
            const tip = b.count - 1;
            b.faces.push(tip - 3, tip, tip - 2, tip - 2, tip, tip - 1);
        } else {
            const i = b.count - 6;
            b.faces.push(i, i + 3, i + 4, i, i + 4, i + 1, i + 1, i + 4, i + 5, i + 1, i + 5, i + 2);
        }
    }
    // 远处仍保留每一片叶子，用叶根、两道叶缘和叶尖的原始顶点，风摆和颜色保持一致。
    const a0 = first + 1, a1 = first + 4;
    const b0 = b.count - 7, b1 = b.count - 4;
    b.crown.push(first, a0, a0 + 2, a0, a1, a0 + 2, a0 + 2, a1, a1 + 2);
    if (a1 !== b0) b.crown.push(a1, b0, a1 + 2, a1 + 2, b0, b0 + 2);
    b.crown.push(b0, b1, b0 + 2, b0 + 2, b1, b1 + 2, b1, b.count - 1, b1 + 2);
}

// 一根枝轴上分出几根互相错开的细梢。先指定整枝的年龄，再让新叶朝外、老叶朝下。
function shoot(b, base, angle, length, rise, kind, age, rand) {
    const [size, , , droop, count] = types[kind];
    const phase = rand() * tau;
    const n = count + Math.floor(5 * rand()) - 2;
    const curve = 0.38 * (rand() - 0.5);
    const hue = 1.028 * age + 1.641 * rand();
    let prev = base;
    for (let i = 1; i <= n; i++) {
        const t = i / n;
        const a = angle + curve * t;
        const delta = length * t;
        const p = v(base.x + delta * cos(a), base.y + t * rise - delta * droop * t, base.z + delta * sin(a));
        b.rod(prev, p, 0.00371 - 0.00261 * t, 0x705631, finish.stem, 0.00339 - 0.00259 * t, 4);
        const spread = 0.91 + 0.594 * rand() - 0.271 * t;
        const turn = a + ((i + (phase > 3 ? 1 : 0)) % 2 ? -spread : spread) + 0.295 * cos(phase + 2.18 * i);
        const len = size * (0.653 + 0.648 * rand()) * (1.144 - 0.287 * t);
        const slope = 0.181 * sin(phase + i * 2.399) + 1.199 * rand() - 0.484 - droop + 0.318 * rise / length;
        const shade = Math.min(4, Math.floor(hue + 1.41 * t + rand() * 1.446));
        leaf(b, p, turn, len, slope, kind, palette[kind][shade], rand);
        prev = p;
    }
}

function sprayOfLeaves(b, origin, direction, length, kind, vigor, rand) {
    const angle = Math.atan2(direction.z, direction.x);
    const curl = rand() - 0.5;
    const tilt = length * (0.033 + 0.151 * rand());
    const point = t => {
        const p = origin.clone().addScaledVector(direction, length * t);
        p.x += length * 0.275 * curl * sin(2.45 * t);
        p.y += tilt * t * (1.55 - t);
        return p;
    };
    let prev = origin;
    const split = rand() < 0.391 ? 2 : 3;
    for (let i = 0; i < split; i++) {
        const t = 0.084 + i * 0.608 / (split - 1) + 0.053 * rand();
        const p = point(t);
        const side = i % 2 ? 1 : -1;
        const theta = i === split - 1 ? angle + curl * 0.291 : angle + side * (0.589 + rand() * 1.371);
        const size = length * (0.365 + 0.264 * rand());
        const climb = (direction.y + rand() * 0.746 - 0.369) * size;
        b.rod(prev, p, 0.0061 - t * 0.0038, 0x795e42, finish.stem, 0.0054 - t * 0.0037, 5);
        shoot(b, p, theta, size, climb, kind, vigor, rand);
        prev = p;
    }
    b.cuts.push(b.faces.length, b.crown.length);
}

export function avenueTree(x, y, z, height, kind, seed) {
    const b = new Block();
    b.crown = new Indices();
    b.cuts = [0, 0];
    const tips = random(seed + 571), buds = random(seed + 912);
    const rand = random(seed),
        around = rand() * tau,
        root = v(x, y - 0.055, z);
    const slender = kind === 1,
        open = kind === 3;
    const r = height * (slender ? 0.019 : open ? 0.026 : 0.023);
    const reach = height * (slender ? 0.298 : open ? 0.33 : 0.263);
    const wood = trunks[kind];
    const tube = (points, width, sides, pieces) => {
        const line = new CatmullRomCurve3(points);
        const first = b.faces.length;
        limb(b, line, width, sides, pieces, wood, rand() * 10);
        b.crown.append(b.faces, first);
        return line;
    };
    const turn = (p, a, l, dy) => p.clone().add(v(cos(a) * l, dy, sin(a) * l));
    const axis = tube(
        [
            root,
            turn(root, around, r * 0.16, 0.29),
            turn(root, around + 0.52, r * 0.53, height * 0.227),
            turn(root, around - 0.29, r * 1.38, height * 0.441),
            turn(root, around + 0.46, r * 0.78, height * 0.631),
            turn(root, around + 1.19, r * 2.38, height * 0.822),
        ],
        (t) => r * (1 - 0.73 * t + 0.67 * Math.exp(-t * 23) + 0.067 * sin(18 * t + around)),
        36,
        33
    );
    // 盘根从树干渐变到泥土，冠下细枝的高度与主干上的生长点一一对应。
    for (let i = 0; i < 6; i++) {
        const a = around + (i * tau) / 6 + rand() * 0.4;
        tube(
            [
                turn(root, a, r * 0.48, 0.29),
                turn(root, a, 1.26 * r, 0.127),
                turn(root, a, r * 2.23, 0.061),
                turn(root, a, r * 3.71, -0.023),
            ],
            (t) => r * (0.498 - 0.409 * t),
            7,
            6
        );
    }
    const n = slender ? 10 : 9;
    for (let i = 0; i < n; i++) {
        const t = (i + 0.2 * rand()) / n;
        const a = around + 2.39996 * i + (rand() - 0.5) * 0.48;
        const base = axis.getPointAt((open ? 0.257 : 0.329) + t * 0.65);
        const extent = reach * (0.74 + 0.34 * rand()) * (1 - 0.555 * t * t);
        const rise = height * (0.38 - 0.225 * t) * (0.77 + 0.33 * rand());
        const start = turn(base, a, extent * 0.249, rise * 0.373);
        const center = turn(base, a + 0.182 * sin(i), extent * 0.58, rise * 0.653);
        const end = turn(base, a, extent, rise);
        const branch = tube([base, start, center, end], (q) => r * (0.499 - 0.382 * q) * (1 - 0.39 * t), 13, 10);
        // 小枝在不同高度分出，最后三簇的朝向分别顺着、斜出和背向树冠。
        for (let j = 0; j < 6; j++) {
            const s = 0.208 + j * 0.148 + rand() * 0.043;
            const stem = branch.getPointAt(s);
            const theta = a + (j % 2 ? 1 : -1) * (0.38 + rand() * 1.26);
            const h = height * (0.037 + 0.085 * rand());
            const twig = turn(stem, theta, extent * (0.148 + 0.249 * rand()), h);
            const elbow = turn(stem, theta + 0.21, extent * 0.154, h * 0.43);
            tube([stem, elbow, twig], (q) => r * (0.143 - 0.108 * q), 5, 3);
            for (let k = 0; k < 3; k++) {
                const angle = theta + (k - 1) * 1.52 + (rand() - 0.5) * 0.7;
                const d = v(cos(angle), 0.269 + rand() * 1.36 - (slender ? 0.511 : 0), sin(angle)).normalize();
                const leafSize = (0.386 + 0.273 * rand()) * (slender ? 1.1 : 1);
                sprayOfLeaves(b, k === 1 ? elbow : twig, d, leafSize, kind, 0.46 * t + 0.104 * j, buds);
            }
            // 冠缘伸出稀疏的新梢，先见细小叶片，后面才是较密的叶簇。
            if (i < 7 && j % 2 === 1) {
                let p = twig;
                for (let k = 0; k < 5; k++) {
                    const q = turn(p, theta + tips() * 0.51, 0.059 + 0.022 * tips(), 0.022 - 0.012 * k + 0.04 * tips());
                    b.rod(p, q, 0.004 - 0.0006 * k, 0x73663a, finish.stem, 0.003 - 0.0005 * k, 3);
                    const l = (0.062 + 0.082 * tips()) * (1 - 0.078 * k);
                    leaf(b, q, theta + (k % 2 ? 1 : -1) * (0.65 + 0.75 * tips()), l,
                        0.54 * tips() - 0.36, kind, palette[kind][k], tips);
                    p = q;
                }
            }
            if (j % 2 === 0) {
                const dir = v(cos(theta), -0.29 + rand() * 0.58, sin(theta)).normalize();
                sprayOfLeaves(b, stem, dir, 0.295 + 0.267 * rand(), kind, t, buds);
            }
        }
    }
    // 靠车道和屋面的树冠偏向通道生长，给行车限界和玻璃顶留出余量。
    const limit = (a, max, soft) => (a < max - soft ? a : max - soft * Math.exp(-(a - max + soft) / soft));
    const {xyz} = b;
    for (let i = 0; i < xyz.length; i += 3) {
        if (z > -14) {
            const px = (xyz[i] = limit(xyz[i], 4.14, 0.63));
            const ceiling = 3.3 + 2.52 * Math.sqrt(Math.max(0, 1 - ((px + 1.6) / 6.4) ** 2));
            xyz[i + 1] = limit(xyz[i + 1], ceiling - 0.268, 0.69);
        } else if (z === -74 && x < 2 && xyz[i + 1] < 4.165) {
            const height = xyz[i + 1];
            xyz[i] = limit(xyz[i], 2.212 + Math.max(0, height - 3.44) * 0.96, 0.417);
        } else if (x < 0 && z > -31) {
            const boundary = railX(-xyz[i + 2]) + 1.89;
            xyz[i] = -limit(-xyz[i], -boundary, 0.411);
        }
    }
    // 两套索引按相同的枝簇顺序首尾相接，记录每簇在两边的结束位置。
    const full = b.faces.length;
    b.faces.append(b.crown);
    const geometry = b.geometry();
    geometry.userData.cuts = new Uint32Array(b.cuts);
    geometry.setDrawRange(0, full);
    return geometry;
}

// 把近景索引的后半段与远景索引的前半段接起来。逐簇换细节，始终只画一次，每片叶子恰好出现一次。
export function treeDetail(tree, distance, reach) {
    const cuts = tree.userData.cuts;
    const last = cuts.length - 2;
    const progress = MathUtils.clamp((distance / reach - 0.8) * 2, 0, 1);
    const i = 2 * Math.round(progress * last / 2);
    tree.setDrawRange(cuts[i], cuts[last] - cuts[i] + cuts[i + 1]);
}
