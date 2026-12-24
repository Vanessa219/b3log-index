import {random, tau} from "../forest/math.js";
import {finish, v} from "./geometry.js";
import {print} from "./packaging.js";

const {cos, sin, sqrt, PI} = Math;
const bronze = 0xb58752;
const green = 0x416336;

// 直接在原色上插值，花喉到花缘不共用一种颜色。
export function dye(a, b, f) {
    const mix = (shift) => Math.round(((a >> shift) & 255) * (1 - f) + ((b >> shift) & 255) * f);
    return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

// 双曲面薄片。相邻格共享顶点，整片的切线由弯折后的边界和中脉共同决定。
export function sheet(b, type, rows, columns, at, tone) {
    const stride = columns + 1;
    const points = [];
    for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= columns; j++) points.push(at(i / rows, (2 * j) / columns - 1));
    let index = b.xyz.length / 3;
    const tangent = v(), along = v();
    for (let i = 0; i <= rows; i++) {
        const color = tone(i / rows);
        for (let j = 0; j <= columns; j++, index++) {
            const k = i * stride + j;
            tangent.subVectors(points[j === columns ? k : k + 1], points[j === 0 ? k : k - 1]);
            along.subVectors(points[i === rows ? k : k + stride], points[i === 0 ? k : k - stride]);
            b.point(points[k], tangent.cross(along).normalize(), color, type, j / columns, i / rows);
            if (i < rows && j < columns)
                b.faces.push(index, index + 1, index + stride, index + stride, index + 1, index + stride + 1);
        }
    }
}

// 叶柄到叶尖的曲线决定下垂和扭转，折痕处的法线随叶面逐渐转动。
export function blade(b, root, reach, width, arch, color, roll = 0, round = false) {
    const side = v(-reach.z, 0, reach.x).normalize();
    const axis = reach.clone().normalize();
    side.applyAxisAngle(axis, roll);
    const normal = axis.clone().cross(side);
    const short = reach.lengthSq() < 0.012 && !round;
    sheet(b, finish.blade, short ? 5 : 8, short ? 2 : 4, (t, s) => {
        const span = width * (0.017 + Math.pow(sin(PI * t), round ? 0.44 : 0.85)) * (1.13 - 0.28 * t);
        const p = root.clone().addScaledVector(reach, t);
        p.y += arch * 4 * t * (1 - t);
        p.addScaledVector(side, s * span);
        return p.addScaledVector(normal, (0.27 * Math.abs(s) + 0.41 * s * (t - 0.5)) * span);
    }, (t) => dye(dye(0x18311c, color, 0.61), dye(color, 0xf6ee87, 0.17), t));
}

function frame(axis) {
    const tangent = v(0, 0, 1).cross(axis).normalize();
    const side = axis.clone().cross(tangent);
    return (a) => tangent.clone().multiplyScalar(cos(a)).addScaledVector(side, sin(a));
}

// 一片花瓣沿花心的径向张开，花缘向两侧卷起，尖端回垂。
function petal(b, root, N, dir, length, width, rise, curl, heart, edge, twist, round = false, small = false) {
    const side = N.clone().cross(dir);
    sheet(b, finish.petal, small ? 3 : 7, small ? 2 : 5, (t, s) => {
        const span = width * (0.025 + Math.pow(sin(PI * Math.pow(t, 1.23)), round ? 0.456 : 0.79));
        const h = rise * t + 4 * t * (1 - t) * curl + span * (0.32 * s * s + twist * t * s);
        return root.clone().addScaledVector(dir, t * length - span * 0.16 * s * s)
            .addScaledVector(side, span * s).addScaledVector(N, h);
    }, (t) => dye(heart, edge, sqrt(t)));
}

