import {MathUtils, Matrix4, Ray} from "three";
import {v} from "./geometry.js";
import {encounter} from "./math.js";
import {at} from "./ground.js";
import {squirrelTree} from "./canopy.js";

const {sin, cos, PI} = Math;
const {lerp, smoothstep} = MathUtils;
const right = v(),
    out = v(),
    frame = new Matrix4();

// 环向坐标沿树皮展开，爪子绕到背面时仍取同一树干网格的真实交点。
function climbingSurface(site) {
    const {bark, foot, centerline} = squirrelTree(at);
    site.position.copy(foot);
    site.position.y += 0.42;
    site.rotation.y = 1.24;
    site.scale.setScalar(0.68);
    site.updateMatrix();
    const toLocal = site.matrix.clone().invert();
    const centers = centerline.getPoints(38).map((p) => p.applyMatrix4(toLocal));
    const vertices = [];
    for (let i = 0; i < bark.xyz.length; i += 3) {
        vertices.push(v().fromArray(bark.xyz, i).applyMatrix4(toLocal));
    }
    const faces = [];
    for (let i = 0; i < bark.indices.length; i += 3) {
        const a = vertices[bark.indices[i]],
            b = vertices[bark.indices[i + 1]],
            c = vertices[bark.indices[i + 2]];
        const lo = Math.min(a.y, b.y, c.y),
            hi = Math.max(a.y, b.y, c.y);
        if (lo <= 3.6 && hi >= 0.28) faces.push({a, b, c, lo, hi});
    }
    const ray = new Ray(),
        hit = v();
    function center(y) {
        let i = 1;
        while (i < centers.length - 1 && centers[i].y < y) i++;
        const a = centers[i - 1],
            b = centers[i];
        ray.origin.lerpVectors(a, b, (y - a.y) / (b.y - a.y));
    }
    function radiusAt(y) {
        let radius = 0;
        for (const {a, b, c, lo, hi} of faces) {
            if (y < lo || y > hi) continue;
            if (ray.intersectTriangle(a, b, c, false, hit)) radius = Math.max(radius, ray.origin.distanceTo(hit));
        }
        return radius;
    }
    function point(x, y, target) {
        center(y);
        const phase = x / 0.607;
        ray.direction.set(sin(phase), 0, cos(phase));
        return ray.at(radiusAt(y), target);
    }
    const normal = v(),
        along = v(),
        across = v(),
        edge = v(),
        basis = new Matrix4();
    // 身体用整个腹部的坡度，爪子用掌心附近的坡度，越过树瘤时身体不会跟着每条棱抖动。
    function place(node, x, y, angle, clearance, radius) {
        point(x + radius, y, across).sub(point(x - radius, y, edge));
        point(x, y + radius, along)
            .sub(point(x, y - radius, edge))
            .normalize();
        normal.crossVectors(across, along).normalize();
        across.crossVectors(along, normal);
        node.quaternion.setFromRotationMatrix(basis.makeBasis(across, along, normal));
        node.rotateZ(angle);
        point(x, y, node.position).addScaledVector(normal, clearance);
    }
    function separation(p) {
        center(p.y);
        ray.direction.subVectors(p, ray.origin);
        const distance = ray.direction.length();
        ray.direction.normalize();
        return distance - radiusAt(p.y);
    }
    function clear(p, gap) {
        const depth = gap - separation(p);
        if (depth > 0) p.addScaledVector(ray.direction, depth);
    }
    return {place, separation, clear};
}

// 每个落脚点依次记录时间、树皮上的弧长、高度和身体转角。起步和转弯稍慢，直段连续加速。
const steps = [
    [0.17, 0.014, 0.958, -0.072],
    [0.312, 0.031, 1.059, -0.111],
    [0.443, 0.046, 1.165, -0.127],
    [0.563, 0.062, 1.272, -0.149],
    [0.68, 0.088, 1.374, -0.233],
    [0.791, 0.134, 1.474, -0.361],
    [0.899, 0.192, 1.562, -0.517],
    [1.012, 0.263, 1.637, -0.691],
    [1.134, 0.349, 1.703, -0.829],
    [1.267, 0.443, 1.762, -0.933],
    [1.392, 0.538, 1.823, -1],
    [1.509, 0.63, 1.888, -1.025],
    [1.619, 0.712, 1.957, -0.949],
    [1.723, 0.791, 2.029, -0.876],
    [1.823, 0.871, 2.101, -0.847],
    [1.921, 0.963, 2.17, -0.941],
    [2.024, 1.059, 2.227, -1.034],
    [2.131, 1.156, 2.283, -1.061],
    [2.245, 1.252, 2.34, -1.017],
    [2.36, 1.338, 2.398, -0.94],
    [2.484, 1.419, 2.466, -0.874],
    [2.617, 1.495, 2.542, -0.801],
    [2.766, 1.563, 2.625, -0.71],
];

