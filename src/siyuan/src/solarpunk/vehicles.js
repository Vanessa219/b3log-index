import {Block, finish, ink, steel, v} from "./geometry.js";
import {sign} from "./signs.js";
import {tau} from "../forest/math.js";

const {sin, cos, abs, sqrt, max, min} = Math;
const {metal, lamp, autoGlass, paint} = finish;
const rubber = 0x14191e,
    trim = 0xb7c3c9,
    dark = 0x22313d;
// 沿车长的截面记录半宽、腰线、车顶半宽和总高，车身局部 +Z 向前。
const saloon = [
    [-1, 0.724, 0.72, 0.612, 0.805],
    [-0.972, 0.846, 0.812, 0.714, 0.903],
    [-0.909, 0.923, 0.875, 0.742, 0.962],
    [-0.791, 0.969, 0.907, 0.741, 1.017],
    [-0.655, 0.985, 0.913, 0.736, 1.143],
    [-0.481, 0.981, 0.901, 0.716, 1.359],
    [-0.349, 0.97, 0.893, 0.683, 1.463],
    [-0.181, 0.96, 0.876, 0.682, 1.513],
    [0.033, 0.955, 0.869, 0.677, 1.526],
    [0.19, 0.941, 0.851, 0.657, 1.478],
    [0.277, 0.936, 0.846, 0.653, 1.416],
    [0.469, 0.951, 0.839, 0.716, 1.138],
    [0.571, 0.963, 0.825, 0.762, 0.948],
    [0.718, 0.958, 0.805, 0.779, 0.891],
    [0.864, 0.921, 0.757, 0.753, 0.82],
    [0.96, 0.826, 0.649, 0.69, 0.731],
    [1, 0.666, 0.538, 0.597, 0.631],
];
const shuttle = [
    [-1, 0.862, 0.882, 0.789, 2.021],
    [-0.986, 0.983, 0.964, 0.903, 2.289],
    [-0.951, 1.047, 1.032, 0.966, 2.485],
    [-0.906, 1.052, 1.066, 0.973, 2.521],
    [-0.712, 1.055, 1.072, 0.976, 2.528],
    [-0.42, 1.055, 1.076, 0.978, 2.531],
    [0.243, 1.055, 1.076, 0.978, 2.531],
    [0.616, 1.053, 1.073, 0.975, 2.519],
    [0.781, 1.051, 1.052, 0.968, 2.497],
    [0.862, 1.047, 1.018, 0.953, 2.455],
    [0.923, 1.034, 0.995, 0.949, 2.261],
    [0.981, 0.961, 0.939, 0.882, 1.496],
    [1, 0.816, 0.801, 0.767, 0.951],
];
const dimensions = {
    coupe: [2.184, 0.328],
    cab: [2.399, 0.343],
    saloon: [2.362, 0.344],
    bus: [3.838, 0.41],
    van: [2.521, 0.345],
    estate: [2.47, 0.35],
};
const fleet = [
    ["saloon", 0xe1e4de],
    ["van", 0xc1cbd3],
    ["coupe", 0xd45236],
    ["cab", 0xeca23c],
    ["estate", 0x24645d],
    ["saloon", 0x354351],
    ["bus", 0xe3e3cf],
    ["coupe", 0x4d7789],
    ["estate", 0xd8bc9a],
    ["saloon", 0x7997a8],
    ["cab", 0x21838a],
    ["coupe", 0x33373c],
];

