import {BufferAttribute, BufferGeometry, Mesh, MathUtils} from "three";
import roeData from "./maps/roe.bin";
import hareData from "./maps/hare.bin";
import {bend} from "./route.js";
import {encounter} from "./math.js";
import {ground} from "./ground.js";
import {Surface, v} from "./geometry.js";

// 狍鹿和白兔共用骨骼动画采样器，格式见 maps/SOURCES.md。
function rig(mat, data, kind, fps) {
    const raw = atob(data.split(",")[1]);
    const buffer = Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer;
    const [count, indices, bones, frames] = new Uint32Array(buffer, 0, 4);
    let offset = 16;
    function read(Type, size) {
        const view = new Type(buffer, offset, size);
        offset += view.byteLength;
        return view;
    }
    const geometry = new BufferGeometry();
    geometry.setIndex(new BufferAttribute(read(Uint16Array, indices), 1));
    const rest = read(Int16Array, 3 * count);
    const pose = new Float32Array(bones * 12);
    const track = read(Int16Array, frames * pose.length);
    const joints = read(Uint8Array, count * 4);
    const weights = read(Uint8Array, count * 4);
    geometry.setAttribute("uv", new BufferAttribute(read(Uint16Array, count * 2), 2, true));
    // 眼睛与鼻尖按静止姿态定位，低头、跃起时仍贴合蒙皮表面。
    geometry.setAttribute("pigment", new BufferAttribute(rest, 3, true));
    const effect = new BufferAttribute(new Uint8Array(count * 4), 4);
    for (let i = 0; i < count; i++) effect.setZ(i, kind);
    geometry.setAttribute("effect", effect);
    const position = new BufferAttribute(new Float32Array(count * 3), 3);
    geometry.setAttribute("position", position);
    const model = new Mesh(geometry, mat.solid);
    model.layers.enable(1);
    model.layers.enable(2);
    // 镜头经过草地后不再计算蒙皮。插值时先混合骨骼矩阵，每个顶点只需计算一次。
    function update(t, loopStart = 0, loopEnd = frames) {
        const frame = (t * fps) % frames;
        const a = Math.floor(frame),
            w = frame - a;
        const from = a * pose.length,
            to = (a + 1 === loopEnd ? loopStart : a + 1) * pose.length;
        for (let i = 0; i < pose.length; i++) {
            pose[i] = (track[from + i] * (1 - w) + track[to + i] * w) / 16384;
        }
        let bottom = 0;
        for (let i = 0; i < count; i++) {
            const x = rest[i * 3] / 32767,
                y = rest[i * 3 + 1] / 32767,
                z = rest[i * 3 + 2] / 32767;
            let px = 0,
                py = 0,
                pz = 0;
            for (let j = i * 4; j < i * 4 + 4; j++) {
                const k = 12 * joints[j],
                    f = weights[j] / 255;
                if (!f) continue;
                px += f * (pose[k] * x + pose[k + 1] * y + pose[k + 2] * z + pose[k + 3]);
                py += f * (pose[k + 4] * x + pose[k + 5] * y + pose[k + 6] * z + pose[k + 7]);
                pz += f * (pose[k + 8] * x + pose[k + 9] * y + pose[k + 10] * z + pose[k + 11]);
            }
            position.setXYZ(i, px, py, pz);
            bottom = Math.min(bottom, py);
        }
        position.needsUpdate = true;
        geometry.computeVertexNormals();
        return bottom * model.scale.y;
    }
    update(0);
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius *= 1.6;
    return {model, update};
}

// 每个落点都取自同一块林地。由路肩往前跳出半步，转向两棵老树之间，最后钻进灌木。
function flight(hare) {
    const notice = encounter(20.03, 29.8);
    const hops = [
        [0.41, bend(16.32) - 0.914, 16.03],
        [0.79, -1.47, 15.56],
        [1.12, -1.74, 14.89, 0.113],
        [1.48, -2.52, 14.25],
        [1.87, -3.42, 13.78],
        [2.18, -4.11, 13.46],
        [2.54, -4.75, 12.83],
        [2.91, -5.51, 12.19],
        [3.27, -6.24, 11.57],
    ];
    // 第二跳落在路肩的苔石上，其余落点贴合土坡。
    const heights = hops.map(([, x, z, rock = 0]) => ground(x, z) + rock);
    const up = v(0, 1, 0),
        normal = v();
    const {smoothstep, lerp} = MathUtils;
    const heading = (i) =>
        i === 0 ? 1.05 : Math.PI + Math.atan2(hops[i - 1][1] - hops[i][1], hops[i - 1][2] - hops[i][2]);
    const rabbit = hare.model;
    return (t, z) => {
        const elapsed = notice(t, z);
        rabbit.visible = z > 9 && elapsed < hops[hops.length - 1][0];
        if (!rabbit.visible) return;
        let index = 0;
        while (elapsed >= hops[index + 1][0]) index++;
        const [start, x0, z0] = hops[index],
            [end, x1, z1] = hops[index + 1];
        const phase = Math.max(0, (elapsed - start) / (end - start));
        const step = smoothstep(phase, 0.08, 0.91);
        const x = lerp(x0, x1, step),
            place = lerp(z0, z1, step);
        const turn = smoothstep(elapsed, index ? start : 0.246, start + (end - start) * 0.49);
        const yaw = lerp(heading(index), heading(index + 1), turn);
        // 低头吃草时先抬头警觉。跳跃取骨骼中的蹬地到前爪落地段，末帧接回蓄力姿势。
        const rest = (t - Math.max(0, elapsed)) % 4.31;
        const pose = lerp(rest, rest < 2 ? 0.37 : 3.75, smoothstep(elapsed, 0, 0.29));
        const feet = elapsed < start ? hare.update(pose) : hare.update((73 + phase * 7) / 16, 73, 80);
        const air = MathUtils.clamp((phase - 0.12) / 0.73, 0, 1);
        const lift = 4 * air * (1 - air) * (0.073 + 0.053 * Math.hypot(x1 - x0, z1 - z0));
        // 用前后脚之间的平均坡度对齐坡面，腾空时沿起落点之间的抛物线越过地面起伏。
        const radius = 0.14;
        normal.set(
            ground(x - radius, place) - ground(x + radius, place),
            2 * radius,
            ground(x, place - radius) - ground(x, place + radius)
        );
        rabbit.quaternion.setFromUnitVectors(up, normal.normalize());
        rabbit.rotateY(yaw);
        const y = lerp(heights[index], heights[index + 1], step);
        rabbit.position.set(x, Math.max(ground(x, place), y + lift) - feet, place);
    };
}

export function grazers(scene, mat) {
    const doe = rig(mat, roeData, Surface.fur, 10);
    // 鹿站在草坡上，身体顺坡前倾，四蹄的落点在烘焙动作时分别贴合地面。
    doe.model.position.set(6.16, ground(6.16, 26.58) + 0.043, 26.58);
    doe.model.rotation.set(0.15, -1.21, 0, "YXZ");
    doe.model.scale.setScalar(1.11);
    const hare = rig(mat, hareData, Surface.hare, 16);
    hare.model.scale.setScalar(0.91);
    const run = flight(hare);
    scene.add(doe.model, hare.model);
    return (t, z) => {
        doe.model.visible = z > 22;
        if (doe.model.visible) doe.update(t);
        run(t, z);
    };
}
