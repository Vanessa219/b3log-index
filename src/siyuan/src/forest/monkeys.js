import {DynamicDrawUsage, Group, MathUtils, Quaternion, Sphere} from "three";
import {Patch, Surface, v} from "./geometry.js";
import {limb} from "./bough.js";
import {boughs} from "./route.js";
import {coat} from "./coat.js";
import {encounter, tau} from "./math.js";

const {sin, cos, PI, abs} = Math;
const armLength = 0.504;
const windUp = 0.28;
const acceleration = 1.12;
const releaseAt = windUp + acceleration * 0.5;
const knuckleLengths = [0.017, 0.0205, 0.021, 0.019];
const toeLengths = [0.039, 0.045, 0.049, 0.046, 0.038];
const toeSegments = [0.32, 0.32, 0.21, 0.1, 0.05];
const {smoothstep, lerp} = MathUtils;

// 棕褐色背毛经两肋逐渐过渡到浅色的胸腹和颊毛。
const brownCoat = {back: 0x805436, flank: 0x996c46, chest: 0xb48e66, belly: 0xd2b795, limb: 0x90613e, cuff: 0x664632};

function primate(parent, mat, {back, flank, chest, belly}) {
    const body = new Patch(109, Surface.pelt, 19);
    coat(
        body,
        [
            [-0.294, -0.034, 0.03, 0.041],
            [-0.264, -0.023, 0.081, 0.076],
            [-0.213, -0.018, 0.083, 0.077],
            [-0.156, -0.007, 0.073, 0.075],
            [-0.087, 0.006, 0.091, 0.088],
            [-0.034, 0.003, 0.107, 0.091],
            [0.003, -0.004, 0.109, 0.085],
            [0.039, 0.015, 0.067, 0.067],
            [0.073, 0.046, 0.052, 0.049],
        ],
        (p, c) => {
            const front = c + 0.085 * sin(p.y * 32) + 0.046 * sin(p.x * 94);
            return front > 0.74 ? belly : front > 0.46 ? chest : front > 0.11 ? flank : back;
        },
        28,
        21400
    );
    const trunk = body.mesh(mat);
    parent.add(trunk);
    const head = new Patch(828, Surface.pelt, 19);
    coat(
        head,
        [
            [-0.067, 0.026, 0.019, 0.031],
            [-0.052, 0.019, 0.047, 0.05],
            [-0.027, 0.007, 0.067, 0.068],
            [0.001, -0.002, 0.071, 0.073],
            [0.027, -0.007, 0.069, 0.076],
            [0.052, -0.013, 0.058, 0.065],
            [0.069, -0.018, 0.033, 0.043],
            [0.077, -0.026, 0.004, 0.005],
        ],
        (p, c) => {
            if (p.y > 0.036 - 0.28 * abs(p.x) || c < -0.25) return back;
            if (c > 0.67) return 0x705244;
            return c > 0.37 || p.y < -0.032 ? chest : flank;
        },
        32,
        34500
    );
    // 眉弓、鼻梁、上唇和下颌用一条连续侧面轮廓，眼窝后退到眉弓下方。
    coat(head, [
        [-0.067, 0.061, 0.001, 0.001],
        [-0.064, 0.066, 0.018, 0.022],
        [-0.058, 0.069, 0.027, 0.032],
        [-0.046, 0.075, 0.035, 0.037],
        [-0.033, 0.074, 0.036, 0.04],
        [-0.018, 0.066, 0.037, 0.037],
        [-0.006, 0.048, 0.047, 0.041],
        [0.01, 0.043, 0.047, 0.038],
        [0.024, 0.044, 0.047, 0.042],
        [0.036, 0.038, 0.042, 0.034],
        [0.047, 0.028, 0.019, 0.021],
    ], (p, c) => {
        if (p.y > 0.021) return 0x65503f;
        if (p.y > -0.011 && abs(p.x) > 0.009) return 0x63483c;
        return c > 0.52 ? 0x956d5c : 0x805e50;
    }, 36, 0);
    head.oval(v(0, -0.021, 0.1), 0.012, 0.009, 0.0105, 0x876150, 0, 16);
    for (const s of [-1, 1]) {
        head.oval(v(s * 0.067, 0.001, -0.012), 0.017, 0.024, 0.014, 0x826352, 0, 14, 0, Surface.pelt, -s * 0.31);
        head.oval(v(s * 0.075, 0.002, -0.005), 0.009, 0.016, 0.009, 0x533b32, 0, 12);
        head.tube(
            [v(s * 0.071, -0.014, 0), v(s * 0.082, 0.004, -0.001), v(s * 0.077, 0.019, -0.002), v(s * 0.065, 0.017, 0.003)],
            [0.001, 0.0024, 0.003, 0.001], 0x906c57, 6, 12
        );
        head.oval(v(s * 0.021, 0.008, 0.075), 0.011, 0.0062, 0.006, 0x332419, 0, 16, 0, Surface.eye);
        head.oval(v(s * 0.02, 0.008, 0.08), 0.004, 0.0041, 0.0015, 0x110f0e, 0, 12, 0, Surface.eye);
        head.oval(v(s * 0.02 - 0.002, 0.01, 0.0813), 0.001, 0.0008, 0.0006, 0xbeb8ac, 0, 6, 0, Surface.eye);
        for (const lid of [-1, 1]) {
            head.tube(
                [v(s * 0.011, 0.007, 0.079), v(s * 0.021, 0.008 + lid * 0.006, 0.078), v(s * 0.033, 0.009, 0.069)],
                [0.001, 0.0021, 0.0013], lid > 0 ? 0x493126 : 0x805c4a, 6, 9
            );
        }
        // 浅色颊毛从眼角往下颌和耳后散开，打破面部与短毛之间整齐的边缘。
        for (let i = 0; i < 480; i++) {
            const t = head.rand();
            const y = 0.023 - t * 0.065;
            const x = 0.036 + 0.012 * head.rand() - 0.01 * t ** 3;
            const z = 0.044 + 0.008 * head.rand() + 0.012 * t;
            const n = v(s * 0.66, -t * 0.43, 0.74).normalize();
            const tone = 0.61 + 0.4 * head.rand();
            const len = 0.007 + head.rand() * 0.014;
            const tuft = (p) => head.solid.vertex(p, n, x, t, belly, tone, 0, 0, Surface.pelt);
            const a = tuft(v(s * x, y, z));
            const b = tuft(v(s * x, y + 0.0014, z));
            const c = tuft(v(s * (x + len), y - len * (0.55 * t + head.rand() * 0.65), z - head.rand() * 0.009));
            head.solid.indices.push(a, b, c);
        }
        head.oval(v(s * 0.006, -0.022, 0.106), 0.0075, 0.0056, 0.005, 0x765346, 0, 12);
        head.oval(v(s * 0.0055, -0.023, 0.11), 0.0028, 0.002, 0.0014, 0x2c201c, 0, 10, 0, Surface.pelt, -s * 0.44);
    }
    head.tube(
        [v(-0.029, -0.047, 0.095), v(-0.018, -0.045, 0.107), v(0, -0.044, 0.113), v(0.018, -0.045, 0.107), v(0.029, -0.047, 0.095)],
        [0.0005, 0.0012, 0.0014, 0.0012, 0.0005], 0x402e28, 6, 14
    );
    const face = head.mesh(mat);
    face.position.set(0, 0.072, 0.073);
    parent.add(face);
    return {trunk, face};
}