function lilium(b, p, N, radius, twist, rng) {
    const dir = frame(N);
    const blush = rng() < 0.44;
    for (let i = 0; i < 6; i++) {
        const d = dir(twist + tau * i / 6);
        const edge = i % 2 ? (blush ? 0xfca6aa : 0xffdeb8) : 0xfff6de;
        petal(b, p, N, d, radius * (0.89 + 0.2 * rng()), radius * (i % 2 ? 0.319 : 0.41),
            radius * (0.23 + (i % 2) * 0.32 + 0.117 * rng()), 0.29 * radius, blush ? 0xaa264e : 0xd95c35, edge, rng() - 0.5);
        const stamen = p.clone().addScaledVector(N, radius * (0.61 + 0.13 * rng())).addScaledVector(d, radius * 0.224);
        b.rod(p, stamen, 0.0013, 0xfde3a0, finish.petal, 0.00085, 4);
        b.ball(stamen.x, stamen.y, stamen.z, 0.0039, 0.007, 0.0031, 0x923d16, finish.petal, 6);
    }
}

function ranunculus(b, p, N, radius, turn, rng) {
    const radial = frame(N);
    const hue = rng() < 0.53 ? [0xc74057, 0xffbdad] : [0xdd6236, 0xffe5c8];
    // 外层反卷，内层抱拢，花心由逐渐收窄的花瓣填满。
    for (let layer = 0; layer < 6; layer++) {
        const count = [6, 7, 6, 5, 4, 3][layer];
        const inner = layer / 5;
        const r = radius * (1 - inner * 0.899);
        for (let j = 0; j < count; j++) {
            const a = turn + layer * 2.4 + j * tau / count + 0.17 * rng();
            const mid = dye(hue[0], 0xf28267, 0.39 * rng());
            const edge = dye(hue[1], 0xffbca1, rng() * 0.32);
            const extra = rng() * 0.203;
            sheet(b, finish.petal, 6, 7, (t, s) => {
                const fold = sin(t * 2.719);
                const flared = (0.5 + 0.77 * sqrt(t)) * (1 - 0.156 * t ** 7);
                const angle = a + flared * s * 5.2 / count + (0.426 + inner * 0.91) * t;
                const edge = (0.066 * sin(5.5 * s + a) - 0.287 * s * s + 0.138 * s) * t;
                const height = radius * (t * (0.54 + 0.401 * inner + extra) + fold * 0.314 +
                    edge * (0.93 - 0.66 * inner) + 0.09 * inner);
                const span = r * (0.081 + 0.61 * fold + (0.629 - inner * 0.331) * t ** 3 +
                    s * (0.106 + 0.21 * t) + 0.053 * t * sin(7.6 * s));
                return p.clone().addScaledVector(N, height).addScaledVector(radial(angle), span);
            }, (t) => dye(mid, edge, (1 - 0.548 * inner) * t));
        }
    }
}

function sunburst(b, p, N, radius, twist, rng) {
    const dir = frame(N);
    for (let i = 0; i < 33; i++) {
        const d = dir(twist + tau * i / 33);
        const center = p.clone().addScaledVector(d, radius * 0.191);
        petal(b, center, N, d, radius * (0.631 + 0.228 * rng()), radius * 0.122,
            radius * ((i % 2) * 0.2 + 0.134 * rng() - 0.12), radius * 0.107, 0xbb430d,
            i % 2 ? 0xffdf4a : 0xffb90c, rng() - 0.5, true);
    }
    for (let i = 0; i < 62; i++) {
        const r = sqrt(i / 62);
        const q = p.clone().addScaledVector(dir(2.4 * i), radius * r * 0.308)
            .addScaledVector(N, (0.184 - 0.09 * r * r) * radius);
        const size = 0.054 * radius;
        b.ball(q.x, q.y, q.z, size, size, size, r < 0.67 ? 0x502816 : r < 0.87 ? 0x85401a : 0xc97416, 0, 5);
    }
}

