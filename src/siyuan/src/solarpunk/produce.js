import {tau, random} from "../forest/math.js";
import {finish, v} from "./geometry.js";
import {blade, dye, sheet} from "./bouquets.js";
import {fruit} from "./goods.js";

const {sin, cos, sqrt} = Math;
const {orchard} = finish;

// 瓜纹沿果蒂方向生长。展面上留一只切开的西瓜，瓜皮、白瓤和籽各有自己的轮廓。
function melon(b, p, r, phase, open) {
    const axis = open ? v(-0.91, 0.36, 0.209).normalize() : v(0.461 * cos(phase), 1, 0.417 * sin(phase)).normalize();
    const side = v(0, 0, 1).cross(axis).normalize();
    const across = axis.clone().cross(side);
    const center = p.clone().add(v(open ? -0.042 : 0, r * (open ? 1 : 1.036), 0));
    const at = (a, d, h) => center.clone().addScaledVector(axis, h)
        .addScaledVector(side, d * cos(a)).addScaledVector(across, d * sin(a));
    const sections = open ? 10 : 20;
    const hue = dye(0x658c32, 0x98ac4e, 0.54 + 0.381 * sin(phase));
    b.loft(sections + 1, 36, (i, j) => {
        const t = Math.PI * (i / 20 - 0.5);
        const a = phase + j * tau / 36;
        const width = i === 0 || i === 20 ? 0 : r * cos(t) * (1 + 0.009 * sin(a * 5));
        return at(a, width, r * 1.041 * sin(t));
    }, () => [hue, finish.rind], (i) => i / 20);
    if (!open) {
        b.rod(at(0, 0, r * 1.018), at(0, 0.009, r * 1.158), 0.004, 0x716836, 0, 0.0028, 7);
        return;
    }
    const rings = [1, 0.948, 0.866, 0.815, 0.741, 0.31, 0];
    const flesh = [0x729234, 0xe6e8a9, 0xffbca4, 0xf75b51, 0xe4292e, 0xfd4143];
    b.loft(rings.length, 36, (i, j) => {
        const a = phase + j * tau / 36;
        return at(a, r * rings[i] * (1 + 0.009 * sin(a * 5)), 0.002 * (1 - rings[i]));
    }, (i) => [flesh[i], finish.wax]);
    for (let i = 0; i < 18; i++) {
        const a = phase + tau * i / 18;
        const q = at(a, r * (0.546 + 0.149 * sin(3 * a) + 0.056 * sin(i * 2.2)), 0.001);
        b.ball(q.x, q.y, q.z, 0.0019, 0.005, 0.0028, i % 7 ? 0x45241b : 0xf7c89a, orchard, 7);
    }
}

function pumpkin(b, p, r, phase) {
    // 果瓣数量、果蒂偏心和成熟度各自变化，每瓣仍沿同一条沟着色。
    const ribs = 7 + Math.floor(3 * phase / tau);
    const h = r * (0.711 + 0.127 * sin(phase * 3));
    const stem = v(0.027 * cos(phase), 0, 0.027 * sin(phase));
    b.loft(15, ribs * 6, (i, j) => {
        const t = Math.PI * (i / 14 - 0.5), a = j * tau / (ribs * 6);
        const groove = cos(ribs * a);
        const width = i === 0 || i === 14 ? 0 : r * Math.pow(cos(t), 0.653) * (1 + groove * 0.078);
        const y = p.y + h * (0.845 + sin(t) * (1 - 0.23 * sin(t) ** 14));
        const u = a + phase + 0.044 * sin(6 * t + a * 3);
        return v(p.x + width * cos(u), y, p.z + width * sin(u)).addScaledVector(stem, i / 14);
    }, (i, j) => [dye(0xffb63e, 0xbf461b, 0.49 - 0.32 * cos((j + 0.5) * tau / 6) + 0.18 * sin(phase)), orchard]);
    const base = p.clone().add(stem).add(v(0, h * 1.52, 0));
    const tip = base.clone().add(v(0.021 * cos(phase), 0.041 + 0.009 * sin(phase), 0.02 * sin(phase)));
    b.rod(base, tip, r * 0.151, 0x726c2a, 0, r * 0.069);
}

