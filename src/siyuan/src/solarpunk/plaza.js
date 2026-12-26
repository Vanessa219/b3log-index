import {Block, finish, ice, ink, ivory, steel, v} from "./geometry.js";
import {crossings, footingLip, piers, roadCenter} from "./street.js";

const {metal, trim, timber, lamp, solar} = finish;
const ground = -30;

// 从露台能俯看到的换乘庭院。两片斜挑的光伏雨棚共用排水脊，沿街一侧留出入口。
function shelter(b, x, s, span, side, accent) {
    const y = ground + 0.16;
    b.slab(x, y - 0.16, -s, 8.37, 0.21, span + 2.26, 1.16, 0xb8bbad, 0, 1, 0, 3);
    b.slab(x, y, -s, 2.41, 2.84, span - 1.19, 0.603, 0x386476, finish.window, 1, 0, 3);
    b.box(x, y + 2.78, -s, 2.58, 0.163, span - 0.91, steel, metal);
    for (const dz of [-1, 1]) {
        const z = -s + dz * (span * 0.5 - 0.257);
        b.rod(v(x, y, z), v(x, y + 3.72, z), 0.147, steel, metal, 0.104, 6);
        b.box(x + side * 2.31, y + 0.761, z, 0.61, 1.526, 0.466, ink);
        b.box(x + side * 2.31, y + 1.499, z, 0.639, 0.111, 0.509, accent, lamp);
    }
    const n = Math.round(span / 1.92);
    for (const k of [-1, 1]) {
        const reach = k === side ? 4.3 : 2.96;
        const p = (t, z, h = 0) => v(x + k * (0.082 + t * reach), y + 3.49 + 0.83 * t + h, -s + z);
        for (let j = 0; j < n; j++) {
            const z = span * (j / n - 0.5),
                end = z + span / n;
            b.quad(p(0, z), p(1, z), p(1, end), p(0, end), k === side ? 0x347c8b : 0x244560, solar);
            b.rod(p(0, z, 0.02), p(1, z, 0.02), 0.063, ivory, metal, 0.052, 5);
        }
        for (const t of [0, 1]) {
            b.rod(p(t, -span / 2), p(t, span / 2), 0.086, ivory, metal);
            if (t) b.rod(p(t, -span / 2, -0.102), p(t, span / 2, -0.102), 0.059, accent, lamp, 0.059, 5);
        }
        for (const f of [-1, 1]) {
            const z = (f * span) / 2;
            b.rod(p(0, z), p(1, z), 0.102, ivory, metal);
            b.rod(p(0, z, -1.531), p(0.674, z, -0.055), 0.086, steel, metal, 0.073, 5);
        }
        b.box(x + k * 2.32, y + 0.326, -s, 0.63, 0.466, span * 0.67, 0xaa7241, timber);
    }
}

function island(b, plants, shade, x, s, w, d, h, seed) {
    const rim = seed % 2 ? 0x9da9a1 : 0xb6b4a3;
    b.slab(x, ground, -s, w, 0.484, d, w * 0.48, rim, 0, 1, 0, 6);
    b.slab(x, ground + 0.48, -s, w - 0.386, 0.061, d - 0.46, w * 0.45, 0x65833f, finish.turf, 1, 0, 6);
    for (const [u, z, height] of [[x, -s + 0.171 * d, h], [x - 0.122 * w, -s - 0.207 * d, h * 0.732]]) {
        plants.tree(b, u, ground + 0.535, z, height);
        mulch(shade, u, ground + 0.541, z, Math.min(w * 0.34, d * 0.23, height * 0.19));
    }
    const direction = x < 0 ? 1 : -1;
    b.slab(x + direction * w * 0.5, ground + 0.254, -s, 0.59, 0.237, d * 0.55, 0.24, 0xaa7036, finish.plank);
    b.box(x + direction * (w * 0.5 + 0.278), ground + 0.27, -s, 0.047, 0.055, d * 0.44, 0xffbe82, trim);
}

