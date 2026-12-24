import {ExtrudeGeometry, Path, Shape} from "three";
import {finish, v} from "./geometry.js";

// 三套字标共用 100 单位字高。轮廓依次为直线、二次或三次曲线；竖线分隔字腔，斜杠分隔独立部件。
// 在生成几何体前完成字距与倾斜，侧壁和倒角保持相同的实际厚度。
const script = {
    O: [85, "42 102,70 102 85 81 85 52,85 21 69 -2 42 -2,14 -2 0 19 0 48,0 80 17 102 42 102|42 97,25 97 18 79 18 50,18 21 26 3 43 3,60 3 67 22 67 50,67 80 59 97 42 97"],
    r: [50, "0 62,21 68,24 68,24 50,32 64 38 69 45 68,55 67 56 53 48 50,40 47 37 57 35 57,31 57 24 45 24 36,24 6,37 4,37 0,0 0,0 4,9 6,9 58,0 59"],
    b: [63, "-1 100,20 105,22 105,22 58,28 65 35 68 43 68,59 68 67 54 66 35,65 13 51 -2 32 -2,21 -2 13 2 7 5,7 97,-1 97|22 51,22 13,23 6 27 3 34 3,44 3 50 16 50 35,50 54 45 61 36 61,30 61 26 56 22 51"],
    i: [33, "0 62,22 68,24 68,24 12,24 5 29 5 35 11,37 8,31 0 23 -3 16 -1,9 1 9 6 9 14,9 58,0 59/15 99,27 99 27 81 15 81,3 81 3 99 15 99"],
    t: [39, "0 65,9 67,20 86,24 86,24 66,41 66,41 60,24 60,24 17,24 5 31 4 40 13,43 10,37 2 29 -2 22 -2,14 -2 9 3 9 14,9 60,0 60"],
};
const roman = {
    V: [94, "0 100,42 100,42 96,30 94,57 24,81 89,82 96 68 96,68 100,98 100,98 96,90 95 87 88,53 -1,47 -1,10 94,0 96"],
    E: [73, "0 100,69 100,71 76,67 76,62 93 57 94,29 94,29 55,49 55,55 55 56 68,60 68,60 36,56 36,55 49 49 49,29 49,29 6,56 6,63 6 71 27,75 27,71 0,0 0,0 4,12 6,12 94,0 96"],
    R: [89, "0 100,41 100,69 100 78 90 78 75,78 61 69 53 54 50,70 25 80 7 85 5,91 4,91 0,70 0,64 2 61 7 58 13,38 48,29 48,29 6,42 4,42 0,0 0,0 4,12 6,12 94,0 96|29 94,29 54,38 54,54 54 60 61 60 75,60 88 55 94 39 94"],
    D: [91, "0 100,39 100,76 100 93 83 93 51,93 18 74 0 39 0,0 0,0 4,12 6,12 94,0 96|29 94,29 6,40 6,66 6 74 26 74 51,74 78 65 94 39 94"],
};
const engineer = {
    A: [99, "0 0,39 100,60 100,99 0,77 0,70 20,29 20,22 0|35 38,64 38,49.5 79"],
    X: [91, "0 100,24 100,46 67,68 100,91 100,58 51,92 0,68 0,46 34,23 0,0 0,34 51"],
    I: [20, "0 0,20 0,20 100,0 100"],
    O: [92, "26 100,66 100,92 100 92 74,92 26,92 0 66 0,26 0,0 0 0 26,0 74,0 100 26 100|31 82,20 82 20 71,20 29,20 18 31 18,61 18,72 18 72 29,72 71,72 82 61 82"],
    M: [110, "0 0,0 100,21 100,55 41,89 100,110 100,110 0,90 0,90 63,62 15,48 15,20 63,20 0"],
};