// 毛根只在建模时取样一次，用所在三角形的重心坐标跟随皮肤，屈肘和弯膝时不会滑动。
function movingFur(patch, strands) {
    const {solid, rand} = patch;
    const tufts = [];
    const root = v(), n = v();
    for (const {start, ring, hinge, joints, counts, shade} of strands) {
        if (!counts) continue;
        for (const [i, count] of counts.entries()) {
            for (let j = 0; j < count; j++) {
                const column = Math.floor(rand() * (ring.length - 1));
                const corner = start + i * ring.length + column;
                const x = rand(), y = rand();
                const reverse = x + y > 1;
                const a = reverse ? corner + ring.length + 1 : corner;
                const b = reverse ? a - 1 : a + 1;
                const c = reverse ? a - ring.length : a + ring.length;
                const t = (i + y) / (joints.length - 1);
                const length = (0.011 + 0.014 * rand()) * (hinge ? 1 - 0.55 * smoothstep(t, 0.28, 0.72) : 0.45);
                const tone = 0.68 + 0.53 * rand();
                const color = shade(t);
                const k = solid.xyz.length / 3;
                for (let m = 0; m < 3; m++) {
                    solid.vertex(root, n, (column + x) / (ring.length - 1), t, color, tone + (m === 2 ? 0.13 : 0), 0, 0, Surface.pelt);
                }
                solid.indices.push(k, k + 1, k + 2);
                tufts.push({
                    a: 3 * a, b: 3 * b, c: 3 * c, k: 3 * k,
                    u: reverse ? 1 - x : x, v: reverse ? 1 - y : y,
                    length: reverse ? -length : length,
                    width: 0.00055 + rand() * 0.0008,
                    lift: length * (0.2 + 0.28 * rand()),
                    drift: length * (rand() - 0.5) * 0.48,
                });
            }
        }
    }
    return (position, normal) => {
        for (const {a, b, c, k, u, v, length, width, lift, drift} of tufts) {
            // 毛根沿三角形插值，毛尖顺截面的切线生长。批量更新时直接读写连续的浮点数组。
            const dx = position[c] - position[a], dy = position[c + 1] - position[a + 1], dz = position[c + 2] - position[a + 2];
            const x = position[a] + (position[b] - position[a]) * u + dx * v;
            const y = position[a + 1] + (position[b + 1] - position[a + 1]) * u + dy * v;
            const z = position[a + 2] + (position[b + 2] - position[a + 2]) * u + dz * v;
            const w = 1 - u - v;
            let nx = normal[a] * w + normal[b] * u + normal[c] * v;
            let ny = normal[a + 1] * w + normal[b + 1] * u + normal[c + 1] * v;
            let nz = normal[a + 2] * w + normal[b + 2] * u + normal[c + 2] * v;
            const scale = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
            nx *= scale;
            ny *= scale;
            nz *= scale;
            const dot = dx * nx + dy * ny + dz * nz;
            let tx = dx - nx * dot, ty = dy - ny * dot, tz = dz - nz * dot;
            const stretch = 1 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1);
            tx *= stretch;
            ty *= stretch;
            tz *= stretch;
            const sx = ny * tz - nz * ty, sy = nz * tx - nx * tz, sz = nx * ty - ny * tx;
            normal[k] = normal[k + 3] = normal[k + 6] = nx;
            normal[k + 1] = normal[k + 4] = normal[k + 7] = ny;
            normal[k + 2] = normal[k + 5] = normal[k + 8] = nz;
            position[k] = x - sx * width;
            position[k + 1] = y - sy * width;
            position[k + 2] = z - sz * width;
            position[k + 3] = x + sx * width;
            position[k + 4] = y + sy * width;
            position[k + 5] = z + sz * width;
            position[k + 6] = x + tx * length + nx * lift + sx * drift;
            position[k + 7] = y + ty * length + ny * lift + sy * drift;
            position[k + 8] = z + tz * length + nz * lift + sz * drift;
        }
    };
}

