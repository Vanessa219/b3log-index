import {MathUtils} from "three";
import {tau} from "../forest/math.js";
import {Block, finish, gold, ice, ink, ivory, steel, v} from "./geometry.js";
import {gardens} from "./gardens.js";
import {sign} from "./signs.js";

const {sin, cos} = Math;
const {metal, ceramic: paint, trim, lamp} = finish;
const rubber = 0x1c2026,
    gasket = 0x172936,
    aluminium = 0xb7c6cc;
const sides = [-1, 1];

// 机壳由不同长宽、偏心量和圆角的截面放样，接缝、玻璃和喷漆共享轮廓。
function housing(b, rows, round = 0.8, coating = paint) {
    const corner = (t) => Math.sign(t) * Math.pow(Math.abs(t), round);
    b.loft(
        rows.length,
        32,
        (i, j) => {
            const [y, rx, rz, , , z = 0] = rows[i];
            const a = (tau * j) / 32;
            return v(rx * corner(sin(a)), y, z + rz * corner(cos(a)));
        },
        (i) => [rows[i][3], rows[i][4] ?? coating]
    );
}

// 镜筒、压圈和凹入的玻璃各有深度。圆盘使用独立 UV，传感器的视差随观察角度变化。
function camera(b, x, y, z, r, tint) {
    for (const [a, end, r1, r2, tone, type] of [
        [-0.65, 0.02, 1.22, 1.18, rubber, 0],
        [0.02, 0.09, 1.18, 1.09, aluminium, metal],
        [0.09, 0.2, 1.09, 1.02, gasket, metal],
        [0.2, 0.201, 1.02, 0.94, tint, trim],
        [0.2, 0.112, 0.94, 0.89, ink, metal],
    ])
        b.rod(v(x, y, z + a * r), v(x, y, z + end * r), r1 * r, tone, type, r2 * r, 24);
    const uv = (u, t) =>
        b.point(
            v(x + 0.9 * r * u, y + 0.9 * r * t, z + 0.115 * r),
            v(0, 0, 1),
            tint,
            finish.optic,
            0.5 + 0.5 * u,
            0.5 + 0.5 * t
        );
    const k = b.xyz.length / 3;
    uv(0, 0);
    for (let j = 0; j <= 24; j++) {
        const a = (tau * j) / 24;
        uv(cos(a), sin(a));
        if (j) b.faces.push(k, k + j, k + j + 1);
    }
}

// 防滑胎、金属轮辋和嵌入式轮毂。轮辐由实际滚过的距离驱动，转子与底盘一次绘制。
function wheel(b, side, x, z, r, accent) {
    const rim = [
        [-0.68, 0.04],
        [-0.68, 0.81],
        [-0.58, 0.96],
        [-0.46, 1],
        [-0.34, 1],
        [-0.32, 0.97],
        [-0.29, 1],
        [-0.17, 1],
        [-0.07, 0.96],
        [0, 0.76],
        [-0.02, 0.68],
        [-0.067, 0.61],
        [-0.067, 0.02],
    ];
    b.loft(
        rim.length,
        32,
        (i, j) => {
            const a = (side * tau * j) / 32,
                [offset, scale] = rim[i];
            // 胎面在负载下压扁，轮毂仍绕圆心转。底盘离路面约三毫米。
            const height = r + scale * r * cos(a);
            const y = Math.max(-0.003, height - 0.054 * r * (1 - Math.min(1, height / (0.25 * r))));
            return v(side * (x + offset * r), y, z + scale * r * sin(a));
        },
        (i) => (i < 9 ? [0x262a2c, finish.tyre] : i === 9 ? [aluminium, metal] : i === 10 ? [accent, paint] : [gasket]),
        () => side * r
    );
    const blade = (a, d) => v(side * (x - 0.031 * r), r + d * r * cos(a), z + d * r * sin(a));
    for (let j = 0; j < 6; j++) {
        const a = (tau * j) / 6;
        b.quad(
            blade(a - 0.27, 0.1),
            blade(a + 0.26, 0.1),
            blade(a + 0.54, 0.65),
            blade(a + 0.201, 0.65),
            aluminium,
            finish.spoke,
            r,
            z,
            r,
            z
        );
    }
    b.ball(side * x, r, z, 0.087 * r, 0.26 * r, 0.26 * r, accent, metal);
    b.ball(side * (x + 0.071 * r), r, z, 0.036 * r, 0.105 * r, 0.105 * r, steel, metal);
}

function chassis(b, x, span, r, accent) {
    b.axles = {x, span, r};
    b.slab(0, r * 0.68, 0, 2 * x - r * 1.47, r * 1.04, span * 2 + r * 1.39, 0.079, gasket, metal);
    for (const side of sides)
        for (const axle of sides) {
            const z = span * axle;
            b.rod(
                v(side * (x - 0.135), r * 1.71, z - 0.051 * axle),
                v(side * (x - 0.053), r, z),
                0.033,
                steel,
                metal,
                0.021
            );
            wheel(b, side, x, z, r, accent);
        }
}

