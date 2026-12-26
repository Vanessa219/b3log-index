import {cityDensity, frameBudget} from "./performance.js";
import {yieldToPage} from "./math.js";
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
import {walk, stops, approachZ, boulder, bridge, clearing} from "./route.js";

const approach = document.querySelector(".forest-approach");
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
    function stop(preferStatic = false) {
        if (signal.aborted) return;
        dispose();
        fallback(preferStatic);
    }
    function failed(error) {
        if (signal.aborted) return;
        console.warn(city ? "Solarpunk" : "Forest", error);
        stop();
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
    let anchors = [],
        entry = 0,
        clock = city ? 1.35 : 0,
        lastTime = 0,
        pointerX = 0,
        pointerY = 0;
    let resolution = 1;
    let velocity = 0;
    let px = 0,
        py = 0,
        path = -1.12,
        goal = -1.12;
    let width, height, ratio, density;
    function measure() {
        if (probing) return;
        const y = window.scrollY;
        const frame = approach.getBoundingClientRect();
        // 在演示窗口和标语仍可见时就推进镜头，缩短纯背景段落也能保持平缓。
        entry = Math.max(1, y + frame.top - innerHeight * 0.92);
        anchors = [
            Math.max(entry + 1, y + frame.bottom - innerHeight * 0.26),
            ...chapters.map((section) => {
                const rect = section.getBoundingClientRect();
                return Math.min(
                    document.documentElement.scrollHeight - innerHeight,
                    y + rect.top + (rect.height - innerHeight) / 2
                );
            }),
        ];
        scroll();
    }
    function pathAt(y) {
        const to = anchors.findIndex((n) => n > y);
        if (to === 0) {
            return y < entry ? -1 - 0.12 * (1 - y / entry) : (y - anchors[0]) / (anchors[0] - entry);
        }
        if (to === -1) return stops.length - 1;
        // 只在过桥时提前移动镜头。最后一章按滚动距离匀速走向湖边。
        const span = anchors[to] - anchors[to - 1];
        const t = (y - anchors[to - 1]) / span;
        const visible = Math.min(1, (0.89 * height) / span);
        return to - 1 + (to === 3 ? lerp(t, smoothstep(t, 0, visible), 0.7) : t);
    }
    function scroll() {
        if (probing) return;
        const y = Math.max(0, scrollY);
        goal = pathAt(y);
        // 系统要求减少动态效果时，每一章保留一个静止视角。用户仍可显式开启动画。
        if (!active && reduced.matches) goal = goal < 0.5 ? (y < entry * 0.53 ? -1.12 : -0.64) : Math.round(goal);
        if (!active) path = goal;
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
            if (!city) px = py = 0;
            pointerX = px;
            pointerY = py;
            velocity = 0;
            path = goal;
        }
        resetTiming();
        if (anchors.length) scroll();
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
        path = goal;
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
            const moving = view.moving || turning || Math.abs(path - goal) > 0.00014;
            // 试绘不限帧，移动时约 60 帧，停留时约 30 帧。
            const result = budget.sample(now - lastTime, probing ? 0 : moving ? 14.5 : 29);
            if (result === "skip") return request();
            if (result === "suggest") hint.hidden = false;
            if (probing && result) reveal();
        }
        const exploring = city && document.body.classList.contains("scenery-only");
        if (city && view.directed) {
            pointerX = pointerY = 0;
            if (!active) px = py = 0;
        }
        const elapsed = lastTime ? (now - lastTime) / 1000 : 0;
        const dt = Math.min(0.12, elapsed);
        lastTime = now;
        if (active) {
            // 低帧率下车次、广告和机械臂仍按秒运行。视角阻尼单独限步，切回页面时不追赶后台时间。
            clock += city ? Math.min(0.25, elapsed) : dt;
            // 森林只平滑改变视口。都市的历史帧需要固定尺寸，只在档位变化时更新缓冲。
            if (!city) resolution = lerp(resolution, budget.scale, 1 - Math.exp(-dt * 6));
            // 临界阻尼让连续滚轮事件共享速度，快速反向时也保留减速过程。
            const frequency = exploring ? 8.6 : goal < 0 ? 17 : 23;
            const offset = path - goal;
            const speed = velocity + offset * frequency;
            const decay = Math.exp(-frequency * dt);
            path = goal + (offset + speed * dt) * decay;
            velocity = (velocity - frequency * speed * dt) * decay;
            if (Math.abs(path - goal) < 0.0001 && Math.abs(velocity) < 0.001) {
                path = goal;
                velocity = 0;
            }
            const follow = 1 - Math.exp(-dt * 5.5);
            px = lerp(px, pointerX, follow);
            py = lerp(py, pointerY, follow);
        }
        if (city) resizeBuffer(false);
        const sound = view.render({
            path, clock, px, py, active, now, probing,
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
    const reflection = new WebGLRenderTarget(768, 448);
    const uniforms = {
        clock: {value: 0},
        viewerZ: {value: 0},
        mirrorSpace: {value: new Matrix4()},
        night: {value: 0},
        haze: {value: new Vector3()},
        frameSize: {value: new Vector2()},
        reflections: {value: reflection.texture},
    };
    // 优先请求构建场景需要的模块。地形生成和纹理解码并行，全部就绪后再展示画布。
    const [world] = await Promise.all([
        buildWorld(scene, renderer, camera, uniforms, signal),
        textures(uniforms, renderer, signal),
    ]);
    if (signal.aborted) return;
    const {shadows, water, sky, stars, vista, photograph, life, pathside, land, shrubs} = world;
    let shadowDirty = true, swinging = false, lastMirror = -1;
    function resize() {
        // 给倒影留出波纹与转头时需要的边缘，采样使用上一次真正拍摄时的矩阵。
        reflected.copy(camera);
        reflected.zoom = 0.91;
        reflected.updateProjectionMatrix();
        renderer.getDrawingBufferSize(uniforms.frameSize.value);
        lastMirror = -1;
        shadowDirty = true;
    }
    function render({path, clock, px, py, active, now, probing, economical, resolution, night}) {
        const segment = clamp(Math.floor(path), 0, stops.length - 2);
        const z = path < 0 ? approachZ(-path) : lerp(stops[segment], stops[segment + 1], path - segment);
        const arrival = smoothstep(path, 5.2, 5.93);
        uniforms.clock.value = clock;
        uniforms.viewerZ.value = z;
        uniforms.night.value = night ? 1 : 0;
        stars.visible = night;
        if (night) uniforms.haze.value.set(0.127, 0.211, 0.31);
        else uniforms.haze.value.set(0.76, 0.825, 0.824);
        const route = walk(z, camera.aspect, active, night);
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
        // 桥头两侧留出转头和后退的余量。上坡后可从树隙看到湖面，需在林中提前更新湖光。
        water.visible = (z < bridge + 19 && z > bridge - 7) || z < -36;
        if (!water.visible) lastMirror = -1;
        const distance = z < -36 ? Math.max(0, z + 65) : Math.max(0, z + 17);
        // 低帧率滚动时，利用上一次倒影的投影矩阵重用相邻视点。停下或转头仍及时更新。
        const shifted =
            Math.abs(z - reflected.position.z) > (economical ? 0.23 + 0.074 * distance : 0.115 + 0.047 * distance) ||
            Math.abs(yaw - reflected.rotation.y) + Math.abs(pitch + reflected.rotation.x) > 0.013 + 0.0018 * distance;
        const age = now - lastMirror;
        // 较慢的设备尽量将树影与倒影错开一帧，大幅跳转后立即重绘。
        const defer = economical && shadowUpdated && age < 98 && Math.abs(z - reflected.position.z) < 2.4;
        const interval = (shadowUpdated ? 132 : 81) + (economical ? 40 : 0);
        if (water.visible && (lastMirror < 0 || !active || (!defer && shifted) || age > interval)) {
            water.visible = false;
            reflected.position.set(x, -y, z);
            reflected.rotation.set(-pitch, yaw, 0, "YXZ");
            sky.position.copy(reflected.position);
            shrubs(z, reflected, active ? 10 : Infinity);
            renderer.setRenderTarget(reflection);
            renderer.render(scene, reflected);
            renderer.setRenderTarget(null);
            uniforms.mirrorSpace.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
            sky.position.copy(camera.position);
            water.visible = true;
            lastMirror = now;
        }
        shrubs(z, camera, active && economical ? 16 : Infinity);
        photograph(scene, arrival, resolution);
        if (!probing) {
            viewerZ = z;
            monkeySwinging = swinging;
            voices = life.voices;
        }
    }
    return {render, resize, get moving() { return swinging || life.climbing; }};
}

async function buildWorld(scene, renderer, camera, uniforms, signal) {
    const [
        {wildlife}, {trail}, {terrain, waterSurface}, {mountains}, {botany}, {starField},
        {compileForest}, {materials}, {lens}, {daylight}, {lake},
    ] = await Promise.all([
        import(/* webpackChunkName: "forest-life" */ "./life.js"),
        import(/* webpackChunkName: "forest-world" */ "./trail.js"),
        import(/* webpackChunkName: "forest-world" */ "./terrain.js"),
        import(/* webpackChunkName: "forest-range" */ "./range.js"),
        import(/* webpackChunkName: "forest-botany" */ "./botany.js"),
        import(/* webpackChunkName: "forest-woodland" */ "./stars.js"),
        import(/* webpackChunkName: "forest-world" */ "./precompile.js"),
        import(/* webpackChunkName: "forest-world" */ "./materials.js"),
        import(/* webpackChunkName: "forest-world" */ "./lens.js"),
        import(/* webpackChunkName: "forest-world" */ "./sun.js"),
        import(/* webpackChunkName: "forest-world" */ "./lake.js"),
    ]);
    await yieldToPage();
    if (signal.aborted) return;
    const mat = materials(uniforms);
    const {shadows, silhouette} = daylight(scene, renderer, uniforms);
    const {water, sky} = lake(scene, uniforms, waterSurface());
    const stars = starField(sky, uniforms);
    // 先提交植被和水面的着色器，让编译与地形、动物建模并行。
    compileForest(renderer, scene, camera, mat, silhouette);
    const photograph = lens(renderer, uniforms, camera, mat.depth);
    const {trees, finish, lilyPads} = botany(scene, mat);
    await yieldToPage();
    if (signal.aborted) return;
    const vista = mountains(scene, uniforms, trees);
    await yieldToPage();
    if (signal.aborted) return;
    const life = await wildlife(scene, mat, uniforms, lilyPads);
    await yieldToPage();
    if (signal.aborted) return;
    renderer.compile(scene, camera);
    const pathside = await trail(scene, mat, trees);
    if (signal.aborted) return;
    const land = await terrain(scene, mat, trees);
    if (signal.aborted) return;
    const shrubs = finish();
    return {shadows, water, sky, stars, vista, photograph, life, pathside, land, shrubs};
}
