import {MathUtils} from "three";

const {smoothstep, lerp} = MathUtils;
const {sin, cos, abs} = Math;

// 从草甸进入树林，中途横跨溪流。在最后一片林子里转过两个弯，沿缓坡走到湖滩。
export const clearing = 31.15;
export const bridge = -20.6;
export const span = 4.5;
export const shoreZ = -64.66;
// 沿 -Z 的镜头位置，依次对应首页、五个标题和湖畔留白。
export const stops = [-33.856, -19.12, 10.8, 27.83, 40, 52.58, -shoreZ];

// 林道两侧的长枝，林间的其他树干和枝叶沿相同的路径留出空间。
export const boughs = [
    [
        [-8.695, 4.54, 1.384],
        [-7.99, 4.45, 2.12],
        [-7.18, 4.17, 2.87],
        [-6.37, 4.08, 3.29],
        [-5.55, 3.98, 3.41],
        [-4.75, 4.01, 3.51],
        [-3.97, 4.13, 3.62],
        [-3.29, 4.49, 3.76],
    ],
    [
        [10.036, 4.16, -13.757],
        [8.98, 4.12, -13.44],
        [8.15, 3.96, -12.57],
        [7.37, 3.86, -11.79],
        [6.42, 3.74, -11.23],
        [5.62, 3.79, -10.69],
        [4.65, 3.95, -10.49],
        [3.78, 4.23, -10.42],
    ],
    [
        [-11.175, 4.95, -52.767],
        [-10.68, 4.99, -51.57],
        [-10.06, 4.96, -50.5],
        [-9.16, 4.79, -49.63],
        [-8.21, 4.61, -48.76],
        [-7.23, 4.56, -47.64],
        [-5.99, 4.69, -46.95],
        [-4.83, 5.09, -46.35],
    ],
];

// 生成树木时为长枝留出空间。树干取水平距离，叶簇还要避开枝下的身体和腿。
export function boughClearance(o, crown) {
    let closest = Infinity;
    for (const branch of boughs) {
        if (Math.abs(o.z - branch[4][2]) > 9) continue;
        const drop = branch === boughs[2] ? 0.83 : 0.46;
        for (let i = 1; i < branch.length - 1; i++) {
            const [x, y, z] = branch[i];
            const dy = crown ? y - drop - o.y : 0;
            closest = Math.min(closest, (o.x - x) ** 2 + dy ** 2 + (o.z - z) ** 2);
        }
    }
    return Math.sqrt(closest);
}

export function bend(z) {
    if (z > 7)
        return lerp(
            0.93 * sin((z - 7) * 0.422) * smoothstep(z, 7, 11),
            0.88 - 0.036 * (z - 26),
            smoothstep(z, 20.3, 26.8)
        );
    if (z > bridge + span)
        return 1.5 * sin((z - 7) * 0.306) * smoothstep(7 - z, 0, 5) * smoothstep(z - bridge - span, 0, 6);
    const t = bridge - span - z;
    return (2.08 * sin(t * 0.254 - 0.32) + 0.56 * sin(t * 0.48)) * smoothstep(t, 0, 5) * smoothstep(z, -64, -57);
}
// 右侧岩石是猫的落脚处，路边高草和花序也按同一位置避让。
export const boulder = {x: bend(-30.35) + 1.36, z: -30.35};
export const trailWidth = (z) =>
    0.93 + 0.1 * sin(1.05 * z) + 0.155 * cos(0.38 * z + 0.42) + 0.18 * smoothstep(z, 16, 23);
export const streamSlope = 0.24;
export const streamZ = (x) => bridge + 0.55 * sin(0.72 * x) + 0.56 * sin(0.28 * x) + streamSlope * x;
export const streamWidth = (x) => 2.05 + 0.29 * sin(0.94 * x) + 0.15 * cos(x * 1.08);
export const beach = (x) =>
    -69.56 + 0.15 * sin(2.1 * x) + 0.36 * cos(x * 0.87) + 0.85 * sin(0.31 * x) + 0.46 * cos(x * 0.49);

