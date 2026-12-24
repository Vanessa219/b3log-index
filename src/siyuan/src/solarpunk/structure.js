import {axis} from "./route.js";
import {Block, finish, steel, v} from "./geometry.js";

// 桥拱和屋架按连续截面放样。截面坐标沿切线转动，焊缝、吊点和止水边共用同一个基准。
const satin = [0xc5c0ae, finish.metal];
const graphite = [0x465158, finish.metal];
const rim = [0x89938e, finish.metal];
const brass = [0xc39866, finish.metal];
function sweep(b, frames, profile) {
    b.loft(
        frames.length,
        profile.length,
        (i, j) => {
            const [x, y] = profile[j];
            return frames[i](x, y);
        },
        (_, j) => profile[j][2]
    );
}

// 外壳的下翼缘回折，内收的深色腹板与上翼缘间保留一条细阴缝。
const girder = [
    [-0.126, 0.138, satin],
    [-0.119, 0.152, satin],
    [-0.095, 0.163, satin],
    [0.095, 0.163, satin],
    [0.119, 0.152, satin],
    [0.126, 0.138, satin],
    [0.126, 0.104, rim],
    [0.111, 0.092, graphite],
    [0.107, 0.08, satin],
    [0.107, -0.084, satin],
    [0.105, -0.103, rim],
    [0.095, -0.117, brass],
    [0.087, -0.126, graphite],
    [0.084, -0.153, graphite],
    [0.072, -0.165, graphite],
    [-0.072, -0.165, graphite],
    [-0.084, -0.153, graphite],
    [-0.087, -0.126, brass],
    [-0.095, -0.117, rim],
    [-0.105, -0.103, satin],
    [-0.107, -0.084, satin],
    [-0.107, 0.08, graphite],
    [-0.111, 0.092, rim],
    [-0.126, 0.104, satin],
];

function bridgeFrame(s, side, scale = 1) {
    const at = (distance) => {
        const rise = Math.sin((Math.PI * (distance - 30.74)) / 29.52);
        return v(axis(distance) + side * (2.335 - 0.27 * rise * rise), -0.276 + 6.282 * rise, -distance);
    };
    const p = at(s);
    const tangent = at(s + 0.012)
        .sub(at(s - 0.012))
        .normalize();
    const lateral = tangent
        .clone()
        .cross(v(0, 1, 0))
        .normalize();
    const up = lateral.clone().cross(tangent);
    const width = scale * (1.16 - 0.19 * Math.sin((Math.PI * (s - 31)) / 29));
    return (x, y) =>
        p
            .clone()
            .addScaledVector(lateral, x * width)
            .addScaledVector(up, y * width);
}

function hanger(b, detail, side, s, deck) {
    const rib = bridgeFrame(s, side);
    const top = rib(0, -0.211);
    const toe = v(axis(deck) + side * 1.964, -0.135, -deck);
    const toward = (t) => top.clone().lerp(toe, t);
    const h = top.distanceTo(toe);
    b.rod(top, toe, 0.018, 0x677075, finish.metal);
    b.rod(rib(0, -0.124), top, 0.082, 0x394451, finish.metal, 0.055);
    for (const point of [top, toe]) {
        const x = point.x;
        const p = (d) => v(x + d * side, point.y, point.z);
        detail.rod(p(-0.078), p(0.078), 0.056, 0x4a5253, finish.metal, 0.056, 10);
        detail.rod(p(-0.079), p(-0.084), 0.041, 0xb28552, finish.metal, 0.002, 10);
    }
    const sleeve = (start, end, r, t, color) =>
        detail.rod(toward(start / h), toward(end / h), r, color, finish.metal, t);
    sleeve(0, 0.189, 0.052, 0.029, steel);
    sleeve(0.178, 0.217, 0.033, 0.033, 0x36434c);
    sleeve(h - 0.389, h - 0.32, 0.023, 0.042, 0x63727b);
    sleeve(h - 0.32, h - 0.092, 0.042, 0.042, 0x93988f);
    sleeve(h - 0.11, h, 0.036, 0.048, 0x374752);
    detail.box(toe.x, -0.215, toe.z, 0.167, 0.217, 0.153, 0x41505a, finish.metal);
    b.box(toe.x, -0.29, toe.z, 0.238, 0.185, 0.308, 0x889090, finish.metal);
}

