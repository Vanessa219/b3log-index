import {MathUtils} from "three";

const {sin, cos, atan2, hypot} = Math;
const {clamp, euclideanModulo} = MathUtils;

// 航线用米作单位。纵向航道过站台西侧，横向航道走两处楼间的空隙。
// 正向沿着机身局部 +Z，t 为世界时钟，不对每帧的位移做累加。
const bell = (x, w) => Math.exp(-((x / w) ** 2));
// 以四次 46 秒接驳周期为一个时刻表，近处航班错开入城窗口。
// 远端快线有两架，班距由两架交替承担，机身在画面外折返。
const schedule = 4 * 46;
export const corridors = [
    // 从站台外侧进城，穿过广场上空。相邻航道按高度错开。
    {
        from: -188,
        to: 45,
        speed: 9.6,
        count: 1,
        depart: -15.36,
        interval: schedule,
        at: (z) => [
            -8.65 + 4.2 * sin((z + 26) * 0.039) + 2.34 * bell(z + 70, 22) -
                3.24 * bell(z + 146, 17) + 1.21 * MathUtils.smoothstep(z, 17, 41),
            11.18 - 3.24 * bell(z + 20, 17) - 4.03 * bell(z + 117, 16) + 3.57 * bell(z + 144, 15),
            z,
        ],
    },
    {
        from: 42,
        to: -192,
        speed: 12.5,
        count: 1,
        depart: 15.4,
        interval: schedule,
        at: (z) => [
            -0.3 + 1.32 * cos(z * 0.05) + 2.32 * bell(z + 147, 16),
            14.45 + 0.49 * cos(z * 0.072) - 0.365 * MathUtils.smoothstep(z, 4, 18),
            z,
        ],
    },
    // 空中连桥，低空折向右岸。入口和出口在两侧的塔楼后。
    {
        from: -145,
        to: 145,
        speed: 10.4,
        count: 1,
        depart: -0.36,
        interval: schedule,
        at: (x) => [x, 8.1 + 1.15 * sin((x + 1) * 0.053), -50.2 - 2.35 * cos((x + 12) * 0.062)],
    },
    {
        from: 148,
        to: -148,
        speed: 14.8,
        count: 1,
        depart: 144,
        interval: schedule,
        at: (x) => [x, 19.65 + 1.32 * sin(x * 0.063), -48 + 1.8 * sin(x * 0.042)],
    },
    // 露台近处的两个交叉方向，低空航线从铁轨上方通过。
    {
        from: 156,
        to: -156,
        speed: 8.1,
        count: 1,
        depart: 28,
        interval: schedule,
        at: (x) => [x, 4.18 + 1.06 * sin(x * 0.079), -111.9 + 4.6 * sin((x + 12) * 0.049)],
    },
    {
        from: -150,
        to: 150,
        speed: 11.6,
        count: 1,
        depart: 62,
        interval: schedule,
        at: (x) => [x, 0.85 - 1.43 * cos(x * 0.058), -125.12 - 1.13 * sin((x + 13) * 0.055)],
    },
    {
        from: -164,
        to: 164,
        speed: 16,
        count: 1,
        depart: 92,
        interval: schedule,
        at: (x) => [x, 11.06 + 0.13 * sin(x * 0.035), -119 + 1.86 * cos(x * 0.038)],
    },
    // 远景只留两条快线，拉长回程间隔，让接驳机进场时有净空。
    {
        from: -414,
        to: 414,
        speed: 24,
        count: 2,
        depart: 98,
        interval: 2 * schedule,
        at: (x) => [x, 30 + 4.3 * cos(x * 0.019), -205 + 2 * cos(x * 0.028)],
    },
    {
        from: 355,
        to: -355,
        speed: 20.2,
        count: 1,
        depart: 118,
        interval: schedule,
        at: (x) => [x, 13 + 2.9 * cos(x * 0.019), -215 + 4.1 * sin(x * 0.023)],
    },
];

