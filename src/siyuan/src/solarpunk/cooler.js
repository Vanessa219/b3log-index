import {random} from "../forest/math.js";
import {finish, v} from "./geometry.js";
import {coolerOffset} from "./retail.js";
import {print, wrap} from "./packaging.js";

const {chrome, metal, juice, lamp} = finish;
const steel = 0x8d9fa1, rubber = 0x1a2428;
const flavors = [0xffce2b, 0xf58c0b, 0xd42c36, 0x94b83b, 0x71274d, 0xede477, 0xf4d9b2, 0x499591];

// 杯身、肩、玻璃口和防拆盖分开车削。里排沿同一货道补货，在门边留出能看见侧标的空隙。
function drink(b, x, y, z, id, turn, back) {
    const r = id >= 6 ? 0.049 : 0.046;
    const col = flavors[id], cap = id % 3 ? 0xf1e5ca : 0x283836;
    const canned = id === 7;
    const neck = id === 6 ? 0.029 : 0.021;
    const shoulder = id === 4 || id === 1 ? 0.203 : 0.229;
    const bottom = [
        [0, 0.009, col, juice], [0.033, 0.002, 0xd2e6d9, chrome],
        [r - 0.002, 0.006, col, juice], [r, 0.016, col, juice], [r, 0.022, col, juice],
    ];
    const top = canned ? [
        [r, 0.205, col, chrome], [0.045, 0.216, steel, chrome],
        [0.041, 0.218, 0xe6ece5, chrome], [0.042, 0.226, steel, chrome],
        [0.037, 0.226, steel, chrome], [0.036, 0.223, steel, chrome], [0, 0.223],
    ] : [
        [r, shoulder - 0.011, col, juice], [r - 0.001, shoulder, col, juice],
        [r - 0.006, shoulder + 0.014, col, juice], [neck + 0.003, 0.271, col, juice],
        [neck, 0.284, col, juice], [neck, 0.301, 0xb8d7ce, chrome],
        [neck + 0.003, 0.303, cap, metal], [neck + 0.003, 0.309, rubber, metal],
        [neck + 0.002, 0.311, cap, finish.ribbed], [neck + 0.003, 0.335, cap, metal],
        [neck, 0.337, cap, metal], [0, 0.337],
    ];
    const rings = bottom.concat(top);
    b.lathe(x, z, rings.map(([radius, h, c, mat]) => [radius, y + h, c, mat]), back ? 10 : 18);
    wrap(b, "juice" + id, x, y + (canned ? 0.035 : 0.052), z, r + 0.00088, canned ? 0.158 : 0.127, turn);
    if (canned) {
        b.casing(x - 0.001, y + 0.226, z - 0.008, 0.033, 0.005, 0.016, 0.002, 0xcacfc8, chrome);
        b.ball(x - 0.009, y + 0.227, z - 0.008, 0.007, 0.003, 0.005, rubber, 0, 5);
    }
}

function door(b, glass, z, side) {
    const x = 4.585;
    const low = 0.328, high = 2.556, width = 0.658, mid = (high + low) / 2;
    const panel = (u, y) => v(x + 0.012, y, z + (width - 0.048) * u);
    glass.quad(panel(-0.5, low), panel(0.5, low), panel(0.5, high), panel(-0.5, high),
        0xb2dbdf, finish.coolerDoor);
    for (const end of [-1, 1]) {
        const edge = z + end * (width / 2 - 0.014);
        b.casing(x, mid, edge, 0.062, high - low, 0.028, 0.004, rubber);
        b.box(x - 0.033, mid, edge, 0.004, high - low, 0.012, steel, chrome);
        b.box(x + 0.029, mid, edge - end * 0.015, 0.042, high - low, 0.012, 0x091416);
        const y = end < 0 ? low : high;
        b.casing(x, y, z, 0.061, 0.039, width, 0.005, rubber);
        b.box(x - 0.031, y, z, 0.003, 0.015, width - 0.01, steel, chrome);
        b.casing(x - 0.009, y - end * 0.088, z + side * 0.314, 0.083, 0.114, 0.041, 0.008, 0x414647);
    }
    const handle = z - side * 0.267;
    b.casing(x - 0.108, 1.358, handle, 0.036, 0.638, 0.029, 0.012, 0x9bacad, chrome);
    for (const y of [1.063, 1.653]) {
        b.casing(x - 0.052, y, handle, 0.115, 0.039, 0.031, 0.009, 0xbad3cd, chrome);
        b.box(x, y, handle, 0.052, 0.061, 0.04, rubber, metal);
        b.casing(x - 0.071, y, z - side * 0.297, 0.019, 0.052, 0.081, 0.007, rubber);
    }
}