// 四肢和长尾共用一个动态网格。按关节位置重排每圈截面，肘、膝弯曲时保留连贯的轮廓。
function skeleton(parent, mat, {back, limb, cuff}) {
    let patch = new Patch(192, Surface.pelt, 19);
    const strands = [];
    function strand(radii, shade, sides = 8, {hinge, counts, reference} = {}) {
        const start = patch.solid.xyz.length / 3;
        const joints = radii.map(() => v());
        const ring = Array.from({length: sides + 1}, (_, i) => [cos((i * tau) / sides), sin((i * tau) / sides)]);
        for (let i = 0; i < radii.length; i++) {
            const t = i / (radii.length - 1);
            for (let j = 0; j <= sides; j++) {
                const tone = hinge && t < 0.74 ? 0.84 + 0.23 * patch.rand() : 0.96;
                const k = patch.solid.vertex(joints[i], v(0, 1, 0), j / sides, t, shade(t), tone, 0, 0, Surface.pelt);
                if (i && j) patch.solid.quad(k - sides - 2, k - sides - 1, k - 1, k);
            }
        }
        if (Array.isArray(radii.at(-1))) {
            const front = start + (joints.length - 1) * (sides + 1);
            for (let i = 1; i < sides - 1; i++) patch.solid.indices.push(front, front + i, front + i + 1);
        }
        strands.push({joints, start, ring, radii, hinge, counts, shade, reference});
        return joints;
    }
    const fur = (t) => (t < 0.38 ? back : t < 0.59 ? limb : t < 0.75 ? cuff : 0x54433b);
    // 各段按表面积分配毛束，止于腕踝，掌面和指趾留空。
    const armCoat = {hinge: 5, reference: v(0, 0, 1), counts: [58, 72, 195, 338, 60, 58, 260, 138]};
    const legCoat = {hinge: 4, reference: v(1, 0, 0), counts: [115, 159, 129, 29, 29, 105, 94, 69, 17]};
    function forelimb() {
        // 肩根两圈嵌进胸廓，肩关节向上滑动时上臂仍与躯干相连。
        const chain = strand([
            0.018, 0.041, 0.045, 0.04, 0.03, 0.026, 0.03, 0.026, 0.019, 0.023, 0.027, 0.021, 0.006,
        ], fur, 12, armCoat);
        return {root: chain[0], deltoid: chain[1], arm: chain.slice(2)};
    }
    const pair = [-1, 1].map((side) => ({
        side,
        grip: {across: v(), along: v(), normal: v()},
        ...forelimb(),
        fingers: knuckleLengths.map(() => strand([0.008, 0.0076, 0.007, 0.0066, 0.0058, 0.0038], () => 0x482920, 5)),
        thumb: strand([0.011, 0.0105, 0.009, 0.004], () => 0x593525, 5),
        toes: toeLengths.map((_, j) => strand(
            j ? [0.0065, 0.0059, 0.0051, 0.0053, 0.0044, 0] : [0.011, 0.009, 0.007, 0.0067, 0.005, 0],
            (t) => t < 0.6 ? 0x514038 : 0x675049, 7
        )),
        leg: strand([
            0.034, 0.047, 0.042, 0.031, 0.028,
            0.027, 0.031, 0.023, 0.017, 0.016,
            [0.016, 0.014], [0.025, 0.011], [0.019, 0.005],
        ], fur, 12, legCoat),
    }));
    const tail = strand(
        Array.from({length: 24}, (_, i) => 0.022 - 0.011 * (i / 23) ** 2 - (i === 23 ? 0.009 : 0)),
        (t) => (t < 0.21 ? back : t < 0.53 ? limb : t < 0.84 ? cuff : 0x493f36),
        8, {reference: v(1, 0, 0), counts: Array.from({length: 23}, (_, i) => 31 - i)}
    );
    const groom = movingFur(patch, strands);
    const mesh = patch.mesh(mat, DynamicDrawUsage);
    // 关节更新只改网格上的坐标和法线，释放生成截面、毛束时使用的双精度草稿。
    patch = null;
    parent.add(mesh);
    const {position, normal} = mesh.geometry.attributes;
    mesh.geometry.boundingSphere = new Sphere(v(0, -0.14, 0), 1.21);
    const axis = v(),
        tangent = v(),
        u = v(),
        w = v(),
        n = v();
    const lateral = v();
    function update(hips) {
        lateral.set(1, 0, 0).applyQuaternion(hips);
        for (const {joints, start, ring, radii, hinge, reference} of strands) {
            let k = start;
            if (hinge) tangent.subVectors(joints[hinge + 1], joints[hinge - 1]).normalize();
            for (let i = 0; i < joints.length; i++) {
                const p = joints[i];
                axis.subVectors(joints[i + 1] || p, joints[i - 1] || p).normalize();
                // 屈肘和弯膝时让相邻两圈逐渐转向关节切线，避免外侧形成尖角。
                if (hinge && abs(i - hinge) === 1) axis.lerp(tangent, 0.45).normalize();
                if (!i) {
                    // 有毛的截面随躯干转动，避免摆臂时切换基准轴导致整圈毛束跳动。
                    if (reference) u.copy(reference).applyQuaternion(hips);
                    else u.set(abs(axis.x) > 0.86 ? 0 : 1, abs(axis.x) > 0.86 ? 1 : 0, 0);
                }
                // 脚掌沿左右方向展宽，脚背到脚底保持较薄的椭圆截面。
                const sole = Array.isArray(radii[i]);
                if (sole) u.copy(lateral);
                w.crossVectors(axis, u).normalize();
                u.crossVectors(w, axis);
                for (const [a, b] of ring) {
                    if (sole) {
                        const [width, height] = radii[i];
                        n.copy(u).multiplyScalar(a * height).addScaledVector(w, b * width).normalize();
                        normal.setXYZ(k, n.x, n.y, n.z);
                        n.copy(p).addScaledVector(u, a * width).addScaledVector(w, b * height);
                    } else {
                        n.copy(u).multiplyScalar(a).addScaledVector(w, b);
                        normal.setXYZ(k, n.x, n.y, n.z);
                        n.multiplyScalar(radii[i]).add(p);
                    }
                    position.setXYZ(k, n.x, n.y, n.z);
                    k++;
                }
            }
        }
        groom(position.array, normal.array);
        position.needsUpdate = normal.needsUpdate = true;
    }
    return {pair, tail, update};
}

