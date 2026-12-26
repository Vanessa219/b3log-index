import {Group, MathUtils} from "three";
import {coat} from "./coat.js";
import {Patch, Surface, v} from "./geometry.js";
import {ground} from "./ground.js";
import {bend, trailWidth} from "./route.js";
import {tau} from "./math.js";

const {sin, cos, abs, sqrt} = Math;
const {smoothstep} = MathUtils;

// 栖枝扎进右侧树干。双爪落在近水平的枝段上，枝端继续分叉，白天枝叶仍在。
function roost(scene, mat) {
    const branch = new Patch(870, Surface.bark, 25);
    const p = v(2.21, 3.03, 3.98);
    const stem = branch.tube(
        [
            v(4.46, 3.07, 7.59),
            v(4.08, 3.28, 6.43),
            v(3.64, 3.15, 5.09),
            v(2.77, 3.04, 4.24),
            p,
            v(1.71, 3.06, 3.76),
            v(1.35, 3.26, 3.78),
            v(1.05, 3.47, 3.6),
        ],
        [0.129, 0.091, 0.066, 0.053, 0.045, 0.032, 0.015, 0.003],
        0x725039,
        12,
        42
    );
    for (const t of [0.21, 0.36, 0.74, 0.9, 0.99]) {
        const side = t < 0.5 ? 1 : -1;
        const a = stem.getPoint(t);
        const b = a.clone().add(v(0.35 * side, t > 0.85 ? 0.21 : -0.26, branch.rand() - 0.45));
        const c = b.clone().add(v(0.31 * side, 0.3, 0.21));
        const sprig = branch.tube([a, b, c], [0.018, 0.011, 0.001], 0x68533c, 6);
        for (let i = 0; i < 16; i++) {
            const point = sprig.getPoint(0.25 + 0.05 * i);
            branch.leaf(point, i * 2.41, 0.09 + 0.12 * branch.rand(), 0.08 * branch.rand(), 0x719441);
        }
    }
    return {show: branch.plant(scene, mat), p};
}

