import {MathUtils} from "three";

const {smoothstep, clamp} = MathUtils;
// 沿 -Z 行进，站台地面为零，街道在下方 30 米。首屏、五段文字和最后的留白各有一个停靠点。
export const stops = [0, 11.6, 30, 43, 58.2, 79, 93];
export const axis = (s) => 5 * smoothstep(s, 31, 60);
export const railX = (s) => -5.4 - 7.5 * smoothstep(s, 15, 46) + 6.1 * smoothstep(s, 46, 80);

export function viewpoint(distance, aspect) {
    const s = clamp(distance, 0, stops[stops.length - 1]);
    const look = (at, span) => 1 - smoothstep(Math.abs(s - at), 0, span);
    const narrow = 1 - smoothstep(aspect, 0.55, 1.65);
    // 从桥头侧望飞行航道，在种植舱中抬头，最后对准双塔之间的天空。
    const x = axis(s) - 0.75 * look(43, 10) - 0.34 * look(49, 6) + 0.45 * look(24, 9);
    const yaw =
        Math.atan2(axis(s) - axis(s + 5), 5) +
        (0.068 + 0.048 * narrow) * look(0, 10) -
        0.477 * look(21.4, 11.7) +
        (0.998 + 0.112 * narrow) * look(44.2, 14.5) -
        0.27 * look(67, 10) +
        0.18 * look(76, 8);
    const pitch =
        0.014 +
        0.086 * look(12, 9) +
        0.157 * look(43, 15) -
        0.214 * look(49, 7.3) +
        0.16 * look(68, 10) +
        0.101 * look(93, 13) -
        0.102 * look(87.6, 6.8);
    return {x, s, pitch, yaw};
}
