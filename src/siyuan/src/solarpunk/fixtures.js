import {MathUtils} from "three";
import {Block, finish, ink, ivory, steel, gold, v} from "./geometry.js";
import {gallery} from "./terraces.js";
import {workbench} from "./mechanical.js";
import {patisserie} from "./goods.js";
import {shopCenters} from "./retail.js";
import {sign} from "./signs.js";
import {advert} from "./billboards.js";
import {random, tau} from "../forest/math.js";

const graphite = 0x273037,
    brass = 0xc58c52,
    honey = 0xffcc86,
    walnut = 0x925332,
    turquoise = 0x59dfff;
const {metal, lamp, timber, trim, shell} = finish;

// 横向和侧向的显示面板。坐标随装配件移动。
function panel(b, x, y, z, w, h, side, type, col = ivory) {
    const p = (a, k) => v(x + (side ? 0 : w * a), y + k * h, z + (side ? w * a : 0));
    b.quad(p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5), col, type);
}

function batten(b, x, y, z, w, h, length, tone) {
    const radius = Math.min(0.012, w * 0.16, h * 0.19);
    const ends = [
        [-length / 2, 0.004],
        [-length / 2 + 0.006, 0],
        [length / 2 - 0.006, 0],
        [length / 2, 0.004],
    ];
    const vertex = (i, j) => {
        const corner = Math.floor(j / 3);
        const angle = ((corner + 0.5 * (j % 3)) * Math.PI) / 2;
        const [s, cut] = ends[i];
        return v(
            x + (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius) + (radius - cut) * Math.cos(angle),
            y + (corner < 2 ? 1 : -1) * (h / 2 - radius) + (radius - cut) * Math.sin(angle),
            z + s
        );
    };
    b.loft(4, 12, vertex, () => [tone, finish.plank]);
    for (const i of [0, 3]) {
        const cap = v(x, y, z + ends[i][0]);
        for (let j = 0; j < 12; j++) b.quad(cap, vertex(i, j), vertex(i, (j + 1) % 12), cap, tone, timber);
    }
}

