# 寒城机甲 · 白环城复电

原创单人浏览器 3D FPS。桌面浏览器可直接打开 `index.html`，也能从项目首页进入。游戏共享仓库内的 Three.js，无需构建步骤。

## 行动

破冰小队沿电车线进入白环城，穿过电车站高台、地下泵房和市政停车楼，夺回两处据点，再恢复避难区的供热。高台和地面通向同一目标，提供不同视线、掩体和补给。守军从侧面的维修门逐台进入街面。

- 小队沿各自的阵地推进，发现目标后交替换位与压制。钟摆使用长磁轨枪，回声用电子脉冲中断敌方锁定，楔石会主动接应受损或瘫痪的队友并展开护盾。
- 守军会躲开来弹、利用街角掩护，部分快速机型会在掩体后等待时机再出击。座舱会报告伏击方向。友军为青蓝色机体和空心菱形，敌军为红色机体和实心倒三角。
- 猎隼无人机锁定炮线，撞锤机短距突进，曲射机提前标记落点，重盾机会挡住正面的步枪射击。磁轨和电弧武器都能处理重盾，电弧还可干扰邻近敌机。
- 「封炉」会交替发射肩炮、炮线和环形震波。跳跃或上高台可避开震波。第一阶段击破充能的肩部模块，第二阶段瞄准交替打开的散热口，最后保护两名队友接入双终端，攻击露出的核心。
- 游戏参考了可选择路线和装备的单人战役以及多兵种城市推进。白环城、剧情、地图与机甲均为原创。[Call of Duty 单人战役指南](https://www.callofduty.com/guides/training/call-of-duty-modern-warfare-III-campaign-play-guides-training.html) · [Battlefield 单人战役](https://www.ea.com/games/battlefield/battlefield-6/features/global-scale-campaign)

## 操作

- **W A S D** 驾驶，**Shift** 推进，**空格** 短跳，**C** 降低机体。左键射击、右键瞄准、**R** 换弹。
- **长按 E** 操作终端、维修或重启附近队友。瘫痪机体保留 34 秒救援窗口。接近补给后按 **E** 使用或拾取。
- 玩家与队友脱离火力约 5 秒后，装甲会缓慢回充至 70%。医疗包和人工维修可以补到更高，瘫痪队友需要重启。
- **1 / 2 / 3** 切换步枪、穿甲磁轨和电弧投射器。
- **Esc** 暂停，可调画质、音量和灵敏度。鼠标未锁定时也可用方向键或按住 **Alt** 移动鼠标。
- 占领据点后补充步枪弹药。队伍至少有两台队友可行动时保存检查点，场上补给和特殊弹药随检查点记录。

运行 `node --test frostline/tests/*.test.cjs` 验证进场位置、坡道、掩体、预警范围、装甲回充和存档。

## 封面

[战前封面](assets/white-ring.jpg) 使用内置 ImageGen 生成。交战区、机甲模型、雨和反光实时渲染。

> Use case: stylized-concept. Asset type: original photorealistic 16:9 title background for a browser mech FPS, without text. Freezing rain in a 22nd-century district heating city at predawn. A single original military-industrial bipedal mech on the right third, heavy slate gray plated chassis, exposed knee hydraulics, narrow warm amber sensor, weathered and grounded. Low viewpoint from under a concrete tram bridge. Shattered tram track, wet charcoal asphalt and small reflecting puddles, snowbanks, fine rain in backlight, deep blue concrete towers, two amber municipal streetlights on the right, slight fog perspective. Keep the left half dim and compositionally quiet for live menu text. Realistic atmospheric materials and photography-like restrained exposure, crisp rain-worn steel, moody cold navy and tungsten, no graphic overlays, no text, no logos, original design.
