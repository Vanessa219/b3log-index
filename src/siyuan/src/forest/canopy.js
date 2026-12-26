import {makeRoom} from "./ground.js";
import {Patch, Surface, v} from "./geometry.js";
import {Sprig} from "./textures.js";
import {bend} from "./route.js";
import {tau, yieldToPage} from "./math.js";
import {bush} from "./wood.js";

const {cos, sin} = Math;
const greens = [0x85a635, 0x6f9638, 0x70a14d, 0xa1b531, 0x577f2f];
const from = (origin, x, y, z) => origin.clone().add(v(x, y, z));

// 从同一根枝梢向不同朝向长叶，外侧叶片向光，底部较暗。枝条之间保留透出天空的空隙。
function foliage(patch, origin, radius, n) {
    const r = patch.rand;
    const azimuth = r() * tau;
    const tint = greens[Math.floor(r() * greens.length)];
    for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const a = i * 2.4 + azimuth;
        const h = (t - 0.48) * 1.51;
        const length = radius * (0.63 + 0.44 * r());
        const reach = length * Math.sqrt(1 - h * h);
        const x = cos(a),
            z = sin(a);
        patch.grove.shoot(
            origin,
            v(x * reach * 1.12, h * length * 1.27, z * reach * 1.12),
            v(-z * length, (0.54 - r()) * length, x * length),
            tint,
            0.58 + t * 0.66 + r() * 0.19
        );
    }
}

// 贴着树干的藤蔓和垂下的细枝提供近处的尺度参照。
function ivy(patch, origin, length, side) {
    const r = patch.rand;
    const count = Math.ceil(length / 0.085);
    let last = origin;
    for (let i = 1; i <= count; i++) {
        const t = i / count;
        const p = from(origin, 0.061 * sin(t * 4) * side, -t * length, 0.048 * sin(t * 6));
        patch.limb(last, p, 0.007 - 0.005 * t, 0.007 - 0.005 * t, 0x4c5224, 4);
        const angle = (i % 2 ? 0 : Math.PI) + r() * 0.94 - 0.46;
        const size = (0.105 + 0.13 * r()) * (1.13 - 0.55 * t);
        patch.spray(
            p,
            v(size * cos(angle), -size * (0.59 + r() * 0.35), size * sin(angle)),
            v(size * 0.5, size * 0.83, size * (r() - 0.5)),
            Sprig.leaf,
            i % 3 ? 0x7b9b33 : 0x97b656,
            1,
            0.8,
            0.018,
            size * 0.12,
            2,
            v(0.26, 0.61, 0.74)
        );
        last = p;
    }
}

function crown(patch, base, side, reach, angle, rich, neck) {
    const r = patch.rand;
    const point = (x, y, z) =>
        from(base, -side * x * reach * cos(angle) + z * sin(angle), y, x * reach * sin(angle) + z * cos(angle));
    const joint = point(0.28, 0.57, 0.04);
    const fork = point(0.68, 0.8, 0.19);
    const tip = point(1, 0.84 + r() * 0.68, 0);
    const radius = Math.min(neck * 0.57, reach * 0.066);
    patch.tube(
        [base, point(0.12, 0.23, 0), joint, fork, point(0.87, 0.98, 0.133), tip],
        [radius * 1.64, radius * 1.06, radius * 0.81, radius * 0.5, radius * 0.31, 0.031],
        0x684734,
        rich ? 11 : 7,
        rich ? 16 : 7
    );
    for (let i = 0; i < (rich ? 8 : 4); i++) {
        const s = i % 2 ? 1 : -1;
        const k = i / (rich ? 8 : 4);
        const root = k < 0.5 ? joint.clone().lerp(fork, 2 * k) : fork.clone().lerp(tip, k * 2 - 1);
        const dx = -side * reach * (0.09 + 0.22 * r());
        const dz = s * reach * (0.22 + 0.29 * r());
        const end = from(root, dx, 0.18 + r() * 0.68, dz);
        const elbow = from(root, 0.5 * dx, 0.24 + 0.24 * r(), dz * 0.44);
        patch.tube([root, elbow, end], [0.066, 0.033, 0.005], 0x615038, 6, 6);
        foliage(patch, end, reach * (0.26 + r() * 0.16), rich ? 12 : 7);
        if (rich) {
            const twig = from(elbow, dx * 0.63, -0.12 + r() * 0.61, -dz * 0.17);
            patch.limb(elbow, twig, 0.026, 0.007, 0x6c592d);
            foliage(patch, twig, reach * 0.245, 8);
        }
    }
    foliage(patch, tip, 1.18, 17);
    if (rich && sin(base.z) > -0.47) {
        ivy(patch, joint, 0.81 + r() * 0.46, side);
        ivy(patch, from(joint, -side * 0.08, 0.045, 0.034), 0.44 + r() * 0.34, side);
        ivy(patch, fork, 0.49 + r() * 0.56, -side);
    }
}

