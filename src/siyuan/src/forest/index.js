import {frameBudget} from "./performance.js";
import {lens} from "./lens.js";
import {yieldToPage} from "./math.js";
import {daylight} from "./sun.js";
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
import {lake} from "./lake.js";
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
let voices;
export function surroundings() {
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

export async function start(context, fallback) {
    const controller = new AbortController();
    const {signal} = controller;
    let renderer;
    function stop(preferStatic = false) {
        if (signal.aborted) return;
        controller.abort();
        renderer?.dispose();
        fallback(preferStatic);
    }
    context.canvas.addEventListener("webglcontextlost", () => stop(), {signal});
    reduced.addEventListener("change", () => {
        if (reduced.matches) stop();
    }, {signal});
    try {
        renderer = new WebGLRenderer({canvas: context.canvas, context, antialias: false, alpha: false});
        await run(renderer, signal, stop);
    } catch (error) {
        console.warn("Forest", error);
        stop();
    }
}

async function run(renderer, signal, stop) {
    const canvas = renderer.domElement;
    // 着色器直接输出画面色值。主画面和水面倒影共用同一套程序，避免走出树林时临时编译。
    renderer.outputColorSpace = LinearSRGBColorSpace;
    const scene = new Scene();
    const camera = new PerspectiveCamera(54, 1, 0.07, 1100);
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
        buildWorld(scene, renderer, camera, uniforms),
        textures(uniforms, renderer, signal),
    ]);
    if (signal.aborted) return;
    const {shadows, water, sky, stars, vista, photograph, life, pathside, land, shrubs} = world;
    const budget = frameBudget();
    let probing = true, active = true;
    let anchors = [],
        entry = 0,
        clock = 0,
        lastTime = 0,
        pending = 0,
        pointerX = 0,
        pointerY = 0;
    let shadowDirty = true;
    let swinging = false;
    let resolution = 1;
    let velocity = 0;
    let px = 0,
        py = 0,
        lastMirror = -1,
        path = -1.12,
        goal = -1.12;
    let width, height;
    const request = () => {
        if (!pending && !document.hidden && !signal.aborted) pending = requestAnimationFrame(draw);
    };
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
    function scroll() {
        if (probing) return;
        const y = Math.max(0, scrollY);
        const to = anchors.findIndex((n) => n > y);
        if (to === 0) {
            goal = y < entry ? -1 - 0.12 * (1 - y / entry) : (y - anchors[0]) / (anchors[0] - entry);
        } else if (to === -1) {
            goal = stops.length - 1;
        } else {
            // 只在过桥时提前移动镜头。最后一章按滚动距离匀速走向湖边。
            const span = anchors[to] - anchors[to - 1];
            const t = (y - anchors[to - 1]) / span;
            const visible = Math.min(1, (0.89 * height) / span);
            goal = to - 1 + (to === 3 ? lerp(t, smoothstep(t, 0, visible), 0.7) : t);
        }
        // 系统要求减少动态效果时，每一章保留一个静止视角。用户仍可显式开启动画。
        if (!active && reduced.matches) goal = goal < 0.5 ? (y < entry * 0.53 ? -1.12 : -0.64) : Math.round(goal);
        if (!active) path = goal;
        request();
    }
    function resize() {
        width = Math.max(1, innerWidth);
        height = Math.max(1, innerHeight);
        camera.aspect = width / height;
        camera.fov = clamp((360 / Math.PI) * Math.atan(0.9 / camera.aspect), 40, 78);
        camera.updateProjectionMatrix();
        reflected.copy(camera);
        // 给倒影留出波纹与转头时需要的边缘，采样使用上一次真正拍摄时的矩阵。
        reflected.zoom = 0.91;
        reflected.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(Math.max(1, devicePixelRatio), 1.85, Math.sqrt(1810000 / (width * height))));
        renderer.setSize(width, height, false);
        renderer.getDrawingBufferSize(uniforms.frameSize.value);
        lastMirror = -1;
        shadowDirty = true;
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
            px = py = pointerX = pointerY = velocity = 0;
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
            console.warn("Forest", error);
            stop();
        }
    }
    function render(now) {
        if (active && lastTime) {
            const turning = Math.abs(px - pointerX) + Math.abs(py - pointerY) > 0.001;
            const moving = swinging || life.climbing || turning || Math.abs(path - goal) > 0.00014;
            // 试绘不限帧，移动时约 60 帧，停留时约 30 帧。
            const result = budget.sample(now - lastTime, probing ? 0 : moving ? 14.5 : 29);
            if (result === "skip") return request();
            if (result === "suggest") hint.hidden = false;
            if (probing && result) {
                probing = false;
                showScene(true);
                measure();
                path = goal;
                lastTime = 0;
            }
        }
        const dt = lastTime ? Math.min(0.12, (now - lastTime) / 1000) : 0;
        lastTime = now;
        if (active) {
            clock += dt;
            // 临界阻尼让连续滚轮事件共享速度，快速反向时也保留减速过程。
            const frequency = goal < 0 ? 17 : 23;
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
            resolution = lerp(resolution, budget.scale, 1 - Math.exp(-dt * 6));
        }
        const segment = clamp(Math.floor(path), 0, stops.length - 2);
        const z = path < 0 ? approachZ(-path) : lerp(stops[segment], stops[segment + 1], path - segment);
        const arrival = smoothstep(path, 5.2, 5.93);
        uniforms.clock.value = clock;
        uniforms.viewerZ.value = z;
        uniforms.night.value = dark.matches ? 1 : 0;
        stars.visible = dark.matches;
        if (dark.matches) uniforms.haze.value.set(0.127, 0.211, 0.31);
        else uniforms.haze.value.set(0.76, 0.825, 0.824);
        const route = walk(z, camera.aspect, active, dark.matches);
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
        const shadowUpdated = shadows(z, shadowDirty || !active, shrubs, budget.economical);
        shadowDirty = false;
        // 桥头两侧留出转头和后退的余量。上坡后可从树隙看到湖面，需在林中提前更新湖光。
        water.visible = (z < bridge + 19 && z > bridge - 7) || z < -36;
        if (!water.visible) lastMirror = -1;
        const distance = z < -36 ? Math.max(0, z + 65) : Math.max(0, z + 17);
        // 低帧率滚动时，利用上一次倒影的投影矩阵重用相邻视点。停下或转头仍及时更新。
        const reuse = budget.economical;
        const shifted =
            Math.abs(z - reflected.position.z) > (reuse ? 0.23 + 0.074 * distance : 0.115 + 0.047 * distance) ||
            Math.abs(yaw - reflected.rotation.y) + Math.abs(pitch + reflected.rotation.x) > 0.013 + 0.0018 * distance;
        const interval = (shadowUpdated ? 132 : 81) + (reuse ? 40 : 0);
        if (water.visible && (lastMirror < 0 || !active || shifted || now - lastMirror > interval)) {
            water.visible = false;
            reflected.position.set(x, -y, z);
            reflected.rotation.set(-pitch, yaw, 0, "YXZ");
            sky.position.copy(reflected.position);
            shrubs(z, reflected);
            renderer.setRenderTarget(reflection);
            renderer.render(scene, reflected);
            renderer.setRenderTarget(null);
            uniforms.mirrorSpace.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
            sky.position.copy(camera.position);
            water.visible = true;
            lastMirror = now;
        }
        shrubs(z, camera);
        photograph(scene, arrival, active ? resolution : 1);
        if (!probing) {
            viewerZ = z;
            monkeySwinging = swinging;
            voices = life.voices;
        }
        if (active) request();
    }
    const layout = new ResizeObserver(measure);
    signal.addEventListener("abort", () => {
        viewerZ = clearing;
        monkeySwinging = false;
        voices = undefined;
        cancelAnimationFrame(pending);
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
            if (probing || event.pointerType !== "mouse" || !active) return;
            pointerX = aim((event.clientX / width) * 2 - 1);
            pointerY = aim(1 - (event.clientY / height) * 2);
        },
        {passive: true, signal}
    );
    document.addEventListener("visibilitychange", resetTiming, {signal});
    motion.addEventListener("click", () => setMotion(!active), {signal});
    dark.addEventListener("change", () => {
        shadowDirty = true;
        lastMirror = -1;
        resetTiming();
    }, {signal});
    setMotion(true);
    resize();
}

