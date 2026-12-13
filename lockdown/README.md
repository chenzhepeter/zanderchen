# 封楼倒计时 · 恒屿中心

从作品站首页进入，或在仓库根目录运行 `python3 -m http.server 8080`，打开 [本地游戏](http://127.0.0.1:8080/lockdown/)。使用支持 WebGL 2 的桌面浏览器和键鼠。

单人 5v5。玩家和四名反恐队友对抗五名守方。双方阵亡后 5 秒复活，并补满当前配装的弹药与道具。玩家复活前可用方向键切换队友视角，存活队友也能接手拆弹。回合计时 120 秒，在装置旁长按 E 连续拆弹 8 秒。松手、离开或受击会重置拆弹进度。

| 回合 | 目标 | 封闭路线 |
| --- | --- | --- |
| A | 北翼机房 | 档案防火梯 |
| B | 东翼档案室 | 后勤货梯通道 |
| C | 玻璃会议厅 | 中庭主梯 |

六处楼层连接包括中庭主梯、西办公梯、东展厅梯、后勤货梯通道、档案防火梯和设备检修坡道。两条二楼连桥可以在进入一侧后换向。小地图标出关闭的通道，按 M 展开，按 F 查看另一层。

- **WASD** 移动，**Shift** 静步，**Ctrl** 蹲伏，**空格** 跳跃。
- **鼠标** 瞄准，**左键** 射击。狙击枪右键开关瞄具，其他武器按住右键收紧视野。开局可选卡宾枪或狙击枪。**1 / 2** 切换主武器和手枪，**R** 换弹。队友与守方采用不同配装，AI 会切换枪械并使用道具。
- **Q** 打开指令，再按 **1 / 2 / 3 / 4** 分路推进、向我集结、就地掩护或令队友拆弹。
- **Esc** 暂停。鼠标未锁定时可用方向键转动视角，或按住 **Alt** 移动鼠标。

| 按键 | 道具 | 游戏效果 |
| --- | --- | --- |
| 3 | 手雷 | 延时造成范围伤害，墙体可遮挡。 |
| 4 | 烟雾弹 | 烟幕持续约 12 秒，遮挡玩家和 AI 的视野。 |
| 5 | 诡雷 | 发出诱饵声，敌人进入附近范围时触发。 |
| 6 | 绊雷 | 生成短感应线，敌人穿过时触发。 |
| 7 | 门档 | 在空门洞加固，最长维持 14 秒。可以打坏，AI 会寻找替代路线。 |

运行 `node --test lockdown/tests/*.test.mjs` 验证路线、复活、装备、道具、拆弹与回合计时。

## 材质

使用内置 ImageGen 生成材质图集，石灰岩、橡木、地毯和混凝土保存于 [assets](assets/)。

最终提示词

> Use case: photorealistic-natural. Asset type: four seamless real-world PBR base-color material tiles for an original modern office tower browser game. Strict square 2-by-2 atlas with each material covering one exact quadrant edge to edge, no gutters or borders. Top left warm ivory honed limestone with subdued fine veins and subtle mineral fossils. Top right warm medium smoked oak veneer with close vertical grain, regular sheet without joints. Bottom left slate-blue gray woven office carpet, close-scale dense short loop weave. Bottom right medium cool-gray architectural cast concrete, fine aggregate and very subtle formwork wear without panel seams. Top-down front-on orthographic photographic material scans, same diffuse neutral exposure, sufficient low-contrast texture detail to tile across large surfaces. No objects, text, lighting gradients, directional shadows, perspective or floor edges.
