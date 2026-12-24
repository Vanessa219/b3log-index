import {tau} from "../forest/math.js";
import {Block, finish, v, ink, ivory, steel, gold} from "./geometry.js";
import {airTrafficSound, corridors, flightPose, landingPose} from "./airways.js";

const {sin, cos} = Math;
const graphite = 0x262f37,
    pearl = 0xe1e5e4,
    amber = 0xffb13c,
    sky = 0xa2edff,
    red = 0xff273e;
const paint = [pearl, 0xffac22, 0x84b9c8, 0x72273e];

// 涵道由封闭截面旋转成型，内壁、散热槽、灯圈和整流唇分别着色。
// 桨片顶点携带各自的旋转中心，一架飞机的四副转子只增加一次着色器分支。
function duct(b, x, y, z, r, color, detailed, landing = false) {
    const profile = detailed
        ? [
              [0.77, 0.11, graphite],
              [0.77, -0.09, sky, finish.lamp],
              [0.785, -0.122, ink],
              [0.81, -0.163, graphite],
              [0.85, -0.18, steel],
              [0.89, -0.166, ink],
              [0.96, -0.097, color],
              [1, 0.016, color],
              [0.99, 0.09, pearl],
              [0.945, 0.165, color],
              [0.862, 0.19, color],
              [0.8, 0.158, graphite],
              [0.77, 0.11],
          ]
        : [
              [0.72, 0.1, ink],
              [0.74, -0.12, sky, finish.lamp],
              [0.95, -0.11, color],
              [1, 0.11, color],
              [0.72, 0.1],
          ];
    const sides = detailed ? 36 : 14;
    b.loft(
        profile.length,
        sides,
        (i, j) => {
            const [radius, h] = profile[i],
                a = (tau * j) / sides;
            return v(x + cos(a) * r * radius, y + r * h, z + sin(a) * r * radius);
        },
        (i) => profile[i].slice(2)
    );
    b.ball(x, y, z, r * 0.19, r * 0.21, r * 0.19, graphite, 0, detailed ? 10 : 5);
    if (!detailed) return;
    for (let j = 0; j < 12; j++) {
        const a = (tau * j) / 12;
        const p = (angle, scale, h) => v(x + r * scale * cos(angle), y + r * h, z + r * scale * sin(angle));
        if (j % 3 === 0) b.rod(p(a, 0.075, 0.132), p(a + 0.22, 0.81, 0.118), 0.022 * r, steel, 0, 0.034 * r, 4);
        const start = b.uv.length;
        b.quad(
            p(a, 0.12, 0),
            p(a + 0.18, 0.75, 0.037),
            p(a + 0.45, 0.74, -0.011),
            p(a + 0.5, 0.12, -0.03),
            steel,
            landing ? finish.apronRotor : finish.rotor
        );
        for (let k = start; k < b.uv.length; k += 2) {
            b.uv[k] = x;
            b.uv[k + 1] = z;
        }
    }
    // 航灯采用飞机的左右舷定义，局部 +X 为左舷。
    b.ball(
        x + Math.sign(x) * r * 0.986,
        y + 0.02 * r,
        z,
        r * 0.058,
        r * 0.062,
        r * 0.112,
        x > 0 ? red : 0x1affa3,
        finish.lamp,
        6
    );
}

function stabilizer(b, side, color) {
    const root = v(side * 0.69, 0.16, -1.87),
        tip = v(side * 1.36, 1.15, -3.04);
    const forward = v(0, 0, 1),
        offset = v(side * 0.08, 0, 0);
    const a = root.clone().addScaledVector(forward, -0.8);
    const c = tip.clone().addScaledVector(forward, 0.51);
    const d = root.clone().addScaledVector(forward, 0.87);
    const outside = (p) => p.clone().add(offset);
    b.quad(a, tip, c, d, color, finish.shell);
    b.quad(outside(a), outside(tip), outside(c), outside(d), color, finish.shell);
    b.quad(a, tip, outside(tip), outside(a), graphite);
    b.quad(c, d, outside(d), outside(c), steel);
    b.rod(tip, c, 0.041, ink);
    b.rod(outside(tip), outside(c), 0.026, red, finish.beacon);
}