// 新藤沿树干的弧度攀爬，叶柄从树皮内部伸出，靠近时不会看到悬空的藤叶。
function climber(patch, trunk, radius, side) {
    const phase = trunk[0].z * 1.91;
    let last;
    const count = 14 + Math.floor(6 * sin(phase));
    for (let i = 0; i <= count; i++) {
        const t = i * 0.092;
        const k = t < 0.89 ? t / 0.89 : 1 + (t - 0.89) / (trunk[3].y - trunk[2].y);
        const j = Math.floor(k);
        const center = trunk[1 + j].clone().lerp(trunk[2 + j], k - j);
        const breadth = radius * (j === 0 ? 1.37 - 0.33 * k : 1.04 - 0.14 * (k - 1));
        const angle = -side * 0.52 + 0.33 * sin(t * 3 + phase) + 0.16 * t * side;
        const p = from(center, sin(angle) * breadth, 0.01, cos(angle) * breadth);
        if (last) patch.limb(last, p, 0.012, 0.009, 0x46562a, 5);
        const s = i % 2 ? 1 : -1;
        const l = 0.139 + 0.064 * cos(4.27 * i + phase);
        patch.spray(
            p,
            v(s * l, -l * 0.65, l * 0.79),
            v(-s * l * 0.27, l, l * 0.37),
            Sprig.leaf,
            i % 4 === 0 ? 0x92b341 : 0x628538,
            0.71 + 0.18 * cos(i * 4),
            0.83,
            0.009,
            0.034,
            2,
            v(0.1, 0.55, 1)
        );
        last = p;
    }
}

// 前排树根随坡度贴地。横枝高低错开，拱顶之间的天光沿小径形成明暗交替。
const perch = [-1, -55.17, 2.29, 0.4, 3.55, 3.68];
function trunkShape(at, side, z, offset, radius, reach, high) {
    const x = bend(z) + side * offset;
    const foot = at(x, z);
    const sway = sin(z * 1.23);
    const elbow = from(foot, (0.1 + 0.44 * sway) * side, high, 0.27 * cos(z * 1.87));
    const trunk = [
        from(foot, 0, -0.35, 0),
        from(foot, 0, 0.18, 0.02),
        from(foot, (0.05 + 0.15 * sway) * side, 1.07, -0.11 * sin(z)),
        elbow,
        from(elbow, (0.28 * sway - 0.116) * side, 1.76, -0.31 * cos(z)),
        from(elbow, (0.59 * sway - 0.2) * side, 3.07, 0.24 * sin(z)),
        from(elbow, (0.83 * sway - 0.41) * side, 6.7, -0.61 * cos(z)),
    ];
    const radii = [1.63, 1.37, 1.04, 0.9, 0.76, 0.48, 0.094].map((k) => k * radius);
    return {trunk, radii, foot, x, elbow, sway};
}

const wood = 0x72503a;
function trunkMesh(patch, {trunk, radii}, rich) {
    return patch.tube(trunk, radii, wood, rich ? 26 : 12, rich ? 38 : 16);
}

