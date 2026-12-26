import {DynamicDrawUsage, Euler, Group, MathUtils, Quaternion, Sphere} from "three";
import {bindSections, Patch, Surface, v} from "./geometry.js";
import {tau} from "./math.js";
import {coat} from "./coat.js";
import {boulder} from "./route.js";
import {at} from "./ground.js";
import {climbingMotion} from "./climb.js";

const {sin, cos, abs, exp} = Math;
const {smoothstep, lerp} = MathUtils;
const dark = 0x161519;

function eye(mat, radius, iris) {
    const patch = new Patch(755, Surface.eye, 19);
    const r = radius;
    patch.oval(v(0, 0, 0), r * 1.15, r * 0.874, r * 0.68, dark, 0, 15);
    patch.oval(v(0, -r * 0.018, r * 0.24), r * 0.98, r * 0.768, r * 0.6, iris, 0, 16);
    patch.oval(v(0, 0, r * 0.62), r * 0.439, r * 0.72, r * 0.348, 0x100d12, 0, 14);
    patch.oval(v(-r * 0.24, r * 0.29, r * 0.96), r * 0.138, r * 0.129, r * 0.104, 0xfffcf6, 0, 8);
    return patch.mesh(mat);
}

function cheeks(patch, width, reach, color) {
    for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
            const y = (0.11 - 0.056 * i) * width;
            const p = v(s * width * 0.47, y, reach);
            const gap = 0.67 + patch.rand() * 0.33;
            patch.tube(
                [
                    p,
                    v(s * width * 1.59, y * 2.45, reach + width * 0.24),
                    v(s * width * 3.26 * gap, y * 5 - 0.28 * width, reach + width * 0.29),
                ],
                [width * 0.014, width * 0.009, width * 0.001],
                color,
                3,
                4,
                Surface.plain
            );
        }
    }
}

function companions(scene, mat, day) {
    const family = new Group();
    const rock = new Patch(723, Surface.plain, 25);
    const origin = at(boulder.x, boulder.z);
    // 两只猫共享同一块隆起的岩石，尾巴分别绕过两侧石沿。
    rock.oval(v(0, 0.057, 0), 0.59, 0.329, 0.53, 0x73695a, 0.42, 28, 0.19, Surface.rock);
    rock.oval(v(0.211, 0.033, 0.351), 0.296, 0.174, 0.341, 0x68614b, 0.2, 12, 0.38, Surface.rock);
    origin.y += 0.057;
    family.position.copy(origin);
    day.add(family);
    const tuxedo = kitten(family, mat, false);
    const tabby = kitten(family, mat, true);
    // 用坐姿在岩面上预烘焙腹下的漫反射遮蔽。前爪和尾巴仍投射实时阴影，夜间空石不留暗斑。
    const {xyz, effects} = rock.solid;
    const p = v();
    for (const cat of family.children) {
        cat.updateMatrix();
        const inverse = cat.matrix.clone().invert();
        for (let i = 0; i < rock.solid.count; i++) {
            p.fromArray(xyz, 3 * i).applyMatrix4(inverse);
            if (p.y < -0.13) continue;
            const shade = 0.5 * exp(-44 * p.x ** 2 - 21 * (p.z + 0.012) ** 2);
            effects[4 * i] = Math.max(effects[4 * i], 1 + shade);
        }
    }
    const stone = rock.mesh(mat);
    stone.position.copy(origin);
    scene.add(stone);
    return (time, z) => {
        family.visible = z < -4 && z > -35;
        if (!family.visible) return;
        // 小猫先抬爪，另一只稍晚回头。靠近闻一闻后，各自留意路边的动静。
        const t = time % 12.5;
        const move = (start, rise, end, fall) =>
            smoothstep(t, start, start + rise) * (1 - smoothstep(t, end, end + fall));
        tabby(time, move(1.14, 0.81, 4.52, 1.34), move(2.4, 1.32, 4.33, 1.24), move(1.56, 0.66, 2.41, 0.75));
        tuxedo(time, move(1.48, 0.85, 4.88, 1.17), move(2.56, 1.22, 4.58, 1.06));
    };
}

