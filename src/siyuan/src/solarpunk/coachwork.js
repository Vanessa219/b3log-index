import {finish, v, steel, ivory, ink, ice} from "./geometry.js";

const seal = 0x19222a;
const {enamel, metal, trim, lamp} = finish;

// 固定门和滑动门共享型材截面。上下两块夹板之间开窗，胶条和玻璃回缩到外蒙皮内侧。
export function leaf(b, panes, x, z, side, edge, moving = false) {
    const face = x + side * 0.036;
    const strip = (y, offset, width, height, tone, material = enamel, depth = 0.068, dx = 0) =>
        b.box(x + dx * side, y, z + offset, depth, height, width, tone, material);
    strip(0.656, 0, 0.805, 0.983, 0xe5e4dd);
    strip(2.353, 0, 0.805, 0.301, 0xe5e4dd);
    for (const k of [-1, 1]) {
        strip(1.675, k * 0.364, 0.076, 1.063, 0xe5e4dd);
        strip(1.674, k * 0.311, 0.034, 1.06, seal, 0, 0.063);
        strip(1.674, k * 0.338, 0.012, 1.08, steel, metal, 0.012, 0.034);
        strip(1.675 + k * 0.509, 0, 0.633, 0.044, seal, 0, 0.063);
        strip(1.675 + k * 0.532, 0, 0.67, 0.012, steel, metal, 0.012, 0.034);
        for (const h of [-1, 1]) {
            b.rod(
                v(face, 1.675 + 0.487 * h, z + 0.257 * k),
                v(face, 1.675 + 0.448 * h, z + 0.296 * k),
                0.017,
                seal,
                0,
                0.013,
                5
            );
        }
    }
    const pane = (h, w) => v(x + side * 0.018, 1.675 + h, z + w);
    panes.quad(
        pane(-0.496, -0.301),
        pane(-0.496, 0.301),
        pane(0.496, 0.301),
        pane(0.496, -0.301),
        0x749099,
        finish.doorGlass
    );
    strip(0.857, 0, 0.805, 0.181, 0xd78e3e, enamel, 0.01, 0.036);
    strip(0.959, 0, 0.805, 0.013, 0x9f6e41, enamel, 0.01, 0.036);
    strip(0.365, 0, 0.786, 0.275, 0x959da0, metal, 0.012, 0.034);
    strip(1.332, edge * -0.393, 0.022, 2.33, seal, 0, 0.089);
    strip(2.374, 0, 0.602, 0.034, 0xffdaaa, moving ? finish.signal : trim, 0.019, 0.035);
    strip(1.041, -edge * 0.265, 0.113, 0.078, ink, enamel, 0.018, 0.039);
    strip(1.041, -edge * 0.265, 0.067, 0.018, moving ? ice : steel, moving ? finish.signal : trim, 0.008, 0.049);
    for (const k of [-1, 1]) b.ball(face + side * 0.006, 0.419, z + k * 0.311, 0.004, 0.009, 0.009, seal, metal, 5);
}

// 无人驾驶舱中，遮光罩、仪表台、除雾格栅和线缆槽都位于弧形玻璃之后。
export function equipment(b, forward) {
    const sign = forward ? 1 : -1;
    b.box(0, 1.092, sign * 2.345, 2.028, 0.069, 2.29, 0x27303a, enamel);
    b.slab(0, 1.083, sign * 2.158, 2.13, 0.217, 1.481, 0.327, 0x212a34, enamel, 0.907);
    b.slab(0, 1.292, sign * 1.991, 1.862, 0.061, 1.097, 0.241, 0x414b50, enamel, 0.926);
    b.box(0, 1.091, sign * 3.616, 1.462, 0.057, 0.734, seal);
    for (const k of [-1, 1]) {
        b.slab(0.549 * k, 1.343, sign * 1.934, 0.564, 0.143, 0.439, 0.066, seal, enamel, 0.883);
        b.box(k * 0.543, 1.491, sign * 1.918, 0.43, 0.013, 0.278, 0x335560, finish.screen);
        for (let j = 0; j < 5; j++) {
            b.box(k * (0.187 + j * 0.117), 1.125, sign * 3.486, 0.054, 0.014, 0.36, 0x39424b, metal);
            b.box(
                k * (0.31 + 0.077 * j),
                1.467,
                sign * 2.142,
                0.037,
                0.009,
                0.021,
                j === 0 ? 0xe3a049 : 0x608a91,
                trim
            );
        }
        b.rod(v(k * 1.064, 1.629, sign * 1.281), v(k * 0.71, 1.297, sign * 2.49), 0.034, steel, metal);
        b.rod(v(k * 1.042, 1.804, sign * 1.276), v(k * 1.046, 2.22, sign * 1.276), 0.026, steel, metal);
    }
}

