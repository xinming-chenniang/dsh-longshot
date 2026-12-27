# dsh-longshot

拖入超长截图时自动切成多张，让 DSH 不再拒收；普通照片不切，交给 DSH 自己缩放。

> 如果对您有帮助，请点个 ⭐ Star。有问题欢迎开 [Issue](https://github.com/xinming-chenniang/dsh-longshot/issues)，或者直接给我发邮件 xinming-chenniang@qq.com。

## English

`dsh-longshot` splits over-long screenshots (and images DSH would reject) into DSH-acceptable slices before prompt admission. Ordinary photos are passed through untouched.
Pure JS (`jpeg-js` + `pngjs`), overlapping slices avoid cutting a line of text; no native dependencies.
Install: `dsh plugin --profile desktop add dsh-longshot` (npm) — or `dsh plugin --profile desktop add github:xinming-chenniang/dsh-longshot`. 桌面版默认 profile 是 `desktop`，自建 profile 换成自己的名字；先关 DSH 再装。
Tests: `node --test` (32). Limits: JPEG/PNG only, width ≤ 8192, max 18 slices per message.

> If it helps, a ⭐ star is appreciated. Bugs and requests: [open an issue](https://github.com/xinming-chenniang/dsh-longshot/issues) or email xinming-chenniang@qq.com.

## 它解决什么

DSH 的图片准入（`@deepseek-ai/dsh-attachment-local`，0.3.0-rc.4 默认值）有三条硬限制：

| 限制 | 默认值 | 超出后的错误码 |
|---|---|---|
| 单边（宽或高） | 65535 px | `IMAGE_DIMENSION_TOO_LARGE` |
| 总像素 | 64,000,000 | `IMAGE_TOO_MANY_PIXELS` |
| 单张字节 | 50 MiB | `IMAGE_TOO_LARGE` |

> 0.2.x 的旧值是单边 8192 / 字节 20 MiB；0.3 起放宽了准入，普通图片不再被拒收。

即使没被拒，入库时所有图都会被归一化到 4,194,304 像素（≈2048×2048）：手机长截图 `1080×20000` 会被压成约 `465×8616`，字全糊。**另一面**：普通手机照片（如 `1920×2560` 的 3:4 竖图，4.9M 像素）只是被等比压小一点，内容完整，本来就不该切碎。

所以本插件只在两种「切了才值」的情况下动手：
1. **会被准入拒收**的图（超过上表任一上限）→ 不切就发不出去，必切；
2. **竖向超长截图**：超过归一化直通预算、且高 ≥ 宽 × 3（`longAspectRatio`）→ 不切会被 DSH 压糊，切开保清晰。
普通照片（3:4 / 4:3 / 1:1 / 16:9 …）即使超过直通预算也**原样透传**，交给 DSH 自己归一化。

切出来的片按「4,194,304 像素 / 长边 8192 / 4 MiB」的直通预算纵向规划 —— 也就是 DSH 归一化的直通区间，**一次重压缩都不会触发**，画质就是原图。

## 行为

- 拖入/粘贴一张 `1280×12719` 的图 → 发送后历史里出现 4 张 `1280×3276`。
- 拖入一张 `1920×2560` 的普通 3:4 竖图 → **不切**，原样交给 DSH（会等比缩到 4.19M 像素以内）。
- 会被准入拒收的图（如 `1080×60000`，超 64M 像素）→ 也切成 1080 宽的纵向片。
- 合规尺寸的图（如 `1440×900`）**完全不走解码路径**，字节原样透传，零开销。
- 切片按原位置插入，同一条消息里的文字顺序不变。
- 片间有 48 px 重叠，避免把一行字劈成两半。
- 命名沿用原名：`账单.jpg` → `账单-01.jpg` … `账单-04.jpg`。

## 配置

写在 profile 的 `cordis.patch.yml`：

```yaml
- id: dsh-longshot
  name: dsh-longshot
  config:
    enabled: true
    maxDimension: 8192        # 每片长边上限（DSH 归一化直通值）
    maxPixels: 4194304        # 每片像素预算（DSH 归一化直通值）
    overlap: 48               # 相邻片重叠像素
    maxSlices: 18             # 单张图最多切几片（留余量给同消息的其它图）
    longAspectRatio: 3        # 高 ≥ 宽 × 此值、且超直通预算才算「超长截图」；普通照片不切
    maxAdmissionDimension: 65535  # DSH 准入单边上限（超了必切）
    maxAdmissionPixels: 64000000  # DSH 准入像素上限（超了必切）
    maxAdmissionBytes: 52428800   # DSH 准入字节上限，50 MiB（超了必切）
```

非法值一律回落到默认值，不会因为写错一个数字就装不上。

## 安装

### 方式一：npm（推荐）

```sh
dsh plugin --profile desktop add dsh-longshot
```

### 方式二：GitHub 源

```sh
dsh plugin --profile desktop add github:xinming-chenniang/dsh-longshot
```

`dsh plugin --profile <名字> add` 接受包名、Git 地址、tarball 或本地绝对路径（`--profile` 必填，不写会报 `required option '--profile <name>' not specified`）。也可以从
[Release 资产](https://github.com/xinming-chenniang/dsh-longshot/releases) 的
`dsh-longshot-0.1.1.tgz` 安装。

### 方式三：本地源码（开发）

```sh
cd dsh-longshot
pnpm install          # 只装 jpeg-js + pngjs，纯 JS，无编译
```

然后在这个 DSH 的 profile 里挂上（`~/.dsh/profiles/<profile>/package.json`）：

```json
{
  "dependencies": { "dsh-longshot": "link:D:/path/to/dsh-longshot" },
  "dsh": { "profile": { "bundles": ["...", "dsh-longshot"] } }
}
```

`bundles` 那一行是**真正决定装不装**的开关 —— 只加依赖不加它，插件静默不装载。

最后重启 DSH 应用（host 插件不热更）。启动日志里应出现：

```
[dsh-longshot] installed (maxDimension=8192, maxPixels=4194304, overlap=48)
```

## 卸载 / 回滚

- 临时关闭：`config.enabled: false`，重启。
- 彻底移除：从 `bundles` 删掉 `dsh-longshot`，`pnpm remove dsh-longshot`，重启。
- 插件自身故障**不会**阻断发消息：任何异常都降级为「原样透传原图」，DSH 原生错误照旧出现。

## 为什么不改前端

`ctx.attachments.admitPromptContent()` 是 Web prompt 的唯一准入入口
（`dsh-api-session-controller`），粘贴、拖拽、命令面板、远程客户端都经过它；
而且它的返回值直接喂给 `createUserMessage({content})`，数组长度 1→4 不需要动任何下游。

前端反而做不到：`addFiles` 是 conversation 内部的闭包，插件拿不到；而且 canvas 单边上限
16384，`20000` 高的图在浏览器里会静默失败。

## 与同类插件的关系

动手写之前先查过：这个赛道已经有人，而且不止一个。其中最完整的是
[**`dsh-image-tiler`**](https://github.com/Ssrs-Pro-Max/dsh-image-tiler)，走的正是同一条路 ——
同样重写 `ctx.attachments.admitPromptContent()`，同样在准入前把原图换成多张。
**如果你只是想要一个现成的、能看懂大图的插件，优先装它。**

两者解决的不是同一个问题：它主要对付「**被压糊**」（一张图最多 1024 视觉 token，大图会被缩），
本插件主要对付「**被拒收**」（单边 > 65535 / 像素 > 6400 万 / 字节 > 50 MiB 直接报错）与超长截图被压糊。

|  | dsh-image-tiler | dsh-longshot |
|---|---|---|
| 切法 | 2D 网格，**不重叠** | 纵向条，**48 px 重叠** |
| `8000×8000` 方图 | 切 20 块，清晰 | 不处理（不超限，直接过 → 被压糊） |
| `1280×12719` 长图 | 花满 20 块预算 | 4 片 × `1280×3276`，吃满 token 预算 |
| 切片断字 | **会**（其自述的已知限制） | 不会 |
| 运行时依赖 | `sharp`（原生二进制） | `jpeg-js` + `pngjs`（纯 JS，无编译） |
| 装载方式 | `disabled: true` 官方 `attachment-local`，**顶替整个服务** | 只包一个方法，官方服务照常 |
| WebP / GIF | 支持 | 不支持 |

坦率讲：**功能上它是超集**。本插件存在的理由只是三条更窄的需求 —— 不想装原生依赖、
切缝不许断字、以及不能顶替附件服务（例如已经给 `attachment-local` 配过非默认上限，
或同时用了别的依赖官方 store 的插件）。

两者**互斥**：都接管 `attachments` 的准入，不能同时启用。

> 对比基于 `dsh-image-tiler` 0.1.6（2026-10-10 发布）的 npm 包源码与 README，2026-10-22 核对。
> 未在本机实际安装运行过它，对方的行为描述来自其代码与自述，不是我的实测。

## 兼容性

| DSH 版本 | 结果 |
|---|---|
| `0.3.0-rc.4` | 2026-12-21 核实：准入默认值改为单边 65535 / 64M 像素 / 50 MiB，归一化预算仍是 4,194,304 像素 / 8192 / 4 MiB；`admitPromptContent()` 仍在原型上；`node --test` 32/32。1920×2560 合成 JPEG 端到端：修复前 2 片（1920×2184 + 1920×424），修复后 1 张原样透传 |
| `0.2.1-rc.5` | 2026-10-31 核实：`ctx.attachments.admitPromptContent()` 仍在 `AttachmentStore` 原型上、签名未变（解 `app.asar` 只读核实）；`node --test` 28/28。**未在本版真机拖图** |
| `0.2.1-rc.2` | 已测：host entry active；`node --test` 28/28 |
| `0.4.0-rc.1` | 2026-12-27 核对：升级指南 0.4 三节无相关接口变更（`admitPromptContent()` 仍在原型上）；`engines` 上界放宽到 `<0.5.0-0`；`node --test` 32/32 |
| 其他版本 | 未测；`package.json` 声明 `engines.dsh >= 0.2.0-rc.2 <0.5.0-0` |

## 已知限制

- **WebP / GIF 不切**：这两个格式没有纯 JS 解码器，命中时原样透传（报 DSH 原生错误）。
- **发送前预览仍是 1 张**：切片发生在准入时，所以拖入后到发送前看到的还是原图。
- **多图 = 多 token**：切成 4 张，视觉 token 大约 4 倍。这是"能看清"的必要代价。
- **超过直通预算的普通照片不切**（3:4 / 4:3 / 1:1 / 16:9 等）：它们会被 DSH 等比压小到 4.19M 像素以内。要保留文字细节，请确认它是超长截图（高 ≥ 宽 × 3，可用 `longAspectRatio` 调），或改用 `dsh-image-tiler`。
- **宽超过 8192 的图纵向切不了**：`planSlices` 对过宽的图返回 null、原样透传（DSH 自己归一化，或超准入时报原生错误）。
- **依赖 Cordis 原型上的 `admitPromptContent`**：DSH 升级若把它改名或挪走，
  插件会记一条错误日志并自动停用，不会崩、也不会污染准入流程。

## 测试

```sh
node --test          # 不带 glob：Windows 的 shell 不展开 test/*.test.mjs
```

32 条，覆盖：切片几何（含 `1080×20000` / `1280×12719` 回归基线）、普通照片不切的回归用例、真实 JPEG 端到端、
PNG 往返、透传、张数护栏、故障降级。

其中 `test/install.test.mjs` 按 Cordis 的 `createTraceable` 语义复刻了 proxy 行为
—— `get` 会把 `this` 换成 shadow ctx，`set` 落到 shadow 而不落实例 —— 补丁必须在这两条约束下
仍然生效、且 `dispose` 后能还原。这是本插件最容易错的地方，所以单独锁住。

`test/codec.test.mjs` 等端到端用例不依赖本机文件：长图夹具由 `test-fixtures/longshot.mjs`
首次运行时生成（同尺寸 `1280×12719`），CI 与别人的机器上都是 32 条全跑。

> **另做过一次真 Cordis 验证**（一次性探针，不随包发布）：从 DSH 的 `app.asar` 取出
> `@deepseek-ai/cordis`，建真 `Context` + 一个假 `attachments` Service，装插件后调用
> `ctx.attachments.admitPromptContent()`，断言 `1280×12719` 变成 4 张、每张 < 4 MiB、
> `dispose` 后恢复为 1 张 —— 9/9 通过。
> 做这一步是为了排除「模拟的 proxy 语义和真实实现不一致」这个风险，模拟测试本身证明不了它。
