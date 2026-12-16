const fs = require("node:fs");
const path = require("path");
const PugPlugin = require("pug-plugin");
const sitePages = require("./site-pages.json");

module.exports = (env, argv) => {
  return {
    mode: argv.mode || "development",
    watch: argv.mode !== "production",
    devtool: argv.mode !== "production" ? "eval" : false,
    resolve: {
      extensions: [".pug"],
    },
    output: {
      publicPath: "",
      path: path.resolve(__dirname, "dist"),
    },
    entry: Object.fromEntries(Object.entries(sitePages).map(([key, page]) => [
      key, page.topic ? `./src/guide.pug?topicKey=${encodeURIComponent(key)}` : `./src/${key}.pug`,
    ])),
    plugins: [
      new PugPlugin(),
      {
        apply(compiler) {
          compiler.hooks.thisCompilation.tap("SiYuanSitemap", (compilation) => {
            compilation.hooks.processAssets.tap({
              name: "SiYuanSitemap",
              stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE,
            }, () => {
              const urls = Object.keys(sitePages).map((key) => {
                const pagePath = key === "index" ? "" : key === "en/index" ? "en/" : key + ".html";
                const root = "https://b3log.org/siyuan/";
                const loc = `<loc>${root}${pagePath}</loc>`;
                // 从最终页面提取图片，以免图片站点地图与实际展示内容分离。
                const html = compilation.getAsset(key + ".html").source.source().toString();
                const images = new Set(Array.from(html.matchAll(/<img\b[^>]*\bsrc="(https:\/\/b3log\.org\/siyuan\/static\/[^"]*feature\d+-\d+\.png)"/g), m => m[1]));
                if (!images.size) return `  <url>${loc}</url>`;
                return [
                  `  <url>${loc}`,
                  ...Array.from(images, url => `    <image:image><image:loc>${url}</image:loc></image:image>`),
                  "  </url>",
                ].join("\n");
              });
              const sitemap = [
                "<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
                "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\" xmlns:image=\"http://www.google.com/schemas/sitemap-image/1.1\">",
                ...urls,
                "</urlset>",
                "",
              ].join("\n");
              compilation.emitAsset("sitemap.xml", new compiler.webpack.sources.RawSource(sitemap));
            });
          });
        },
      },
    ],
    module: {
      rules: [
        {
          test: /\.pug$/,
          loader: PugPlugin.loader,
          options: {
            method: "render",
            data: {
              // 只为画面不同的平台保存单独的截图，其余沿用该语言的默认图。
              screenshotVariants(language) {
                const root = path.join(__dirname, "static", language === "zh" ? "zh" : "");
                return Object.fromEntries(["macos", "linux"].map(platform => [
                  platform, fs.readdirSync(path.join(root, platform)).filter(file => /^feature\d+-\d+\.png$/.test(file)).sort(),
                ]));
              },
            },
          },
        },
      ],
    },
  };
};