// 坐姿时肘部收在胸侧，腕部在肘前。肩背一带的毛色延伸到上臂，爪尖沿石面错开。
function foreleg(cat, mat, ginger, s, coatColor, cream, stripe) {
    const leg = new Patch(302 + s, Surface.pelt, 19);
    const x = s * 0.043;
    const floor = ginger ? 0.004 : -0.004;
    const reach = 0.119 + (ginger ? -s : s) * 0.009;
    const shoulder = v(s * 0.048, 0.266, 0.081);
    const elbow = v(s * 0.049, 0.164, 0.072);
    const wrist = v(x, floor + 0.05, reach);
    coat(
        leg,
        [
            [floor + 0.014, reach + 0.007, 0.016, 0.015, x],
            [floor + 0.031, reach, 0.023, 0.021, x],
            [wrist.y, reach, 0.02, 0.019, x],
            [0.093, reach - 0.011, 0.024, 0.026, s * 0.044],
            [0.134, 0.091, 0.027, 0.031, s * 0.047],
            [elbow.y, 0.079, 0.03, 0.036, elbow.x],
            [0.206, 0.071, 0.032, 0.041, s * 0.05],
            [0.251, 0.065, 0.035, 0.045, s * 0.045],
            [0.285, 0.062, 0.031, 0.038, s * 0.038],
            [0.315, 0.063, 0.013, 0.021, s * 0.039],
        ],
        (p, front) => {
            const bib = 0.24 + 0.45 * smoothstep(p.y, 0.12, 0.23) + 5 * s * (p.x - x);
            if (p.y < floor + 0.077 + 0.013 * front || front > bib) return cream;
            if (ginger && cos(144 * p.y + 11 * p.z + s) > 0.46) return stripe;
            return coatColor;
        },
        20,
        11500
    );
    const foot = leg.solid.xyz.length / 3;
    leg.oval(v(x, floor + 0.02, reach + 0.016), 0.031, 0.021, 0.038, cream, 0, 15);
    for (let j = -1; j <= 1; j++) {
        leg.oval(v(x + j * 0.014, floor + 0.013, reach + 0.043 - abs(j) * 0.004), 0.012, 0.014, 0.016, cream, 0, 11);
    }
    // 爪底只接到少量石面的反射光。
    const {xyz, colors} = leg.solid;
    for (let i = 0; i < xyz.length; i += 3) {
        const light = 0.68 + 0.32 * smoothstep(xyz[i + 1] - floor, 0, 0.052);
        for (let k = 0; k < 3; k++) colors[i + k] *= light;
    }
    const moving = ginger && s > 0;
    const mesh = leg.mesh(mat, moving ? DynamicDrawUsage : undefined);
    cat.add(mesh);
    if (!moving) return;

    // 同一张皮毛网格按距肘、腕的距离混合骨骼变换。抬起时先屈肘收爪，再伸向同伴。
    const geo = mesh.geometry;
    const {position, normal} = geo.attributes;
    const rest = position.clone(),
        restNormal = normal.clone();
    geo.boundingSphere = new Sphere(v(0.05, 0.17, 0.15), 0.32);
    const arm = new Quaternion(),
        forearm = new Quaternion(),
        pad = new Quaternion();
    const hinge = v(1, 0, 0);
    const upper = v(),
        lower = v(),
        palm = v(),
        a = v(),
        b = v();
    // 只需计算一次蒙皮权重，脚掌和趾尖随腕关节一起运动。
    const split = new Uint8Array(rest.count);
    const weights = new Float32Array(rest.count);
    for (let i = 0; i < rest.count; i++) {
        const y = rest.getY(i);
        if (i >= foot) {
            split[i] = 1;
            weights[i] = 1;
        } else if (y < 0.091) {
            split[i] = 1;
            weights[i] = 1 - smoothstep(y, wrist.y - 0.021, wrist.y + 0.028);
        } else {
            weights[i] = 1 - smoothstep(y, elbow.y - 0.042, elbow.y + 0.042);
        }
    }
    let previous = 0;
    return (tap) => {
        if (previous === tap) return;
        previous = tap;
        const fold = sin(Math.PI * tap);
        arm.setFromAxisAngle(hinge, -0.565 * tap + 0.08 * fold);
        forearm.setFromAxisAngle(hinge, -1.88 * tap - 0.16 * fold);
        pad.setFromAxisAngle(hinge, -0.12 * tap + 0.5 * fold);
        upper.copy(shoulder).applyQuaternion(arm).negate().add(shoulder);
        upper.z += 0.012 * tap;
        upper.y += 0.009 * tap;
        lower.copy(elbow).applyQuaternion(arm).add(upper).sub(a.copy(elbow).applyQuaternion(forearm));
        palm.copy(wrist).applyQuaternion(forearm).add(lower).sub(a.copy(wrist).applyQuaternion(pad));
        for (let i = 0; i < rest.count; i++) {
            const distal = split[i];
            const weight = weights[i];
            const q0 = distal ? forearm : arm,
                q1 = distal ? pad : forearm;
            a.fromBufferAttribute(rest, i).applyQuaternion(q0).add(distal ? lower : upper);
            b.fromBufferAttribute(rest, i).applyQuaternion(q1).add(distal ? palm : lower);
            a.lerp(b, weight);
            position.setXYZ(i, a.x, a.y, a.z);
            a.fromBufferAttribute(restNormal, i).applyQuaternion(q0);
            b.fromBufferAttribute(restNormal, i).applyQuaternion(q1);
            a.lerp(b, weight).normalize();
            normal.setXYZ(i, a.x, a.y, a.z);
        }
        position.needsUpdate = normal.needsUpdate = true;
    };
}