function seat(b, x, z) {
    for (const k of [-1, 1]) {
        const p = z + 1.21 * k;
        b.slab(x, 0, p, 0.614, 0.033, 0.269, 0.047, 0x222726);
        b.slab(x, 0.026, p, 0.68, 0.073, 0.3, 0.051, graphite, metal, 0.931);
        b.slab(x, 0.099, p, 0.319, 0.289, 0.198, 0.043, steel, metal, 0.73);
        for (const side of [-1, 1]) {
            b.slab(x + 0.253 * side, 0.098, p, 0.044, 0.017, 0.044, 0.022, steel, metal, 1, 0, 2);
            b.box(x + 0.253 * side, 0.115, p, 0.023, 0.005, 0.006, graphite, metal);
        }
        b.box(x, 0.397, z + 1.21 * k, 0.85, 0.085, 0.14, graphite, metal);
    }
    for (let i = 0; i < 7; i++) {
        const a = x + (i - 3) * 0.113;
        batten(b, a, 0.464, z, 0.101, 0.067, 3.72, [0xa46c44, 0xab7851, 0xb27c52, 0xb18054][i % 4]);
        for (const k of [-1, 1]) b.ball(a, 0.498, z + k * 1.21, 0.009, 0.002, 0.009, 0x6a5744, metal, 5);
    }
    for (const i of [-1, 0, 1]) {
        const s = z + 1.64 * i;
        const a = v(x - 0.31, 0.47, s),
            c = v(x - 0.295, 0.691, s),
            d = v(x + 0.18, 0.691, s);
        b.rod(a, c, 0.028, steel, metal);
        b.rod(c, d, 0.029, steel, metal);
        b.rod(d, v(x + 0.3, 0.44, s), 0.029, steel, metal);
        batten(b, x - 0.064, 0.708, s, 0.47, 0.048, 0.071, walnut);
        for (const a of [-0.316, 0.298])
            b.slab(x + a, 0.492, s, 0.075, 0.024, 0.075, 0.034, graphite, metal, 0.858, 0, 2);
    }
    b.box(x - 0.349, 0.401, z, 0.039, 0.024, 3.53, honey, trim);
    // 中央扶手加宽为感应充电板，插座、读卡灯和线管固定在座架上。
    const bay = x - 0.057;
    b.casing(bay, 0.668, z, 0.514, 0.136, 0.293, 0.024, 0x444948);
    b.casing(bay, 0.741, z, 0.491, 0.043, 0.272, 0.016, walnut, finish.plank);
    b.casing(bay, 0.763, z, 0.306, 0.013, 0.192, 0.006, graphite);
    for (let j = 0; j < 22; j++) {
        const q = (i) => v(bay + 0.066 * Math.cos((i * tau) / 22), 0.771, z + 0.066 * Math.sin((i * tau) / 22));
        b.rod(q(j), q(j + 1), 0.0024, 0xa3b8b0, metal, 0.0024, 4);
    }
    const p = (a, c) => v(bay + a, 0.773, z + c);
    b.quad(p(-0.039, 0.006), p(0.006, -0.019), p(0.005, 0.002), p(-0.008, 0.018), 0xa1d9c7);
    b.quad(p(0.039, -0.006), p(-0.006, 0.019), p(-0.005, -0.002), p(0.008, -0.018), 0xa1d9c7);
    sign(b, 3, x - 0.316, 0.688, z, 0.236, 1);
    for (const side of [-1, 1]) {
        b.casing(x - 0.316, 0.632, z + side * 0.064, 0.008, 0.024, 0.049, 0.004, steel);
        b.box(x - 0.321, 0.632, z + side * 0.064, 0.003, 0.012, 0.035, 0x1f2727);
    }
    b.rod(v(x + 0.112, 0.442, z), v(x + 0.112, 0.637, z), 0.022, graphite, metal);
    b.box(x - 0.322, 0.632, z, 0.004, 0.008, 0.017, 0x8deeac, trim);
    for (const dz of [-1.176, 0, 1.176]) b.light(v(x - 0.443, 0.356, z + dz), 0xffc98b, 1.246, 0.487, v(-0.31, -1, 0));
    for (let j = 0; j < 4; j++) {
        const a = x + 0.313 + j * 0.022,
            h = 0.622 + j * 0.113;
        batten(b, a, h, z, 0.065, 0.096, 3.68, [0xa06b46, 0xa6734e, 0xae7b52, 0x996843][j]);
        for (const k of [-1, 1]) b.ball(a - 0.032, h, z + 1.44 * k, 0.004, 0.009, 0.009, 0x4d4d49, metal, 6);
    }
    for (const k of [-1, 1])
        b.rod(v(x + 0.32, 0.392, z + 1.44 * k), v(x + 0.401, 1.011, z + 1.44 * k), 0.035, graphite, metal);
}
export function concourse(b, suspend) {
    seat(b, 3.39, -7.1);
    // 玻璃内侧的双面灯箱和候车区的线路屏。
    b.slab(3.595, 0, -4.92, 1.312, 0.22, 0.46, 0.095, graphite, metal);
    b.slab(3.595, 0.22, -4.92, 1.23, 2.84, 0.209, 0.088, ink, metal);
    advert(b, 2, 3.596, 1.7, -4.799, 1.108, 2.22);
    b.box(3.6, 0.438, -4.784, 0.87, 0.021, 0.037, 0xff6b81, lamp);
    // 灯箱另一侧是站内导向，候车区两侧共用同一班次的实时数据。
    sign(b, 16, 3.595, 2.319, -5.054, 1.105, 0, true);
    sign(b, 0, 3.595, 1.913, -5.054, 1.105, 0, true);
    for (let i = 0; i < 14; i++) {
        b.box(3.595, 0.479 + i * 0.081, -5.036, 1.044, 0.046, 0.028, walnut, timber);
    }
    for (const x of [3.072, 4.105]) suspend(x, 4.92, 3.039);
    const p = -1.432;
    b.slab(p, 2.758, -9.624, 2.62, 0.855, 0.16, 0.067, graphite, metal);
    panel(b.displays, p, 3.188, -9.53, 2.48, 0.758, 0, finish.departures);
    panel(b.displays, p, 3.188, -9.718, -2.48, 0.758, 0, finish.departures);
    for (const x of [p - 1.09, p + 1.09]) suspend(x, 9.624, 3.585);
    // 站台上方的导线槽、绝缘夹和感应照明。
    for (const side of [-1, 1]) {
        const a = side === 1 ? 2.21 : -4.05,
            y = side === 1 ? 5.046 : 5.37;
        for (let i = 0; i < 6; i++) b.box(a, y + 0.125, 4 - i * 3.6, 0.159, 0.163, 0.14, graphite, metal);
        b.box(a, y, -5.03, 0.244, 0.16, 17.96, graphite, metal);
        for (let k = 0; k < 3; k++)
            b.rod(
                v(a + 0.099 * (k - 1), y + 0.063, 3.91),
                v(a + 0.099 * (k - 1), y + 0.063, -14),
                0.032,
                k === 1 ? brass : steel,
                metal
            );
        for (let i = 0; i < 10; i++) {
            const z = 3.041 - 1.795 * i;
            b.light(v(a, y - 0.253, z), i % 3 === 1 ? 0xffd5a5 : 0xd4edff, 7.26, 0.82, v(-side * 0.194, -1, 0));
            b.box(a, y - 0.084, z, 0.165, 0.039, 1.556, i % 3 === 1 ? 0xffdfb7 : 0xd4efff, trim);
            b.box(a, y - 0.012, z - 0.83, 0.306, 0.224, 0.041, steel, metal);
        }
    }
    for (const s of [3.2, 6.31, 9.25, 12.4]) {
        b.casing(-3.174, 0.496, -s, 0.157, 0.721, 0.453, 0.033, 0x4d5d62);
        b.casing(-3.088, 0.504, -s, 0.054, 0.638, 0.416, 0.019, 0x26363c);
        b.casing(-3.049, 0.679, -s, 0.027, 0.119, 0.351, 0.011, 0x1d282e);
        b.box(-3.054, 0.562, -s, 0.017, 0.008, 0.307, brass, metal);
        for (const dz of [-0.181, 0.181])
            for (const y of [0.237, 0.781]) {
                b.rod(v(-3.059, y, -s + dz), v(-3.048, y, -s + dz), 0.009, steel, metal, 0.002, 6);
            }
        for (let k = 0; k < 5; k++) b.box(-3.041, 0.37 + k * 0.036, -s, 0.023, 0.016, 0.291, steel, metal);
        for (let i = -2; i <= 2; i++) b.box(-3.034, 0.686, -s + i * 0.057, 0.008, 0.023, 0.048, 0xffc082, trim);
    }
    for (const s of [6.73, 8.79]) {
        b.casing(-3.058, 1.112, -s, 0.233, 0.307, 0.163, 0.035, graphite);
        b.casing(-2.942, 1.136, -s, 0.029, 0.11, 0.123, 0.014, 0x657176);
        b.casing(-2.926, 1.136, -s, 0.018, 0.051, 0.087, 0.007, turquoise, finish.signal);
        for (let i = -1; i <= 1; i++) b.box(-2.939, 1.031, -s + i * 0.023, 0.009, 0.003, 0.013, steel, metal);
    }
    for (const i of [-1, 1]) {
        const x = -2.352 + i * 0.104;
        for (let j = 0; j < 8; j++) {
            const z = 1.14 - 1.742 * j;
            const p = (a, c) => v(x + a, 0.001, z + c);
            b.quad(p(-0.036, -0.088), p(0.036, -0.032), p(0.036, 0.09), p(-0.036, 0.034), 0xffda99, finish.paving);
        }
    }
}

