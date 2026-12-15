import {Group, MathUtils} from "three";
import {Patch, Surface, v} from "./geometry.js";

const {sin, cos} = Math;
const {smoothstep} = MathUtils;

// 厘米。三只蛙共用网格，四足蹲伏在叶面上，头和鸣囊分别活动。
function model(mat) {
    const back = 0x9dd549, flank = 0x649b33, stripe = 0x264226, cream = 0xffedaa;
    const body = new Patch(304, Surface.eye, 17);
    const head = new Patch(305, Surface.eye, 17);
    const sac = new Patch(306, Surface.eye, 17);
    body.oval(v(0, 4.5, -1.7), 5.6, 4.1, 7.2, back, 0, 14);
    body.oval(v(0, 3.4, -0.3), 5.1, 3.1, 6.5, cream, 0, 12);
    head.oval(v(0, 0, 2.6), 6.4, 3.7, 5.5, back, 0, 16);
    head.oval(v(0, -1.65, 3.5), 5.8, 1.8, 4.6, cream, 0, 14);
    head.tube(
        [v(-5.7, -0.74, 4.9), v(-3.8, -0.96, 7.05), v(0, -1, 8.09), v(3.8, -0.96, 7.05), v(5.7, -0.74, 4.9)],
        [0.11, 0.09, 0.11], stripe, 5, 14
    );
    sac.oval(v(), 1, 1, 1, 0xffefb9, 0, 16);
    for (const s of [-1, 1]) {
        // 眼后的深色侧纹延伸至背部，两道浅色背褶在月光下勾出轮廓。
        body.tube([v(3.3 * s, 6.9, 2.4), v(3.8 * s, 7.5, -1.2), v(2 * s, 6, -7)],
            [0.45, 0.34, 0.21], 0xc5da67, 6, 7);
        head.oval(v(5.08 * s, 0.37, 2.5), 1.53, 1.64, 3.65, stripe, 0, 10);
        head.oval(v(3.95 * s, 2.4, 4), 2.45, 2.53, 2.43, back, 0, 12);
        head.oval(v(4.21 * s, 2.57, 5.11), 2.02, 2.05, 1.94, stripe, 0, 12);
        head.oval(v(4.42 * s, 2.73, 5.83), 1.76, 1.72, 1.53, 0xffc148, 0, 12);
        head.oval(v(4.48 * s, 2.9, 6.77), 1.53, 0.72, 0.86, 0x110f0b, 0, 10);
        head.oval(v(4.48 * s - 0.52, 3.31, 7.38), 0.34, 0.33, 0.28, 0xffffff, 0, 6);
        head.oval(v(1.65 * s, 0.57, 7.76), 0.28, 0.23, 0.2, stripe, 0, 6);
        // 后肢紧贴腹侧折回，前掌张开，支在鼓起的鸣囊两旁。
        body.oval(v(5.85 * s, 3.5, -3.1), 3.3, 3.46, 5.57, flank, 0, 12);
        body.tube([v(6.3 * s, 2.2, 0), v(8.1 * s, 2.3, -3), v(7.3 * s, 1.1, -8)],
            [1.83, 1.52, 0.96], back, 7, 6);
        body.limb(v(7.3 * s, 1.1, -8), v(9 * s, 0.67, -3.5), 1, 0.67, flank);
        body.tube([v(4.1 * s, 5.2, 2.5), v(6.9 * s, 3.3, 2.1), v(6.3 * s, 0.85, 6.5)],
            [1.6, 1.37, 0.85], 0xa2c64c, 7, 6);
        for (let j = -1; j <= 1; j++) {
            const toe = v((6.4 + 1.74 * j) * s, 0.37, 9.65 - 0.8 * j * j);
            body.limb(v(6.3 * s, 0.85, 6.45), toe, 0.53, 0.26, back, 5);
            body.oval(toe, 0.47, 0.32, 0.5, 0xc5da67, 0, 6);
        }
    }
    return [body.mesh(mat), head.mesh(mat), sac.mesh(mat)];
}

export function lakeFrogs(night, mat, lilyPads) {
    const meshes = model(mat);
    const voices = [];
    const poses = lilyPads.map(({center, size}, i) => {
        const frog = new Group();
        const [body, head, sac] = meshes.map(mesh => mesh.clone());
        frog.add(body, head, sac);
        frog.position.copy(center);
        // 宽叶直径约 32 厘米，邻近花朵约 14 厘米。蹲姿含趾尖约 8 厘米，脚底仍贴住叶心。
        frog.scale.setScalar(size * 0.0042);
        frog.rotation.y = center.x > 0 ? -0.85 : 0.48 + 0.13 * i;
        night.add(frog);
        const phase = i * 2.35;
        let clock = 0, onset = -1, duration = 0.3;
        voices.push({
            pan: center.x / 6,
            pitch: 1.96 - 1.04 * size,
            call(seconds) {
                onset = clock;
                duration = seconds;
            },
        });
        return (t, z) => {
            frog.visible = z < center.z + 17;
            if (!frog.visible) return;
            clock = t;
            const age = t - onset;
            const swell = smoothstep(age, 0, 0.1) * (1 - smoothstep(age, duration * 0.7, duration + 0.16));
            const breath = 0.5 + 0.5 * sin(4.4 * t + phase);
            const glance = smoothstep(cos(t * 0.83 + phase), 0.61, 1);
            head.rotation.set(-0.06 - 0.15 * swell - 0.065 * glance, 0.19 * glance, 0);
            head.position.set(0, 6.6 + 0.26 * breath + 1.21 * swell, 2.35);
            sac.position.set(0, 3.69 + 0.19 * breath, 7.04 + swell);
            sac.scale.set(3.43 + swell, 1.68 + 0.27 * breath + 1.66 * swell, 2.27 + 2.12 * swell);
        };
    });
    return {
        voices,
        animate(t, z) {
            if (night.visible) for (const pose of poses) pose(t, z);
        },
    };
}
