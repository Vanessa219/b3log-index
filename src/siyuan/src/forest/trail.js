import {pathEdge} from "./byways.js";
import {MathUtils} from "three";
import {Patch, Surface, v} from "./geometry.js";
import {bend, boulder, trailWidth, bridge, span, streamWidth, streamZ} from "./route.js";
import {at, makeRoom} from "./ground.js";
import {tau, yieldToPage} from "./math.js";
import {bush, fir, tree} from "./wood.js";
import {Sprig} from "./textures.js";
import {woods} from "./canopy.js";
import {groundcover} from "./wildflowers.js";
import {mushroom} from "./fungi.js";

const {lerp, smoothstep} = MathUtils;
const {sin, cos, abs} = Math;

const choose = (r, colors) => colors[Math.floor(r() * colors.length)];
const deck = (x, z) => abs(z - bridge) < span + 0.18 && abs(x) < 1.48;
const dry = (p) => p.y > 0.05 && !deck(p.x, p.z);

function terrainMesh(patch, start) {
    const offsets = [-29, -23, -18, -15, -13, -11, -9, -7, -6.3];
    for (let i = -30; i <= 30; i++) offsets.push(i * 0.19);
    offsets.push(6.3, 7, 9, 11, 13, 15, 18, 23, 29);
    const n = offsets.length;
    for (let j = 0; j <= 25; j++) {
        const z = start + j * 0.2;
        const width = trailWidth(z) * smoothstep(z, -69, -64);
        for (let i = 0; i < n; i++) {
            const dx = offsets[i],
                x = bend(z) + dx;
            const p = at(x, z);
            const normal = at(x, z + 0.05)
                .sub(p)
                .cross(at(x + 0.05, z).sub(p))
                .normalize();
            const edge = smoothstep(abs(dx), 0.95, 4.4);
            const sunny = smoothstep(z, 14.7, 21.8);
            const k = patch.solid.vertex(
                p,
                normal,
                dx,
                width,
                0x839338,
                1 - 0.26 * edge + 0.1 * sunny,
                pathEdge(x, z),
                0,
                Surface.trail
            );
            if (i && j) patch.solid.quad(k - n - 1, k - n, k - 1, k);
        }
    }
}

function verge(patch, z0, z1, side) {
    const r = patch.rand;
    const grass = [0x7a9d3d, 0x86a141, 0xa4ac63, 0x779536, 0x4b842f, 0x597832];
    const wild = [0xf9f7e8, 0xe6bc48, 0xece6f2];
    for (let j = 0; j < 202; j++) {
        const z = lerp(z0, z1, r());
        const d = r() ** 1.7 * 4.6;
        let x = bend(z) + side * (trailWidth(z) + d - 0.071 + 0.12 * sin(z * 3 + side));
        if (abs(z - boulder.z) < 0.72 && Math.hypot(x - boulder.x, z - boulder.z) < 0.72) x += 0.93;
        const p = makeRoom(at(x, z), 0.193);
        if (!dry(p)) continue;
        p.y -= 0.027;
        const height =
            (0.127 + 0.21 * r()) * (0.49 + 0.87 * smoothstep(d, 0, 0.83)) * (1 + 0.56 * sin(1.36 * z + 1.5 * x));
        const tint = choose(r, grass);
        if (z > 19 && d > 0.65 && j % 4 === 0) {
            const p2 = at(x + side * r() * 1.38, z + r() * 0.21);
            patch.grass(p2, 0.22 + r() * 0.38, 0xc2bb5b, j % 15 === 0);
        }
        patch.grass(p, height, tint);
        if (j % 16 === 0 && d > 0.29) patch.grass(p, height * 1.18, tint, j % 96 === 0 && z > 15);
        if (j % 11 === 0 && d > 0.35 && z < 18) patch.fern(p, height * (1.2 + r() * 0.73));
        if (j % 96 === 3 && d > 0.16) patch.flower(p, Math.min(0.74, height * (0.91 + r() * 0.69)), choose(r, wild));
    }
    for (let i = 0; i < 18; i++) {
        const z = lerp(z0, z1, r());
        const x = bend(z) + side * (trailWidth(z) + 0.41 + 3.3 * r());
        const rosette = makeRoom(at(x, z), 0.16);
        if (!dry(rosette)) continue;
        const shade = choose(r, grass);
        const a = r() * tau;
        const scale = 0.14 + r() * 0.22;
        for (let j = 0; j < 6; j++) {
            const theta = j * 2.4 + a;
            patch.spray(
                rosette,
                v(0.75 * scale * cos(theta), 0.89 * scale, 0.75 * scale * sin(theta)),
                v(-0.29 * scale * sin(theta), 0.035, 0.29 * scale * cos(theta)),
                Sprig.leaf,
                shade,
                0.88 + r() * 0.45,
                0.6,
                0.012,
                0.17 * scale,
                2
            );
        }
    }
    for (let i = 0; i < 14; i++) {
        const z = lerp(z0, z1, r());
        const dx = trailWidth(z) + 0.18 + r() ** 1.5 * 3.7;
        const x = bend(z) + side * dx;
        const point = at(x, z);
        if (!dry(point)) continue;
        const size = 0.073 + 0.41 * r() ** 2;
        const p = makeRoom(point, size * 1.1);
        p.y -= size * 0.22;
        patch.oval(
            p,
            size * 1.23,
            size * (0.39 + r() * 0.53),
            size * 1.07,
            0x867561,
            0.54,
            size > 0.23 ? 12 : 7,
            0.48,
            Surface.rock
        );
    }
}