function taxi(livery, detailed, landing = false) {
    const b = new Block(),
        color = paint[livery],
        trim = livery === 1 ? graphite : amber;
    // 尾喷口、肩部、全景座舱、低置车鼻。截面间复用法线，不在窗框处切断高光。
    const rings = [
        [-2.85, -0.01, 0.04, 0.04],
        [-2.78, 0.01, 0.64, 0.34],
        [-2.52, 0.04, 0.82, 0.51],
        [-2.09, 0.13, 0.926, 0.632],
        [-1.72, 0.135, 0.96, 0.765],
        [-1.4, 0.1, 1, 0.86],
        [-0.88, 0.105, 1.055, 0.921],
        [-0.35, 0.089, 1.066, 0.936],
        [0.33, 0.062, 1.061, 0.914],
        [0.91, 0.021, 1.037, 0.862],
        [1.36, -0.047, 0.999, 0.775],
        [1.82, -0.137, 0.953, 0.635],
        [2.34, -0.211, 0.811, 0.46],
        [2.77, -0.252, 0.564, 0.31],
        [2.962, -0.28, 0.314, 0.206],
        [3.03, -0.268, 0.036, 0.041],
    ];
    const sides = detailed ? 36 : 18;
    const sample = (i, j) => {
        const [z, y, w, h] = rings[i],
            t = (j * tau) / sides;
        const pow = (a) => Math.sign(a) * Math.abs(a) ** 0.757;
        return v(pow(sin(t)) * w, y - pow(cos(t)) * h, z);
    };
    b.loft(
        rings.length,
        sides,
        sample,
        (i, j) => {
            const k = Math.min(j + 0.5, sides - j - 0.5) / sides;
            if (i === 0 || k < 0.1) return [pearl, finish.machinery];
            if (k < 0.155 || i >= 14) return [graphite, finish.metal];
            if (k < 0.18 || i === 1) return [trim];
            if (i >= 4 && i <= 12 && k > 0.25 && (k < 0.356 || i >= 9)) return [ink, finish.windshield];
            return [color, finish.shell];
        },
        (i) => (rings[i][0] + 2.85) / 5.88
    );
    for (const side of [-1, 1]) {
        stabilizer(b, side, color);
        // 短翼和后掠的支架，将推力传至机身下部。
        for (const fore of [-1, 1]) {
            const x = side * (fore === 1 ? 1.98 : 2.26),
                y = fore === 1 ? -0.29 : 0.14,
                z = fore === 1 ? 1.67 : -1.82;
            const p = v(x, y, z);
            const a = v(side * 0.71, y - 0.13, fore * 0.49);
            const h = v(0, 0.175, 0);
            const d = v(side * 0.91, y - 0.12, fore * 1.92);
            const far = p.clone().lerp(d, 0.56);
            b.quad(a, d, far, p.clone().lerp(a, 0.36), graphite);
            b.quad(a.clone().add(h), d.clone().add(h), far.clone().add(h), p.clone().lerp(a, 0.36).add(h), color);
            b.rod(a, p.clone().lerp(a, 0.37), 0.155, graphite, 0, 0.103, 6);
            b.rod(d, p.clone().lerp(d, 0.48), 0.17, color, 0, 0.12, 6);
            duct(b, x, y, z, fore === 1 ? 0.89 : 1.077, color, detailed, landing);
        }
        for (let j = 0; j < 2; j++) {
            const a = v(side * (0.37 + 0.074 * j), -0.216 + 0.076 * j, 2.881);
            const c = v(side * (0.858 + 0.016 * j), -0.137 + 0.072 * j, 2.18);
            b.rod(a, c, 0.044, sky, finish.lamp, 0.021, 5);
        }
        b.rod(v(side * 0.09, 0.08, -2.81), v(side * 0.808, 0.12, -2.56), 0.048, red, finish.lamp);
        if (!detailed) continue;
        b.slab(0.59 * side, -0.875, -0.44, 0.237, 0.18, 2.55, 0.105, ink, finish.metal, 1.1, 0, 3);
        b.box(side * 0.621, -0.882, 0.54, 0.145, 0.054, 0.25, sky, finish.lamp);
        b.box(side * 0.629, -0.89, -1.526, 0.142, 0.042, 0.371, red, finish.lamp);
        for (const i of [4, 7, 9]) {
            for (let j = 6; j < 14; j++)
                b.rod(sample(i, j * side), sample(i, (j + 1) * side), 0.025, graphite, 0, 0.025, 5);
        }
        for (let i = 4; i < 12; i++) {
            for (const j of [9, 13]) {
                if (j === 13 && i > 8) continue;
                b.rod(sample(i, j * side), sample(i + 1, j * side), 0.024, graphite, 0, 0.024, 5);
            }
        }
        for (const i of [-1.19, 0.11]) {
            b.box(side * 1.033, -0.073, i, 0.05, 0.064, 0.3, graphite);
            b.box(side * 1.062, -0.072, i, 0.019, 0.025, 0.212, pearl);
        }
        b.rod(v(side * 0.913, -0.353, -1.32), v(side * 0.988, -0.343, 0.81), 0.014, amber, finish.lamp);
        b.rod(v(side * 0.93, -0.386, -1.28), v(side * 0.98, -0.383, 0.75), 0.026, graphite);
        for (let j = 0; j < 6; j++)
            b.rod(
                v(side * 0.901, -0.099, -1.684 - 0.085 * j),
                v(side * 0.896, 0.236, -1.74 - 0.085 * j),
                0.033,
                graphite
            );
    }
    b.ball(0, 0.997, -0.72, 0.098, 0.055, 0.105, red, finish.beacon);
    b.slab(0, -0.897, 0.48, 0.36, 0.126, 1.93, 0.167, graphite);
    b.ball(0, -0.856, 1.1, 0.131, 0.124, 0.155, steel, finish.windshield);
    return b;
}

