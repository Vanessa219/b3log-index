import {Block, finish, ink, ivory, steel, v} from "./geometry.js";
import {tau} from "../forest/math.js";
import {sign} from "./signs.js";
import {vehicles} from "./vehicles.js";
import {pad} from "./airways.js";

const alloy = 0x858e91,
    dark = 0x29363e,
    safety = 0xff994d,
    marker = 0x55eaff;

export function vertiport(place) {
    const b = new Block();
    const {x, y, s} = pad;
    b.slab(x, y - 1.483, -s, 9.97, 0.85, 9.97, 4.985, dark, finish.metal, 1.169, 0, 12);
    b.slab(x, y - 0.779, -s, 11.37, 0.168, 11.37, 5.685, marker, finish.trim, 1.021, 0, 12);
    b.slab(x, y - 0.69, -s, 11.86, 0.72, 11.86, 5.93, alloy, finish.shell, 1.012, 0, 12);
    b.slab(x, y - 0.024, -s, 11.722, 0.026, 11.722, 5.851, 0x495257, finish.metal, 1, 0, 12);
    // 放射状支架、落区同心圆、方位灯和廊桥。
    const p = (a, r, h) => v(x + Math.cos(a) * r, y + h, -s + Math.sin(a) * r);
    const center = p(0, 0, 0.032);
    for (let j = 0; j < 56; j++) {
        const a = (j * tau) / 56,
            c = ((j + 1) * tau) / 56;
        b.quad(center, p(a, 5.78, 0.032), p(c, 5.78, 0.032), center, 0x4c555b, finish.apron);
        b.quad(p(a, 4.19, 0.037), p(a, 4.364, 0.037), p(c, 4.364, 0.037), p(c, 4.19, 0.037), ivory);
        if (j % 2 === 0) {
            b.quad(p(a, 5.24, 0.039), p(a, 5.414, 0.039), p(c, 5.414, 0.039), p(c, 5.24, 0.039), safety, finish.trim);
            const q = p(a, 5.91, 0);
            b.box(q.x, q.y + 0.06, q.z, 0.165, 0.182, 0.171, dark, finish.metal);
            b.ball(q.x, q.y + 0.19, q.z, 0.094, 0.128, 0.094, j % 4 ? marker : safety, finish.approach, 6);
            b.rod(p(a, 2.42, -1.494), p(a, 5.72, -0.683), 0.103, steel, finish.metal, 0.064, 5);
        }
    }
    b.box(x, y + 0.029, -s, 2.41, 0.022, 0.39, ivory);
    for (const k of [-1, 1]) {
        b.box(x + 1.1 * k, y + 0.031, -s, 0.38, 0.022, 3.76, ivory);
        b.rod(v(x + 5.89, -18, -s + k * 2.243), v(x, -0.13, -s + k * 2.243), 0.716, alloy, finish.metal, 0.46);
        b.rod(v(x + 6.433, -30, -s + k * 2.243), v(x + 6.433, -0.22, -s + k * 2.243), 0.9, dark, finish.metal, 0.591);
        b.box(x + 7.41, y + 0.62, -s + k * 1.687, 5.744, 0.061, 0.067, steel, finish.metal);
        for (let j = 0; j < 5; j++)
            b.box(x + 5.21 + j * 0.852, y + 0.266, -s + k * 1.687, 0.076, 0.758, 0.071, steel, finish.metal);
    }
    b.box(x + 7.471, y - 0.431, -s, 5.984, 0.863, 3.661, ink, finish.metal);
    b.box(x + 7.77, y + 0.529, -s + 1.782, 4.79, 1.105, 0.24, dark);
    b.box(x + 7.77, y + 0.59, -s + 1.919, 4.191, 0.061, 0.054, marker, finish.trim);
    b.box(x, y - 0.342, -s + 5.945, 4.12, 0.853, 0.251, ink);
    sign(b, 9, x, y - 0.342, -s + 6.088, 3.8);
    place(b, false, false, false);
}