export function flightPose(route, index, time) {
    const {from, to, speed, depart, interval, at, count} = route;
    const dir = Math.sign(to - from),
        span = Math.abs(to - from);
    // 同航道的等距机组同步缓变速，纵向加速度、转弯时的向心加速度反映在机身姿态上。
    // 航班驶离城区后留出返程和停靠时间，下一班才会进入。声源按同一时刻表启停。
    const elapsed = time - depart;
    const phase = 0.38 * elapsed + from;
    const travel = speed * elapsed + 1.75 * (sin(phase) - sin(from));
    const loop = interval * speed;
    const distance = euclideanModulo(travel + (index * loop) / count, loop);
    const along = from + dir * distance;
    const [x, y, z] = at(along);
    const [x0, y0, z0] = at(along - dir),
        [x1, y1, z1] = at(along + dir);
    const vx = (x1 - x0) * 0.5,
        vz = (z1 - z0) * 0.5,
        horizontal = hypot(vx, vz);
    const rate = speed + 0.665 * cos(phase);
    const acceleration = (((x1 + x0 - 2 * x) * vz - (z1 + z0 - 2 * z) * vx) * rate ** 2) / horizontal;
    return {
        visible: distance < span,
        x,
        y,
        z,
        yaw: atan2(vx, vz),
        vx: vx * rate,
        vy: (y1 - y0) * 0.5 * rate,
        vz: vz * rate,
        pitch: -atan2((y1 - y0) * 0.5, horizontal) + 0.028 - 0.019 * sin(phase),
        roll: clamp(-Math.atan(acceleration / 9.81), -0.37, 0.37),
    };
}

// 屋顶接驳航班。一次升降分为接客、垂直起升、向城区爬升、回转和降落。
// 用摆线参数使水平速度和加速度在起落点同时归零，避免循环时闪现。
export const pad = {x: 17.7, y: 1.32, s: 138};
function spun(t, duration) {
    const u = clamp(t / duration, 0, 1);
    return duration * u ** 3 * (1 - 0.5 * u) + Math.max(t - duration, 0);
}
export function landingPose(time) {
    const clock = euclideanModulo(time, 46);
    const t = Math.max(0, clock - 6);
    const u = (t * Math.PI) / 20;
    const a = u - sin(u),
        rate = ((1 - cos(u)) * Math.PI) / 20;
    // 近端的廊桥和东侧楼角之间只有约 8 米。先沿狭窄出口爬升，
    // 通过楼角后才展开远端回转弧；航向和滚转均按同一条曲线的切线和曲率求解。
    const u1 = sin(a),
        u2 = cos(a),
        f = 1 - u2;
    const width = 3.24 + 2.91 * f * f;
    const dw = 5.82 * f * u1,
        ddw = 5.82 * (u1 * u1 + f * u2);
    const dx = width * u2 + dw * u1,
        dz = -51 * u1;
    const ddx = (ddw - width) * u1 + 2 * dw * u2,
        ddz = -51 * u2;
    const x = pad.x + width * u1,
        h = 51 * f;
    const lift = MathUtils.smootherstep(Math.min(t, 40 - t), 0, 5.1);
    const climb = 1.65 * MathUtils.smoothstep(h, 0, 14) * (1 - MathUtils.smoothstep(h, 17, 32));
    const y = pad.y + 0.996 + 4.38 * lift + 15.95 * MathUtils.smoothstep(h, 0, 61) + climb;
    const bank = Math.atan2((dx * ddz - dz * ddx) * rate * rate, 9.81 * hypot(dx, dz));
    // 着陆后惰转两秒，停稳后重新升转速。完整周期正好 484 圈，过零相位连续。
    const spin = (clock - spun(clock, 2) + spun(clock - 3, 3)) * ((484 * 2 * Math.PI) / 42.5);
    const gear = 1 - MathUtils.smootherstep(Math.min(t, 40 - t), 2.3, 5.6);
    const thrust = 1 - MathUtils.smoothstep(clock, 0, 2) + MathUtils.smoothstep(clock, 3, 6);
    return {x, y, z: -pad.s - h, yaw: atan2(dx, dz), pitch: 0.069 * sin(a), roll: bank, spin, gear, thrust};
}

// 声像使用相机的右轴，径向速度决定掠过时的音高。机体飞出画面后仍可从身后听到。
export function airTrafficSound(x, y, z, yaw) {
    const rightX = cos(yaw),
        rightZ = -sin(yaw);
    let power = 0,
        pan = 0,
        pitch = 0;
    function listen(p, range, gain, hz) {
        const dx = p.x - x,
            dy = p.y - y,
            dz = p.z - z;
        const distance = Math.max(0.01, hypot(dx, dy, dz));
        if (distance < range && gain > 0) {
            const weight = (gain * (1 - distance / range) ** 2) ** 2;
            const radial = p.vx === undefined ? 0 : (p.vx * dx + p.vy * dy + p.vz * dz) / distance;
            power += weight;
            pan += (weight * (rightX * dx + rightZ * dz)) / distance;
            pitch += (weight * hz * 343) / (343 + radial);
        }
        return distance;
    }
    function mix() {
        return {
            flyby: Math.min(1, Math.sqrt(power)),
            pan: power ? clamp(pan / power, -1, 1) : 0,
            rotorHz: power ? pitch / power : 136,
        };
    }
    return {listen, mix};
}
