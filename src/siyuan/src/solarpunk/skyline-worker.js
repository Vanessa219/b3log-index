import {skyline} from "./skyline.js";

// 只转移最终的顶点和索引，生成楼宇时的控制点、临时数组随工作线程一起释放。
function pack(block, buffers) {
    if (!block) return;
    const geometry = block.geometry();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const attributes = {};
    for (const [key, {array, itemSize, normalized}] of Object.entries(geometry.attributes)) {
        attributes[key] = {array, itemSize, normalized};
        buffers.push(array.buffer);
    }
    const index = geometry.index.array;
    buffers.push(index.buffer);
    return {
        attributes, index, box: geometry.boundingBox, sphere: geometry.boundingSphere,
        deck: block.deck, screens: block.screens, depthStart: block.depthStart,
        displays: pack(block.displays, buffers),
        panes: pack(block.panes, buffers),
        groves: block.groves && Array.from(block.groves.values(), (part) => pack(part, buffers)),
    };
}

skyline((block, shade, glass, reflect) => {
    const buffers = [];
    const data = pack(block, buffers);
    self.postMessage({data, shade, glass, reflect}, buffers);
}).then(() => self.postMessage(null), () => self.postMessage(false));
