import {MathUtils} from "three";
import {yieldToPage} from "../forest/math.js";
import {Block, finish, gold, ice, ink, ivory, steel, v} from "./geometry.js";
import {streets} from "./port.js";
import {sign} from "./signs.js";
import {railX} from "./route.js";
import {railPiers, viaducts} from "./street.js";
import {leaf, equipment, surround} from "./coachwork.js";
import {saloon} from "./cabin.js";

const {smoothstep} = MathUtils;
const stop = 5.4,
    cruise = 12,
    brake = 10,
    dwell = 9.2,
    pitch = 9.79;
const runIn = 166,
    runOut = 91;
const period = (runIn + runOut) / cruise + brake + dwell;
const unlockAt = 0.12, warningAt = dwell - 2.85, closeAt = dwell - 1.85;
export const platformGate = {x: -3.324, s: stop + 2.34};

// 用实际轨长求车头位置，直线车站段的里程与 Z 坐标一一对应。
const distance = [15];
for (let i = 1; i <= 260; i++) {
    const s = 15 + i * 0.25;
    distance.push(distance[i - 1] + Math.hypot(0.25, railX(s) - railX(s - 0.25)));
}
function railAt(metres) {
    if (metres <= 15) return metres;
    if (metres >= distance.at(-1)) return 80 + metres - distance.at(-1);
    let lo = 0,
        hi = distance.length - 1;
    while (hi - lo > 1) {
        const i = (lo + hi) >> 1;
        if (distance[i] < metres) lo = i;
        else hi = i;
    }
    return 15 + 0.25 * (lo + (metres - distance[lo]) / (distance[hi] - distance[lo]));
}

// 铰接点共享，按固定弦长解出每节车的尾端。过弯不拉伸车窗或车厢。
export function consist(center) {
    let s = railAt(center - pitch / 2),
        x = railX(s);
    const poses = [];
    for (let i = 0; i < 4; i++) {
        let next = s + pitch;
        for (let j = 0; j < 4; j++) {
            const dx = railX(next) - x;
            const error = (next - s) ** 2 + dx ** 2 - pitch ** 2;
            if (Math.abs(error) < 1e-9) break;
            const slope = (railX(next + 0.01) - railX(next - 0.01)) * 50;
            next -= error / (2 * (next - s + slope * dx));
        }
        const end = railX(next);
        poses.push({x: (x + end) / 2, s: (s + next) / 2, yaw: Math.atan2(x - end, next - s)});
        x = end;
        s = next;
    }
    return poses;
}

// 对平滑变化的速度曲线积分。巡航和停稳两端的加速度均为零，驶离视野后才回到另一端。
function travel(t) {
    const u = t / brake;
    return t >= brake ? cruise * (t - brake / 2) : cruise * brake * u ** 3 * (1 - 0.5 * u);
}
export function timetable(time) {
    const arrival = runIn / cruise + brake / 2;
    const t = ((time + arrival - 5.1) % period) - arrival;
    const center = t < 0 ? stop + travel(-t) : stop - travel(Math.max(0, t - dwell));
    const open = smoothstep(t, 0.35, 1.6) * (1 - smoothstep(t, closeAt, dwell - 0.53));
    const plug = smoothstep(t, unlockAt, 0.46) * (1 - smoothstep(t, dwell - 0.61, dwell - 0.25));
    const ramp = smoothstep(t, 0.24, 1.33) * (1 - smoothstep(t, dwell - 1.49, dwell - 0.43));
    const warning = t > warningAt && t < dwell - 0.25;
    const speed = smoothstep(Math.max(-t, t - dwell), 0, brake);
    // 站台声音与车门共用时钟，途中开启声音时可跳过已经完成的部分。
    let cue, cueAge;
    if (warning) {
        cue = t > closeAt ? "close" : "warning";
        cueAge = t - (t > closeAt ? closeAt : warningAt);
    } else if (plug > 0 && open < 1) {
        cue = "open";
        cueAge = t - unlockAt;
    } else if (t >= -3 && t < 0) {
        cue = "arrival";
        cueAge = t + 3;
    }
    return {
        center,
        cue,
        cueAge,
        open,
        plug,
        ramp,
        warning,
        speed,
        stationTime: t,
        eta: t <= dwell ? Math.ceil(Math.max(0, -t)) : Math.ceil(period - t),
    };
}

