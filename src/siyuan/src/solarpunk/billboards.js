import {Block, finish, steel, v} from "./geometry.js";

const {sin, cos, sqrt, PI} = Math;
const black = 0x18222d, graphite = 0x303d46;
const trim = [0xe7f6ff, 0x76d7f9, 0xf8a898, 0xffcf82, 0x93f8dd, 0xffc361, 0xffcc79, 0xe5dda1, 0xa7a9fe];

// 按屏幕展开长度布置模组，转角的直板与圆弧共切。正向深度一律指向街心。
function surface(screen) {
    const {x, y, z, w, h, angle, radius, sweep} = screen;
    return (u, t, d = 0) => {
        const s = (u - 0.5) * w;
        const a = radius ? Math.max(-sweep, Math.min(sweep, s / radius)) : 0;
        const tail = s - a * radius;
        const across = (radius + d) * sin(a) + tail * cos(a);
        const depth = (radius + d) * cos(a) - radius - tail * sin(a);
        return v(x + across * cos(angle) + depth * sin(angle), y + (t - 0.5) * h,
            z - across * sin(angle) + depth * cos(angle));
    };
}

function cabinet(b, screen) {
    const {index: id, w, h} = screen;
    const p = surface(screen);
    b.screens ??= [];
    b.screens.push(screen);
    b.displays ??= new Block();
    const lamp = trim[id];
    const scale = Math.min(1, w * 0.156);
    const edge = Math.min(0.12, 0.021 * w), depth = Math.min(0.32, 0.105 * w);
    function strip(u0, u1, lo, hi, segments, glow = 0) {
        // 屏面始终取整张画稿中的对应位置。分片间的物理缝隙不会把画面重复或拉伸。
        const panel = (u) => {
            const l = lo(u), r = hi(u);
            return {l, r, bottom: p(u, l), top: p(u, r), back: p(u, l, -depth), rear: p(u, r, -depth)};
        };
        let a = panel(u0);
        for (let j = 0; j < segments; ++j) {
            const u = u0 + (u1 - u0) * j / segments;
            const end = u0 + (u1 - u0) * (j + 1) / segments;
            const c = panel(end);
            const tile = b.displays, offset = tile.xyz.length / 3;
            const normal = c.bottom.clone().sub(a.bottom).cross(a.top.clone().sub(a.bottom)).normalize();
            for (const [q, t] of [[a, u], [c, end]]) {
                const s = id + 0.002 + t * 0.996;
                tile.point(q.bottom, normal, 0xffffff, finish.poster, s, q.l);
                tile.point(q.top, normal, 0xffffff, finish.poster, s, q.r);
            }
            tile.faces.push(offset, offset + 2, offset + 3, offset, offset + 3, offset + 1);
            b.quad(a.rear, c.rear, c.back, a.back, graphite, finish.metal);
            b.quad(a.top, c.top, c.rear, a.rear, graphite, finish.metal);
            b.quad(a.bottom, a.back, c.back, c.bottom, black, finish.metal);
            if (!j) b.quad(a.bottom, a.top, a.rear, a.back, graphite, finish.metal);
            if (j === segments - 1) b.quad(c.top, c.bottom, c.back, c.rear, graphite, finish.metal);
            b.rod(a.bottom, c.bottom, edge, black, finish.metal);
            b.rod(a.top, c.top, edge, black, finish.metal);
            if (glow) {
                const line = glow > 0 ? "r" : "l";
                b.rod(p(u, a[line], edge), p(end, c[line], edge), edge * 0.31, lamp, finish.trim);
            }
            a = c;
        }
        for (const u of [u0, u1]) b.rod(p(u, lo(u)), p(u, hi(u)), edge, graphite, finish.metal);
    }
    if (id === 3) {
        // 环绕天文馆外角。下方票务跑马灯和上方星空天幕之间留一道实体凹槽。
        strip(0, 1, () => 0.163, () => 1, 56, 1);
        strip(0, 1, () => 0, () => 0.134, 56, -1);
        for (const u of [0.042, 0.296, 0.5, 0.704, 0.958])
            b.rod(p(u, 0.07, -0.4), p(u, 0.24, -0.4), 0.101, graphite, finish.metal);
    } else if (id === 4) {
        const arch = (u) => 0.731 + 0.269 * sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2));
        strip(0, 1, () => 0, arch, 56, 1);
        for (const side of [-1, 1]) {
            for (let j = 0; j < 3; j++) {
                const u = 0.5 + side * (0.537 + 0.043 * j);
                b.rod(p(u, 0.053 + 0.082 * j), p(u, 0.74 - 0.091 * j), 0.134, 0xb99660, finish.metal);
            }
            for (const t of [0.265, 0.482])
                b.rod(p(0.5 + side * 0.471, t, -0.112), p(0.5 + side * 0.62, t, -0.112), 0.093, black, finish.metal);
        }
    } else if (id === 5) {
        for (const [low, high] of [[0, 0.116], [0.15, 0.266], [0.298, 0.867]])
            strip(0, 1, (u) => low + 0.133 * u, (u) => high + 0.133 * u, 1, -1);
    } else if (id === 6) {
        const arc = (u) => 0.383 * sqrt(Math.max(0.0001, 1 - (2 * u - 1) ** 2));
        strip(0.0001, 0.9999, (u) => 0.613 - arc(u), (u) => 0.613 + arc(u), 72, 1);
        strip(0, 1, () => 0, () => 0.191, 1, -1);
    } else if (id === 7) {
        strip(0, 1, () => 0.297, (u) => 1 - Math.max(0, u - 0.8) * w / h, 10, 1);
        strip(0, 1, () => 0, () => 0.273, 1);
        for (let i = 0; i < 24; i++) {
            const u = (i + 0.5) / 24;
            b.rod(p(u, 0.272, -0.15), p(u, 0.3, -0.15), 0.077, steel, finish.metal);
        }
    } else {
        const bevel = (u) => id === 1 ? 0.91 * Math.max(0, Math.abs(u - 0.5) - 0.438) : 0;
        strip(0, 1, bevel, (u) => 1 - bevel(u), id === 1 ? 48 : 1, id === 1 ? -1 : 0);
        if (id === 1) {
            // 全景舷窗的横向防雨檐和舷侧灯，沿弧面安装。
            for (let i = 0; i < 30; i++) {
                const a = 0.077 + 0.846 * i / 30, c = a + 0.846 / 30;
                b.quad(p(a, 1), p(c, 1), p(c, 1, 0.49), p(a, 1, 0.49), steel, finish.metal);
                b.rod(p(a, 1, 0.484), p(c, 1, 0.484), 0.064, 0x8ea9ae, finish.metal);
            }
            for (const u of [0.009, 0.991]) {
                for (let k = 0; k < 7; k++) {
                    const t = 0.1 + 0.083 * k;
                    b.rod(p(u, t, 0.085), p(u, t + 0.057, 0.085), 0.07, lamp, finish.trim);
                }
            }
        } else {
            b.rod(p(1, 0.011, edge), p(1, 0.989, edge), 0.043 * scale, lamp, finish.trim);
        }
    }
    return p;
}

