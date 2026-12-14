// 用 CC0 的 Roe Deer 第一级简化模型重建动画。模型来源和存储格式见 src/forest/maps/SOURCES.md。
import {readFileSync, writeFileSync} from "node:fs";
import {AnimationMixer, Matrix4, MathUtils, Quaternion, Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";

const [, , input, output] = process.argv;
if (!input) throw new Error("Usage: node scripts/bake-roe.mjs roe.glb [output.bin]");

// Node 没有浏览器的纹理解码器。跳过材质，保持二进制缓冲的起始位置不变。
const file = readFileSync(input);
const size = file.readUInt32LE(12);
const json = JSON.parse(file.subarray(20, 20 + size).toString());
for (const key of ["materials", "textures", "images", "samplers"]) delete json[key];
for (const item of json.meshes) for (const primitive of item.primitives) delete primitive.material;
file.fill(32, 20, 20 + size);
file.write(JSON.stringify(json), 20, size);
const {scene, animations} = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), "");
const mesh = scene.getObjectByProperty("isSkinnedMesh", true);
const {bones, boneInverses} = mesh.skeleton;
const {index, attributes} = mesh.geometry;
const {position, skinIndex, skinWeight, uv} = attributes;
const legs = ["upperarm_L", "upperarm_R", "thigh_L", "thigh_R"].map((name) => bones.findIndex((b) => b.name === name));
if (position.count !== 3937 || index.count !== 13500 || bones.length !== 29 || legs.some((i) => i < 0)) {
    throw new Error("Expected Roe Deer LOD 1");
}

const mixer = new AnimationMixer(scene);
const action = (name) => mixer.clipAction(animations.find((c) => c.name === name)).play();
const idle = action("idle"),
    graze = action("graze");

function sample(time, feed) {
    idle.time = Math.min(time, 6);
    graze.time = MathUtils.clamp(time - 7.42, 0, 5);
    idle.setEffectiveWeight(1 - feed);
    graze.setEffectiveWeight(feed);
    mixer.update(0);
    scene.updateMatrixWorld(true);
    return bones.map((b) => ({
        p: b.getWorldPosition(new Vector3()),
        q: b.getWorldQuaternion(new Quaternion()),
        s: b.getWorldScale(new Vector3()),
    }));
}

const rest = sample(0, 0);
const length = (i) => rest[i + 1].p.distanceTo(rest[i].p);
// 依次为左右前蹄、左右后蹄。局部坐标已计入草地纵坡和四个落脚点各自的高差。
const ground = [-0.02, 0.004, 0.019, -0.0015];
const reach = [0.322, 0.238, -0.38, -0.322];

function plantFeet(pose, feed) {
    function aim(i, from, to) {
        const axis = rest[i + 1].p.clone().sub(rest[i].p).normalize();
        pose[i].p.copy(from);
        pose[i].q.setFromUnitVectors(axis, to.clone().sub(from).normalize()).multiply(rest[i].q);
    }
    for (const {p} of pose) p.y += 0.065 * feed;
    for (const [leg, i] of legs.entries()) {
        const front = leg < 2,
            side = leg % 2 ? -1 : 1;
        const foot = new Vector3(side * 0.08, 0.06 + ground[leg], reach[leg]);
        const top = pose[i].p.clone();
        if (front) {
            const shoulder = pose[i - 1].p;
            const angle = 0.53 + feed * 0.17;
            top.copy(shoulder).add(
                new Vector3(0.097 * side, -Math.cos(angle), Math.sin(angle)).setLength(length(i - 1))
            );
            aim(i - 1, shoulder, top);
        }
        // 从蹄子反推掌骨或跖骨上端，在前后腿各自的弯曲平面内求两节骨骼的交点。
        const tilt = front ? -0.05 + feed * 0.17 + 0.06 * side : -0.096;
        const socket = foot.clone().add(new Vector3(0, 1, tilt).setLength(length(i + 2)));
        const a = length(i),
            b = length(i + 1);
        const axis = socket.clone().sub(top);
        const span = axis.length();
        axis.normalize();
        if (span > a + b || span < Math.abs(a - b)) throw new Error("Unreachable hoof position");
        const along = 0.5 * (span + (a * a - b * b) / span);
        const bend = Math.sqrt(a * a - along * along);
        const pole = new Vector3(0.033 * side, 0, front ? -1 : 1).projectOnPlane(axis).normalize();
        const hinge = top.clone().addScaledVector(axis, along).addScaledVector(pole, bend);
        aim(i, top, hinge);
        aim(i + 1, hinge, socket);
        aim(i + 2, socket, foot);
        pose[i + 3].p.copy(foot);
        pose[i + 3].q.copy(rest[i + 3].q);
    }
}

const frames = 135;
const track = Buffer.alloc(frames * bones.length * 24);
const matrix = new Matrix4();
let cursor = 0;
for (let frame = 0; frame < frames; frame++) {
    const t = frame / 10;
    const feed = MathUtils.smoothstep(t, 6, 7.42) * (1 - MathUtils.smoothstep(t, 12.42, 13.5));
    const pose = sample(t, feed);
    plantFeet(pose, feed);
    for (const [i, {p, q, s}] of pose.entries()) {
        matrix.compose(p, q, s).multiply(boneInverses[i]);
        for (let row = 0; row < 3; row++)
            for (let col = 0; col < 4; col++) {
                const n = Math.round(matrix.elements[row + 4 * col] * 16384);
                if (!Number.isFinite(n)) throw new Error("Non-finite bone transform");
                cursor = track.writeInt16LE(n, cursor);
            }
    }
}

// 位置与法线共享原始缓冲区，按分量读取以跳过填充字节。
function pack(attr, bytes, scale = 1) {
    const data = Buffer.alloc(attr.count * attr.itemSize * bytes);
    let next = 0;
    for (let i = 0; i < attr.count; i++)
        for (let j = 0; j < attr.itemSize; j++) {
            const n = Math.round(attr.getComponent(i, j) * scale);
            next = attr === position ? data.writeInt16LE(n, next) : data.writeUIntLE(n, next, bytes);
        }
    return data;
}
const header = Buffer.alloc(16);
[position.count, index.count, bones.length, frames].forEach((value, i) => header.writeUInt32LE(value, i * 4));
writeFileSync(
    output || new URL("../src/forest/maps/roe.bin", import.meta.url),
    Buffer.concat([
        header,
        pack(index, 2),
        pack(position, 2, 32767),
        track,
        pack(skinIndex, 1),
        pack(skinWeight, 1, 255),
        pack(uv, 2, 65535),
    ])
);