// 按每颗菜的倾角求最低点，贴着筐底侧放。茄身略弯，彩椒各瓣高度与果柄方向各不相同。
function pepper(b, p, aubergine, rng) {
    const tilt = aubergine ? 0.931 + 0.488 * rng() : 0.052 + rng() ** 2 * 1.364;
    const yaw = aubergine ? 0.084 + 0.598 * rng() : rng() * tau;
    const axis = v(sin(tilt) * cos(yaw), cos(tilt), sin(tilt) * sin(yaw));
    const side = v(-sin(yaw), 0, cos(yaw));
    const normal = side.clone().cross(axis);
    const height = (aubergine ? 0.199 : 0.14) * (0.893 + 0.17 * rng());
    const radius = (aubergine ? 0.057 : 0.063) * (0.952 + 0.086 * rng());
    const turn = rng() * tau, lobes = rng() > 0.421 ? 4 : 3;
    const count = lobes * 6;
    const colors = [0xc82912, 0xe7ac09, 0xd34d0a, 0x9c1914, 0x6d9222];
    const color = aubergine ? dye(0x231330, 0x653771, rng()) : colors[Math.floor(colors.length * rng())];
    const widths = aubergine ? [0, 0.64, 0.902, 1, 0.97, 0.854, 0.73, 0.61, 0.435, 0.27, 0] :
        [0, 0.64, 0.789, 0.813, 0.824, 0.933, 0.978, 0.912, 0.681, 0.37, 0];
    const heights = aubergine ? [0, 0.042, 0.123, 0.238, 0.388, 0.483, 0.657, 0.76, 0.91, 0.978, 1] :
        [0.074, 0.011, 0.074, 0.231, 0.45, 0.632, 0.818, 0.951, 0.998, 0.908, 0.755];
    const bend = radius * (rng() - 0.482);
    const curve = (t) => p.clone().addScaledVector(axis, height * t).addScaledVector(side, bend * t * t);
    const radial = (a) => normal.clone().multiplyScalar(sin(a)).addScaledVector(side, cos(a));
    let base = 0;
    const rings = heights.map((h, i) => Array.from({length: count}, (_, j) => {
        const a = j * tau / count;
        const fold = cos(lobes * a + 0.401 * h);
        const r = radius * widths[i] * (1 + (aubergine ? 0.017 : 0.107) * fold);
        const rib = !aubergine && i && i !== 10 ? fold * (h - 0.5) * 0.057 : 0;
        const q = curve(h + rib).addScaledVector(radial(a + turn), r);
        base = Math.min(base, q.y - p.y);
        return q;
    }));
    b.loft(rings.length, count, (i, j) => {
        const point = rings[i][j];
        point.y -= base;
        return point;
    }, (i) => [aubergine && i >= 8 ? 0x537243 : color, finish.wax]);
    const top = curve(aubergine ? 0.958 : 0.827);
    top.y -= base;
    const end = top.clone().addScaledVector(axis, 0.052).addScaledVector(side, 0.012);
    b.rod(top, end, 0.009, 0x50682b, 0, 0.005, 7);
    for (let i = 0; i < 5; i++) {
        const dir = radial(turn + i * tau / 5).multiplyScalar(aubergine ? 0.029 : 0.03);
        dir.addScaledVector(axis, aubergine ? -0.026 : 0.011);
        blade(b, top, dir, 0.011, 0.004, 0x6e8336);
    }
}

function grapes(b, p, pale, rng) {
    const tint = pale ? [0x789337, 0xbccf52] : [0x1c1630, 0x713361];
    const skew = 0.104 * (rng() - 0.5);
    const start = rng() * tau;
    for (let j = 0; j < 52; j++) {
        const a = start + 2.4 * j, t = j / 52;
        const w = 0.021 + 0.038 * sin(Math.PI * t) + 0.013 * t;
        const r = 0.0162 + 0.0067 * rng();
        b.ball(p.x + (t - 0.5) * 0.184 - 0.29 * w * cos(a), p.y + 0.057 + 0.045 * t + w * cos(a),
            p.z + w * sin(a) + (t - 0.5) * skew, r, 1.097 * r, r, dye(...tint, rng()), finish.wax, 8);
    }
    const stem = p.clone().add(v(0.09, 0.101, skew * 0.5));
    const end = stem.clone().add(v(0.006, 0.054, 0.022));
    b.rod(stem, end, 0.0037, 0x7c642c, 0, 0.0021, 5);
    if (rng() > 0.51) blade(b, end, v(-0.054, -0.037, -0.075), 0.035, 0.019, 0x617233, -0.69, true);
}