// 落脚时爪子停在树皮上，重心沿相邻两步的共同切线通过，只有起步和到达树背才减速至静止。
function stride(index, phase, axis) {
    const a = steps[index - 1],
        b = steps[index];
    const dt = b[0] - a[0];
    const before = steps[index - 2],
        after = steps[index + 1];
    const start = before ? ((b[axis] - before[axis]) * dt) / (b[0] - before[0]) : 0;
    const end = after ? ((after[axis] - a[axis]) * dt) / (after[0] - a[0]) : 0;
    const u = phase - 0.019 * sin(2 * PI * phase);
    return lerp(a[axis], b[axis], u * u * (3 - 2 * u)) + u * (1 - u) * lerp(start, -end, u);
}

function grip([, x, y, a], side, front, index) {
    const lead = side * (index % 2 ? 1 : -1);
    const across = side * (front ? 0.059 : 0.051);
    const along = front ? 0.088 + lead * 0.008 : -0.049 - lead * 0.009;
    const turn = front ? 0.21 : 0.25;
    return v(x + across * cos(a) - along * sin(a), y + across * sin(a) + along * cos(a), a - side * turn);
}

function segment({mesh, length}, from, to, direction, body) {
    mesh.position.copy(from);
    direction.subVectors(to, from);
    mesh.scale.y = direction.length() / length;
    direction.normalize();
    right.set(1, 0, 0).applyQuaternion(body.quaternion);
    out.crossVectors(right, direction).normalize();
    right.crossVectors(direction, out);
    mesh.quaternion.setFromRotationMatrix(frame.makeBasis(right, direction, out));
}

// 肩肘向后收，髋膝向前折。关节在躯干两侧沿前进方向屈伸，避免蹬树时向两侧摊开。
function jointMotion({side, front, upper, lower, paw, heel, touch}, {place, separation, clear}, body) {
    const contacts = steps.map((step, index) => grip(step, side, front, index));
    const root = v(side * (front ? 0.031 : 0.034), front ? 0.066 : -0.064, front ? -0.006 : 0.01);
    const outward = v(),
        foot = v(),
        shoulder = v(),
        joint = v(),
        pole = v(),
        axis = v(),
        wrist = v();
    const offset = upper.length ** 2 - lower.length ** 2;
    let lastGrip = -1;
    return (index, phase) => {
        const leading = (index % 2 ? 1 : -1) * side > 0;
        const start = front ? (leading ? 0 : 0.042) : leading ? 0.51 : 0.445;
        const u = smoothstep(phase, start, start + (front ? 0.39 : 0.441));
        if (lastGrip !== index + u) {
            const lift = sin(PI * u);
            foot.lerpVectors(contacts[index - 1], contacts[index], u);
            place(paw, foot.x + side * 0.004 * lift, foot.y, foot.z, 0.009, 0.026);
            // 掌垫与各趾尖一起取样，接触期间锁住爪子，躯干继续前移。
            let contact = -Infinity;
            for (const tip of touch) {
                foot.copy(tip).applyQuaternion(paw.quaternion).add(paw.position);
                contact = Math.max(contact, -separation(foot));
            }
            outward.set(0, 0, 1).applyQuaternion(paw.quaternion);
            paw.position.addScaledVector(outward, contact + 0.0006 + (front ? 0.021 : 0.025) * lift);
            wrist.set(0, -heel, 0.014).applyQuaternion(paw.quaternion).add(paw.position);
            clear(wrist, 0.021);
            lastGrip = index + u;
        }
        shoulder.copy(root).applyMatrix4(body.matrix);
        let distance = axis.subVectors(wrist, shoulder).length();
        axis.normalize();
        // 前爪探出时肩胛随之滑动，给肘关节保留弯曲余量。
        if (front) {
            const glide = MathUtils.clamp(distance - 0.94 * (upper.length + lower.length), 0, 0.032);
            shoulder.addScaledVector(axis, glide);
            distance -= glide;
        }
        pole.set(side * (front ? 0.12 : 0.18), front ? -1 : 1, 0.12).applyQuaternion(body.quaternion);
        pole.projectOnPlane(axis).normalize();
        const along = 0.5 * (distance + offset / distance);
        const bend = Math.sqrt(Math.max(0.00006, upper.length ** 2 - along * along));
        joint.copy(shoulder).addScaledVector(axis, along).addScaledVector(pole, bend);
        clear(joint, front ? 0.024 : 0.03);
        segment(upper, shoulder, joint, axis, body);
        segment(lower, joint, wrist, axis, body);
    };
}

