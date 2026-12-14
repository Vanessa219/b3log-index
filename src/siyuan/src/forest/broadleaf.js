import {Surface, v} from "./geometry.js";
import {Sprig} from "./textures.js";

const {cos, sin} = Math;
const up = v(0, 1, 0);
const colors = [0x567530, 0x7b9a39, 0x61883c, 0x5b7f29, 0x689536];

// 以叶柄为原点，沿主脉折出两侧叶面。叶缘的法线和风摆偏离中脉，避免侧看时所有叶片都消失。
export function blade(patch, root, angle, slope, length, shade, wind, color, small = false) {
    const {sprays, rand} = patch;
    const axis = v(cos(angle), slope, sin(angle)).normalize();
    const side = v(-sin(angle), 0, cos(angle)).applyAxisAngle(axis, (rand() - 0.5) * 1.57);
    const normal = v().crossVectors(side, axis);
    const fold = 0.18 + rand() * 0.41;
    const width = length * ((small ? 0.541 : 0.41) + 0.093 * rand());
    const cell = rand() < 0.62 ? 0 : 0.5;
    const point = v(),
        dir = v();
    if (small) {
        // 沿中脉对折，省去叶柄和叶尖外的透明区域。
        const k = sprays.vertex(root, normal, 0.132, cell + 0.025, color, shade * 0.73, 0, wind, Sprig.leaf + 16);
        const tip = point.copy(root).addScaledVector(axis, length * 1.07);
        sprays.vertex(
            tip,
            normal,
            cell ? 0.085 : 0.106,
            cell + 0.249,
            color,
            shade * 1.17,
            0,
            wind + 0.009,
            Sprig.leaf + 16
        );
        for (const i of [-1, 1]) {
            dir.copy(normal)
                .addScaledVector(side, i * fold)
                .normalize();
            point
                .copy(root)
                .addScaledVector(axis, 0.64 * length)
                .addScaledVector(side, i * width)
                .addScaledVector(normal, -width * fold);
            sprays.vertex(point, dir, 0.125 + i * 0.123, cell + 0.147, color, shade, 0, wind + 0.005, Sprig.leaf + 16);
        }
        sprays.indices.push(k, k + 1, k + 2, k, k + 3, k + 1);
        return;
    }
    for (let i = -1; i <= 1; i++) {
        const across = i * width;
        const rise = -Math.abs(across) * fold;
        dir.copy(normal)
            .addScaledVector(side, i * fold)
            .normalize();
        for (let end = 0; end <= 1; end++) {
            point
                .copy(root)
                .addScaledVector(axis, length * end)
                .addScaledVector(side, across)
                .addScaledVector(normal, rise);
            // 两枚单叶的叶柄都稍偏右，从不透明的起点取样，让它贴在枝上。
            const u = i === 0 && !end ? 0.132 : 0.125 + i * 0.123;
            const w = cell + (end ? 0.248 : 0.017);
            const k = sprays.vertex(
                point,
                dir,
                u,
                w,
                color,
                shade * (0.83 + end * 0.27),
                0,
                wind + 0.009 * end,
                Sprig.leaf + 16
            );
            if (i > -1 && end) sprays.quad(k - 3, k - 2, k - 1, k);
        }
    }
}

// 细枝向上拱起，末端逐渐收细。叶柄和细枝从相同的位置、以相同的振幅随风摆动。
export function twig(patch, base, bend, tip, flex, scale = 1) {
    const {solid} = patch;
    const axis = v()
        .subVectors(tip || bend, base)
        .normalize();
    const side = v().crossVectors(axis, up).normalize();
    const start = solid.xyz.length / 3;
    const points = tip ? [base, bend] : [base];
    for (const [j, p] of points.entries()) {
        for (let i = 0; i < 3; i++) {
            const n = side.clone().applyAxisAngle(axis, (i * 2 * Math.PI) / 3);
            const point = p.clone().addScaledVector(n, scale * (0.014 - 0.005 * j));
            const k = solid.vertex(point, n, 0, 0, 0x765935, 0.91 + 0.09 * j, 0, flex[j], Surface.plain);
            if (j) {
                const next = i < 2 ? k + 1 : start + 3 * j;
                solid.quad(k - 3, next - 3, k, next);
            }
        }
    }
    const end = solid.vertex(tip || bend, axis, 0, 0, 0x765935, 1.09, 0, flex[points.length], Surface.plain);
    solid.indices.push(end - 3, end - 2, end, end - 2, end - 1, end, end - 1, end - 3, end);
}

// 只从原始木质骨架上选分叉点，避免新生的梢头又成为下一簇叶片的支点。
function scaffold({solid}) {
    const joints = [];
    for (let i = 0; i < solid.xyz.length; i += 3) joints.push(v().fromArray(solid.xyz, i));
    return (base) => {
        let nearest = 0,
            distance = Infinity;
        for (let j = 0; j < joints.length; j++) {
            const d = joints[j].distanceToSquared(base);
            if (d < distance) {
                nearest = j;
                distance = d;
            }
        }
        return {joint: joints[nearest], wind: solid.effects[4 * nearest + 1]};
    };
}