function kitten(family, mat, ginger) {
    const cat = new Group();
    const coatColor = ginger ? 0xe2984f : 0x21212a;
    const cream = ginger ? 0xffe3bd : 0xf7f4e9;
    const stripe = 0xa75029;
    // 两边的石面高度和坡度不同，小猫的前爪落在靠近石顶的一面。
    if (ginger) {
        cat.position.set(-0.234, 0.357, -0.109);
        cat.scale.setScalar(0.631);
        cat.rotation.set(-0.12, 0.6, 0.031, "YXZ");
    } else {
        cat.position.set(-0.03, 0.385, 0.016);
        cat.scale.setScalar(0.76);
        cat.rotation.set(0.052, -1.08, -0.06, "YXZ");
    }
    family.add(cat);
    const body = new Patch(202, Surface.pelt, 19);
    const slope = ginger ? 0.016 : 0;
    coat(
        body,
        [
            [0.001 - 2 * slope, -0.096, 0.026, 0.064],
            [0.027 - 1.2 * slope, -0.081, 0.093, 0.115],
            [0.085, -0.061, 0.102, 0.143],
            [0.161, -0.039, 0.096, 0.149],
            [0.243, 0.004, 0.084, 0.108],
            [0.3, 0.043, 0.074, 0.086],
            [0.355, 0.079, 0.06, 0.065],
            [0.4, 0.088, 0.043, 0.046],
            [0.417, 0.093, 0.014, 0.025],
        ],
        (p, c, t) => {
            if (c > 0.59 + 0.12 * cos(t * 7) && p.y > 0.082) return cream;
            return ginger && cos(49 * p.z + 12 * p.y + sin(34 * p.y)) > 0.56 ? stripe : coatColor;
        },
        32
    );
    let lift;
    const eyes = [],
        ears = [];
    const head = new Group();
    head.position.set(0, 0.381, 0.105);
    cat.add(head);
    const face = new Patch(841, Surface.pelt, 19);
    coat(
        face,
        [
            [-0.059, 0.011, 0.011, 0.022],
            [-0.042, 0.016, 0.051, 0.058],
            [-0.012, 0.007, 0.076, 0.077],
            [0.017, -0.002, 0.075, 0.078],
            [0.047, -0.008, 0.067, 0.064],
            [0.066, -0.012, 0.044, 0.04],
            [0.072, -0.012, 0.001, 0.002],
        ],
        (p, c) => {
            if (c > 0.28 && abs(p.x + 0.003) < Math.max(0, 0.021 - p.y * 0.76 + 0.003 * sin(91 * p.x))) return cream;
            if (ginger && (p.y > 0.019 ? cos(209 * p.x + 2 * cos(42 * p.y)) : cos(222 * p.y + 35 * p.z)) > 0.48)
                return stripe;
            return coatColor;
        },
        40
    );
    for (const s of [-1, 1]) {
        // 后腿折回腹侧，跗部接着脚掌，避免脚趾像单独摆在石头上。
        coat(
            body,
            [
                [0.002 - slope, -0.057, 0.019, 0.057, s * 0.068],
                [0.035 - slope, -0.062, 0.048, 0.091, s * 0.071],
                [0.088 - slope, -0.074, 0.058, 0.105, s * 0.061],
                [0.147 - slope, -0.069, 0.048, 0.088, s * 0.057],
                [0.19 - slope, -0.051, 0.023, 0.052, s * 0.055],
                [0.213 - slope, -0.042, 0.012, 0.027, s * 0.041],
            ],
            (p) => ginger && cos(79 * p.y + 24 * p.z) > 0.64 ? stripe : coatColor,
            20,
            10900
        );
        body.oval(v(s * 0.079, 0.036 - slope, -0.033), 0.035, 0.042, 0.064, coatColor, 0, 16);
        body.oval(v(s * 0.081, 0.018 - 0.66 * slope, 0.018), 0.03, 0.023, 0.049, cream, 0, 16);
        lift = foreleg(cat, mat, ginger, s, coatColor, cream, stripe) || lift;
        const ear = new Patch(38, Surface.pelt, 19);
        coat(
            ear,
            [
                [-0.019, 0, 0.032, 0.033, 0],
                [0, 0, 0.036, 0.024, 0],
                [0.032, -0.007, 0.023, 0.016, 0.013 * s],
                [0.06, -0.014, 0.011, 0.009, 0.022 * s],
                [0.072, -0.018, 0.001, 0.001, 0.028 * s],
            ],
            (p, c, t) => (c > 0.64 && t > 0.23 && t < 0.83 ? 0xb67d7c : coatColor),
            18
        );
        const shell = ear.mesh(mat);
        shell.position.set(s * 0.044, 0.036, -0.012);
        head.add(shell);
        ears.push(shell);
        const pupil = eye(mat, 0.0134, ginger ? 0x88af97 : 0xb6c460);
        pupil.position.set(s * 0.032, 0.011, 0.066);
        pupil.rotation.y = s * 0.37;
        head.add(pupil);
        eyes.push(pupil);
        face.oval(v(s * 0.016, -0.021, 0.069), 0.024, 0.019, 0.027, cream, 0, 17, 0.034);
        for (let i = 0; i < 5; i++)
            face.oval(
                v(s * (0.014 + 0.005 * (i % 3)), -0.019 - 0.006 * Math.floor(i / 3), 0.094),
                0.0011,
                0.0011,
                0.0011,
                0x715351,
                0,
                5
            );
    }
    face.oval(v(0, -0.037, 0.067), 0.023, 0.013, 0.022, cream, 0, 14);
    face.oval(v(0, -0.011, 0.094), 0.011, 0.0065, 0.007, 0xd1847d, 0, 13);
    face.limb(v(0, -0.013, 0.093), v(0, -0.029, 0.092), 0.0017, 0.0009, 0x493438, 4);
    cheeks(face, 0.038, 0.088, 0xefe9dc);
    head.add(face.mesh(mat));
    cat.add(body.mesh(mat));
    const brush = new Patch(57, Surface.pelt, 19);
    const tip = ginger ? v(-0.26, -0.114, 0.083) : v(0.342, -0.125, -0.052);
    brush.tube(
        ginger
            ? [
                  v(0, 0, 0),
                  v(-0.044, -0.055, -0.077),
                  v(-0.14, -0.108, -0.096),
                  v(-0.232, -0.157, -0.073),
                  v(-0.275, -0.149, 0.008),
                  tip,
              ]
            : [
                  v(0, 0, 0),
                  v(0.02, -0.049, -0.087),
                  v(0.095, -0.09, -0.153),
                  v(0.207, -0.126, -0.175),
                  v(0.293, -0.131, -0.122),
                  tip,
              ],
        [0.032, 0.028, 0.027, 0.023, 0.021, 0.014],
        coatColor,
        14,
        28
    );
    brush.oval(
        tip,
        0.014,
        0.017,
        0.016,
        ginger ? stripe : coatColor,
        0,
        11
    );
    const tail = brush.mesh(mat);
    tail.position.set(0, 0.084, -0.152);
    cat.add(tail);
    if (ginger) {
        const pigment = tail.geometry.getAttribute("pigment");
        const uv = tail.geometry.getAttribute("uv");
        // 环纹沿尾巴的弧长分布，与末端的深色相接。
        for (let i = 0; i < pigment.count; i++) {
            const d = uv.getY(i);
            if (Math.cos(47 * d) < -0.28 || d > 0.46) pigment.setXYZ(i, 0.65, 0.31, 0.15);
        }
    }
    return (t, watch, nuzzle, tap = 0) => {
        const phase = ginger ? 1.78 : 0;
        const look = smoothstep(0.5 - 0.5 * cos(0.69 * t + phase + 0.17), 0.11, 0.77);
        const see = ginger ? -1.38 + 0.81 * look : 0.18 + 0.75 * look;
        const partner = ginger ? 0.038 : -1.4;
        const nod = ginger ? -0.282 + 0.124 * nuzzle : 0.27 - 0.17 * nuzzle;
        head.rotation.set(
            lerp(-0.057 - 0.18 * look, nod, watch) + 0.04 * sin(2.24 * t + phase),
            lerp(see, partner, watch),
            0.049 * cos(t * 0.85 + phase) + (ginger ? -0.12 : 0.17) * nuzzle,
            "YXZ"
        );
        head.position.y = 0.381 + 0.0024 * sin(2.84 * t + phase) + (ginger ? 0.018 : -0.032) * nuzzle;
        head.position.x = (ginger ? 0.002 : -0.025) * nuzzle;
        head.position.z = 0.105 + (ginger ? 0.044 : 0.009) * nuzzle;
        lift?.(tap);
        tail.rotation.set(0.034 * sin(1.84 * t + phase), 0.044 * sin(1.37 * t + phase), 0.012 * cos(1.13 * t));
        for (let i = 0; i < 2; i++) {
            const blink = 1 - 0.96 * exp(-(((((t + phase) % 4.72) - 2.62) * 18) ** 2));
            eyes[i].scale.y = blink * (1 - 0.74 * nuzzle ** 3);
            ears[i].rotation.y = (i ? 1 : -1) * (0.14 + 0.39 * Math.pow(0.5 + 0.5 * sin(2.68 * t + i + phase), 21));
        }
    };
}