function pendant(b, x, z, top, size, tone) {
    b.rod(v(x, top, z), v(x, 3.61, z), 0.009, graphite);
    b.slab(x, top - 0.036, z, 0.116, 0.266, 0.116, 0.058, brass, metal);
    b.slab(x, top - 0.126, z, size, 0.126, size, size * 0.5, tone, metal, 0.41);
    b.slab(x, top - 0.14, z, size, 0.019, size, size * 0.5, brass, metal);
    b.ball(x, top - 0.161, z, 0.065, 0.116, 0.065, 0xffd79e, lamp, 10);
    b.slab(x, top - 0.157, z, size * 0.84, 0.015, size * 0.84, size * 0.4, honey, lamp);
    b.light(v(x, top - 0.271, z), 0xffc17b, 3.39, 1.174, v(-0.376, -1, 0));
}

function cup(b, x, y, z, tone) {
    // 纸杯卷边、瓦楞杯套和压盖共用同一轴线。封盖后杯顶低于配送箱内衬。
    const paper = 0xf1dfbd;
    const rings = [
        [0.001, 0, paper],
        [0.041, 0, paper],
        [0.042, 0.007, paper],
        [0.04, 0.011, paper],
        [0.043, 0.033, tone],
        [0.046, 0.035, tone],
        [0.049, 0.099, tone],
        [0.047, 0.103, paper],
        [0.049, 0.124, paper],
        [0.052, 0.127, graphite, metal],
        [0.052, 0.133, graphite, metal],
        [0.048, 0.135, graphite, metal],
        [0.047, 0.144, graphite, metal],
        [0.038, 0.146, graphite, metal],
        [0.035, 0.141, graphite, metal],
        [0.001, 0.141, graphite],
    ];
    b.lathe(
        x,
        z,
        rings.map(([r, h, c, m]) => [r, y + h, c, m]),
        20
    );
    b.box(x - 0.041, y + 0.146, z, 0.005, 0.003, 0.016, 0x111717);
    for (const a of [0, 1.047, 2.094]) {
        const at = (t) => {
            const h = 0.009 * Math.cos(t),
                k = 0.022 * Math.sin(t);
            return v(x - 0.048, y + 0.067 + Math.cos(a) * h + Math.sin(a) * k, z + Math.sin(a) * h - Math.cos(a) * k);
        };
        for (let i = 0; i < 12; i++) b.rod(at((i * tau) / 12), at(((i + 1) * tau) / 12), 0.0011, paper, 0, 0.0011, 4);
    }
}

