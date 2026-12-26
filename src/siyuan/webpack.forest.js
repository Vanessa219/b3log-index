const path = require("node:path");
const fs = require("node:fs");
const webpack = require("webpack");

module.exports = {
    entry: {main: {import: "./src/forest/index.js", library: {name: "SiYuanForest", type: "window"}}},
    output: {
        path: path.resolve(__dirname, "static"),
        filename: "forest.js",
        chunkFilename: "[name].js?[contenthash:8]",
        uniqueName: "siyuan",
    },
    module: {rules: [{test: /\.(webp|bin)$/, type: "asset/inline"}]},
    optimization: {
        splitChunks: {
            // 让后台建模脚本独立运行，不在工作线程中再加载网页的 Three.js 和场景分包。
            chunks: (chunk) => chunk.name?.startsWith("forest-"),
            cacheGroups: {
                recordings: {name: "forest-voices", test: /[\\/](croaks|meow|monkey|hill-monkey)\.bin$/, chunks: "async", enforce: true},
                shared: {name: "forest-shared", minChunks: 2, minSize: 0, priority: 10},
            },
        },
    },
    plugins: [
        new webpack.BannerPlugin({
            entryOnly: true,
            banner: [
                fs.readFileSync(path.join(__dirname, "node_modules/three/LICENSE"), "utf8"),
                "Star data from HYG 4.2 by David Nash, https://www.astronexus.com/projects/hyg",
                "Cropped, rotated and quantized. Star data under CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/",
            ].join("\n"),
        }),
    ],
    performance: {maxAssetSize: 570000, maxEntrypointSize: 570000},
};
