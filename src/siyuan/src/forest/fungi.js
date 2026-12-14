import data from "./maps/fungi.bin";
import {Surface, v} from "./geometry.js";

const bytes = Uint8Array.from(atob(data.split(",")[1]), (c) => c.charCodeAt(0));
const raw = new Uint16Array(bytes.buffer);
const signed = new Int16Array(bytes.buffer);
const second = 2 + raw[0] * 8 + raw[1];
const up = v(0, 1, 0);

// 菌伞和菌褶保留独立法线。随所在的地块一起绘制，无需增加逐株的绘制调用。
export function mushroom(patch, base, scale, angle, bolete) {
    let start = bolete ? second : 0;
    const count = raw[start++],
        indices = raw[start++];
    const offset = patch.solid.xyz.length / 3;
    const p = v(),
        n = v();
    const tone = bolete ? 0xffefce : 0xfff7eb;
    for (let i = 0; i < count; i++) {
        p.fromArray(signed, start)
            .multiplyScalar(scale / 131072)
            .applyAxisAngle(up, angle);
        const exposure = Math.min(1, Math.max(0, p.y / (0.108 * scale)));
        p.add(base);
        n.fromArray(signed, start + 3)
            .normalize()
            .applyAxisAngle(up, angle);
        const u = (Number(bolete) + raw[start + 6] / 65535) * 0.5;
        patch.solid.vertex(p, n, u, raw[start + 7] / 65535, tone, 1, exposure, 0, Surface.fungus);
        start += 8;
    }
    for (let i = 0; i < indices; i++) patch.solid.indices.push(offset + raw[start++]);
}