// 榛树的每组四个顶点定义一簇叶片的生长范围。保留原来的分枝与树冠轮廓，独立生成互生的单叶。
export function hazel(patch, shoots) {
    const {rand} = patch;
    const branch = scaffold(patch);
    for (let i = 0; i < shoots.length; i += 4) {
        const base = shoots[i].lerp(shoots[i + 1], 0.5);
        const tip = shoots[i + 2].lerp(shoots[i + 3], 0.5);
        const angle = Math.atan2(tip.z - base.z, tip.x - base.x);
        const size = base.distanceTo(tip);
        const {joint, wind} = branch(base);
        tip.lerp(base, 0.14);
        tip.y += (rand() - 0.4) * 0.64 * size;
        const bend = base.lerp(tip, 0.29);
        bend.y += (0.05 + 0.13 * rand()) * size;
        const flex = [wind, 0.029, 0.043];
        twig(patch, joint, bend, tip, flex);
        const count = 8 + Math.round(4 * size + rand() * 2);
        const tint = colors[Math.floor(rand() * colors.length)];
        const light = 0.61 + 0.083 * tip.y + 0.16 * rand();
        for (let j = 0; j < count; j++) {
            const t = (j + rand() * 0.5) / count;
            const u = 0.47 + t * 1.53;
            const k = Math.floor(u);
            const p = k === 0 ? v().lerpVectors(joint, bend, u) : v().lerpVectors(bend, tip, u - 1);
            const wind = flex[k] + (u - k) * (flex[k + 1] - flex[k]);
            const yaw = angle + (j % 2 ? 1 : -1) * (0.84 + rand() * 1.2 - 0.49 * t);
            const slope = 1.15 * rand() - 0.48 + 0.32 * sin(t * 5.6);
            const length = (0.208 + 0.1 * rand()) * (0.88 + 0.17 * size);
            blade(
                patch,
                p,
                yaw,
                slope,
                length,
                light * (0.81 + 0.28 * rand() + 0.19 * t),
                wind,
                tint,
                p.y > 2 || j % 3 !== 1
            );
        }
    }
}

// 白桦每簇的前九点是交叉叶面，后四点给出垂枝的范围。沿细枝螺旋长出单叶，侧枝分散在不同深度。
export function birch(patch, shoots) {
    const {rand} = patch;
    const branch = scaffold(patch);
    for (let i = 0; i < shoots.length; i += 13) {
        const base = shoots[i + 9].lerp(shoots[i + 10], 0.5);
        const end = shoots[i + 11].lerp(shoots[i + 12], 0.5);
        const {joint, wind} = branch(base);
        const yaw = Math.atan2(end.z - base.z, end.x - base.x);
        const length = base.distanceTo(end);
        const shade = 0.7 + 0.024 * base.y + rand() * 0.29;
        const tint = colors[Math.floor(rand() * colors.length)];
        const arch = joint.clone().lerp(base, 0.63);
        arch.y += 0.17 * length;
        twig(patch, joint, arch, base, [wind, 0.031, 0.044]);
        const low = base.y < 8;
        for (let j = 0; j < (low ? 3 : 2); j++) {
            const a = yaw + j * 2.4 + rand() * 0.8;
            const spread = length * (j ? 0.23 + 0.21 * rand() : 0.1);
            const root = j ? arch.clone().lerp(base, 0.34 + 0.28 * j) : base;
            const tip = base.clone().lerp(end, j ? 0.42 + 0.56 * rand() : 0.92 + 0.13 * rand());
            tip.x += cos(a) * spread;
            tip.z += sin(a) * spread;
            const elbow = root.clone().lerp(tip, 0.39);
            elbow.x += cos(a) * 0.18;
            elbow.z += sin(a) * 0.18;
            const flex = [j ? 0.031 + 0.013 * (0.34 + 0.28 * j) : 0.044, 0.068, 0.093];
            twig(patch, root, elbow, tip, flex);
            const count = (low ? 9 : 6) + Math.floor(root.distanceTo(tip) * 2);
            for (let k = 0; k < count; k++) {
                const t = (k + 0.25 + 0.65 * rand()) / count;
                const u = t * 2;
                const p = u < 1 ? v().lerpVectors(root, elbow, u) : v().lerpVectors(elbow, tip, u - 1);
                const w = u < 1 ? flex[0] + u * (flex[1] - flex[0]) : flex[1] + (u - 1) * (flex[2] - flex[1]);
                const size = (low ? 0.235 : 0.32) * (0.96 + 0.68 * rand()) * (1.06 - 0.29 * t);
                blade(
                    patch,
                    p,
                    a + k * 2.4,
                    1.1 * rand() - 0.61 - t * 0.67,
                    size,
                    shade * (0.82 + 0.3 * rand()),
                    w,
                    tint,
                    !low || k % 3 !== 0
                );
            }
        }
    }
}
