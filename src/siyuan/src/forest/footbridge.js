import {CatmullRomCurve3} from "three";
import {Indices} from "../vertices.js";
import {Patch, Surface, v} from "./geometry.js";
import {Sprig} from "./textures.js";
import {bridge, span, level} from "./route.js";
import {ground} from "./ground.js";
import {blade} from "./wildflowers.js";
import {random, tau} from "./math.js";

const {sin, cos} = Math;
const point = (x, z, h = 0) => v(x, level(z) + h, z);

// 每块桥板共用相邻的缝线。中间踩踏区稍低，翘曲和磕碰集中在两端，与镜头走过的拱度保持一致。
function deck(patch, rand) {
    const count = 33;
    const fall = random(7921);
    const seam = (i) => bridge - span + (i * span * 2) / count + (i > 0 && i < count ? 0.023 * sin(i * 4.37) : 0);
    const shades = [0xab9a87, 0x9e9587, 0xbaa78f, 0xa7957f, 0xa9937f];
    for (let i = 0; i < count; i++) {
        const z = (seam(i) + seam(i + 1)) * 0.5;
        const w = 1.155 + patch.rand() * 0.087;
        const h = (seam(i + 1) - seam(i)) * 0.5 - 0.005;
        const tint = shades[Math.floor(rand() * shades.length)];
        const bevel = 0.009 + 0.012 * rand();
        const profile = [
            [-h, -0.14],
            [-h, -bevel],
            [-h + bevel, 0],
            [h - bevel, 0],
            [h, -bevel],
            [h, -0.14],
        ];
        const offset = Math.floor(patch.rand() * 9);
        const along = rand();
        const scale = (rand() < 0.5 ? 1 : -1) * (0.32 + 0.114 * rand());
        const sag = 0.004 + rand() * 0.011;
        const skew = (rand() - 0.5) * 0.06;
        const strips = 12;
        for (const [j, [dz, y]] of profile.entries()) {
            for (let k = 0; k <= strips; k++) {
                const t = (k * 2) / strips - 1;
                const x = t * (w + skew * t);
                const warp = 0.006 * sin(i * 4.26 + t) - sag * (1 - t * t);
                const wear = t ** 4 * 0.012 * rand();
                const p = point(x, z + dz + 0.002 * sin(5 * t + i), y + warp - wear);
                const n = v(-2 * sag * t, j === 2 || j === 3 ? 1 : 0.2, j < 2 ? -0.72 : j > 3 ? 0.72 : 0).normalize();
                const index = patch.solid.vertex(
                    p,
                    n,
                    (offset + 0.14 + 0.72 * (dz / (2 * h) + 0.5) + y * (j < 2 ? 0.96 : -0.96)) / 9,
                    along + scale * x,
                    tint,
                    j === 0 || j === 5 ? 0.5 : j === 1 || j === 4 ? 0.75 : 1,
                    dz / (2 * h) + 0.5,
                    0,
                    Surface.timber
                );
                if (j && k) patch.solid.quad(index - strips - 2, index - strips - 1, index - 1, index);
            }
        }
        // 风把少量枯叶吹到桥板边。用木板自身的下沉量和桥拱高差托住叶片两端。
        if (fall() < 0.47) continue;
        const side = fall() < 0.5 ? -1 : 1;
        const x = side * (0.39 + 0.69 * Math.sqrt(fall()));
        const t = x / w, angle = fall() * tau, length = 0.053 + 0.083 * fall();
        const y = 0.006 * sin(i * 4.26 + t) - sag * (1 - t * t) - 0.006 * t ** 4;
        const rise = level(z + length * sin(angle)) - level(z);
        blade(patch, point(x, z, y + 0.004), angle, length, length * 0.241, rise,
            length * (0.038 + 0.107 * fall()), fall() < 0.4 ? 0x816336 : 0xb68943);
    }
}

