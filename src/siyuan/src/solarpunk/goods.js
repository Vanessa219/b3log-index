import {CatmullRomCurve3} from "three";
import {tau, random} from "../forest/math.js";
import {Block, finish, v} from "./geometry.js";
import {ticket} from "./signs.js";
import {leaflet} from "./trees.js";

const {cos, sin} = Math;
const {crust, metal, orchard} = finish;
const brass = 0xba8950,
    graphite = 0x303438;

// 牛角包由弯曲的卷芯放样，收尖的两端向内扣，每圈面皮各有一条薄的搭边。
function croissant(b, x, y, z, size, turn) {
    const rows = 28;
    b.loft(
        rows + 1,
        9,
        (i, j) => {
            const t = (2 * i) / rows - 1;
            const a = t * 1.003;
            const phi = (j * tau) / 9;
            const fold = (i % 4) / 4;
            const r = size * (0.036 - 0.0335 * t * t) * (0.901 + 0.23 * fold);
            const u = size * (0.079 - 0.091 * cos(a)) + r * cos(phi) * cos(a);
            const w = size * 0.109 * sin(a) - r * cos(phi) * sin(a);
            return v(
                x + u * cos(turn) + w * sin(turn),
                y + r * (1 + sin(phi) * 0.942),
                z + w * cos(turn) - u * sin(turn)
            );
        },
        (i) => [[0xb76a2a, 0xda8738, 0xf2ac53, 0xe99946][i % 4], crust]
    );
}

function pastry(b, x, y, z, kind, size, turn) {
    if (kind === 3) {
        croissant(b, x, y, z, size, turn);
        return;
    }
    const r = size * 0.069;
    if (kind === 1 || kind === 5) {
        // 挞壳的波纹外圈、凝乳、果片和薄荷。
        const ring = [
            [0.016, 0],
            [0.828, 0],
            [1, 0.039],
            [0.937, 0.049],
            [0.843, 0.041],
            [0.01, 0.048],
        ];
        b.loft(
            ring.length,
            24,
            (i, j) => {
                const a = (tau * j) / 24;
                const w = r * ring[i][0] * (j % 2 ? 0.967 : 1.036);
                return v(x + w * cos(a), y + ring[i][1], z + w * sin(a));
            },
            (i) => [i === 4 ? 0xffd585 : 0xe59d4d, crust]
        );
        for (let i = 0; i < 6; i++) {
            const a = i * 1.047 + turn;
            const h = kind === 1 ? 0.014 : 0.019;
            b.ball(
                x + 0.57 * r * cos(a),
                y + 0.054,
                z + 0.57 * r * sin(a),
                0.017,
                h,
                0.016,
                kind === 1 ? 0xffa822 : i % 2 ? 0x562335 : 0xdb3051,
                orchard,
                6
            );
        }
        b.ball(x, y + 0.059, z, 0.021, 0.018, 0.021, kind === 1 ? 0xf57e12 : 0xbb2443, orchard, 7);
        leaflet(b, v(x, y + 0.072, z), turn + 1.57, 0.044, 0.013, 0.011, 0.006, 0x73af56);
        return;
    }
    if (kind === 4) {
        b.casing(x, y + 0.036, z, 0.114, 0.072, 0.134, 0.013, 0x80923b, crust);
        b.box(x, y + 0.037, z, 0.115, 0.012, 0.135, 0xffebbc, crust);
        b.casing(x, y + 0.077, z, 0.115, 0.013, 0.135, 0.005, 0xe5e197, crust);
        b.ball(x, y + 0.092, z, 0.018, 0.018, 0.018, 0xd93042, orchard, 6);
        return;
    }
    if (kind === 0) {
        b.casing(x, y + 0.027, z, 0.093, 0.054, 0.167, 0.024, 0xe0a15b, crust);
        b.casing(x, y + 0.053, z, 0.09, 0.017, 0.164, 0.008, 0xffe3b1, crust);
        b.casing(x, y + 0.066, z, 0.096, 0.029, 0.164, 0.014, 0x5a291c, crust);
        for (let k = -2; k <= 2; k++) {
            b.rod(
                v(x - 0.032, y + 0.081, z + k * 0.025),
                v(x + 0.029, y + 0.081, z + k * 0.025 + 0.021),
                0.0025,
                0xe8c78e,
                crust,
                0.002,
                4
            );
        }
        return;
    }
    for (let k = 0; k < 3; k++) {
        const a = turn + (k * tau) / 3;
        b.ball(
            x + r * 0.39 * cos(a),
            y + 0.038,
            z + r * 0.39 * sin(a),
            r * 0.663,
            0.042,
            r * 0.654,
            0xe59844,
            crust,
            8
        );
        for (let j = 0; j < 3; j++)
            b.ball(
                x + 0.032 * cos(a + j * 0.3),
                y + 0.079,
                z + 0.024 * sin(a + j * 0.3),
                0.002,
                0.002,
                0.006,
                0xffd596,
                0,
                4
            );
    }
}

