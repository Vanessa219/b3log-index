import {cityDensity, frameBudget} from "./performance.js";
import {
    LinearSRGBColorSpace,
    Scene,
    Matrix4,
    PerspectiveCamera,
    Vector2,
    Vector3,
    WebGLRenderer,
    WebGLRenderTarget,
    MathUtils,
} from "three";
import {textures} from "./textures.js";
import {walk, stops, boulder, bridge, clearing} from "./route.js";
import {cameraTrack, dolly, lookAlong} from "./travel.js";

const chapters = [...document.querySelectorAll(".forest-chapter")];
const motion = document.querySelector(".forest-motion");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const dark = matchMedia("(prefers-color-scheme: dark)");
const {lerp, clamp, smoothstep} = MathUtils;

// 环境声按需读取实际镜头的位置。试绘期间和切换到静态背景后都在草甸。
let viewerZ = clearing;
let monkeySwinging = false;
let voices, traffic;
export function surroundings() {
    if (traffic) return traffic;
    const toCats = viewerZ - boulder.z;
    // 两只猴子的树枝分处木桥两侧，只有正在摆动的那只会回应。
    let animal = null;
    if (!dark.matches) {
        if (monkeySwinging) animal = viewerZ > bridge ? "monkey" : "hillMonkey";
        else if (toCats > 0.35 && toCats < 5.1) animal = "kitten";
    }
    return {
        stream: 1 - smoothstep(Math.abs(viewerZ - bridge), 1, 12),
        lake: smoothstep(-viewerZ, 54, 64),
        frogs: dark.matches ? voices?.frogs : undefined,
        voice: animal ? voices?.[animal] : undefined,
        woods: 1 - smoothstep(viewerZ, 10, clearing),
        animal,
    };
}

export function start(context, fallback, city = false, paused = false) {
    const controller = new AbortController();
    const {signal} = controller;
    let renderer;
    function dispose() {
        controller.abort();
        renderer?.dispose();
    }
    function stop(preferStatic = false, reloadScripts = false) {
        if (signal.aborted) return;
        dispose();
        fallback(preferStatic, reloadScripts);
    }
    function failed(error) {
        if (signal.aborted) return;
        console.warn(city ? "Solarpunk" : "Forest", error);
        // 更新期间旧入口可能拿到新版分包，失败的模块会被打包器缓存。
        stop(false, error instanceof TypeError || error?.name === "ChunkLoadError");
    }
    context.canvas.addEventListener("webglcontextlost", () => stop(), {signal});
    reduced.addEventListener("change", () => {
        if (reduced.matches) stop();
    }, {signal});
    try {
        renderer = new WebGLRenderer({canvas: context.canvas, context, antialias: false, alpha: false});
        run(renderer, signal, stop, city, paused).catch(failed);
        return dispose;
    } catch (error) {
        failed(error);
    }
}