// 三股麻绳只生成外露的圆弧。相邻弧在分角线上相交，交线两侧各自保留法线和纤维走向。
function rope(patch, path, radii, color) {
    const curve = new CatmullRomCurve3(path);
    const length = curve.getLength();
    const pitch = radii[0] * 8.6;
    const steps = Math.ceil((length / pitch) * (radii[0] > 0.016 ? 15 : 11));
    const {tangents, normals, binormals} = curve.computeFrenetFrames(steps, false);
    const seed = path[0].z * 3.2 + path[0].x;
    const offset = 0.45;
    const half = tau / 6 + Math.asin((offset / (1 - offset)) * sin(tau / 6));
    const strips = 4;
    const stride = 3 * (strips + 1);
    const p = v(), axis = v(), direction = v();
    const radial = (i, angle) => direction.copy(normals[i]).multiplyScalar(cos(angle)).addScaledVector(binormals[i], sin(angle));
    for (let i = 0; i <= steps; i++) {
        const distance = (length * i) / steps;
        const t = curve.getUtoTmapping(i / steps);
        const center = curve.getPoint(t);
        const scaled = t * (radii.length - 1);
        const j = Math.min(Math.floor(scaled), radii.length - 2);
        const r = radii[j] + (radii[j + 1] - radii[j]) * (scaled - j);
        const phase = 17 * distance + seed;
        const twist = seed + (tau * distance) / pitch + 0.21 * sin(phase);
        const slope = r * offset * (tau / pitch + 0.21 * 17 * cos(phase));
        for (let ply = 0; ply < 3; ply++) {
            const angle = twist + (tau * ply) / 3;
            axis.copy(center).addScaledVector(radial(i, angle), r * offset);
            const tone = 1 + 0.062 * sin(seed + ply * 2 + distance * 9);
            for (let k = 0; k <= strips; k++) {
                const u = k / strips;
                const a = half * (2 * u - 1);
                const n = radial(i, angle + a);
                p.copy(axis).addScaledVector(n, r * (1 - offset));
                n.addScaledVector(tangents[i], -slope * sin(a)).normalize();
                const idx = patch.solid.vertex(p, n, u, distance, color, tone, seed + ply * 0.37, 0, Surface.rope);
                if (i && k) patch.solid.quad(idx - stride - 1, idx - stride, idx - 1, idx);
                // 远处和阴影仍用三股绳的外轮廓，沿捻向和截面各隔一点取样，保留每段末端。
                if (i && k && k % 2 === 0 && (i % 2 === 0 || i === steps)) {
                    const prev = idx - (i % 2 ? 1 : 2) * stride;
                    patch.coarse.push(prev - 2, prev, idx - 2, prev, idx - 2, idx);
                }
            }
        }
    }
    return curve;
}

// 将连续的麻绳绕在木桩上。绳圈稍有倾斜，绳尾压回结下，几股松散的纤维沿捻向伸出。
function lash(patch, post, h, radius, rand) {
    const turns = rand() < 0.29 ? 2 : 3;
    const phase = tau * rand();
    const pitch = 0.026 + 0.004 * rand();
    const tilt = 0.006 + 0.008 * rand();
    const at = (a, dy, dr = 0) =>
        post(h + dy + tilt * sin(a + phase)).add(v(cos(a) * (radius + dr), 0, sin(a) * (radius + dr)));
    const loop = [];
    for (let j = 0; j <= turns * 14; j++) {
        const a = (tau * j) / 14 + phase;
        loop.push(at(a, pitch * (j / 14 - turns * 0.5), 0.002 * cos(3 * a)));
    }
    rope(
        patch,
        loop,
        loop.map(() => 0.015),
        0xad9270
    );
    const half = pitch * turns * 0.5;
    const knot = [
        loop[0],
        at(phase - 0.37, -half, 0.013),
        at(phase - 0.28, 0, 0.025),
        at(phase + 0.19, half, 0.016),
        loop[loop.length - 1],
    ];
    rope(patch, knot, [0.014, 0.015, 0.016, 0.014, 0.012], 0x998162);
    if (rand() > 0.64) {
        const tail = at(phase + 0.18, -half - 0.052 - rand() * 0.09, 0.032);
        rope(patch, [knot[2], at(phase + 0.28, -half, 0.04), tail], [0.012, 0.013, 0.009], 0xad906a);
        for (let j = 0; j < 6; j++) {
            const tip = tail.clone().add(v(0.028 * (rand() - 0.5), -0.02 - 0.027 * rand(), 0.029 * (rand() - 0.5)));
            patch.limb(tail, tip, 0.004, 0.0007, 0x938064, 4);
        }
    }
}

function rail(patch, a, b, sag, rand) {
    const side = 0.065 * (rand() - 0.5);
    const path = Array.from({length: 7}, (_, i) => {
        const t = i / 6;
        const drop = 4 * t * (1 - t);
        return v()
            .lerpVectors(a, b, t)
            .add(v(side * drop, -sag * drop, 0));
    });
    const line = rope(
        patch,
        path,
        path.map(() => 0.019 + rand() * 0.003),
        0xb59a76
    );
    for (let j = 0; j < 7; j++) {
        const t = 0.08 + 0.84 * rand();
        const angle = rand() * tau;
        const outward = v(cos(angle), sin(angle), 0);
        const start = line.getPoint(t).addScaledVector(outward, 0.012);
        const len = 0.012 + 0.022 * rand();
        const bend = line.getPoint(t + len * 0.55).addScaledVector(outward, 0.025);
        const end = line.getPoint(t + len).addScaledVector(outward, 0.027 + 0.007 * sin(6 * angle));
        end.add(v(-sin(angle), cos(angle), 0).multiplyScalar(0.012));
        patch.tube([start, bend, end], [0.0012, 0.0008, 0.00015], 0xc6ac82, 3, 3);
    }
}

