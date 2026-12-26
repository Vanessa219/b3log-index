import {Patch, Surface, v} from "./geometry.js";
import {at} from "./ground.js";
import {bend, trailWidth, boulder, bridge, span} from "./route.js";
import {pathEdge} from "./byways.js";
import {tau} from "./math.js";

const {cos, sin, abs} = Math;
const up = v(0, 1, 0);
const leafColor = [0x617f39, 0x557530, 0x849e46, 0x457344, 0x76964a];
const pick = (rand, palette) => palette[Math.floor(rand() * palette.length)];
const radial = (angle) => v(cos(angle), 0, sin(angle));

// 叶脉比两翼稍浅，叶尖随长度下垂。心形的酢浆草小叶在末端分出两个圆瓣。
export function blade(patch, root, angle, length, width, rise, arch, color, heart = false) {
    const axis = radial(angle),
        side = v(-axis.z, 0, axis.x);
    const batch = patch.solid;
    const rows = heart ? 3 : 5;
    for (let i = 0; i <= rows; i++) {
        const t = i / rows;
        const w = width * (heart ? [0.04, 0.76, 1, 0.53][i] : 0.022 + 0.98 * sin(Math.PI * t) ** 0.74);
        const slope = (rise + 4 * arch * (1 - 2 * t)) / length;
        const normal = up.clone().addScaledVector(axis, -slope).normalize();
        for (let j = -1; j <= 1; j++) {
            const reach = t + (heart && i === rows ? (j ? 0.018 : -0.16) : 0);
            const p = root
                .clone()
                .addScaledVector(axis, length * reach)
                .addScaledVector(side, w * j);
            p.y += reach * rise + 4 * arch * reach * (1 - reach) + w * abs(j) * (heart ? 0.26 : 0.18 - 0.42 * t);
            const n = normal
                .clone()
                .addScaledVector(side, j * (0.4 * t - 0.24))
                .normalize();
            const k = batch.vertex(p, n, j, t, color, (j ? 0.74 : 0.9) + 0.21 * t, 1, 0, Surface.petal);
            if (i && j > -1) batch.quad(k - 4, k - 3, k - 1, k);
        }
    }
}

function sorrel(patch, p, size) {
    const r = patch.rand,
        phase = r() * tau;
    for (let i = 0; i < 5; i++) {
        const theta = phase + i * 2.4;
        const hub = p.clone().addScaledVector(radial(theta), size * (0.33 + 0.41 * r()));
        hub.y += size * (0.45 + r() * 0.66);
        patch.limb(p, hub, 0.0019, 0.0011, 0x728940, 3);
        const tint = pick(r, leafColor),
            w = size * (0.29 + 0.14 * r());
        for (let j = 0; j < 3; j++) {
            blade(patch, hub, theta + (j * tau) / 3, w, 0.64 * w, (0.42 * r() - 0.12) * w, 0.13 * w, tint, true);
        }
    }
}

function rosette(patch, p, size) {
    const r = patch.rand,
        phase = r() * tau;
    const color = pick(r, leafColor);
    for (let j = 0; j < 7; j++) {
        const length = size * (0.71 + 0.34 * r());
        blade(
            patch,
            p,
            phase + j * 2.4,
            length * (1.07 - 0.067 * j),
            length * (0.14 + 0.09 * r()),
            length * (0.14 + 0.103 * j),
            0.35 * length,
            color
        );
    }
}