function vehicle(place, body, width, depth) {
    const root = place(body, false);
    const part = (block, x, y, z, parent = root) => {
        const mesh = place(block, false);
        parent.add(mesh);
        mesh.position.set(x, y, z);
        mesh.layers.enable(2);
        return mesh;
    };
    let distance = 0;
    root.layers.enable(2);
    root.onBeforeRender = (_renderer, _scene, _camera, _geometry, material) => {
        if (!material.uniforms?.odometer) return;
        material.uniforms.odometer.value = distance;
        material.uniformsNeedUpdate = true;
    };
    const shade = new Block();
    const p = (u, w) => v(width * u * 0.83, 0.006, depth * w * 0.836);
    shade.quad(p(-1, -1), p(-1, 1), p(1, 1), p(1, -1), 0, finish.shadow);
    if (body.axles) {
        const {x, span, r} = body.axles;
        for (const i of sides)
            for (const j of sides) {
                const q = (u, w) => v((x - r * 0.34) * i + u * r * 1.133, 0.004, span * j + r * w * 1.27);
                shade.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), 0xffffff, finish.shadow);
            }
    }
    root.add(place(shade, false, true, false));
    return {
        root,
        part,
        roll(metres) {
            distance = metres;
        },
    };
}

function sensor(color, tint, wide) {
    const b = new Block();
    const k = wide ? 1 : 0.775;
    housing(
        b,
        [
            [-0.137, 0.015, 0.015, gasket],
            [-0.13, 0.191, 0.128, gasket, metal],
            [-0.101, 0.246, 0.164, color],
            [-0.081, 0.26, 0.179, gasket, metal],
            [-0.074, 0.261, 0.181, 0x0a1928, finish.autoGlass],
            [0.062, 0.261, 0.18, gasket, metal],
            [0.071, 0.261, 0.179, color],
            [0.093, 0.25, 0.171, color],
            [0.132, 0.193, 0.133, color],
            [0.145, 0.108, 0.082, color],
            [0.149, 0.001, 0.001],
        ],
        0.704,
        finish.lid
    );
    camera(b, wide ? -0.053 : 0, 0, 0.184, 0.071, tint);
    if (wide) {
        // 传感器上盖的测距窗、遮光眉和两侧的固定耳。
        b.lathe(
            0,
            -0.029,
            [
                [0.076, 0.137, gasket, metal],
                [0.077, 0.147, steel, metal],
                [0.072, 0.15, ink, finish.autoGlass],
                [0.071, 0.178, gasket, metal],
                [0.074, 0.182, 0xc5d2d1, finish.lid],
                [0.063, 0.192, aluminium, finish.lid],
                [0.001, 0.193],
            ],
            24
        );
        for (let k = -3; k <= 3; k++)
            b.ball(k * 0.014, 0.164, 0.036, 0.003, 0.005, 0.003, k === 0 ? tint : gasket, k === 0 ? trim : metal, 5);
        b.slab(0, 0.067, 0.124, 0.354, 0.009, 0.123, 0.046, 0x303e47, metal, 0.97);
        b.slab(0, 0.076, 0.119, 0.338, 0.015, 0.127, 0.046, 0xb5c3c2, finish.lid, 0.938);
        for (const side of sides) {
            for (const z of [-0.083, 0.044]) b.ball(0.231 * side, 0.101, z, 0.009, 0.004, 0.009, gasket, metal, 7);
            for (let i = 0; i < 4; i++) {
                const a = (tau * (i + 0.5)) / 4;
                b.ball(
                    side * 0.282,
                    -0.005 + 0.044 * sin(a),
                    -0.025 + 0.044 * cos(a),
                    0.005,
                    0.004,
                    0.004,
                    gasket,
                    metal,
                    5
                );
            }
        }
        camera(b, 0.084, 0.016, 0.178, 0.035, 0x91daff);
        b.box(0.092, -0.042, 0.18, 0.109, 0.015, 0.019, tint, finish.indicator);
    }
    for (const side of sides) {
        b.rod(v(side * 0.236, -0.005, -0.025), v(side * 0.275, -0.005, -0.025), 0.066, ink, metal, 0.055, 14);
        b.ball(side * 0.275, -0.005, -0.025, 0.009, 0.051, 0.051, steel, metal, 12);
        b.ball(side * 0.283, -0.005, -0.025, 0.003, 0.033, 0.033, color, paint, 10);
        b.ball(side * 0.287, -0.005, -0.025, 0.003, 0.012, 0.012, tint, lamp);
        b.box(side * 0.171, 0.019, 0.158, 0.037, 0.013, 0.017, tint, trim);
        if (!wide) b.box(side * 0.133, -0.012, 0.168, 0.061, 0.019, 0.012, tint, finish.indicator);
    }
    for (let i = -3; i <= 3; i++) b.box(i * 0.023, -0.009, -0.177, 0.011, 0.071, 0.012, ink, metal);
    b.box(0, 0.079, -0.174, 0.117, 0.012, 0.011, tint, finish.indicator);
    const g = b.geometry();
    if (!wide) g.scale(k, k, k);
    return g;
}

function nameplate(b, index, y, z, w) {
    b.slab(0, y - 0.14 * w, z - 0.028, w * 1.08, w * 0.28, 0.071, 0.031, gasket, metal);
    sign(b, index, 0, y, z + 0.009, w);
}