// 吧凳的钢制底座、气杆、脚圈、弯木托与缝边皮垫共享一条旋转轴。
function stool(b, glass, z) {
    const x = 3.37,
        leather = finish.leather;
    const p = (a, y, r) => v(x + r * Math.cos(a), y, z + r * Math.sin(a));
    const shade = v(x, 0.004, z);
    const corner = (dx, dz) => shade.clone().add(v(dx * 0.372, 0, dz * 0.372));
    glass.quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), ink, finish.shadow);
    b.lathe(
        x,
        z,
        [
            [0.199, 0.002, 0x1d2024, metal],
            [0.209, 0.009, graphite, metal],
            [0.211, 0.027, graphite, metal],
            [0.194, 0.036, graphite, metal],
            [0.088, 0.045, graphite, metal],
            [0.059, 0.052, brass, metal],
            [0.057, 0.065, graphite, metal],
            [0.054, 0.068, graphite, metal],
            [0.052, 0.111, graphite, metal],
            [0.049, 0.34, brass, metal],
            [0.05, 0.356, 0x3a4448, metal],
            [0.037, 0.359, steel, metal],
            [0.037, 0.579, graphite, metal],
            [0.061, 0.587, graphite, metal],
            [0.076, 0.623, graphite, metal],
            [0.157, 0.637, graphite, metal],
            [0.171, 0.642, walnut, timber],
            [0.191, 0.651, walnut, timber],
            [0.202, 0.673, walnut, timber],
            [0.204, 0.695, brass, metal],
            [0.202, 0.702, 0x432b20, leather],
            [0.192, 0.709, 0x844728, leather],
            [0.2, 0.719, 0x7e4124, leather],
            [0.204, 0.735, 0xb4683c, leather],
            [0.204, 0.742, 0x97502e, leather],
            [0.201, 0.753, 0x95512f, leather],
            [0.194, 0.768, 0xa15d36, leather],
            [0.169, 0.776, 0xa15d36, leather],
            [0.102, 0.778, 0x9f5d3a, leather],
            [0, 0.774],
        ],
        24
    );
    for (let i = 0; i < 20; i++)
        b.rod(p((i * tau) / 20, 0.244, 0.227), p(((i + 1) * tau) / 20, 0.244, 0.227), 0.012, brass, metal, 0.012, 6);
    for (let i = 0; i < 3; i++) b.rod(v(x, 0.279, z), p((i * tau) / 3, 0.244, 0.227), 0.013, graphite, metal, 0.009, 6);
}

