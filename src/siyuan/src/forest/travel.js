// 滚动位置与路程分开计算。相邻路段共用一条切线，短段不再把下一段的速度带到转弯处。
// 使用相邻斜率的调和平均，保持单调，即使章节高度相差很大也不会在途中后退。
export function cameraTrack(pixels, meters) {
    const slope = (i) => (meters[i + 1] - meters[i]) / Math.max(1, pixels[i + 1] - pixels[i]);
    const tangent = pixels.map((_, i) => {
        if (!i) return slope(0) * 0.56;
        if (i === pixels.length - 1) return 0;
        const a = slope(i - 1), b = slope(i);
        return 2 * a * b / (a + b);
    });
    return (y, snap = false) => {
        if (y <= 0) return meters[0];
        const end = pixels.findIndex((value) => value > y);
        if (end < 0) return meters[meters.length - 1];
        const i = end - 1;
        const span = pixels[end] - pixels[i];
        const t = (y - pixels[i]) / span;
        if (snap) return meters[t < 0.5 ? i : end];
        const u = 1 - t;
        return meters[i] + (meters[end] - meters[i]) * t * t * (3 - 2 * t) +
            span * t * u * (u * tangent[i] - t * tangent[end]);
    };
}

// 快速掠过转弯时，视线取前后路段的平均方向。机位与焦点仍然落在当前路程，停下后恢复原构图。
export function lookAlong(view, at, radius, aspect, gait, night) {
    const pose = view(at, aspect, gait, night);
    if (radius > 0.05) {
        const a = view(at - radius, aspect, 0, night);
        const b = view(at + radius, aspect, 0, night);
        pose.yaw = (a.yaw + 2 * pose.yaw + b.yaw) / 4;
        pose.pitch = (a.pitch + 2 * pose.pitch + b.pitch) / 4;
    }
    return pose;
}

// 在米制路程上做临界阻尼。保留滚轮反向时的速度，避免经过章节边界时忽快忽慢。
export function dolly(start) {
    const frequency = 13;
    let target = start;
    return {
        position: start, velocity: 0, gait: 0, radius: 0,
        jump(distance) {
            this.position = target = distance;
            this.velocity = this.gait = this.radius = 0;
        },
        follow(goal, dt) {
            if (!dt) return;
            // 两帧间的滚动按匀速处理。在随目标移动的坐标系内求解阻尼弹簧，
            // 长短帧交替时也不会把一整帧的滚动量突然加到帧首。
            const rate = (goal - target) / dt;
            const lag = 2 * rate / frequency;
            const offset = this.position - target + lag;
            const speed = this.velocity - rate + offset * frequency;
            const decay = Math.exp(-frequency * dt);
            this.position = goal - lag + (offset + speed * dt) * decay;
            this.velocity = rate + (this.velocity - rate - frequency * speed * dt) * decay;
            target = goal;
            if (Math.abs(this.position - goal) < 0.001 && Math.abs(this.velocity) < 0.01) {
                this.position = goal;
                this.velocity = 0;
            }
            // 只在步行速度下保留重心起伏。快速翻页时一帧会跨过半步以上，直接采样会产生倒摆。
            const v = Math.abs(this.velocity);
            const weight = Math.min(1, v * 1.6) / (1 + (v / 2.8) ** 4);
            this.gait += (weight - this.gait) * (1 - Math.exp(-12 * dt));
            // 前后各取约四分之一秒的路程，平滑取样半径，避免滚轮每一格都改变视线。
            this.radius += (Math.min(7, v * 0.24) - this.radius) * (1 - Math.exp(-7 * dt));
        },
    };
}