const bowl = "0 100,40 100,83 100 83 40 40 40,13 40,13 0,0 0";
const eye = "|13 88,13 52,39 52,66 52 66 88 39 88";
const small = {
    A: [90, "0 0,38 100,52 100,90 0,76 0,66 26,24 26,14 0|28 38,62 38,45 84"],
    B: [74, "0 0,0 100,37 100,73 100 82 65 59 52,86 42 76 0 40 0|13 88,13 58,38 58,63 58 63 88 38 88|13 46,13 12,40 12,69 12 69 46 40 46"],
    C: [80, "81 83,70 97 59 101 43 101,18 101 0 80 0 50,0 19 17 -1 43 -1,60 -1 73 7 82 20,72 27,64 16 57 11 43 11,26 11 14 27 14 50,14 73 26 89 43 89,55 89 64 84 71 75"],
    D: [80, "0 0,0 100,35 100,96 100 96 0 35 0|13 88,13 12,35 12,78 12 78 88 35 88"],
    E: [63, "0 0,0 100,63 100,63 88,13 88,13 57,58 57,58 45,13 45,13 12,63 12,63 0"],
    F: [62, "0 0,0 100,62 100,62 88,13 88,13 55,56 55,56 43,13 43,13 0"],
    I: [13, "0 0,13 0,13 100,0 100"],
    L: [60, "0 100,13 100,13 12,60 12,60 0,0 0"],
    O: [88, "44 101,102 101 102 -1 44 -1,-14 -1 -14 101 44 101|44 89,3 89 3 11 44 11,85 11 85 89 44 89"],
    P: [72, bowl + eye],
    R: [76, bowl.replace("13 40", "76 0,60 0,35 40,13 40") + eye],
    S: [70, "68 86,43 114 1 101 1 74,1 42 56 49 56 27,56 7 25 5 8 24,0 14,26 -12 70 -3 70 28,70 61 15 53 15 74,15 90 40 96 60 76"],
    T: [76, "0 100,76 100,76 88,45 88,45 0,31 0,31 88,0 88"],
    U: [79, "0 100,13 100,13 36,13 2 66 2 66 36,66 100,79 100,79 35,79 -14 0 -14 0 35"],
    V: [90, "0 100,15 100,45 17,75 100,90 100,52 0,38 0"],
    W: [125, "0 100,14 100,32 19,56 100,69 100,93 19,111 100,125 100,101 0,86 0,62 77,39 0,24 0"],
    "+": [72, "0 44,0 56,30 56,30 86,42 86,42 56,72 56,72 44,42 44,42 14,30 14,30 44"],
    "/": [56, "0 0,43 100,56 100,13 0"],
    " ": [37, ""],
};

// 点坐标以招牌中心为原点，面向顾客的一侧是世界坐标的 -X。
export function lettering(word, offset, baseline, height, tracking) {
    const font = word === "Orbit" ? script : word === "VERDE" ? roman : word === "AXIOM" ? engineer : small;
    const skew = font === script ? 0.161 : 0;
    const size = height / 100;
    const glyphs = Array.from(word, (c) => font[c]);
    const span = glyphs.reduce((sum, [advance]) => sum + advance * size, 0) + (word.length - 1) * tracking;
    let x = offset - (span + skew * height) / 2;
    function outline(path, contour) {
        for (const [i, term] of contour.split(",").entries()) {
            const points = term.split(" ").map(Number);
            for (let k = 0; k < points.length; k += 2) {
                points[k] = x + (points[k] + points[k + 1] * skew) * size;
                points[k + 1] = baseline + points[k + 1] * size;
            }
            if (!i) path.moveTo(...points);
            else if (points.length === 2) path.lineTo(...points);
            else if (points.length === 4) path.quadraticCurveTo(...points);
            else path.bezierCurveTo(...points);
        }
        path.closePath();
        return path;
    }
    const shapes = [];
    for (const [advance, paths] of glyphs) {
        if (paths) {
            for (const piece of paths.split("/")) {
                const [outer, ...holes] = piece.split("|");
                const shape = outline(new Shape(), outer);
                shape.holes = holes.map((hole) => outline(new Path(), hole));
                shapes.push(shape);
            }
        }
        x += advance * size + tracking;
    }
    return shapes;
}

export function cast(b, shapes, depth, edge, front, side, material) {
    const letters = new ExtrudeGeometry(shapes, {
        depth, bevelSize: edge, bevelThickness: edge, bevelSegments: 2, curveSegments: depth < 0.04 ? 9 : 13,
    });
    const {position, normal} = letters.attributes;
    for (let i = 0; i < position.count; i += 3) {
        const nz = normal.getZ(i);
        if (nz < -0.999 || normal.getX(i) ** 2 + normal.getY(i) ** 2 + nz ** 2 < 0.5) continue;
        const k = b.xyz.length / 3;
        const face = nz > 0.999;
        for (let j = i; j < i + 3; j++) {
            const z = position.getZ(j);
            const p = b.at(position.getX(j), position.getY(j), z + edge + 0.007);
            const n = v(-normal.getZ(j), normal.getY(j), normal.getX(j));
            b.point(p, n, face ? front : side, face ? material : finish.metal, z / depth, nz);
        }
        b.faces.push(k, k + 1, k + 2);
    }
    letters.dispose();
}
