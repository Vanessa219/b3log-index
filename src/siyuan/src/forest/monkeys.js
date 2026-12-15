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
    const trunk = body.mesh(mat);
    parent.add(trunk);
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
    return {trunk, face};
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

function shapeLimb(chain) {
    const origin = chain[0], hinge = chain[3], end = chain[6];
    chain[1].lerpVectors(origin, hinge, 0.31);
    chain[2].lerpVectors(origin, hinge, 0.82);
    chain[4].lerpVectors(hinge, end, 0.21);
    chain[5].lerpVectors(hinge, end, 0.64);
}

// 手腕跟随树枝，由肩腕反求肘部。后腿悬空，由髋部带动膝盖，小腿和脚尖稍后才甩过最低点。
function bendArm(arm, side) {
    const axis = v().subVectors(arm[6], arm[0]);
    const depth = 0.5 * Math.sqrt(Math.max(0, armLength ** 2 - axis.lengthSq()));
    const pole = v(1.23 * side, -0.15, -0.91).projectOnPlane(axis).normalize();
    arm[3].lerpVectors(arm[0], arm[6], 0.5).addScaledVector(pole, depth);
    shapeLimb(arm);
}

function swingLeg(leg, side, hips, thigh, shin, toe) {
    const hip = leg[0].set(0.052 * side, -0.22, -0.02);
    const knee = leg[3].set(0.055 * side, -0.157 * cos(thigh), 0.157 * sin(thigh)).add(hip);
    const ankle = leg[6].set(0.02 * side, -0.165 * cos(shin), 0.165 * sin(shin)).add(knee);
    leg[7].set(0, -0.04 * sin(toe), 0.04 * cos(toe)).add(ankle);
    leg[8].set(0.012 * side, -0.087 * sin(toe), 0.087 * cos(toe)).add(ankle);
    leg[9].set(0, -0.031 * sin(toe + 0.58), 0.031 * cos(toe + 0.58)).add(leg[8]);
    shapeLimb(leg);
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

function swing(scene, mat, branch, {size, color, speed, offset, near, leap}) {
    const body = new Group();
    body.scale.setScalar(size);
    scene.add(body);
    const {trunk, face} = primate(body, mat, color);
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
        for (const {side, arm, fingers, thumb, grip, leg} of pair) {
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
            const thigh = 0.95 + rest * (0.16 * side + 0.12 * sin(idle + side)) - 0.42 * stretch
                + 0.61 * tuck + drive * (0.5 * leadLeg - 0.46 * sin(beat - 0.26));
            const shin = -0.82 + rest * (0.14 * side + 0.12 * sin(idle - 0.7)) + 0.24 * stretch
                - 0.19 * tuck + drive * (0.31 * side * cos(phase - 0.29) - 0.37 * sin(beat - 0.95));
            swingLeg(
                leg, side, trunk.quaternion,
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
            const a = 0.38 + 3.47 * u * u + rest * 0.32 * sin(1.66 * idle - u * 3.6)
                + drive * (0.35 * sin(beat - 4.8 * u) + 0.21 * sin(phase - 2.8 * u));
            const angle = lerp(a, 1.46 - 1.81 * u + 0.63 * land, trail);
            const wave = rest * (0.33 * sin(idle - u * 2.5) + dir * 0.45) + drive * 0.43 * sin(phase - u * 3);
            tail[j]
                .set(sin(wave) * cos(angle), -sin(angle), -cos(wave) * cos(angle))
                .applyQuaternion(trunk.quaternion)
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
            speed: 2.5,
            offset: 2.79,
            leap: v(0.82, 0.43, -2.41),
        },
        null,
        {
            size: 0.89,
            color: 0x955025,
            near: -39.7,
            speed: 2.94,
            offset: 6.08,
            leap: v(1.42, 0.37, -2.19),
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