const graphite = 0x1c232c;
// 打开靠站侧的门洞。对面车门、纵向扶手、吊环和门槛各在自己的深度上。
function vestibule(b, panes) {
    const z = -2.34;
    b.box(0.021, 0.189, z, 2.926, 0.096, 1.779, 0x857767, finish.lining);
    b.box(0.052, 2.441, z, 2.612, 0.049, 1.799, 0xd3c8b3, finish.lining);
    for (const k of [-1, 1]) {
        const p = z + k * 0.895;
        b.box(1.412, 1.34, p, 0.225, 2.293, 0.112, ink, finish.metal);
        b.box(1.518, 1.347, p, 0.026, 2.176, 0.037, 0xffdd9b, finish.lamp);
        b.box(0.042, 2.411, p - k * 0.083, 2.36, 0.019, 0.074, 0xffe0b3, finish.lamp);
        b.box(0.08, 0.24, p - k * 0.067, 2.444, 0.009, 0.033, 0x393f43, finish.metal);
        b.box(-1.293, 0.646, p - k * 0.111, 0.104, 0.829, 0.142, 0xb4bdb8, finish.lining);
        // 防风侧屏在中间留通道，弧顶的竖杆与玻璃不截断车厢的视线。
        for (const side of [-1, 1]) {
            const x = 0.592 * side,
                outer = 1.252 * side;
            b.rod(v(x, 0.244, p), v(x, 2.398, p), 0.023, steel, finish.metal);
            for (const y of [0.285, 0.804, 1.767]) {
                b.rod(v(x, y, p), v(outer, y, p), 0.016, steel, finish.metal);
                b.rod(v(x, y - 0.031, p), v(x, y + 0.031, p), 0.028, 0x39434a, finish.metal);
            }
            b.slab(0.925 * side, 0.274, p, 0.626, 0.477, 0.051, 0.024, 0x858f93, finish.lining);
            for (const y of [0.684, 1.263, 1.828]) b.box(x, y, p, 0.047, 0.061, 0.05, 0xdaa053, finish.trim);
            panes.quad(
                v(x, 0.756, p),
                v(outer, 0.756, p),
                v(outer, 1.756, p),
                v(x, 1.756, p),
                0x98b3c4,
                finish.barrier
            );
        }
    }
    b.box(1.384, 0.201, z, 0.318, 0.102, 1.701, 0x6c7a81, finish.metal);
    b.box(1.553, 0.202, z, 0.068, 0.066, 1.73, 0xf9be4c, finish.trim);
    b.box(1.415, 2.392, z, 0.228, 0.124, 1.698, graphite);
    b.box(1.539, 2.378, z, 0.029, 0.041, 1.574, 0xffefd1, finish.lamp);
    // 从站台能透过两侧车窗看到街区。另一侧的门框和滑槽也用实际车宽定位。
    for (const k of [-1, 1]) {
        b.box(-1.366, 1.28, z + k * 0.856, 0.156, 2.125, 0.068, steel, finish.metal);
        for (let i = 0; i < 3; i++)
            b.box(
                -1.28,
                1.953 - i * 0.077,
                z + k * 0.896,
                0.061,
                0.037,
                0.116,
                i === 0 ? ice : steel,
                i === 0 ? finish.trim : finish.metal
            );
    }
    b.box(-1.292, 2.298, z, 0.147, 0.105, 1.619, 0xffd39e, finish.lamp);
    b.rod(v(0.837, 2.115, z - 0.797), v(0.837, 2.115, z + 0.797), 0.028, steel, finish.metal);
    for (const off of [-0.42, 0, 0.42]) {
        b.rod(v(0.837, 2.114, z + off), v(0.837, 1.982, z + off), 0.016, 0x85492c);
        const a = v(0.837, 1.989, z + off),
            c = v(0.837, 1.867, z + off - 0.055),
            d = v(0.837, 1.867, z + off + 0.055);
        for (const [p, q] of [
            [a, c],
            [c, d],
            [d, a],
        ])
            b.rod(p, q, 0.012, graphite, finish.metal);
    }
}

