import {Block, finish, v, ink, steel} from "./geometry.js";

const {metal, trim, lamp, seat, enamel, strap} = finish;
const deck = 0.232;
const seats = [
    [-4.14, -3.55, -1.14, -0.54, 0.074, 0.689],
    [-4.18, -3.58, -1.124, -0.538, 0.046, 0.631, 1.215, 3.526, 4.146],
    [-4.18, -3.58, -1.12, -0.52, 0.09, 0.697, 1.228, 3.526, 4.146],
    [-0.722, -0.116, 0.492, 1.097, 3.526, 4.146],
];

// 软包从座面前缘一直包到靠背背面。每个截面的半宽、厚度和侧翼深度各自变化。
function bucket(b, z, fabric, priority) {
    // 靠背截面按前片、嵌边、靠墙背板的次序绕行。
    const sections = [
        [0.664, -0.971, 0.229, 0.125, 0.011],
        [0.768, -0.981, 0.254, 0.137, 0.027],
        [0.907, -0.988, 0.268, 0.14, 0.051],
        [1.096, -1.023, 0.265, 0.126, 0.072],
        [1.226, -1.054, 0.258, 0.109, 0.052],
        [1.368, -1.079, 0.26, 0.11, 0.028],
        [1.477, -1.101, 0.261, 0.096, 0.025],
        [1.535, -1.104, 0.249, 0.079, 0.017],
        [1.575, -1.122, 0.204, 0.048, 0.008],
        [1.586, -1.148, 0.117, 0.012, 0.001],
    ];
    const contour = [
        [0, 0],
        [0.59, 0.039],
        [0.748, 0.004],
        [0.866, 0.216],
        [0.954, 0.127],
        [1, -0.266],
        [0.981, -0.873],
        [0.83, -1],
        [-0.83, -1],
        [-0.981, -0.873],
        [-1, -0.266],
        [-0.954, 0.127],
        [-0.866, 0.216],
        [-0.748, 0.004],
        [-0.59, 0.039],
    ];
    const side = priority ? 0x7b4839 : 0x283e4b;
    b.loft(
        sections.length,
        contour.length,
        (i, j) => {
            const [y, x, w, d, r] = sections[i],
                [u, vv] = contour[j];
            const bulge = j < 6 || j > 9 ? r * Math.abs(u) ** 3 : 0;
            return v(x + d * vv + bulge, y - Math.max(0, i - 6) * 0.006 * u * u, z + w * u);
        },
        (_, j) => (j >= 5 && j < 10 ? [0x33414a, enamel] : [j < 2 || j >= 13 ? fabric : side, seat])
    );

    // 头枕上下向靠背内收，浅色面套的滚边压进布料里。
    const head = [
        [1.288, 0.109, 0.001],
        [1.295, 0.168, 0.016],
        [1.326, 0.19, 0.063],
        [1.414, 0.193, 0.081],
        [1.499, 0.179, 0.057],
        [1.528, 0.151, 0.021],
        [1.535, 0.107, 0.002],
    ];
    b.loft(
        head.length,
        12,
        (i, j) => {
            const [y, w, d] = head[i];
            const a = (j * Math.PI) / 6;
            const u = Math.sin(a);
            return v(
                -1.084 - (y - 1.32) * 0.171 + d * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6,
                y - (i - 3) * 0.007 * u * u,
                z + w * Math.sign(u) * Math.abs(u) ** 0.734
            );
        },
        (i, j) => [i === 0 || j === 2 || j === 9 ? side : priority ? 0xd48343 : 0xadbdba, seat]
    );
    for (const sign of [-1, 1]) {
        const edge = z + sign * 0.219;
        b.rod(v(-1.173, 0.431, edge), v(-0.755, 0.597, edge), 0.034, ink, metal, 0.023, 5);
        b.rod(v(-1.055, 1.013, edge), v(-1.103, 1.259, edge), 0.007, 0x61747a, seat, 0.005, 4);
    }
    b.slab(-0.872, 0.585, z, 0.566, 0.054, 0.524, 0.087, 0x384954, enamel, 1, 0, 2);
    b.slab(-0.872, 0.638, z, 0.583, 0.089, 0.517, 0.084, fabric, seat, 0.989, 0, 3);
    b.slab(-0.864, 0.723, z, 0.556, 0.019, 0.488, 0.069, fabric, seat, 0.948, 0, 3);
}