function owl(parent, mat, perch) {
    const bird = new Group();
    bird.position.copy(perch);
    bird.rotation.y = -0.42;
    parent.add(bird);
    const umber = 0x533a2b,
        fawn = 0x9e7853,
        buff = 0xf3ddb1;
    const body = new Patch(811, Surface.pelt, 20);
    coat(
        body,
        [
            [0.049, -0.027, 0.022, 0.023],
            [0.094, -0.018, 0.077, 0.082],
            [0.178, 0, 0.102, 0.101],
            [0.253, 0.01, 0.11, 0.097],
            [0.329, 0.018, 0.082, 0.076],
            [0.356, 0.018, 0.037, 0.038],
        ],
        (p, front) => {
            const edge = 0.42 + 0.17 * sin(72 * p.y + 3 * p.x);
            return front > edge ? (body.rand() > 0.74 ? 0xc9aa7d : buff) : front > 0 ? fawn : umber;
        },
        28,
        5500
    );
    // 胸口的纵斑贴合弧面，外侧覆羽沿两翼向下叠压。
    for (let j = 0; j < 6; j++) {
        const y = 0.12 + 0.029 * j;
        const r = 0.103 - 1.19 * (y - 0.217) ** 2;
        for (let i = -3; i <= 3; i++) {
            const a = i * 0.27 + 0.19 * (body.rand() - 0.5);
            const z = 0.16 * (y - 0.192) + r * cos(a);
            const spot = v(r * sin(a), y + 0.018 * (body.rand() - 0.5), z);
            const length = 0.007 + 0.013 * body.rand();
            const point = spot.clone().add(v(0.006 * sin(a), -length, 0.003));
            body.limb(spot, point, 0.005, 0.001, body.rand() > 0.72 ? umber : fawn, 5);
        }
    }
    const feet = new Patch(432, Surface.plain, 20);
    for (const s of [-1, 1]) {
        body.oval(v(s * 0.083, 0.19, -0.015), 0.037, 0.128, 0.084, umber, 0, 16);
        for (let j = 0; j < 24; j++) {
            const a = (j % 6) * 0.46 - 0.98 + 0.13 * body.rand();
            const h = Math.floor(j / 6) * 0.037 - 0.051;
            const d = sqrt(1 - (h / 0.125) ** 2);
            const base = v(s * (0.083 + 0.036 * d * cos(a)), 0.191 + h, 0.082 * d * sin(a) - 0.015);
            const tip = base.clone().add(v(0.002 * s, -0.028, -0.017));
            body.limb(base, tip, 0.013, 0.004, body.rand() > 0.47 ? 0x856242 : 0x593d2c, 6);
            body.oval(tip, 0.005, 0.004, 0.007, 0xdabc90, 0, 6);
        }
        for (let j = 0; j < 8; j++) {
            const z = 0.034 - 0.021 * j;
            const from = v(s * (0.1 - 0.007 * j), 0.22 - 0.01 * j, z);
            const end = v(s * (0.087 - 0.008 * j), 0.079 - 0.018 * j, z - 0.067);
            body.limb(from, end, 0.018, 0.007, j % 2 ? 0x6c503c : 0x806247, 7);
            body.oval(from, 0.018, 0.036, 0.017, j % 3 ? fawn : buff, 0, 7);
        }
        body.oval(v(s * 0.043, 0.085, 0.011), 0.031, 0.047, 0.035, buff);
        for (let i = -1; i <= 1; i++) {
            const x = s * 0.043 + i * 0.013;
            feet.tube(
                [v(x, 0.064, 0), v(x, 0.047, 0.024), v(x, 0.028, 0.041), v(x, 0.006, 0.043)],
                [0.008, 0.006, 0.004, 0.001],
                0xc39651,
                6,
                6
            );
        }
    }
    const torso = body.mesh(mat);
    bird.add(torso, feet.mesh(mat));

    const head = new Patch(304, Surface.pelt, 20);
    coat(
        head,
        [
            [-0.086, 0, 0.062, 0.061],
            [-0.042, 0, 0.115, 0.09],
            [0.018, -0.004, 0.126, 0.094],
            [0.071, 0, 0.104, 0.07],
            [0.092, 0.002, 0.06, 0.044],
            [0.097, 0, 0.002, 0.002],
        ],
        () => (head.rand() > 0.47 ? 0x795639 : fawn),
        26,
        6800
    );
    const eyes = [];
    for (const s of [-1, 1]) {
        const x = s * 0.045;
        head.oval(v(x, -0.006, 0.057), 0.068, 0.077, 0.041, umber, 0, 22);
        head.oval(v(x, -0.008, 0.066), 0.063, 0.071, 0.04, buff, 0, 22);
        head.oval(v(x, 0, 0.095), 0.036, 0.036, 0.014, 0x604733, 0, 18);
        for (let j = 0; j < 26; j++) {
            const a = (j * tau) / 26;
            const p = v(x + 0.034 * cos(a), 0.035 * sin(a) - 0.003, 0.099);
            const q = v(x + 0.057 * cos(a), 0.063 * sin(a) - 0.006, 0.084);
            head.limb(p, q, 0.003, 0.001, j % 3 ? 0xc5a57c : fawn, 4);
        }
        for (let j = 0; j < 12; j++) {
            const fraction = j / 12;
            const start = v(0.007 * s, 0.007 + fraction * 0.022, 0.106 - fraction * 0.009);
            const end = v(s * (0.064 + 0.034 * head.rand()), 0.035 + 0.036 * fraction, 0.09 - fraction * 0.032);
            head.limb(start, end, 0.004, 0.002, j < 5 ? buff : 0xb39068, 5);
        }
        const iris = new Patch(315, Surface.eye, 20);
        iris.oval(v(), 0.02, 0.02, 0.012, 0xd2a044, 0, 18);
        iris.oval(v(0, 0, 0.009), 0.016, 0.016, 0.009, 0x100d11, 0, 16);
        iris.oval(v(-0.006, 0.007, 0.016), 0.003, 0.003, 0.002, 0xfffce9, 0, 8);
        const eye = iris.mesh(mat);
        eye.position.set(x, -0.004, 0.104);
        eyes.push(eye);
    }
    head.tube([v(0, 0.003, 0.087), v(0, -0.026, 0.122), v(0, -0.055, 0.113)], [0.016, 0.011, 0.001], 0xbc8b44, 10, 8);
    const face = head.mesh(mat);
    face.add(...eyes);
    torso.add(face);
    face.position.set(0, 0.341, 0.017);
    return animateOwl(bird, perch, torso, face, eyes);
}

function animateOwl(bird, perch, torso, face, eyes) {
    return (time, z) => {
        bird.visible = z > perch.z - 4 && z < perch.z + 21;
        if (!bird.visible) return;
        const t = time % 13;
        const look = smoothstep(t, 1.4, 2.11) - smoothstep(t, 4.4, 4.85);
        const listen = smoothstep(t, 7, 7.39) - smoothstep(t, 9.61, 10.53);
        torso.scale.y = 1 + 0.008 * sin(time * 2.1);
        face.rotation.set(0.077 + 0.06 * sin(2 * time), 0.053 * sin(time) + 0.52 * look - 0.63 * listen, 0.21 * listen);
        const blink = abs(((time + 1.96) % 5.1) - 2.55);
        for (const eye of eyes) eye.scale.y = 0.04 + 0.96 * smoothstep(blink, 0.01, 0.143);
    };
}