function coffee(b, glass, z) {
    b.box(6.21, 1.59, z, 0.328, 3.65, 5.56, walnut, timber);
    b.box(5.76, 0.645, z, 0.609, 0.071, 5.54, brass, metal);
    b.box(5.78, 0.32, z, 0.552, 0.638, 5.521, walnut, timber);
    const grain = random(438);
    const boards = [0x845038, 0x79503b, 0x85553e, 0x754630, 0x905f41];
    for (let j = 0; j < 35; j++) {
        const tone = boards[Math.floor(grain() * boards.length)];
        b.slab(4.064, 0.083, z - 2.612 + j * 0.154, 0.073, 0.86, 0.133, 0.008, tone, timber, 1, 0, 2);
    }
    b.slab(4.376, 0.06, z, 0.57, 0.882, 5.37, 0.072, 0x452e26, timber);
    // 台面压在阴角收口上。上下两道窄倒角分别接住灯带和天光。
    b.slab(4.261, 0.937, z, 0.912, 0.015, 5.477, 0.089, 0x49342a, finish.plank);
    b.slab(4.261, 0.951, z, 0.933, 0.105, 5.5, 0.093, 0x815338, finish.plank);
    b.slab(4.261, 1.055, z, 0.933, 0.009, 5.5, 0.093, 0x926348, finish.plank, 0.995);
    b.box(3.999, 0.911, z, 0.028, 0.039, 5.26, honey, lamp);
    for (const off of [-2, -1, 0, 1, 2]) b.light(v(3.878, 0.807, z + off), 0xffb368, 1.72, 0.873, v(-0.21, -1, 0));
    b.box(3.969, 0.135, z, 0.026, 0.061, 5.26, brass, metal);
    for (let j = 0; j < 4; j++) pendant(b, 4.514, z - 2.227 + j * 1.452, 2.57 + 0.163 * (j % 2), 0.397, brass);
    for (const pos of [-1.72, -0.61, 0.504]) stool(b, glass, z + pos);
    for (const side of [-1, 1]) {
        const p = z + 0.12 * side;
        b.slab(4.21, 1.065, p, 0.292, 0.059, 0.303, 0.047, graphite, metal);
        if (side < 0) cup(b, 4.213, 1.128, p, 0x356873);
    }
    patisserie(b, glass, z + 1.64);
    b.slab(4.188, 1.064, z - 1.88, 0.348, 0.043, 0.289, 0.037, graphite, metal);
    b.box(4.181, 1.204, z - 1.88, 0.075, 0.173, 0.076, steel, metal);
    b.box(4.141, 1.384, z - 1.88, 0.066, 0.297, 0.498, ink);
    sign(b, 5, 4.106, 1.384, z - 1.88, 0.447, 1);
}

