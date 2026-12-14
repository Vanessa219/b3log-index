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
import {materials} from "./materials.js";
import {lake} from "./lake.js";
import {walk, stops, approachZ, bridge} from "./route.js";

const approach = document.querySelector(".forest-approach");
const canvas = document.querySelector(".forest-scene");
const chapters = [...document.querySelectorAll(".forest-chapter")];
const motion = document.querySelector(".forest-motion");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const dark = matchMedia("(prefers-color-scheme: dark)");
const {lerp, clamp, smoothstep} = MathUtils;

async function run(context) {
    const renderer = new WebGLRenderer({canvas, context, antialias: false, alpha: false});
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
    const [world] = await Promise.all([buildWorld(scene, renderer, camera, uniforms), textures(uniforms)]);
    const {shadows, water, sky, stars, vista, photograph, life, pathside, land, shrubs} = world;
    const body = document.body;
    let active = !reduced.matches;
    let anchors = [],
        entry = 0,
        clock = 0,
        lastTime = 0,
        pending = 0,
        pointerX = 0,
        pointerY = 0;
    let shadowDirty = true;
    let swinging = false;
    let motionScale = 1,
        slowFrames = 0,
        fastFrames = 0,
        resolution = 1;
    let velocity = 0;
    let px = 0,
        py = 0,
        lastMirror = -1,
        path = 0,
        goal = 0;
    let width,
        height,
        footerEdge = Infinity;
    const footer = document.querySelector(".footer");
    const request = () => {
        if (!pending && !document.hidden && !context.isContextLost()) pending = requestAnimationFrame(draw);
    };
    function measure() {
        const y = window.scrollY;
        footerEdge = footer.getBoundingClientRect().top + y - innerHeight;
        const frame = approach.getBoundingClientRect();
        // 演示窗口离开后把视线交给小径，走过林口才露出主题轮播。
        entry = Math.max(1, y + frame.top - innerHeight * 0.58);
        anchors = [
            Math.max(entry + 1, y + frame.bottom - innerHeight * 0.58),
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
        const y = Math.max(0, scrollY);
        const to = anchors.findIndex((n) => n > y);
        if (to === 0) {
            goal = y < entry ? -1 - 0.12 * (1 - y / entry) : (y - anchors[0]) / (anchors[0] - entry);
        } else if (to === -1) {
            goal = stops.length - 1;
        } else {
            // 只在过桥时提前移动镜头。最后五张插图之间也按滚动距离匀速走向湖边。
            const span = anchors[to] - anchors[to - 1];
            const t = (y - anchors[to - 1]) / span;
            const visible = Math.min(1, (0.89 * height) / span);
            goal = to - 1 + (to === 3 ? lerp(t, smoothstep(t, 0, visible), 0.7) : t);
        }
        // 系统要求减少动态效果时，每一章保留一个静止视角。用户仍可显式开启动画。
        if (!active && reduced.matches) goal = goal < 0.5 ? (y < entry * 0.53 ? -1.12 : -0.64) : Math.round(goal);
        motion.style.transform = "translateY(" + Math.min(0, footerEdge - y) + "px)";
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
        resolution = motionScale = 1;
        slowFrames = fastFrames = 0;
        measure();
    }
    function setMotion(enabled) {
        active = enabled;
        motion.classList.toggle("is-still", !active);
        motion.title = active ? motion.dataset.pause : motion.dataset.play;
        motion.setAttribute("aria-label", motion.title);
        if (!active) {
            px = py = pointerX = pointerY = velocity = 0;
            path = goal;
        }
        lastTime = 0;
        if (anchors.length) scroll();
        request();
    }
    function draw(now) {
        pending = 0;
        if (context.isContextLost()) return;
        const dt = lastTime ? Math.min(0.12, (now - lastTime) / 1000) : 0;
        const turning = Math.abs(px - pointerX) + Math.abs(py - pointerY) > 0.001;
        // 停下脚步观看时，快速换手仍按运动帧率绘制。
        const moving = active && (swinging || turning || Math.abs(path - goal) > 0.00014);
        if (active && lastTime && dt < (moving ? 0.0145 : 0.029)) {
            request();
            return;
        }
        // 依据当前设备实测的帧间距调整运动中的采样密度。偶发长帧、切换标签页和首帧不参与判断。
        if (active && dt > 0 && dt < 0.118) {
            if (dt > 0.042) slowFrames++;
            else slowFrames = Math.max(0, slowFrames - 1);
            if (moving && dt < 0.026) fastFrames++;
            else fastFrames = 0;
            if (slowFrames >= 4) {
                motionScale = Math.max(0.68, motionScale - 0.08);
                slowFrames = 0;
            } else if (fastFrames >= 24) {
                motionScale = Math.min(1, motionScale + 0.08);
                fastFrames = 0;
            }
        }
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
            resolution = lerp(resolution, moving ? motionScale : 1, 1 - Math.exp(-dt * 4.3));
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
        swinging = life(clock, z, arrival);
        const shadowUpdated = shadows(z, shadowDirty || !active, shrubs);
        shadowDirty = false;
        // 桥头两侧留出转头和后退的余量。上坡后可从树隙看到湖面，需在林中提前更新湖光。
        water.visible = (z < bridge + 19 && z > bridge - 7) || z < -36;
        if (!water.visible) lastMirror = -1;
        const distance = z < -36 ? Math.max(0, z + 65) : Math.max(0, z + 17);
        // 低帧率滚动时，利用上一次倒影的投影矩阵重用相邻视点。停下或转头仍及时更新。
        const reuse = moving && motionScale < 0.85;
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
        if (active) request();
    }
    const elements = [motion, canvas, approach, ...chapters];
    // 场景加载或恢复时，用户可能已经滚到正文。插入或移除林间段落时把阅读位置留在原处。
    function showScene(visible) {
        let anchor;
        if (scrollY > 0) {
            const sections = document.querySelectorAll(
                "#slogan, .theme-gallery, .theme-gallery__choices, .feature, .feature__two, .feature__link .feature__desc"
            );
            for (const section of sections) {
                if (section.getBoundingClientRect().top <= innerHeight * 0.36) anchor = section;
            }
            if (footer.getBoundingClientRect().top < innerHeight) anchor = footer;
        }
        const top = anchor?.getBoundingClientRect().top;
        body.classList.toggle("in-forest", visible);
        for (const el of elements) el.hidden = !visible;
        if (anchor) window.scrollBy({top: anchor.getBoundingClientRect().top - top, behavior: "instant"});
    }
    const start = () => {
        showScene(true);
        setMotion(active);
        resize();
        path = goal;
        velocity = 0;
    };
    start();
    const layout = new ResizeObserver(measure);
    layout.observe(body);
    window.addEventListener("scroll", scroll, {passive: true});
    window.addEventListener("resize", resize);
    function aim(t) {
        const u = clamp((Math.abs(t) - 0.025) / 0.975, 0, 1);
        return Math.sign(t) * u * (0.69 + 0.31 * u * u);
    }
    function recenter() {
        pointerX = pointerY = 0;
    }
    document.documentElement.addEventListener("pointerleave", recenter);
    window.addEventListener("blur", recenter);
    window.addEventListener(
        "pointermove",
        (event) => {
            if (event.pointerType !== "mouse" || !active) return;
            pointerX = aim((event.clientX / width) * 2 - 1);
            pointerY = aim(1 - (event.clientY / height) * 2);
        },
        {passive: true}
    );
    document.addEventListener("visibilitychange", () => {
        lastTime = 0;
        request();
    });
    motion.addEventListener("click", () => setMotion(!active));
    dark.addEventListener("change", () => {
        shadowDirty = true;
        lastMirror = -1;
        request();
    });
    reduced.addEventListener("change", () => setMotion(!reduced.matches));
    canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        cancelAnimationFrame(pending);
        pending = 0;
        showScene(false);
    });
    canvas.addEventListener("webglcontextrestored", start);
}