function lettuce(b, center, red, rng) {
    const phase = tau * rng();
    const h = 0.092 + rng() * 0.021, radius = 0.108 + 0.013 * rng();
    const core = red ? 0xc28eaa : 0xd7e394;
    const base = red ? 0x542b50 : dye(0x205722, 0x4d861b, rng());
    const heart = dye(base, core, red ? 0.26 : 0.571);
    b.ball(center.x, center.y + h, center.z, radius * 0.814, h * 0.961, radius * 0.814, heart, finish.blade, 15);
    // 从菜心外侧向上包覆。皱褶往叶缘变密，叶尖向外翻，外围叶低而舒展。
    for (let i = 0; i < 14; i++) {
        const inner = i / 14;
        const a = phase + i * 2.4;
        const color = dye(base, core, inner * (red ? 0.383 : 0.673) + rng() * 0.117);
        const top = 0.136 + 1.571 * inner + rng() * 0.194;
        const phase1 = rng() * tau, phase2 = rng() * tau;
        const curl = red ? 0.034 : 0.154;
        sheet(b, finish.blade, 8, 14, (t, s) => {
            const frill = sin(16 * s + phase1 + t * 1.57) * 0.683 + cos(28 * s + phase2 + t) * 0.317;
            const tilt = top - s * s * 0.36 + t * t * frill * curl;
            const phi = -1.46 + t * (1.46 + tilt);
            const theta = a + s * (0.567 + 0.432 * inner + 0.411 * sin(2.423 * t)) + t * 0.22;
            const edge = t ** 4 * (0.169 * (1 - inner) + curl * frill);
            const width = radius * ((1.079 - 0.186 * inner) * cos(phi) + edge);
            const y = h * (1 + sin(phi) * (1.016 + 0.041 * inner) + edge * 0.534);
            return v(center.x + width * cos(theta), center.y + y, center.z + width * sin(theta));
        }, (t) => dye(red ? 0xdab2ca : 0xd8e4a2, color, Math.min(1, t * 1.71)));
    }
}

function bundle(b, p, carrots, rng) {
    const tone = carrots ? [0xcb4813, 0xff9827] : [0x44632c, 0x95ae52];
    const lean = 0.092 * (rng() - 0.5), rise = rng() * 0.039;
    for (let i = 0; i < (carrots ? 7 : 16); i++) {
        const a = 2.4 * i;
        const r = sqrt(i) * (carrots ? 0.026 : 0.016);
        const root = p.clone().add(v(cos(a) * r, 0, sin(a) * r));
        const top = root.clone().add(v(0.079 + 0.481 * r * cos(a), 0.192 + 0.051 * rng() + rise, lean + r * 0.524 * sin(a)));
        b.rod(root, top, carrots ? 0.005 : 0.012, dye(...tone, rng()), orchard, carrots ? 0.024 : 0.009, 8);
        if (carrots) {
            b.ball(top.x, top.y, top.z, 0.024, 0.013, 0.024, 0xf28518, orchard, 7);
            blade(b, top, v(0.079 * cos(a), 0.042 + 0.062 * rng(), 0.087 * sin(a)), 0.013, 0.028, 0x719733);
        } else {
            b.ball(top.x, top.y + 0.006, top.z, 0.012, 0.026, 0.012, i % 2 ? 0x547036 : 0x60434c, orchard, 7);
            for (let k = 0; k < 3; k++) {
                const t = a + k * 2.09;
                const q = top.clone().add(v(0.007 * cos(t), -0.011 + 0.006 * k, 0.007 * sin(t)));
                blade(b, q, v(0.007 * cos(t), 0.024, 0.007 * sin(t)), 0.0065, 0, 0x7d8247);
            }
        }
    }
    const y = 0.087 + rise * 1.051;
    const band = (h) => p.clone().add(v(0.312 * h, h, lean * h * 4.156));
    b.rod(band(y), band(y + 0.021), 0.086, carrots ? 0xcda660 : 0x743a55, 0, 0.091, 18);
}