// 枯叶沿中脉贴住坡面，卷边留下薄薄的底影。两片不等宽的叶缘共用中脊和叶尖。
function fallenLeaf(patch, x, z, yaw, length, color) {
    const dx = cos(yaw), dz = sin(yaw);
    const base = at(x, z);
    if (!dry(base)) return;
    const end = at(x + length * dx, z + length * dz);
    const side = at(x - length * dz, z + length * dx);
    const along = end.sub(base), across = side.sub(base);
    const up = v().crossVectors(across, along).normalize();
    if (up.y < 0.89) return;
    const curl = 0.036 + 0.023 * sin(31 * x + z);
    const width = 0.277 + 0.097 * sin(16 * z);
    const b = patch.solid;
    const vertex = (t, s, span) => {
        const lift = length * (curl * (1 - 4 * t * (1 - t)) + 0.052 * abs(s) * span);
        const p = base.clone().addScaledVector(along, t)
            .addScaledVector(across, width * span * (s + 0.18 * t - 0.09))
            .addScaledVector(up, 0.004 + lift);
        const n = up.clone().addScaledVector(across, -0.27 * s / length).normalize();
        return b.vertex(p, n, s, t, color, 0.86 + 0.19 * t - 0.12 * abs(s), 1, 0, Surface.petal);
    };
    const first = vertex(0, 0, 0);
    for (const [t, span] of [[0.29, 0.82], [0.54, 1], [0.8, 0.54]]) {
        for (let s = -1; s <= 1; s++) {
            const k = vertex(t, s, span);
            if (s === -1) continue;
            if (k <= first + 3) b.indices.push(first, k - 1, k);
            else b.quad(k - 4, k - 3, k - 1, k);
        }
    }
    const tip = vertex(1, 0, 0);
    b.indices.push(tip - 3, tip - 2, tip, tip - 2, tip - 1, tip);
}

function litter(patch, z0, z1) {
    const r = patch.rand;
    const stones = [0xa1805c, 0x8b7f68, 0xa89880, 0xb49a70];
    const leaves = [0x967142, 0xc79a4b, 0xb07b34, 0x8c9342, 0xa95729, 0x856738, 0xc2a65d];
    for (let i = 0; i < 116; i++) {
        const z = lerp(z0, z1, r());
        const d = (i % 2 ? -1 : 1) * (0.1 + Math.sqrt(r()) * 1.45);
        const p = at(bend(z) + trailWidth(z) * d, z);
        if (!dry(p)) continue;
        const size = 0.008 + r() ** 3 * 0.062 * abs(d);
        if (z < 18.7 && i % 4 === 0) {
            const a = r() * tau, l = 0.066 + r() * 0.103;
            const color = choose(r, leaves);
            // 落叶和石子不能共用奇偶序号，否则所有落叶都在路的同一侧。
            const side = sin(i * 1.73 + z * 2.4) > 0 ? 1 : -1;
            const x = bend(z) + side * trailWidth(z) * (0.08 + 0.76 * abs(d));
            fallenLeaf(patch, x, z, a, l, color);
            if (abs(d) > 0.79 && sin(z * 3.4) > 0.13) {
                fallenLeaf(patch, x + 0.084 * side, z + 0.07, a + 2.6, l * 0.74, leaves[(i + 2) % leaves.length]);
                fallenLeaf(patch, x - 0.12 * side, z - 0.026, a - 1.2, l * 0.85, leaves[i % leaves.length]);
            }
        } else {
            p.y -= size * 0.061;
            patch.oval(p, size, 0.47 * size, 0.69 * size, choose(r, stones), -1, size > 0.054 ? 7 : 5,
                0.34, Surface.rock, 0.29 * sin(z * 24.7));
        }
    }
    for (let i = 0; i < 4; i++) {
        const z = lerp(z0, z1, r()),
            x = bend(z) + (i % 2 ? 1 : -1) * (0.38 + r() * 0.66);
        if (!dry(at(x, z))) continue;
        const delta = 0.095 + r() * 0.16;
        const yaw = 23 * x + 11.7 * z;
        const point = (angle, len, lift) => {
            const p = at(x + cos(angle) * len, z + sin(angle) * len);
            p.y += lift;
            return p;
        };
        const a = point(yaw, -delta, 0.007), b = point(yaw, 0, 0.012);
        const c = point(yaw + 0.52 * sin(9 * z), delta * 1.16, 0.005);
        patch.tube([a, b, c], [0.008, 0.009, 0.003], 0x705034, 5, 4, Surface.bark);
        if (sin(yaw) > 0.15) patch.limb(b, point(yaw + 1.03, 0.57 * delta, 0.003), 0.005, 0.001, 0x806345, 4);
    }
}