// 按壳体的同一截面放置可拆卸盖板、密封条和保护杠，避免配件悬空。
function fittings(b, profile) {
    const at = (y, a, gap = 0.002) => {
        const i = profile.findIndex((r) => r[0] >= y);
        const [lo, w, d, , , z = 0] = profile[i - 1],
            [hi, x, h, , , s = 0] = profile[i];
        const t = (y - lo) / (hi - lo);
        const radius = (u, r, q) => Math.sign(u) * Math.abs(u) ** 0.8 * (r + (q - r) * t + gap);
        return v(radius(sin(a), w, x), y, radius(cos(a), d, h) + z + (s - z) * t);
    };
    const strip = (a, end, lo, hi, color, kind, gap) => {
        const n = Math.ceil((end - a) * 5.1);
        for (let i = 0; i < n; i++) {
            const u = a + ((end - a) * i) / n,
                r = a + ((end - a) * (i + 1)) / n;
            b.quad(at(lo, u, gap), at(hi, u, gap), at(hi, r, gap), at(lo, r, gap), color, kind);
        }
    };
    for (const side of sides) {
        const angle = 0.596 * side;
        const heights = [0.39, 0.448, 0.535, 0.668, 0.732, 0.811];
        for (let i = 1; i < heights.length; i++) {
            b.rod(at(heights[i - 1], angle), at(heights[i], angle), 0.0023, 0x3d474d, metal, 0.0022, 4);
            b.rod(at(heights[i - 1], 2.23 * side), at(heights[i], 2.23 * side), 0.0023, 0x343942, metal, 0.0022, 4);
        }
        for (const y of [0.418, 0.794]) {
            const p = at(y, 0.72 * side, 0.003);
            b.ball(p.x, p.y, p.z, 0.006, 0.006, 0.006, steel, metal, 6);
        }
        for (let j = 0; j < 6; j++) {
            const angle = side * (0.973 + j * 0.068);
            b.rod(at(0.412, angle), at(0.479, angle), 0.006, gasket, metal, 0.004, 5);
        }
        const p = at(0.298, side * 0.279, 0.008);
        b.rod(v(p.x, p.y, p.z - 0.012), v(p.x, p.y, p.z + 0.005), 0.027, rubber, metal, 0.023, 14);
        b.ball(p.x, p.y, p.z + 0.006, 0.019, 0.019, 0.005, ink, finish.autoGlass, 10);
        b.ball(p.x, p.y, p.z + 0.011, 0.008, 0.008, 0.003, 0x4c5367, metal, 8);
        b.rod(v(side * 0.196, 0.716, 0.043), v(side * 0.232, 0.716, 0.043), 0.027, ink, metal, 0.021, 12);
        b.ball(side * 0.229, 0.716, 0.043, 0.008, 0.015, 0.015, 0xc78950, metal, 9);
    }
    strip(-Math.PI, Math.PI, 0.354, 0.372, rubber, metal, 0.006);
    strip(-Math.PI, Math.PI, 0.363, 0.368, 0x535960, metal, 0.007);
    strip(-0.691, 0.691, 0.222, 0.244, 0x718584, metal, 0.007);
    strip(-0.629, 0.629, 0.228, 0.235, ice, trim, 0.008);
    strip(-0.451, 0.451, 0.441, 0.524, 0xcdd4ce, paint, 0.003);
    strip(-0.391, 0.391, 0.462, 0.465, steel, metal, 0.005);
    strip(-0.32, 0.32, 0.484, 0.496, 0x667884, metal, 0.006);
    // 声学开孔和状态指示条彼此错开，机身两边留出抓握位置。
    for (let j = 0; j < 12; j++) {
        const p = at(0.546, (j - 5.5) * 0.048, 0.003);
        b.ball(p.x, p.y, p.z, 0.0026, 0.0026, 0.003, 0x2b363a, metal, 5);
    }
    strip(-Math.PI, Math.PI, 0.805, 0.813, gasket, metal, 0.003);
    strip(-Math.PI, Math.PI, 0.94, 0.948, steel, metal, 0.002);
}

export function guide(place) {
    const b = new Block(),
        coat = 0x277b78;
    chassis(b, 0.294, 0.189, 0.117, coat);
    const profile = [
        [0.137, 0.18, 0.212, ink, metal],
        [0.186, 0.317, 0.301, ink, metal],
        [0.221, 0.344, 0.316, ice, trim],
        [0.237, 0.345, 0.317, coat],
        [0.286, 0.35, 0.318, coat],
        [0.366, 0.319, 0.288, gasket],
        [0.381, 0.311, 0.281, ivory],
        [0.535, 0.223, 0.21, ivory],
        [0.668, 0.206, 0.181, ivory],
        [0.814, 0.235, 0.206, ivory, paint, 0.01],
        [0.904, 0.267, 0.231, coat, paint, 0.021],
        [0.942, 0.256, 0.213, coat, paint, 0.024],
        [0.986, 0.203, 0.153, ink, metal, 0.02],
        [0.971, 0.186, 0.147, 0x3b484c, metal, 0.021],
        [0.982, 0.153, 0.126, gasket, metal, 0.009],
        [0.992, 0.001, 0.001],
    ];
    housing(b, profile);
    fittings(b, profile);
    b.lathe(
        0,
        0,
        [
            [0.086, 0.967, rubber, metal],
            [0.121, 0.994, rubber, metal],
            [0.118, 1.011, steel, metal],
            [0.108, 1.017, 0x616c73, metal],
            [0.103, 1.047, gasket, metal],
            [0.097, 1.059, steel, metal],
            [0.076, 1.089, steel, metal],
            [0.057, 1.157],
        ],
        24
    );
    for (let j = 0; j < 4; j++)
        b.slab(
            0,
            1.039 + 0.017 * j,
            0,
            0.217 - j * 0.01,
            0.009,
            0.217 - j * 0.01,
            0.1,
            j === 1 ? ice : steel,
            j === 1 ? trim : metal
        );
    b.slab(0, 0.736, 0.197, 0.418, 0.152, 0.108, 0.04, 0x718184, metal, 0.979);
    b.slab(0, 0.743, 0.217, 0.41, 0.127, 0.077, 0.035, 0x293543, metal);
    nameplate(b, 13, 0.806, 0.253, 0.389);
    b.box(0, 0.754, 0.264, 0.347, 0.004, 0.005, 0x697781, metal);
    for (const x of [-0.197, 0.197]) b.ball(x, 0.803, 0.257, 0.004, 0.004, 0.003, 0x83918c, metal, 5);
    // 读卡槽、回执口、维护锁和分列的散热口。
    b.slab(0, 0.611, 0.174, 0.226, 0.102, 0.116, 0.048, gasket, metal);
    b.slab(0, 0.663, 0.239, 0.19, 0.018, 0.107, 0.027, 0x607070, metal);
    b.slab(0, 0.677, 0.239, 0.164, 0.009, 0.094, 0.019, 0x183d4c, finish.autoGlass);
    b.box(0, 0.685, 0.247, 0.109, 0.004, 0.026, 0x72efde, finish.indicator);
    b.box(0, 0.664, 0.296, 0.106, 0.005, 0.004, ice, trim);
    for (const side of sides) {
        b.box(side * 0.104, 0.645, 0.226, 0.009, 0.055, 0.028, aluminium, metal);
        b.ball(side * 0.087, 0.624, 0.225, 0.006, 0.006, 0.005, 0xc59d6d, metal, 6);
    }
    b.box(0, 0.626, 0.235, 0.143, 0.018, 0.052, rubber);
    for (const side of sides) {
        b.ball(side * 0.236, 0.858, 0.039, 0.03, 0.05, 0.052, steel, metal);
        b.ball(side * 0.26, 0.858, 0.039, 0.011, 0.034, 0.034, coat, paint);
        for (let j = 0; j < 5; j++) b.box(side * 0.219, 0.536 + j * 0.018, -0.047, 0.017, 0.008, 0.105, gasket);
        b.ball(0.132 * side, 0.292, 0.292, 0.027, 0.02, 0.011, ice, lamp);
    }
    b.box(0, 0.632, -0.185, 0.162, 0.046, 0.018, gasket);
    b.box(0, 0.632, -0.196, 0.145, 0.024, 0.012, ice, finish.indicator);
    const unit = vehicle(place, b, 0.74, 0.71);
    const head = unit.part(sensor(ivory, ice, true), 0, 1.225, 0.011);
    return {...unit, head};
}

