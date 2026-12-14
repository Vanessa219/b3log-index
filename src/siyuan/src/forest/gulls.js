import {DynamicDrawUsage, Group, InstancedMesh, MathUtils, Matrix4, Object3D} from "three";
import {Patch, v} from "./geometry.js";

const {sin, cos} = Math;
const white = 0xf7f8f6;

// 沿翼展划分腕关节，外翼在回收时略微滞后。翼尖的深色初级飞羽和白色后缘在逆光下仍可辨认。
function wing(side, outer) {
    const patch = new Patch(19);
    for (let j = 0; j <= 9; j++) {
        const t = (j + (outer ? 9 : 0)) / 18;
        const offset = outer ? 0.5 : 0;
        const x = 0.065 + 0.179 * t - 0.389 * t * t;
        const width = (0.157 + 0.096 * t) * Math.pow(1 - t, 0.61);
        for (let i = 0; i <= 3; i++) {
            const a = i / 3;
            const height = 0.058 * (sin(Math.PI * t) - 2 * offset) - width * a * a * 0.149;
            const p = v(x - width * a, height, side * (t - offset) * 0.554);
            const normal = v(0.15 - 0.49 * a, 1, side * (t - 0.48) * 0.58);
            const color = t > 0.79 + 0.11 * a ? 0x343848 : i === 3 ? white : 0xdbe3ed;
            const k = patch.solid.vertex(p, normal, a, t, color, 1, t, 0, 0);
            if (j && i) patch.solid.quad(k - 5, k - 4, k - 1, k);
        }
    }
    return patch;
}

// 低飞的鸥群绕湖兜一大圈，远端越过林梢。相邻个体在拍翼和滑翔之间错开。
export function lakeBirds(day, mat) {
    const group = new Group();
    day.add(group);
    const flock = [
        [0, 0, 0],
        [-1.54, 0.32, -1.86],
        [-2.63, -0.53, 2.52],
        [-3.74, 0.69, -2.83],
        [-5.26, 0.98, -4.94],
        [-5.97, -0.34, 3.32],
        [-6.55, -0.84, 5.76],
        [-9.65, 0.85, 2.12],
        [-11.54, 1.28, 0.37],
    ];
    function instances(patch) {
        const mesh = new InstancedMesh(patch.solid.geometry(), mat.gulls, flock.length);
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.layers.enable(2);
        group.add(mesh);
        return mesh;
    }
    const patch = new Patch(29);
    patch.oval(v(), 0.167, 0.069, 0.054, white);
    patch.oval(v(0.137, 0.04, 0), 0.065, 0.054, 0.051, white);
    patch.limb(v(0.183, 0.025, 0), v(0.256, 0.021, 0), 0.017, 0.003, 0xc9482a);
    for (const side of [-1, 1]) {
        patch.oval(v(0.159, 0.051, 0.048 * side), 0.007, 0.007, 0.004, 0x232022, 0, 5);
        patch.face(v(-0.23, 0.013, side * 0.08), v(-0.063, 0.017, side * 0.044), v(-0.234, 0.018, 0), white);
        patch.face(v(-0.234, 0.018, 0), v(-0.063, 0.017, side * 0.044), v(-0.063, 0.012, 0), white);
    }
    const body = instances(patch);
    const wings = [-1, 1].map((side) => ({
        side,
        inner: instances(wing(side, false)),
        outer: instances(wing(side, true)),
    }));
    const bird = new Object3D();
    const joint = new Matrix4(), rotate = new Matrix4();
    let entered;
    return (time, z) => {
        group.visible = z < -36;
        if (!group.visible) {
            entered = undefined;
            return;
        }
        entered ??= time;
        const t = time - entered;
        for (let i = 0; i < flock.length; i++) {
            const [lead, elevation, depth] = flock[i];
            const a = 0.145 * t - 0.72 + lead / 58;
            // 近端仍在 z=-105，远端收回到 z=-155，给队尾横向偏移和山脚林冠留出空间。
            const radius = 25 + depth + 0.93 * sin(0.76 * t + i);
            const h = 8.26 - 3.71 * cos(a) + elevation + 0.39 * sin(1.24 * t + 3.1 * i);
            bird.position.set(58 * sin(a) + 0.48 * sin(i + t), h, -130 + radius * cos(a));
            const heading = Math.atan2(radius * sin(a), 58 * cos(a));
            bird.rotation.set(0.27 + 0.29 * sin(t * 0.85 + i), heading, 0.069 * cos(i + 1.24 * t), "YZX");
            bird.scale.setScalar(1.18 + 0.087 * sin(3.91 * i));
            bird.updateMatrix();
            body.setMatrixAt(i, bird.matrix);
            const drive = MathUtils.smoothstep(cos(t * 1.9 + i * 0.67), -0.75, 0.37);
            const phase = t * (16.42 + 0.81 * sin(3 * i)) + 4.6 * i;
            for (const {side, inner, outer} of wings) {
                joint.makeRotationX(-side * (0.1 + 0.72 * drive * sin(phase))).premultiply(bird.matrix);
                inner.setMatrixAt(i, joint);
                joint.multiply(rotate.makeTranslation(0, 0.058, side * 0.277));
                joint.multiply(rotate.makeRotationX(side * (0.14 + 0.49 * drive * cos(phase))));
                outer.setMatrixAt(i, joint);
            }
        }
        for (const mesh of group.children) mesh.instanceMatrix.needsUpdate = true;
    };
}