// 机械臂取走柜台靠走道的一杯。两段水平摆臂与一支竖向伸缩轴使杯口始终水平。
export function barista(place) {
    const length = 1.207,
        reach = 1.112;
    const {smootherstep} = MathUtils;
    const baseX = 4.517,
        baseZ = -22.948,
        level = 1.81;
    const b = new Block();
    b.slab(baseX, 1.06, baseZ, 0.354, 0.104, 0.354, 0.177, graphite, metal, 0.82);
    b.slab(baseX, 1.153, baseZ, 0.234, 0.51, 0.234, 0.117, ivory, finish.paint, 0.77);
    b.slab(baseX, 1.568, baseZ, 0.202, 0.044, 0.202, 0.101, brass, metal);
    b.slab(baseX, 1.657, baseZ, 0.178, 0.198, 0.178, 0.089, graphite, metal);
    b.slab(baseX, 1.708, baseZ, 0.184, 0.021, 0.184, 0.092, honey, lamp);
    for (let j = 0; j < 8; j++) {
        const a = (j * tau) / 8;
        b.slab(
            baseX + 0.137 * Math.cos(a),
            1.149,
            baseZ + 0.137 * Math.sin(a),
            0.024,
            0.019,
            0.024,
            0.012,
            steel,
            metal,
            0.84,
            0,
            2
        );
    }
    for (let j = 0; j < 6; j++) b.box(baseX - 0.117, 1.258 + 0.023 * j, baseZ, 0.015, 0.009, 0.075, graphite, metal);
    const base = place(b, false);
    function part(model, parent, x = 0, y = 0, z = 0) {
        const mesh = place(model, false, false, false);
        parent.add(mesh);
        mesh.position.set(x, y, z);
        mesh.layers.enable(2);
        return mesh;
    }
    function boom(l, r, tone) {
        const p = new Block();
        p.casing(-l / 2, 0, 0, l + 0.14, 0.119, r * 2, 0.042, tone, finish.ceramic);
        for (const k of [-1, 1]) {
            p.rod(v(-0.078, 0.067, k * 0.039), v(-l + 0.078, 0.067, k * 0.039), 0.012, k > 0 ? graphite : steel, metal);
            for (const f of [0.169, 0.804]) p.casing(-l * f, 0.058, k * 0.039, 0.041, 0.051, 0.038, 0.011, steel);
        }
        p.box(-l / 2, 0.005, 0, l - 0.14, 0.046, 2 * r + 0.01, brass, metal);
        p.box(-l / 2, 0.005, r + 0.007, l * 0.372, 0.012, 0.005, honey, lamp);
        p.slab(-l, -0.083, 0, 0.188, 0.198, 0.188, 0.094, graphite, metal);
        p.slab(-l, 0.103, 0, 0.19, 0.086, 0.19, 0.095, steel, metal, 0.843);
        p.slab(-l, 0.157, 0, 0.187, 0.014, 0.187, 0.094, honey, lamp);
        p.slab(-l, 0.172, 0, 0.173, 0.023, 0.173, 0.084, graphite, metal);
        p.slab(-l, 0.194, 0, 0.112, 0.007, 0.112, 0.056, steel, metal);
        for (let j = 0; j < 6; j++) {
            const a = (tau * j) / 6;
            p.slab(
                -l + 0.07 * Math.cos(a),
                0.194,
                0.07 * Math.sin(a),
                0.014,
                0.006,
                0.014,
                0.007,
                steel,
                metal,
                1,
                0,
                2
            );
        }
        return p;
    }
    const upper = part(boom(length, 0.091, ivory), base, baseX, level, baseZ);
    const fore = part(boom(reach, 0.079, 0xa76838), upper, -length, 0.163, 0);
    const piston = new Block();
    for (const k of [-1, 1]) piston.rod(v(0.027 * k, 0, 0), v(0.027 * k, -1, 0), 0.016, steel, metal);
    piston.rod(v(0, 0, 0), v(0, -0.48, 0), 0.053, graphite, metal, 0.053, 16);
    piston.rod(v(0, -0.456, 0), v(0, -0.495, 0), 0.057, brass, metal, 0.051, 16);
    const stem = part(piston, fore, -reach);
    const collar = new Block();
    collar.slab(0, 0.054, 0, 0.175, 0.063, 0.191, 0.066, graphite, metal);
    collar.slab(0, 0.104, 0, 0.124, 0.077, 0.124, 0.062, ivory, finish.paint);
    collar.slab(0, 0.147, 0, 0.129, 0.018, 0.129, 0.065, honey, lamp);
    const grip = part(collar, base);
    const tong = new Block();
    tong.casing(0, 0.003, 0, 0.044, 0.114, 0.017, 0.007, steel);
    tong.rod(v(-0.026, 0.031, 0), v(0.024, 0.031, 0), 0.014, brass, metal);
    tong.casing(-0.023, 0.031, 0, 0.013, 0.017, 0.017, 0.005, graphite);
    tong.casing(0, -0.042, 0, 0.046, 0.052, 0.021, 0.008, graphite);
    const left = part(tong, grip),
        right = part(tong, grip);
    const cupModel = new Block();
    cup(cupModel, 0, 0, 0, walnut);
    const drink = place(cupModel, false);
    drink.layers.enable(2);
    return (t, car) => {
        const carry = smootherstep(t, 1.35, 3.38);
        const x = 4.213 - (4.213 - 2.44) * (carry - smootherstep(t, 5.796, 7.516));
        const z = -22.38;
        const y = 1.128 + 0.249 * smootherstep(t, 0.796, 1.361) - 0.869 * smootherstep(t, 3.445, 4.49);
        const lift = y + 0.117 + 0.164 * (1 - smootherstep(t, 0.037, 0.447)) + 0.787 * smootherstep(t, 4.839, 5.759);
        const dx = baseX - x,
            dz = z - baseZ;
        const angle = Math.acos(
            MathUtils.clamp((dx * dx + dz * dz - length * length - reach * reach) / (2 * length * reach), -1, 1)
        );
        upper.rotation.y = Math.atan2(dz, dx) + Math.atan2(reach * Math.sin(angle), length + reach * Math.cos(angle));
        fore.rotation.y = -angle;
        stem.scale.y = level + 0.163 - lift - 0.111;
        grip.position.set(x, lift, z);
        const grasp = smootherstep(t, 0.467, 0.739) - smootherstep(t, 4.543, 4.791);
        left.position.z = 0.081 - grasp * 0.024;
        right.position.z = -left.position.z;
        if (t < 4.568) {
            drink.visible = true;
            drink.position.set(x, y, z);
        } else {
            drink.visible = car.visible;
            drink.position.set(0, 0.505, 0.12).applyQuaternion(car.quaternion).add(car.position);
            drink.quaternion.copy(car.quaternion);
        }
    };
}