// 水汽留在木桩迎水的一侧，苔丛贴着木板和桩脚生长，偶有新叶探出。
function growth(patch, post, radius, side, rand) {
    const a = (side > 0 ? Math.PI : 0) + (rand() - 0.5) * 2.7;
    const count = 5 + Math.floor(rand() * 9);
    for (let i = 0; i < count; i++) {
        const angle = a + (rand() - 0.5) * 2.2;
        const reach = radius + 0.016 + 0.066 * rand();
        const p = post(-0.018).add(v(cos(angle) * reach, 0, sin(angle) * reach));
        const h = 0.015 + 0.021 * rand();
        const tip = p.clone().add(v(0, h, 0));
        patch.tube(
            [p, tip.clone().lerp(p, 0.39), tip],
            [h * 0.94, h * 0.83, h * 0.18],
            rand() < 0.4 ? 0x54602a : 0x444f1f,
            5,
            2,
            Surface.plain
        );
        if (i > 1) continue;
        for (let j = 0; j < 3; j++) {
            const yaw = angle + 2.4 * j;
            const len = 0.019 + 0.024 * rand();
            patch.spray(
                p,
                v(cos(yaw) * len, 0.031 + 0.029 * rand(), sin(yaw) * len),
                v(-sin(yaw) * len * 0.56, 0.003, cos(yaw) * len * 0.56),
                Sprig.leaf,
                0x859b49,
                0.92,
                0,
                0.002,
                0.011,
                2
            );
        }
    }
}

// 先确定实际桩位和上下两道绳结的高度，再按相邻绳结之间的距离下垂，两侧的松紧不同。
export function footbridge(patch, scene, mat) {
    const rand = random(8567);
    const moss = random(38273);
    const ropes = [];
    deck(patch, rand);
    for (const side of [-1, 1]) {
        // 两岸相接的绳栏按左右分批，各自的顶点编号都可用 16 位索引。
        const cords = new Patch(8567 + side, Surface.plain, patch.solid.reach);
        cords.coarse = new Indices();
        const x = side * 1.035;
        const path = Array.from({length: 13}, (_, i) => point(x, bridge - span + (span * i) / 6, -0.164));
        patch.tube(
            path,
            path.map(() => 0.126),
            0x79563d,
            10,
            24,
            Surface.timber
        );
        const last = [];
        for (let i = 0; i <= 6; i++) {
            const z = bridge - span + (i * span) / 3 + (rand() - 0.5) * (i === 0 || i === 6 ? 0.04 : 0.14);
            // 桥头的承重桩接近竖直，中间的短桩保留少量不规则的倾斜。
            const slant = i % 3 === 0 ? 0.022 : 0.058;
            const lean = (rand() - 0.5) * slant;
            const tilt = (rand() - 0.5) * slant;
            const base = x + 0.065 * (rand() - 0.5);
            const height = 0.806 + 0.144 * rand();
            const radius = 0.059 + 0.018 * rand();
            const post = (h) => v(base + lean * h, level(z) + h, z + tilt * h);
            const crown = post(height);
            crown.x += 0.004 * (rand() - 0.5);
            crown.z += 0.004 * (rand() - 0.5);
            // 桥头与中央的承重桩埋入河床，短桩只穿到纵梁。
            const foot = i % 3 === 0 ? Math.min(-0.35, ground(base, z) - level(z) - 0.24) : -0.24;
            patch.tube(
                [post(foot), post(0.022), post(0.53), post(height - 0.017), crown],
                [radius + 0.023, radius + 0.017, radius + 0.008, radius + 0.004, radius],
                0x79563d,
                15,
                16,
                Surface.post,
                true
            );
            if (moss() < 0.53) growth(patch, post, radius, side, moss);
            for (const k of [0, 1]) {
                const h = k ? height - 0.082 - rand() * 0.089 : 0.285 + rand() * 0.112;
                lash(cords, post, h, radius + (k ? 0.017 : 0.024), rand);
                const inset = radius + (k ? 0.013 : 0.019);
                const knot = post(h);
                if (last[k])
                    rail(cords, last[k], knot.clone().add(v(0, 0, -inset)), (k ? 0.079 : 0.052) + 0.108 * rand(), rand);
                last[k] = knot.add(v(0, 0, inset));
            }
        }
        const full = cords.solid.indices.length, coarse = cords.coarse.length;
        cords.solid.indices.append(cords.coarse);
        const mesh = cords.mesh(mat);
        mesh.geometry.setDrawRange(0, full);
        mesh.onBeforeRender = (renderer, scene, camera, geometry) => {
            const far = camera.isOrthographicCamera || camera.position.y < 0 || camera.position.z > bridge + span + 10;
            geometry.setDrawRange(far ? full : 0, far ? coarse : full);
        };
        ropes.push(cords.plantMesh(scene, mesh));
    }
    return z => {
        for (const show of ropes) show(z);
    };
}