function chassis(b, side, start, end) {
    const x = 1.36 * side,
        f = 1.435 * side;
    const lo = Math.min(start, end),
        hi = Math.max(start, end);
    const n = Math.max(1, Math.floor((hi - lo) / 1.86));
    for (let i = 0; i < n; i++) {
        const a = lo + ((hi - lo) * i) / n,
            c = lo + ((hi - lo) * (i + 1)) / n;
        b.quad(
            v(x, 0.246, a),
            v(x, 0.246, c),
            v(f, 0.588, c),
            v(f, 0.588, a),
            0xc7cdd4,
            finish.machinery,
            0.012,
            0.233 + 0.36 * (i % 2),
            0.988,
            0.542 + 0.36 * (i % 2)
        );
        const line = side * 1.436;
        b.rod(v(line, 0.494, a + 0.042), v(line, 0.494, c - 0.042), 0.019, steel, finish.metal);
        b.rod(v(line, 0.343, a + 0.073), v(line, 0.343, c - 0.073), 0.015, 0xa07145, finish.metal);
        b.box(line, 0.417, (a + c) / 2, 0.082, 0.166, (c - a) * 0.291, ink, finish.machinery);
        for (const z of [a + 0.116, c - 0.136]) {
            b.rod(v(x, 0.23, z), v(f, 0.599, z), 0.021, ink, finish.metal);
        }
    }
}

function carriage(front, back, panes) {
    const b = new Block();
    // 从车底沿右侧到车顶，再镜像到左侧。车头压低时腰线仍保持连续。
    const half = [
        [0, 0.1],
        [0.79, 0.1],
        [1.09, 0.14],
        [1.25, 0.24],
        [1.34, 0.39],
        [1.41, 0.62],
        [1.436, 0.78],
        [1.449, 0.94],
        [1.456, 0.995],
        [1.46, 1.08],
        [1.458, 1.14],
        [1.445, 1.56],
        [1.415, 2.03],
        [1.36, 2.28],
        [1.28, 2.44],
        [1.16, 2.565],
        [1, 2.649],
        [0.8, 2.703],
        [0.53, 2.74],
        [0, 2.766],
    ];
    const n = half.length - 1;
    const profile = [
        ...half,
        ...half
            .slice(1, -1)
            .reverse()
            .map(([x, y]) => [-x, y]),
    ];
    // 车鼻曲率最大。五厘米截面同时对齐门洞和两端风挡的密封条。
    const steps = front || back ? 192 : 64;
    const ring = (i) => {
        const z = 9.6 * (i / steps - 0.5);
        const t = Math.max(0, front ? z - 1.03 : 0, back ? -z - 1.03 : 0) / 3.77;
        const scale = Math.sqrt(Math.max(0.00001, 1 - t * t * t));
        return {z, t, scale};
    };
    const hull = (i, j) => {
        const {z, t, scale} = ring(i);
        const [x, h] = profile[j];
        const top = Math.max(0, h - 1.06);
        return v(x * scale, 1.02 + (h - 1.02) * scale - top * t * t * 0.89 * scale, z);
    };
    const windowSection = (i, j) => {
        const {t, z} = ring(i + 0.5);
        const k = j < n ? j : 2 * n - j - 1;
        if (k >= 10 && t > 0.164 && t < 0.881) return finish.cockpit;
        if (k >= 10 && k <= 12 && t <= 0.074)
            return Math.abs(z) > 1.5 && Math.abs(z) < 3.15 ? finish.doorGlass : finish.glazing;
        return 0;
    };
    // 车窗和前风挡沿同一曲面单独作透明绘制；车门和门窗是独立的总成。
    panes.loft(steps + 1, n * 2, hull, (i, j) => {
        const kind = windowSection(i, j);
        return kind && kind !== finish.doorGlass ? [0x719ca8, kind] : null;
    });
    b.loft(
        steps + 1,
        n * 2,
        hull,
        (i, j) => {
            const {t, z} = ring(i + 0.5);
            const k = j < n ? j : 2 * n - j - 1;
            if (front && j < n && k >= 3 && k < 14 && z > -3.15 && z < -1.5) return null;
            if (windowSection(i, j)) return null;
            if (k < 3) return [graphite, finish.metal];
            if (k < 6) return [ivory, finish.coach];
            if (k === 6) return [0xe0a03f, finish.coach];
            if (k === 7) return [0xf4c978, finish.trim];
            if (k === 8 || k === 9) return [graphite];
            if (k >= 10 && t > 0.881) return [0x546c78, finish.enamel];
            if (k >= 10 && k <= 12) return [graphite, finish.enamel];
            if (k === 13 || k === 15) return [0x829295, finish.enamel];
            if (k >= 17) return [0x99a7a8, finish.enamel];
            return [ivory, finish.enamel];
        },
        (i) => (i / steps) * 2.677
    );
    if (front) vestibule(b, panes);
    if (front || back) equipment(b, front);
    for (const side of [-1, 1]) {
        const p = (i, j) => hull(i, side < 0 ? 2 * n - j : j);
        if (front || back) surround(b, p, steps, front, side);
        const lo = back ? -1.1 : -4.73,
            hi = front ? 1.1 : 4.73;
        b.box(side * 1.334, 2.342, (lo + hi) / 2, 0.029, 0.041, hi - lo, 0xffdda1, finish.trim);
        if (front && side === 1) {
            chassis(b, side, lo, -3.21);
            chassis(b, side, -1.475, hi);
        } else chassis(b, side, lo, hi);
        b.box(side * 0.706, 2.731, (lo + hi) / 2, 0.284, 0.084, hi - lo - 0.18, 0x9ea8b3, finish.machinery);
        if (!front && !back) b.slab(0.29 * side, 2.702, 0.69, 0.47, 0.176, 3.691, 0.166, steel, finish.metal);
        // 门扇滑到最外侧时仍为首车的目的地屏留出净宽。
        const z = front ? 0.252 : back ? 0.45 : 0;
        b.box(1.431 * side, 2.126, z, 0.06, 0.386, 1.92, ink);
        if (side === 1) sign(b, 8, 1.47, 2.126, z, 1.78, -1);
    }
    for (const z of [-4.8, 4.8]) {
        if (z > 0 ? front : back) continue;
        b.box(0, 1.34, z, 2.35, 2.42, 0.092, ink);
        for (let k = 0; k < 3; k++) b.box(0, 1.29, z + Math.sign(z) * k * 0.046, 2.43, 2.18, 0.027, steel);
    }
    for (const side of [-1, 1]) {
        for (let j = -4; j <= 4; j++) {
            const z = j * 1.03;
            if ((front && z > 1) || (back && z < -1) || Math.abs(Math.abs(z) - 2.34) < 0.85) continue;
            b.box(side * 1.433, 1.95, z + 0.485, 0.017, 0.015, 0.875, 0x81a7b2);
            b.box(side * 1.408, 2.125, z + 0.485, 0.021, 0.06, 0.875, 0x445768);
            b.rod(v(side * 1.467, 1.09, z), v(side * 1.43, 2.06, z), 0.026, ink);
            b.rod(v(side * 1.43, 2.06, z), v(side * 1.36, 2.32, z), 0.027, ink);
            b.rod(v(side * 1.36, 0.39, z), v(side * 1.447, 0.78, z), 0.008, steel);
            b.rod(v(side * 1.35, 2.31, z), v(side * 1.303, 2.44, z), 0.014, steel);
        }
        for (const z of [-2.34, 2.34]) {
            if ((front && z > 0) || (back && z < 0)) continue;
            if (front && side > 0) continue;
            for (const edge of [-1, 1]) {
                leaf(b, panes, side * 1.511, z + edge * 0.405, side, edge);
                b.box(side * 1.46, 1.341, z + edge * 0.829, 0.127, 2.343, 0.038, graphite);
            }
        }
    }
    return b;
}