export function arch(b, side) {
    const detail = (b.detail ??= new Block());
    const section = (s) => bridgeFrame(s, side);
    sweep(
        b,
        Array.from({length: 65}, (_, i) => section(30.74 + (29.52 * i) / 64)),
        girder
    );
    for (const end of [31, 60]) {
        const x = axis(end) + side * 2.35;
        const z = -end;
        b.slab(x, -0.842, z, 0.947, 0.522, 1.38, 0.179, 0x777d78, finish.mineral, 0.946);
        b.slab(x, -0.353, z, 0.764, 0.128, 1.123, 0.107, 0x323943, finish.metal);
        b.slab(x, -0.245, z, 0.704, 0.196, 0.99, 0.097, 0x697579, finish.metal, 0.91);
        b.box(x - side * 0.574, -0.603, z, 1.08, 0.432, 0.918, 0x687076, finish.metal);
        for (const dx of [-0.242, 0.242])
            for (const dz of [-0.312, 0.312])
                detail.rod(
                    v(x + dx, -0.077, z + dz),
                    v(x + dx, 0.005, z + dz),
                    0.042,
                    0xb9a482,
                    finish.metal,
                    0.019,
                    6
                );
    }
    for (const s of [33.4, 36.3, 39.2, 42.1, 48.9, 51.8, 54.7, 57.6]) {
        // 套箍和叉耳紧贴梁面，索从转轴中心引到桥面外侧的牛腿。
        sweep(
            detail,
            [-0.091, -0.078, -0.053, 0.053, 0.078, 0.091].map((d, i) =>
                bridgeFrame(s + d, side, [0.99, 1.086, 1.089, 1.089, 1.086, 0.99][i])
            ),
            girder.map(([x, y]) => [x, y, rim])
        );
        hanger(b, detail, side, s, s + Math.sign(s - 45.5) * Math.min(0.73, 0.13 * section(s)(0, 0).y));
    }
    if (side > 0) {
        // 冠部一道微拱的横撑，横向联结两根独立的箱梁。
        const crown = section(45.5)(0, 0);
        const span = crown.x - axis(45.5);
        const frames = Array.from({length: 17}, (_, i) => (x, y) => {
            const t = i / 8 - 1;
            return v(axis(45.5) + t * span, crown.y + 0.28 * (1 - t * t) + 0.648 * y, -45.5 + 0.683 * x);
        });
        sweep(b, frames, girder);
    }
}