function hedgehog(parent, mat) {
    const animal = new Group();
    parent.add(animal);
    const fur = 0x997e63,
        cream = 0xe7d8b7,
        nose = 0x211a19;
    const back = new Patch(861, Surface.pelt, 18);
    const rand = back.rand;
    coat(
        back,
        [
            [-0.084, -0.008, 0.027, 0.042],
            [-0.057, -0.01, 0.073, 0.101],
            [-0.019, -0.012, 0.092, 0.119],
            [0.009, -0.016, 0.095, 0.119],
            [0.063, -0.013, 0.077, 0.089],
            [0.086, -0.011, 0.04, 0.052],
            [0.09, -0.01, 0.004, 0.004],
        ],
        (p) => (p.y < -0.041 ? 0x856852 : rand() < 0.5 ? 0x503c2e : 0x70533d),
        22,
        6900
    );
    // 额前的短刺向后梳，绕过耳廓，在两侧逐渐加长。每根刺的浅色段和深褐色环带错开。
    for (let i = 0; i < 2380; i++) {
        const a = tau * rand(),
            h = rand() * 1.44 - 0.44,
            r = sqrt(1 - h * h);
        const n = v(r * cos(a), h, r * sin(a));
        if (n.z > 0 && h < 0.06 - 0.56 * n.x ** 2 && abs(n.x) < 0.419) continue;
        const brow = smoothstep(n.z, 0.54, 0.99);
        const root = v(n.x * 0.094, 0.007 + h * 0.081, n.z * 0.118 - 0.015);
        const tip = root.clone().addScaledVector(n, (0.017 + 0.017 * rand()) * (1 - 0.53 * brow));
        tip.z -= 0.015 + 0.013 * rand();
        tip.y += brow * 0.013;
        tip.x += (rand() - 0.5) * 0.008;
        const across = v(-n.z, 0, n.x).normalize().multiplyScalar(0.0028);
        const add = (p, color) => back.solid.vertex(p, n, 0, 0, color, 1, 0, 0, Surface.pelt);
        const mottled = rand() < 0.51;
        const band = root.clone().lerp(tip, 0.38 + 0.18 * rand());
        const ring = root.clone().lerp(tip, 0.66 + 0.16 * rand());
        const k = add(root.clone().sub(across), 0x453126);
        add(root.add(across), 0x574131);
        across.multiplyScalar(0.76);
        add(band.clone().sub(across), mottled ? 0xbca37c : 0x7f664d);
        add(band.add(across), mottled ? 0xcabb99 : 0x967453);
        across.multiplyScalar(0.72);
        add(ring.clone().sub(across), 0x382820);
        add(ring.add(across), 0x463228);
        add(tip, mottled ? cream : 0xbfb49e);
        back.solid.quad(k, k + 1, k + 2, k + 3);
        back.solid.quad(k + 2, k + 3, k + 4, k + 5);
        back.solid.indices.push(k + 4, k + 5, k + 6);
    }
    // 喉部埋进肩下，鼻梁与眼眶从背刺下面探出。
    coat(
        back,
        [
            [-0.066, 0.061, 0.021, 0.022],
            [-0.045, 0.074, 0.039, 0.032],
            [-0.019, 0.08, 0.036, 0.029],
            [0.004, 0.078, 0.03, 0.022],
            [0.015, 0.069, 0.016, 0.012],
        ],
        (p) => (p.y < -0.042 ? 0xa58967 : 0x866b55),
        18,
        28000
    );
    const trunk = back.mesh(mat);
    animal.add(trunk);
    const head = new Patch(716, Surface.pelt, 18);
    coat(
        head,
        [
            [-0.031, 0.007, 0.009, 0.013],
            [-0.027, 0.018, 0.017, 0.033],
            [-0.02, 0.02, 0.023, 0.04],
            [-0.014, 0.018, 0.028, 0.047],
            [-0.008, 0.011, 0.031, 0.041],
            [0, 0.004, 0.03, 0.035],
            [0.012, -0.001, 0.026, 0.029],
            [0.022, -0.007, 0.016, 0.019],
            [0.027, -0.009, 0.004, 0.004],
        ],
        (p, front) => {
            if (p.z > 0.038) return rand() < 0.58 ? 0x604939 : 0x785c49;
            if (p.y < -0.019) return 0xceb696;
            if (p.z < 0.004) return 0x79624d;
            if (p.y < 0.006 && abs(p.x) > 0.012 && front > 0.61) return 0x654934;
            return front > 0.3 ? (rand() > 0.46 ? 0xb39a7a : fur) : 0xae9477;
        },
        28,
        58000
    );
    head.oval(v(0, -0.0136, 0.064), 0.0067, 0.0052, 0.0059, nose, 0, 13, 0, Surface.eye);
    for (const s of [-1, 1]) {
        head.oval(v(0.025 * s, 0.013, 0.006), 0.0086, 0.011, 0.005, 0x887057, 0, 13, 0, Surface.pelt, -s * 0.43);
        head.oval(v(0.025 * s, 0.014, 0.008), 0.0061, 0.0078, 0.0039, 0x543d33, 0, 12, 0, Surface.pelt, -s * 0.43);
        for (let i = 0; i < 5; i++) {
            const root = v(0.011 * s, -0.016, 0.049 - i * 0.0015);
            head.limb(
                root,
                root.clone().add(v(s * (0.016 + 0.016 * rand()), 0.009 - i * 0.004, 0.007)),
                0.00035,
                0.00006,
                0xc7b395,
                4
            );
        }
        head.oval(v(0.0184 * s, -0.001, 0.03), 0.0088, 0.0064, 0.0055, 0x61493a, 0, 12);
        head.oval(v(0.019 * s, -0.0005, 0.033), 0.00465, 0.0048, 0.0046, nose, 0, 12, 0, Surface.eye);
        head.oval(v(0.019 * s - 0.001, 0.001, 0.0371), 0.001, 0.001, 0.001, 0xfff7e3, 0, 6);
    }
    const snout = head.mesh(mat);
    trunk.add(snout);
    const foot = new Patch(293, Surface.pelt, 18);
    foot.tube(
        [v(0, 0.061, -0.011), v(0, 0.032, -0.007), v(0, 0.011, 0), v(0, 0.007, 0.012)],
        [0.016, 0.012, 0.008, 0.007],
        0x654733,
        8,
        7
    );
    foot.oval(v(0, 0.006, 0.011), 0.0105, 0.0065, 0.014, 0x725039);
    for (let i = -2; i <= 2; i++) {
        const toe = v(i * 0.004, 0.005, 0.024 - 0.002 * abs(i));
        foot.limb(v(i * 0.003, 0.007, 0.014), toe, 0.0036, 0.0022, 0x71533a, 5);
        foot.limb(toe, toe.clone().add(v(0, -0.002, 0.004)), 0.0017, 0.0003, 0x9f7d5e, 4);
    }
    const paw = foot.mesh(mat);
    const feet = [];
    const at = -31.74;
    const x = bend(at) - 0.84 * trailWidth(at);
    animal.position.set(x, ground(x, at), at);
    animal.rotation.y = 0.56;
    for (const dx of [-0.038, 0.038]) {
        for (const dz of [-0.067, 0.067]) {
            const foot = paw.clone();
            foot.position.set(dx, 0, dz);
            const p = foot.position.clone().applyEuler(animal.rotation).add(animal.position);
            foot.position.y = ground(p.x, p.z) - animal.position.y;
            animal.add(foot);
            feet.push(foot.position.y);
        }
    }
    const center = feet.reduce((a, b) => a + b) / feet.length;
    return animateHedgehog(animal, trunk, snout, at, center);
}