// 镜头、桥板、路面共用同一个纵断面。上桥时沿桥拱上升，岸边留下可见的浅滩。
export function level(z) {
    if (z >= 7.5)
        return 0.33 + 0.74 * smoothstep(z, 7.5, 16.3) - 0.58 * smoothstep(z, 17.2, 25) + 0.046 * sin(z * 0.84);
    const d = abs(z - bridge);
    if (d < span) return 0.64 + 0.37 * (1 - (d / span) ** 2);
    if (z > bridge)
        return (
            0.64 +
            (0.24 * sin((z + 15.5) * 0.23) - 0.066 * sin(z * 0.54)) *
                smoothstep(d, span, 9) *
                (1 - smoothstep(z, 1, 7.5)) -
            0.31 * smoothstep(z, 1, 7.5) +
            0.046 * sin(z * 0.84) * smoothstep(z, 1, 7.5)
        );
    return (
        0.64 +
        smoothstep(d, span, 14) *
            (0.92 + 0.56 * cos((z + 40) * 0.29) + 0.075 * sin(z * 0.83)) *
            (1 - smoothstep(-z, 51, 65)) -
        0.27 * smoothstep(-z, 58, 68)
    );
}

// 横屏时路边景物在两侧，竖屏视野更窄，经过时多看向路肩，随即转回前方。
function glance(z, center, width = 5.7) {
    return 1 - smoothstep(Math.abs(z - center), 0, width);
}

// 视点走弯道内侧，前后取样平滑路面细碎的起伏，地形和动物的落脚点保持不变。
const track = (z) => 0.5 * bend(z) + 0.25 * (bend(z - 1.37) + bend(z + 1.37));
const elevation = (z) => 0.25 * (level(z - 0.99) + level(z - 0.33) + level(z + 0.33) + level(z + 0.99));

// 视线稍微领先脚步，在拐角和上坡时自然转向。轻微的重心移动只由行进距离驱动。
export function walk(z, aspect, gait, night = 0) {
    const axis = track(z),
        stride = (clearing - z) * 4.05;
    const weight = gait * smoothstep(z, -64.3, -60) * (1 - smoothstep(z, 29, 33));
    const tight = 1 - smoothstep(aspect, 0.5, 1.45);
    const shade = smoothstep(z, 8, 13) * (1 - smoothstep(z, 15.3, 20));
    const x = axis + weight * 0.014 * sin(stride);
    // 眼睛随前后两步的平均高度起落，在桥头提前适应拱面的坡度。
    const floor = elevation(z);
    const y = floor + 1.61 + weight * 0.008 * sin(stride * 2);
    const day = 1 - night;
    const hare = day * glance(z, -stops[1]),
        cat = day * glance(z, -stops[3], 7.2),
        log = glance(z, -stops[4]),
        squirrel = day * glance(z, -stops[5]);
    // 夜间沿另一侧树枝寻找猫头鹰，过桥后看向路肩的刺猬。
    const owl = night * glance(z, 8.7, 6.3);
    const hedgehog = night * glance(z, -29.2);
    const boughTurn = day * (1 - smoothstep(aspect, 0.45, 1)) *
        (0.33 * glance(z, 11.1) + 0.5 * glance(z, -40.65));
    // 转头时减轻下一个弯道对视线的牵引，避免两次转向叠加。
    const ahead = Math.atan2(axis - track(z - 4.65), 4.65) * (0.77 + 0.17 * tight);
    const direction = lerp(ahead, -0.72, cat * (0.27 + 0.61 * tight));
    const yaw =
        lerp(direction, -0.24, owl * (0.47 + 0.53 * tight)) +
        0.291 * tight * hare -
        (0.045 + 0.238 * tight) * log +
        (0.067 + 0.302 * tight) * squirrel +
        0.061 * hedgehog + boughTurn;
    const vista = smoothstep(z, 20, 27) * (1 - 0.51 * smoothstep(z, 29, 33.8));
    const slope = Math.atan2(elevation(z - 4.1) - floor, 4.1);
    const pitch =
        -0.093 -
        0.071 * hare -
        0.055 * cat -
        0.061 * log -
        0.205 * hedgehog +
        0.218 * owl +
        0.113 * shade +
        0.234 * vista +
        0.58 * slope -
        0.085 * (1 - smoothstep(abs(z - bridge - 3), 0, 8)) +
        0.077 * (1 - smoothstep(z, -64, -59));
    // 抵近动物时略微收近焦平面，回头时仍经过相同的位置。
    const close = Math.max(hare, cat, squirrel, hedgehog);
    return {x, y, pitch, yaw, focus: 0.73 * close * close};
}
