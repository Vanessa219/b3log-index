import {MathUtils} from "three";

export const detailZoom = 1.88;

// 仅在隐藏正文时接管空白处的拖动。方向固定在世界坐标中，回看时仍可沿原来的步道滚动。
export function observer(camera, signal, redraw = () => {}) {
    const body = document.body;
    const controls = document.querySelector(".forest-controls");
    const looking = () => body.classList.contains("scenery-only");
    let gesture, direction, returning = false, idleTimer, holdTimer;
    let held = false, zoom = 0, open = 0, u = 0.5, v = 0.5;

    function reveal(event) {
        clearTimeout(idleTimer);
        body.classList.remove("city-idle");
        if (event.pointerType === "mouse" && looking()) {
            idleTimer = setTimeout(() => {
                if (looking() && !gesture?.dragging) body.classList.add("city-idle");
            }, 2400);
        }
    }
    function release() {
        clearTimeout(holdTimer);
        body.classList.remove("city-drag");
        gesture = undefined;
        if (held) {
            held = false;
            redraw();
        }
    }
    function home() {
        release();
        if (direction || returning) {
            direction = undefined;
            const {x, y} = camera.rotation;
            returning = {pitch: x, yaw: y, end: y, elapsed: 0};
        }
        redraw();
    }
    window.addEventListener("pointerdown", (event) => {
        if (!event.isPrimary) return release();
        if (!looking() || event.button !== 0 || controls?.contains(event.target)) return;
        const {clientX: x, clientY: y, pointerId: id, pointerType} = event;
        gesture = {x, y, id, yaw: camera.rotation.y, pitch: camera.rotation.x, dragging: false};
        // 先留出拖动的判断时间。只长按不移动时，以所指像素为中心拉近。
        if (pointerType === "mouse") {
            holdTimer = setTimeout(() => {
                u = MathUtils.clamp(x / innerWidth, 0, 1);
                v = MathUtils.clamp(y / innerHeight, 0, 1);
                held = true;
                redraw();
            }, 184);
        }
    }, {signal, passive: true});
    window.addEventListener("pointermove", (event) => {
        if (gesture?.id !== event.pointerId || !looking()) return;
        const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
        if (!gesture.dragging) {
            if (Math.hypot(dx, dy) < (held ? 16 : 6)) return;
            if (event.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) return release();
            clearTimeout(holdTimer);
            gesture.dragging = true;
            if (event.isTrusted && event.buttons) body.setPointerCapture(event.pointerId);
            held = returning = false;
            body.classList.add("city-drag");
        }
        direction = {
            yaw: gesture.yaw + 3.93 * dx / innerWidth,
            pitch: MathUtils.clamp(gesture.pitch + 2.46 * dy / innerHeight, -1.38, 1.38),
        };
        redraw();
    }, {signal, passive: true});
    window.addEventListener("pointerup", (event) => {
        if (gesture?.id !== event.pointerId) return;
        if (!gesture.dragging && !held && direction) home();
        else release();
    }, {signal});
    for (const event of ["pointercancel", "blur", "resize"]) window.addEventListener(event, release, {signal});
    for (const event of ["pointermove", "pointerup", "keydown"]) {
        window.addEventListener(event, reveal, {signal, passive: true});
    }
    controls?.querySelector(".forest-text")?.addEventListener("click", home, {signal});
    window.addEventListener("keydown", event => {
        if (event.key === "Escape") home();
    }, {signal});
    signal.addEventListener("abort", () => {
        release();
        clearTimeout(idleTimer);
        body.classList.remove("city-idle");
    }, {once: true});

    return {
        get directed() {
            return !!(direction || returning);
        },
        get moving() {
            const r = camera.rotation;
            return !!returning || zoom !== Number(held) || Math.abs(open - Number(looking())) > 0.001 ||
                (!!direction && Math.abs(r.y - direction.yaw) + Math.abs(r.x - direction.pitch) > 0.0001);
        },
        update(exploring, active, dt) {
            if (!exploring && (direction || gesture)) home();
            const target = Number(held);
            const step = dt / 0.36;
            zoom = active ? MathUtils.clamp(target, zoom - step, zoom + step) : target;
            if (zoom > 0) {
                const span = 1 / MathUtils.lerp(1, detailZoom, MathUtils.smoothstep(zoom, 0, 1));
                const width = camera.aspect;
                camera.setViewOffset(width, 1, width * u * (1 - span), v * (1 - span), width * span, span);
            } else if (camera.view?.enabled) camera.clearViewOffset();
            open = active && dt ? MathUtils.damp(open, Number(exploring), 9, dt) : Number(exploring);
            return open;
        },
        orient(pitch, yaw, active, dt) {
            const r = camera.rotation;
            if (direction) ({pitch, yaw} = direction);
            // 暂停冻结回正进度，静止时主动点按回正仍直接对准目标。
            if (!active && returning?.elapsed) return;
            if (active && returning) {
                // 从松手处缓起缓停。沿最短弧展开目标角，回正期间滚动也不会在正后方突然反向。
                const turn = yaw - returning.end;
                returning.end += Math.atan2(Math.sin(turn), Math.cos(turn));
                returning.duration ??= 0.22 + 0.225 * Math.hypot(returning.end - returning.yaw, pitch - returning.pitch);
                returning.elapsed += dt;
                if (returning.elapsed < returning.duration) {
                    const t = MathUtils.smoothstep(returning.elapsed, 0, returning.duration);
                    r.set(MathUtils.lerp(returning.pitch, pitch, t),
                        MathUtils.lerp(returning.yaw, returning.end, t), 0, "YXZ");
                    return;
                }
            }
            if (active && direction && Math.abs(yaw - r.y) + Math.abs(pitch - r.x) > 0.0002) {
                const follow = 1 - Math.exp(-23 * dt);
                r.set(MathUtils.lerp(r.x, pitch, follow), MathUtils.lerp(r.y, yaw, follow), 0, "YXZ");
                return;
            }
            returning = false;
            r.set(pitch, yaw, 0, "YXZ");
        },
    };
}