// 火龙果的苞片从果皮内侧长出，基部抱紧果实，尖端向后卷起。
function pitaya(b, p, rng) {
    const r = 0.054 + rng() * 0.009;
    const h = r * (1.186 + 0.161 * rng());
    const yaw = tau * rng(), tilt = (rng() - 0.5) * 1.036;
    const axis = v(cos(yaw) * sin(tilt), cos(tilt), sin(yaw) * sin(tilt));
    const center = p.clone().add(v(0, Math.hypot(r * sin(tilt), h * cos(tilt)), 0));
    const color = rng() < 0.286 ? 0xe9ad16 : dye(0xda2356, 0xf64b81, rng());
    const hinge = v(-sin(yaw), 0, cos(yaw));
    const u = v(1, 0, 0).applyAxisAngle(hinge, -tilt), w = v(0, 0, 1).applyAxisAngle(hinge, -tilt);
    const at = (a, lat, width) => {
        const d = r * cos(lat) * width;
        return center.clone().addScaledVector(axis, h * sin(lat)).addScaledVector(u, d * cos(a)).addScaledVector(w, d * sin(a));
    };
    const latitude = (i) => (i / 10 - 0.5) * Math.PI;
    b.loft(11, 16, (i, j) => at(j * tau / 16, latitude(i), i === 0 || i === 10 ? 0 : 1), () => [color, orchard]);
    for (let i = 0; i < 19; i++) {
        const a = yaw + 2.4 * i;
        const lat = (i - 7) * 0.113;
        const curl = 0.009 + 0.014 * rng();
        const direction = v(cos(a), 0.484 + Math.max(0, lat), sin(a));
        sheet(b, finish.blade, 4, 2, (t, s) => {
            const span = (0.356 + 0.183 * sin(3.56 * t)) * (1 - 0.894 * t);
            const phi = Math.min(1.46, lat + 0.481 * t);
            const q = at(a + s * span, phi, 0.947 + 0.199 * sin(t * 2.46) - s * s * 0.084);
            return q.addScaledVector(direction, t ** 3 * curl);
        }, (t) => dye(color, 0x92ae35, t * t));
    }
}

function trayFruit(b, p, id, rng, scale) {
    if (id === 6) pitaya(b, p, rng);
    else fruit(b, p.x, p.y, p.z, id === 4 ? 2 : 0, rng, scale);
}

// 三排货筐各有不同的堆放方式，高层在后，零散的果实压在下层空隙中。
export function fillTray(b, front, y, z, id) {
    const rng = random(1489 + id * 169);
    const smallFruit = id >= 4 && id < 7;
    const count = [3, 3, 6, 6, 6, 6, 6, 5, 4, 3, 4, 3][id];
    const rows = smallFruit || id === 3 ? 3 : 2;
    const pitch = 0.874 / count;
    for (let row = 0; row < rows; row++) {
        const step = 0.474 / rows;
        const x = front + (row + 0.5) * step;
        const rise = row * (rows === 3 ? 0.043 : id === 8 || id === 10 ? 0.031 : 0.072);
        if (row) b.box(x, y + rise / 2, z, step, rise, 0.887, 0x34402b);
        for (let j = 0; j < count; j++) {
            const p = v(x + 0.031 * (rng() - 0.42), y + rise,
                z + pitch * (j + 0.5 - count / 2) + 0.036 * (rng() - 0.5));
            if (id === 0) melon(b, p, 0.105 + 0.018 * rng(), rng() * tau, row === 0 && j === 1);
            else if (id === 1) pumpkin(b, p, 0.105 + 0.018 * rng(), rng() * tau);
            else if (id < 4) {
                p.x -= id === 2 ? 0.059 : 0.016;
                pepper(b, p, id === 2, rng);
            }
            else if (smallFruit) trayFruit(b, p, id, rng, 1.273);
            else if (id === 7) grapes(b, p, j >= 3, rng);
            else if (id === 8 || id === 10) bundle(b, p, id === 8, rng);
            else lettuce(b, p, id === 9 && (j !== 0 || row === 1), rng);
        }
    }
    if (id === 7) {
        for (const offset of [-0.31, -0.112, 0.192])
            grapes(b, v(front + 0.235, y + 0.153, z + offset), offset > 0, rng);
    } else if (smallFruit) {
        for (let j = 0; j < count - 1; j++) {
            if (rng() < 0.137) continue;
            const x = front + (j % 2 ? 0.169 : 0.326);
            trayFruit(b, v(x, y + (j % 2 ? 0.098 : 0.143), z + pitch * (j + 1 - 0.5 * count)), id, rng, 1.23);
        }
    }
}