// 倒木和成簇的小菌伞给近处的林地提供尺度参照，倒木的两端顺着坡面落到地上。
function understory(patch, z, side) {
    const r = patch.rand;
    const x = bend(z) + side * (trailWidth(z) + 0.27);
    const wood = (d) => at(x + side * (0.36 + d * 0.86), z - d);
    const a = wood(-0.22),
        b = wood(0.85),
        c = wood(1.64);
    a.y += 0.117;
    b.y += 0.111;
    c.y -= 0.065;
    patch.tube([a, b, c], [0.176, 0.155, 0.139], 0x634327, 52, 14, Surface.bark, true);
    patch.fern(c, 0.57);
    const origin = (dx, dz) => {
        const p = at(x + side * dx, z + dz);
        p.y -= 0.006;
        return p;
    };
    const bolete = Math.round(z) % 3 === 0;
    mushroom(patch, origin(-0.022, 0.475), 1.08 + 0.18 * r(), 0.19 - side * 0.57, bolete);
    mushroom(patch, origin(0.405, 0.431), 0.81 + 0.15 * r(), 6 * r(), !bolete);
    if (!bolete) mushroom(patch, origin(0.207, 0.554), 0.54, 6 * r(), true);
    for (let i = 0; i < 8; i++) {
        const t = tau * r(),
            dist = 0.25 + r() * 0.19;
        patch.grass(origin(0.135 + dist * cos(t), 0.43 + dist * sin(t)), 0.053 + 0.084 * r(), 0x899846);
    }
}

// 让林线随坡度和河道退让。近树干之间留出明暗不同的林窗，避免小路两侧像整齐的树篱。
function stand(patch, start, side) {
    const r = patch.rand;
    const meadow = start >= 20;
    for (let i = 0; i < (meadow ? 10 : 28); i++) {
        const z = start + r() * 5;
        const d = (meadow ? 14 : 6.15) + r() ** 1.22 * 17;
        const p = at(bend(z) + side * d, z);
        if (!dry(p) || p.z < -65 || abs(p.z - streamZ(p.x)) < streamWidth(p.x) + 1.48) continue;
        p.y -= 0.21;
        const h = 4.83 + r() * 8.47 + 0.6 * sin(p.x + z * 0.26);
        fir(patch, p, h, d < 8.5 && i % 5 === 0);
    }
    for (let i = 0; i < 14; i++) {
        const z = start + r() * 5,
            x = bend(z) + side * (3.58 + r() * 6.4),
            p = at(x, z);
        if (dry(p) && !meadow && z > -66.3) bush(patch, makeRoom(p, 1.14), 0.49 + 1.29 * r());
    }
    // 林冠下面能看见细长的立木和间断的枯枝。侧坡上的间距要有疏密变化。
    if (start < 20 && start >= -65) {
        for (let i = 0; i < 10; i++) {
            const z = start + 5 * r();
            const x = bend(z) + side * (3.5 + 12 * r() ** 1.36);
            const p = at(x, z);
            if (!dry(p) || abs(z - streamZ(x)) < streamWidth(x) + 0.7) continue;
            const h = 7.8 + r() * 6.7,
                radius = 0.065 + r() ** 1.7 * 0.245;
            const lean = r() * 1.46 - 0.73,
                tilt = r() * 1.27 - 0.63;
            p.y -= 0.17;
            const point = (k) =>
                p
                    .clone()
                    .add(
                        v(lean * k + (0.091 + 0.23 * k ** 4) * sin(k * 5 + z), k * h, tilt * k + 0.07 * cos(k * 7 + x))
                    );
            const trunk = patch.tube(
                [point(0), point(0.08), point(0.38), point(0.72), point(1)],
                [1.55, 1.14, 0.91, 0.62, 0.05].map((k) => k * radius),
                0x78654c,
                8,
                7,
                Surface.bark
            );
            // 顶梢朝向不同的林隙。竖屏仰望时，保留细长的树梢和两侧伸出的叶簇。
            for (let j = 0; j < 7; j++) {
                const a = 2.4 * j + x;
                const b = trunk.getPoint(0.344 + 0.092 * j + r() * 0.089);
                const l = (0.27 + j * 0.151) * (0.5 + r() * 0.94);
                const end = b.clone().add(v(cos(a) * l, l * (0.26 + r() * 0.41), sin(a) * l));
                patch.tube([b, end], [0.04 + l * 0.032, 0.007], 0x6e5338, 4, 1, Surface.bark);
                if (j > 1) {
                    for (let m = 0; m < 4; m++) {
                        const yaw = a + m * 2.4;
                        const bud = j >= 4 && m === 3;
                        patch.grove.shoot(
                            bud ? trunk.getPoint(0.79 + 0.105 * (j - 4)) : end,
                            bud
                                ? v(cos(yaw) * l * 0.78, l * 1.23, sin(yaw) * l * 0.78)
                                : v(cos(yaw) * l * 1.55, l * 0.57, sin(yaw) * l * 1.55),
                            v(-sin(yaw) * 1.58, -0.54, cos(yaw) * 1.58),
                            0x638338,
                            0.77 + j * 0.056
                        );
                    }
                }
            }
        }
    }
    if (start < 5 && start >= -55) {
        const z = start + 1 + r() * 3;
        const p = at(bend(z) + side * (2.8 + r() * 1.9), z);
        if (dry(p) && abs(z - streamZ(p.x)) > streamWidth(p.x) + 0.95) {
            // 溪流西侧留一道林窗，桥面能收到一束斜射的日光。
            if (side > 0 || start < -37 || start > -26) tree(patch, p, 6.34 + r() * 2.44, side, z > -13);
        }
    }
}