// 手腕跟随树枝，由肩腕反求肘部。后腿悬空，由髋部带动膝盖，小腿和脚尖稍后才甩过最低点。
function bendArm(arm, side) {
    const axis = v().subVectors(arm[6], arm[0]);
    const depth = 0.5 * Math.sqrt(Math.max(0, armLength ** 2 - axis.lengthSq()));
    const pole = v(1.23 * side, -0.15, -0.91).projectOnPlane(axis).normalize();
    const elbow = arm[3].lerpVectors(arm[0], arm[6], 0.5).addScaledVector(pole, depth);
    arm[1].lerpVectors(arm[0], elbow, 0.31);
    arm[2].lerpVectors(arm[0], elbow, 0.89);
    arm[4].lerpVectors(elbow, arm[6], 0.11);
    arm[5].lerpVectors(elbow, arm[6], 0.64);
}

function swingLeg(leg, toes, side, hips, thigh, shin, toe) {
    const hip = leg[0].set(0.052 * side, -0.22, -0.02);
    const knee = leg[4].set(0.043 * side, -0.161 * cos(thigh), 0.161 * sin(thigh)).add(hip);
    const ankle = leg[9].set(0.012 * side, -0.166 * cos(shin), 0.166 * sin(shin)).add(knee);
    // 膝盖两侧收窄，小腿肚在膝下稍微隆起，再收向脚踝。
    leg[1].lerpVectors(hip, knee, 0.26);
    leg[2].lerpVectors(hip, knee, 0.56);
    leg[3].lerpVectors(hip, knee, 0.92).lerp(ankle, 0.012);
    leg[5].lerpVectors(ankle, knee, 0.92).lerp(hip, 0.012);
    leg[6].lerpVectors(knee, ankle, 0.37);
    leg[7].lerpVectors(knee, ankle, 0.66);
    leg[8].lerpVectors(knee, ankle, 0.93);
    leg[10].set(0, -0.014 * sin(toe), 0.014 * cos(toe)).add(ankle);
    leg[11].set(0.004 * side, -0.059 * sin(toe), 0.059 * cos(toe)).add(ankle);
    leg[12].set(0.005 * side, -0.066 * sin(toe), 0.066 * cos(toe)).add(ankle);
    // 拇趾从足内侧伸出，向其余四趾对握。其余趾根埋入前掌，末节向足底卷曲。
    for (let j = 0; j < toes.length; j++) {
        const digit = toes[j];
        digit[0].copy(leg[11]);
        if (!j) digit[0].lerp(leg[10], 0.46);
        digit[0].x += side * (j ? (j - 2.5) * 0.011 : -0.012);
        for (let k = 1; k < digit.length; k++) {
            const length = toeLengths[j] * toeSegments[k - 1];
            const spread = side * (j ? (j - 2.5) * 0.072 : -1.47 + 0.46 * k);
            const angle = toe + (j ? 0.14 + 0.34 * (k - 1) + 0.04 * j : 0.24 + 0.17 * k);
            const reach = length * cos(spread);
            digit[k].set(length * sin(spread), -reach * sin(angle), reach * cos(angle)).add(digit[k - 1]);
        }
        for (const p of digit) p.applyQuaternion(hips);
    }
    for (const p of leg) p.applyQuaternion(hips);
}