function handle(b, z, tone) {
    const top = v(0.282, 2.205, z),
        hook = v(0.282, 2.078, z);
    b.rod(top, hook, 0.012, 0x514238, strap, 0.011, 6);
    b.ball(0.282, 2.204, z, 0.032, 0.031, 0.038, steel, metal, 6);
    b.rod(v(0.282, 2.156, z), v(0.282, 2.12, z), 0.019, tone, strap, 0.017, 6);
    const points = [
        hook,
        v(0.282, 1.963, z - 0.079),
        v(0.282, 1.94, z - 0.054),
        v(0.282, 1.94, z + 0.054),
        v(0.282, 1.963, z + 0.079),
        hook,
    ];
    for (let i = 0; i < 5; i++) b.rod(points[i], points[i + 1], 0.012, tone, strap, 0.012, 5);
}

export function saloon(place, parent, car, panes) {
    const b = new Block();
    const first = car === 0,
        last = car === 3;
    const lo = last ? -1.21 : -4.71,
        hi = first ? 1.21 : 4.71;
    const span = hi - lo,
        center = (lo + hi) / 2;
    b.box(0, 0.188, center, 2.38, 0.087, span, 0x86786b, metal);
    b.box(0, 2.48, center, 2.26, 0.061, span, 0xd0c8b9, enamel);
    for (const x of [-0.458, -0.391, 0.39, 0.457]) b.box(x, 2.441, center, 0.034, 0.026, span, ink);
    b.box(-1.106, 2.276, center, 0.348, 0.127, span, 0xc4b9a8, enamel);
    b.box(-0.931, 2.253, center, 0.018, 0.031, span - 0.062, 0xffe1ad, lamp);
    b.box(-1.175, 0.527, center, 0.11, 0.569, span, 0x586467, enamel);
    for (const sign of [-1, 1]) {
        b.box(0.787 * sign, 2.426, center, 0.159, 0.027, span, 0xffe2b2, lamp);
        b.box(1.28 * sign, 2.32, center, 0.081, 0.11, span, 0xe8d4bb, trim);
        for (const [a, c] of first && sign === 1
            ? [
                  [lo, -3.31],
                  [-1.37, hi],
              ]
            : [[lo, hi]]) {
            b.box(1.25 * sign, 0.88, (a + c) / 2, 0.117, 0.52, c - a, 0xa5b2bb, metal);
            b.box(1.261 * sign, 1.12, (a + c) / 2, 0.15, 0.045, c - a, 0x36424b);
        }
        if (first && sign === 1) {
            // 首节车厢的站台侧必须留出开启的车门。
            b.box(1.092, 0.533, -0.163, 0.183, 0.14, 2.49, steel, metal);
        }
    }
    b.rod(v(0.282, 2.214, lo), v(0.282, 2.214, hi), 0.024, steel, metal);
    for (const z of [lo + 0.07, hi - 0.08, 0]) {
        b.rod(v(0.282, 2.214, z), v(0.282, 2.46, z), 0.019, steel, metal);
    }
    for (const [j, z] of seats[car].entries()) {
        const fabric = [0x497383, 0x417873, 0x536f88, 0x8f6452][car];
        bucket(b, z, j === 0 ? 0x995139 : fabric, j === 0);
        if (j % 2 === 0) handle(b, z, j ? 0xc2c8bd : 0xf2ad57);
        if (!j || z - seats[car][j - 1] > 0.68) {
            b.rod(v(-0.593, deck, z - 0.28), v(-0.593, 2.436, z - 0.28), 0.019, steel, metal);
            b.rod(v(-0.59, 0.857, z - 0.28), v(-1.18, 0.857, z - 0.28), 0.029, steel, metal);
        }
    }
    for (const z of [lo, hi]) {
        b.box(0, 1.347, z, 2.512, 2.224, 0.047, 0x717e87, metal);
        b.box(0, 1.424, z - Math.sign(z) * 0.038, 1.324, 1.032, 0.012, ink);
    }
    parent.add(place(b, false, false, false), place(panes, false, true, false));
}
