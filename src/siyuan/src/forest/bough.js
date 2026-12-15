import {DynamicDrawUsage, MathUtils, Quaternion} from "three";
import {Patch, Surface, v} from "./geometry.js";
import {shadowReach} from "./sun.js";

const {sin, cos, PI} = Math;
const {lerp} = MathUtils;
const sides = 10;
const segments = 35;

// 每一圈树皮跟随一个截面，侧枝和叶丛跟随它们长出的截面，共用原来的两个绘制批次。
function skin(mesh, bindings) {
    const {geometry} = mesh;
    const {position, normal} = geometry.attributes;
    const rest = position.array.slice();
    const normals = normal.array.slice();
    position.setUsage(DynamicDrawUsage);
    normal.setUsage(DynamicDrawUsage);
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += 0.72;
    const p = v();
    return () => {
        for (const {joint, start, end} of bindings) {
            for (let i = start; i < end; i += 3) {
                p.fromArray(rest, i)
                    .sub(joint.base)
                    .applyQuaternion(joint.rotation)
                    .add(joint.center)
                    .toArray(position.array, i);
                p.fromArray(normals, i).applyQuaternion(joint.rotation).toArray(normal.array, i);
            }
        }
        position.needsUpdate = normal.needsUpdate = true;
    };
}

// 逐段积分悬臂梁的弯矩。每个握点只对它和树干之间的枝段施力，末梢随最后一段的切线运动。
function flexure(joints, holds, size, radiusAt) {
    const direction = v().subVectors(joints[segments].base, joints[0].base);
    direction.y = 0;
    const axis = v().crossVectors(direction.normalize(), v(0, -1, 0));
    const force = 6 * 9.81 * size ** 3;
    const stiffness = 2.6e9;
    const weight = new Float64Array(holds.length);
    for (const hold of holds) {
        hold.slope = new Float64Array(joints.length);
        let angle = 0;
        for (let i = 1; i <= segments; i++) {
            const link = joints[i];
            const mid = link.base.clone().lerp(joints[i - 1].base, 0.5);
            const lever = Math.max(0, v().subVectors(hold.position, mid).dot(direction));
            const moment = (PI / 4) * radiusAt((i - 0.5) / segments) ** 4;
            angle += (force * lever * link.delta.length()) / (stiffness * moment);
            hold.slope[i] = angle;
        }
    }
    const side = new Quaternion();
    const up = v(0, 1, 0);
    function bend(sway) {
        for (let i = 1; i <= segments; i++) {
            let angle = 0;
            for (let k = 0; k < holds.length; k++) angle += weight[k] * holds[k].slope[i];
            const joint = joints[i];
            joint.rotation.setFromAxisAngle(axis, angle).premultiply(side.setFromAxisAngle(up, angle * sway));
            // 保持每段等长，既不拉长树皮，也不移动枝根。
            joint.center
                .copy(joint.delta)
                .applyQuaternion(joint.rotation)
                .add(joints[i - 1].center);
        }
        for (const {index, fraction, position, tangent} of holds) {
            const a = joints[index].center;
            const b = joints[index + 1].center;
            position.lerpVectors(a, b, fraction);
            tangent.subVectors(b, a).normalize();
        }
    }
    return {weight, bend};
}

export function limb(scene, mat, points, seed, size) {
    const patch = new Patch(seed, Surface.bark, 26);
    const r = patch.rand;
    const length = points.slice(1).reduce((sum, p, i) => sum + v(...p).distanceTo(v(...points[i])), 0);
    const radii = [0.107, 0.052, 0.035, 0.028, 0.022, 0.019, 0.014, 0.006].map((r) => r * (length / 4.45) ** 0.74);
    const radiusAt = (t) => {
        const s = t * (radii.length - 1);
        const i = Math.floor(s);
        return lerp(radii[i], radii[i + 1], s - i);
    };
    const branch = patch.tube(
        points.map((p) => v(...p)),
        radii,
        0x715032,
        sides,
        segments
    );
    const dir = Math.sign(points[points.length - 1][0] - points[0][0]);
    const joints = [];
    const bark = [];
    const leaves = [];
    const stride = (sides + 1) * 3;
    for (let i = 0; i <= segments; i++) {
        const base = branch.getPoint(i / segments);
        const delta = i ? v().subVectors(base, joints[i - 1].base) : v();
        const joint = {base, delta, center: base.clone(), rotation: new Quaternion()};
        joints.push(joint);
        bark.push({joint, start: i * stride, end: (i + 1) * stride});
    }
    for (const t of [0.15, 0.29, 0.6, 0.86, 0.93, 0.99]) {
        const joint = joints[Math.round(branch.getUtoTmapping(t) * segments)];
        const root = joint.base;
        const woodStart = patch.solid.xyz.length;
        const leafStart = patch.sprays.xyz.length;
        const edge = t > 0.76;
        const length = (0.57 + 0.58 * r()) * (edge ? 0.8 : 1);
        const elbow = root.clone().add(v(0.22 * dir, 0.43, r() * 0.51 - 0.41).multiplyScalar(length));
        const tip = elbow
            .clone()
            .add(v(dir * (0.23 + 0.42 * r()), 0.23 + r() * 0.34, r() * 0.82 - 0.52).multiplyScalar(length));
        const twig = patch.tube([root, elbow, tip], [edge ? 0.018 : 0.03, 0.015, 0.003], 0x604833, 5, 6);
        for (let i = 0; i < 7; i++) {
            const angle = 2.4 * i + 0.79;
            const node = twig.getPoint(0.28 + i * 0.116);
            const end = node.clone().add(v(cos(angle) * 0.29, 0.08 + r() * 0.19, sin(angle) * 0.36));
            patch.limb(node, end, 0.008, 0.002, 0x6a5236, 4);
            for (let j = 0; j < 6; j++) {
                const p = node.clone().lerp(end, 0.22 + 0.155 * j);
                patch.leaf(
                    p,
                    angle + (j % 2 ? 1 : -1) * 1.12,
                    0.105 + 0.12 * r(),
                    r() * 0.095 - 0.037,
                    r() < 0.4 ? 0x8ea842 : 0x62903c,
                    0.36
                );
            }
        }
        bark.push({joint, start: woodStart, end: patch.solid.xyz.length});
        leaves.push({joint, start: leafStart, end: patch.sprays.xyz.length});
    }
    const mesh = patch.mesh(mat);
    const show = patch.plantMesh(scene, mesh);
    if (size === undefined) return {show};
    const updateWood = skin(mesh, bark);
    const updateLeaves = skin(mesh.children[0], leaves);
    // 换手时两掌相距略短于臂长，给肩膀留出绕支点摆过的弧度。
    const spacing = size * 0.474;
    const distance = branch.getLength();
    const count = 1 + Math.floor((distance - 1.49) / spacing);
    const holds = Array.from({length: count}, (_, i) => {
        const t = branch.getUtoTmapping((0.64 + i * spacing) / distance);
        const index = Math.floor(t * segments);
        const fraction = t * segments - index;
        return {position: branch.getPoint(t), tangent: v(), radius: radiusAt(t) / size, index, fraction};
    });
    const {weight, bend} = flexure(joints, holds, size, radiusAt);
    const limit = Math.max(shadowReach(patch.solid, patch.sprays), patch.solid.nearest + 20);
    function deform(sway) {
        bend(sway);
        updateWood();
        updateLeaves();
    }
    return {show, holds, dir, limit, weight, deform};
}