function courier(detailed) {
    const b = new Block();
    b.slab(0, -0.53, 0, 1.3, 0.61, 1.9, 0.115, steel, finish.shell, 0.98, 0, 2);
    b.slab(0, -0.04, 0, 1.43, 0.17, 2.02, 0.17, ink);
    b.slab(0, 0.13, 0, 1.35, 0.36, 2.12, 0.34, gold, finish.shell, 0.87, 0, 2);
    for (const side of [-1, 1]) {
        for (const fore of [-1, 1]) {
            const x = 1.21 * side,
                z = 0.995 * fore;
            b.rod(v(side * 0.4, 0.28, fore * 0.25), v(x, 0.264, z), 0.14, ink, 0, 0.088, 6);
            duct(b, x, 0.28, z, 0.559, graphite, detailed);
            b.box(side * 0.585, -0.25, 0.63 * fore, 0.188, 0.61, 0.077, graphite);
            b.box(side * 0.475, 0.18, 1.029 * fore, 0.314, 0.099, 0.071, fore > 0 ? sky : red, finish.lamp);
        }
        b.box(0.654 * side, -0.239, 0, 0.028, 0.35, 0.7, pearl, finish.machinery);
        b.rod(v(0.538 * side, -0.596, -0.84), v(0.538 * side, -0.596, 0.84), 0.061, graphite);
    }
    b.ball(0, 0.539, -0.67, 0.103, 0.095, 0.102, amber, finish.beacon, 6);
    b.ball(0, 0.11, 1.04, 0.146, 0.142, 0.163, ink, finish.windshield, 8);
    return b;
}