function tire(b, x, r, z, s, full) {
    const side = x + s * 0.019;
    const radius = full ? 20 : 12;
    const profile = [
        [-0.206, 0.793],
        [-0.176, 0.967],
        [-0.137, 1],
        [-0.035, 0.994],
        [-0.01, 0.914],
        [0, 0.73],
        [-0.011, 0.66],
    ];
    b.loft(
        profile.length,
        radius,
        (i, j) => {
            const a = (tau * j) / radius,
                d = profile[i][1] * r;
            return v(side + s * profile[i][0], r + d * cos(a), z + d * sin(a));
        },
        (i) => (i < 5 ? [rubber, 0] : [trim, metal])
    );
    const hub = v(side - 0.024 * s, r, z);
    const edge = (a) => v(hub.x, r + 0.681 * r * cos(a), z + 0.681 * r * sin(a));
    for (let j = 0; j < radius; j++) {
        const a = (tau * j) / radius;
        b.quad(hub, edge(a), edge(a + tau / radius), hub, 0x242a30);
    }
    if (!full) return;
    const face = side - 0.006 * s;
    const spoke = (a, d) => v(face, r + d * r * cos(a), z + d * r * sin(a));
    for (let j = 0; j < 7; j++) {
        const a = (tau * j) / 7;
        b.quad(
            spoke(a - 0.21, 0.086),
            spoke(a + 0.36, 0.086),
            spoke(a + 0.243, 0.676),
            spoke(a + 0.041, 0.676),
            trim,
            finish.spoke,
            r,
            z,
            r,
            z
        );
    }
    b.ball(side, r, z, 0.017, 0.079, 0.079, steel, metal, 7);
}

function busRoof(b, full) {
    b.slab(0, 2.547, -0.74, 1.65, 0.172, 3.347, 0.21, 0xb1b2a9, metal, 0.961);
    for (const offset of [-1.622, -0.088]) {
        b.slab(0, 2.715, offset, 1.387, 0.037, 1.388, 0.119, dark, metal);
        if (full) {
            // 双风扇护罩和散热器之间有独立的百叶槽，俯看时也能读出车顶结构。
            for (const side of [-1, 1]) {
                const x = 0.319 * side;
                b.lathe(
                    x,
                    offset - 0.194,
                    [
                        [0.304, 2.746, trim, metal],
                        [0.303, 2.784, dark, metal],
                        [0.268, 2.789, rubber],
                        [0.259, 2.757, rubber],
                        [0.001, 2.758],
                    ],
                    14
                );
                for (let i = 0; i < 7; i++) {
                    const point = (r, a) => v(x + r * cos(a), 2.768, offset - 0.194 + r * sin(a));
                    const angle = (i * tau) / 7;
                    b.quad(
                        point(0.074, angle),
                        point(0.236, angle + 0.133),
                        point(0.242, angle + 0.537),
                        point(0.057, angle + 0.46),
                        0x737e7c,
                        metal
                    );
                }
                b.ball(x, 2.778, offset - 0.194, 0.073, 0.022, 0.073, steel, metal, 7);
            }
        }
        for (let j = 0; j < 5; j++) b.box(0, 2.767, offset + 0.231 + j * 0.083, 1.227, 0.027, 0.038, 0x667377, metal);
    }
    b.slab(0, 2.537, 1.906, 1.495, 0.044, 1.696, 0.078, dark);
    b.quad(
        v(-0.696, 2.584, 2.681),
        v(0.696, 2.584, 2.681),
        v(0.696, 2.584, 1.12),
        v(-0.696, 2.584, 1.12),
        0x163357,
        finish.solar
    );
    for (const x of [-0.714, 0, 0.714]) b.box(x, 2.589, 1.921, 0.026, 0.016, 1.59, trim, metal);
    b.box(0, 2.292, 3.481, 1.481, 0.307, 0.183, ink);
    sign(b, 0, 0, 2.286, 3.577, 1.342);
    if (full) {
        for (const s of [-1, 1]) {
            const a = v(s * 0.616, 1.17, 3.796);
            const p = v(s * 0.147, 1.577, 3.763);
            b.rod(a, p, 0.017, rubber, 0, 0.014, 5);
            b.rod(v(s * 0.086, 1.38, 3.823), v(s * 0.187, 1.956, 3.669), 0.022, dark, 0, 0.02, 6);
        }
    }
}