// 楼脚的下沉入口与上层塔楼共用街墙，玻璃门后退，前面留出换乘的缓冲区。
function arcade(b, x, s, width, dir, accent, height) {
    const z = -s, y = ground + 0.18;
    const bays = Math.round(width / 2.58);
    b.slab(x, ground, z, width + 1.42, 0.092, 6.35, 0.714, 0xada798);
    b.slab(x, ground + 0.087, z, width + 0.668, 0.099, 5.69, 0.432, 0xc2b9a1);
    b.box(x, y + height * 0.5, z - dir * 0.72, width - 0.472, height, 2.894, 0x354657, finish.window);
    b.slab(x, y + height, z, width + 0.73, 0.319, 4.39, 0.734, 0x716858, metal);
    b.box(x, y + height + 0.026, z + dir * 2.206, width - 0.86, 0.078, 0.046, accent, lamp);
    for (let i = 0; i <= bays; i++) {
        const u = x + (i / bays - 0.5) * (width - 0.32);
        b.box(u, y + height * 0.49, z + dir * 0.846, 0.132, height, 0.872, 0xc0b797, metal);
        if (i < bays) {
            const center = u + (width - 0.32) / (2 * bays);
            b.box(center, y + height - 0.26, z + dir * 0.964, width / bays - 0.265, 0.234, 0.316,
                i % 3 === 0 ? 0xe69b49 : accent, trim);
            b.box(center, y + height + 0.327, z + 0.275 * dir, width / bays - 0.17, 0.038, 3.01, 0x38465b, solar);
        }
    }
    for (const side of [-1, 1]) {
        b.box(x + side * (width * 0.5 - 0.18), y + 1.28, z + dir * 1.54, 0.446, 2.56, 0.634, ink, metal);
        b.box(x + side * (width * 0.5 - 0.18), y + 1.62, z + dir * 1.866, 0.291, 1.012, 0.028, accent, trim);
    }
}

// 地下换乘厅的椭圆采光顶。外圈的拉杆、扇形电池片和内圈的透光带各自落在真实曲面上。
function concourse(b, x, s) {
    const n = 32, rings = [0.065, 0.317, 0.591, 0.805, 1];
    const point = (i, t, h = 0) => {
        const a = (i * Math.PI * 2) / n;
        const lift = 0.742 * Math.cos(a - 0.56);
        return v(x + 6.37 * t * Math.cos(a), ground + 4.163 + (1 - t * t) * 1.684 + t * lift + h,
            -s + 4.82 * t * Math.sin(a));
    };
    b.slab(x, ground, -s, 13.81, 0.125, 10.785, 5.36, 0xb9b8ab, 0, 1, 0, 8);
    b.slab(x, ground + 0.108, -s, 10.414, 3.027, 7.03, 3.51, 0x58777c, finish.window, 1, 0, 9);
    b.slab(x, ground + 3.073, -s, 10.569, 0.215, 7.244, 3.62, ink, metal, 1, 0, 9);
    for (let i = 0; i < n; i++) {
        for (const [j, r] of rings.entries()) {
            const end = point(i + 1, r);
            if (j === 0) {
                b.rod(point(i, r), end, 0.075, steel, metal, 0.075, 5);
                continue;
            }
            const start = rings[j - 1];
            const pane = j === 1 || (j === 2 && i % 4 === 1);
            b.quad(point(i, start), point(i + 1, start), end, point(i, r),
                pane ? 0x78a9bb : 0x244760, pane ? finish.window : solar);
            if (j === 1) b.rod(point(i, r), end, 0.047, ice, lamp, 0.047, 6);
            if (j === 4) b.rod(point(i, r), end, 0.111, ivory, metal, 0.111, 6);
            if (i % 2 === 0)
                b.rod(point(i, start, 0.031), point(i, r, 0.031), 0.054, 0xb49874, metal, 0.077, 6);
        }
        const foot = point(i, 0.839);
        foot.y = ground + 0.124;
        if (i % 2 === 0) {
            b.rod(foot, point(i, 1), 0.134, 0xc0b9a7, metal, 0.082, 6);
            b.rod(foot.clone().add(v(0, 2.714, 0)), point(i, 0.671), 0.064, steel, metal, 0.049, 5);
        }
        b.rod(point(i, 1, -0.143), point(i + 1, 1, -0.143), 0.046, 0xffca7c, lamp, 0.046, 5);
    }
    b.ball(x, ground + 5.83, -s, 0.513, 0.083, 0.382, steel, metal, 12);
}

