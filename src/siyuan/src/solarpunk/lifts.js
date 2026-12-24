import {MathUtils} from "three";
import {Block, finish, v, steel, ink, ivory, ice} from "./geometry.js";
import {lots} from "./skyline.js";

const {metal, lamp, trim, machinery} = finish;
const warm = 0xffd8a4,
    bronze = 0xb58559;
const [center, s, , depth, roof] = lots[8];
const z = -s + depth / 2 + 2.92;
const floor = (roof + 30) / 3;

// 与生态楼三个退台标高一致。每层到站后停留，配重与轿厢以同一速度反向运动。
function liftHeight(clock) {
    const t = MathUtils.euclideanModulo(clock, 40);
    const n = Math.floor(t / 10);
    const u = MathUtils.smootherstep(t % 10, 1.45, 8.55);
    const level = n < 2 ? n + u : 4 - n - u;
    return roof - (2 - level) * floor;
}

function shaft(b, x, side) {
    const bottom = roof - floor * 2 - 1.2,
        top = roof + 4.4;
    for (const k of [-1, 1]) {
        const a = x + k * 1.313;
        b.rod(v(a, bottom, z - 0.64), v(a, top, z - 0.64), 0.112, ink, metal);
        b.box(a, (bottom + top) / 2, z - 0.49, 0.089, top - bottom, 0.154, steel, metal);
        b.box(a, (bottom + top) / 2, z - 0.401, 0.057, top - bottom, 0.033, side < 0 ? ice : warm, trim);
        b.box(a, (bottom + top) / 2, z - 1.02, 0.031, top - bottom, 0.035, bronze, metal);
        for (let y = bottom; y < top - 0.32; y += 0.625)
            b.box(a + 0.05 * k, y, z - 0.389, 0.097, 0.038, 0.05, y % 2 < 0.6 ? warm : steel, trim);
    }
    b.slab(x, top, z - 0.85, 3.26, 0.723, 4.1, 0.423, ivory, metal);
    b.slab(x, top - 0.082, z - 0.85, 3.187, 0.091, 4, 0.39, warm, trim);
    b.box(x, top + 0.984, z - 0.874, 2.33, 0.517, 1.525, ink, machinery);
    for (let n = 0; n < 3; n++) {
        const y = roof - n * floor;
        b.box(x, y - 0.371, z - 2.2, 3.27, 0.714, 2.83, ink, metal);
        b.box(x, y - 0.138, z - 2.2, 3.379, 0.24, 2.843, ivory);
        for (const k of [-1, 1]) {
            b.rod(v(x + k * 1.29, y - 1.78, z - 3.31), v(x + k * 1.29, y - 0.28, z - 0.64), 0.16, steel, metal);
            b.box(x + k * 1.224, y + 1.406, z - 1.196, 0.186, 2.812, 0.221, ink);
            b.box(x + k * 1.198, y + 1.9, z - 1.075, 0.065, 0.94, 0.064, warm, lamp);
        }
        b.box(x, y + 2.875, z - 1.427, 2.78, 0.302, 0.74, ink, metal);
        b.box(x, y + 2.798, z - 1.04, 2.172, 0.082, 0.047, warm, lamp);
    }
}

function cabin(place, side) {
    const b = new Block(),
        glass = new Block();
    const accent = side < 0 ? ice : 0xffaf56;
    b.slab(0, -0.374, 0, 2.326, 0.395, 1.97, 0.501, steel, metal, 1.08);
    b.slab(0, -0.178, 0, 2.504, 0.094, 2.097, 0.535, accent, lamp);
    b.slab(0, 0.008, 0, 2.45, 0.447, 2.025, 0.517, ink, metal);
    b.slab(0, 2.399, 0, 2.44, 0.352, 2.068, 0.58, ivory, metal, 0.931);
    b.slab(0, 2.252, 0, 2.468, 0.16, 2.102, 0.608, ink);
    b.slab(0, 2.231, 0, 2.486, 0.039, 2.118, 0.596, warm, lamp);
    b.box(0, 1.34, -0.812, 1.713, 1.932, 0.053, 0x9d7548, finish.timber);
    for (const k of [-1, 1]) {
        b.box(0.844 * k, 1.321, -0.53, 0.119, 1.904, 0.556, warm, trim);
        b.rod(v(1.181 * k, 0.37, 0), v(1.181 * k, 2.325, 0), 0.071, ivory, metal);
        b.rod(v(k * 0.812, 0.37, 0.956), v(k * 0.812, 2.325, 0.956), 0.043, bronze, metal);
        b.rod(v(k * 0.794, 0.001, -0.983), v(k * 0.794, 2.626, -0.983), 0.131, steel, metal);
    }
    for (let i = 0; i < 12; i++) {
        const p = (j, y) => v(1.191 * Math.cos((Math.PI * j) / 12), y, 1.028 * Math.sin((Math.PI * j) / 12));
        glass.quad(p(i, 0.421), p(i + 1, 0.421), p(i + 1, 2.24), p(i, 2.24), 0x549caf, finish.glass);
        b.rod(p(i, 0.973), p(i + 1, 0.973), 0.039, bronze, metal, 0.039, 5);
    }
    for (const k of [-1, 1]) {
        const a = k * 0.37,
            h = 1.562 + 0.056 * side * k;
        b.rod(v(a, 0.433, 0.213), v(a, h - 0.223, 0.249), 0.166, k === side ? 0x805538 : ink, 0, 0.24, 8);
        b.ball(a, h, 0.234, 0.114, 0.148, 0.128, 0xad7854);
        b.ball(a, h + 0.052, 0.217, 0.12, 0.109, 0.131, 0x291d18);
    }
    const car = place(b, false, false, false);
    car.add(place(glass, false, true));
    const mass = new Block();
    mass.box(0, 1, -1.223, 0.545, 1.929, 0.213, ink, machinery);
    mass.box(0, 1, -1.103, 0.447, 0.199, 0.053, accent, trim);
    return {car, weight: place(mass, false, false, false)};
}

export function lifts(place) {
    const b = new Block();
    const cars = [-1, 1].map((side) => {
        const x = center + 1.751 * side;
        shaft(b, x, side);
        return {x, side, ...cabin(place, side)};
    });
    place(b, false, false, false);
    return (clock) => {
        for (const {car, weight, x, side} of cars) {
            const y = liftHeight(clock + (side < 0 ? 4 : 17));
            car.position.set(x, y, z);
            weight.position.set(x + side * 0.67, 2 * (roof - floor) - y, z);
        }
    };
}