// 低底盘行李车的测距模组在前保险杠上，货物可以从上面整件取下。
export function porter(place) {
    const b = new Block();
    const brass = 0xbf995d,
        band = 0xce9251,
        tint = 0xffd19b,
        coat = 0x35635f;
    chassis(b, 0.268, 0.189, 0.106, band);
    housing(
        b,
        [
            [0.104, 0.165, 0.191, gasket, metal],
            [0.145, 0.251, 0.299, gasket, metal],
            [0.165, 0.266, 0.312, band],
            [0.177, 0.266, 0.313, ivory],
            [0.192, 0.268, 0.316, ivory],
            [0.268, 0.264, 0.312, ivory],
            [0.293, 0.251, 0.308, rubber],
            [0.31, 0.246, 0.28, steel, metal],
            [0.321, 0.242, 0.267, gasket],
            [0.324, 0.01, 0.01],
        ],
        0.554
    );
    b.slab(0, 0.196, 0.301, 0.417, 0.08, 0.066, 0.033, gasket, metal);
    nameplate(b, 14, 0.24, 0.343, 0.239);
    for (const side of sides) {
        camera(b, side * 0.161, 0.237, 0.334, 0.028, tint);
        b.slab(side * 0.232, 0.305, 0, 0.028, 0.063, 0.442, 0.013, steel, metal);
        b.box(side * 0.252, 0.268, 0.059, 0.034, 0.021, 0.201, gasket);
        b.box(side * 0.267, 0.267, 0.06, 0.007, 0.012, 0.161, tint, finish.indicator);
        b.box(side * 0.152, 0.226, -0.311, 0.094, 0.021, 0.012, 0xfa6349, lamp);
        for (const k of [-1, 1]) {
            b.slab(side * 0.192, 0.324, k * 0.181, 0.052, 0.072, 0.072, 0.024, 0x1c2630, metal);
            b.box(side * 0.22, 0.366, k * 0.181, 0.013, 0.027, 0.054, band, metal);
        }
    }

    // 帆布旅行箱：端部鼓起，拉链缝、压条、提手与织带绕过圆角。
    const cloth = finish.canvas,
        leather = finish.leather;
    housing(
        b,
        [
            [0.327, 0.174, 0.14, 0x27292b],
            [0.352, 0.204, 0.163, coat],
            [0.386, 0.212, 0.171, coat],
            [0.511, 0.213, 0.176, coat],
            [0.758, 0.206, 0.17, coat],
            [0.821, 0.201, 0.16, coat],
            [0.845, 0.186, 0.143, coat],
            [0.853, 0.122, 0.096, coat],
            [0.855, 0.01, 0.01],
        ],
        0.398,
        cloth
    );
    for (const side of sides) {
        const x = side * 0.132;
        b.rod(v(x, 0.364, -0.166), v(x, 0.835, -0.166), 0.013, 0x2a3740, metal);
        b.rod(v(x, 0.812, -0.166), v(x, 1.076, -0.166), 0.008, aluminium, metal);
        b.rod(v(x, 0.988, -0.166), v(x, 1.074, -0.166), 0.006, ink, metal);
        b.rod(v(x, 1.065, -0.166), v(x - side * 0.018, 1.091, -0.166), 0.013, rubber, metal);
        b.box(side * 0.209, 0.576, -0.016, 0.012, 0.438, 0.023, rubber, cloth);
        for (const k of [-1, 1]) {
            const z = k * 0.108;
            b.ball(side * 0.182, 0.372, z, 0.034, 0.051, 0.061, 0x533726, leather);
            b.ball(side * 0.17, 0.802, z, 0.036, 0.041, 0.057, 0x623c26, leather);
        }
        b.box(x, 0.582, 0.175, 0.033, 0.456, 0.016, 0x613925, leather);
        b.box(x, 0.827, 0.149, 0.033, 0.018, 0.085, 0x613925, leather);
        b.box(x, 0.852, 0.022, 0.033, 0.018, 0.228, 0x69412b, leather);
        for (const k of [-1, 1])
            b.rod(v(x + 0.012 * k, 0.394, 0.184), v(x + 0.012 * k, 0.794, 0.184), 0.0015, 0xcda589, leather, 0.0015, 4);
        b.box(x, 0.652, 0.186, 0.045, 0.048, 0.012, brass, metal);
        b.box(x, 0.652, 0.194, 0.03, 0.032, 0.008, 0x513625, leather);
        b.box(x, 0.648, 0.2, 0.033, 0.008, 0.007, brass, metal);
        for (const y of [0.419, 0.69, 0.758]) b.ball(x, y, 0.184, 0.004, 0.004, 0.004, brass, metal, 6);
        b.rod(v(side * 0.073, 0.842, 0), v(side * 0.053, 0.895, 0), 0.012, 0x70422b, leather);
        b.box(side * 0.078, 0.852, 0, 0.036, 0.019, 0.041, brass, metal);
    }
    b.rod(v(-0.061, 0.894, 0), v(0.061, 0.894, 0), 0.014, 0x543523, leather);
    b.rod(v(-0.118, 1.088, -0.166), v(0.118, 1.088, -0.166), 0.017, rubber, metal, 0.017, 12);
    b.slab(0, 0.402, 0.175, 0.211, 0.185, 0.054, 0.021, 0x335954, cloth, 0.978);
    b.slab(0, 0.575, 0.178, 0.216, 0.015, 0.059, 0.022, 0x533726, leather);
    b.box(0.075, 0.552, 0.207, 0.014, 0.048, 0.007, brass, metal);
    b.box(-0.044, 0.529, 0.205, 0.071, 0.043, 0.007, 0x845431, leather);
    // 绑在提手上的纸质行李牌。
    b.rod(v(-0.109, 1.088, -0.164), v(-0.147, 0.949, -0.108), 0.003, 0x846040, leather, 0.003, 5);
    b.box(-0.157, 0.923, -0.104, 0.059, 0.113, 0.007, 0xe1d5b4);
    b.box(-0.157, 0.955, -0.099, 0.056, 0.022, 0.006, band, paint);
    for (let j = 0; j < 6; j++) b.box(-0.178 + 0.008 * j, 0.896, -0.099, 0.002 + (j % 3) * 0.001, 0.028, 0.005, ink);
    return vehicle(place, b, 0.576, 0.684);
}