// 一侧是斜挑遮阳的街角商廊，一侧是通透的换乘厅，给俯看的街区留出不同的屋顶轮廓。
function market(b, plants) {
    const x = -32.49, z = -114.26;
    b.slab(x, ground, z, 14.26, 0.139, 8.27, 2.637, 0x9a917c, 0, 1, 0, 6);
    b.slab(x, ground + 0.134, z, 11.97, 3.229, 6.09, 2.821, 0x659694, finish.window, 1, 0, 7);
    b.slab(x, ground + 3.354, z, 12.541, 0.292, 6.565, 3.126, 0xa9987a, metal, 1, 0, 6);
    b.slab(x, ground + 3.642, z, 11.617, 0.128, 5.621, 2.771, 0x557845, finish.soil, 1, 0, 6);
    for (let j = 0; j < 15; j++) {
        const f = j / 14;
        const p = v(x + 4.74 - f * 12.48, ground + 3.68, z + 1.616);
        const q = v(p.x + 0.731, ground + 4.42 + 0.795 * Math.sin(f * 3.8), p.z + 3.124 + 0.701 * Math.cos(f * 6.5));
        b.rod(p, q, 0.132, 0x996539, timber, 0.078, 5);
        if (j !== 14) {
            const across = v(-0.807, 0, 0);
            b.quad(p, p.clone().add(across), q.clone().add(across), q, j % 4 ? 0xc28048 : 0xf1b171, timber);
            b.rod(q, q.clone().add(across), 0.051, 0xffdf8a, lamp, 0.058, 5);
        }
        if (j % 4 === 1) b.rod(v(p.x, ground, p.z + 2.241), q, 0.092, steel, metal, 0.061, 6);
    }
    for (const [u, w, size] of [[-4.122, -0.436, 2.63], [-2.19, 0.087, 2.2], [2.465, -0.848, 3.104]])
        plants.tree(b, x + u, ground + 3.754, z + w, size);
}

// 停车桩朝向慢行道，保留空位。车架以实际轴距连接，几个车筐和电池包的位置不同。
function cycleStand(b, x, s, count, empty) {
    const side = Math.sign(x);
    const tube = (p, q, r, color, type = metal) => b.rod(p, q, r, color, type, r, 5);
    b.slab(x, ground, -s, 2.571, 0.075, count * 0.927, 0.262, 0x858e8c);
    for (let j = 0; j < count; j++) {
        const z = -s + (j - 0.5 * (count - 1)) * 0.893;
        const p = (u, h, w = 0) => v(x + side * u, ground + 0.076 + h, z + w + 0.19 * u);
        b.box(x + side * 0.792, ground + 0.51, z, 0.196, 0.86, 0.233, 0x313d42, metal);
        b.box(x + side * 0.792, ground + 0.943, z, 0.204, 0.061, 0.242, empty.includes(j) ? ice : 0xffbb55, lamp);
        if (empty.includes(j)) continue;
        const hue = j % 2 ? 0xd37a32 : 0x5eacb3;
        for (const axle of [-0.559, 0.559]) {
            const wheel = (k) => p(axle + 0.302 * Math.cos(k), 0.303 + 0.302 * Math.sin(k));
            for (let i = 0; i < 12; i++) tube(wheel(i * Math.PI / 6), wheel((i + 1) * Math.PI / 6), 0.037, ink);
            tube(p(axle, 0.307), p(axle * 0.663, 0.859), 0.061, hue);
        }
        tube(p(-0.559, 0.303), p(0, 0.298), 0.034, ink);
        tube(p(0, 0.298), p(0.371, 0.794), 0.068, hue);
        tube(p(0, 0.298), p(-0.37, 0.867), 0.079, 0x293539);
        tube(p(0.37, 0.855), p(0.312, 1.108), 0.038, steel);
        tube(p(0.312, 1.108, -0.271), p(0.312, 1.108, 0.271), 0.031, ink);
        b.box(x - side * 0.348, ground + 0.967, z - 0.06, 0.242, 0.073, 0.211, 0x433b37);
        if (j % 2) b.box(x - side * 0.709, ground + 0.81, z - 0.091, 0.389, 0.217, 0.437, 0x90643d, timber);
    }
}

// 与广场上的接触阴影合批。按树池净宽限制覆盖范围，避免跨出石材边沿。
function mulch(shade, x, y, z, r) {
    const p = (u, w) => v(x + u * r, y + 0.011, z + w * r);
    shade.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), 0, finish.mulch);
}