function hydrangea(b, p, N, radius, turn, rng) {
    const dir = frame(N);
    const hue = rng() > 0.4 ? [0x583777, 0xbbadff] : [0x2b438b, 0xa6cfff];
    for (let j = 0; j < 57; j++) {
        const a = turn + 2.4 * j + 0.25 * rng();
        const level = 1 - j / 44;
        const n = N.clone().multiplyScalar(level).addScaledVector(dir(a), sqrt(1 - level * level));
        const q = p.clone().addScaledVector(n, radius * (0.671 + 0.194 * rng()));
        const curl = frame(n);
        const edge = dye(hue[1], 0xfff9f4, rng() * 0.227);
        for (let k = 0; k < 4; k++)
            petal(b, q, n, curl(a + 0.5 * PI * k), 0.261 * radius, 0.137 * radius, (0.053 + 0.092 * rng()) * radius, 0.002,
                hue[0], edge, 0.14, true, true);
        b.ball(q.x, q.y, q.z, 0.0036, 0.0036, 0.0036, 0xeae7af, finish.petal, 4);
    }
}

function spray(b, root, angle, height, rng) {
    let last = root;
    const span = 0.139 + 0.114 * rng();
    const leafy = height < 0.437;
    const reach = (t) => v(root.x + span * cos(angle) * t, root.y + height * (t + 0.216 * sin(3.13 * t)), root.z + span * sin(angle) * t);
    for (let j = 1; j <= 8; j++) {
        const point = reach(j / 8);
        b.rod(last, point, 0.0021, 0x57764a, 0, 0.0014, 4);
        last = point;
        if (leafy) {
            for (const sign of [-1, 1]) {
                const a = angle + sign * (0.868 + 0.57 * rng());
                blade(b, point, v(0.057 * cos(a), 0.036 * rng(), 0.057 * sin(a)),
                    0.028, 0.014, dye(0x387667, 0xafd290, rng() * 0.694), rng() - 0.5, true);
            }
        } else if (j >= 4) {
            const a = angle + j * 2.4;
            const tip = point.clone().add(v(0.084 * cos(a), 0.039 + rng() * 0.044, 0.084 * sin(a)));
            b.rod(point, tip, 0.0017, 0x5a773c, 0, 0.001, 4);
            for (let i = 0; i < 5; i++) {
                const u = i * 2.4;
                const q = tip.clone().add(v(0.017 * cos(u), 0.028 * rng(), 0.022 * sin(u)));
                b.rod(tip, q, 0.001, 0x84a05e, 0, 0.0007, 3);
                b.ball(q.x, q.y, q.z, 0.007, 0.009, 0.007, 0xfff4d8, finish.petal, 5);
            }
        }
    }
}