// 种植舱沿线运送活体苗。透明圆筒、营养槽和补光灯固定在防振底座上。
export function seedCarrier(place, seed) {
    const plants = gardens(125 + seed);
    const b = new Block(),
        shell = new Block();
    const coat = [0xd8962f, 0x427c68, 0x477597][seed],
        tint = 0xc4ff96;
    chassis(b, 0.256, 0.143, 0.109, coat);
    housing(b, [
        [0.13, 0.134, 0.144, rubber],
        [0.19, 0.24, 0.241, ink, metal],
        [0.218, 0.251, 0.246, ivory],
        [0.251, 0.253, 0.253, coat],
        [0.365, 0.241, 0.236, coat],
        [0.408, 0.235, 0.232, gasket, metal],
        [0.423, 0.229, 0.229, ivory],
        [0.481, 0.216, 0.216, ink],
        [0.502, 0.188, 0.188, 0x4a5131],
        [0.507, 0.001, 0.001],
    ]);
    nameplate(b, 15, 0.327, 0.254, 0.275);
    for (const k of sides) {
        b.box(0.131 * k, 0.228, 0.205, 0.052, 0.021, 0.028, ice, trim);
        b.box(0.154 * k, 0.246, -0.184, 0.066, 0.019, 0.023, 0xe84224, lamp);
        b.rod(v(0.199 * k, 0.427, -0.079), v(0.199 * k, 1.018, -0.079), 0.023, steel, metal, 0.014);
        b.rod(v(0.192 * k, 0.486, -0.062), v(0.192 * k, 0.983, -0.062), 0.007, tint, lamp);
        b.box(0.227 * k, 0.332, 0.002, 0.039, 0.079, 0.142, gasket);
        for (let i = -1; i <= 1; i++)
            b.box(
                0.247 * k,
                0.334 + i * 0.021,
                0.002,
                0.006,
                0.009,
                0.128,
                i === 1 ? tint : steel,
                i === 1 ? trim : metal
            );
    }
    // 限定玻璃光泽，让车窗后仍能看清植株。
    shell.rod(v(0, 0.452, 0), v(0, 1.011, 0), 0.211, 0x96c8be, finish.glass, 0.206, 32);
    const start = b.count;
    plants.crop(b, 0, 0.5, -0.044, 0.384, [4, 9, 12][seed]);
    plants.crop(b, -0.083, 0.5, 0.076, 0.204, [1, 14, 6][seed]);
    plants.crop(b, 0.061, 0.5, 0.087, 0.228, [3, 15, 2][seed]);
    // 苗叶靠近舱壁时逐渐收拢，给玻璃和顶盖内衬留出间隙。
    const p = b.xyz;
    for (let i = start * 3; i < p.length; i += 3) {
        const r = Math.hypot(p[i], p[i + 2]);
        if (r > 0.157) {
            const scale = (0.201 - 0.044 * Math.exp((0.157 - r) / 0.044)) / r;
            p[i] *= scale;
            p[i + 2] *= scale;
        }
        if (p[i + 1] > 0.912) p[i + 1] = 0.971 - 0.059 * Math.exp((0.912 - p[i + 1]) / 0.059);
    }
    b.lathe(0, 0, [
        [0, 0.981, gasket, metal],
        [0.21, 0.981, gasket, metal],
        [0.216, 0.986, tint, trim],
        [0.217, 1.001, gasket, metal],
        [0.223, 1.006, coat, paint],
        [0.222, 1.023, coat, paint],
        [0.21, 1.046, ivory, paint],
        [0.201, 1.06, ivory, paint],
        [0.178, 1.074, ivory, paint],
        [0.091, 1.079, gasket, metal],
        [0.075, 1.085, ink, metal],
        [0.071, 1.16],
    ], 32);
    const sight = new Block();
    housing(sight, [
        [-0.069, 0, 0, gasket, metal],
        [-0.069, 0.127, 0.099, gasket, metal],
        [-0.062, 0.151, 0.12, ink, finish.autoGlass],
        [-0.043, 0.16, 0.127, ink, finish.autoGlass],
        [0.048, 0.16, 0.127, ink, finish.autoGlass],
        [0.06, 0.158, 0.125, gasket, metal],
        [0.064, 0.16, 0.127, ivory],
        [0.079, 0.151, 0.12, ivory],
        [0.094, 0.129, 0.102, ivory],
        [0.101, 0.087, 0.065, ivory],
        [0.104, 0, 0],
    ], 0.717, finish.lid);
    camera(sight, 0, 0, 0.137, 0.057, tint);
    for (const k of sides) sight.box(k * 0.108, 0.004, 0.121, 0.049, 0.019, 0.022, tint, finish.indicator);
    sight.box(0, -0.012, -0.13, 0.164, 0.018, 0.013, tint, finish.indicator);
    const unit = vehicle(place, b, 0.539, 0.522);
    const glass = place(shell, false, true, false);
    // 内层保护罩在车厢外窗之前绘制。
    glass.renderOrder = -1;
    unit.root.add(glass);
    const head = unit.part(sight, 0, 1.193, 0);
    return {...unit, head};
}

