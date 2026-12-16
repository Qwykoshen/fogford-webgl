# Fogford · 雾谷渡口

一段可以随时接手的山谷旅程。先跟着镜头看旅人走向渡口，再切换到「自由行走」，用自己的节奏探索雾中的山谷。

![《雾谷渡口》场景预览](./covers/fogford.jpg)

## 开始体验

用支持 **WebGL 2** 的桌面浏览器打开 `fogford/index.html`。页面已包含运行所需的脚本和角色数据，体验作品不需要安装依赖或重新构建。

也可以在仓库根目录启动本地静态服务器（需要 Python 3）：

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

打开 [http://127.0.0.1:8000/fogford/](http://127.0.0.1:8000/fogford/)。点击「开声音」即可听到环境声。

## 操作

| 操作 | 效果 |
| --- | --- |
| 鼠标拖动 | 环视山谷 |
| 滚轮 | 拉近或拉远镜头 |
| 点击「自由行走」，再按 `W` `A` `S` `D` | 控制旅人移动 |
| 点击「回到跟拍」 | 恢复跟拍视角 |
| 点击「暂停」或「播放」 | 暂停或继续播放 |
| 按 `R` 或点击「重播」 | 从头观看 |
| 点击「开声音」或「静音」 | 开关环境声 |

## 项目结构

场景使用 WebGL 2 实时绘制，声音由 Web Audio API 生成。想了解作品的实现，可以从 `scene/fogford/` 下的源码读起。

| 路径 | 内容 |
| --- | --- |
| [fogford/index.html](./fogford/index.html) | 可独立运行的发布页面 |
| [covers/fogford.jpg](./covers/fogford.jpg) | 作品封面 |
| [scene/fogford/](./scene/fogford/) | 场景源码、页面模板、构建和录制脚本 |

`land.js` 和 `render.js` 负责地形与画面，`porter.js` 和 `player.js` 负责角色与交互，`audio.js` 负责声音。

**修改源码时请注意：** 发布页面不会自动同步源码改动。`build.cjs` 需要额外提供 Ink 建模模块的路径，该模块未随仓库提供。默认构建结果写入 `output/fogford/fogford.html`，不会覆盖 `fogford/index.html`。

## 发布到 GitHub Pages

在仓库的 **Settings → Pages** 中选择 **Deploy from a branch**，选中存放作品的分支和 `/(root)` 目录，保存后等待部署完成。

作品入口在项目站点的 **`/fogford/` 子目录**。例如，仓库名为 `fogford-webgl` 时，访问地址为 `https://<用户名>.github.io/fogford-webgl/fogford/`。