// 连桥正下方是横向的步行绿廊。骑行道在主路前停线，靠高架的一侧留给换乘铺面。
function promenade(b, plants, shade, footprint) {
    const asphalt = 0x45666a;
    for (const side of [-1, 1]) {
        const mid = roadCenter + side * 97;
        b.box(mid, ground + 0.029, -46.626, 171.2, 0.055, 3.795, asphalt);
        for (const edge of [-1, 1]) {
            b.box(mid, ground + 0.057, -46.626 + 1.651 * edge, 171.2, 0.04, 0.093, ivory);
            b.box(mid, ground + 0.069, -46.626 + 1.997 * edge, 171.2, 0.136, 0.171, steel);
        }
        for (let j = 0; j < 36; j++) {
            const x = roadCenter + side * (12.521 + j * 4.792);
            b.box(x, ground + 0.064, -46.626, 1.778, 0.014, 0.087, 0xe8c679);
        }
        for (let j = 0; j < 9; j++) {
            const x = roadCenter + side * (17.96 + j * 14.263);
            const h = 3.976 + 2.06 * Math.sin(2.41 * j + 0.314 * side);
            const z = j % 2 ? -50.416 : -42.692;
            const w = 6.21 + j % 4;
            b.slab(x, ground, z, w, 0.387, 2.113, 0.836, 0xa8a9a6, 0, 1, 0, 3);
            b.slab(x, ground + 0.379, z, w - 0.467, 0.117, 1.676, 0.707, 0x597444, finish.turf);
            footprint(x, -z, w, 2.116);
            plants.tree(b, x - w * 0.235, ground + 0.444, z, h);
            plants.tree(b, x + w * 0.253, ground + 0.444, z, 5.12 - h * 0.49);
            mulch(shade, x - w * 0.235, ground + 0.496, z, 0.83);
            mulch(shade, x + w * 0.253, ground + 0.496, z, 0.71);
            b.box(x, ground + 0.311, z - 1.069, w * 0.723, 0.194, 0.633, 0x9c683f, timber);
            b.box(x, ground + 0.264, z - 1.395, w * 0.702, 0.066, 0.044, 0xffb65c, trim);
            const p = v(x, ground + 5.36, z), q = v(x, ground + 5.82, (z - 46.626) / 2);
            b.rod(v(x, ground, z), p, 0.097, ink, metal, 0.068, 6);
            b.rod(p, q, 0.078, steel, metal);
            b.rod(q, q.clone().add(v(side * 1.27, 0, 0)), 0.09, j % 3 ? 0xffe0b4 : 0xbef8ff, lamp);
        }
    }
    for (const [x, s, w, dir, accent, height] of [
        [22.7, 56.632, 12.526, 1, ice, 4.321],
        [43.3, 55.494, 15.318, 1, 0x97eca2, 3.533],
        [45.7, 37.497, 19.716, -1, 0xffab68, 6.71],
        [-23.55, 56.622, 13.127, 1, 0xffcb72, 4.535],
        [-45.06, 56.234, 14.868, 1, 0xb993ff, 3.82],
        [-63.8, 56.846, 15.39, 1, ice, 7.717],
    ]) {
        arcade(b, x, s, w, dir, accent, height);
        footprint(x, s, w, 5.16);
    }
    cycleStand(b, 16.838, 51.93, 3, [1]);
    cycleStand(b, -26.623, 50.112, 4, [2]);
}