// 低底盘巡检车。宽基线光学组件安装在前轴上方，后舱带天线和两侧警示条。
// 配送箱的双层隔热内胆绕仓口折返，箱盖的局部原点落在后铰链轴上。
export function deliveryCart(place) {
    const b = new Block();
    const amber = 0xe5a039;
    chassis(b, 0.326, 0.229, 0.138, amber);
    housing(
        b,
        [
            [0.143, 0.202, 0.292, ink, metal],
            [0.172, 0.231, 0.321, gasket, metal],
            [0.193, 0.249, 0.348, aluminium, metal],
            [0.209, 0.252, 0.356, ivory],
            [0.323, 0.265, 0.371, ivory],
            [0.392, 0.272, 0.377, 0xe3e0d3],
            [0.424, 0.269, 0.376, gasket, metal],
            [0.429, 0.265, 0.366, aluminium, metal],
            [0.438, 0.271, 0.375, ink, metal],
            [0.474, 0.276, 0.38, ink, metal],
            [0.484, 0.271, 0.377, gasket],
            [0.486, 0.005, 0.005],
        ],
        0.51
    );
    housing(
        b,
        [
            [0.471, 0.254, 0.369, ink, metal],
            [0.478, 0.278, 0.388, 0x354553, metal],
            [0.495, 0.281, 0.391, 0x324755, metal],
            [0.65, 0.276, 0.385, 0x354552, metal],
            [0.672, 0.269, 0.377, aluminium, metal],
            [0.675, 0.243, 0.35, rubber],
            [0.665, 0.228, 0.332, 0x565f5e, metal],
            [0.487, 0.227, 0.33, 0x565b5a, metal],
            [0.484, 0.001, 0.001],
        ],
        0.452
    );
    // 镜头位于缓冲框内。左右示廓灯带有独立的扩散罩和细分隔。
    b.casing(0, 0.584, 0.383, 0.357, 0.103, 0.039, 0.018, gasket);
    camera(b, 0, 0.589, 0.406, 0.026, ice);
    for (const side of sides) {
        const x = 0.108 * side;
        b.casing(x, 0.589, 0.401, 0.094, 0.051, 0.015, 0.006, 0x425966);
        for (let j = -1; j <= 1; j++) b.casing(x + 0.022 * j, 0.59, 0.409, 0.017, 0.022, 0.007, 0.003, 0xd9fcf8, trim);
        b.casing(side * 0.269, 0.538, 0, 0.031, 0.082, 0.408, 0.013, gasket);
        for (let j = 0; j < 6; j++)
            b.box(
                side * 0.286,
                0.538,
                -0.126 + j * 0.05,
                0.006,
                0.016,
                0.033,
                j < 4 ? 0x7adac8 : 0x6a7775,
                j < 4 ? trim : metal
            );
        for (const end of [-1, 1]) {
            const p = v(side * 0.282, 0.538, end * 0.18);
            b.rod(p, p.clone().add(v(0.008 * side, 0, 0)), 0.009, aluminium, metal, 0.002, 6);
        }
        b.box(side * 0.269, 0.373, 0, 0.014, 0.019, 0.291, steel, metal);
        for (let j = 0; j < 4; j++) b.box(side * 0.265, 0.277 + j * 0.018, -0.125, 0.014, 0.008, 0.13, gasket);
        b.casing(side * 0.127, 0.397, -0.36, 0.086, 0.026, 0.036, 0.01, 0xe25137, trim);
        // 纸包、牛皮纸胶带和打码贴。
        b.casing(
            0.085 * side,
            0.564,
            -0.123,
            0.153,
            0.151,
            0.227,
            0.013,
            side > 0 ? 0xb98551 : 0xa57c57,
            finish.fabric
        );
        b.box(0.085 * side, 0.641, -0.123, 0.041, 0.003, 0.224, 0xd7b47a);
        b.box(0.085 * side, 0.644, -0.081, 0.098, 0.003, 0.061, ivory);
        for (let j = 0; j < 7; j++)
            b.box(0.085 * side - 0.034 + j * 0.011, 0.646, -0.081, j % 3 ? 0.004 : 0.008, 0.001, 0.033, ink);
        const k = side * 0.145;
        b.rod(v(k - 0.049, 0.676, -0.352), v(k + 0.049, 0.676, -0.352), 0.024, steel, metal);
        b.casing(k, 0.649, -0.373, 0.073, 0.063, 0.021, 0.009, ink);
    }
    b.slab(0, 0.487, 0.12, 0.166, 0.018, 0.166, 0.083, steel, metal);
    b.casing(0, 0.291, -0.364, 0.264, 0.112, 0.027, 0.011, ink);
    for (let k = -2; k <= 2; k++) b.box(0, 0.291 + k * 0.016, -0.379, 0.211, 0.006, 0.006, 0x6a7576, metal);
    b.rod(v(0.248, 0.419, -0.221), v(0.292, 0.903, -0.221), 0.012, steel, metal, 0.007);
    b.ball(0.292, 0.919, -0.221, 0.022, 0.029, 0.022, amber, finish.beacon);
    const cover = new Block();
    housing(
        cover,
        [
            [-0.007, 0.003, 0.003, gasket, metal, 0.352],
            [-0.007, 0.221, 0.332, rubber, 0, 0.352],
            [0.003, 0.245, 0.351, ink, metal, 0.352],
            [0.011, 0.273, 0.376, amber, paint, 0.352],
            [0.036, 0.274, 0.375, amber, paint, 0.352],
            [0.054, 0.261, 0.363, amber, paint, 0.352],
            [0.067, 0.228, 0.328, amber, paint, 0.352],
            [0.069, 0.005, 0.005, amber, paint, 0.352],
        ],
        0.494
    );
    cover.casing(0, -0.009, 0.351, 0.387, 0.018, 0.538, 0.008, 0x6d746c);
    for (let i = -3; i <= 3; i++) cover.casing(0, -0.021, 0.351 + 0.062 * i, 0.329, 0.008, 0.027, 0.004, 0x93988e);
    cover.casing(0, 0.068, 0.351, 0.209, 0.018, 0.274, 0.009, gasket);
    cover.box(0, 0.079, 0.351, 0.177, 0.006, 0.224, 0x36555d, finish.screen);
    for (let j = 0; j < 4; j++)
        cover.box(0, 0.084, 0.313 + j * 0.034, 0.112 - 0.012 * j, 0.003, 0.009, j ? ivory : ice, trim);
    const unit = vehicle(place, b, 0.719, 0.873);
    const lid = unit.part(cover, 0, 0.678, -0.353);
    return {unit, lid};
}