// 车站与商铺的窄灯箱。水平转角同时控制屏幕、安装框和对街面的照明。
export function advert(b, index, x, y, z, w, h, angle = 0) {
    return cabinet(b, {index, x, y, z, w, h, angle, radius: 0});
}

export function towerAds(b, lots) {
    for (const [index, lot, x, y, z, w, h, angle, radius = 0, sweep = 0] of [
        [5, 0, -13.51, 12.26, -7.41, 7.61, 12.98, PI / 2],
        [3, 6, -38.21, 6.083, -58.75, 20.68, 18.26, PI / 4, 5.38, PI / 4],
        [4, 9, 23.32, 6.79, -79.16, 7.92, 14.71, -0.098],
        [7, 16, -41.5, 9.45, -129.4, 10.59, 17.11, 0.105],
        [1, 15, 34.4, 5.09, -129.29, 14.14, 10.31, -0.106, 22.4, 0.32],
        [6, 14, -21.94, 6.22, -129.96, 7.68, 10.04, 0.18],
    ]) {
        const p = cabinet(b, {index, x, y, z, w, h, angle, radius, sweep});
        const [cx, s, width] = lots[lot];
        // 圆招牌由楼顶边梁承托，其余侧挂在塔楼结构上，双塔的斜撑分别落在两侧的塔芯上。
        if (index === 6) {
            for (const u of [0.31, 0.69]) {
                const base = p(u, 0.004, -0.5);
                const top = p(u, 0.845, -0.5);
                b.rod(base, top, 0.214, graphite, finish.metal);
                b.rod(top, v(top.x, 1.4, -135), 0.146, steel, finish.metal);
                b.rod(base, v(base.x, 1.4, -135), 0.22, graphite, finish.metal);
            }
            continue;
        }
        for (const k of [-1, 1]) {
            const split = lot === 9 || lot === 16;
            const u = 0.5 + k * (index === 5 ? 0.347 : 0.314);
            const low = index === 5 ? 0.133 * u + 0.037 : 0.048;
            const high = index === 5 ? 0.133 * u + 0.817 : index === 4 ? 0.857 : 0.947;
            b.rod(p(u, low, -0.421), p(u, high, -0.421), 0.173, graphite, finish.metal);
            for (const t of [low + 0.032, 0.5, high - 0.038]) {
                const a = p(u, t, -0.43);
                const c = v(split ? cx + k * width * 0.334 : index === 5 ? cx : cx + (a.x - cx) * 0.525, a.y, -s);
                if (index === 5) c.z = a.z;
                b.rod(a, c, 0.142, steel, finish.metal, 0.211, 8);
                b.rod(a.clone().add(v(0, -0.65, 0)), c, 0.091, graphite, finish.metal, 0.146, 7);
            }
        }
    }
}