function studio(b, glass, z) {
    b.box(5.817, 1.76, z, 0.33, 3.61, 5.6, graphite, metal);
    workbench(b, z);
    for (const side of [-1, 1]) {
        const c = z + 1.649 * side;
        b.slab(4.55, 0.03, c, 1.15, 0.785, 1.59, 0.258, ink, metal);
        b.slab(4.55, 0.792, c, 1.178, 0.077, 1.607, 0.264, turquoise, trim);
        b.slab(4.55, 0.868, c, 1.231, 0.086, 1.659, 0.271, ivory, shell);
        b.slab(4.81, 0.954, c, 0.457, 0.292, 0.457, 0.228, graphite, metal, 0.711);
        b.slab(4.81, 1.167, c, 0.396, 0.052, 0.396, 0.198, turquoise, lamp);
        for (const k of [-1, 1]) {
            b.slab(4.306, 0.955, c + k * 0.414, 0.371, 0.048, 0.371, 0.18, graphite, metal);
            b.slab(4.306, 0.988, c + k * 0.414, 0.328, 0.021, 0.328, 0.164, turquoise, trim);
        }
        b.box(4.257, 2.789, c, 0.729, 0.041, 1.51, turquoise, lamp);
        b.light(v(4.254, 2.695, c), 0x9ce4ff, 3.458, 1.3, v(-0.39, -1, 0));
        b.box(3.668, 1.316, c + 0.999 * side, 0.081, 2.64, 0.054, steel, metal);
    }
    panel(glass, 3.647, 1.341, z, 5.242, 2.62, 1, finish.glass, steel);
    // 朝出站方向转过一个小角度，避开顶棚立柱。内侧长支架、外侧短支架分别回到店面角柱。
    const mount = advert(b, 0, 3.801, 1.642, z + 3.168, 1.419, 2.826, -0.264);
    for (const t of [0.134, 0.869]) {
        for (const u of [0.183, 0.821]) {
            const point = mount(u, t, -0.121);
            b.rod(point, v(3.717, point.y, z + 2.739), 0.038, graphite, metal);
        }
    }
    advert(b, 8, 4.321, 1.589, z, 0.99, 2.026, -Math.PI / 2);
}

// 两个工位交错取放。夹爪合拢后才抬起工件，另一端落稳后再松开。
function assemblyCycle(time) {
    const cycle = MathUtils.euclideanModulo(time, 10) / 5;
    const t = cycle % 1,
        {smootherstep} = MathUtils;
    const grip = smootherstep(t, 0.06, 0.139) - smootherstep(t, 0.861, 0.94);
    const lift = smootherstep(t, 0.15, 0.396) - smootherstep(t, 0.604, 0.85);
    const travel = 2 * smootherstep(t, 0.306, 0.694) - 1;
    return {z: (cycle < 1 ? 1 : -1) * travel * 0.414, y: 1.073 + 0.629 * lift, grip};
}