function animateHedgehog(animal, trunk, snout, at, center) {
    return (time, z) => {
        animal.visible = z > at - 3 && z < at + 19;
        if (!animal.visible) return;
        const t = time % 10;
        // 先停下嗅闻，再抬肩探头。转动以颈根为轴，眼眶和耳廓一起前移，回头后才重新低头。
        const lift = smoothstep(t, 3.08, 3.94) - smoothstep(t, 6.36, 7.46);
        const look = smoothstep(t, 3.54, 4.37) - smoothstep(t, 5.74, 6.71);
        const sniff = 1 - smoothstep(t, 2.84, 3.28) + smoothstep(t, 7.29, 7.83);
        const tilt = 0.395 - 0.393 * lift + sniff * (0.054 * sin(7 * time) + 0.023 * sin(12 * time));
        const turn = -0.329 * look + 0.093 * sin(time * 1.8) - 0.036 * lift;
        trunk.position.y = center + 0.091 + 0.0016 * cos(time * 4.7);
        trunk.rotation.x = 0.058 - 0.091 * lift;
        snout.rotation.set(tilt, turn, 0.035 * cos(time * 2.2) + 0.064 * look, "YXZ");
        snout.position.set(0, 0, 0.019).applyEuler(snout.rotation);
        snout.position.y += -0.027 + 0.009 * lift;
        snout.position.z += 0.088 + 0.004 * lift;
    };
}

export function nocturnal(scene, mat, night) {
    const perch = roost(scene, mat);
    const watch = owl(night, mat, perch.p);
    const sniff = hedgehog(night, mat);
    return (time, z) => {
        perch.show(z);
        if (!night.visible) return;
        watch(time, z);
        sniff(time, z);
    };
}