export function patisserie(b, glass, center) {
    const close = (b.close ??= new Block());
    const rng = random(317);
    for (let k = 0; k <= 2; k++) {
        const y = 1.079 + k * 0.226;
        b.casing(4.193, y, center, 0.636, 0.032, 1.697, 0.011, k === 2 ? graphite : brass);
        b.box(3.866, y, center, 0.022, 0.021, 1.686, 0xab7c4a, metal);
        if (k > 0) {
            b.box(3.957, y - 0.022, center, 0.022, 0.014, 1.586, 0xffe9b9, finish.trim);
            for (const i of [-1, 0, 1])
                b.light(v(4.064, y - 0.059, center + 0.531 * i), 0xffdf99, 0.79, 1.04, v(0.44, -1, 0));
        }
        if (k === 2) continue;
        for (let i = -1; i <= 1; i++) {
            const z = center + 0.536 * i;
            const kind = k * 3 + i + 1;
            const tone = i === 0 ? 0x52504a : 0xe5d9bf;
            close.slab(4.18, y + 0.017, z, 0.457, 0.019, 0.503, 0.047, tone, 0, 1.032);
            close.slab(4.18, y + 0.034, z, 0.448, 0.004, 0.488, 0.042, i ? 0xffedca : 0x82756a);
            for (let row = 0; row < 2; row++)
                for (let j = 0; j < 2; j++) {
                    if (row === 1 && j === 1 && i === 0) continue;
                    const px = 4.071 + row * 0.197 + rng() * 0.023;
                    const pz = z + (j ? 1 : -1) * 0.119 + (rng() - 0.5) * 0.028;
                    pastry(close, px, y + 0.038, pz, kind, 0.935 + rng() * 0.107, rng() * 0.411 - 0.234);
                }
            ticket(close, 3.848, y + 0.009, z, kind, true);
        }
    }
    for (const k of [-1, 1]) {
        const z = center + 0.835 * k;
        for (const x of [3.88, 4.49]) {
            b.casing(x, 1.301, z, 0.029, 0.49, 0.034, 0.009, graphite);
            for (const y of [1.101, 1.495]) b.box(x, y, z, 0.032, 0.017, 0.037, brass, metal);
        }
        glass.quad(
            v(3.879, 1.093, z),
            v(4.49, 1.093, z),
            v(4.49, 1.52, z),
            v(3.879, 1.52, z),
            0x88c5ce,
            finish.barrier
        );
    }
    glass.quad(
        v(3.874, 1.096, center - 0.835),
        v(3.874, 1.096, center + 0.835),
        v(3.874, 1.518, center + 0.835),
        v(3.874, 1.518, center - 0.835),
        0x94cbdc,
        finish.barrier
    );
}

// 切面从花萼到果柄。苹果和桃保留凹顶，梨向上收颈，柠檬则向两端延长。
const fruitProfiles = [
    [
        [0.04, 0.08],
        [0.62, 0.04],
        [0.94, 0.59],
        [1, 1.17],
        [0.72, 1.73],
        [0.37, 1.79],
        [0.01, 1.55],
    ],
    [
        [0.03, 0.01],
        [0.65, 0.15],
        [0.89, 0.71],
        [0.79, 1.18],
        [0.45, 1.91],
        [0.32, 2.36],
        [0.01, 2.41],
    ],
    [
        [0.04, 0],
        [0.69, 0.24],
        [0.972, 0.81],
        [0.968, 1.21],
        [0.71, 1.726],
        [0.01, 1.968],
    ],
    [
        [0.04, 0],
        [0.57, 0.27],
        [0.783, 0.983],
        [0.68, 1.568],
        [0.31, 1.954],
        [0.01, 1.879],
    ],
    [
        [0.03, 0],
        [0.62, 0.23],
        [0.924, 0.796],
        [0.884, 1.366],
        [0.58, 1.814],
        [0.01, 2.063],
    ],
    [
        [0.01, 0.08],
        [0.631, 0.107],
        [0.981, 0.703],
        [1.02, 1.149],
        [0.693, 1.728],
        [0.341, 1.854],
        [0.01, 1.642],
    ],
    [
        [0.03, 0],
        [0.558, 0.216],
        [0.861, 0.761],
        [0.847, 1.142],
        [0.57, 1.619],
        [0.01, 1.904],
    ],
    [
        [0.01, 0],
        [0.212, 0.096],
        [0.749, 0.62],
        [0.818, 1.28],
        [0.599, 1.823],
        [0.167, 2.131],
        [0.01, 2.24],
    ],
];
const pigments = [
    [0xcd341f, 0x9a1a14, 0xe23921],
    [0x9aab44, 0x9e8f2d, 0x91a93d],
    [0xf19018, 0xffad23, 0xfb8c11],
    [0x732545, 0x662445, 0x973844],
    [0x989144, 0x84623b, 0xa1803c],
    [0xef9654, 0xea7448, 0xe79a4e],
    [0x89ad2e, 0x739633, 0x96bb33],
    [0xffdd45, 0xf5c132, 0xf2b623],
];

