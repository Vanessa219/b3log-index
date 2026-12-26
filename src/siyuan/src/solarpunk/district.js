import {Box3, BufferAttribute, BufferGeometry, Sphere} from "three";
import {skyline} from "./skyline.js";

function unpack(data) {
    if (!data) return;
    const g = new BufferGeometry();
    for (const [key, {array, itemSize, normalized}] of Object.entries(data.attributes)) {
        g.setAttribute(key, new BufferAttribute(array, itemSize, normalized));
    }
    g.setIndex(new BufferAttribute(data.index, 1));
    g.boundingBox = new Box3().copy(data.box);
    g.boundingSphere = new Sphere().copy(data.sphere);
    return {
        geometry: () => g, deck: data.deck, screens: data.screens, depthStart: data.depthStart,
        displays: unpack(data.displays), panes: unpack(data.panes),
        groves: data.groves?.map(unpack),
    };
}

// 与近景并行生成天际线。所有楼体成功后按原顺序装入，失败时不会留下半个街区。
// file: 预览、跨域静态资源或受限的浏览器继续使用同一套分批生成逻辑。
export function prepareSkyline(signal) {
    const local = (place) => skyline(place, signal);
    if (location.protocol === "file:" || !globalThis.Worker) return local;
    let worker;
    try {
        worker = new Worker(new URL(/* webpackChunkName: "city-skyline" */ "./skyline-worker.js", import.meta.url));
    } catch {
        return local;
    }
    const ready = new Promise((resolve) => {
        const parts = [];
        function finish(result) {
            worker.terminate();
            signal.removeEventListener("abort", stop);
            resolve(result);
        }
        const stop = () => finish(null);
        signal.addEventListener("abort", stop, {once: true});
        worker.onerror = worker.onmessageerror = stop;
        worker.onmessage = ({data}) => {
            if (data === null) finish(parts);
            else if (data === false) stop();
            else parts.push(data);
        };
    });
    return async (place) => {
        const parts = await ready;
        if (signal.aborted) return;
        if (!parts) return local(place);
        for (const {data, shade, glass, reflect} of parts) place(unpack(data), shade, glass, reflect);
        // 结果只装配一次。已完成的 Promise 仍持有这份列表，移交给几何体后释放消息对数组的引用。
        parts.length = 0;
    };
}