export function plaza(place, plants, lots, beds) {
    const b = new Block(), shade = new Block();
    arcade(b, -25.52, 103.71, 13.39, -1, 0xffc289, 3.215);
    arcade(b, -23.66, 129.87, 10.68, 1, ice, 3.719);
    arcade(b, 35, 130.77, 15.64, 1, 0xbbffa6, 4.577);
    concourse(b, 33.415, 111.362);
    market(b, plants);
    cycleStand(b, -12.877, 100.396, 6, [2, 3]);
    cycleStand(b, 20.548, 118.391, 5, [1, 4]);
    cycleStand(b, -12.614, 72.311, 4, [0]);
    for (const [x, s, span, accent] of [
        [-17.97, 62.77, 9.71, ice],
        [17.59, 106.72, 12.18, 0xffcb78],
        [-18.04, 114.12, 14.17, 0x9bffb4],
        [18.46, 135.4, 10.6, 0x8edaff],
    ])
        shelter(b, x, s, span, x < 0 ? 1 : -1, accent);
    for (const [i, plot] of [
        [-41.948, 113.946, 3.865, 14.759, 6.474],
        [-32.295, 125.956, 7.81, 4.432, 5.192],
        [27.722, 103.91, 4.389, 7.647, 5.738],
        [43.523, 111.672, 4.563, 14.881, 6.146],
        [28.615, 122.831, 3.505, 6.348, 3.49],
        [-14.88, 79, 2.95, 10, 5.61],
        [-14.044, 91.7, 2.4, 7.76, 4.17],
        [17.34, 60.9, 4.1, 16.6, 6.37],
        [16.77, 75, 3.37, 9.01, 4.54],
        [16.94, 97.53, 3.21, 5.281, 3.87],
        [17.03, 118.23, 3.175, 7.12, 5.973],
        [23.91, 106.61, 4.67, 14.171, 6.608],
        [24.344, 122.95, 3.671, 12.82, 5.063],
        [-21.18, 105.526, 3.416, 7.62, 4.37],
        [-15.22, 126.37, 3.27, 7.163, 6.12],
        [16.297, 126.944, 2.97, 5.774, 3.66],
        [23.67, 132.74, 2.94, 3.28, 3.64],
    ].entries())
        island(b, plants, shade, ...plot, i);
    // 沿路灯杆向车道内悬挑，不占用地面四车道和上层匝道。
    for (const k of [-1, 1])
        for (let s = 34 + (k + 1) * 4; s < 168; s += 18) {
            const x = roadCenter + k * 5.939;
            if (crossings.some(at => Math.abs(at - s) < 2.13) ||
                piers.some(p => Math.hypot(p.x - x, p.s - s) < p.r + 0.52)) continue;
            const p = v(x, ground + 5.481, -s),
                q = v(x - k * 1.727, ground + 5.962, -s);
            b.rod(v(x, ground, -s), p, 0.083, steel, metal, 0.041, 5);
            b.rod(p, q, 0.104, ivory, metal, 0.078, 5);
            b.rod(
                p
                    .clone()
                    .lerp(q, 0.363)
                    .add(v(0, -0.092, 0)),
                q.clone().add(v(0, -0.093, 0)),
                0.069,
                k < 0 ? 0xffe1a2 : ice,
                lamp,
                0.061,
                5
            );
        }
    // 墩柱在路面上有独立的混凝土承台与深色压圈，沿街树池和承台共用同一批接触阴影。
    for (const {x, s, r} of piers) {
        if (Math.abs(x) > 55) continue;
        const width = 2 * (r + footingLip);
        b.slab(x, ground, -s, width, 0.47, width, r * 0.72, 0x989891, finish.mineral, 0.94, 0, 3);
        b.slab(x, ground + 0.451, -s, 2 * r + 0.27, 0.21, 2 * r + 0.27, r, 0x485459, metal, 0.96, 0, 3);
    }
    place(b, false, false, false);
    // 楼脚、站棚和墩座的天光遮蔽延伸到路面上，避免被远景日照贴图的低分辨率抹掉。
    function footprint(x, s, w, d) {
        const p = (u, t) => v(x + u * w * 0.692, ground + 0.022, -s + t * d * 0.702);
        shade.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), 0, finish.plinth);
    }
    const street = new Block();
    promenade(street, plants, shade, footprint);
    place(street, false, false, false);
    for (const [x, s, w, d] of lots) footprint(x, s, w, d);
    footprint(-32.49, 114.26, 14.8, 8.82);
    footprint(33.415, 111.362, 13.7, 10.67);
    for (const {x, s, r} of piers) {
        if (Math.abs(x) <= 55) footprint(x, s, 2.7 * r + 1.04, 2.7 * r + 1.04);
    }
    for (const {x, s, depth, offset} of beds) {
        footprint(x, s, 2.19, depth + 0.486);
        mulch(shade, x, -29.558, -s + offset, Math.min(0.72, depth * 0.5 - 0.162 - Math.abs(offset)));
    }
    place(shade, false, true, false);
}