// 先侧身避开林道，再顺着朝林内抬升的长枝换手。加速后借每次摆动继续前行。
function stride(t, last) {
    const step = Math.max(0, t - windUp);
    const pace = step < acceleration ? (step * step) / (2 * acceleration) : step - acceleration * 0.5;
    const rhythm = 0.103 * sin(pace * 1.13) + 0.036 * sin(pace * 1.84);
    const left = Math.max(0, last - pace - rhythm * smoothstep(last - pace, 0, 1.7));
    const progress = left < 0.62 ? left * (1 - (1 - left / 0.62) ** 2) : left;
    const i = Math.min(last - 1, Math.floor(progress));
    return {progress, i, f: progress - i};
}

// 以两个握点之间的中点交接，前后两段在换手处共享切线。
function followBranch(target, a, support, b, u) {
    return target
        .copy(support)
        .multiplyScalar(0.5 + u * (1 - u))
        .addScaledVector(a, 0.5 * (1 - u) ** 2)
        .addScaledVector(b, 0.5 * u * u);
}

// 对最近一小段抓握力应用阻尼振子的脉冲响应。按动画时间取样，暂停、掉帧和滚回林间时不依赖前一帧。
const response = Array.from({length: 28}, (_, k) => {
    const lag = (k + 0.5) / 32;
    return {lag, gain: Math.exp(-6.2 * lag) * sin(15.4 * lag)};
});
const total = response.reduce((sum, {gain}) => sum + gain, 0);
for (const item of response) item.gain /= total;

function loadBranch({weight, deform, dir}, t, speed, last) {
    weight.fill(0);
    let sway = 0;
    for (const {lag, gain} of response) {
        const at = t - lag * speed;
        const {i, f} = stride(at, last);
        const sign = dir * ((last - i) % 2 ? -1 : 1);
        const start = 1 - smoothstep(f, 0, 0.29);
        const end = smoothstep(f, 0.71, 1);
        const grip = 1 - smoothstep(at, last + releaseAt - 0.13, last + releaseAt);
        const pull = gain * grip * (1 - 0.15 * cos(f * tau) * smoothstep(at, 0.33, 1.21));
        const share = pull / (1 + start + end);
        weight[i] += start * share;
        weight[i + 1] += pull - (start + end) * share;
        weight[i + 2] += end * share;
        sway += sign * (0.085 * sin(PI * f) ** 2 + 0.036 * (1 - start - end)) * pull;
    }
    deform(sway);
}