// 尾巴有一层浓密的绒毛和一层较长的针毛，毛尖沿尾巴的弧线向外舒展。
function plume(mat, body) {
    const patch = new Patch(698, Surface.pelt, 19);
    const r = patch.rand;
    const radii = [0.019, 0.049, 0.071, 0.079, 0.071, 0.048, 0.006];
    const path = [
        v(0, 0, 0),
        v(0.004, -0.057, 0.015),
        v(0.022, -0.124, 0.041),
        v(0.052, -0.194, 0.073),
        v(0.087, -0.259, 0.106),
        v(0.108, -0.317, 0.151),
        v(0.105, -0.34, 0.218),
    ];
    const rings = 25,
        sides = 16;
    const curve = patch.tube(path, radii, 0x713921, sides, rings);
    const segments = curve.getPoints(rings).map((center, i) => ({
        center,
        vertices: Array.from({length: sides + 1}, (_, j) => i * (sides + 1) + j),
    }));
    for (let j = 0; j < 1660; j++) {
        const t = r() * 0.986,
            root = curve.getPoint(t);
        const u = t * (radii.length - 1),
            k = Math.floor(u);
        const radius = lerp(radii[k], radii[k + 1], u - k);
        const tangent = curve.getTangent(t);
        const d = tangent
            .clone()
            .cross(v(1, 0, 0))
            .normalize()
            .applyAxisAngle(tangent, tau * r());
        const ortho = d.clone().cross(tangent).normalize();
        root.addScaledVector(d, 0.82 * radius);
        const tip = root
            .clone()
            .addScaledVector(d, 0.007 + 0.02 * r())
            .addScaledVector(tangent, 0.024 + 0.046 * r());
        const w = 0.0017 + 0.0016 * r();
        const pigment = r() < 0.18 ? 0xcb8d58 : r() < 0.36 ? 0x573024 : 0x954923;
        const add = (p, s) => {
            const k = patch.solid.vertex(p, d, t, s, pigment, 0.67 + 0.39 * s, 0, 0, Surface.pelt);
            segments[Math.round(t * rings)].vertices.push(k);
            return k;
        };
        patch.solid.indices.push(
            add(root.clone().addScaledVector(ortho, -w), 0),
            add(root.addScaledVector(ortho, w), 0),
            add(tip, 1)
        );
    }
    const tail = patch.mesh(mat, DynamicDrawUsage);
    tail.position.set(0, -0.088, 0.039);
    tail.scale.setScalar(0.74);
    body.add(tail);
    const {geometry} = tail;
    geometry.boundingSphere = new Sphere(v(), 0.55);
    const {position, normal} = geometry.attributes;
    const move = bindSections(geometry.attributes);
    const end = v(),
        point = v(),
        rotation = new Quaternion(),
        angles = new Euler();
    // 从尾根向后逐节传递动作，弯曲时保留弧长，绒毛跟随对应的截面。
    return (time, roll, running, cycle, crouch) => {
        end.set(0, 0, 0);
        for (let i = 0; i < segments.length; i++) {
            const {center, vertices} = segments[i];
            const s = i / rings;
            const phase = time * 2.24 - s * 2.36;
            const follow = running * sin(cycle * Math.PI - 2.89 * s);
            const push = running * sin(cycle * tau - 4.27 * s);
            const flick = (1 - running) * sin(time * 5.64 - s * 3.2) * (0.5 + 0.5 * cos(1.78 * time)) ** 4;
            angles.set(
                -0.079 + 0.074 * cos(phase) + 0.055 * push - s * (0.28 * sin(phase) + 0.37 * flick + 0.26 * crouch),
                0.19 * sin(phase - 0.68) + s * (0.124 * follow + 0.164 * flick),
                0.17 * sin(phase) - 0.51 * sin(roll) - 0.092 * s * follow
            );
            rotation.setFromEuler(angles);
            if (i) end.add(point.subVectors(center, segments[i - 1].center).applyQuaternion(rotation));
            move(center, rotation, end, 0, vertices.length, vertices);
        }
        position.needsUpdate = normal.needsUpdate = true;
    };
}

