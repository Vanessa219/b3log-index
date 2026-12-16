import {Texture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping} from "three";
import {random, yieldToPage} from "./math.js";

// 在本地生成可平铺的多尺度噪声。四个通道分别用于斑驳的阴影、细纹、波纹和颗粒。
export function grainTexture() {
    const n = 256,
        rand = random(811);
    const texels = new Uint8Array(n * n * 4);
    const field = Float32Array.from({length: n * n}, rand);
    function noise(x, y, scale) {
        const u = (x * scale) / n,
            w = (y * scale) / n;
        const i = Math.floor(u),
            j = Math.floor(w);
        const a = (u - i) ** 2 * (3 - 2 * (u - i)),
            b = (w - j) ** 2 * (3 - 2 * (w - j));
        const p = i,
            q = (i + 1) % scale;
        const r = j * n,
            s = ((j + 1) % scale) * n;
        return ((1 - a) * field[p + r] + a * field[q + r]) * (1 - b) + ((1 - a) * field[p + s] + a * field[q + s]) * b;
    }
    for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
            const p = (x + n * y) * 4;
            const a = noise(x, y, 4),
                b = noise(x, y, 8),
                c = noise(x, y, 16),
                d = noise(x, y, 32),
                e = noise(x, y, 64),
                f = noise(x, y, 128);
            texels[p] = 125 * a + 62 * b + 35 * c + 18 * d + 9 * e + 6 * f;
            texels[p + 1] = 105 * c + 60 * d + 42 * e + 26 * f + 22 * field[p / 4];
            texels[p + 2] = 160 * b + 65 * c + 30 * d;
            texels[p + 3] = field[p / 4] * 255;
        }
    const map = new DataTexture(texels, n, n);
    map.wrapS = map.wrapT = RepeatWrapping;
    map.generateMipmaps = true;
    map.minFilter = LinearMipmapLinearFilter;
    map.magFilter = LinearFilter;
    map.needsUpdate = true;
    return map;
}

// 每个材质包在取得 WebGL 上下文后才加载。内嵌在独立分包中，本地文件预览也能安全地上传纹理。
export const Sprig = {leaf: 0, needles: 3, grass: 5, fern: 6, flowers: 7};

async function scan(source) {
    const image = new Image();
    image.src = (await source).default;
    await image.decode();
    const map = new Texture(image);
    map.anisotropy = 2;
    map.needsUpdate = true;
    return map;
}

export async function textures(uniforms, renderer, signal) {
    const maps = {
        fungi: import(/* webpackChunkName: "forest-world" */ "./maps/fungi.webp"),
        hare: import(/* webpackChunkName: "forest-life" */ "./maps/hare.webp"),
        coat: import(/* webpackChunkName: "forest-life" */ "./maps/roe.webp"),
        wood: import(/* webpackChunkName: "forest-wood", webpackFetchPriority: "low" */ "./maps/wood.webp"),
        woodRelief: import(/* webpackChunkName: "forest-wood-relief", webpackFetchPriority: "low" */ "./maps/wood-relief.webp"),
        soil: import(/* webpackChunkName: "forest-soil", webpackFetchPriority: "low" */ "./maps/soil.webp"),
        soilRelief: import(/* webpackChunkName: "forest-soil-relief", webpackFetchPriority: "low" */ "./maps/soil-relief.webp"),
        flora: import(/* webpackChunkName: "forest-flora", webpackFetchPriority: "low" */ "./maps/flora.webp"),
        leaves: import(/* webpackChunkName: "forest-plants", webpackFetchPriority: "low" */ "./maps/plants.webp"),
        woodland: import(/* webpackChunkName: "forest-woodland", webpackFetchPriority: "low" */ "./maps/woodland.webp"),
    };
    uniforms.grain = {value: grainTexture()};
    await Promise.all(
        Object.entries(maps).map(async ([id, source]) => {
            // 阴影材质会在图片解码前引用这些槽位，保持引用稳定。
            uniforms[id] = {value: null};
            uniforms[id].value = await scan(source);
        })
    );
    uniforms.coat.value.flipY = false;
    uniforms.hare.value.flipY = false;
    uniforms.fungi.value.flipY = false;
    uniforms.flora.value.flipY = false;
    uniforms.soil.value.anisotropy = uniforms.soilRelief.value.anisotropy = 4;
    uniforms.flora.value.anisotropy = 1;
    uniforms.flora.value.premultiplyAlpha = true;
    uniforms.leaves.value.anisotropy = 1;
    uniforms.leaves.value.premultiplyAlpha = true;

    // 在地形生成期间逐张上传，避免首次绘制一次性上传全部纹理。
    for (const id of ["grain", ...Object.keys(maps)]) {
        await yieldToPage();
        if (signal.aborted) return;
        renderer.initTexture(uniforms[id].value);
    }
}
