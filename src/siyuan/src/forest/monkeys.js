import {DynamicDrawUsage, Group, MathUtils, Quaternion, Sphere} from "three";
import {Patch, Surface, v} from "./geometry.js";
import {limb} from "./bough.js";
import {boughs} from "./route.js";
import {coat} from "./coat.js";
import {encounter, tau} from "./math.js";

const {sin, cos, PI, abs} = Math;
const armLength = 0.504;
const windUp = 0.16;
const acceleration = 1.06;
const releaseAt = windUp + acceleration * 0.5;
const knuckleLengths = [0.017, 0.0205, 0.021, 0.019];
const {smoothstep, lerp} = MathUtils;

// 胸腹和脸颊留出浅毛，耳缘、眼眶和口鼻的颜色比额头深。侧脸也能看清突出的短吻部。
function primate(parent, mat, coatColor) {
    const body = new Patch(109, Surface.pelt, 19);
    const dark = 0x392420,
        cheek = 0xe6be87,
        amber = 0xc37839;
    coat(
        body,
        [
            [-0.303, -0.037, 0.029, 0.04],
            [-0.273, -0.023, 0.089, 0.081],
            [-0.213, -0.018, 0.088, 0.084],
            [-0.142, 0.001, 0.083, 0.082],
            [-0.075, 0.014, 0.103, 0.092],
            [-0.013, 0.004, 0.113, 0.087],
            [0.035, 0.023, 0.064, 0.07],
            [0.071, 0.052, 0.045, 0.046],
        ],
        (p, c) => (c > 0.49 + 0.11 * sin(p.y * 32) ? 0xe0aa70 : coatColor),
        20,
        12700
    );
    parent.add(body.mesh(mat));
    const head = new Patch(828, Surface.pelt, 19);
    coat(
        head,
        [
            [-0.079, 0.03, 0.028, 0.042],
            [-0.059, 0.029, 0.074, 0.072],
            [-0.018, 0.021, 0.096, 0.083],
            [0.024, 0.004, 0.094, 0.088],
            [0.066, -0.006, 0.082, 0.076],
            [0.094, -0.007, 0.049, 0.056],
            [0.105, -0.019, 0.004, 0.005],
        ],
        (p, c) => (c > 0.51 && p.y < 0.052 ? dark : c > -0.25 && p.y < 0.037 ? cheek : coatColor),
        23,
        16800
    );
    for (const s of [-1, 1]) {
        head.oval(v(s * 0.089, 0.003, -0.005), 0.033, 0.038, 0.017, amber, 0, 10);
        head.oval(v(s * 0.095, 0.004, 0.008), 0.022, 0.025, 0.009, 0x815044, 0, 8);
        head.oval(v(s * 0.048, 0.009, 0.083), 0.043, 0.042, 0.022, cheek, 0, 12, 0, Surface.pelt, s * 0.22);
        head.oval(v(s * 0.032, 0.009, 0.098), 0.031, 0.024, 0.016, 0x693d27, 0, 11);
        head.oval(v(s * 0.03, 0.012, 0.109), 0.015, 0.015, 0.012, 0x241815, 0, 11, 0, Surface.eye);
        head.oval(v(s * 0.029 - 0.003, 0.017, 0.12), 0.004, 0.004, 0.003, 0xfff5dc, 0, 6, 0, Surface.eye);
        head.oval(v(s * 0.037, 0.038, 0.095), 0.037, 0.011, 0.009, 0xfae1b9, 0, 9, 0, Surface.pelt, -s * 0.15);
    }
    head.oval(v(0, -0.04, 0.096), 0.047, 0.036, 0.044, 0x96614b, 0, 13);
    head.oval(v(0, -0.022, 0.13), 0.024, 0.015, 0.014, dark, 0, 10);
    head.tube(
        [v(-0.025, -0.047, 0.131), v(0, -0.05, 0.139), v(0.025, -0.047, 0.131)],
        [0.0018, 0.0025, 0.0018],
        dark,
        5,
        5
    );
    const face = head.mesh(mat);
    face.position.set(0, 0.071, 0.088);
    parent.add(face);
    return face;
}

