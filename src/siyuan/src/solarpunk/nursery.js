import {Block, finish, gold, ivory, steel, v} from "./geometry.js";
import {random, tau} from "../forest/math.js";
import {sign} from "./signs.js";
const {metal, lamp, trim, fluid, machinery, shell} = finish;
const casing = 0xb7c1b9,
    dark = 0x283037,
    copper = 0xb4714d,
    warm = 0xffc897;

// 每排独立的基质槽、滴灌管和灯架。高株的番茄往格栅上攀，叶菜留出平层。
export function beds(b, glass, plants) {
    const rand = random(317);
    // 近距离才分辨得出的细茎和果实单独合批，不参与镜像绘制。
    const detail = (b.detail ??= new Block());
    function rack(side, x, s) {
        const crops = [
            [4, 5, 7, 12, 6, 15, 8, 1],
            [12, 10, 15, 6, 5, 7, 4, 9],
            [6, 9, 14, 7, 11, 1, 8, 15],
            [2, 8, 11, 0, 3, 10, 9, 14],
        ];
        const bay = Math.floor((s - 62) / 4) + (side > 0 ? 7 : 0);
        let previous = [];
        const post = x - side * 0.849;
        for (const dz of [-1.894, 1.893]) {
            b.box(post, 0.32, -s + dz, 0.183, 0.647, 0.238, dark, metal);
            b.rod(v(post, 0.411, -s + dz), v(post, 6.12, -s + dz), 0.062, casing, metal);
            b.rod(
                v(post + side * 0.062, 0.431, -s + dz + 0.071),
                v(post + side * 0.062, 6.148, -s + dz + 0.071),
                0.021,
                copper,
                metal
            );
            b.rod(v(x + side * 0.695, 0.14, -s + dz), v(x + side * 0.695, 6.23, -s + dz), 0.086, dark, metal);
        }
        const X = x - side * 0.64;
        for (let k = 0; k < 4; k++) {
            const y = 0.511 + k * 1.456;
            const palette = crops[(k + bay) % 4];
            const row = [];
            b.slab(x, y, -s, 1.761, 0.153, 3.825, 0.143, k % 2 ? 0xd2d3cf : 0x849396, shell);
            b.slab(x, y + 0.145, -s, 1.637, 0.071, 3.731, 0.142, 0x665241, finish.soil);
            // 滴灌软管嵌在向内翻起的托盘边缘，供水支管在接头处折进根区。
            const edge = x - side * 0.801;
            b.rod(v(edge, y + 0.224, -s + 1.74), v(edge, y + 0.224, -s - 1.74), 0.018, 0x37423d, metal, 0.018, 6);
            for (const dz of [-1.69, 1.69]) {
                detail.rod(
                    v(edge, y + 0.224, -s + dz - 0.054),
                    v(edge, y + 0.224, -s + dz + 0.054),
                    0.029,
                    copper,
                    metal,
                    0.029,
                    7
                );
                detail.box(post, y + 0.02, -s + dz, 0.124, 0.111, 0.056, 0x475359, metal);
            }
            b.box(x, y - 0.087, -s, 1.57, 0.158, 3.691, dark, metal);
            if (k > 0) {
                // 光源嵌在托盘底面以下，铝槽两侧只遮掠射光。
                const shade = k % 2 ? 0xffdfc8 : 0xf5ffe0;
                const lip = X - side * 0.094;
                b.box(X, y - 0.17, -s, 0.191, 0.033, 3.61, 0x737d79, metal);
                b.box(lip, y - 0.192, -s, 0.023, 0.066, 3.644, 0x45515a, metal);
                for (const off of [-1.194, 0, 1.194]) {
                    b.box(X, y - 0.191, -s + off, 0.139, 0.017, 1.131, shade, trim);
                    b.light(v(X, y - 0.247, -s + off), shade, 1.893, 0.754, v(side * 0.22, -1, 0));
                }
            }
            b.box(post - side * 0.054, y + 0.067, -s - 0.91, 0.026, 0.075, 0.724, dark, metal);
            for (let j = 0; j < 3; j++) {
                b.box(
                    post - side * 0.079,
                    y + 0.074,
                    -s - 0.72 - j * 0.057,
                    0.013,
                    0.039,
                    0.027,
                    j === 2 ? gold : 0x84ffce,
                    lamp
                );
            }
            const count = 5 + ((bay * 5 + k * 7) % 3);
            for (let j = 0; j < count; j++) {
                const z = -s + 1.8 - (j + 0.419 + 0.162 * rand()) * (3.6 / count);
                // 同架上下和左右不放相同主株。后排错开一段，挺水茎、蔓生和莲座形作物交织。
                const options = palette.filter((id) => id !== row[j - 1] && id !== previous[j]);
                const kind = options[Math.floor(options.length * rand())];
                row.push(kind);
                const back = palette[(palette.indexOf(kind) + 3 + (j % 4)) % palette.length];
                const scale = kind === 4 ? 0.82 : kind === 3 || kind === 12 ? 0.687 : 0.783;
                const tx = x - side * (0.29 + 0.254 * rand());
                if ((k + bay) % 3 === 0) {
                    // 育苗区独立网杯，成熟叶菜使用整槽基质。
                    detail.slab(tx, y + 0.203, z, 0.336, 0.055, 0.339, 0.146, 0x667367, metal, 0.894, 0, 2);
                    detail.slab(tx, y + 0.249, z, 0.237, 0.013, 0.239, 0.118, 0x473b2f, finish.soil, 1, 0, 2);
                }
                if (j % 2 === 0) {
                    detail.rod(v(edge, y + 0.225, z), v(tx, y + 0.229, z + 0.057), 0.007, 0x282e2c, 0, 0.006, 4);
                    detail.rod(
                        v(edge, y + 0.22, z - 0.016),
                        v(edge, y + 0.22, z + 0.015),
                        0.031,
                        0x7c9681,
                        metal,
                        0.031,
                        5
                    );
                }
                const soil = y + ((k + bay) % 3 === 0 ? 0.247 : 0.198);
                plants.crop(b, tx, soil, z, scale * (0.66 + rand() * 0.471), kind, side);
                plants.crop(b, x + side * 0.26, y + 0.195, z - 0.163, 0.687 + 0.133 * rand(), back);
                if (kind === 4 || kind === 7) {
                    const t = post + side * 0.073,
                        c = v(t, y + (kind === 4 ? 0.88 : 0.575), z);
                    if (kind === 4) detail.rod(v(t, y + 0.182, z), v(t, y + 1.13, z), 0.008, copper, metal, 0.008, 5);
                    detail.rod(v(t, y + 0.24, z - 0.093), c, 0.012, 0x557432, 0, 0.008, 4);
                    for (let fruit = 0; fruit < 4; fruit++) {
                        const h = fruit * 0.087;
                        const p = v(
                            t + 0.06 * Math.sin(fruit * 3.8),
                            c.y - 0.052 - h * 0.74,
                            z + 0.071 * Math.cos(fruit * 2.9)
                        );
                        detail.rod(c, p, 0.004, 0x87a65b, 0, 0.003, 3);
                        const r = kind === 4 ? 0.04 : 0.026;
                        detail.ball(
                            p.x,
                            p.y,
                            p.z,
                            r,
                            kind === 4 ? 0.037 : 0.031,
                            r,
                            fruit === 3 ? 0xd97a26 : 0xcf2913,
                            0,
                            7
                        );
                        detail.ball(p.x, p.y + r * 0.8, p.z, 0.018, 0.008, 0.018, 0x5f9035, 0, 5);
                    }
                }
            }
            previous = row;
            if (k > 0 && (bay + k) % 3 !== 0) {
                const z = -s - 1.33 + rand() * 2.48;
                plants.vine(b, post - 0.143 * side, y + 0.232, z, 1.18 * rand(), v(post + 0.108 * side, y + 0.2, z));
            }
        }
        b.slab(x, 6.043, -s, 1.773, 0.124, 3.794, 0.133, dark, metal);
        b.box(X, 6.031, -s, 0.242, 0.062, 3.514, warm, trim);
        for (const offset of [-1.12, 0, 1.12]) b.light(v(X, 5.943, -s + offset), 0xffefbc, 1.33, 0.741);
        if (s === 66 || s === 78) {
            b.box(post - side * 0.08, 1.57, -s + 1.879, 0.089, 0.412, 0.811, dark);
            sign(b, side === 1 ? 10 : 11, post - side * 0.132, 1.581, -s + 1.879, 0.748, side);
        }
    }
    for (const side of [-1, 1]) {
        const x = 5 + side * 3.984;
        for (let s = 62; s < 84; s += 4) {
            if (s === 74 && side < 0) continue;
            rack(side, x, s);
        }
        const a = 5 + side * 2.738;
        // 回水沟、格栅和阀组，水面有随泵流向的细波。
        for (const k of [-1, 1]) {
            const u = a + k * 0.295;
            b.box(u, 0.11, -72, 0.073, 0.212, 23.95, casing, metal);
            b.box(u, 0.208, -72, 0.049, 0.026, 23.76, 0x69b8c1, trim);
        }
        b.quad(
            v(a - 0.27, 0.147, -60.04),
            v(a + 0.27, 0.147, -60.04),
            v(a + 0.27, 0.147, -83.95),
            v(a - 0.27, 0.147, -83.95),
            0x325e60,
            fluid
        );
        for (let s = 60.75; s < 84; s += 1.36) {
            b.box(a, 0.219, -s, 0.64, 0.042, 0.055, casing, metal);
            // 大部分回水沟覆以检修板，只在阀组附近露出水面。
            if (Math.abs(s - 64) < 0.69 || Math.abs(s - 72) < 0.69) continue;
            b.box(a, 0.193, -s, 0.525, 0.037, 1.322, 0x677476, metal);
            for (let j = -3; j <= 3; j++) b.box(a, 0.214, -s + j * 0.165, 0.371, 0.007, 0.026, dark);
        }
        for (const s of [62, 70, 82]) {
            const p = a + side * 0.153;
            b.slab(p, 0.169, -s, 0.46, 0.672, 0.58, 0.106, dark, metal);
            b.slab(p, 0.781, -s, 0.487, 0.094, 0.642, 0.102, steel, metal);
            b.box(p - side * 0.229, 0.526, -s, 0.042, 0.443, 0.477, ivory, machinery);
            b.box(p - side * 0.254, 0.711, -s, 0.033, 0.038, 0.268, 0x59ffca, lamp);
            for (const k of [-1, 1]) {
                const X = p + 0.082 * k;
                b.rod(v(X, 0.85, -s), v(X, 5.994, -s), 0.031, k === 1 ? copper : steel, metal);
                b.rod(v(X, 5.984, -s), v(x, 6.082, -s), 0.035, steel, metal);
                b.ball(X, 5.961, -s, 0.069, 0.064, 0.071, dark, metal);
            }
            b.rod(v(p, 0.873, -s + 0.196), v(p, 5.927, -s + 0.196), 0.044, 0x5aadaa, fluid);
            glass.rod(v(p, 0.854, -s + 0.196), v(p, 5.96, -s + 0.196), 0.069, 0xb8e9e1, finish.glass, 0.069, 14);
            for (let y = 1.2; y < 6; y += 1.458) b.rod(v(p, y, -s), v(p, y, -s + 0.211), 0.076, casing, metal, 0.077);
        }
    }
}