// 连续箱梁的两侧有电缆槽、预制板拼缝和支承座，曲线段所有截面都使用同一个里程。
function guideway(place) {
    const p = (s, x, y) => v(railX(s) + x, y, -s);
    const {metal, mineral, viaduct} = finish;
    for (let start = -39; start < 176; start += 32) {
        const b = new Block();
        for (let s = start; s < Math.min(start + 32, 176); s++) {
            const skin = (x, y, u, h, tone, kind) =>
                b.quad(p(s, x, y), p(s + 1, x, y), p(s + 1, u, h), p(s, u, h), tone, kind, s, 0, s + 1, 1);
            skin(-1.67, -0.14, 1.67, -0.14, 0x394246, metal);
            skin(-1.036, -1.428, 1.036, -1.428, 0x565856, mineral);
            for (const side of [-1, 1]) {
                const rim = (x, y, u, h, tone, kind) => skin(side * x, y, side * u, h, tone, kind);
                const run = (x, y, r, color, kind) =>
                    b.rod(p(s, side * x, y), p(s + 1, side * x, y), r, color, kind, r, 6);
                rim(1.67, -0.14, 1.65, -0.249, 0x6b7e82, metal);
                rim(1.649, -0.249, 1.487, -0.412, 0x2f4148, metal);
                rim(1.487, -0.412, 1.114, -1.326, 0xcfcdc1, viaduct);
                rim(1.114, -1.326, 1.036, -1.428, 0x878682, metal);
                run(1.678, -0.175, 0.026, ice, finish.trim);
                run(1.512, -0.411, 0.048, 0x767e7f, metal);
                run(0.936, -0.115, 0.106, 0x8a8e8e, metal);
                if (s >= 0 && s < 101) run(1.267, -0.092, 0.033, 0xa3784f, metal);
                if (s % 4 === 0) {
                    const a = p(s, side * 1.531, -0.421),
                        c = p(s, side * 1.119, -1.331);
                    b.rod(a, c, 0.026, 0x535756, metal, 0.022, 5);
                    b.rod(p(s, side * 1.554, -0.359), p(s, side * 1.617, -0.254), 0.066, steel, metal, 0.066, 6);
                    b.rod(
                        p(s - 0.086, side * 1.511, -0.411),
                        p(s + 0.086, side * 1.511, -0.411),
                        0.063,
                        graphite,
                        metal,
                        0.063,
                        7
                    );
                    if (s % 12 === 0) {
                        const panel = p(s + 0.54, 1.463 * side, -0.498);
                        b.box(panel.x, panel.y, panel.z, 0.057, 0.169, 0.624, graphite, metal);
                        b.box(panel.x + side * 0.032, panel.y, panel.z, 0.019, 0.084, 0.472, 0xffbf6d, finish.trim);
                    }
                }
            }
            const pier = railPiers.get(s);
            if (pier) {
                b.rod(v(pier.x, -30, -s), p(s, 0, -4.28), pier.r, 0xbfbcb1, mineral, 0.824, 12);
                b.rod(p(s, 0, -4.32), p(s, 0, -2.386), 0.84, 0xc1bfb3, mineral, 0.694, 12);
                b.rod(p(s, 0, -4.47), p(s, 0, -4.181), 0.906, 0x4d5556, metal, 0.886, 12);
                for (const k of [-1, 1]) {
                    const q = p(s + 2.39 * k, 0, -2.072);
                    b.rod(p(s, 0, -4.241), q, 0.798, 0xb6b5ac, mineral, 0.478, 9);
                    b.box(q.x, -1.917, q.z, 1.496, 0.417, 1.098, 0x81817a, mineral);
                    b.box(q.x, -1.629, q.z, 1.321, 0.224, 0.88, 0x353a39, metal);
                    b.box(q.x, -1.487, q.z, 1.679, 0.137, 1.004, 0x6d7575, metal);
                    b.box(q.x, -1.671, q.z, 1.349, 0.043, 0.912, 0xc99757, metal);
                }
                const x = railX(s);
                b.box(x, -2.469, -s, 1.175, 0.328, 4.816, 0x9e9b90, mineral);
            }
        }
        place(b, false);
    }
}

