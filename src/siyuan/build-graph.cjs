// Regenerate the standalone browser assets with pnpm run build:graph [path-to-siyuan].
// Uses TypeScript from the client's app installation. Regular website builds use the committed files.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const webpack = require("webpack");

const revision = "d03883ddcef10f6713d2d996779e0e68d0b857ec";
const repo = path.resolve(process.argv[2] || path.join(__dirname, "../../../siyuan"));
const ts = require(path.join(repo, "app/node_modules/typescript"));
const read = file => execFileSync("git", ["show", revision + ":" + file], {cwd: repo, encoding: "utf8"});
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "siyuan-graph-"));
process.on("exit", () => fs.rmSync(stage, {recursive: true, force: true}));
const dir = "app/src/layout/dock/graph/";
const source = "https://github.com/siyuan-note/siyuan/tree/" + revision;
const files = ["GraphEngine", "canvasRenderer", "core", "labelRenderer", "layoutCore", "layoutWorker", "renderer",
    "types"].map(name => dir + name + ".ts");
for (const file of [...files, "app/src/util/color.ts"]) {
    const target = path.join(stage, file);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.writeFileSync(target, read(file));
}

// Keep the website's rendering changes separate from the desktop checkout.
execFileSync("git", ["apply", path.join(__dirname, "graph-preview.patch")], {cwd: stage});
for (const file of [...files, "app/src/util/color.ts"]) {
    const target = path.join(stage, file);
    fs.writeFileSync(target, ts.transpileModule(fs.readFileSync(target, "utf8"), {
        compilerOptions: {target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext},
    }).outputText);
}

webpack({
    mode: "production",
    context: stage,
    entry: "./" + dir + "GraphEngine.ts",
    resolve: {extensions: [".ts"]},
    output: {
        path: path.join(__dirname, "static"),
        filename: "siyuan-graph.js",
        chunkFilename: "siyuan-graph-worker.js?[contenthash:8]",
        library: {name: "SiYuanGraph", type: "self"},
        uniqueName: "siyuanGraph",
    },
    plugins: [new webpack.BannerPlugin({
        banner: "SiYuan GraphEngine | Copyright SiYuan contributors | AGPL-3.0 | Website rendering adaptations: graph-preview.patch | Source: " + source + "/app/src",
        stage: webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
    })],
}, (err, stats) => {
    if (err) throw err;
    console.log(stats.toString({modules: false, chunks: false}));
    if (stats.hasErrors()) process.exitCode = 1;
});
