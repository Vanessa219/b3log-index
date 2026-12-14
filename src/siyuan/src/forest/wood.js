import {Surface, v} from "./geometry.js";
import {random, tau} from "./math.js";
import {Sprig} from "./textures.js";
import {boughClearance} from "./route.js";

const bark = 0x73513a;
const radial = (a, r, h) => v(Math.cos(a) * r, h, Math.sin(a) * r);
const add = (o, a, r, h) => o.clone().add(radial(a, r, h));

// 大枝从主干自然下垂，向光的枝梢再上翘。两侧针叶短枝交错伸出，侧看仍有厚度。
function pineBough(patch, base, angle, length, pitch, tint, shade, seed) {
    const r = random(seed);
    const bend = 0.12 + 0.12 * r();
    const curve = (t) => add(base, angle, length * t, length * t * (pitch - bend * (1 - t)));
    const mid = curve(0.52);
    const tip = curve(0.95);
    patch.tube([base, mid, tip], [0.013 * length, 0.005 * length, 0.0007 * length], 0x543f29, 4, 2, Surface.bark);
    const count = length > 1.16 ? 13 : 6;
    for (let j = 0; j <= count; j++) {
        const side = j % 2 ? -1 : 1;
        const t = 0.095 + ((j + 0.49 * r()) / count) * 0.777;
        const a = angle + side * (0.46 + 0.77 * r()) * (1.18 - 0.63 * t);
        const tilt = pitch + (j % 3 === 0 ? 0.12 : -0.68) + 0.57 * r() + 0.15 * t;
        const len = length * (0.4 + 0.25 * r()) * (1 - 0.59 * t);
        const direction = radial(a, 0.71, 0.53 + tilt * 0.53);
        const fork = curve(t);
        const span = radial(a, len, len * tilt);
        const across = radial(a + Math.PI * 0.5, len * 0.89, side * (0.83 * r() - 0.445) * len);
        patch.spray(
            fork,
            span,
            across,
            Sprig.needles,
            tint,
            shade * (0.82 + 0.18 * t + 0.24 * r()),
            0.1,
            Math.min(0.035, 0.037 * len),
            (0.08 - 0.22 * r()) * len,
            len > 0.42 ? 2 : 1,
            direction
        );
        if (len < 0.42) continue;
        const shoot = fork.addScaledVector(span, 0.18);
        const tiltSide = (j % 3 === 0 ? -0.68 : 0.45) + tilt * 0.73;
        patch.spray(
            shoot,
            radial(a + side * 0.32, len * 0.69, tiltSide * len),
            radial(a + 1.57, len * 0.33, len * side * 0.41),
            Sprig.needles,
            tint,
            shade * (1.03 + 0.13 * r()),
            0.1,
            0.026,
            -0.08 * len,
            2,
            radial(a + side * 0.51, 0.87, 0.38 + tiltSide)
        );
    }
}

// 远林共享分层松枝，近处逐棵生成带有针叶和小枝的树冠。
export function fir(patch, o, h, near = false) {
    const r = patch.rand;
    const tint = [0x29432d, 0x314b34, 0x3c503c, 0x4b6744, 0x4d5b37][Math.floor(5 * r())];
    const a0 = r() * tau;
    const w = h * (0.375 + r() * 0.22);
    if (!near) {
        patch.grove.pine(o, h, w, a0, tint, patch.solid.reach === 0);
        return;
    }
    const trunk = patch.tube(
        [o, add(o, a0, 0.024 * h, h * 0.64), add(o, a0, 0.015 * h, h)],
        [h * 0.025, h * 0.012, h * 0.001],
        0x594830,
        7,
        5,
        Surface.bark
    );
    // 贴近长枝的松树从更高处开始分枝，保留树干下方的通道。
    const base = o.z < -44 && boughClearance(o, false) < 2.5 ? 0.39 : 0.096;
    for (let i = 0; i < 13; i++) {
        const f = i / 13;
        for (let j = 0; j < 5; j++) {
            const a = a0 + i * 2.4 + (j * tau) / 5 + 0.16 * Math.cos(1.74 * i + j);
            const p = trunk.getPoint(base + (0.937 - base) * f + r() * 0.083);
            const len = w * (0.385 + r() * 0.262) * (0.99 - 0.86 * f);
            const umbra = 0.77 + 0.42 * f + 0.28 * r();
            const pitch = f * 0.57 - 0.31 + r() * 0.46;
            pineBough(patch, p, a, len, pitch, tint, umbra, Math.floor(a * 75319 + len * 4851));
        }
    }
    for (let i = 0; i < 7; i++) {
        const a = a0 + i * 2.4;
        patch.spray(
            trunk.getPoint(0.82 + 0.023 * i),
            radial(a, h * 0.043, 0.077 * h),
            radial(a + 1.57, h * 0.055, h * 0.01),
            Sprig.needles,
            tint,
            1.37,
            0.1,
            0.023,
            -0.006 * h,
            2,
            radial(a, 0.64, 0.67)
        );
    }
}

export function bush(patch, o, size) {
    const r = patch.rand;
    for (let i = 0; i < 13; i++) {
        const a = i * 2.4 + o.x * 0.27 + o.z * 0.34,
            len = size * (0.43 + r() * 0.68);
        const t = (i + 0.5) / 13;
        patch.grove.shoot(
            o,
            radial(a, len * (1.11 - 0.74 * t), len * (0.15 + 0.81 * t)),
            radial(a + 1.57, len * 0.98, len * (0.38 - r() * 0.76)),
            r() < 0.6 ? 0x558334 : 0x799333,
            0.6 + t * 0.69,
            patch.solid.reach === 0
        );
    }
}