function doors(place) {
    const parts = [];
    // 伸缩踏板向站台展开，滑轨避开站台外沿。
    const deck = new Block();
    deck.box(-0.406, -0.018, 0, 0.812, 0.036, 1.49, steel, finish.metal);
    for (let i = 0; i < 12; i++) {
        const x = -0.044 - 0.067 * i;
        deck.rod(v(x, 0, -0.727), v(x, 0, 0.727), 0.006, ink, 0, 0.006, 5);
    }
    deck.box(-0.79, 0.004, 0, 0.042, 0.009, 1.49, gold, finish.trim);
    const ramp = place(deck, false);
    ramp.layers.enable(2);
    ramp.position.set(-3.04, 0.022, -platformGate.s);
    for (const side of [-1, 1]) {
        const b = new Block(),
            glassLeaf = new Block(),
            gate = new Block();
        leaf(b, glassLeaf, 0, 0, 1, side, true);
        gate.casing(0, 0.257, 0, 0.064, 0.389, 0.809, 0.018, 0x536268);
        gate.casing(0.031, 0.261, 0, 0.017, 0.325, 0.755, 0.007, 0x727e7d);
        gate.casing(0.042, 0.226, side * 0.046, 0.015, 0.142, 0.378, 0.007, 0x334047);
        gate.box(0.039, 0.4, 0, 0.008, 0.014, 0.751, 0x35414a, finish.metal);
        for (const edge of [-1, 1]) {
            for (const h of [0.112, 0.376]) {
                gate.rod(v(0.04, h, edge * 0.341), v(0.046, h, edge * 0.341), 0.009, 0xa5aaaa, finish.metal, 0.001, 6);
            }
        }
        gate.casing(0, 1.024, 0, 0.069, 0.089, 0.809, 0.023, graphite);
        gate.rod(v(0, 1.064, -0.404), v(0, 1.064, 0.404), 0.02, 0x9aa8a6, finish.metal, 0.02, 10);
        gate.box(0.037, 1.032, 0, 0.009, 0.019, 0.742, ice, finish.signal);
        gate.box(0.04, 0.45, 0, 0.008, 0.009, 0.799, gold);
        const glass = new Block();
        glass.quad(v(0, 0.45, -0.406), v(0, 0.45, 0.406), v(0, 1, 0.406), v(0, 1, -0.406), 0x4ebed7, finish.barrier);
        for (const k of [-1, 1]) {
            gate.box(0, 0.691, k * 0.386, 0.054, 0.611, 0.039, ink, finish.metal);
            gate.box(0.041, 0.249, k * 0.28, 0.013, 0.213, 0.014, steel, finish.metal);
            gate.box(0.029, 0.781, k * 0.38, 0.009, 0.109, 0.009, ice, finish.signal);
        }
        for (let j = 0; j < 7; j++) {
            gate.box(0.052, 0.176 + j * 0.016, side * 0.046, 0.01, 0.006, 0.338, steel, finish.metal);
            gate.box(0.009, 0.749, (j - 3) * 0.104, 0.008, 0.022, 0.061, ivory);
        }
        const panel = place(gate, false);
        panel.layers.enable(2);
        panel.add(place(glass, false, true));
        const door = place(b, false);
        door.layers.enable(2);
        door.add(place(glassLeaf, false, true, false));
        parts.push({side, door, panel});
    }
    return (car, {open, plug, ramp: extension}) => {
        ramp.scale.x = 0.16 + 0.84 * extension;
        ramp.rotation.z = -0.149 * extension;
        for (const {side, door, panel} of parts) {
            if (door.parent !== car) car.add(door);
            door.position.set(1.55 + 0.045 * plug, 0, -2.34 + side * (0.406 + open * 0.75));
            // 门扇从立柱和设备箱背面的导槽滑过，避免穿过固定栏杆。
            panel.position.set(platformGate.x, 0, -platformGate.s + side * (0.407 + open * 0.82));
        }
    };
}

