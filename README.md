# Photo Editing · 佳路的后期工具箱

用 17 份分层 TIFF 归纳出五个可独立调用的后期维度。只公开技能、匿名参数与试调逻辑。底图、蒙版、逐图档案和手绘内容保留在本地。

## 看光怎样把画面连起来

佳路受油画光影影响。先看整幅的明暗与视线，再看某一处颜色或细节是否值得强调。旧作里有时压住周围的花木，有时沿人物的受光面接出一束光。换成剪影，暗形本身也可以是主角。新图无需匹配旧场景。

| 入口 | 可以借用的经验 |
|---|---|
| [调色总入口](skills/jialu-grade/SKILL.md) | 按当前画面决定取舍，允许只动局部或保留原貌。附[图层证据与反例](skills/jialu-grade/references/evidence.md) |
| [日光](skills/jialu-daylight/SKILL.md) | 白地多人、硬光、逆光与暗脸 |
| [浓色](skills/jialu-rich-color/SKILL.md) | 彩衣与植被、暖岩、花树、彩色羽毛 |
| [收色](skills/jialu-muted/SKILL.md) | 黄褐色干扰肤色、强反光背景 |
| [限定色域](skills/jialu-selective/SKILL.md) | 主色里的层次与小块异色，冰蓝与金色建筑各为一例 |
| [光影](skills/jialu-light/SKILL.md) | 独立判断亮暗笔的分布，强调重点，弱化干扰。完整精修时每张检查 |
| [皮肤](skills/jialu-skin/SKILL.md) | 纹理、肤面细小斑驳、肤色与妆面 |
| [轮廓](skills/jialu-contour/SKILL.md) | 身体和面部独立检查 |
| [发丝](skills/jialu-hair/SKILL.md) | 发影、自然细丝与装饰线 |

整套安装时把 skills 下九个目录并列放入 Codex 的 skills 目录。示例请求为「用 $jialu-grade 按我的风格调这张逆光原片，只调色，保留红衣纹理」。只做光影可说「用 $jialu-light 把视线集中到人物，保留背景的层次和原有调色」。只检查时可说「用 $jialu-hair 和 $jialu-contour 看鬓角和下颌，先给建议」。

需要试值时，可用 Node 22 或以上运行 `node skills/jialu-grade/scripts/plan.mjs backlit --bright --skin` 查看候选参数。此脚本默认不调用，输出的每一步都可以跳过。它不读取或修改图片。Adobe 插件负责可用的调整，需可用的账户和照片输入。复杂图层、精确液化和手绘需要对应的专业编辑能力。试值还需在新原片上验证。

运行 `npm run verify` 可检查技能链接、隐私边界及各场景分支，不需要上传照片。