// 椭圆屋面相邻两榀之间的檩条承接光伏板、玻璃和设备吊杆。
// 用实际分片的线性插值找屋面，靠近两侧时吊杆不会穿过玻璃。
export function canopy(b, glass, x, from, count, spacing, radius, height, lift) {
    const detail = (b.detail ??= new Block());
    const steps = 32;
    const arc = (i, s, offset = 0) => {
        const a = (Math.PI * i) / steps;
        const normal = v(-lift * Math.cos(a), radius * Math.sin(a), 0).normalize();
        return v(x - radius * Math.cos(a), height + lift * Math.sin(a), -s).addScaledVector(normal, offset);
    };
    const frame = (i, s) => (u, w) => arc(i, s, 0.82 * w).add(v(0, 0, u));
    const profile = girder.map(([a, c, material]) => [a, c, material === graphite ? rim : material]);
    const lit = [
        [0, 0.006, graphite],
        [0.051, 0, graphite],
        [0.042, -0.029, [0xffebc2, finish.trim]],
        [-0.042, -0.029, graphite],
        [-0.051, 0, graphite],
    ];
    for (let j = 0; j <= count; j++) {
        const s = from + j * spacing;
        const frames = Array.from({length: steps + 1}, (_, i) => frame(i, s));
        sweep(b, frames, profile);
        sweep(
            b,
            frames.slice(3, -3).map((f) => (u, w) => f(u, w - 0.16)),
            lit
        );
        for (const side of [-1, 1]) {
            const px = x + side * radius;
            const z = -s;
            const left = side < 0;
            // 站台外侧的立柱落在轨道梁下的横担上，种植舱直接落在底板上。
            if (from < 0) {
                const depth = left ? 1.763 : 0.621;
                const width = left ? 3.27 : 1.146;
                b.box(
                    px - (side * (width - 0.771)) / 2,
                    -depth + 0.192,
                    z,
                    width,
                    0.384,
                    0.746,
                    0x737e80,
                    finish.metal
                );
                b.slab(px, -depth + 0.349, z, 0.669, depth - 0.34, 0.661, 0.125, 0x737d79, finish.mineral);
            }
            b.slab(px, -0.016, z, 0.664, 0.112, 0.669, 0.105, 0x465057, finish.metal);
            b.slab(px, 0.096, z, 0.524, 0.591, 0.584, 0.158, 0x354248, finish.metal, 0.92);
            b.slab(px, 0.686, z, 0.504, 0.045, 0.562, 0.141, 0xb1804d, finish.metal);
            b.slab(px, 0.731, z, 0.457, height - 0.648, 0.521, 0.135, 0xc5c4b9, finish.metal, 0.69);
            b.slab(px, height - 0.161, z, 0.367, 0.208, 0.431, 0.091, 0x565c5d, finish.metal);
            const foot = v(px, height * 0.57, z);
            const tip = arc(left ? 4 : steps - 4, s, -0.036);
            b.rod(foot, tip, 0.127, 0xa9a795, finish.metal, 0.078, 10);
            for (const end of [foot, tip]) {
                detail.rod(
                    end.clone().add(v(0, 0, -0.154)),
                    end.clone().add(v(0, 0, 0.154)),
                    0.1,
                    0x46535a,
                    finish.metal,
                    0.1,
                    10
                );
                detail.rod(
                    end.clone().add(v(0, 0, 0.154)),
                    end.clone().add(v(0, 0, 0.171)),
                    0.061,
                    0xac9b78,
                    finish.metal,
                    0.01,
                    8
                );
            }
        }
        if (j === count) continue;
        for (let i = 0; i < steps; i++) {
            const d = s + spacing;
            const a = arc(i, s, 0.061),
                c = arc(i + 1, s, 0.061),
                e = arc(i + 1, d, 0.061),
                f = arc(i, d, 0.061);
            if (i % 2 === 0) {
                const p = arc(i, s, 0.024);
                b.box(p.x, p.y, -s - spacing / 2, 0.073, 0.108, spacing, 0x728083, finish.metal);
                if (i > 0) detail.box(p.x, p.y - 0.064, -s - 0.204, 0.119, 0.072, 0.174, 0x566369, finish.metal);
            }
            const panel = i % 8;
            // 站台西侧留一段连续采光带，越过轨道可以看见商街的斜切屏。
            const skylight = from < 0 && s > -1 && (i === 10 || i === 11);
            if ((panel === 2 || panel === 3) && !skylight) {
                const u = (panel - 2) * 0.5;
                b.quad(a, c, e, f, 0x20476a, finish.solar, u, 0, u + 0.5, 1);
            } else glass.quad(a, c, e, f, 0x81cddd, finish.glass);
        }
    }
    // 吊杆顶端夹在两根邻近的檩条之间，底端收进标牌或灯箱的铝型材。
    return (px, s, h) => {
        const k = (Math.acos(Math.min(1, Math.max(-1, (x - px) / radius))) * steps) / Math.PI;
        const lo = Math.min(steps - 2, 2 * Math.floor(k * 0.5));
        const left = arc(lo, s),
            right = arc(lo + 2, s);
        const roof = left.clone().lerp(right, (px - left.x) / (right.x - left.x));
        b.rod(left, right, 0.036, 0x606a6a, finish.metal);
        b.rod(v(px, h, -s), roof, 0.021, 0x364249, finish.metal);
        detail.slab(px, h, -s, 0.091, 0.113, 0.096, 0.031, 0x7b8480, finish.metal);
        detail.slab(px, roof.y - 0.122, -s, 0.079, 0.105, 0.081, 0.028, 0x8f9288, finish.metal);
    };
}