// 察觉脚步后先抬头看向路面，爬行时鼻尖随前爪转向树背。
function look(head, time, t, roll, moving, push, breath) {
    const rest = 1 - smoothstep(t, 0.075, 0.28);
    const sniff = sin(13 * time) * (0.5 + 0.5 * sin(time * 2.6)) ** 5;
    const listen = lerp(sin(time * 2.14) * 0.25, 0.86, smoothstep(t, 0, 0.084));
    const yaw = -0.16 - rest * (0.87 + 0.12 * sin(time * 2.56) + 0.29 * listen) - 0.26 * sin(roll);
    const pitch = -0.065 + rest * (0.46 + 0.06 * sin(time * 3.16) - 0.15 * listen) - 0.069 * moving + 0.058 * sniff;
    // 头部模型的鼻尖朝 +Z，耳朵朝 +Y。沿树干前进时耳朵朝外，停下来望向小路时耳尖逐渐向上。
    head.rotation.set(PI / 2 + pitch, PI, -yaw, "ZXY");
    head.rotateZ(rest * (1.19 + 0.103 * sin(time * 2.78)) + 0.047 * push);
    head.position.set(
        0.017 * sin(yaw),
        0.128 + 0.018 * cos(yaw) + 0.002 * breath + 0.004 * moving,
        0.011 + 0.021 * sin(pitch)
    );
}

export function climbingMotion(site, body, head, eyes, limbs, tail) {
    const surface = climbingSurface(site);
    const notice = encounter(-50.55, -34);
    const legs = limbs.map((limb) => jointMotion(limb, surface, body));
    return (time, z) => {
        const t = notice(time, z);
        site.visible = z < -34 && z > -59 && t < steps[steps.length - 1][0] + 0.09;
        if (!site.visible) return;
        let index = 1;
        while (index < steps.length - 1 && t >= steps[index][0]) index++;
        const start = steps[index - 1][0],
            end = steps[index][0];
        const phase = MathUtils.clamp((t - start) / (end - start), 0, 1);
        const cycle = index - 1 + phase;
        const running = smoothstep(cycle, 0, 1.1) * (1 - smoothstep(cycle, steps.length - 2.2, steps.length - 1));
        const crouch = smoothstep(t, 0.025, 0.165) * (1 - smoothstep(t, 0.165, 0.31));
        const push = running * sin(cycle * PI * 2 - 0.41);
        const breath = sin(time * 4.74);
        const roll = stride(index, phase, 3);
        const advance = stride(Math.min(index + 1, steps.length - 1), index + 1 < steps.length ? phase : 1, 3);
        surface.place(
            body,
            stride(index, phase, 1),
            stride(index, phase, 2),
            roll + 0.028 * running * sin(PI * cycle),
            0.08 + 0.002 * breath - 0.004 * crouch + running * 0.005 - push * 0.0035,
            0.086
        );
        body.scale.set(
            1.08 - 0.009 * running,
            1.1 + 0.035 * running - 0.039 * push - 0.036 * crouch + 0.006 * breath,
            1.09 + 0.019 * push
        );
        body.updateMatrix();
        for (const solve of legs) solve(index, phase);

        look(head, time, t, lerp(roll, advance, 0.46 * running), running, push, breath);
        const blink = 1 - 0.96 * Math.exp(-((((time % 3.97) - 2.78) * 21) ** 2));
        for (const eye of eyes) eye.scale.y = blink;
        tail(time, roll, running, cycle, crouch);
    };
}