async function buildWorld(scene, renderer, camera, uniforms) {
    const [{wildlife}, {trail}, {terrain, waterSurface}, {mountains}, {botany}, {starField}, {compileForest}, {materials}] = await Promise.all([
        import(/* webpackChunkName: "forest-life" */ "./life.js"),
        import(/* webpackChunkName: "forest-world" */ "./trail.js"),
        import(/* webpackChunkName: "forest-world" */ "./terrain.js"),
        import(/* webpackChunkName: "forest-range" */ "./range.js"),
        import(/* webpackChunkName: "forest-botany" */ "./botany.js"),
        import(/* webpackChunkName: "forest-woodland" */ "./stars.js"),
        import(/* webpackChunkName: "forest-world" */ "./precompile.js"),
        import(/* webpackChunkName: "forest-world" */ "./materials.js"),
    ]);
    await yieldToPage();
    const mat = materials(uniforms);
    const {shadows, silhouette} = daylight(scene, renderer, uniforms);
    const {water, sky} = lake(scene, uniforms, waterSurface());
    const stars = starField(sky, uniforms);
    const {trees, finish, lilyPads} = botany(scene, mat);
    await yieldToPage();
    const vista = mountains(scene, uniforms, trees);
    const photograph = lens(renderer, uniforms, camera, mat.depth);
    await yieldToPage();
    const life = await wildlife(scene, mat, uniforms, lilyPads);
    await yieldToPage();
    const programs = compileForest(renderer, scene, camera, mat, silhouette);
    const pathside = await trail(scene, mat, trees);
    const land = await terrain(scene, mat, trees);
    const shrubs = finish();
    await programs;
    return {shadows, water, sky, stars, vista, photograph, life, pathside, land, shrubs};
}