// 四肢和长尾共用一个动态网格。按关节位置重排每圈截面，肘、膝弯曲时保留连贯的轮廓。
function skeleton(parent, mat, color) {
    const patch = new Patch(192, Surface.pelt, 19);
    const strands = [];
    function strand(radii, shade, sides = 8) {
        const start = patch.solid.xyz.length / 3;
        const joints = radii.map(() => v());
        const ring = Array.from({length: sides + 1}, (_, i) => [cos((i * tau) / sides), sin((i * tau) / sides)]);
        for (let i = 0; i < radii.length; i++) {
            const t = i / (radii.length - 1);
            for (let j = 0; j <= sides; j++) {
                const k = patch.solid.vertex(joints[i], v(0, 1, 0), j / sides, t, shade(t), 0.96, 0, 0, Surface.pelt);
                if (i && j) patch.solid.quad(k - sides - 2, k - sides - 1, k - 1, k);
            }
        }
        strands.push({joints, start, ring, radii});
        return joints;
    }
    const fur = (t) => (t < 0.43 ? color : t < 0.76 ? 0xb8753c : 0x452a22);
    const pair = [-1, 1].map((side) => ({
        side,
        grip: {across: v(), along: v(), normal: v()},
        arm: strand([0.032, 0.052, 0.042, 0.035, 0.037, 0.032, 0.024, 0.025, 0.027, 0.021, 0.006], fur),
        fingers: knuckleLengths.map(() => strand([0.008, 0.0076, 0.007, 0.0066, 0.0058, 0.0038], () => 0x482920, 5)),
        thumb: strand([0.011, 0.0105, 0.009, 0.004], () => 0x593525, 5),
        leg: strand([0.037, 0.066, 0.058, 0.045, 0.045, 0.033, 0.024, 0.028, 0.023, 0.006], fur),
    }));
    const tail = strand(
        Array.from({length: 24}, (_, i) => 0.026 - 0.012 * (i / 23) ** 2 - (i === 23 ? 0.011 : 0)),
        (t) => (t < 0.39 ? color : t < 0.74 ? 0x9a542b : 0x482a21)
    );
    const mesh = patch.mesh(mat);
    parent.add(mesh);
    const {position, normal} = mesh.geometry.attributes;
    for (const attr of [position, normal]) attr.setUsage(DynamicDrawUsage);
    mesh.geometry.boundingSphere = new Sphere(v(0, -0.14, 0), 1.21);
    const axis = v(),
        u = v(),
        w = v(),
        n = v();
    function update() {
        for (const {joints, start, ring, radii} of strands) {
            let k = start;
            for (let i = 0; i < joints.length; i++) {
                const p = joints[i];
                axis.subVectors(joints[i + 1] || p, joints[i - 1] || p).normalize();
                if (!i) u.set(abs(axis.x) > 0.86 ? 0 : 1, abs(axis.x) > 0.86 ? 1 : 0, 0);
                w.crossVectors(axis, u).normalize();
                u.crossVectors(w, axis);
                for (const [a, b] of ring) {
                    n.copy(u).multiplyScalar(a).addScaledVector(w, b);
                    normal.setXYZ(k, n.x, n.y, n.z);
                    n.multiplyScalar(radii[i]).add(p);
                    position.setXYZ(k, n.x, n.y, n.z);
                    k++;
                }
            }
        }
        position.needsUpdate = normal.needsUpdate = true;
    }
    return {pair, tail, update};
}

// 由肩腕或髋踝的位置反求中间的肘膝，弯曲平面随身体旋转。
function bendJoint(chain, origin, end, length, pole) {
    const axis = end.clone().sub(origin);
    const depth = Math.sqrt(Math.max(0, length * length - axis.lengthSq() * 0.25));
    const hinge = chain[3].lerpVectors(origin, end, 0.5).addScaledVector(pole.projectOnPlane(axis).normalize(), depth);
    chain[0].copy(origin);
    chain[1].lerpVectors(origin, hinge, 0.31);
    chain[2].lerpVectors(origin, hinge, 0.82);
    chain[4].lerpVectors(hinge, end, 0.21);
    chain[5].lerpVectors(hinge, end, 0.64);
    chain[6].copy(end);
}