// 花瓣从花心向外弯曲。碗状花有交叠的褶边和深色花药，低矮的小花只有五瓣。
function corolla(patch, center, radius, axis, color, count, cup, small = false) {
    const r = patch.rand,
        phase = r() * tau;
    const u = axis
            .clone()
            .cross(v(0, 0, 1))
            .normalize(),
        w = axis.clone().cross(u);
    const batch = patch.solid;
    const rows = small ? 3 : 5;
    const columns = small ? 3 : 5;
    for (let j = 0; j < count; j++) {
        const a = phase + (j * tau) / count;
        const out = u.clone().multiplyScalar(cos(a)).addScaledVector(w, sin(a));
        const across = axis.clone().cross(out);
        const width = (cup ? 1.14 : 0.78) * radius * sin(Math.PI / count);
        const depth = radius * (0.89 + 0.21 * r());
        const rise = radius * (cup ? 0.41 + 0.53 * r() : 0.042 + 0.2 * r());
        const tone = 0.906 + 0.127 * r();
        for (let i = 0; i <= rows; i++) {
            const t = i / rows;
            const breadth = width * (0.04 + sin(Math.PI * t * (cup ? 0.79 : 0.944)) ** 0.6);
            const bend = rise * t * t;
            // 花瓣外缘收圆，碗状花上缘有褶皱，两侧的卷曲程度稍有不同。
            for (let k = 0; k < columns; k++) {
                const s = (2 * k) / (columns - 1) - 1;
                const fold = sin(7 * a + 4 * s);
                const tip = t ** 3 * (cup ? 0.046 * fold - 0.23 * s * s : 0.022 * fold - 0.065 * s * s);
                const p = center
                    .clone()
                    .addScaledVector(out, depth * (t + tip))
                    .addScaledVector(across, breadth * s);
                p.addScaledVector(axis, bend + breadth * (0.22 * s * s + 0.073 * fold * t));
                const n = axis
                    .clone()
                    .addScaledVector(out, (-rise * t * 1.92) / depth)
                    .addScaledVector(across, -0.44 * s - 0.29 * t * cos(7 * a + 4 * s))
                    .normalize();
                const shade = tone * (cup ? 0.53 + 0.55 * t : 0.7 + 0.39 * t);
                const idx = batch.vertex(p, n, s, t, cup && i === 0 ? 0x4a2231 : color, shade, 0, 0, Surface.petal);
                if (i && k) batch.quad(idx - columns - 1, idx - columns, idx - 1, idx);
            }
        }
    }
    const core = center.clone().addScaledVector(axis, radius * 0.107);
    const size = radius * (small ? 0.31 : 0.23);
    patch.oval(core, size, size * 0.68, size, cup ? 0x42202c : 0xfbb735, 0, small ? 4 : 7, 0.21, Surface.pollen);
    if (cup) {
        patch.oval(
            core.clone().addScaledVector(axis, radius * 0.18),
            size * 0.65,
            size * 0.82,
            size * 0.64,
            0x948343,
            0,
            5,
            0,
            Surface.pollen
        );
        for (let i = 0; i < 9; i++) {
            const theta = (i * tau) / 9;
            const tip = core
                .clone()
                .addScaledVector(u, cos(theta) * 0.31 * radius)
                .addScaledVector(w, sin(theta) * 0.31 * radius)
                .addScaledVector(axis, radius * (0.12 + 0.13 * r()));
            patch.limb(core, tip, radius * 0.026, radius * 0.052, 0x4a3031, 3);
        }
    }
    return core;
}

// 主茎略微偏向林窗。花心也是访花昆虫的实际停靠点。
function stalk(patch, p, height, thickness) {
    const r = patch.rand,
        theta = tau * r();
    const tip = p.clone().addScaledVector(radial(theta), height * (0.06 + r() * 0.21));
    tip.y += height;
    const middle = p
        .clone()
        .lerp(tip, 0.57)
        .addScaledVector(radial(theta + 1.2), height * 0.055);
    const stem = patch.tube([p, middle, tip], [thickness, thickness * 0.74, thickness * 0.49], 0x61813a, 4, 4);
    for (let i = 0; i < 3; i++) {
        const len = height * (0.25 - 0.045 * i);
        blade(
            patch,
            stem.getPoint(0.18 + i * 0.15),
            theta + i * 2.41,
            len,
            len * 0.204,
            len * 0.37,
            len * 0.19,
            0x759646
        );
    }
    return {tip, stem, theta};
}

export function wildflower(patch, p, height, color, cup) {
    const {tip, theta} = stalk(patch, p, height, 0.004);
    const normal = radial(theta).multiplyScalar(0.49);
    normal.y = 0.67 + 0.39 * patch.rand();
    normal.z += 0.33;
    return corolla(
        patch,
        tip,
        Math.min(0.058, height * (cup ? 0.09 : 0.094)),
        normal.normalize(),
        color,
        cup ? 4 : 7,
        cup
    );
}

