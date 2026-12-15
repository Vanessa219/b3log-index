import {Group, MathUtils, Mesh, PlaneGeometry, ShaderMaterial} from "three";
import {Patch, Surface, v} from "./geometry.js";
import croaks from "./maps/croaks.bin";

const {sin, cos} = Math;
const {smoothstep} = MathUtils;

// 三段池塘实录，各 360 毫秒。第一次听到蛙叫时才展开压缩的振幅。
let recordings;
function recording(i) {
    if (!recordings) {
        const bytes = Int8Array.from(atob(croaks.split(",")[1]), c => c.charCodeAt(0));
        recordings = Float32Array.from(bytes, x => x * Math.abs(x) / (127 * 127));
    }
    return recordings.subarray(i * 4320, (i + 1) * 4320);
}

// 背、眼眶和吻部由连续截面构成。每行是纵向位置、半宽、口线高度、背高和腹深。
function trunk(patch) {
    const profiles = [
        [-9.4, 0.3, 2.7, 0.4, 0.3], [-8.4, 2.6, 2.95, 2.2, 1.7], [-6.2, 3.9, 3.4, 3.2, 2.7],
        [-3.7, 4.7, 3.9, 3.6, 3.4], [-1, 5.12, 4.3, 3.7, 3.7], [1.3, 5, 4.77, 3.35, 3.5],
        [3, 5.16, 5.15, 2.95, 3.08], [4.4, 5.25, 5.35, 2.65, 2.74],
        [5.65, 5.03, 5.51, 2.45, 2.4], [6.95, 4.47, 5.64, 2.18, 2.06],
        [8, 3.76, 5.75, 1.68, 1.69], [9, 2.75, 5.87, 1.26, 1.27],
        [9.65, 1.57, 5.97, 0.83, 0.82], [9.96, 0.12, 6.05, 0.19, 0.2],
    ];
    const ring = 40, batch = patch.solid;
    const crease = [];
    for (const [i, [z, width, y, top, bottom]] of profiles.entries()) {
        const brow = Math.exp(-(((z - 5.65) / 1.94) ** 2));
        const fold = smoothstep(z, -9, -4) * (1 - smoothstep(z, 2.8, 6));
        for (let j = 0; j < ring; j++) {
            const angle = j * 2 * Math.PI / ring;
            const height = cos(angle), side = sin(angle);
            const ridge = Math.exp(-(((Math.abs(side) - 0.71) / (0.13 + 0.14 * brow)) ** 2));
            const arch = smoothstep(height, 0.08, 0.58) * ridge * (2.09 * brow + 0.37 * fold);
            const p = v(width * side, y + (height > 0 ? top : bottom) * height + arch, z);
            const cheek = height < 0.39 && height > -0.01;
            let color = height < -0.01 ? 0xd1c29a : cheek ? 0x483e29 : 0x8bae42;
            if (height >= 0 && height < 0.15 && z > 1) color = 0xded19e;
            if (ridge * fold > 0.55 && height > 0) color = 0xc7ce69;
            const shade = (0.69 + 0.31 * smoothstep(p.y, 0.5, 6)) * (1 - 0.13 * brow * ridge);
            const k = batch.vertex(p, v(), 0, 0, color, shade, height < 0 ? 0.2 : 1, 0, Surface.skin);
            if (i) {
                const next = j === ring - 1 ? k + 1 - ring : k + 1;
                batch.quad(k - ring, k, next - ring, next);
            }
        }
        if (z >= 3) crease.push(v(width + 0.02, y, z));
    }
    // 相邻截面的切向量给出共用法线，跨背中线保持平滑。
    const point = (i, j) => v().fromArray(batch.xyz, 3 * (i * ring + (j + ring) % ring));
    for (let i = 0; i < profiles.length; i++) {
        for (let j = 0; j < ring; j++) {
            const along = point(Math.min(i + 1, profiles.length - 1), j).sub(point(Math.max(0, i - 1), j));
            const across = point(i, j + 1).sub(point(i, j - 1));
            along.cross(across).normalize().toArray(batch.normals, 3 * (i * ring + j));
        }
    }
    for (const s of [-1, 1]) {
        patch.tube(crease.map(p => v(s * p.x, p.y, p.z)), [0.03, 0.1, 0.07], 0x342920, 5, 16);
        patch.oval(v(s * 1.71, 6.87, 9.07), 0.28, 0.15, 0.19, 0x352818, 0, 8);
        // 眼球嵌在眉骨中，铜色虹膜与横向瞳孔直接附着于同一曲面。
        const eye = v(s * 3.97, 7.52, 6.05);
        const start = batch.xyz.length;
        patch.oval(eye, 1.38, 1.36, 1.4, 0x211c13, 0, 28, 0, Surface.eye);
        for (let k = start; k < batch.xyz.length; k += 3) {
            const {x, y, z} = v().fromArray(batch.normals, k);
            const u = 0.69 * s * x - 0.724 * z;
            const front = 0.724 * s * x + 0.69 * z;
            if (front < 0.57) continue;
            const pupil = smoothstep(Math.hypot(u / 0.67, (y - 0.04) / 0.31), 0.85, 1.13);
            const iris = pupil * smoothstep(front, 0.57, 0.72) * (0.63 + 0.44 * patch.rand());
            batch.colors[k] = 0.046 + 0.87 * iris;
            batch.colors[k + 1] = 0.04 + 0.68 * iris;
            batch.colors[k + 2] = 0.025 + 0.32 * iris;
        }
        patch.oval(eye.add(v(0.8 * s - 0.08, 0.47, 1.05)), 0.18, 0.13, 0.14, 0xefffff, 0, 7, 0, Surface.eye);
    }
}