export function inspector(place) {
    const b = new Block(),
        orange = 0xe56328;
    chassis(b, 0.311, 0.257, 0.139, orange);
    housing(
        b,
        [
            [0.163, 0.161, 0.317, ink, metal],
            [0.186, 0.24, 0.382, ink, metal],
            [0.249, 0.289, 0.425, orange],
            [0.32, 0.286, 0.424, ivory],
            [0.395, 0.278, 0.409, ivory],
            [0.472, 0.206, 0.295, ink, metal, -0.039],
            [0.473, 0.016, 0.016],
        ],
        0.728
    );
    for (const side of sides) {
        for (let k = 0; k < 4; k++) b.box(side * 0.281, 0.348, k * 0.049 - 0.047, 0.018, 0.026, 0.032, ink);
        b.rod(v(side * 0.224, 0.385, -0.182), v(side * 0.187, 0.473, -0.235), 0.027, steel, metal);
        b.box(side * 0.148, 0.296, 0.389, 0.069, 0.023, 0.044, 0xffdec1, lamp);
        b.box(side * 0.175, 0.31, -0.373, 0.064, 0.017, 0.046, 0xfc7139, lamp);
    }
    b.slab(0, 0.461, -0.163, 0.242, 0.086, 0.216, 0.036, ink, metal);
    b.slab(0, 0.546, -0.163, 0.218, 0.039, 0.195, 0.054, orange, paint);
    for (const x of [-0.087, 0.087]) {
        const top = x < 0 ? 0.771 : 0.972;
        b.rod(v(x, 0.55, -0.179), v(x, top, -0.244), 0.009, steel, metal, 0.005);
        b.ball(x, top, -0.244, 0.021, 0.024, 0.021, x < 0 ? steel : gold, x < 0 ? metal : finish.beacon);
    }
    b.rod(v(0, 0.431, 0.17), v(0, 0.641, 0.17), 0.095, ink, metal, 0.076);
    b.slab(0, 0.484, 0.17, 0.19, 0.024, 0.19, 0.096, ice, trim);
    const unit = vehicle(place, b, 0.699, 0.919);
    const head = unit.part(sensor(orange, 0xffcc68, true), 0, 0.642, 0.17);
    return {...unit, head};
}