// 顺着车壳的真实截面布置风挡骨架和嵌入式灯组，转弯时和外壳共用坐标系。
export function surround(b, sample, steps, front, side) {
    const index = (t) => steps * (0.5 + ((front ? 1 : -1) * (1.03 + 3.77 * t)) / 9.6);
    const surface = (t, k, raise = 0) => {
        const j = Math.floor(k);
        const q = sample(index(t), j).lerp(sample(index(t), j + 1), k - j);
        return q.addScaledVector(v(q.x * 0.67, Math.max(0, q.y - 1.15), q.z * 0.17).normalize(), raise);
    };
    const line = (at, n, w, tone, type) => {
        let p = at(0);
        for (let i = 1; i <= n; i++) {
            const q = at(i / n);
            b.rod(p, q, w, tone, type, w, 6);
            p = q;
        }
    };
    for (const z of [1.65, 4.35]) {
        const t = (z - 1.03) / 3.77;
        for (let k = 10; k < 19; k++) {
            b.rod(surface(t, k, 0.004), surface(t, k + 1, 0.004), 0.031, seal, 0, 0.031, 7);
            b.rod(surface(t, k, 0.028), surface(t, k + 1, 0.028), 0.007, 0x657178, metal, 0.007, 5);
        }
    }
    line((f) => surface(0.1645 + 0.7161 * f, 10, 0.004), 36, 0.024, seal);
    line((f) => surface(0.1645 + 0.7161 * f, 14.4, 0.005), 36, 0.021, seal);
    // 透镜、遮光碗和日行灯使用不同深度。窄端随鼻锥一起收拢，灯带不会穿过外壳。
    const strip = (t, h, d) => {
        const u = (t - 0.556) / 0.408;
        const taper = 0.31 + 0.69 * Math.sin(Math.PI * Math.pow(u, 0.94));
        return surface(t, 7.765 + (0.78 + 0.39 * u) * taper * h, d);
    };
    for (let i = 0; i < 34; i++) {
        const a = 0.556 + i * 0.012, c = a + 0.012;
        for (const k of [-1, 1]) {
            b.quad(strip(a, k, 0.012), strip(c, k, 0.012), strip(c, 0, 0.013), strip(a, 0, 0.013), seal, enamel);
            b.rod(strip(a, k, 0.017), strip(c, k, 0.017), 0.004, steel, metal, 0.004, 5);
        }
        const level = i < 9 ? 0.02 : 0.334;
        const tint = !front ? 0xff3624 : i < 9 ? 0xffaf4a : 0xc1eafe;
        if (i !== 8) {
            const start = strip(a, level, 0.027), end = strip(c, level, 0.027);
            b.rod(start, end, 0.0085, tint, trim, 0.0085, 7);
            b.rod(strip(a, level, 0.034), strip(c, level, 0.034), 0.0043, tint, lamp, 0.0043, 6);
        }
    }
    for (let j = 0; j < 6; j++) {
        const t = 0.713 + j * 0.032;
        const p = strip(t, -0.399, 0.014), q = strip(t, -0.399, 0.034);
        b.rod(p, q, 0.018, steel, metal, 0.014, 12);
        b.ball(q.x, q.y, q.z, 0.012, 0.012, 0.012, front ? 0xc6e4fb : 0xf05235, lamp, 10);
    }
    // 沿检修盖的折边留出橡胶缝和内凹锁扣，避免给整片车漆贴等宽黑线。
    line((t) => surface(0.04 + t * 0.919, 3.83, 0.003), 32, 0.006, 0x515856, metal);
    for (const t of [0.169, 0.581]) {
        line((u) => surface(t + u * 0.008, 3.82 + u * 2.16, 0.001), 6, 0.004, 0x515856);
        for (const k of [4.18, 5.61]) {
            const a = surface(t + 0.022, k, 0.002);
            const c = surface(t + 0.022, k, 0.009);
            b.rod(a, c, 0.013, seal, metal, 0.012, 8);
            b.ball(c.x, c.y, c.z, 0.009, 0.009, 0.009, steel, metal);
        }
    }
}