function limbs(patch, s) {
    const olive = 0x98aa4c, green = 0x82973e, toe = 0xded18c;
    const at = (x, y, z) => v(s * x, y, z);
    // 股部贴身向前折，再沿胫部收向后方。两侧肘、腕略微错开。
    patch.tube([at(2.6, 2.35, -6.8), at(4.56, 3.33, -4.25), at(6, 3.37, -1.62), at(6.15, 2.76, 0.13)],
        [1.23, 2.38, 2.62, 2.22, 1.26, 0.1], olive, 14, 12);
    patch.tube([at(6.2, 2.72, -0.21), at(7.2, 1.8, -2.16), at(7.27, 1.41, -5.12), at(5.55, 1, -8.89)],
        [0.88, 1.37, 1.32, 0.74], green, 12, 10);
    patch.tube([at(5.55, 1, -8.89), at(6.6, 0.75, -7.35), at(8.45, 0.54, -4.93)],
        [0.77, 0.59, 0.42], olive, 8, 6);
    const wrist = at(5.32 + 0.32 * s, 0.61, 5.97 + s * 0.88);
    patch.tube([at(3.48, 4.16, 2.56), at(5.25, 3.6, 2.51), at(6.52, 2.65, 1.5 + s * 0.43),
        at(6.33, 1.78, 3.66 + s * 0.6), wrist], [1.11, 1.36, 0.85, 1.02, 0.52], olive, 11, 13);
    for (let j = 0; j < 4; j++) {
        const spread = j - 1.5, length = [2.38, 3.82, 3.54, 2.27][j];
        const end = wrist.clone().add(at(1.55 * spread - 0.38, -0.43, length));
        patch.tube([wrist, wrist.clone().add(at(spread * 0.47, -0.22, 1)),
            end.clone().add(at(-0.59 * spread, 0.13, -0.77)), end], [0.37, 0.25, 0.14, 0.11], toe, 6, 6);
        patch.oval(end, 0.24, 0.16, 0.35, toe, 0, 6);
        patch.tube([at(8.45, 0.54, -4.93), at(8.6 + 0.39 * spread, 0.35, -3.2),
            at(8.35 + spread, 0.18, -1.38 + 0.51 * spread)], [0.32, 0.2, 0.09], green, 6, 5);
    }
}

function model(mat) {
    const legs = new Patch(304, Surface.skin, 17);
    const body = new Patch(305, Surface.skin, 17);
    const sac = new Patch(306, Surface.skin, 17);
    trunk(body);
    for (const s of [-1, 1]) limbs(legs, s);
    sac.oval(v(), 1, 1, 1, 0xb8ae88, 0, 22, 0.03);
    for (const patch of [legs, body, sac]) {
        const {xyz, uv, effects, colors} = patch.solid;
        for (let i = 0; i < xyz.length / 3; i++) {
            const x = xyz[3 * i], y = xyz[3 * i + 1], z = xyz[3 * i + 2];
            uv[2 * i] = x + y * 0.48;
            uv[2 * i + 1] = z - y * 0.73;
            if (patch === legs) {
                const band = smoothstep(sin(z * 2.06 + x * 0.81 - 0.5 * y), 0.46, 0.95);
                const level = (0.86 + 0.14 * smoothstep(y, 0.2, 3.6)) * (1 - 0.39 * band);
                for (let c = 0; c < 3; c++) colors[i * 3 + c] *= level;
                effects[4 * i] = 1;
            }
        }
    }
    // 以一片柔和的接触阴影贴住叶面，避免水面反光从腹部和脚掌之间透出。
    const shadow = new Mesh(new PlaneGeometry(27, 30), new ShaderMaterial({
        transparent: true, depthWrite: false,
        vertexShader: `varying vec2 p;
            void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 p;
            void main(){float d=length(p);gl_FragColor=vec4(.003,.009,.006,.49*(1.-smoothstep(.2,.96,d)));}`,
    }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.08;
    return [legs.mesh(mat), body.mesh(mat), sac.mesh(mat), shadow];
}

export function lakeFrogs(night, mat, lilyPads) {
    const meshes = model(mat);
    const voices = [];
    const poses = lilyPads.map(({center, size}, i) => {
        const frog = new Group();
        const [legs, body, sac, shadow] = meshes.map(mesh => mesh.clone());
        frog.add(legs, body, sac, shadow);
        frog.position.copy(center);
        // 宽叶直径约 32 厘米，邻近花朵约 14 厘米。蹲姿含趾尖约 8 厘米，脚底仍贴住叶心。
        frog.scale.setScalar(size * 0.0042);
        frog.rotation.y = center.x > 0 ? -0.85 : 0.48 + 0.13 * i;
        night.add(frog);
        const phase = i * 2.35;
        let clock = 0, onset = -1, duration = 0.3;
        voices.push({
            pan: center.x / 6,
            pitch: 1.54 - 0.54 * size,
            get samples() { return recording(i); },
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
            const lift = 0.013 * breath + 0.069 * swell + 0.024 * glance;
            body.rotation.set(-lift, 0.047 * glance, 0);
            body.position.y = 4 * lift;
            sac.position.set(0.26 * glance, 3.83 + 0.16 * breath + 0.22 * swell, 4.7 + 1.4 * swell);
            sac.rotation.x = -0.32 + 0.13 * swell;
            sac.scale.set(3.72 + 0.21 * swell, 1.33 + 0.25 * breath + 1.73 * swell, 3.74 + 0.5 * swell);
        };
    });
    return {
        voices,
        animate(t, z) {
            if (night.visible) for (const pose of poses) pose(t, z);
        },
    };
}
