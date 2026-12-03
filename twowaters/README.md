# 松骨峰阻击战

一关完整的浏览器 3D 第一人称剧情游戏。选择项目首页的《松骨峰阻击战》，或打开本目录的 `index.html`。原有的目录地址继续作为游戏入口。游戏面向支持 WebGL 2 的桌面浏览器，资源与引擎随项目提供。运行 `python3 -m http.server 8080` 后也能通过 [本地地址](http://127.0.0.1:8080/twowaters/) 打开。

## 历史依据

1950 年 11 月 30 日拂晓，中国人民志愿军第 38 军第 112 师第 335 团 1 营 3 连在松骨峰附近阻击美军。战斗发生于抗美援朝第二次战役。美国陆军军事史中心的综合战史将同日美军第 2 步兵师的军隅里撤退描述为师级行动。关卡保留这段历史背景，主要人物、通行路线、交火与救护事件均为原创剧情。

- [中国军网《松骨峰特功连官兵：传承“逢敌亮剑、以气胜钢”的荣光》](https://www.81.cn/tz/jdt_208572/10000450.html)
- [中国军网关于三连连长身份核实的报道](https://www.81.cn/yw_208727/16316999.html)
- [美国陆军军事史中心《American Military History, Volume II》朝鲜战争章节](https://history.army.mil/portals/143/Images/Publications/catalog/30-22.pdf)

## 关卡节奏

首玩预期约 6–8 分钟。用两次坚守夹住一次主动接应，玩家始终有清晰的下一个动作。

| 段落 | 典型时长 | 玩家目标 |
| --- | --- | --- |
| 赶到石脊 | 约 20 秒 | 开场即可行动。远处引擎声过渡到近处的扬尘和炮击。 |
| 守住前沿 | 约 1 分 20 秒 | 随班组应对多批敌军，利用低掩体避开交火与炮击。 |
| 在烟带接应 | 约 1 分钟 | 从较短的焦木岭或较长的石沟找到小周。 |
| 抵达背坡 | 约 20–40 秒 | 让小周跟上，交给救护员。 |
| 坚守背坡 | 约 2 分 30 秒 | 依照炮击和空袭预警挑选掩体，再按指示转到左侧岩缝，完成最后一段坚守。 |
| 确认交接 | 约 20 秒 | 到坡顶向班长报告，画面和声音逐步收束。 |

## 战场交互

敌军在山脊两侧的远端预置，按时机沿坡道接近，再转入交火。结束交火的部队沿地面退出。阵亡角色完成一次短倒地动画后保留原位置和姿势，附近可以看到尸体。双方交火时会优先寻找能挡住视线的岩石、沙袋或弹坑。在开阔地会先下蹲，有射击机会时可以蹲姿回击或短暂探身。移动时会让开附近角色，选择掩体时尽量使用不同位置。同伴发现目标后，附近小队成员会朝通报方向观察，重新评估各自可见的目标。弹坑的坑底和边缘参与行走与视线计算。来袭炮火和飞机会先发出声音与落弹区域提示，落弹会在地面留下可进入的弹坑。

炮击预警显示相对视角的落点方向、距离和倒计时。站在落弹圈内会看到转移提示。两次坚守的固定炮击约隔 8–10 秒，在小范围逗留仍会引来额外炮击。落点一旦出现便固定，离开标记范围即可避开这发炮弹。重炮留下更宽、更深的焦黑弹坑。双方战斗 NPC 会避开落弹圈，抢占不同掩体，也会在射线被遮挡时试着横向换位。

玩家和 NPC 都按岩石、树干和沙袋的轮廓移动。树干会遮挡视线与射击。贴近硬掩体时枪口会收回，近处树叶会淡出。炮击改变地形高度时，树木和碰撞体会随地面一起移动。

双方人物使用原创程序化蒙皮模型。脊柱、颈部、肩肘、手腕、髋膝与脚踝共 15 根骨骼，支持奔跑、蹲伏、探身、跛行、后坐和倒地姿势的过渡。脚步周期跟随实际移动距离，站立脚和摆动脚分开计算，遇到斜坡会调整膝踝；急停、转向和抬头观察都有混合过渡。第一人称袖口和手臂也由骨骼驱动。靠近时会切换到更细致的蒙皮网格，可以看见眼眶、衣领、口袋、背带和不同的头盔轮廓。

## FPS 对照

在 Saltline 的公开镜像中，部署后可以看到三个中继点的场景标记、罗盘、目标进度、弹药和生命。设置允许独立调视野和鼠标灵敏度，游戏内有冲刺、蹲伏和跳跃，命中和击倒使用不同的准星反馈。[Saltline 可玩镜像](https://realcodebear.github.io/saltline-fable-5.2/)

| 体验 | 松骨峰本轮调整 | 仍有差距 |
| --- | --- | --- |
| 威胁读图 | 准星周围标出敌人瞄准、来弹、实际受击的方位。转动视角会重新计算箭头，命中和击倒有不同提示。 | 枪声用左右声像，下方掩体和高地的威胁目前共用水平指示。 |
| 入场与战场连续性 | 援兵从远端沿地面进入，占位和交火拆开，阵亡状态在后续段落保留。 | 部队仍由关卡节奏调度，阵地之间的战况变化有限。 |
| 移动和瞄准 | 开镜灵敏度、按住或切换、可调视野、冲刺体力提示。射击间隔末段的点击会短暂缓冲。 | 低障碍跨越和更多移动方式需要配套的碰撞、动画与关卡验证。 |
| 任务推进 | 行进和转位任务在场景中有引导标记，近距离接应仍通过呼声和交互提示。 | 坚守以时间为主。目标进度和战场状态之间还可以有更多直接联系。 |

## 操作和验证

- **W A S D** 移动，**Shift** 奔跑，**C** 蹲伏，**鼠标** 转向，**左键** 射击，**右键** 瞄准，**R** 换弹，**G** 投掷手榴弹。
- **E** 接应、补给、拾取或报告，**Esc** 暂停。靠近倒地友军或敌人时可以各拾取一次弹药。弹药不足时，附近可拾取的弹药会出现标记，空膛拾取后会自动换弹。鼠标未锁定时可用方向键转动视角，也可以按住 **Alt** 移动鼠标。
- **Q** 打开队伍指令，再按 **1** 分散跟上、**2** 就地掩护、**3** 呼叫支援。附近能行动的友军会回应，交火期间仍会自动避险。
- 友军用中文、敌军用英文作战场通报，均配中文字幕。语音使用浏览器可用的本机语音包，缺少对应语音时会播放短提示音，也可在暂停菜单设为仅字幕。
- 敌军头顶显示红色倒三角，友军显示青色短线。地形和掩体会挡住标记。
- 生命降到 36 点及以下时，屏幕边缘持续泛红。停止受伤 4.5 秒后，生命每秒自然恢复 3 点，最多恢复到 65 点。靠近医药包按 **E** 可恢复最多 42 点，生命最高为 100。
- 到达石脊、开始搜索和抵达背坡时自动保存。重试时会恢复检查点记录的生命和补给，包括当时已经使用的医药包。落弹与编队从检查点重新演进。暂停菜单可调节光影、音量、视野、鼠标和开镜灵敏度，并支持切换或按住瞄准。
- 运行 `node --test twowaters/tests/*.test.cjs` 检查地图连通、阵地范围、转位、弹坑变形、威胁方位、生命恢复上限和存档兼容性。

## 渲染和资源

使用 Three.js r183（0.183.2）和 [MIT 许可证](vendor/THREE-LICENSE.txt)。凹凸材质、地形与角色阴影、爆炸闪光都在 3D 场景中实时计算。精细模式使用 HDR 渲染、深度判定的晨光光束、接触阴影、泛光和多重采样，流畅模式降低阴影分辨率并减少后处理。减少动态效果的系统偏好会关闭镜头震动、闪光与动态颗粒。

[材质图集](assets/atlas.js)由内置 ImageGen 生成，经独立裁切、边缘融合和 WebP 压缩后打包。透明度烟雾和植被在运行时生成。ImageGen 使用的最终提示词如下。

> Use case: photorealistic-natural. Asset type: texture atlas for original real-time 3D game environment, to be cropped to four square albedo maps. Create a high resolution square image consisting of four exact equal size squares in a strict 2x2 layout, with no gutters, no lines, no labels. Each square is a flat orthographic PBR base-color scan covering about 2 meters, very realistic microdetail, seamless tileable edges on its own, surface fills the whole quadrant. Top left: cold charcoal-brown moist soil mixed with fine shale, subtle tiny pebbles and sparse bits of straw. Top right: pale patchy dirty winter frost mixed with exposed cool soil and compressed coarse snow grains. Bottom left: fractured gray-green weathered slate and layers of coarse rock, frost caught in the seams, realistic nondirectional mid-scale rock texture. Bottom right: weathered silver-gray dark timber boards with knots and long narrow grain, parallel plank joins along image vertical axis. All equal balanced flat overhead diffuse illumination with clean natural albedo, no shadow, zero perspective, muted natural colors, no items or text. No cartoon or illustration, no inset borders, no vegetation stems crossing any quadrant.