async function buildWorld(scene, renderer, camera, uniforms) {
    const mat = materials(uniforms);
    const [{wildlife}, {trail}, {terrain, waterSurface}, {mountains}, {botany}, {starField}] = await Promise.all([
        import(/* webpackChunkName: "forest-life" */ "./life.js"),
        import(/* webpackChunkName: "forest-world" */ "./trail.js"),
        import(/* webpackChunkName: "forest-world" */ "./terrain.js"),
        import(/* webpackChunkName: "forest-range" */ "./range.js"),
        import(/* webpackChunkName: "forest-botany" */ "./botany.js"),
        import(/* webpackChunkName: "forest-woodland" */ "./stars.js"),
    ]);
    await yieldToPage();
    const shadows = daylight(scene, renderer, uniforms);
    const {water, sky} = lake(scene, uniforms, waterSurface());
    const stars = starField(sky, uniforms);
    const {trees, finish} = botany(scene, mat);
    await yieldToPage();
    const vista = mountains(scene, uniforms, trees);
    const photograph = lens(renderer, uniforms, camera, mat.depth);
    await yieldToPage();
    const life = await wildlife(scene, mat, uniforms);
    await yieldToPage();
    // 生成地形的同时预编译全部材质。溪水和倒影第一次进入视野时不再临时编译。
    const programs = renderer.compileAsync(scene, camera);
    const pathside = await trail(scene, mat, trees);
    const land = await terrain(scene, mat, trees);
    const shrubs = finish();
    await programs;
    return {shadows, water, sky, stars, vista, photograph, life, pathside, land, shrubs};
}

// 首次创建画布时请求高性能，显卡仍由浏览器选择。设备不支持时再尝试默认配置。
const context =
    canvas?.getContext("webgl2", {antialias: false, powerPreference: "high-performance"}) ||
    canvas?.getContext("webgl2", {antialias: false});
// 纹理或着色器不可用时保留静态背景和原有导航。
if (context) run(context).catch((error) => console.warn("Forest", error));
