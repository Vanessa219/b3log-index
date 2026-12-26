import {StaticDrawUsage, Uint16BufferAttribute, Uint32BufferAttribute} from "three";

// 场景只绑定一个 WebGL 上下文，丢失后会退出并重新建模。静态几何上传后只用包围体和索引数，
// 不再保存 CPU 副本。骨骼蒙皮、随风变形的顶点及实例矩阵仍在 CPU 上更新。
function releaseArray() {
    this.array = null;
}

export function releaseStaticBuffers(scene) {
    scene.traverse(({isMesh, geometry}) => {
        if (!isMesh || !geometry.index || geometry.attributes.position.usage !== StaticDrawUsage) return;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        for (const attribute of [geometry.index, ...Object.values(geometry.attributes)]) {
            if (attribute.usage === StaticDrawUsage && !attribute.isInstancedBufferAttribute) {
                attribute.onUpload(releaseArray);
            }
        }
    });
}

// 生成期间保留双精度，最后一次性转换为显卡属性。各通道按顶点数同步扩容，
// 避免为成片的树叶、楼体和地形反复扩展大型 JS 数组。
export function grow(array, length) {
    const next = new array.constructor(length);
    next.set(array);
    return next;
}

export class Vertices {
    count = 0;
    positions = new Float64Array();
    normals = new Float64Array();
    coordinates = new Float64Array();

    get xyz() {
        return this.positions.subarray(0, this.count * 3);
    }

    get uv() {
        return this.coordinates.subarray(0, this.count * 2);
    }

    reserve(size) {
        this.positions = grow(this.positions, size * 3);
        this.normals = grow(this.normals, size * 3);
        this.coordinates = grow(this.coordinates, size * 2);
    }

    append(p, n, u, w) {
        const i = this.count;
        if (3 * i === this.positions.length) this.reserve(Math.max(64, 2 * i));
        p.toArray(this.positions, 3 * i);
        n.toArray(this.normals, 3 * i);
        this.coordinates[2 * i] = u;
        this.coordinates[2 * i + 1] = w;
        this.count++;
        return i;
    }
}

export class Indices {
    array = new Uint32Array();
    length = 0;

    push(...values) {
        const end = this.length + values.length;
        if (end > this.array.length) this.array = grow(this.array, Math.max(192, end, 2 * this.array.length));
        for (let i = 0; i < values.length; i++) this.array[this.length++] = values[i];
    }

    append(indices, start = 0) {
        const end = this.length + indices.length - start;
        if (end > this.array.length) this.array = grow(this.array, Math.max(end, 2 * this.array.length));
        this.array.set(indices.array.subarray(start, indices.length), this.length);
        this.length = end;
    }

    attribute(vertices) {
        const Type = vertices <= 65535 ? Uint16BufferAttribute : Uint32BufferAttribute;
        return new Type(this.array.subarray(0, this.length), 1);
    }
}
