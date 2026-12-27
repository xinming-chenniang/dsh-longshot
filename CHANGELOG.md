# 变更史 —— dsh-longshot

> 按版本记录"改了什么、为什么、怎么验证的"。

## 0.1.4 — 2026-12-27：适配 DSH 0.4

- `engines.dsh` 上限放宽到 `<0.5.0-0`（原 `<0.4.0` 对 0.4.0 正式版会判不兼容）。
- 对照 0.4 升级指南核对：图片准入 API（`ctx.attachments.admitPromptContent`）未变；功能代码零改动。
- 验证：`node --test` **32/32**。

## 0.1.3 — 2026-12-22（已发 npm，GitHub Release v0.1.3）

- **修「普通照片被不必要切割」**：`needsSplit` 以前只要超过 DSH 归一化直通预算（4,194,304 像素）就切，
  一张 `1920×2560` 的 3:4 手机照片会被切成 `1920×2184` + `1920×424` 两片，模型只看到碎块。
  现在只在两种情况切：
  1. 超过 DSH 准入上限（0.3.0-rc.4：单边 65535 / 64,000,000 像素 / 50 MiB）—— 不切会被拒收；
  2. 竖向超长截图：超过直通预算且高 ≥ 宽 × `longAspectRatio`（默认 3）—— 不切会被 DSH 压糊。
  普通照片超过直通预算原样透传，交给 DSH 归一化。
- 同步 DSH 0.3.0-rc.4 的准入默认值（旧记录是单边 8192 / 字节 20 MiB）；新增配置
  `longAspectRatio`、`maxAdmissionDimension`、`maxAdmissionPixels`、`maxAdmissionBytes`。
- 验证：`node --test` 32/32；新增回归用例（普通竖图不切）。`1920×2560` 合成 JPEG 端到端：
  修复前 2 片（1920×2184 + 1920×424），修复后 1 张原样透传、零 split 事件；`1280×12719` 长图
  仍按 4 片切，`1080×20000` 仍 6 片。

## 0.1.2 — 2026-12-13

- 补顶层 `engines.dsh`（`>=0.2.0-rc.2 <0.4.0`），符合 DSH 0.3.0 的兼容性声明口径（原来写在非标准的 `dsh.engines.dsh` 里）。

## 0.1.1 — 2026-10-31

- **2026-11-10：首次发布到 npm**（`dsh-longshot@0.1.1`），`dsh plugin add dsh-longshot` 可用；
  README 安装段、`AGENTS.md` 发布规则与 `plugins/RELEASING.md` 的策略表同步改（此前只走 GitHub Release）。
- 仓库转公开：GitHub Release（含 tarball 资产）可用。
- 测试夹具自包含：`test-fixtures/longshot.mjs` 首次运行时生成 1280×12719 长图，不再依赖作者本机截图路径；
  此前在别人的机器与 CI 上会 skip 的 8 条端到端用例现在全跑（`node --test` 28/28）。
- 源码注释与测试中的本机绝对路径已移除；`AGENTS.md` 改写为公开版开发指引。
- 兼容性核实：DSH `0.2.1-rc.5` 上 `ctx.attachments.admitPromptContent()` 仍在 `AttachmentStore` 原型上、
  签名未变（解 `app.asar` 只读核实）；未在本版真机拖图。

## 0.1.0 — 2026-10-22

- 超长截图在 prompt 准入前自动切成 DSH 可接受的切片；切片带重叠，避免把一行字劈成两半。
- 纯 JS 依赖（`jpeg-js` + `pngjs`），无原生编译；不依赖 sharp。
- 展开失败降级为原图透传，不阻断发送；配置非法值回落到默认。
- 验证：`node --test` 28 / 28，含真实长图端到端与 Cordis traceable proxy 语义模拟。
- 已知限制：仅 JPEG/PNG；宽超过 8192 的图不切；单条消息最多 18 片。
