# Kite · 0.1

Kite 用分层原画、曲面网格和实时光照做角色近景。自带邮递员 Robin 的原画、颈肩绑定、材质分区与八秒动作。运行时只需要支持 WebGL 2 的浏览器。

[下载离线演示](https://github.com/YeYe96/Kite/releases/download/v0.1.0/Kite.html) · [源码包与演示视频](https://github.com/YeYe96/Kite/releases/tag/v0.1.0) · [English](README.md)

![离线示例](examples/studio.jpg)

## 先看哪里

单独下载 **Kite.html** 后直接用浏览器打开，或解压发行包，双击 **dist/Kite.html**。源码仓库用户先用 Node.js 20 或更高版本运行 `npm ci` 和 `npm run build`。examples/index.html 是打包模板。

1. 在「姿态」里选一个姿势，拖动眨眼滑块看眼皮盖住虹膜。播放至约 1.7 秒，观察下颌投影、两侧颈筋与围巾前缘。肩部比头部晚 0.15 秒跟随。
2. 保持姿态，开启「自动扫光」，反复开关「分材质着色」。对照眼睛的反光、发丝的亮带、帽徽和皮带扣的反射、绒领的散射。
3. 「材质」显示十种分区及图例。帽檐的金色编织绳用紫色标出，两端圆扣和帽徽用橙色标出。「法线」显示实际着色使用的曲面朝向。「光照」可单独开关动态投影。关闭飞行帽也会移除它的投影。
4. 「近景」只放大预览。「导出全图 PNG」保存完整透明角色，不含界面和背景。空格播放或暂停，时间轴可逐段拖动。

## 换自己的角色

- 当前工作台使用[分件图集](examples/robin/portrait.png)与[层级绑定](examples/robin/portrait.js)。五个变形器分别控制躯干、颈部转轴、脸、发梢和帽檐。每个部件都可以在不同参数值下设定形状与透明度。左右 20° 是造型参数。Kite 直接使用自己的网格数据，运行时不依赖 Cubism，也不能直接载入任意 moc3 文件。
- 若使用旧的六视图拟合方案，参照 [Robin 图集](examples/robin/atlas.png)，把头、带脖子的身体和配件放进透明图集，分件间留足空白。使用有权分发的素材。
- 六视图方案可复制 [角色配置](examples/robin/rig.js)，调整每一块的源矩形、画面位置、转轴、眼裂和领口曲线。先在正面和左右极限位置检查颈部接缝。
- 在[拟合配置](examples/robin/poses.js)里标注参考图上的五官、下颌、颈侧和帽子。这个示例的左转低头由右转低头镜像推算，向上斜转由两个方向组合。六姿势参考图只参与标定。这套旧绑定运行时另从[表情图](examples/robin/expressions.png)取闭眼睫毛和转向鼻线，[五官着色器](examples/robin/expressions.js)负责局部映射。换角色时要重新标定这两处。
- 新图集的材质区域由 portrait.js 的 portraitMaterial 指定，部分区域映射到[原材质规则](examples/robin/surfaces.js)。新角色可以替换规则，或直接上传与图集等大的单通道 ID 数组。光照参数、分区格式与动作单位见 [绑定说明](RIG.md)。
- 在 [示例入口](examples/app.js) 更换角色和原画引用，按需要调整图层开关和 [动作曲线](examples/robin/clip.js)。再次构建即可离线分享。

当前示例只覆盖正面和左右约 20° 转头。材质是风格化着色，法线来自网格与局部起伏，可选额外法线贴图。原画保留部分明暗。新角色需手工标注。全身骨骼留待下一部作品验证。

## 验证与许可

`npm test` 检查曲线、极限姿态翻面、颈根约束和材质。安装 Chrome 后运行 `npm run check`，额外检查离线 WebGL、交互、透明导出和移动端布局。也可用环境变量 `CHROME_PATH` 指定 Chromium。

[MIT 许可](LICENSE) · [素材说明](NOTICES.md) · [生图提示词](examples/robin/PROMPT.md)