export async function transit(place, updateBoard, signal) {
    guideway(place);
    const operateDoors = doors(place);
    const cars = [];
    for (let i = 0; i < 4; i++) {
        const windows = new Block();
        const car = place(carriage(i === 0, i === 3, windows), false);
        saloon(place, car, i, windows);
        cars.push(car);
        await yieldToPage();
        if (signal.aborted) return;
    }
    // 横向列车共享几何和材质，只有变换独立。先合上车门再复制，后续只驱动站台列车的门扇。
    operateDoors(cars[0], {open: 0, plug: 0, ramp: 0});
    const trains = [{s: 0, line: cars}];
    for (const s of viaducts) {
        const line = cars.map((car) => car.clone());
        cars[0].parent.add(...line);
        trains.push({s, line});
    }
    const traffic = streets(place);
    return (time, s, schedule, lead) => {
        const {center, open, eta, warning} = schedule;
        const poses = consist(center);
        const {x, s: at, yaw} = poses[0];
        lead.set(x, -at, Math.sin(yaw), Math.cos(yaw));
        updateBoard(eta, open, warning);
        for (const {s: cross, line} of trains) {
            for (let i = 0; i < line.length; i++) {
                const car = line[i];
                if (cross) {
                    const dir = cross === 122 ? -1 : 1;
                    const interval = cross === 54 ? 337 : cross === 122 ? 419 : 481;
                    const start = cross === 54 ? 83 : cross === 122 ? 241 : 72;
                    car.position.set(dir * (((time * 12 + start) % interval) - 128 - i * pitch), -5.65, -cross);
                    car.rotation.y = (dir * Math.PI) / 2;
                    car.visible = Math.abs(car.position.x) < 111;
                } else {
                    const {x, s: at, yaw} = poses[i];
                    car.visible = at < 177 && at > -41;
                    car.position.set(x, -0.105, -at);
                    car.rotation.y = yaw;
                    if (Math.abs(s - at) < 23) car.layers.enable(2);
                    else car.layers.disable(2);
                }
            }
            if (!cross) operateDoors(line[0], schedule);
        }
        traffic(time, s);
        return (1 - smoothstep(Math.max(center - s, s - center - 39), 0, 23)) * (1 - smoothstep(s, 14, 52));
    };
}