export function workshop(place) {
    const axis = v(0, 1, 0),
        direction = v(),
        joint = v(),
        target = v(),
        normal = v();
    const length = 0.606;
    function link(color, r) {
        const b = new Block();
        b.ball(0, 0, 0, r * 1.45, r * 1.399, r * 1.45, graphite, metal, 12);
        b.rod(v(0, 0, 0), v(0, length, 0), r, color, shell, 0.82 * r, 12);
        for (const k of [-1, 1]) {
            b.rod(v(k * r, 0.072, 0), v(k * r, length - 0.066, 0), 0.021, steel, metal);
            b.rod(v(k * r, 0.093, 0), v(k * r, 0.31, 0), 0.034, graphite, metal);
            b.ball(k * r * 1.43, 0, 0, 0.016, 0.061, 0.061, turquoise, lamp);
            b.box(0, 0.366, r * 0.954 * k, 0.053, 0.206, 0.022, graphite);
        }
        const mesh = place(b, false);
        return (a, p) => {
            mesh.position.copy(a);
            mesh.quaternion.setFromUnitVectors(axis, normal.subVectors(p, a).normalize());
        };
    }
    const machines = [-1, 1].map((side) => {
        const base = v(4.81, 1.289, -16.85 + 1.649 * side);
        const upper = link(gold, 0.118),
            lower = link(ivory, 0.093);
        const claw = new Block(),
            cell = new Block();
        claw.ball(0, 0, 0, 0.103, 0.088, 0.103, graphite, metal, 12);
        claw.slab(0, -0.103, 0, 0.314, 0.073, 0.104, 0.036, steel, metal);
        claw.box(-0.159, -0.067, 0, 0.009, 0.03, 0.088, turquoise, lamp);
        const palm = place(claw, false);
        const fingers = [-1, 1].map((k) => {
            const b = new Block();
            b.box(0, -0.172, 0, 0.045, 0.164, 0.082, graphite, metal);
            b.box(-k * 0.015, -0.232, 0, 0.034, 0.072, 0.093, steel, metal);
            const finger = place(b, false);
            palm.add(finger);
            return {finger, k};
        });
        cell.slab(0, -0.064, 0, 0.176, 0.128, 0.176, 0.088, ink, metal);
        cell.slab(0, -0.026, 0, 0.181, 0.052, 0.181, 0.09, side > 0 ? turquoise : honey, lamp);
        cell.slab(0, 0.062, 0, 0.104, 0.019, 0.104, 0.052, brass, metal);
        const part = place(cell, false);
        return (time) => {
            const {z, y, grip} = assemblyCycle(time + (side > 0 ? 2.73 : 0));
            part.position.set(4.306, y, base.z + z);
            target.copy(part.position);
            target.y += 0.24;
            // 等长连杆的肘部位于两端的垂直平分面上。
            const span = direction.subVectors(target, base).length();
            direction.normalize();
            normal.copy(axis).addScaledVector(direction, -direction.y).normalize();
            joint
                .lerpVectors(base, target, 0.5)
                .addScaledVector(normal, Math.sqrt(length * length - span * span * 0.25));
            upper(base, joint);
            lower(joint, target);
            palm.position.copy(target);
            for (const {finger, k} of fingers) finger.position.x = k * (0.173 - 0.054 * grip);
        };
    });
    return (time) => {
        for (const move of machines) move(time);
    };
}
export function shops(b, glass, plants) {
    for (let j = 0; j < 3; j++) {
        const z = shopCenters[j];
        b.box(5.14, -0.158, z, 3.2, 0.31, 5.714, steel, metal);
        b.box(4.954, 3.589, z, 3.761, 0.293, 5.65, graphite, metal);
        b.box(4.426, 3.998, z, 2.58, 0.529, 5.645, 0xb5ada3, shell);
        b.box(3.148, 3.75, z, 0.033, 0.058, 5.624, [turquoise, honey, 0xcfef71][j], trim);
        for (const side of [-1, 1]) {
            const c = z + side * 2.776;
            b.box(5.206, 1.734, c, 2.329, 3.478, 0.108, j === 1 ? 0x855a40 : graphite, timber);
            b.box(3.736, 1.727, c, 0.648, 3.431, 0.148, graphite, metal);
            for (let k = 0; k < 8; k++) b.box(4.167 + k * 0.233, 1.772, c, 0.022, 3.434, 0.158, brass, timber);
            b.box(3.406, 1.722, c, 0.042, 3.253, 0.041, j === 1 ? honey : turquoise, trim);
        }
        if (!j) studio(b, glass, z);
        if (j === 1) coffee(b, glass, z);
        for (let i = 0; i < 11; i++) {
            const d = z - 2.471 + i * 0.489;
            plants.rosette(b, 3.597, 4.233, d, 0.886);
            if (i % 3 === 1)
                plants.vine(
                    b,
                    3.091,
                    4.251,
                    d,
                    Math.abs(d - z) < 1.84 ? 0.582 + 0.13 * Math.cos(i + j) : 0.86 + i * 0.054
                );
        }
    }
    gallery(b, plants);
}