// 远距离班车用独立的双发机体，背光时仍能分辨机头与垂尾。
function shuttle() {
    const b = new Block();
    b.ball(0, 0, 0, 1.46, 1.13, 4.98, ivory, finish.shell, 12);
    b.ball(0, 0.34, 2.63, 1.297, 1.04, 2.13, ink, finish.windshield, 9);
    for (const side of [-1, 1]) {
        b.quad(v(0, 0.025, 2.41), v(4.3 * side, -0.08, 0.1), v(4.3 * side, -0.08, -1.33), v(0, 0.025, -1.92), steel);
        b.quad(v(0, 0, -2.13), v(side * 1.36, 2.08, -4.67), v(side * 1.36, 2.08, -5.16), v(0, 0, -4.62), graphite);
        b.rod(v(3.42 * side, -0.26, 1.13), v(3.42 * side, -0.26, -1.84), 0.46, graphite, 0, 0.52, 7);
        b.ball(3.42 * side, -0.26, -1.84, 0.422, 0.422, 0.19, 0x48dcff, finish.lamp, 6);
        b.ball(3.42 * side, -0.26, 1.13, 0.353, 0.353, 0.142, amber, finish.lamp, 6);
        b.rod(v(side * 1.32, 0.16, -2.4), v(side * 1.458, 0.33, 1.3), 0.118, 0xffd699, finish.lamp, 0.13, 4);
        b.ball(side * 4.24, -0.06, -0.32, 0.2, 0.14, 0.22, side > 0 ? red : sky, finish.beacon, 5);
    }
    return b;
}

export function aviation(place) {
    // 按机型共用顶点缓冲。用低面数机体绘制远处航班，不在空域内重置坐标。
    const models = new Map();
    function geometry(which, close) {
        const key = which + (close ? 6 : 0);
        if (!models.has(key)) {
            const block = which === 5 ? shuttle() : which === 4 ? courier(close) : taxi(which, close);
            models.set(key, block.geometry());
        }
        return models.get(key);
    }
    const fleet = [];
    function make(which, scale) {
        const mesh = place(geometry(which, false), false);
        mesh.scale.setScalar(scale);
        return mesh;
    }
    for (const [i, route] of corridors.entries()) {
        for (let j = 0; j < route.count; j++) {
            const which = j === 1 ? 5 : i === 3 ? 4 : i % 4;
            const scale = which === 4 ? 0.84 : which === 5 ? 1 : i >= 7 ? 0.82 : i === 4 ? 0.91 : 0.87;
            const craft = make(which, scale);
            if (i < 7) geometry(which, true);
            fleet.push({craft, route, j, which});
        }
    }
    const airport = place(taxi(1, true, true), false, false, false);
    const skids = new Block();
    for (const k of [-1, 1]) {
        skids.slab(0.772 * k, -0.226, -0.19, 0.17, 0.066, 2.73, 0.083, graphite, finish.metal);
        for (const end of [-1, 1]) {
            skids.rod(
                v(0.579 * k, 0.052, end - 0.19),
                v(0.772 * k, -0.173, end - 0.19),
                0.06,
                steel,
                finish.metal,
                0.043
            );
            skids.rod(v(0.604 * k, 0.031, end * 0.604 - 0.19), v(0.772 * k, -0.173, end - 0.19), 0.036, graphite);
        }
    }
    const gear = place(skids, false, false, false);
    gear.position.y = -0.732;
    airport.add(gear);
    return (time, camera) => {
        const eye = camera.position;
        const sound = airTrafficSound(eye.x, eye.y, eye.z, camera.rotation.y);
        const landing = landingPose(time);
        airport.position.set(landing.x, landing.y, landing.z);
        airport.rotation.set(landing.pitch, landing.yaw, landing.roll, "YXZ");
        gear.scale.y = 0.033 + 0.967 * landing.gear;
        sound.listen(landing, 72, 0.8 * landing.thrust, 78 + 41 * landing.thrust);
        for (const {craft, route, j, which} of fleet) {
            const pose = flightPose(route, j, time);
            craft.visible = pose.visible;
            if (!craft.visible) continue;
            const distance = sound.listen(pose, 32, 1, which === 4 ? 181 : 136);
            const near = which !== 5 && distance < 36;
            craft.geometry = geometry(which, near);
            craft.position.set(pose.x, pose.y, pose.z);
            craft.rotation.set(pose.pitch, pose.yaw, pose.roll, "YXZ");
            if (near) craft.layers.enable(2);
            else craft.layers.disable(2);
            if (distance < 52) craft.layers.enable(3);
            else craft.layers.disable(3);
        }
        return {landing, ...sound.mix()};
    };
}