async function run(renderer, signal, stop, city, paused) {
    const canvas = renderer.domElement;
    // 着色器直接输出画面色值。主画面和水面倒影共用同一套程序，避免走出树林时临时编译。
    renderer.outputColorSpace = LinearSRGBColorSpace;
    const scene = new Scene();
    const camera = new PerspectiveCamera(54, 1, 0.07, 1100);
    const createView = city
        ? (await import(/* webpackChunkName: "solarpunk" */ "../solarpunk/index.js")).createCity
        : createForest;
    if (signal.aborted) return;
    let pending;
    const request = () => {
        if (pending === 0 && !document.hidden && !signal.aborted) pending = requestAnimationFrame(draw);
    };
    const view = await createView(scene, renderer, camera, signal, request);
    // compileAsync 的内部定时器无法随主题切换取消。只在当前画布存活时等待已提交的程序。
    while (!signal.aborted && renderer.info.programs.some((program) => !program.isReady())) {
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
    if (signal.aborted) return;
    pending = 0;
    const budget = frameBudget();
    let probing = true, active = true;
    let pathAt,
        clock = city ? 1.35 : 0,
        lastTime = 0,
        pointerX = 0,
        pointerY = 0;
    let resolution = 1;
    const move = dolly(view.stops[0]);
    let px = 0,
        py = 0,
        goal = move.position;
    let width, height, ratio, density;
    function measure() {
        if (probing) return;
        const y = window.scrollY;
        const end = Math.max(0, document.documentElement.scrollHeight - innerHeight);
        const anchors = [0, ...chapters.map((section) => {
            const rect = section.getBoundingClientRect();
            return clamp(y + rect.top + (rect.height - innerHeight) / 2, 0, end);
        })];
        pathAt = cameraTrack(anchors, view.stops);
        scroll();
    }
    function scroll() {
        if (probing) return;
        goal = pathAt(Math.max(0, scrollY), !active && reduced.matches);
        if (!active) move.jump(goal);
        request();
    }
    function resizeBuffer(force) {
        const next = city ? cityDensity(ratio, budget.scale, active) : ratio;
        if (!force && next === density) return;
        density = next;
        renderer.setDrawingBufferSize(width, height, density);
        view.resize();
    }
    function resize() {
        width = Math.max(1, innerWidth);
        height = Math.max(1, innerHeight);
        camera.aspect = width / height;
        camera.fov = clamp((360 / Math.PI) * Math.atan(0.9 / camera.aspect), 40, 78);
        camera.updateProjectionMatrix();
        // 都市在桌面超采样，触屏优先保留原生分辨率。上限只受画布大小和显卡限制影响。
        const touch = city && matchMedia("(pointer: coarse)").matches;
        ratio = city
            ? Math.min(
                Math.max(touch ? 1 : 1.35, devicePixelRatio),
                touch ? 2.5 : 2,
                Math.sqrt((touch ? 2400000 : 5300000) / (width * height)),
                renderer.capabilities.maxTextureSize / Math.max(width, height)
            )
            : Math.min(Math.max(1, devicePixelRatio), 1.85, Math.sqrt(1810000 / (width * height)));
        resizeBuffer(true);
        resetTiming();
        measure();
    }
    function resetTiming() {
        budget.reset();
        lastTime = 0;
        request();
    }
    const hint = document.querySelector(".forest-hint");
    function showScene(visible) {
        canvas.hidden = motion.hidden = !visible;
        window.dispatchEvent(new Event("forestvisibilitychange"));
    }
    function dismissHint() {
        if (hint.contains(document.activeElement)) motion.focus({preventScroll: true});
        hint.hidden = true;
    }
    hint.querySelector("[data-dismiss]").addEventListener("click", dismissHint, {signal});
    hint.querySelector("[data-still]").addEventListener("click", () => {
        stop(true);
        motion.focus({preventScroll: true});
    }, {signal});
    hint.addEventListener("keydown", event => {
        if (event.key === "Escape") dismissHint();
    }, {signal});
    function setMotion(enabled) {
        dismissHint();
        active = enabled;
        motion.classList.toggle("is-still", !active);
        motion.title = active ? motion.dataset.pause : motion.dataset.play;
        motion.setAttribute("aria-label", motion.title);
        if (!active) {
            // 暂停保留眼前的构图。继续滚动仍能查看静止画面，恢复时再追上当前位置。
            pointerX = px;
            pointerY = py;
            move.velocity = 0;
        }
        resetTiming();
        if (pathAt && (active || reduced.matches)) scroll();
    }
    function draw(now) {
        pending = 0;
        if (signal.aborted || document.hidden) return;
        try {
            render(now);
        } catch (error) {
            console.warn(city ? "Solarpunk" : "Forest", error);
            stop();
        }
    }
    // 首帧完成就淡入。试绘时只提交一帧，随后最多保留两帧，避免滚动排在旧画面后面。
    const gl = renderer.getContext();
    const probes = [];
    function releaseProbes() {
        for (const fence of probes) gl.deleteSync(fence);
        probes.length = 0;
    }
    function reveal() {
        probing = false;
        showScene(true);
        measure();
        move.jump(goal);
        lastTime = 0;
    }
    function render(now) {
        if (probes.length && (probing || probes.length === 2)) {
            const done = gl.clientWaitSync(probes[0], 0, 0);
            if (done === gl.TIMEOUT_EXPIRED) return request();
            gl.deleteSync(probes.shift());
            if (probing) reveal();
        }
        if ((active || probing) && lastTime) {
            const turning = Math.abs(px - pointerX) + Math.abs(py - pointerY) > 0.001;
            const moving = view.moving || turning || Math.abs(move.position - goal) > 0.002 ||
                Math.abs(move.velocity) > 0.05;
            // 为 75 Hz 的单次刷新和 144 Hz 的两次刷新留出取整余量。停留时仍降到约 30 帧。
            const result = budget.sample(now - lastTime, probing ? 0 : moving ? 13 : 29);
            if (result === "skip") return request();
            if (result === "suggest") hint.hidden = false;
            if (probing && result) reveal();
        }
        const exploring = city && document.body.classList.contains("scenery-only");
        if (city && view.directed) pointerX = pointerY = 0;
        const elapsed = lastTime ? (now - lastTime) / 1000 : 0;
        const dt = Math.min(0.12, elapsed);
        lastTime = now;
        if (active) {
            // 低帧率下车次、广告和机械臂仍按秒运行。视角阻尼单独限步，切回页面时不追赶后台时间。
            clock += city ? Math.min(0.25, elapsed) : dt;
            // 森林只平滑改变视口。都市的历史帧需要固定尺寸，只在档位变化时更新缓冲。
            if (!city) resolution = lerp(resolution, budget.scale, 1 - Math.exp(-dt * 6));
            move.follow(goal, dt);
            const follow = 1 - Math.exp(-dt * 5.5);
            px = lerp(px, pointerX, follow);
            py = lerp(py, pointerY, follow);
        }
        if (city) resizeBuffer(false);
        const sound = view.render({
            path: move.position, gait: move.gait, radius: move.radius, clock, px, py, active, now, probing,
            exploring,
            economical: budget.economical, resolution: active ? resolution : 1,
            night: dark.matches,
        });
        if (city && !probing) traffic = sound;
        if (active || probing || view.refining) {
            const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            if (fence) probes.push(fence);
            if (probing) gl.flush();
            request();
        } else releaseProbes();
    }
    const layout = new ResizeObserver(measure);
    signal.addEventListener("abort", () => {
        viewerZ = clearing;
        monkeySwinging = false;
        traffic = voices = undefined;
        cancelAnimationFrame(pending);
        releaseProbes();
        layout.disconnect();
        hint.hidden = true;
        showScene(false);
    }, {once: true});
    layout.observe(document.body);
    window.addEventListener("scroll", scroll, {passive: true, signal});
    window.addEventListener("resize", resize, {signal});
    function aim(t) {
        const u = clamp((Math.abs(t) - 0.025) / 0.975, 0, 1);
        return Math.sign(t) * u * (0.69 + 0.31 * u * u);
    }
    function recenter() {
        pointerX = pointerY = 0;
    }
    document.documentElement.addEventListener("pointerleave", recenter, {signal});
    window.addEventListener("blur", recenter, {signal});
    window.addEventListener(
        "pointermove",
        (event) => {
            if (probing || !active) return;
            if (event.pointerType !== "mouse") return;
            if (city && (view.directed || event.target.closest?.(".forest-controls"))) {
                if (!document.body.classList.contains("scenery-only")) return recenter();
                pointerX = px;
                pointerY = py;
                return;
            }
            pointerX = aim((event.clientX / width) * 2 - 1);
            pointerY = aim(1 - (event.clientY / height) * 2);
        },
        {passive: true, signal}
    );
    document.addEventListener("visibilitychange", resetTiming, {signal});
    motion.addEventListener("click", () => setMotion(!active), {signal});
    dark.addEventListener("change", () => {
        view.resize();
        resetTiming();
    }, {signal});
    setMotion(!paused);
    resize();
}

async function createForest(scene, renderer, camera, signal) {
    const reflected = new PerspectiveCamera();
    const reflection = new WebGLRenderTarget(1, 1);
    const uniforms = {
        clock: {value: 0},
        viewerZ: {value: 0},
        mirrorSpace: {value: new Matrix4()},
        mirrorRows: {value: new Vector2()},
        night: {value: 0},
        haze: {value: new Vector3()},
        frameSize: {value: new Vector2()},
        reflections: {value: reflection.texture},
    };
    // 优先请求构建场景需要的模块。地形生成和纹理解码并行，全部就绪后再展示画布。
    const [world] = await Promise.all([
        loadWorld(scene, renderer, camera, uniforms, signal),
        textures(uniforms, renderer, signal),
    ]);
    if (signal.aborted) return;
    const {shadows, water, sky, stars, vista, photograph, life, pathside, land, shrubs, frameReflection} = world;
    let shadowDirty = true, swinging = false, lastMirror = -1, dusk, lastClock;
    function resize() {
        // 给倒影留出波纹与转头时需要的边缘，采样使用上一次真正拍摄时的矩阵。
        reflected.copy(camera);
        reflected.zoom = 0.91;
        reflected.updateProjectionMatrix();
        const size = renderer.getDrawingBufferSize(uniforms.frameSize.value);
        // 在原有像素预算内让倒影跟随画幅，竖屏给山影和水波保留更多的纵向细节。
        const scale = Math.min(1, Math.sqrt((768 * 448) / (size.x * size.y)));
        reflection.setSize(Math.max(1, Math.floor(size.x * scale)), Math.max(1, Math.floor(size.y * scale)));
        lastMirror = -1;
        shadowDirty = true;
    }
    function render({path, gait, radius, clock, px, py, active, now, probing, economical, resolution, night}) {
        const z = -path;
        const arrival = smoothstep(path, 55, 63.81);
        uniforms.clock.value = clock;
        uniforms.viewerZ.value = z;
        uniforms.night.value = night ? 1 : 0;
        stars.visible = night;
        if (night) uniforms.haze.value.set(0.127, 0.211, 0.31);
        else uniforms.haze.value.set(0.76, 0.825, 0.824);
        // 昼夜切换时以原来的视线为起点，避免在两侧树枝之间跳转。
        dusk = !active || lastClock === undefined || clock < lastClock ? Number(night) :
            clamp(dusk + (night ? 1 : -1) * (clock - lastClock) / 0.86, 0, 1);
        lastClock = clock;
        const route = lookAlong(walk, z, radius, camera.aspect, gait, smoothstep(dusk, 0, 1));
        // 随视线轻微侧身，近处的树干和远处的山因距离不同产生视差。正文不随镜头移动。
        const x = route.x + 0.26 * px;
        const y = route.y + 0.023 * Math.sin(clock * 0.48) + py * 0.095;
        const pitch = route.pitch + 0.186 * py;
        const yaw = route.yaw - 0.282 * px;
        camera.position.set(x, y, z);
        camera.rotation.set(pitch, yaw, 0, "YXZ");
        sky.position.copy(camera.position);
        pathside(z);
        land(z);
        vista(z);
        swinging = life.animate(clock, z, arrival);
        const shadowUpdated = shadows(z, shadowDirty || !active, shrubs, economical);
        shadowDirty = false;
        // 接近桥头前、走出桥尾后河岸遮住溪水。超宽视角能看到更远的两侧，多留转头余量。
        const wide = camera.aspect > 2.4;
        const lake = z < -36;
        water.visible = lake || (z < bridge + (wide ? 19 : 17.6) && z > bridge - (wide ? 7 : 4.5));
        if (!water.visible) lastMirror = -1;
        const distance = lake ? z + 65 : Math.max(0, z + 17);
        // 水面一直按上次拍摄的矩阵投影。转头主要消耗镜像视野的边缘余量，前进才改变倒影的视差。
        const travel = Math.abs(z - reflected.position.z);
        const turn = Math.abs(yaw - reflected.rotation.y) + Math.abs(pitch + reflected.rotation.x);
        const age = now - lastMirror;
        const edge = 0.078 / Math.max(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
        const stride = lake ? 0.1 + 0.052 * distance : 0.19 + 0.065 * distance;
        const moved = travel > stride * (economical ? 1.55 : 1);
        // 水纹每帧更新，水下机位尽量与树影错帧。转出留白、大幅跳转或暂停时立即补拍。
        const urgent = turn > edge || travel > stride * 2.6;
        const refresh = !shadowUpdated && (moved || age > (economical ? 125 : 86));
        if (water.visible && (lastMirror < 0 || !active || urgent || refresh || age > (economical ? 184 : 141))) {
            water.visible = false;
            reflected.position.set(x, -y, z);
            reflected.rotation.set(-pitch, yaw, 0, "YXZ");
            if (frameReflection(reflected, reflection, uniforms.mirrorSpace.value)) {
                const {viewport, height} = reflection;
                uniforms.mirrorRows.value.set((viewport.y + 0.5) / height, (viewport.y + viewport.w - 0.5) / height);
                sky.position.copy(reflected.position);
                shrubs(z, reflected, active ? 10 : Infinity);
                renderer.setRenderTarget(reflection);
                renderer.render(scene, reflected);
                renderer.setRenderTarget(null);
                sky.position.copy(camera.position);
                water.visible = true;
                lastMirror = now;
            } else lastMirror = -1;
        }
        // 叶柄直径约一厘米，投影不足半像素时只保留叶片。暂停仍提交完整模型。
        const pixels = 0.5 * uniforms.frameSize.value.y * resolution * camera.projectionMatrix.elements[5];
        shrubs(z, camera, active ? Math.max(10, 0.028 * pixels) : Infinity);
        photograph(scene, arrival, resolution, route.focus);
        if (!probing) {
            viewerZ = z;
            monkeySwinging = swinging;
            voices = life.voices;
        }
    }
    return {stops, render, resize, get moving() { return swinging || life.climbing; }};
}

// 按资源包并行加载。山体和植被模型随场景请求，绘制代码共用一个入口。
async function loadWorld(scene, renderer, camera, uniforms, signal) {
    const [{buildWorld}, {wildlife}, {starField}] = await Promise.all([
        import(/* webpackChunkName: "forest-world" */ "./world.js"),
        import(/* webpackChunkName: "forest-life" */ "./life.js"),
        import(/* webpackChunkName: "forest-woodland" */ "./stars.js"),
    ]);
    return buildWorld(scene, renderer, camera, uniforms, signal, {wildlife, starField});
}
