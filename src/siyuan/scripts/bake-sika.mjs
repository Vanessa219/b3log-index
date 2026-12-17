// 复用草坡上已经校正落蹄点的动画，生成夏毛梅花鹿。源模型与格式见 maps/SOURCES.md。
import {readFileSync, writeFileSync} from "node:fs";
import {MathUtils, Matrix4} from "three";

const maps = new URL("../src/forest/maps/", import.meta.url);
const source = readFileSync(new URL("roe.bin", maps));
const [vertices, indices, bones, frames] = new Uint32Array(source.buffer, source.byteOffset, 4);
// 移除原模型末尾两组狍角，梅花鹿的茸角在 grazers.js 中单独绑定到头骨。
const body = 3244, faces = 11712;
const triangles = new Uint16Array(source.buffer, source.byteOffset + 16, indices);
if (vertices !== 3937 || indices !== 13500 || triangles.some((id, i) => (i < faces) !== (id < body))) {
    throw new Error("Unexpected roe mesh layout");
}
const positions = 16 + 2 * indices;
const track = positions + 6 * vertices;
const joints = track + bones * frames * 24;
const weights = joints + 4 * vertices;
const uv = weights + 4 * vertices;
const rest = new Int16Array(source.buffer, source.byteOffset + positions, body * 3);
const {smoothstep, clamp} = MathUtils;
for (let i = 0; i < body; i++) {
    const p = 3 * i;
    const x = rest[p] / 32767, y = rest[p + 1] / 32767, z = rest[p + 2] / 32767;
    const neck = smoothstep(z, 0.14, 0.36) * (1 - smoothstep(z, 0.43, 0.57)) * smoothstep(y, 0, 0.2);
    const torso = smoothstep(y, -0.44, -0.14) * (1 - smoothstep(z, 0.18, 0.38));
    const tail = smoothstep(-z, 0.892, 0.921) * (1 - smoothstep(Math.abs(x), 0.035, 0.072));
    // 从后膝到飞节逐渐收窄，避免下段与小腿相接处出现突出的折角。
    const hock = smoothstep(-y, 0.29, 0.54) * (1 - smoothstep(-y, 0.56, 0.64))
        * smoothstep(z, -0.805, -0.59) * (1 - smoothstep(z, -0.47, -0.38));
    // 沿耳根到耳尖的轴线展开双耳，保留中段的宽度，外侧三分之一收成尖端。
    const outer = Math.abs(x) - 0.064, height = y - 0.61;
    const along = 0.58 * outer + 0.815 * height;
    const across = 0.815 * outer - 0.58 * height;
    const ear = smoothstep(along, 0, 0.044) * smoothstep(y, 0.59, 0.632) * (1 - smoothstep(z, 0.557, 0.59));
    const width = across * (0.93 - 0.48 * smoothstep(along, 0.134, 0.246));
    const reach = along * 0.97 + 0.009 * smoothstep(along, 0.21, 0.233);
    const muzzle = smoothstep(z, 0.744, 0.915);
    const shape = [
        x * (1 + 0.12 * neck + 0.06 * torso + 0.28 * tail - 0.14 * muzzle)
            + Math.sign(x) * ear * (0.88 * reach + 0.475 * width - outer),
        y + ear * (0.475 * reach - 0.88 * width - height) - 0.019 * torso * smoothstep(-y, 0.08, 0.26)
            - 0.072 * tail * (1 - smoothstep(y, -0.03, 0.08)) + 0.114 * hock - 0.11 * (y - 0.398) * muzzle,
        z + 0.035 * neck - 0.025 * tail + ear * (0.112 * along + 0.32 * Math.abs(width)),
    ];
    for (let k = 0; k < 3; k++) rest[p + k] = Math.round(32767 * clamp(shape[k], -1, 1));
}

// 站立时伸颈抬颏，低头前渐渐回到原来的啃草轨迹。眼、耳和茸角随头骨一起运动。
const transforms = new Int16Array(source.buffer, source.byteOffset + track, bones * frames * 12);
for (let frame = 0; frame < frames; frame++) {
    const raised = 1 - smoothstep(frame, 60, 74) + smoothstep(frame, 124, 135);
    const glance = 1 - smoothstep(frame, 4, 23) + smoothstep(frame, 38, 59);
    for (const bone of [4, 5, 6, 7, 8, 9]) {
        const amount = raised * (bone === 4 ? 0.36 : 1);
        const offset = (frame * bones + bone) * 12;
        const pose = new Matrix4().set(...Array.from(transforms.subarray(offset, offset + 12), x => x / 16384), 0, 0, 0, 1);
        pose.multiply(new Matrix4().makeTranslation(0, 0.26, 0.32))
            .multiply(new Matrix4().makeRotationX(-0.31 * amount))
            .multiply(new Matrix4().makeTranslation(0, -0.26, -0.32));
        pose.multiply(new Matrix4().makeTranslation(0, 0.52, 0.53))
            .multiply(new Matrix4().makeRotationY(0.48 * glance * amount * (bone < 6 ? 0.47 : 1)))
            .multiply(new Matrix4().makeTranslation(0, -0.52, -0.53));
        transforms.set(pose.transpose().elements.slice(0, 12).map(x => Math.round(x * 16384)), offset);
    }
}
writeFileSync(new URL("sika.bin", maps), Buffer.concat([
    Buffer.from(new Uint32Array([body, faces, bones, frames]).buffer),
    source.subarray(16, 16 + 2 * faces),
    Buffer.from(rest.buffer, rest.byteOffset, rest.byteLength),
    source.subarray(track, joints),
    source.subarray(joints, joints + body * 4),
    source.subarray(weights, weights + body * 4),
    source.subarray(uv, uv + body * 4),
]));