// 上臂和大腿从躯干内侧连出，前臂收细到腕部。后脚留出较长的跗部，脚掌绕踝关节转动。
function squirrelLimb(site, mat, side, front) {
    function segment(length, widths, color) {
        const patch = new Patch(404, Surface.pelt, 19);
        coat(
            patch,
            [
                [-0.18 * length, 0, widths[0] * 0.26, widths[0] * 0.32],
                [0, 0, widths[0], widths[0] * 1.12],
                [0.34 * length, 0, widths[1], widths[1] * 1.18],
                [0.72 * length, 0, widths[2], widths[2] * 1.12],
                [length, 0, widths[3], widths[3]],
                [length * 1.12, 0, 0.002, 0.002],
            ],
            color,
            12,
            13500
        );
        const mesh = patch.mesh(mat);
        site.add(mesh);
        return {mesh, length};
    }
    const upper = front
        ? segment(0.054, [0.018, 0.021, 0.016, 0.012], 0x904524)
        : segment(0.061, [0.032, 0.035, 0.028, 0.018], 0x914523);
    const lower = front
        ? segment(0.064, [0.012, 0.013, 0.0095, 0.006], 0xaf5729)
        : segment(0.071, [0.015, 0.017, 0.012, 0.008], 0x9c4c23);
    const digits = new Patch(402, Surface.pelt, 19);
    const heel = front ? 0.009 : 0.021;
    digits.oval(v(0, -heel * 0.32, 0), front ? 0.01 : 0.012, 0.011 + heel * 0.56, 0.008, 0xac582c, 0, 10);
    digits.limb(v(0, -heel, 0.014), v(0, 0.002, 0), 0.009, 0.008, 0x994820, 8);
    const touch = [v(0, -heel * 0.32, -0.008)];
    const count = front ? 4 : 5;
    for (let j = 0; j < count; j++) {
        const spread = j - (count - 1) * 0.5;
        const end = v(spread * 0.0064, 0.022 - abs(spread) * 0.0025, -0.002);
        const tip = end.clone().add(v(spread * 0.001, 0.004, -0.009));
        digits.tube([v(spread * 0.004, 0.003, 0), end, tip], [0.004, 0.0027, 0.0004], 0x61341e, 5, 4);
        touch.push(tip);
    }
    const paw = digits.mesh(mat);
    site.add(paw);
    return {side, front, upper, lower, paw, heel, touch};
}