// 先侧身避开林道，再顺着朝林内抬升的长枝换手。加速后借每次摆动继续前行。
function stride(t, last) {
    const step = Math.max(0, t - windUp);
    const pace = step < acceleration ? (step * step) / (2 * acceleration) : step - acceleration * 0.5;
    const rhythm = 0.058 * sin(pace * 1.13) + 0.022 * sin(pace * 1.84);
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

function swing(scene, mat, branch, {size, color, speed, offset, near, leap}) {
    const body = new Group();
    body.scale.setScalar(size);
    scene.add(body);
    const face = primate(body, mat, color);
    const {pair, tail, update} = skeleton(body, mat, color);
    const {holds, dir} = branch;
    const inverse = new Quaternion();
    const up = v(),
        top = v(),
        across = v(),
        sideways = v(),
        span = v();
    const last = holds.length - 2;
    const notice = encounter(near, near + 18);
    let loadedAt;
    return (time, z) => {
        branch.show(z);
        const elapsed = notice(time, z);
        const move = Math.max(0, (elapsed - offset * 0.015) * speed);
        const launch = (move - last - releaseAt) / speed;
        const flight = Math.max(0, launch);
        // 前爪到达叶丛后的落脚枝时结束下落。沿原路小幅回滚时，不会重新出现在梢头。
        body.visible = scene.visible && z < branch.limit && z > holds[2].position.z - 6 && flight < 0.62;
        if (!body.visible) {
            if (loadedAt !== undefined) {
                branch.weight.fill(0);
                branch.deform(0);
                loadedAt = undefined;
            }
            return false;
        }
        const t = time * speed + offset;
        if (loadedAt !== move) {
            loadBranch(branch, move, speed, last);
            loadedAt = move;
        }
        const {progress, i, f} = stride(move, last);
        const shift = smoothstep(f, 0, 1);
        const reach = sin(PI * f) ** 2;
        const a = holds[i],
            support = holds[i + 1],
            b = holds[i + 2];
        // 起手时面向小路，靠树干一侧的手先承重。树枝长度不影响左右顺序。
        const sign = dir * ((last - i) % 2 ? -1 : 1);
        const advance = f - 0.011 * sin(f * tau);
        followBranch(body.position, a.position, support.position, b.position, advance);
        const rest = 1 - smoothstep(move, 0, 1.51);
        const travel = -dir * (1 - rest * 0.46);
        const sway = 0.051 * rest * sin(t * 1.32);
        followBranch(across, a.tangent, support.tangent, b.tangent, advance).normalize();
        // 肩膀在胸口后方，换手时让重心提前越过两掌的中点，上坡时再向较高的一侧挪。
        const lead = size * (0.285 * across.y - 0.033) * (1 - rest);
        body.position.x += across.x * lead;
        body.position.z += across.z * lead;
        // 最后一摆先向较低的枝丛探身，再松手。离枝时保留水平方向的速度。
        const spring = MathUtils.clamp(launch + 0.092, 0, 0.092) ** 2 / 0.184;
        body.position.addScaledVector(leap, spring);
        const yaw = Math.atan2(-dir * across.z, dir * across.x);
        body.position.x += sin(yaw) * sway;
        body.position.z += cos(yaw) * sway;
        const lean = 0.079 * sin(progress * tau - 0.19) * (1 - rest) + sway * 1.6;
        // 在上扬的枝段先抬起将要落手的一侧肩膀，接住后再把重心移过去。
        const slope = (support.position.y - lerp(a.position.y, b.position.y, advance)) / size;
        const roll = 0.222 * Math.tanh(11 * slope) * sign;
        const twist = lerp(0.29, 0.157, smoothstep(progress, 0, 1.35)) * sign * cos(PI * f) * (1 - rest);
        body.rotation.set(0.084 + lean, yaw + travel * 1.57 + twist, roll + 0.028 * sin(t * 3), "YXZ");
        face.rotation.set(
            -0.046 + 0.115 * sin(t * 1.72) - 0.54 * lean,
            -0.124 * travel + 0.18 * cos(1.49 * t) + dir * rest * 0.738 - twist * 0.73,
            -0.105 * sin(3.28 * t) - 0.56 * roll,
            "YXZ"
        );
        inverse.copy(body.quaternion).invert();
        up.set(0, 1, 0).applyQuaternion(inverse);
        let drop = Infinity;
        let suspended = 0;
        for (const {side, arm, grip} of pair) {
            const {normal, along, across} = grip;
            const shoulder = arm[0].set(side * 0.108, -0.021, -0.024);
            const palm = arm[8];
            const fixed = side === sign;
            const free = fixed ? 0 : reach;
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
                .addScaledVector(sideways, 0.023 * open + 0.104 * free)
                .addScaledVector(top, -0.161 * free * smoothstep(free, 0, 0.26));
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
            drop = Math.min(drop, available);
        }
        // 重心连续经过两个握点的中间。空手刚够到前方时由肩胛滑动接住，随后才承担体重。
        const pendulum = Math.sqrt(armLength ** 2 - (0.12 * cos(PI * f)) ** 2);
        // 起摆后先卸去另一只手的负荷，松手时不再由它限制肩膀高度。
        const hanging = 1 - smoothstep(move, windUp, 0.62);
        drop = lerp(lerp(pendulum, suspended, 0.51 * reach), drop - 0.015 - 0.004 * sin(t * 3), hanging);
        body.position.y -= size * drop;
        const dive = smoothstep(flight, 0, 0.36);
        const extend = smoothstep(flight, 0, 0.24);
        if (flight > 0) {
            body.position.addScaledVector(leap, flight);
            body.position.y -= 4.905 * flight ** 2;
            const turn = Math.atan2(leap.x, leap.z) - body.rotation.y;
            body.rotation.y += Math.atan2(sin(turn), cos(turn)) * smoothstep(flight, 0, 0.34);
            body.rotation.x += 0.91 * dive;
            face.rotation.x -= 0.53 * dive;
        }
        for (const {side, arm, fingers, thumb, grip, leg} of pair) {
            const {across, normal, along, radius} = grip;
            const open = Math.max(grip.open, smoothstep(flight, 0, 0.083));
            const wrist = arm[6].addScaledVector(up, drop);
            const palm = arm[8].addScaledVector(up, drop);
            const glide = drop - grip.available;
            const load = side === sign ? smoothstep(reach, 0, 0.19) : 0;
            arm[0].addScaledVector(up, (Math.max(0, glide) + load * Math.min(0, glide)) * (1 - extend));
            if (flight > 0) {
                wrist.lerp(v(side * 0.168, 0.24 + 0.029 * side, 0.338), extend);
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
            bendJoint(arm, arm[0], wrist, armLength * 0.5, v(1.23 * side, -0.15, -0.91));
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
            const kick = 0.5 + 0.5 * side * cos(PI * progress + 0.52 + 1.72 * dive);
            const step = 0.65 * abs(travel) + 0.27;
            const ankle = v(
                side * (0.124 + 0.037 * kick),
                -0.5 + step * (0.131 * kick + 0.03 * sin(t * 2)) + 0.046 * dive,
                step * (0.234 * kick - 0.119) - 0.052 * dive
            );
            bendJoint(leg, v(0.049 * side, -0.22, -0.02), ankle, 0.166, v(side * 0.47, 0.1, 1));
            leg[7].copy(ankle).add(v(0, -0.019, 0.034));
            leg[8].copy(ankle).add(v(0.012 * side, -0.041, 0.078));
            leg[9].copy(ankle).add(v(0.012 * side, -0.069, 0.088));
        }
        // 尾部越靠近末端，跟随摆动的延迟越大。等长小段使尾巴弯曲时不被拉伸。
        tail[0].set(0, -0.251, -0.078);
        for (let j = 1; j < tail.length; j++) {
            const u = j / (tail.length - 1);
            const a = 0.23 + 0.49 * sin(t * 2.75 - u * 3.6) + 3.87 * u * u;
            const twist = 0.42 * sin(t * 1.61 - u * 2.5) + dir * (1 - abs(travel)) * 0.92;
            tail[j]
                .set(sin(twist) * cos(a), -sin(a), -cos(twist) * cos(a))
                .multiplyScalar(0.034)
                .add(tail[j - 1]);
        }
        update();
        return elapsed >= 0;
    };
}

// near 是镜头沿林道经过的 Z 坐标。桥前右岸只保留树枝，不承重。
export function monkeys(scene, mat, day) {
    const sites = [
        {
            size: 0.91,
            color: 0xa65829,
            near: 12.4,
            speed: 3.62,
            offset: 2.79,
            leap: v(0.82, 0.43, -2.28),
        },
        null,
        {
            size: 0.89,
            color: 0x955025,
            near: -39.7,
            speed: 3.73,
            offset: 6.08,
            leap: v(1.42, 0.37, -2.03),
        },
    ];
    const troop = sites.map((site, i) => {
        const branch = limb(scene, mat, boughs[i], 889 + i, site?.size);
        return site ? swing(day, mat, branch, site) : (time, z) => branch.show(z);
    });
    return (t, z) => {
        let swinging = false;
        for (const move of troop) {
            if (move(t, z)) swinging = true;
        }
        return swinging;
    };
}
