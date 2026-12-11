# 生化大逃杀 · 黑潮工厂

单人浏览器 3D 第一人称生存游戏。从作品站首页进入，或在仓库根目录运行 `python3 -m http.server 8080` 后打开 [本地游戏](http://127.0.0.1:8080/bioescape/)。需要支持 WebGL 2 的桌面浏览器。

开局共有 32 个角色，包括玩家、23 名幸存者和 8 只从外围接近的丧尸。初始尸群与所有增援都从北侧装卸口进入，沿已经打开的通道追击。幸存者会分散占位，从不同方向开火，并在受到近身威胁时边打边撤。被咬死的幸存者约 2 秒后会在原地转化。

玩家必须按顺序在十个检查点各连续驻守 10 秒。提前离开会清空该点的计时。完成驻守后开启通往下一处区域的防火门。外围通道、混凝土路障和维修平台提供掩护与高低位，可以从本局最后确认的检查点重试。

卸货车间、罐区堆场、总装车间和撤离码头各有一条诱捕道。靠近入口旁的黄色控制箱，按 E 启动诱饵。附近的丧尸会转向诱捕道，进去后会被永久扣留。每条诱捕道可扣留 6–8 只丧尸，小地图上的青色方块表示已启动。

| 操作 | 按键 |
| --- | --- |
| 移动、奔跑、跳跃 | WASD、Shift、空格 |
| 瞄准、射击、换弹 | 移动鼠标、右键举枪、左键射击、R 换弹 |
| 拾取、打开弹药箱、启动诱捕道 | E |
| 使用手榴弹、TNT、延迟方块 | 1、2、3 |
| 展开地图、暂停 | M、Esc |

丧尸会在被击退或击倒后恢复。射击头部的击退力更强，连续命中可将其击倒。手榴弹可压制丧尸 6–8 秒，TNT 可压制 9–12 秒，越靠近爆心，停顿越久。延迟方块会在前方展开一面维持 9 秒的透明墙，碰到墙的丧尸从接触时起停顿 9 秒。每个检查点的弹药箱可补充一次，附近还能拾取这些道具和医疗包。

运行 `node --test bioescape/tests/*.test.mjs` 可验证单入口增援、幸存者开火、武器和道具压制、永久诱捕、转化和检查点计时。

## 材质

使用内置 ImageGen 一次生成材质图集。从图集中裁出混凝土、瓦楞钢板、拉丝钢板和砖墙，保存到 [assets](assets/) 并用于实时 3D 场景。

最终提示词

> Use case: photorealistic-natural. Asset type: seamless material source sheet for an original realistic 3D abandoned industrial factory browser game. A perfectly square FOUR TILE 2 by 2 grid of flat orthographic PBR base-color scans, each occupying exactly one quarter with no borders, gaps, gutters or text. Top left: cool dark gray poured concrete shop floor, fine aggregate, tiny wear, low contrast. Top right: weather-stained desaturated blue-gray corrugated galvanized sheet metal, vertical ribs, mild oxidation, evenly repeated ribs. Bottom left: brushed dark steel plate, fine scratches and subtle mill scale, no large identifiable objects or patterns. Bottom right: dusty gray-brown red brick masonry with fine mortar and slight aging, horizontally running brick courses. Each surface reads at roughly 2-3 meters coverage. Real photographic material fidelity, neutral diffuse lighting, no directional lighting, no baked shadows, no 3D scene, no cracks crossing tile boundaries, no objects, no labels, no white separators.