export function tree(patch, o, h, side, young = false) {
    const rand = patch.rand;
    const crook = 0.022 + rand() * 0.045;
    const root = o.clone();
    root.y -= h * 0.029;
    const path = [root];
    const thickness = 0.032 + 0.009 * Math.sin(o.z);
    for (let i = 1; i <= 7; i++) {
        const t = i / 7;
        path.push(
            o
                .clone()
                .add(
                    v(
                        side * (Math.sin(t * 5.8) * crook - t * 0.03) * h,
                        t * h * 0.94,
                        h * (0.031 * Math.sin(t * 5.8) + rand() * 0.035)
                    )
                )
        );
    }
    patch.tube(
        path,
        [1.95, 1.08, 0.86, 0.68, 0.51, 0.34, 0.18, 0.028].map((k) => k * h * thickness),
        bark,
        14,
        24,
        Surface.bark
    );
    for (let i = 0; i < 7; i++) {
        const a = (tau * i) / 7 + 0.18 * Math.sin(17 * i + o.z);
        const scale = h * thickness;
        patch.tube(
            [
                path[0].clone().lerp(path[1], 0.81),
                add(o, a, 1.21 * scale, 0.78 * scale),
                add(o, a + 0.11, 1.77 * scale, 0.15 * scale),
                add(o, a - 0.04, 2.91 * scale, -0.46 * scale),
            ],
            [0.36, 0.5, 0.27, 0.058].map((k) => k * scale),
            bark,
            6,
            7,
            Surface.bark
        );
    }
    const count = 12;
    for (let j = 0; j < count; j++) {
        const f = j / count,
            loc = 1.63 + f * 4.91;
        const base = path[Math.floor(loc)].clone().lerp(path[Math.floor(loc) + 1], loc % 1);
        const a = j * 2.4 + Math.sign(side) * 1.28 + rand() * 0.48;
        const length = h * (0.286 + rand() * 0.136) * (1 - f * 0.57);
        const p1 = add(base, a + 0.22, length * 0.28, (0.042 + 0.022 * Math.sin(o.z + j * 2)) * h);
        const p2 = add(base, a - 0.04, length * 0.74, h * (0.12 + rand() * 0.072));
        const p3 = add(p2, a - 0.3, length * 0.39, 0.091 * h);
        patch.tube(
            [base, p1, p2, p3],
            [0.058 * length, 0.043 * length, 0.025 * length, 0.006 * length],
            bark,
            9,
            10,
            Surface.bark
        );
        // 枝领在分叉处自然收窄，盖住两段弯曲树皮交接的切面。
        const collar = add(base, a + 0.18, length * 0.084, 0.008 * h);
        patch.tube([base, collar, p1], [0.053 * length, 0.062 * length, 0.042 * length], bark, 9, 4, Surface.bark);
        const fresh = young && rand() < 0.78;
        const greens = [0x80ab38, 0x9dbf4d, 0x738f32, 0x699842, 0x83a93c, 0xacc743];
        for (let k = 0; k < 5; k++) {
            const angle = a + (k % 2 ? -1 : 1) * (0.46 + 0.76 * rand());
            const from = k < 2 ? p1 : k < 4 ? p2 : p3;
            const branch = length * (0.31 + rand() * 0.22);
            const mid = add(from, angle, branch * 0.55, branch * (0.15 + 0.31 * rand()));
            const tip = add(mid, angle + 0.24, 0.48 * branch, branch * (0.28 + 0.57 * rand()));
            patch.tube(
                [from, mid, tip],
                [0.032 * branch, 0.019 * branch, 0.004 * branch],
                0x674735,
                4,
                3,
                Surface.bark
            );
            const color = greens[Math.floor(rand() * greens.length)];
            // 从枝梢向上、向外和向下生长。光线穿过外层树叶，树冠内部保持较深的明度。
            for (let i = 0; i < 7; i++) {
                const b = i * 2.4 + angle;
                const t = (i + 0.5) / 7;
                const spread = Math.sqrt(1 - (t * 2 - 1) ** 2);
                const l = (0.119 + 0.077 * rand()) * h;
                const start = mid.clone().lerp(tip, 0.33 + rand() * 0.67);
                const light = 0.55 + f * 0.33 + t * 0.47 + rand() * 0.22;
                const tint = fresh && rand() < 0.78 ? 0xa7c04a : color;
                patch.grove.shoot(
                    start,
                    radial(b, l * spread, l * (t - 0.51) * 1.48),
                    radial(b + 1.57, l * (0.86 + rand() * 0.32), l * (rand() - 0.5) * 0.56),
                    tint,
                    light
                );
            }
        }
    }
    for (let j = 0; j < 9; j++) {
        const a = j * 2.4,
            end = add(path[6], a, h * 0.09, h * 0.16);
        patch.limb(path[6], end, h * 0.011, h * 0.002, bark);
        const l = h * 0.146;
        patch.grove.shoot(end, radial(a, l * 0.58, l * 0.84), radial(a + 1.57, l, 0), 0x9fc145, 1.29);
    }
}