export function irrigation(place) {
    const movers = [];
    for (const side of [-1, 1]) {
        const hardware = new Block(),
            b = new Block(),
            spray = new Block(),
            rand = random(594);
        const x = 5 + side * (side < 0 ? 2.19 : 2.509);
        // 滑台贴着导轨朝通道的一侧走。支臂从背面接入架柱，留出夹持轮的连续行程。
        const track = x + side * 0.308,
            post = 5 + side * 3.135;
        for (const y of [2.972, 3.267]) {
            hardware.box(track, y, -72, 0.086, 0.057, 23.689, 0x77888e, metal);
            hardware.box(track - side * 0.043, y, -72, 0.013, 0.033, 23.695, 0x33383b, metal);
            hardware.rod(
                v(track - side * 0.029, y + 0.034, -60.15),
                v(track - side * 0.029, y + 0.034, -83.85),
                0.012,
                steel,
                metal,
                0.012,
                6
            );
        }
        for (const s of [60.106, 64.106, 68.106, 71.893, 76.106, 80.106, 83.893]) {
            const w = Math.abs(post - track);
            hardware.box((track + post) * 0.5 + side * 0.019, 3.119, -s, w - 0.021, 0.407, 0.091, dark, metal);
            hardware.box(post, 3.123, -s, 0.184, 0.541, 0.159, 0x7f8986, metal);
            hardware.rod(v(post, 2.602, -s), v(track + side * 0.052, 2.979, -s), 0.036, 0x73827e, metal, 0.027);
        }
        place(hardware);
        for (const dz of [-0.267, 0.267]) {
            b.casing(side * 0.232, 0.008, dz, 0.066, 0.313, 0.103, 0.02, 0x465154);
            for (const dy of [-0.061, 0.236]) {
                const p = (d) => v(side * d, dy, dz);
                b.rod(p(0.212), p(0.317), 0.035, steel, metal);
                b.rod(p(0.251), p(0.299), 0.051, dark, metal, 0.051, 12);
            }
            b.casing(-side * 0.271, -0.098, dz, 0.038, 0.052, 0.092, 0.012, 0x45505b);
        }
        // 双滚轮沿直轨往返，供水管与摄像头随车运动。
        b.casing(0, 0.039, 0, 0.457, 0.584, 0.871, 0.094, 0xd1d2c4, finish.ceramic);
        b.slab(0, -0.212, 0, 0.471, 0.043, 0.849, 0.134, dark, metal);
        b.slab(0, 0.213, 0, 0.459, 0.041, 0.857, 0.127, steel, metal);
        for (let k = -3; k <= 3; k++) b.box(0, 0.333, k * 0.064, 0.253, 0.016, 0.029, dark);
        b.box(-side * 0.242, 0.047, 0, 0.083, 0.348, 0.596, ivory, machinery);
        b.box(-side * 0.29, 0.177, 0, 0.022, 0.042, 0.406, gold, lamp);
        for (const k of [-1, 1]) {
            b.ball(0, 0.057, k * 0.445, 0.17, 0.177, 0.067, dark, metal);
            b.rod(v(0, 0.057, k * 0.475), v(0, 0.057, k * 0.526), 0.106, steel, metal, 0.098, 16);
            b.rod(v(0, 0.057, k * 0.517), v(0, 0.057, k * 0.535), 0.089, 0x60d9e0, trim, 0.087, 16);
            b.ball(0, 0.057, k * 0.531, 0.084, 0.084, 0.031, 0x1e3643, finish.windshield, 12);
            b.ball(0, 0.057, k * 0.557, 0.037, 0.037, 0.01, 0x6bcbeb, trim, 9);
            b.rod(v(side * 0.056, -0.22, k * 0.257), v(side * 0.34, -0.42, k * 0.258), 0.043, copper, metal);
            b.rod(v(side * 0.34, -0.42, k * 0.258), v(side * 0.493, -0.48, k * 0.258), 0.053, casing, metal, 0.071);
            for (let j = 0; j < 27; j++) {
                const p = v(side * 0.477, -0.47, k * 0.257);
                const t = rand(),
                    dir = tau * rand();
                const u = v(0.003, 0, 0);
                const end = p.clone().add(v(0, -0.022, 0.008));
                spray.quad(p, p.clone().add(u), end.clone().add(u), end, 0xf4ffff, finish.rain, t, dir, t, dir);
            }
        }
        const rig = place(b, false);
        rig.layers.enable(2);
        rig.add(place(spray, false, true));
        movers.push({rig, x, side});
    }
    return (time) => {
        for (const {rig, x, side} of movers) {
            const phase = 0.217 * time + side * 1.124;
            rig.position.set(x, 3.12, -72 + Math.sin(phase) * 9.016);
        }
    };
}