function bluebells(patch, p, height) {
    const {tip, stem, theta} = stalk(patch, p, height, 0.005);
    const r = patch.rand;
    const color = pick(r, [0x998be6, 0xa98ae7, 0xd985a4, 0xfaf1d8, 0xd990c0]);
    const batch = patch.solid;
    // 花苞在上，钟形花沿茎螺旋向下开放。背光时也能辨认出向外翻卷的五裂花缘。
    for (let i = 0; i < 8; i++) {
        const a = theta + 2.38 * i + 0.18 * sin(theta + i * 1.63);
        const size = height * (0.052 - 0.0032 * i) * (1 + 0.112 * sin(a * 3));
        const open = Math.min(1, (7.5 - i) * 0.32);
        const root = stem.getPoint(0.51 + i * 0.064);
        const out = radial(a),
            side = v(-out.z, 0, out.x);
        const top = root.clone().addScaledVector(out, size * 1.38);
        top.y += size * 0.61;
        const node = top.clone().lerp(root, 0.45);
        node.y += size * 0.43;
        patch.tube([root, node, top], [0.0025, 0.0019, 0.0015], 0x799345, 3, 3);
        const axis = out
            .clone()
            .addScaledVector(up, -2.12 + 0.24 * i + 0.37 * sin(a) + 0.78 * (1 - open))
            .normalize();
        const vertical = axis.clone().cross(side);
        const sides = 10;
        for (let row = 0; row < 5; row++) {
            const t = row / 4;
            const radius = [0.13, 0.49, 0.61, 0.62, 0.74][row] * size * (1 - (1 - open) * t * t);
            for (let j = 0; j <= sides; j++) {
                const b = (j * tau) / sides + 0.26 * t + a;
                const dir = side.clone().multiplyScalar(cos(b)).addScaledVector(vertical, sin(b));
                const petal = row === 4 && j % 2;
                const curl = petal ? open * (1 + 0.41 * sin(2 * b)) : 0;
                const pos = top
                    .clone()
                    .addScaledVector(axis, size * (1.65 * t + 0.23 * curl + 0.074 * t * sin(b)))
                    .addScaledVector(dir, radius * (1 + 0.29 * curl + (j % 2 ? 0.056 : -0.064)));
                const slope = row === 0 ? -0.78 : row === 4 ? 0.52 * (1 - open) - 0.63 * curl : -0.13;
                const n = dir.addScaledVector(axis, slope).normalize();
                const k = batch.vertex(
                    pos,
                    n,
                    j / sides,
                    t,
                    row === 0 ? 0x778746 : color,
                    0.71 + 0.32 * t + (j % 2 ? 0.09 : -0.063),
                    -1,
                    0,
                    Surface.petal
                );
                if (row && j) batch.quad(k - sides - 2, k - sides - 1, k - 1, k);
            }
        }
        if (open > 0.64) {
            patch.limb(top, top.clone().addScaledVector(axis, size * (1.59 + open * 0.29)), 0.0017, 0.0037, 0xffeab1, 4);
        }
    }
    patch.oval(tip, 0.012, 0.024, 0.013, color, 0, 5, 0, Surface.petal);
}

function forgetMeNots(patch, p, height) {
    const {tip, stem, theta} = stalk(patch, p, height, 0.0023);
    const color = pick(patch.rand, [0x69baf4, 0x829ff1, 0x9baff7]);
    for (let j = 0; j < 4; j++) {
        const out = radial(theta + j * 2.4);
        const center = tip.clone().addScaledVector(out, 0.032 + 0.013 * patch.rand());
        center.y -= j * 0.021;
        patch.limb(stem.getPoint(0.61 - 0.058 * j), center, 0.0015, 0.001, 0x68913d, 3);
        const normal = out.addScaledVector(up, 0.97);
        normal.z += 0.6;
        corolla(patch, center, 0.018 + 0.008 * patch.rand(), normal.normalize(), color, 5, false, true);
    }
}