export function cooler(b, glass, center) {
    const z = center + coolerOffset;
    const rng = random(363);
    const rows = [
        [7, 7, 6, 6], [4, 2, 2, 0], [1, 0, 3, 3], [2, 4, 5, 1], [5, 0, 4, 4],
    ];
    b.box(5.466, 1.393, z, 0.155, 2.74, 1.396, 0x31434b, metal);
    b.casing(5.014, 0.169, z, 0.921, 0.316, 1.409, 0.028, 0x39484c);
    b.casing(5.018, 2.689, z, 0.933, 0.228, 1.421, 0.033, 0x273331);
    b.casing(4.54, 2.691, z, 0.032, 0.193, 1.334, 0.009, 0x5b887b);
    print(b, "cold", 4.522, 2.691, z, 1.313, 0.182);
    for (let i = 0; i < 7; i++) {
        const y = 0.086 + i * 0.023;
        b.box(4.551, y, z, 0.014, 0.012, 1.272, 0x152329);
        b.box(4.546, y + 0.008, z, 0.012, 0.003, 1.282, steel, chrome);
    }
    for (const side of [-1, 1]) {
        const edge = z + 0.677 * side;
        b.box(5.027, 1.444, edge, 0.899, 2.308, 0.056, steel, metal);
        b.box(4.683, 1.444, edge - side * 0.034, 0.03, 2.273, 0.015, 0xcbf9ff, lamp);
        b.box(5.228, 1.444, edge - side * 0.06, 0.024, 2.273, 0.021, 0x3c494a, metal);
        door(b, glass, z + side * 0.331, side);
    }
    for (let i = 0; i < rows.length; i++) {
        const y = 0.381 + i * 0.439;
        b.casing(5.038, y - 0.024, z, 0.694, 0.045, 1.302, 0.008, 0xbdd2cd, metal);
        b.box(4.685, y - 0.012, z, 0.018, 0.059, 1.298, 0x364144, metal);
        b.box(4.683, y + 0.022, z, 0.02, 0.006, 1.297, 0xbde8ed, lamp);
        b.strip(4.736, y + 0.371, z - 0.629, z + 0.629, 0xc9efff, 0.754);
        for (const side of [-1, 1]) {
            const c = z + side * 0.321;
            b.box(4.674, y - 0.011, c, 0.017, 0.063, 0.151, rubber);
            print(b, "tag" + (12 + ((i + (side > 0 ? 1 : 0)) % 4)), 4.664, y - 0.011, c, 0.137, 0.053);
            for (let j = 0; j < 5; j++) {
                const slot = c + (j - 2) * 0.119;
                const flavor = rows[i][(side > 0 ? 2 : 0) + Number(j >= (i % 2 ? 2 : 3))];
                const front = rng() < 0.154 ? 1 : 0;
                for (let depth = front; depth < 3; depth++) {
                    const x = 4.797 + depth * 0.132 + 0.025 * rng();
                    const a = (rng() - 0.5) * (depth === 0 ? 0.583 : 1.623);
                    drink(b, x, y, slot + (rng() - 0.5) * 0.012, flavor, a, depth > 0);
                }
            }
        }
    }
}