function motorcar(model, base, full) {
    const b = new Block();
    const bus = model === "bus",
        van = model === "van",
        estate = model === "estate",
        coupe = model === "coupe",
        cab = model === "cab";
    const [length, r] = dimensions[model];
    const axle = bus ? 0.646 : van ? 0.669 : 0.627;
    const stations = (bus ? shuttle : saloon).map(([z, w, h, roof, y], index) => {
        if (coupe) {
            y -= max(0, y - 0.59) * 0.193;
            h -= 0.083;
            w += 0.036 * cos(z * 3);
        } else if (van || estate || cab) {
            const high = van ? 2.084 : estate ? 1.73 : 1.643;
            const rear = van ? 0.23 : estate ? 0.046 : 0;
            const top = high - (1.83 * max(0, z - 0.172 - rear) + 0.117 * max(0, z - 0.12));
            const tail = van ? 1.81 : estate ? 1.205 : 0.902;
            const dome = high - ((high - tail) * max(0, -z - (van ? 0.879 : 0.69))) / (van ? 0.121 : 0.31);
            y = index > 13 ? y : min(dome, max(y, min(top, high - 0.115 * z * z)));
            h += 0.035;
            if (van) {
                w += 0.056;
                roof += 0.113;
            }
            if (estate) roof += 0.057;
        }
        return [z, w, h, roof, y];
    });
    const sample = (z) => {
        const i = max(
            1,
            stations.findIndex((row) => row[0] >= z)
        );
        const a = stations[i - 1],
            c = stations[i];
        const t = (z - a[0]) / (c[0] - a[0]);
        return a.map((n, j) => n + (c[j] - n) * t);
    };
    // 轮拱是在车身上留出的真实开口，轮胎不再外贴在完整的车门表面。
    const cuts = new Set(stations.map((row) => row[0]));
    const segments = full ? 11 : 5;
    for (const k of [-1, 1])
        for (let i = 0; i <= segments; i++) cuts.add(k * axle + (cos((i * Math.PI) / segments) * (r + 0.057)) / length);
    for (const seam of [-0.963, -0.876, -0.704, -0.381, 0.203, 0.388, 0.57]) cuts.add(seam);
    const spans = [...cuts].sort((a, c) => a - c).map(sample);
    const shell = ([z, w, h, roof, y], j, side) => {
        const dz = (abs(z) - axle) * length;
        const radius = r + 0.057;
        const arch = abs(dz) < radius ? r + sqrt(max(0, radius * radius - dz * dz)) : 0.161;
        const belt = max(h, arch + 0.021);
        const [u, vv] = [
            [0, 0.147],
            [0.76 * w, 0.151],
            [0.856 * w, arch],
            [0.964 * w, arch + 0.012],
            [w, max(arch + 0.009, belt - 0.159)],
            [w * 0.993, belt - 0.046],
            [w * 0.965, belt],
            [w * 0.932, belt + 0.028],
            [roof + 0.047, y - 0.083],
            [roof, y - 0.029],
            [roof * 0.839, y + 0.003],
            [roof * 0.56, y + 0.021],
            [0, y + 0.034],
        ][j];
        return v(side * u, vv, length * z);
    };
    const ring = (i, j, s) => shell(spans[i], j, s);
    const p = (z, j, s) => shell(sample(z), j, s);
    b.loft(
        spans.length,
        24,
        (i, j) => ring(i, min(j, 24 - j), j > 12 ? -1 : 1),
        (i, j) => {
            const k = min(j, 23 - j);
            const z = (spans[i][0] + spans[i + 1][0]) / 2;
            const sideGlass = bus
                ? z > -0.951 && z < 0.96
                : van
                  ? z > 0.045 && z < 0.655
                  : z > (estate || cab ? -0.876 : -0.683) && z < 0.576;
            const windshieldZone = bus ? z > 0.86 : van ? z > 0.388 && z < 0.718 : z > 0.203 && z < 0.57;
            const rear = bus
                ? z < -0.983
                : van
                  ? false
                  : estate || cab
                    ? z < -0.704 && z > -0.963
                    : z < -0.381 && z > -0.79;
            if (k < 3) return [rubber];
            if (k === 4 && bus) return [0x2a9696, paint];
            if (k === 7 && sideGlass) return [dark, autoGlass];
            if (k > 7 && (windshieldZone || rear)) return [ink, autoGlass];
            if (k >= 10 && !van && !bus && z > -0.369 && z < 0.202) return [0x263e49, autoGlass];
            if (k === 6 && sideGlass) return [0x4f6873, metal];
            return [base, paint];
        },
        (i) => spans[i][0]
    );
    const line = (a, c, width, color, kind = 0) => b.rod(a, c, width, color, kind, width, 4);
    for (const s of [-1, 1]) {
        const end = s === 1 ? spans.length - 1 : 0;
        for (let j = 0; j < 12; j++)
            b.quad(
                ring(end, j, -1),
                ring(end, j, 1),
                ring(end, j + 1, 1),
                ring(end, j + 1, -1),
                j < 2 ? rubber : base,
                j < 2 ? 0 : paint
            );
        const front = s === 1,
            led = front ? 0xbbeeff : 0xff3625;
        const z = s * length;
        const h = (front ? 0.498 : 0.68) + (bus ? 0.105 : coupe ? -0.091 : 0);
        const w = spans[end][1];
        b.box(0, h, z, 0.91 * w * 2, 0.116, 0.033, ink);
        b.box(0, h + 0.026, z + s * 0.024, 1.84 * w, front ? 0.029 : 0.056, 0.019, led, lamp);
        b.box(0, h - 0.147, z + s * 0.018, 0.409, 0.125, 0.017, 0x445056, metal);
        b.box(0, h - 0.147, z + s * 0.03, 0.363, 0.088, 0.014, 0xbcc8bd, metal);
        if (!front && (van || bus)) {
            const height = bus ? 2.043 : 1.689;
            b.box(0, height - 0.299, z - 0.02, w * 1.41, 0.563, 0.037, 0x172332, autoGlass);
            b.box(0, height - 0.689, z - 0.026, w * 1.334, 0.06, 0.039, 0x22515a, metal);
            b.box(0, height + 0.033, z - 0.046, w * 1.472, 0.078, 0.125, dark, paint);
            b.box(0, height + 0.027, z - 0.114, 0.582, 0.036, 0.019, led, lamp);
            for (const k of [-1, 1]) {
                b.box(k * w * 0.806, h + 0.181, z - 0.033, 0.071, 0.283, 0.053, dark);
                b.box(k * w * 0.806, h + 0.206, z - 0.067, 0.039, 0.151, 0.033, 0xff522d, finish.trim);
                b.box(k * w * 0.806, h + 0.099, z - 0.067, 0.041, 0.038, 0.035, 0xffba6f, finish.trim);
            }
        }
        if (full) {
            b.box(0, 0.253, z, 1.7 * w, 0.144, 0.077, rubber);
            if (front)
                for (let j = 0; j < 3; j++)
                    b.box(0, 0.21 + j * 0.041, z + s * 0.041, 1.492 * w, 0.009, 0.014, steel, metal);
            else b.box(0, 0.337, z + s * 0.046, 1.554 * w, 0.036, 0.013, 0x861d25);
            if (!front && (van || bus)) {
                for (let k = -2; k <= 2; k++) b.box(k * 0.045, h - 0.146, z - 0.039, 0.017, 0.051, 0.005, ink);
                if (van) {
                    b.box(0, 1.045, z - 0.041, 0.035, 1.223, 0.037, ink);
                    for (const x of [-0.531, 0.531]) {
                        for (const y of [0.817, 1.571]) b.box(x, y, z - 0.051, 0.081, 0.038, 0.058, steel, metal);
                    }
                    b.box(0.103, 0.958, z - 0.059, 0.137, 0.045, 0.039, trim, metal);
                } else {
                    b.box(0, 1.775, z - 0.052, 1.138, 0.264, 0.033, ink);
                    sign(b, 12, 0, 1.772, z - 0.073, 1.063, 0, true);
                    for (let i = 0; i < 5; i++) b.box(0, 1.023 + i * 0.055, z - 0.016, 1.131, 0.031, 0.04, ink);
                }
            }
        }
        for (const k of [-1, 1]) {
            const a = v(k * 0.88 * w, h + 0.027, z + 0.031 * s);
            const c = v(k * 0.984 * sample(0.964 * s)[1], h + 0.073, z * 0.964);
            const d = v(k * sample(0.864 * s)[1], h + 0.123, z * 0.864);
            line(a, c, 0.058, ink);
            line(c, d, 0.049, ink);
            line(a.clone().add(v(0, 0.045, 0.029 * s)), c.clone().add(v(0.042 * k, 0.035, 0)), 0.029, led, lamp);
            line(c.clone().add(v(0.042 * k, 0.035, 0)), d.clone().add(v(0.026 * k, 0.024, 0)), 0.022, led, lamp);
            if (full) {
                b.box(k * w * 0.688, h - 0.022, z + s * 0.026, 0.186, 0.041, 0.031, led, lamp);
                b.box(k * 0.87 * w, 0.251, z, 0.086, 0.14, 0.065, front ? dark : 0x9e301f);
            }
        }
        const spot = (k, d) => v(k * (0.782 + 0.142 * d), 0.045, z + s * d);
        const reach = front ? 3.922 : 1.08;
        b.quad(spot(-1, -0.124), spot(1, -0.124), spot(1, reach), spot(-1, reach), led, finish.laneGlow);

        const pillars = bus
            ? [-0.865, -0.65, -0.421, -0.162, 0.076, 0.316, 0.564, 0.771, 0.884]
            : van
              ? [0.047, 0.422, 0.664]
              : coupe
                ? [-0.59, -0.157, 0.505]
                : [-0.644, -0.12, 0.502];
        for (const at of pillars) {
            const lower = p(at, 7, s),
                upper = p(at - 0.031, 8, s);
            line(lower, upper, bus ? 0.052 : 0.039, at > 0 ? base : ink, at > 0 ? paint : 0);
            if (full) line(lower.clone().add(v(0, 0, -0.034)), upper.clone().add(v(0, 0, -0.034)), 0.011, trim, metal);
        }
        for (const k of [-1, 1]) {
            const x = (sample(k * axle)[1] - 0.023) * s;
            tire(b, x, r, k * axle * length, s, full);
        }
        if (!full) continue;
        for (let j = 1; j < spans.length; j++) {
            const zo = spans[j][0];
            if (abs(zo) < 0.881) {
                line(ring(j - 1, 6, s), ring(j, 6, s), 0.013, trim, metal);
                if (bus || van || abs(zo) < 0.86) line(ring(j - 1, 9, s), ring(j, 9, s), 0.019, base, paint);
            }
            if (abs(abs(zo) - axle) < (r + 0.104) / length) line(ring(j - 1, 3, s), ring(j, 3, s), 0.016, ink);
        }
        const mirrorZ = length * (bus ? 0.794 : van ? 0.544 : 0.369);
        const mirrorY = bus ? 1.814 : van ? 1.156 : 0.973;
        const mount = bus ? 1.208 : 1.052;
        line(v(0.821 * s, mirrorY - 0.081, mirrorZ), v(mount * s, mirrorY, mirrorZ), 0.034, dark);
        b.ball(mount * s, mirrorY, mirrorZ, bus ? 0.107 : 0.132, bus ? 0.164 : 0.058, 0.103, base, paint, 8);
        b.ball(mount * s, mirrorY, mirrorZ - 0.071, 0.095, bus ? 0.124 : 0.042, 0.02, steel, metal, 8);
        if (bus) {
            for (const station of [-0.42, 0.567]) {
                const x = s * 1.069;
                b.box(x, 0.645, length * station, 0.034, 0.741, 1.117, ink);
                for (const k of [-1, 0, 1])
                    b.box(x, 1.247, length * station + 0.531 * k, 0.029, 1.993, 0.031, steel, metal);
                b.box(x, 2.241, length * station, 0.043, 0.046, 1.084, 0xffbd64, lamp);
            }
            for (let j = 0; j <= 9; j++)
                b.box(1.061 * s, 0.847, -3.18 + j * 0.647, 0.026, 0.052, 0.198, 0xf9b859, finish.trim);
        } else {
            for (const cut of coupe ? [-0.414, 0.416] : [-0.485, -0.071, 0.451]) {
                line(p(cut, 3, s), p(cut, 4, s), 0.008, dark);
                line(p(cut, 4, s), p(cut, 6, s), 0.008, dark);
                if (cut < 0.4) {
                    const door = p(cut + 0.088, 5, s);
                    b.box(door.x + 0.011 * s, door.y - 0.021, door.z, 0.033, 0.034, 0.194, trim, metal);
                }
            }
            line(p(-0.441, 3, s), p(0.441, 3, s), 0.039, ink);
            for (const t of [0.581, 0.963]) line(p(t, 9, s), p(t, 12, s), 0.008, dark);
            line(p(0.586, 10, s), p(0.903, 10, s), 0.012, steel, metal);
            if (van) {
                b.box(s * 1.008, 1.487, -0.871, 0.027, 0.356, 2.375, 0x1e6073, paint);
                sign(b, 14, s * 1.029, 1.487, -0.871, 1.455, -s);
                for (const dz of [-1.902, 0.125]) {
                    b.box(s * 1.026, 1.486, dz, 0.014, 0.224, 0.021, 0xffcd81, finish.trim);
                }
                b.box(s * 0.951, 1.886, -0.916, 0.044, 0.039, 2.219, trim, metal);
            }
        }
    }
    if (bus) {
        busRoof(b, full);
    } else if (cab) {
        b.slab(0, 1.664, -0.224, 0.754, 0.043, 0.327, 0.058, dark);
        b.slab(0, 1.706, -0.224, 0.634, 0.12, 0.264, 0.064, 0xffbd5c, lamp, 0.845);
        if (full) for (let k = -2; k <= 2; k++) b.box(0.102 * k, 1.76, -0.088, 0.051, 0.065, 0.015, ink);
    } else if (estate || van) {
        for (const k of [-1, 1]) {
            const h = van ? 2.116 : 1.761;
            if (full && van) {
                b.box(k * 0.346, h + 0.01, -0.753, 0.596, 0.023, 1.833, steel, metal);
                b.box(k * 0.346, h + 0.027, -0.753, 0.553, 0.016, 1.766, 0xacb7b4, paint);
                for (let i = 0; i < 3; i++)
                    b.box(k * (0.188 + i * 0.14), h + 0.043, -0.749, 0.031, 0.026, 1.471, 0x8c9a9e, metal);
            }
            line(v(k * 0.627, h - 0.029, -1.547), v(k * 0.627, h + 0.051, -1.301), 0.031, dark);
            line(v(k * 0.627, h + 0.051, -1.301), v(k * 0.627, h + 0.051, 0.321), 0.032, steel, metal);
            line(v(k * 0.627, h + 0.051, 0.321), v(k * 0.627, h - 0.03, 0.481), 0.03, dark);
        }
    }
    const shade = (s, t) => v(s * 1.507, 0.035, t * length * 1.279);
    b.quad(shade(-1, -1), shade(1, -1), shade(1, 1), shade(-1, 1), 0, finish.undercar);
    return b.geometry();
}

// 两个车道层共用车型，远处省去小于一个像素的装饰。车轮按各自车道的行程旋转。
export function vehicles(place, count) {
    const models = fleet.map(([name, color]) => [motorcar(name, color, false), motorcar(name, color, true)]);
    return Array.from({length: count}, (_, i) => {
        // 5 与 12 互质，一轮中每种车身及配色都经过一次。
        const pair = models[(i * 5 + 2) % models.length];
        const mesh = place(pair[0], false, false, false);
        let travelled = 0;
        mesh.onBeforeRender = (_r, _s, _c, _g, material) => {
            if (mesh.geometry === pair[0] || !material.uniforms?.odometer) return;
            material.uniforms.odometer.value = travelled;
            material.uniformsNeedUpdate = true;
        };
        return (pose, s) => {
            const {x, at, y, yaw, roll, distance} = pose;
            // 前后都能俯视两层车道，按真实距离切换车身细节，由相机视锥剔除画外车辆。
            mesh.geometry = pair[Math.abs(at - s) < 68 ? 1 : 0];
            travelled = distance;
            mesh.position.set(x, y, -at);
            mesh.rotation.set(0, yaw, roll, "YXZ");
        };
    });
}