// 鸢尾的三片外瓣向下垂，三片内瓣向上合拢，叶片沿同一平面展开成扇形。
function iris(patch, p, height) {
    const r = patch.rand,
        phase = r() * tau;
    for (let i = 0; i < 6; i++) {
        const h = (0.44 + 0.46 * r()) * height;
        blade(
            patch,
            p,
            phase + (i % 2) * Math.PI + 0.24 * r(),
            h * (0.21 + 0.071 * i),
            h * 0.039,
            h,
            h * 0.08,
            0x598451
        );
    }
    const {tip} = stalk(patch, p, height, 0.0049);
    const tint = pick(r, [0x9180ec, 0x8574dc, 0xb69ae7, 0x7f97e9]);
    const batch = patch.solid;
    for (let j = 0; j < 6; j++) {
        const a = phase + (j * tau) / 6;
        const out = radial(a),
            across = v(-out.z, 0, out.x);
        const upright = j % 2;
        const radius = (0.117 + 0.024 * r()) * height;
        for (let row = 0; row <= 5; row++) {
            const t = row / 5;
            const spread = upright ? 0.43 * sin(2.57 * t) : sin(1.65 * t);
            const rise = upright ? t : 0.32 * sin(4.2 * t) - 0.26 * t * t;
            const breadth = radius * (0.068 + 0.37 * sin(t * 3.05) ** 0.71);
            for (let k = -1; k <= 1; k++) {
                const pos = tip
                    .clone()
                    .addScaledVector(out, spread * radius)
                    .addScaledVector(across, k * breadth);
                pos.y += radius * (rise + 0.088 * abs(k) * sin(5 * t + j));
                const n = out
                    .clone()
                    .multiplyScalar(upright ? 1 : 1.9 * t - 0.35)
                    .addScaledVector(up, upright ? 0.29 : 1)
                    .addScaledVector(across, -0.4 * k)
                    .normalize();
                const gold = !upright && k === 0 && row < 3;
                const index = batch.vertex(
                    pos,
                    n,
                    k,
                    t,
                    gold ? 0xffcf58 : tint,
                    0.77 + 0.25 * t + 0.08 * abs(k),
                    0,
                    0,
                    Surface.petal
                );
                if (row && k > -1) batch.quad(index - 4, index - 3, index - 1, index);
            }
        }
    }
}

// 同类花在适合的光照下成簇出现。路边是酢浆草和低矮蓝花，坡上是莲座叶和高花序。
export function groundcover(scene, mat, start) {
    const patch = new Patch(3611 + start * 157, Surface.plain, 17);
    const r = patch.rand;
    for (const side of [-1, 1]) {
        function colony(z, margin, count, size, plant) {
            const x = bend(z) + side * (trailWidth(z) + margin);
            for (let i = 0; i < count; i++) {
                const a = i * 2.4 + side;
                const root = at(x + 0.145 * Math.sqrt(i) * cos(a), z + 0.264 * Math.sqrt(i) * sin(a));
                const gap = side * (root.x - bend(root.z)) - trailWidth(root.z);
                if (
                    root.y < 0.096 ||
                    gap < 0.014 ||
                    pathEdge(root.x, root.z) < 0.17 ||
                    abs(root.z - bridge) < span + 0.16
                )
                    continue;
                if (Math.hypot(root.x - boulder.x, root.z - boulder.z) < 0.79) continue;
                if (side < 0 && abs(root.z - 16.3) < 0.84 && gap < 0.39) continue;
                root.y -= 0.015;
                const height = size * (0.68 + 0.47 * r());
                const batch = patch.solid;
                const begin = batch.xyz.length / 3;
                plant(patch, root, height);
                batch.bendStem(begin, root.y);
            }
        }
        for (let i = 0; i < 5; i++) {
            const low = r() < 0.63;
            colony(
                start + 5 * r(),
                low ? 0.16 + 0.23 * r() : 0.44 + r(),
                3 + Math.floor(r() * 3),
                low ? 0.109 : 0.23 + 0.14 * r(),
                low ? sorrel : rosette
            );
        }
        if (r() < 0.84) colony(start + 0.4 + 4.2 * r(), 0.12 + 0.135 * r(), 3, 0.23 + 0.105 * r(), forgetMeNots);
        const sunny = start >= 15 || start < -55 || abs(start + 2.5 - bridge) < 9;
        if (r() < (sunny ? 0.43 : 0.85))
            colony(start + 0.4 + 4 * r(), 0.5 + 0.49 * r(), 3, 0.72 + 0.18 * r(), bluebells);
        const wet = abs(start + 2.5 - bridge) < 11 || start <= -60;
        const mixed = r();
        if (mixed < (wet ? 0.72 : 0.28)) {
            colony(start + 0.53 + 3.66 * r(), 0.34 + 0.32 * r(), 3, 0.63 + 0.15 * r(), iris);
        } else if (mixed < 0.89) {
            const color = sunny
                ? pick(r, [0xe86242, 0xf89559, 0xf67569, 0xffac65])
                : pick(r, [0xef9eb0, 0xc5aaf3, 0xf7d4dc]);
            colony(
                start + 0.51 + 3.9 * r(),
                0.23 + 0.47 * r(),
                4 + Math.floor(3 * r()),
                0.43 + 0.23 * r(),
                (patch, p, height) => wildflower(patch, p, height, color, sunny)
            );
        }
    }
    return patch.solid.indices.length ? patch.plant(scene, mat) : null;
}