const curve = (s) => 3.344 + 2.066 * Math.sin((s - 109) * 0.064);
const deckHeight = -11.461;

function expressway(b) {
    const p = (s, x, y) => v(curve(s) + x, y + deckHeight, -s);
    for (let s = 78; s < 234; s += 2) {
        b.quad(p(s, -3.179, 0), p(s, 3.179, 0), p(s + 2, 3.179, 0), p(s + 2, -3.179, 0), 0x39454d, finish.road);

        for (const side of [-1, 1]) {
            const w = 3.11 * side;
            b.quad(p(s, w, 0.426), p(s, w, -0.974), p(s + 2, w, -0.974), p(s + 2, w, 0.426), alloy, finish.metal);
            b.rod(p(s, w, 0.428), p(s + 2, w, 0.428), 0.061, 0x425055, finish.metal, 0.061, 7);
            const strip = w - side * 0.059;
            b.rod(
                p(s, strip, 0.405),
                p(s + 1.88, strip, 0.405),
                0.019,
                side === 1 ? 0xe5a071 : 0x98dbec,
                finish.trim,
                0.019,
                5
            );
            if (s % 6 === 0) {
                b.box(curve(s) + w, 0.043 + deckHeight, -s, 0.152, 0.763, 0.13, dark, finish.metal);
                b.box(curve(s) + w - side * 0.081, 0.293 + deckHeight, -s, 0.035, 0.073, 0.123, 0xebbf83, finish.trim);
            }
            if (s % 12 === 0 && s !== 120) {
                b.rod(p(s, w, 0), p(s, w, 3.86), 0.071, dark, finish.metal, 0.041, 5);
                b.rod(p(s, w, 3.86), p(s, w * 0.72, 3.97), 0.084, alloy, finish.metal);
                b.rod(p(s, w, 3.8), p(s, w * 0.72, 3.91), 0.067, 0xffce88, finish.lamp);
            }
        }
        if (s % 22 === 0) {
            const x = curve(s);
            b.rod(v(7.137, -30, -s), v(x, deckHeight - 0.378, -s), 0.79, dark, finish.metal, 0.667, 6);
            b.box(x, deckHeight - 1, -s, 6.194, 1.1, 1.447, alloy, finish.metal);
        }
    }
}

// 每条车道单独排班，同向保留足够的空当，也不让邻道总是成排通过。
const traffic = [
    [9, 68, 123, 183],
    [28, 94, 139, 198],
    [0, 54, 124, 163],
    [17, 73, 117, 181],
    [4, 69, 119],
    [20, 98],
].flatMap((starts, road) => starts.map((offset) => ({upper: road > 3, lane: road % 4, offset})));
export const vehicleCount = traffic.length;
export function streetPose(i, time) {
    const {upper, lane, offset} = traffic[i];
    const dir = upper ? (lane ? 1 : -1) : lane < 2 ? -1 : 1;
    const speed = upper ? 11.42 + lane : 7.4 + lane;
    const distance = (offset + speed * time + 2.16 * Math.sin(time * 0.37 + lane)) % (upper ? 156 : 220);
    const at = upper ? (dir > 0 ? 234 - distance : 78 + distance) : dir > 0 ? 210 - distance : distance - 10;
    const x = upper ? curve(at) + dir * 1.47 : 0.685 + (lane - 1.5) * 2.836;
    const yaw = (dir > 0 ? 0 : Math.PI) + (upper ? Math.atan2(curve(at - 1) - curve(at + 1), 2) : 0);
    const roll = upper ? dir * 0.009 * Math.sin((at - 109) * 0.064) : 0;
    return {x, at, y: upper ? deckHeight : -30, yaw, roll, lane, distance};
}
export function streets(place) {
    const road = new Block();
    expressway(road);
    place(road, false, false, false).layers.enable(4);
    const cars = vehicles(place, vehicleCount);
    return (time, s) => {
        for (const [i, update] of cars.entries()) update(streetPose(i, time), s);
    };
}