const rounded = fruitProfiles.map((points) => {
    const line = new CatmullRomCurve3(points.map(([r, y]) => v(r, y, 0)));
    return line.getPoints(10).map(({x, y}, i) => [i === 0 || i === 10 ? 0 : x, y]);
});

export function fruit(b, x, y, z, kind, rng, scale = 1) {
    const profile = rounded[kind];
    const r = (0.048 + rng() * 0.008) * scale;
    const lean = kind === 7 || kind === 4 ? 1.27 : kind === 1 ? 1.48 * (rng() - 0.5) : 0.84 * (rng() - 0.5);
    const phase = rng() * tau;
    const color = pigments[kind][Math.floor(rng() * 3)];
    const at = (rad, h, a) => {
        const u = rad * r * cos(a),
            w = rad * r * sin(a);
        const dh = (h - 1) * r;
        const l = u * cos(lean) + dh * sin(lean);
        return v(
            x + l * cos(phase) - w * sin(phase),
            y + r + dh * cos(lean) - u * sin(lean),
            z + w * cos(phase) + l * sin(phase)
        );
    };
    const sides = kind === 0 || kind === 5 ? 16 : 13;
    b.loft(
        profile.length,
        sides,
        (i, j) => {
            const [rad, h] = profile[i];
            const a = (tau * j) / sides;
            const groove = kind === 5 ? -0.066 * Math.pow(Math.max(0, cos(a)), 20) : 0;
            const bump = kind === 0 ? 0.038 * cos(5 * a) : 0.013 * cos(3 * a);
            return at(rad * (1 + bump + groove), h, a);
        },
        () => [color, kind === 0 || kind === 3 ? finish.wax : orchard]
    );
    if (kind === 0 || kind === 1 || kind === 5 || kind === 3) {
        const h = profile[profile.length - 1][1];
        const stem = at(0, h - 0.037, 0),
            end = at(0.096, h + 0.385, 0);
        b.rod(stem, end, 0.0027, 0x594627, 0, 0.0016, 4);
        if (rng() < 0.29) leaflet(b, end, phase, 0.056, 0.017, -0.011, 0.01, 0x638837);
    }
}

export function fruitStand(b, z) {
    const rng = random(281);
    b.casing(3.918, 0.102, z - 0.738, 0.86, 0.188, 3.547, 0.042, 0x303b37);
    for (let i = 0; i < 2; i++) {
        const y = i ? 0.796 : 0.367,
            x = i ? 4.125 : 3.658;
        const wood = i ? 0x875432 : 0xb37a4b;
        b.box(x, 0.5 * y, z - 0.739, 0.416, y - 0.04, 3.517, 0x594334, finish.timber);
        for (let j = 0; j < 4; j++) {
            const id = j + i * 4;
            const c = z + 0.579 - 0.88 * j;
            b.box(x, y - 0.007, c, 0.427, 0.022, 0.835, 0x282922);
            for (const side of [-1, 1]) {
                b.casing(x + side * 0.219, y - 0.015, c, 0.019, 0.121, 0.859, 0.004, wood, finish.timber);
                b.box(x, y - 0.006, c + side * 0.424, 0.441, 0.147, 0.018, wood, finish.timber);
                for (const d of [-1, 1]) {
                    b.box(x + side * 0.216, y - 0.035, c + d * 0.413, 0.043, 0.181, 0.026, 0x48514e, metal);
                    const pin = v(x - 0.239, y + 0.014, c + d * 0.41);
                    b.rod(pin, pin.clone().add(v(-0.005, 0, 0)), 0.007, 0xb59a6d, metal, 0.003, 6);
                }
            }
            for (let k = 0; k <= i; k++) {
                b.casing(x - 0.221, y - 0.11 - 0.096 * k, c, 0.021, 0.081, 0.851, 0.004, 0xa8794f, finish.timber);
            }
            ticket(b, x - 0.239, y - 0.055, c, id);
            // 下层按行错开，上层只在相邻水果的空隙处堆放。
            for (let row = 0; row < 3; row++)
                for (let col = 0; col < 6; col++) {
                    const px = x + (row - 1) * 0.119 + (rng() - 0.5) * 0.009;
                    const pz = c + (col - 2.5) * 0.123 + ((row % 2) - 0.5) * 0.026;
                    fruit(b, px, y + 0.003, pz, id, rng);
                }
            for (let col = 0; col < 5; col++) {
                if (rng() > 0.717) continue;
                const px = x + (col % 2 ? 0.058 : -0.058);
                const pz = c + (col - 2) * 0.123;
                fruit(b, px, y + [0.069, 0.097, 0.073, 0.061, 0.063, 0.074, 0.061, 0.071][id], pz, id, rng);
            }
        }
    }
    for (const off of [-1.76, 0, 1.76]) b.box(3.922, 0.081, z - 0.74 + off, 0.953, 0.162, 0.046, graphite, metal);
}
