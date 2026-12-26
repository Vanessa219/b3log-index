import {releaseStaticBuffers} from "../vertices.js";
import {botany} from "./botany.js";
import {frameReflection, lake} from "./lake.js";
import {lens} from "./lens.js";
import {materials} from "./materials.js";
import {yieldToPage} from "./math.js";
import {compileForest} from "./precompile.js";
import {mountains} from "./range.js";
import {daylight} from "./sun.js";
import {terrain, waterSurface} from "./terrain.js";
import {trail} from "./trail.js";

export async function buildWorld(scene, renderer, camera, uniforms, signal, {wildlife, starField}) {
    await yieldToPage(signal);
    const mat = materials(uniforms);
    const {shadows, silhouette} = daylight(scene, renderer, uniforms);
    const {water, sky} = lake(scene, uniforms, waterSurface());
    const stars = starField(sky, uniforms);
    // 先提交植被和水面的着色器，让编译与地形、动物建模并行。
    compileForest(renderer, scene, camera, mat, silhouette);
    const photograph = lens(renderer, uniforms, camera, mat.depth);
    const {trees, finish, lilyPads} = botany(scene, mat);
    await yieldToPage(signal);
    const vista = mountains(scene, uniforms, trees);
    await yieldToPage(signal);
    const life = await wildlife(scene, mat, uniforms, lilyPads, signal);
    await yieldToPage(signal);
    renderer.compile(scene, camera);
    const pathside = await trail(scene, mat, trees, signal);
    if (signal.aborted) return;
    const land = await terrain(scene, mat, trees, signal);
    if (signal.aborted) return;
    const shrubs = finish();
    releaseStaticBuffers(scene);
    return {shadows, water, sky, stars, vista, photograph, life, pathside, land, shrubs, frameReflection};
}