function arm(length, color, r) {
    const b = new Block();
    b.rod(v(0, 0, 0), v(0, length, 0), r, ink, metal, r * 0.72, 14);
    b.rod(v(0, 0.041, 0), v(0, length - 0.086, 0), r * 1.22, color, paint, r * 0.81, 14);
    b.rod(v(0, length - 0.093, 0), v(0, length - 0.073, 0), r * 0.87, 0xe9f372, trim, r * 0.85, 14);
    b.rod(v(-r, 0.022, 0), v(-r * 0.68, length - 0.076, 0), 0.017, steel, metal, 0.013);
    b.rod(v(0, 0, -r * 1.46), v(0, 0, r * 1.46), r * 1.43, ink, metal, r * 1.43, 16);
    for (const side of sides) {
        b.ball(0, 0, side * r * 1.46, r * 1.43, r * 1.43, 0.013, steel, metal, 16);
        b.ball(0, 0, side * r * 1.59, r * 0.894, r * 0.894, 0.012, color, paint, 10);
        b.ball(0, 0, side * r * 1.72, r * 0.35, r * 0.35, 0.008, ink, metal);
    }
    return b;
}

export function cultivator(place) {
    const b = new Block(),
        green = 0x488c64;
    chassis(b, 0.307, 0.254, 0.149, green);
    housing(
        b,
        [
            [0.172, 0.134, 0.214, gasket, metal],
            [0.234, 0.296, 0.403, green],
            [0.313, 0.314, 0.397, ivory],
            [0.541, 0.286, 0.349, ivory],
            [0.588, 0.262, 0.316, gasket],
            [0.616, 0.254, 0.307, green],
            [0.702, 0.221, 0.274, green],
            [0.711, 0.011, 0.014],
        ],
        0.615
    );
    nameplate(b, 15, 0.46, 0.386, 0.364);
    b.box(0, 0.347, 0.401, 0.212, 0.016, 0.013, 0xffd792, finish.indicator);
    // 后部两瓶营养液和回流管。
    for (const side of sides) {
        const x = side * 0.128;
        b.slab(x, 0.657, -0.166, 0.188, 0.347, 0.188, 0.094, 0x8ec4bd, paint);
        b.slab(x, 0.746, -0.166, 0.197, 0.081, 0.197, 0.097, ivory, metal);
        b.slab(x, 0.99, -0.166, 0.177, 0.036, 0.177, 0.09, steel, metal, 0.706);
        b.slab(x, 1.023, -0.166, 0.107, 0.064, 0.107, 0.054, side > 0 ? gold : green, paint);
        b.rod(v(x, 1.068, -0.166), v(x, 1.125, -0.037), 0.016, ink);
        b.rod(v(x, 1.125, -0.037), v(x, 0.68, 0.059), 0.016, ink);
        b.box(side * 0.291, 0.467, 0, 0.016, 0.139, 0.246, ink, metal);
        for (let j = 0; j < 5; j++) b.box(side * 0.296, 0.418 + j * 0.025, 0, 0.014, 0.009, 0.227, steel, metal);
    }
    b.slab(0.102, 0.664, 0.134, 0.256, 0.176, 0.256, 0.131, gasket, metal, 0.83);
    b.slab(0.102, 0.794, 0.134, 0.228, 0.023, 0.228, 0.114, 0xdafb88, trim);
    const unit = vehicle(place, b, 0.675, 0.849),
        {root, part} = unit;
    root.position.set(6.827, 0.003, -67.28);
    const a = 0.707,
        c = 0.643;
    const upper = part(arm(a, ivory, 0.079), 0.102, 0.881, 0.134);
    const fore = part(arm(c, green, 0.059), 0, a, 0, upper);
    const tool = new Block();
    tool.slab(0, -0.064, 0, 0.182, 0.149, 0.179, 0.078, ink, metal);
    tool.slab(0, -0.071, 0, 0.193, 0.027, 0.191, 0.084, 0xc5ff8c, trim);
    for (const k of sides) {
        tool.rod(v(0.047 * k, -0.054, 0), v(k * 0.092, -0.142, 0), 0.019, ivory, paint, 0.013);
        tool.rod(v(k * 0.092, -0.142, 0), v(k * 0.064, -0.222, 0), 0.014, steel, metal, 0.008);
    }
    camera(tool, 0, 0.019, 0.087, 0.041, 0xb4ffa4);
    const probe = part(tool, 0, c, 0, fore);
    return (time, night) => {
        // 两连杆逆解。向叶面伸探、保持、抬起，再扫向相邻植株，夜间归位。
        const cycle = (time % 11.6) / 11.6;
        const reach =
            (MathUtils.smootherstep(cycle, 0.04, 0.31) - MathUtils.smootherstep(cycle, 0.638, 0.94)) * (1 - night);
        const dx = 0.537 + 0.653 * reach,
            dz = 0.318 * sin((time * tau) / 11.6) * reach;
        const dy = 0.543 - 0.216 * reach - 0.158 * night + 0.048 * cos(cycle * tau * 3) * reach;
        const d = Math.hypot(dx, dz);
        const elbow = Math.acos(MathUtils.clamp((d * d + dy * dy - a * a - c * c) / (2 * a * c), -1, 1));
        const shoulder = Math.atan2(d, dy) - Math.atan2(c * sin(elbow), a + c * cos(elbow));
        upper.rotation.set(0, -Math.atan2(dz, dx), -shoulder, "YXZ");
        fore.rotation.z = -elbow;
        probe.rotation.z = elbow + shoulder;
    };
}