export function bouquets(b, z) {
    const rng = random(937);
    const kinds = [lilium, hydrangea, ranunculus, sunburst];
    for (let k = 0; k < 4; k++) {
        const rear = k % 2;
        const x = 3.564 + 0.548 * rear;
        const c = z + 1.405 + Math.floor(k / 2) * 0.658 + (rear ? 0.067 : 0);
        const base = 0.244 + rear * 0.274 + (k > 1 ? 0.073 : 0);
        const tone = [0x1a4f47, 0x52716c, 0xdee2ca, 0x184740][k];
        // 柜体止于木板厚度的中间，避免两层顶面重合时随视角闪烁。
        const thickness = 0.036, cabinet = base - thickness / 2;
        b.casing(x, cabinet / 2, c, 0.522, cabinet, 0.586, 0.034, 0x283837);
        b.casing(x, cabinet, c, 0.533, thickness, 0.607, 0.011, bronze, finish.timber);
        b.lathe(x, c, [
            [0.146, 0.002, 0x282b2a], [0.164, 0.008, tone], [0.17, 0.039, tone],
            [0.174, 0.047, bronze], [0.174, 0.053, tone], [0.221, 0.428, tone],
            [0.227, 0.439, bronze], [0.229, 0.446, 0xe2b778], [0.219, 0.451, 0x836449],
            [0.211, 0.443, 0x20352c], [0.202, 0.391, 0x131f19], [0, 0.387],
        ].map(([r, y, col]) => [r, base + y, col, finish.porcelain]), 32);
        for (const side of [-1, 1]) {
            const h = base + 0.365;
            const pin = v(x, h, c + side * 0.214);
            b.rod(pin, pin.clone().add(v(0, 0, side * 0.02)), 0.013, bronze, finish.chrome, 0.016);
            let last = pin.clone().add(v(0, 0, side * 0.012));
            for (let j = 1; j <= 14; j++) {
                const a = tau * j / 14;
                const next = v(x + 0.052 * sin(a), h + 0.052 * (cos(a) - 1), c + side * 0.226);
                b.rod(last, next, 0.004, bronze, finish.chrome, 0.004, 5);
                last = next;
            }
        }
        for (let j = 0; j < 17; j++) {
            const a = 2.4 * j + k;
            const from = v(x + 0.097 * cos(a), base + 0.397, c + 0.097 * sin(a));
            const r = 0.139 + rng() * 0.132;
            blade(b, from, v(r * cos(a), 0.049 + rng() * 0.366, r * sin(a)), 0.025 + rng() * 0.029,
                0.07 + 0.176 * rng(), dye(0x225238, 0x8ba438, rng() * 0.733), rng() - 0.5);
        }
        for (let j = 0; j < 8; j++) {
            const a = j * 2.4 + 0.763 * k;
            const stem = v(x + 0.063 * cos(a), base + 0.383, c + 0.064 * sin(a));
            spray(b, stem, a, j % 3 === 0 ? 0.463 + 0.09 * rng() : 0.101 + 0.188 * rng(), rng);
        }
        const count = [9, 6, 11, 7][k];
        const start = rng() * tau;
        for (let j = 0; j < count; j++) {
            const a = 2.4 * j + start;
            const spread = sqrt((j + 0.12) / count);
            const r = spread * 0.243;
            const rise = 0.782 + 0.158 * (1 - spread) + 0.15 * rng();
            const root = v(x + 0.067 * cos(a), base + 0.375, c + 0.066 * sin(a));
            const top = v(x + r * cos(a), base + rise, c + r * sin(a));
            const n = v(-0.583 + 0.643 * spread * cos(a), 0.851 + rng() * 0.41 - 0.47 * spread, 0.866 * spread * sin(a));
            if (k === 3) n.x -= 0.41 + 0.74 * rng();
            n.normalize();
            let last = root;
            for (let i = 1; i <= 5; i++) {
                const t = i / 5;
                const point = root.clone().lerp(top, t);
                point.x -= sin(t * PI) * 0.036 * cos(a);
                point.z -= sin(t * PI) * 0.03 * sin(a);
                b.rod(last, point, 0.0048 - 0.00051 * i, green, 0, 0.0045 - 0.00051 * i, 6);
                if (i === 1 || i === 3) {
                    const angle = a + i * 1.571;
                    blade(b, point, v(0.107 * cos(angle), 0.063 + 0.048 * rng(), 0.138 * sin(angle)), k ? 0.032 : 0.017,
                        0.026, j % 2 ? 0x488446 : 0x5b8a37, 0.61, k !== 0);
                }
                last = point;
            }
            const radius = [0.105, 0.132, 0.086, 0.118][k] * (0.758 + 0.317 * rng());
            kinds[k](b, top, n, radius, a, rng);
        }
        if (!rear) {
            print(b, "flower", x - 0.262, base / 2, c, 0.267, 0.06);
            b.casing(x - 0.21, base + 0.312, c, 0.027, 0.093, 0.207, 0.009, 0x142523);
            print(b, "tag" + (16 + k / 2), x - 0.225, base + 0.312, c, 0.191, 0.082);
        }
    }
}
