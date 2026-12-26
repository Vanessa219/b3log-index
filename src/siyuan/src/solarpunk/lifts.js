import {MathUtils} from "three";
import {Block, finish, v, steel, ink, ivory, ice} from "./geometry.js";
import {lots} from "./skyline.js";

const {metal, lamp, trim, machinery} = finish;
const warm = 0xffd8a4,
    bronze = 0xb58559;
const [center, s, , depth, roof] = lots[8];
const z = -s + depth / 2 + 2.92;
const floor = (roof + 30) / 3;
const guide = 1.38, counterweight = 1.694;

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
        const a = x + k * guide;
        b.rod(v(a, bottom, z - 0.64), v(a, top, z - 0.64), 0.112, ink, metal);
        b.box(a, (bottom + top) / 2, z - 0.49, 0.089, top - bottom, 0.154, steel, metal);
        b.box(a, (bottom + top) / 2, z - 0.401, 0.057, top - bottom, 0.033, side < 0 ? ice : warm, trim);
        if (k === side) {
            const track = x + k * counterweight;
            b.box(track, (bottom + top) / 2, z - 0.814, 0.107, top - bottom, 0.15, steel, metal);
            b.box(track, top + 0.119, z - 0.752, 0.303, 0.437, 0.686, ink, metal);
        }
        for (let y = bottom; y < top - 0.32; y += 0.625)
            b.box(a + 0.05 * k, y, z - 0.389, 0.097, 0.038, 0.05, y % 2 < 0.6 ? warm : steel, trim);
    }
    b.slab(x, top, z - 0.85, 3.26, 0.723, 4.1, 0.423, ivory, metal);
    b.slab(x, top - 0.082, z - 0.85, 3.187, 0.091, 4, 0.39, warm, trim);
    b.box(x, top + 0.984, z - 0.874, 2.33, 0.517, 1.525, ink, machinery);
    for (let n = 0; n < 3; n++) {
        const y = roof - n * floor;
        // 门槛退到轿厢背后，斜撑的两端分别落在后立座和导轨横托里。
        b.box(x, y - 0.371, z - 2.39, 3.27, 0.714, 2.45, ink, metal);
        b.box(x, y - 0.138, z - 2.37, 3.379, 0.24, 2.5, ivory);
        b.box(x, y - 1.686, z - 3.34, 2.952, 0.31, 0.304, ink, metal);
        for (const k of [-1, 1]) {
            const rail = x + k * guide;
            b.box(rail, y - 1.19, z - 3.34, 0.305, 1.284, 0.348, steel, metal);
            b.box(rail, y - 0.515, z - 0.981, 0.272, 0.369, 0.861, ink, metal);
            b.rod(v(rail, y - 1.681, z - 3.34), v(rail, y - 0.517, z - 1.167), 0.132, steel, metal, 0.109, 8);
            b.box(x + k * 1.224, y + 1.406, z - 1.196, 0.186, 2.812, 0.221, ink);
            b.box(x + k * 1.198, y + 1.9, z - 1.075, 0.065, 0.94, 0.064, warm, lamp);
        }
        b.box(x, y + 2.875, z - 1.53, 2.78, 0.302, 0.74, ink, metal);
        b.box(x, y + 2.798, z - 1.147, 2.172, 0.082, 0.047, warm, lamp);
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
        for (const height of [0.118, 2.471]) b.box(k * 1.229, height, -0.64, 0.232, 0.175, 0.282, ink, metal);
        b.box(0.844 * k, 1.321, -0.53, 0.119, 1.904, 0.556, warm, trim);
        b.rod(v(1.181 * k, 0.37, 0), v(1.181 * k, 2.325, 0), 0.071, ivory, metal);
        b.rod(v(k * 0.812, 0.37, 0.956), v(k * 0.812, 2.325, 0.956), 0.043, bronze, metal);
        b.rod(v(k * 0.794, 0.001, -0.983), v(k * 0.794, 2.626, -0.983), 0.131, steel, metal);
    }
    const rail = 1.396;
    for (let i = 0; i < 12; i++) {
        const p = (j, y) => v(1.191 * Math.cos((Math.PI * j) / 12), y, 1.028 * Math.sin((Math.PI * j) / 12));
        glass.quad(p(i, 0.421), p(i + 1, 0.421), p(i + 1, 2.24), p(i, 2.24), 0x549caf, finish.glass);
        const inside = j => p(j, rail).multiply(v(0.939, 1, 0.936));
        b.rod(inside(i), inside(i + 1), 0.039, bronze, metal, 0.039, 5);
    }
    for (const k of [-1, 1]) {
        // 前排乘客倚着扶手，另一人稍退后。领口、肩、肘和手腕连成一条轮廓。
        const front = k === side;
        const a = k * (front ? 0.347 : 0.43);
        const h = front ? 2.027 : 1.913;
        const depth = front ? 0.436 : 0.035;
        const coat = front ? (side > 0 ? 0x995e36 : 0x3d554c) : (side > 0 ? ink : 0x995955);
        const skin = front ? 0xab7151 : 0xcd9570;
        const hip = v(a, h - 0.779, depth - 0.067);
        b.rod(hip, v(a, h - 0.254, depth), 0.161, coat, 0, 0.192, 8);
        b.ball(a, h - 0.265, depth, 0.218, 0.115, 0.154, coat);
        b.rod(v(a, h - 0.21, depth), v(a, h - 0.065, depth + 0.031), 0.069, skin);
        b.ball(a, h, depth + 0.053, 0.103, 0.133, 0.116, skin);
        b.ball(a, h + 0.041, depth + 0.011, 0.111, 0.112, 0.126, front ? 0x291d18 : 0x553827);
        if (!front) b.ball(a, h, depth - 0.109, 0.069, 0.084, 0.072, 0x553827);
        for (const s of [-1, 1]) {
            b.rod(v(a + s * 0.112, 0.445, hip.z + s * 0.067), v(a + s * 0.077, hip.y + 0.122, hip.z),
                0.062, ink, 0, 0.096, 6);
            const elbow = v(a + s * 0.221, h - 0.539, depth + 0.122);
            const hand = front && s === k ? v(k * 0.537, rail + 0.031, 0.827) :
                v(a + s * 0.133, h - (front ? 0.78 : 0.487), depth + (front ? 0.083 : 0.383));
            b.rod(v(a + 0.148 * s, h - 0.238, depth), elbow, 0.077, coat, 0, 0.063, 6);
            b.rod(elbow, hand, 0.063, coat, 0, 0.043, 6);
            b.ball(hand.x, hand.y, hand.z, 0.052, 0.056, 0.067, skin, 0, 5);
        }
    }
    const car = place(b, false, false, false);
    car.add(place(glass, false, true));
    const mass = new Block();
    // 配重沿外轨侧面升降，错开三层候梯平台和轿厢的扫掠范围。
    mass.box(0, 1, -0.64, 0.324, 1.929, 0.213, ink, machinery);
    mass.box(0, 1, -0.52, 0.287, 0.199, 0.053, accent, trim);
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
            weight.position.set(x + side * counterweight, 2 * (roof - floor) - y, z);
        }
    };
}