// 长枝背面较低的侧枝接住跃下的猴子。枝梢朝林道一侧长，枝杈之间留出落脚处。
function lowerBough(patch, start) {
    const path = {
        0: [
            [-8.776, 1.96, 1.264],
            [-8.41, 1.94, 0.57],
            [-7.93, 2.13, -0.13],
            [-7.46, 2.19, 0.04],
            [-6.87, 2.36, 0.37],
        ],
        "-15": [
            [9.938, 1.63, -13.883],
            [9.53, 1.56, -14.67],
            [9.45, 1.77, -15.63],
            [9.97, 1.82, -15.54],
            [10.51, 2.03, -15.27],
        ],
        "-55": [
            [-11.223, 2.39, -52.802],
            [-10.8, 2.36, -53.46],
            [-10.13, 2.54, -53.92],
            [-9.7, 2.59, -53.7],
            [-9.27, 2.72, -53.32],
        ],
    }[start];
    if (!path) return;
    const r = patch.rand;
    const bough = patch.tube(
        path.map((p) => v(...p)),
        [0.074, 0.058, 0.046, 0.031, 0.01],
        0x674933,
        7,
        18,
        Surface.bark
    );
    for (const t of [0.13, 0.29, 0.46, 0.88, 0.99]) {
        const joint = bough.getPoint(t);
        const tip = joint.clone().add(v(r() * 0.45 - 0.15, 0.14 + 0.32 * r(), 0.33 + r() * 0.49));
        // 过桥后的落脚枝向林道一侧分叉，叶丛在前景遮挡，背面留给下落的身体。
        if (start === -55) tip.z += 1.39;
        patch.tube([joint, tip], [0.021, 0.005], 0x755337, 5, 1, Surface.bark);
        for (let i = 0; i < 7; i++) {
            const a = 2.4 * i + t;
            const span = v(cos(a) * 0.72, 0.25 + 0.59 * r(), sin(a) * 0.54);
            patch.grove.shoot(tip, span, v(-sin(a) * 0.73, -0.27, cos(a) * 0.6), 0x638433, 0.64 + 0.4 * r());
        }
    }
    if (start === 0) bush(patch, at(-6.23, 1.36), 2.48);
}

export async function trail(scene, mat, grove, signal) {
    const tiles = [];
    for (let start = 30; start >= -75; start -= 5) {
        await yieldToPage(signal);
        const field = new Patch(5524 + start * 13, Surface.plain, 35, grove);
        terrainMesh(field, start);
        for (const side of [-1, 1]) stand(field, start, side);
        lowerBough(field, start);
        tiles.push(field.plant(scene, mat));
        if (start >= -70) {
            await yieldToPage(signal);
            const part = new Patch(11294 + start * 43, Surface.plain, 21);
            litter(part, start, start + 5);
            for (const side of [-1, 1]) verge(part, start, start + 5, side);
            if ([20, 10, 0, -15, -35, -45, -60].includes(start))
                understory(part, start + 2.17, start % 10 === 0 ? -1 : 1);
            tiles.push(part.plant(scene, mat));
            const cover = groundcover(scene, mat, start);
            if (cover) tiles.push(cover);
        }
    }
    const trees = await woods(scene, mat, at, grove, signal);
    return (z) => {
        for (const show of tiles) show(z);
        trees(z);
    };
}