function swing(scene, mat, branch, {size, speed, offset, near, leap}, fled) {
    const body = new Group();
    body.scale.setScalar(size);
    scene.add(body);
    const {trunk, face} = primate(body, mat, brownCoat);
    const {pair, tail, update} = skeleton(body, mat, brownCoat);
    const {holds, dir} = branch;
    const inverse = new Quaternion();
    const up = v(),
        top = v(),
        across = v(),
        sideways = v(),
        span = v();
    const last = holds.length - 2;
    const notice = encounter(near, fled);
    let loadedAt;
    return (time, z) => {
        branch.show(z);
        const elapsed = scene.visible ? notice(time, z) : -1;
        const move = Math.max(0, (elapsed - offset * 0.015) * speed);
        const launch = (move - last - releaseAt) / speed;
        const flight = Math.max(0, launch);
        // 前爪到达叶丛后的落脚枝时结束下落。
        body.visible = scene.visible && z < branch.limit && z > holds[2].position.z - 6 && flight < 0.62;
        if (!body.visible) {
            if (loadedAt !== undefined) {
                branch.weight.fill(0);
                branch.deform(0);
                loadedAt = undefined;
            }
            return false;
        }
        const idle = time * 1.83 + offset;
        if (loadedAt !== move) {
            loadBranch(branch, move, speed, last);
            loadedAt = move;
        }
        const {progress, i, f} = stride(move, last);
        // 从后手松开到前手扣紧，空手先下探再前伸。两掌短暂同时握住树枝。
        const shift = smoothstep(f, 0.09, 0.97);
        const reach = sin(PI * f) ** 2;
        const a = holds[i],
            support = holds[i + 1],
            b = holds[i + 2];
        // 起手时面向小路，靠树干一侧的手先承重。树枝长度不影响左右顺序。
        const sign = dir * ((last - i) % 2 ? -1 : 1);
        const advance = f - 0.032 * sin(f * tau);
        followBranch(body.position, a.position, support.position, b.position, advance);
        const rest = 1 - smoothstep(move, 0.12, 1.38);
        const gather = smoothstep(move, 0, 0.43) * (1 - smoothstep(move, 0.43, 1.08));
        const prepare = smoothstep(launch, -0.31, 0);
        const dive = smoothstep(flight, 0, 0.39);
        const land = smoothstep(flight, 0.3, 0.62);
        // 每次换手走半个周期，左右重心交替。纵向的俯仰和收腿则每摆一次重复。
        const phase = PI * (last - progress);
        const beat = 2 * phase;
        const drive = (1 - rest) * (1 - prepare);
        const travel = -dir * (1 - rest * 0.46);
        const sway = 0.044 * rest * sin(idle) - 0.035 * drive * sin(phase);
        followBranch(across, a.tangent, support.tangent, b.tangent, advance).normalize();
        // 肩膀在胸口后方，换手时让重心提前越过两掌的中点，上坡时再向较高的一侧挪。
        const lead = size * ((0.285 * across.y - 0.033) * (1 - rest) + 0.036 * gather);
        body.position.x += across.x * lead;
        body.position.z += across.z * lead;
        // 最后一摆先向较低的枝丛探身，再松手。离枝时保留水平方向的速度。
        const spring = MathUtils.clamp(launch + 0.092, 0, 0.092) ** 2 / 0.184;
        body.position.addScaledVector(leap, spring);
        const yaw = Math.atan2(-dir * across.z, dir * across.x);
        body.position.x += sin(yaw) * sway;
        body.position.z += cos(yaw) * sway;
        const lean = 0.135 * drive * sin(beat + 0.42) + sway - 0.16 * gather - 0.18 * prepare;
        // 在上扬的枝段先抬起将要落手的一侧肩膀，接住后再把重心移过去。
        const slope = (support.position.y - lerp(a.position.y, b.position.y, advance)) / size;
        const roll = 0.222 * Math.tanh(11 * slope) * sign - 0.093 * drive * sin(phase);
        const twist = dir * (0.245 * drive * cos(phase + 0.23) + 0.29 * prepare * cos(phase));
        body.rotation.set(0.06 + lean, yaw + travel * PI * 0.5 + twist, roll + 0.033 * rest * sin(idle), "YXZ");
        // 视线先从小路移向前方的握点，胸肩转动时保持头部稳定，跃下前先看向落脚枝。
        const watch = 1 - smoothstep(move, 0, 0.64);
        const glance = smoothstep(sin(0.67 * idle), 0.53, 0.96);
        const turn = Math.atan2(leap.x, leap.z) - body.rotation.y;
        const aim = Math.atan2(sin(turn), cos(turn));
        face.rotation.set(
            -0.199 + watch * (0.32 + 0.077 * sin(1.72 * idle) - 0.25 * glance) - 0.8 * lean + 0.44 * prepare,
            dir * (0.14 + watch * (1.03 + 0.13 * cos(idle) - 0.57 * glance)) - twist * 0.78 + aim * 0.59 * prepare,
            watch * (0.19 * glance - 0.085 * sin(1.82 * idle)) - 0.69 * roll,
            "YXZ"
        );
        inverse.copy(body.quaternion).invert();
        up.set(0, 1, 0).applyQuaternion(inverse);
        let suspended, other;
        for (const {side, arm, grip} of pair) {
            const {normal, along, across} = grip;
            const shoulder = arm[0].set(side * 0.108, -0.021, -0.024);
            const palm = arm[8];
            const fixed = side === sign;
            const free = fixed ? 0 : reach * smoothstep(reach, 0, 0.39);
            if (fixed) {
                palm.copy(support.position);
                across.copy(support.tangent);
            } else {
                palm.lerpVectors(a.position, b.position, shift);
                across.lerpVectors(a.tangent, b.tangent, shift).normalize();
            }
            palm.sub(body.position)
                .multiplyScalar(1 / size)
                .applyQuaternion(inverse);
            across.applyQuaternion(inverse);
            // 切线始终从树干指向梢头。掌根与同侧肩膀在树枝同一侧，指尖从上面向内勾。
            sideways.crossVectors(across, up).normalize().multiplyScalar(side);
            top.copy(up).projectOnPlane(across).normalize();
            const radius = fixed ? support.radius : lerp(a.radius, b.radius, shift);
            const open = smoothstep(free, 0, 0.31);
            const angle = (1 - free) * MathUtils.clamp(PI * 0.5 - 0.053 / (radius + 0.009), 0.08, 0.36);
            normal.copy(sideways).multiplyScalar(cos(angle)).addScaledVector(top, sin(angle));
            along.copy(top).multiplyScalar(cos(angle)).addScaledVector(sideways, -sin(angle));
            palm.addScaledVector(normal, radius + 0.026)
                .addScaledVector(sideways, 0.023 * open + 0.123 * free)
                .addScaledVector(top, -0.211 * free);
            const wrist = arm[6].copy(palm).addScaledVector(along, -0.054);
            // 单臂悬垂时肩膀沿腕部下方的圆弧移动，树枝挠度和沿枝方向的位移都参与计算。
            span.subVectors(wrist, shoulder);
            const vertical = span.dot(up);
            const horizontalSq = Math.max(0, span.lengthSq() - vertical * vertical);
            const length = armLength - 0.00001;
            const available = Math.sqrt(Math.max(0, length * length - horizontalSq)) - vertical;
            grip.open = open;
            grip.roll = angle;
            grip.radius = radius;
            grip.available = available;
            if (fixed) suspended = available;
            else other = available;
        }
        // 重心连续经过两个握点的中间。空手刚够到前方时由肩胛滑动接住，随后才承担体重。
        const pendulum = Math.sqrt(armLength ** 2 - (0.224 * cos(PI * f)) ** 2);
        // 起摆后先卸去另一只手的负荷，松手时不再由它限制肩膀高度。
        const hanging = 1 - smoothstep(move, windUp, 0.85);
        const hang = 0.5 * (suspended + other - Math.hypot(suspended - other, 0.014));
        const restDrop = hang - 0.019 - 0.008 * sin(idle * 1.16);
        const drop = lerp(lerp(pendulum, suspended, 0.45 * reach), restDrop, hanging) - 0.029 * gather;
        body.position.y -= size * drop;
        if (flight > 0) {
            body.position.addScaledVector(leap, flight);
            body.position.y -= 4.905 * flight ** 2;
            body.rotation.y += aim * dive;
            body.rotation.x += 1.19 * dive - 0.22 * land;
            face.rotation.x -= 0.79 * dive + 0.1 * land;
            face.rotation.y *= 1 - dive;
        }
        // 髋部比肩带稍晚摆过，同时抵消肩部的扭转。腿和尾根都从同一骨盆出发。
        trunk.rotation.set(
            drive * 0.134 * sin(beat - 0.54) - 0.12 * gather + 0.18 * dive - 0.29 * land,
            -0.81 * twist + 0.09 * drive * sin(phase),
            -0.63 * roll + 0.067 * drive * sin(phase - 0.57),
            "YXZ"
        );
        const tuck = gather + prepare * (1 - dive);
        for (const {side, root, deltoid, arm, fingers, thumb, grip, leg, toes} of pair) {
            const {across, normal, along, radius} = grip;
            const extend = smoothstep(flight, 0, 0.28 + side * 0.04);
            const open = Math.max(grip.open, smoothstep(flight, 0, 0.083));
            const wrist = arm[6].addScaledVector(up, drop);
            const palm = arm[8].addScaledVector(up, drop);
            const glide = drop - grip.available;
            const load = side === sign ? smoothstep(reach, 0, 0.19) : 0;
            // 双手交接时保留一点屈肘余量，肩胛随负荷平滑上提，避免肘尖突然弹直。
            const relaxed = 0.5 * (glide + Math.hypot(glide, 0.024));
            arm[0].addScaledVector(up, lerp(relaxed, glide, load) * (1 - extend));
            if (flight > 0) {
                wrist.lerp(v(side * 0.168, 0.25 + 0.029 * side - 0.19 * land, 0.327 + 0.134 * land), extend);
                wrist.x += side * 0.059 * sin(extend * PI);
                normal.lerp(v(side, 0, 0), extend).normalize();
                along
                    .lerp(v(0, 0.71, 0.71), extend)
                    .projectOnPlane(normal)
                    .normalize();
                across.crossVectors(along, normal).multiplyScalar(side);
                grip.roll *= 1 - open;
                palm.copy(wrist).addScaledVector(along, 0.054);
            }
            bendArm(arm, side);
            root.set(side * 0.05, -0.048, -0.009).applyQuaternion(trunk.quaternion);
            deltoid.lerpVectors(root, arm[0], 0.62);
            deltoid.y -= 0.008;
            arm[7].copy(palm).addScaledVector(along, -0.029);
            arm[9].copy(palm).addScaledVector(along, 0.013).addScaledVector(normal, -0.005);
            arm[10].copy(palm).addScaledVector(along, 0.023).addScaledVector(normal, -0.015);
            // 指节长度固定。握粗枝时手指搭在枝顶，松手后逐节舒展，随手腕向下、向前摆过。
            for (let j = 0; j < fingers.length; j++) {
                const finger = fingers[j];
                const length = knuckleLengths[j];
                const curl = length / (radius + 0.009);
                const forward = open * (0.92 + 0.08 * j);
                finger[0]
                    .copy(palm)
                    .addScaledVector(across, (j - 1.5) * 0.013)
                    .addScaledVector(normal, -0.016);
                for (let k = 1; k < finger.length; k++) {
                    const angle = (k - 0.5) * lerp(curl, 0.115, open) - grip.roll * open;
                    finger[k]
                        .copy(finger[k - 1])
                        .addScaledVector(along, length * cos(angle) * cos(forward))
                        .addScaledVector(normal, -length * sin(angle))
                        .addScaledVector(across, -length * cos(angle) * sin(forward));
                }
            }
            thumb[0].copy(arm[7]).addScaledVector(across, 0.013);
            thumb[1].copy(thumb[0]).addScaledVector(across, 0.018).addScaledVector(normal, -0.009);
            thumb[2].copy(thumb[1]).addScaledVector(normal, -0.013).addScaledVector(along, -0.015);
            thumb[3].copy(thumb[2]).addScaledVector(normal, -0.007).addScaledVector(across, -0.003);
            // 落手时屈膝，随后让双腿向后拖，过垂线后顺势向前送。主导腿隔一摆交换。
            const leadLeg = side * cos(phase + 0.36);
            const stretch = rest * smoothstep(side * sin(0.79 * idle), 0.51, 1);
            const thigh = 0.81 + rest * (0.16 * side + 0.12 * sin(idle + side)) - 0.42 * stretch
                + 0.61 * tuck + drive * (0.5 * leadLeg - 0.46 * sin(beat - 0.26));
            const shin = -0.73 + rest * (0.14 * side + 0.12 * sin(idle - 0.7)) + 0.24 * stretch
                - 0.19 * tuck + drive * (0.31 * side * cos(phase - 0.29) - 0.37 * sin(beat - 0.95));
            swingLeg(
                leg, toes, side, trunk.quaternion,
                lerp(thigh, 0.41 + side * 0.28 + 1.01 * land, dive),
                lerp(shin, -0.93 + side * 0.14 + 0.52 * land, dive),
                0.59 - 0.35 * shin + 0.25 * drive * sin(beat - 1.52) + 0.37 * dive - 0.89 * land
            );
        }
        // 尾根随骨盆摆动，波动沿等长尾节向末端传递。起跳后逐节舒展，准备落地时再翘起。
        tail[0].set(0, -0.251, -0.078).applyQuaternion(trunk.quaternion);
        for (let j = 1; j < tail.length; j++) {
            const u = j / (tail.length - 1);
            const trail = smoothstep(flight - 0.21 * u, 0, 0.28);
            const a = 0.78 + 1.19 * sin(u * 2.13) + rest * 0.21 * sin(0.71 * idle - u * 3.6)
                + drive * (0.35 * sin(beat - 4.8 * u) + 0.21 * sin(phase - 2.8 * u));
            const angle = lerp(a, 1.46 - 1.81 * u + 0.63 * land, trail);
            const wave = rest * (0.33 * sin(idle - u * 2.5) + dir * 0.45) + drive * 0.43 * sin(phase - u * 3);
            tail[j]
                .set(sin(wave) * cos(angle), -sin(angle), -cos(wave) * cos(angle))
                .applyQuaternion(trunk.quaternion)
                .multiplyScalar(0.028)
                .add(tail[j - 1]);
        }
        update(trunk.quaternion);
        return elapsed >= 0;
    };
}

// near 是镜头沿林道经过的 Z 坐标。桥前右岸只保留树枝，不承重。
export function monkeys(scene, mat, day, fled) {
    const sites = [
        {
            size: 0.91,
            near: 12.4,
            speed: 2.5,
            offset: 2.79,
            leap: v(0.82, 0.43, -2.41),
        },
        null,
        {
            size: 0.89,
            near: -39.7,
            speed: 2.94,
            offset: 6.08,
            leap: v(1.42, 0.37, -2.19),
        },
    ];
    const troop = sites.map((site, i) => {
        const branch = limb(scene, mat, boughs[i], 889 + i, site?.size);
        return site ? swing(day, mat, branch, site, fled) : (time, z) => branch.show(z);
    });
    return (t, z) => {
        let swinging = false;
        for (const move of troop) {
            if (move(t, z)) swinging = true;
        }
        return swinging;
    };
}
