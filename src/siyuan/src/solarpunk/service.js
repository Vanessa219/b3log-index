import {MathUtils} from "three";
import {barista} from "./fixtures.js";
import {axis} from "./route.js";
import {deliveryCart, guide, porter, seedCarrier, inspector, cultivator} from "./robots.js";

const {sin, cos} = Math;
const {smoothstep, smootherstep} = MathUtils;

// 对零加速起步曲线积分，用相同的时间基准控制车轮和底盘。
function departure(t) {
    const u = Math.max(0, t / 0.56);
    return u >= 1 ? t - 0.28 : 0.56 * u ** 3 * (1 - 0.5 * u);
}

// 穿过闸机后在电梯厅停靠，末段沿起步曲线反向制动，回望站台时不会凭空消失。
function arrive(t, distance, speed) {
    return speed * (departure(t) - departure(t - distance / speed));
}

// 轮子沿中心线所在的真实弧长转动，避免拐弯和靠站时车身侧移而轮胎空滑。
// 路径坐标从大到小，正前方为 +Z。一次采样，不积累每帧误差。
function drive(unit, from, lane) {
    const step = 0.125;
    const length = new Float32Array(Math.ceil((from + 14) / step) + 1);
    for (let i = 1; i < length.length; i++) {
        const s = from - i * step;
        length[i] = length[i - 1] + Math.hypot(step, lane(s) - lane(s + step));
    }
    return (s) => {
        if (!unit.root.visible) return;
        const t = MathUtils.clamp((from - s) / step, 0, length.length - 1);
        const i = Math.min(Math.floor(t), length.length - 2);
        unit.root.position.set(lane(s), 0.003, -s);
        unit.root.rotation.y = Math.atan2(lane(s - 0.061) - lane(s + 0.061), 0.122);
        unit.roll(MathUtils.lerp(length[i], length[i + 1], t - i));
    };
}

function delivery(place) {
    const {unit, lid} = deliveryCart(place);
    const serve = barista(place);
    const lane = (at) => 1.01 + axis(at) + 1.43 * (1 - smootherstep(Math.abs(at - 22.5), 0.12, 4.51));
    const pullOver = drive(unit, 28.4136, lane);
    let dispatch;
    return (time, viewer, night) => {
        if (viewer > 11.65 && viewer < 23.7 && night < 0.35) dispatch ??= time;
        // 花店旁待命，接单后靠边停车，等夹爪完全退出再关盖出发。
        const t = time - (dispatch ?? time) - 5.84;
        const s = 22.5 + arrive(-t, 5.9136, 1.12) - arrive(t - 7.31, 35.31, 1.12);
        unit.root.visible = dispatch !== undefined || night < 0.56;
        pullOver(s);
        lid.rotation.x = -1.249 * (smootherstep(t, 0.23, 1.174) - smootherstep(t, 5.91, 7.09));
        serve(t, unit.root);
    };
}

// 引导机只转动云台。访客走近时抬起镜头，轻点一次头，经过后重新看向列车和站口。
function attend(guide, eye) {
    let greeted, last;
    const {head, root} = guide;
    return (time, arrival) => {
        const x = eye.x - root.position.x, z = eye.z - root.position.z;
        const distance = Math.hypot(x, z);
        const attention = smootherstep(z, -1.34, 0.25) * (1 - smootherstep(distance, 2.57, 5.97));
        if (z < -3.7 || z > 6.7 || time < last) greeted = undefined;
        if (z > 0.63 && z < 3.03) greeted ??= time;
        const elapsed = time - (greeted ?? time);
        const nod = smootherstep(elapsed, 0.17, 0.41) - smootherstep(elapsed, 0.43, 0.837);
        const bearing = MathUtils.clamp(Math.atan2(x, z) - root.rotation.y, -1.183, 0.851);
        const elevation = Math.atan2(eye.y - root.position.y - head.position.y, distance);
        const idle = 0.236 - 0.956 * arrival + 0.116 * sin(0.836 * time + 0.42 * cos(1.4 * time));
        const tilt = -0.067 + 0.203 * arrival + 0.032 * sin(1.784 * time);
        const ease = last === undefined || time < last ? 1 : 1 - Math.exp(-10.7 * (time - last));
        head.rotation.set(
            MathUtils.lerp(head.rotation.x, MathUtils.lerp(tilt, 0.127 * nod - elevation, attention), ease),
            MathUtils.lerp(head.rotation.y, MathUtils.lerp(idle, bearing, attention), ease),
            0, "YXZ"
        );
        last = time;
    };
}

export function streetRobots(place, eye) {
    const station = guide(place);
    station.root.position.set(1.914, 0.003, -10.62);
    station.root.rotation.y = -0.542;
    const guideVisitor = attend(station, eye);
    const collect = delivery(place);
    const bags = porter(place),
        seedlings = seedCarrier(place, 0);
    const survey = inspector(place);
    const garden = cultivator(place);
    // 桥面向左弯的观景机位和两端花箱各留出轮缘、机身的余量。
    const patrol = drive(survey, 55.32, (s) => {
        // 在导视牌和桥头花池处借道，其余路段沿盲道外侧行驶。
        const entrance = 1 - smootherstep(Math.abs(s - 32), 1.19, 3.95);
        const map = 1 - smootherstep(Math.abs(s - 36), 0.63, 2.95);
        return axis(s) - 1.335 + 0.767 * entrance + 0.399 * map + 0.269 * smootherstep(s, 52.6, 56);
    });
    const supply = drive(seedlings, 85.374, (s) => 5.906 + 0.968 * smoothstep(s, 75.84, 84.97));
    let bridgeStart, farmStart;
    return (time, viewer, night, {stationTime: t}) => {
        // 到站时跟随车头转向门口，出站后再回到引导方向。
        const arrival = smootherstep(t, -4.81, -0.664) - smootherstep(t, 8.76, 13.5);
        guideVisitor(time, arrival);
        // 站厅的行李车只沿出站通道走一程。运苗车始终停留在种植区这一侧。
        const passed = arrive(time - 2.65, 26.22, 1.053);
        bags.root.visible = night < 0.52;
        bags.root.position.set(-1.405, 0.002, passed - 13.41);
        bags.roll(passed);
        if (viewer > 53 && night < 0.48) farmStart ??= time;
        const elapsed = time - (farmStart ?? time);
        const travel = arrive(elapsed, 23.4718, 1.034);
        const at = 85.374 - travel;
        seedlings.root.visible = farmStart !== undefined || night < 0.53;
        supply(at);
        seedlings.head.rotation.y = 0.21 * sin(0.758 * time);
        collect(time, viewer, night);
        if (viewer > 29) bridgeStart ??= time;
        const run = (time - (bridgeStart ?? time)) * 0.938;
        const s = 55.32 - arrive(run, 64.93, 1);
        patrol(s);
        survey.head.rotation.y = -0.28 + 0.24 * sin(1.125 * time);
        survey.head.rotation.x = 0.129 + 0.067 * sin(0.88 * time);
        garden(time, night);
    };
}
