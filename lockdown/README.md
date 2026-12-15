# 封楼倒计时 · 恒屿中心 V2.3.1

从作品站首页进入，或在仓库根目录运行 `python3 -m http.server 8080`，打开 [本地游戏](http://127.0.0.1:8080/lockdown/)。使用支持 WebGL 2 的桌面浏览器和键鼠。

## 版本记录

作品站的游戏卡片和标题页右上角都可以打开[更新记录](index.html#versions)。按 Esc 或点关闭按钮返回。对局时左上角小地图顶部显示 FPS，每半秒根据实际绘制的帧数更新一次。暂停和恢复期间的时间不计入统计。

- **V2.3.1**　每局延长到 3 分钟，放大左上角的实时帧率。门柱读卡器改用低亮度贴图，门框灯带在最后 30 秒平滑变色。
- **V2.3**　两套阵营角色使用程序化生成的 13 骨骼蒙皮网格。脚步跟随位移，近处角色会根据台阶高度调整双腿。第一人称增加冲刺、急停、落地、瞄准过渡和医疗包动作。脚步声随距离、楼层、遮挡和地面材质变化。开启系统的「减少动态效果」可减弱镜头与手部晃动。
- **V2.2**　载入时按楼层烘焙地面光照和接触阴影，从已有贴图生成法线和粗糙度。精细模式显示中庭光束与浮尘。最后 30 秒应急灯渐亮，破窗后碎片会落地并在 5 秒后清除。
- **V2.1**　玻璃和门档变化时重算受影响的局部路网。保留短按鼠标输入，重新锁定鼠标的点击只用于锁定。玩家复活后，已开始拆弹的队友会继续执行，直到任务完成、受到干扰、玩家接管或下达新的小队指令。

## 对局与操作

单人 5v5。玩家和四名队友对抗五名对手，首局进攻，每完成一局交换阵营。进攻方需在 3 分钟（180 秒）内拆掉一楼和二楼的两处装置，防守方只需守住其中一处。两处可以同时拆，每处都需在旁边站定，长按 **E** 连续操作 5 秒。按住 E 时可以用鼠标瞄准、射击，也可以按 **G** 投掷手雷。移动、跳跃、松手、受击或被遮挡会重置这处进度，画面会显示中断原因。守方会收到标明楼层和点位的拆弹警报。

阵亡后进攻方 5 秒复活，防守方 10 秒复活。可在标题页预选默认复活点。等待时会看到两层实时地图和两队成员的位置，可点击地图编号，或按 **1** 选一楼、按 **2** 选二楼。游戏按阵营保存上次选的楼层。进攻方的复活点在一楼左下、二楼左上，防守方则在一楼右下、二楼右上。守方出生位置距任一装置至少 14 米。进攻 AI 会根据剩余装置、路线距离和附近敌情选择复活区。双方复活时补满弹药与道具。

| 回合 | 一楼 A 点（右上） | 二楼 B 点（右下） |
| --- | --- | --- |
| 货运库与会议厅 | 东北货运库 | 玻璃会议厅 |
| 库房与南走廊 | 东北库房 | 东南走廊 |
| 收发区与休息区 | 东翼收发区 | 东南休息区 |

六处楼层连接始终开放，包括中庭主梯、西办公梯、东展厅梯、后勤货梯通道、档案防火梯和设备检修坡道。两条二楼连桥可以在进入一侧后换向。小地图实时显示装置状态和破碎玻璃，按 M 展开，按 F 查看另一层。

- **WASD** 移动，按住 **Shift** 加速跑，**Ctrl** 蹲伏，**空格** 跳跃。冲刺会退出瞄准，脚步也更响。从楼梯高处掉下会按落差扣血。
- **鼠标** 瞄准，**左键** 射击。支持原始鼠标输入的浏览器会在锁定时关闭鼠标加速。狙击枪右键开关瞄具，镜外的灰色遮罩保留实时视野。其他武器按住右键收紧视野。开局携带三把枪，默认持冲锋枪。**1** 手枪，**2** 冲锋枪，**3** 狙击枪，**R** 换弹。子弹可击碎室内玻璃隔断并继续飞行，穿过玻璃时会出现碎片并发出破裂声。
- 命中头、胸、腹、手臂、腿或脚的伤害各不相同，准星上方会显示命中部位与实际扣血。玩家的狙击枪命中胸部可一枪击倒满生命目标。每局最多一名 NPC 配备狙击枪，两次狙击至少间隔 2.4 秒，近距离会改用手枪。
- **E** 使用医疗包，最多恢复 40 点生命。每局一楼有 5 个，二楼有 6 个，每个可使用一次。场景和小地图均用红十字标记可用医疗包。
- **Q** 打开指令。**2** 向我集结，**3** 就地掩护。进攻方的 **1 / 4** 是分路推进、队友拆弹，防守方则是回原位警戒、回防装置。
- **Tab** 按住查看全员战绩，包括击倒、阵亡、K/D、累计伤害与复活状态。每局结束时，屏幕会自动显示同一张战绩表。
- **Esc** 暂停。未锁定时可在游戏画面内移动鼠标转向，或用方向键。点击游戏画面可重新锁定鼠标。帧率持续偏低时，游戏会降低内部渲染分辨率。

| 按键 | 道具 | 游戏效果 |
| --- | --- | --- |
| G | 手雷 | 延时爆炸，伤害半径约 7.25 米，墙体可遮挡。 |
| 4 | 烟雾弹 | 烟幕持续约 12 秒，遮挡玩家和 AI 的视野。 |
| 5 | 诡雷 | 发出诱饵声，敌人进入附近范围时触发。 |
| 6 | 绊雷 | 生成短感应线，敌人穿过时触发。 |
| 7 | 门档 | 在空门洞加固，最长维持 14 秒。可以打坏，AI 会寻找替代路线。 |

双方 NPC 会共享附近的敌情，利用掩体交替探身，尝试从不同角度交火。暂停菜单里的音量可同时调节枪声、爆炸声和随战况变化的配乐。

运行 `node --test lockdown/tests/*.test.mjs` 验证攻守交换、双方胜负、冲刺、路线、复活、装备、道具、坠落、医疗包、拆弹与回合计时。

## 材质

使用内置 ImageGen 生成材质图集，石灰岩、橡木、地毯和混凝土保存于 [assets](assets/)。

最终提示词

> Use case: photorealistic-natural. Asset type: four seamless real-world PBR base-color material tiles for an original modern office tower browser game. Strict square 2-by-2 atlas with each material covering one exact quadrant edge to edge, no gutters or borders. Top left warm ivory honed limestone with subdued fine veins and subtle mineral fossils. Top right warm medium smoked oak veneer with close vertical grain, regular sheet without joints. Bottom left slate-blue gray woven office carpet, close-scale dense short loop weave. Bottom right medium cool-gray architectural cast concrete, fine aggregate and very subtle formwork wear without panel seams. Top-down front-on orthographic photographic material scans, same diffuse neutral exposure, sufficient low-contrast texture detail to tile across large surfaces. No objects, text, lighting gradients, directional shadows, perspective or floor edges.