// 接触面与画面使用同一棵树、同样的环向起伏和细分。
export function squirrelTree(at) {
    const shape = trunkShape(at, ...perch);
    const patch = new Patch(0, Surface.bark);
    const centerline = trunkMesh(patch, shape, true);
    return {foot: shape.foot, bark: patch.solid, centerline};
}

function oldTree(patch, at, side, z, offset, radius, reach, high, rich) {
    const shape = trunkShape(at, side, z, offset, radius, reach, high);
    const {trunk, x, elbow, sway} = shape;
    const r = patch.rand;
    trunkMesh(patch, shape, rich);
    if (rich) {
        for (let j = 0; j < 11; j++) {
            const a = (j * tau) / 11 + r() * 0.19;
            const l = radius * (2.6 + r() * 1.74);
            const dx = l * cos(a),
                dz = l * sin(a);
            const root = (k, h) => {
                const p = at(x + dx * k, z + dz * k);
                p.y += h;
                return p;
            };
            const start = from(trunk[2], cos(a) * radius * 0.38, 0.38 * r() - 0.42, sin(a) * radius * 0.38);
            patch.tube(
                [start, root(0.27, 0.44 * radius), root(0.44, 0.21 * radius), root(0.72, 0.036), root(1, -0.103)],
                [0.15, 0.38, 0.265, 0.122, 0.026].map((k) => radius * k),
                wood,
                8,
                10
            );
            if (j % 2) patch.fern(root(0.84, -0.046), 0.42 + 0.28 * r());
        }
        for (let j = 0; j < 4; j++) {
            const p = at(x + side * (r() - 0.2), z + (j % 2 ? 1 : -1) * (1.08 + r()));
            bush(patch, makeRoom(p, 0.65), 0.61 + r() * 0.78);
        }
    }
    crown(patch, elbow, side, reach, side * (0.14 + 0.53 * sway), rich, radius * 0.9);
    crown(patch, trunk[4], -side, reach * 1.18, side * 0.48, false, radius * 0.76);
    crown(patch, trunk[5], side, reach * 1.33, -0.59 * side, false, radius * 0.48);
    foliage(patch, trunk[6], 2.5, 18);
    if (rich && sin(z * 1.51) > 0.071) climber(patch, trunk, radius, side);
}

export async function woods(scene, mat, at, trees, signal) {
    // 入口的两株老树和第二排树错开，让左右近景依次越过画面，在林道尽头留下通往湖畔的出口。
    const groups = [];
    const stands = [
        [
            [-1, 16.76, 2.64, 0.49, 3.74, 3.21],
            [1, 15.44, 2.41, 0.47, 2.83, 2.71],
        ],
        [
            [-1, 11.78, 2.58, 0.33, 3.08, 3.97],
            [1, 9.63, 3.26, 0.48, 3.51, 3.06],
        ],
        [
            [-1, 18.56, 5.69, 0.63, 3.47, 2.28],
            [1, 17.29, 5.72, 0.62, 3.43, 2.63],
            [-1, 13.72, 5.89, 0.44, 3.06, 2.28],
            [1, 13.35, 5.23, 0.49, 2.9, 2.4],
            [-1, 8.21, 4.43, 0.49, 3.06, 2.68],
            [1, 7.62, 4.32, 0.39, 2.9, 2.4],
        ],
        [perch, [1, -56.58, 2.45, 0.57, 3.45, 2.95]],
        [
            [1, -60.33, 3.17, 0.38, 3.31, 3.66],
            [-1, -61.64, 2.53, 0.57, 3.91, 3.01],
        ],
        [
            [1, -54.64, 5.52, 0.41, 3.7, 2.81],
            [-1, -58.2, 4.28, 0.67, 3.8, 2.31],
            [1, -61.92, 5.28, 0.52, 3.2, 2.6],
        ],
    ];
    for (const [i, rows] of stands.entries()) {
        await yieldToPage(signal);
        const patch = new Patch(285 + i * 57, Surface.bark, 33, trees);
        for (const row of rows) oldTree(patch, at, ...row, i !== 2 && i !== 5);
        groups.push(patch.plant(scene, mat));
    }
    return (z) => {
        for (const show of groups) show(z);
    };
}
