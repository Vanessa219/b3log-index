# 首页场景素材

页面使用本地资源。修改 `src/forest` 后，在 `src/siyuan` 运行 `pnpm run build` 生成网页与场景分包。

## 森林湖泊和光合都市环境声

`static/sounds/` 下的立体声素材由 OpenAI Sound 根据场景描述生成，经均衡、瞬态控制和响度校准后编码为 48 kHz MP3。每个脚本只给当前的 `script` 元素附上 Base64 编码的 `mp3` 数据，使直接打开本地首页和在线访问共用同一套播放逻辑。用户开启声音后，`static/ambient.js` 才按位置和昼夜加载、解码和混合。

- 森林用 `meadow`、`grove`、`dusk`、`grass` 表现林间风声、鸟鸣与夜虫。木桥下是 `brook`，湖滩是 `shore`。
- 都市用 `avenue`、`midnight`、`roastery`、`atrium` 表现日夜街景、咖啡店与种植舱。露台也能听到树叶与夜虫。
- `rail` 和 `shuttle` 跟随交通工具移动。`platform` 中到站、开门、关门警示、闭锁四个片段分别从第 0、2、4、6 秒开始，触发时机跟随站台动画。

## 林间动物叫声

以下录音均来自 Freesound，按 [CC0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。取高清预览中的片段，滤除低频噪声，首尾淡入淡出，按下方蛙鸣的格式编码。页面从本地的 `forest-voices.js` 播放。

| 文件 | 录音 | 截取时间（秒） |
| --- | --- | --- |
| `meow.bin` | Luke100000 的 [Kitten meows](https://freesound.org/people/Luke100000/sounds/476918/) | 6.037–6.497 |
| `monkey.bin` | TheKingOfGeeks360 的 [Primates - Vervet Monkey](https://freesound.org/people/TheKingOfGeeks360/sounds/839838/) | 0.090–1.070，降低两声之间的底噪 |
| `hill-monkey.bin` | craigsmith 的 [G12-21-Monkey Chattering](https://freesound.org/people/craigsmith/sounds/437953/) | 6.710–7.260，低通滤波减轻高频噪声 |

## 湖边蛙鸣

`croaks.bin` 取自 Breviceps 的池塘录音 [Croaking Frogs](https://freesound.org/people/Breviceps/sounds/573584/)（[CC0](https://creativecommons.org/publicdomain/zero/1.0/)）。分别从 0.085、2.615 和 3.580 秒起截取 360 毫秒，滤除低频风噪并淡入淡出。三个片段依次存为 12 kHz 单声道，每段 4320 个有符号字节，每个样本按 `127 × sign(x) × √|x|` 量化。页面在本地播放，不连接录音网站。

## 夜空

`stars.bin` 取自 David Nash 的 [HYG 4.2 星表](https://www.astronexus.com/projects/hyg)，经筛选、旋转和量化后仍按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 发布。网页随场景加载这份星表子集，不请求定位或天文服务。镜头使用固定星空，月亮跟随场景的主光方向。

从 [原始 CSV](https://www.astronexus.com/downloads/catalogs/hygdata_v42.csv.gz) 排除太阳，保留视星等 `mag ≤ 6.12` 的恒星。按北纬 25°、地方恒星时 1.06 小时、方位角 92°，将 `rarad` 和 `decrad` 转为地平坐标。只取与镜头朝向夹角在 ±1.69 弧度以内且仰角不低于 0.059 弧度的记录，保留原顺序。

每条记录 6 字节，整数字段按小端字节序存放，量化时四舍五入。

| 字段 | 类型 | 解码方式 |
| --- | --- | --- |
| 相对方位角 | Uint16 | (值 − 32768) / 16384 弧度 |
| 仰角 | Uint16 | 值 / 32768 弧度 |
| 视星等 | Uint8 | 值 / 32 − 1.6 |
| B−V 色指数 | Uint8 | 值 / 100 − 0.4，原表空值取 0.44，超出范围时取边界 |

## 材质与远景

下列资源来自 [Poly Haven](https://polyhaven.com/license)，均为 CC0。

| 用途 | 原始资源 | 作者 |
| --- | --- | --- |
| 木材 | [Jolcham Oak Bark 01](https://polyhaven.com/a/jolcham_oak_bark_01) | Charlotte Baglioni |
| 木材 | [Pine Bark](https://polyhaven.com/a/pine_bark) | Dimitrios Savva |
| 木材 | [Weathered Planks](https://polyhaven.com/a/weathered_planks) | Dario Barresi, Dimitrios Savva |
| 地表 | [Grass Path 3](https://polyhaven.com/a/grass_path_3) | Rob Tuytel |
| 地表 | [Mossy Rock](https://polyhaven.com/a/mossy_rock) | Rob Tuytel |
| 地表 | [Forest Ground 04](https://polyhaven.com/a/forest_ground_04) | Rob Tuytel, Rico Cilliers |
| 地表 | [Forest Floor](https://polyhaven.com/a/forest_floor) | eye-candy.xyz |
| 植被 | [Shrub 04](https://polyhaven.com/a/shrub_04) | Rico Cilliers |
| 植被 | [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel, Rico Cilliers |
| 植被 | [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) | Rob Tuytel, Rico Cilliers |
| 植被 | [Grass Medium 01](https://polyhaven.com/a/grass_medium_01) | Rob Tuytel, Rico Cilliers |
| 植被 | [Flower Ursinia](https://polyhaven.com/a/flower_ursinia) | Jenelle van Heerden, Rico Cilliers |
| 植被 | [Tree Small 02](https://polyhaven.com/a/tree_small_02) | Rico Cilliers |
| 远林 | [Misty Pines](https://polyhaven.com/a/misty_pines) | Greg Zaal |

- `wood.webp` 左半部为橡树皮，右上为松树皮，右下为风化木板。
- `soil.webp` 从左到右、从上到下依次为草径、苔石、林地与落叶。木材和地表将环境遮蔽的 35% 混入漫反射颜色。每个单元的循环外沿占图集边长的 1/64，采样时使用未取模的坐标求导。
- 两张 `*-relief.webp` 沿用对应的图集布局。红、绿通道保存 OpenGL 法线的 X、Y 分量，蓝通道为 64% 环境遮蔽和 36% 粗糙度的混合。
- `plants.webp` 按 4 × 4 布置带透明通道的叶簇、枝条和花草。叶片边缘的透明度也用于遮挡阳光。
- `woodland.webp` 由 Misty Pines 全景压缩动态范围后生成。

## 湖畔山脉

`range.bin` 使用美国地质调查局 [3DEP 1 角秒高程数据](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) 的 [n44w111 图幅](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1/TIFF/current/n44w111/USGS_1_n44w111.tif)。这些数据属于公有领域。以北纬 43.757°、西经 110.711° 为取景中心，朝向 268°，按场景需要调整左侧山麓与纵横比例。雪线、日照、湖岸植被和水中倒影均在三维场景中绘制。

- 文件头为 6 个小端 Uint16，依次为列数、行数、最近和最远采样半径（米）、半视角（度）与保留位
- 各行依次覆盖半径 1510 至 15000 米的扇区。高程为小端 Uint16，除以 25 后减 2 得到相对水面高度。随后的照明值每点占 1 字节，高四位为直射光可见度，低四位为天空可见度
- 最后一段为按行排列的可见性位图，低位在前。以网格右下角顶点的索引查位。只跳过完全浸没的面和从整段湖畔路径看都被前排山脊遮住的面。变更路径、视点高度或高程时需要重新检查遮挡

## 植被和菌类

以下模型来自 [tevy](https://tevy.dev/)，以 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。`flora.webp` 和 `flora.bin` 使用相同顺序，括号中为模型的细节级别。

| 第一列 | 第二列 | 第三列 | 第四列 |
| --- | --- | --- | --- |
| [羽扇豆](https://tevy.dev/models/lupine-clump) (1) | [三叶草](https://tevy.dev/models/clover-patch) (1) | [峨参](https://tevy.dev/models/cow-parsley) (1) | [鹿舌蕨](https://tevy.dev/models/harts-tongue-fern) (2) |
| [荨麻](https://tevy.dev/models/nettle-clump) (2) | [石南](https://tevy.dev/models/heather-clump) (1) | [苔草](https://tevy.dev/models/sedge-tuft) (1) | [越橘](https://tevy.dev/models/bilberry-bush) (2) |
| [草甸草](https://tevy.dev/models/meadow-grass-patch) (2) | [榛树](https://tevy.dev/models/hazel-shrub) (2) | [白桦](https://tevy.dev/models/silver-birch) (2) | [垂苔](https://tevy.dev/models/hanging-moss-medium) (0) |
| [睡莲](https://tevy.dev/models/water-lily-pads) (1) | [香蒲](https://tevy.dev/models/cattail-clump-sparse) (1) | [芦苇](https://tevy.dev/models/common-reed) (1) | [蹄盖蕨](https://tevy.dev/models/lady-fern) (2) |

- 每格为 256 × 256 像素，四周保留 2 像素的外沿。芦苇只保留一部分完整的茎叶，由多组实例组成水边的植被
- 每种植物以一个小端 Uint16 表示子网格数量。每组按顺序存放叶片标记、顶点数和索引数（均为小端 Uint16），紧随顶点和小端 Uint16 三角形索引
- 每个顶点占 12 字节。前三个小端 Int16 除以 1536 得到位置。两个字节表示 UV，叶片使用 Uint8 除以 255，木质部分使用 Int8 除以 12。其后三个 Int8 表示法线，末字节的高四位和低四位分别表示亮度和随风摆动的权重
- 越橘和蹄盖蕨只从模型读取生长范围。`understory.js` 在此范围内生成越橘分枝、果实和蕨类的羽叶，两者都用实体叶片参与遮挡和投影
- `broadleaf.js` 从榛树每组 4 个顶点、白桦每组 13 个顶点读取叶簇的生长范围，将细枝接到原来的木质骨架上。沿枝梢交替长出的单叶各有朝向，沿主脉弯折，从 `plants.webp` 第一列的两张单叶纹理中取样
- `grove.js` 为灌木和树冠生成带叶的枝梢。沿路松树、坡地松树和湖边松树共享分层的针叶枝模型，远岸林线用多层闭合的树冠。渲染时分别按主镜头、光源和水面视野筛选实例
- `fungi.webp` 与 `fungi.bin` 依次为 [毒蝇鹅膏](https://tevy.dev/models/fly-agaric) 和 [牛肝菌](https://tevy.dev/models/porcini-mushroom)。每组先存顶点数和索引数，再写顶点和三角形索引。每个顶点用三个 Int16 存储位置（除以 131072），三个 Int16 存储法线（除以 32767），两个 Uint16 存储 UV（除以 65535）。计数和索引为 Uint16，所有字段均采用小端字节序

## 梅花鹿和白兔

`roe.bin` 和 `roe.webp` 来自 [tevy 的 Roe Deer](https://tevy.dev/models/roe-deer) 的第一级简化模型，按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。保留原网格、UV 和骨骼权重。混合站立与进食动作后，按草坡上四个落蹄点反推腿部关节。每秒采样 10 帧，共 135 帧。浏览器在相邻帧之间插值，只在草地可见时计算蒙皮。

在 `src/siyuan/` 下运行 `node scripts/bake-roe.mjs 路径/roe.glb` 可由原始模型生成 `src/forest/maps/roe.bin`，也可用第二个参数指定输出路径。

运行 `node scripts/bake-sika.mjs` 从仓库中的 `roe.bin` 生成首页使用的 `sika.bin`。脚本移除原角，重新塑造耳廓、颈部、胸廓、后腿与短尾，并调整抬头时的骨骼姿态。`grazers.js` 将分叉茸角绑定到头骨，`materials.js` 在静止姿态上绘制夏毛、白斑、背线和臀斑。改变鹿的位置、地面高度或坡度后，需重新核对落蹄点并运行 `pnpm test`。

白兔使用 [Mountain Hare](https://tevy.dev/models/mountain-hare) 的第一级简化模型。将低头、进食和跳跃动作按每秒 16 帧烘焙到 `hare.bin`，在着色器中使用 `hare.webp` 的纹理明暗调整毛色。黑白猫和松鼠的造型及动作由 `visitors.js` 生成。

两种骨骼动画的二进制数据均使用小端字节序，各段连续存放。

| 段 | 类型 | 取值 |
| --- | --- | --- |
| 头部 | 4 个 Uint32 | 顶点数、索引数、骨骼数、帧数 |
| 三角形索引 | Uint16 | 每个索引一个值 |
| 静止位置 | Int16 | 每个顶点三个值，除以 32767 |
| 蒙皮变换 | Int16 | 依次按帧、骨骼、行存储 3 × 4 矩阵，除以 16384 |
| 骨骼索引 | Uint8 | 每个顶点四个值 |
| 骨骼权重 | Uint8 | 每个顶点四个值，除以 255 |
| 纹理坐标 | Uint16 | 每个顶点两个值，除以 65535，保留 glTF 的纵轴方向 |
