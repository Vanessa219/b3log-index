import {Surface, v} from "./geometry.js";

const {sin, cos} = Math;
const radial = (angle) => v(cos(angle), 0, sin(angle));

// 每片小叶沿中脉折出两翼，轮廓由几何体确定。斜看整株时不会有相交的透明平面一起越过裁剪阈值。
function leaflet(batch, root, span, width, color, light) {
    const side = v(-span.z, 0, span.x).normalize();
    const normal = v().crossVectors(side, span).normalize();
    const fold = 0.3 * width;
    const vertex = (t, u) => {
        const p = root.clone().addScaledVector(span, t).addScaledVector(side, u * width);
        p.y += fold * (4 * t * (1 - t) - Math.abs(u) * 0.65);
        const n = normal.clone().addScaledVector(side, u * 0.32).normalize();
        return batch.vertex(p, n, u, t, color, light * (0.8 + 0.18 * t), 1, 0, Surface.petal);
    };
    const a = vertex(0, 0);
    const mid = vertex(0.47, 0);
    const tip = vertex(1, 0);
    for (const sign of [-1, 1]) {
        const b = vertex(0.37, sign);
        const c = vertex(0.73, sign * 0.67);
        batch.indices.push(a, b, mid, b, c, mid, mid, c, tip);
    }
}

// 外圈老叶向外弯垂，内圈嫩叶直立。两侧羽片由下向上先扩展、再收尖。
function fern(patch, radius, height) {
    const {rand, solid} = patch;
    for (let i = 0; i < 14; i++) {
        const young = i / 14;
        const axis = radial(i * 2.4 + 0.27 * rand());
        const side = v(-axis.z, 0, axis.x);
        const reach = radius * (0.82 + 0.18 * rand()) * (1 - 0.81 * young);
        const tip = axis.clone().multiplyScalar(reach);
        tip.y = height * (0.12 + young * 0.76 + rand() * 0.2);
        const bend = axis.clone().multiplyScalar(reach * 0.33);
        bend.y = height * (0.41 + 0.24 * young + 0.13 * rand());
        const stem = patch.tube([v(), bend, tip], [0.005, 0.0035, 0.0006], 0x80984b, 3, 16);
        const tone = i < 6 ? 0x52752e : i < 11 ? 0x769435 : 0x91a644;
        for (let j = 3; j < 16; j++) {
            const t = j / 16;
            const root = stem.getPoint(t);
            const tangent = stem.getTangent(t);
            const length = reach * 0.16 + 0.039;
            for (const dir of [-1, 1]) {
                const size = length * sin(t * Math.PI) ** 0.66 * (0.86 + 0.22 * rand());
                const span = side.clone().multiplyScalar(dir * size).addScaledVector(tangent, size * (0.15 + 0.68 * t));
                span.y += (0.22 * rand() - 0.09) * size;
                leaflet(solid, root, span, 0.007 + 0.096 * size, tone, 0.79 + t * 0.36);
            }
        }
        leaflet(solid, stem.getPoint(0.94), stem.getTangent(0.93).multiplyScalar(0.084), 0.013, tone, 1.1);
    }
}

// 荨麻只有成对的对生叶。每节取两片叶基部的中点，茎和叶柄使用相同的风摆幅度。
export function nettleStems({sprays, solid}) {
    const {xyz, effects} = sprays;
    let last = 0;
    function ring(p, radius, wind, join) {
        const start = solid.count;
        for (let j = 0; j < 3; j++) {
            const normal = radial(j * Math.PI * 2 / 3);
            const point = p.clone().addScaledVector(normal, radius);
            const k = solid.vertex(point, normal, 0, 0, 0x839549, 0.78 + 0.29 * p.y, 0, wind, Surface.plain);
            if (join) {
                const next = start + (j + 1) % 3;
                solid.quad(k - 3, next - 3, k, next);
            }
        }
    }
    for (let i = 0; i < sprays.count; i += 8) {
        const node = v();
        let wind = 0;
        for (const k of [i + 2, i + 3, i + 6, i + 7]) {
            node.add(v().fromArray(xyz, 3 * k));
            wind += effects[k * 4 + 1];
        }
        node.multiplyScalar(0.25);
        if (!i || node.y < last) ring(v(node.x, -0.04, node.z), 0.006, 0, false);
        ring(node, 0.0056 - 0.0031 * node.y, wind * 0.25, true);
        last = node.y;
    }
}

function bilberry(patch, radius, height) {
    const {rand, solid} = patch;
    for (let i = 0; i < 12; i++) {
        const angle = i * 2.4 + rand() * 0.35;
        const axis = radial(angle);
        const root = axis.clone().multiplyScalar(radius * rand() * 0.31);
        const tip = axis.clone().multiplyScalar(radius * (0.14 + 0.58 * rand()));
        tip.y = height * (0.59 + 0.33 * rand());
        const stem = patch.tube([root, root.clone().lerp(tip, 0.4), tip], [0.004, 0.002, 0.001], 0x63532d, 3, 4);
        for (let j = 1; j <= 4; j++) {
            const a = angle + (j % 2 ? -1 : 1) * (0.6 + rand() * 1.34);
            const p = stem.getPoint(j / 4);
            const end = p.clone().addScaledVector(radial(a), radius * (0.21 + 0.32 * rand()));
            end.y += height * (0.08 + 0.18 * rand()) * (1 - j * 0.18);
            patch.limb(p, end, 0.0017, 0.0007, 0x657432, 3);
            const color = rand() > 0.61 ? 0x749337 : 0x50823c;
            for (let k = 0; k < 6; k++) {
                const origin = p.clone().lerp(end, 0.15 + k * 0.17);
                const span = radial(a + (k % 2 ? 1 : -1) * (1.35 - 0.13 * k) + 0.47 * rand());
                span.multiplyScalar(0.032 + rand() * 0.026);
                span.y = 0.039 * rand() - 0.013;
                leaflet(solid, origin, span, 0.013 + 0.006 * rand(), color, 0.54 + origin.y * 1.26 + 0.18 * rand());
            }
            if (j > 1 && rand() < 0.27) {
                const berry = p.clone().lerp(end, 0.68);
                berry.y -= 0.005;
                patch.oval(berry, 0.007, 0.006, 0.007, 0x34355d, 0, 5);
            }
        }
    }
}

// 保留原模型的占地和高度，按各顶点离根部的距离分配风摆，叶柄和主干在接点处同动。
export function understory(patch, name, radius, height) {
    if (name === "fern") fern(patch, radius, height);
    else bilberry(patch, radius, height);
    const {xyz, effects} = patch.solid;
    for (let i = 0; i < xyz.length; i += 3) {
        const reach = Math.hypot(xyz[i], xyz[i + 1], xyz[i + 2]);
        effects[(i / 3) * 4 + 1] = 0.033 * reach;
    }
}
