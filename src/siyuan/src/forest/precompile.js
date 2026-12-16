import {BufferGeometry, Color, Group, InstancedMesh, Mesh} from "three";

// 地形尚未生成，带独立颜色的林木实例和只在绘制时替换的材质还不在场景里。
// 用空几何体声明这些着色器组合，只参与编译，不进入渲染队列。
export function compileForest(renderer, scene, camera, mat, silhouette) {
    const variants = new Group();
    const geometry = new BufferGeometry();
    for (const material of [mat.solid, mat.foliage, silhouette]) {
        const mesh = new InstancedMesh(geometry, material, 1);
        mesh.setColorAt(0, new Color());
        variants.add(mesh);
    }
    for (const material of [mat.depth, silhouette]) {
        variants.add(new Mesh(geometry, material), new InstancedMesh(geometry, material, 1));
    }
    return Promise.all([
        renderer.compileAsync(scene, camera),
        renderer.compileAsync(variants, camera, scene),
    ]);
}