function squirrel(scene, mat, fled) {
    const site = new Group(),
        group = new Group();
    scene.add(site);
    site.add(group);
    const rust = 0x8d4322,
        amber = 0xb36b3a,
        cream = 0xead0a8;
    const p = new Patch(683, Surface.pelt, 19);
    coat(
        p,
        [
            [-0.124, 0.009, 0.007, 0.02],
            [-0.104, 0.014, 0.046, 0.054],
            [-0.054, 0.013, 0.06, 0.066],
            [0.003, 0.009, 0.054, 0.059],
            [0.076, 0.001, 0.049, 0.056],
            [0.11, 0.007, 0.043, 0.046],
            [0.143, 0.013, 0.024, 0.02],
        ],
        (spot, c) => (c < -0.49 ? cream : c > 0.72 ? 0x723a24 : c > 0.06 ? rust : amber),
        22
    );
    const head = new Group();
    group.add(head);
    const face = new Patch(681, Surface.pelt, 19);
    coat(
        face,
        [
            [-0.039, 0.014, 0.015, 0.03],
            [-0.031, 0.013, 0.038, 0.046],
            [-0.009, 0.011, 0.046, 0.061],
            [0.015, 0.002, 0.04, 0.047],
            [0.035, -0.006, 0.032, 0.032],
            [0.047, -0.01, 0.005, 0.007],
        ],
        (spot, c, t) => (t < 0.26 && c > -0.83 ? cream : rust),
        23
    );
    face.oval(v(0, -0.017, 0.049), 0.022, 0.014, 0.022, amber, 0, 14);
    face.oval(v(0, -0.023, 0.048), 0.017, 0.01, 0.018, cream, 0, 11);
    face.oval(v(0, -0.008, 0.068), 0.009, 0.006, 0.008, 0x38211b, 0, 11);
    cheeks(face, 0.023, 0.059, 0xc59876);
    const limbs = [],
        eyes = [];
    for (const side of [-1, 1]) {
        face.oval(v(side * 0.034, 0.006, 0.029), 0.011, 0.011, 0.014, 0xbe8250, 0, 12);
        const iris = eye(mat, 0.01, 0x582e1a);
        eyes.push(iris);
        iris.position.set(side * 0.04, 0.008, 0.034);
        iris.rotation.y = side * 1.04;
        head.add(iris);
        face.oval(v(side * 0.026, 0.051, -0.014), 0.014, 0.028, 0.011, 0x92421e, 0, 14, 0, Surface.pelt, -0.14 * side);
        face.oval(v(side * 0.025, 0.05, -0.005), 0.008, 0.02, 0.006, 0x6c3927, 0, 11);
        for (let i = 0; i < 17; i++) {
            const x = side * (0.025 + 0.014 * (face.rand() - 0.5));
            face.limb(
                v(x, 0.067, -0.013),
                v(x + side * 0.006, 0.08 + 0.018 * face.rand(), -0.024),
                0.0017,
                0.0001,
                0x532f25,
                3
            );
        }
        limbs.push(squirrelLimb(site, mat, side, true), squirrelLimb(site, mat, side, false));
    }
    head.add(face.mesh(mat));
    group.add(p.mesh(mat));
    return climbingMotion(site, group, head, eyes, limbs, plume(mat, group), fled);
}

export function visitors(scene, mat, day, fled) {
    const cats = companions(scene, mat, day);
    const climb = squirrel(day, mat, fled);
    return (time, z) => {
        cats(time, z);
        return climb(time, z);
    };
}
