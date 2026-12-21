/**
 * 切片几何：纯函数，不碰 IO。
 *
 * 阈值来自 DSH 0.3.0-rc.4 的 `@deepseek-ai/dsh-attachment-local` 默认值：
 *   - 准入：单边 ≤ 65535、像素 ≤ 64,000,000、字节 ≤ 50 MiB
 *   - 归一化直通：像素 ≤ 4,194,304、长边 ≤ 8192、字节 ≤ 4 MiB
 *
 * 触发切片（needsSplit）只认两种「切了才有用」的情况：
 *   1. 会被准入拒收 —— 不切就发不出去；
 *   2. 超长截图 —— 超过直通预算、高 ≥ 宽 × longAspectRatio（默认 3）；
 *      DSH 不拒收但会把长图等比压小、文字糊，切开是为了保清晰。
 * 普通照片（3:4 / 4:3 / 1:1 / 16:9 …）即使超过直通预算也不切，
 * 交给 DSH 自己归一化。切出来的片仍按直通预算规划，避免被 DSH 二次压缩。
 */

/** DSH 的准入上限（2026-12-21 对 0.3.0-rc.4 源码核实）。 */
export const ADMISSION_LIMITS = Object.freeze({
  /** 单边准入上限（DSH maxImageDimension）。 */
  maxDimension: 65_535,
  /** 整图像素准入上限（DSH maxImagePixels）。 */
  maxPixels: 64_000_000,
  /** 单张字节准入上限（DSH maxImageBytes）。 */
  maxBytes: 50 * 1024 * 1024,
})

/** 默认限制；切片预算与 DSH 归一化直通值对齐。 */
export const DEFAULT_LIMITS = Object.freeze({
  /** 每片单边上限（DSH normalizedImageMaxDimension）。 */
  maxDimension: 8192,
  /** 每片像素预算（DSH normalizedImageMaxPixels）。 */
  maxPixels: 4194304,
  /** 相邻片重叠像素，防止把一行字劈成两半。 */
  overlap: 48,
  /** 一张图最多切多少片；留出余量给同一条消息里的其它图。 */
  maxSlices: 18,
  /** 超长截图判定：高 ≥ 宽 × 此比例、且超直通预算才切（普通照片不切）。 */
  longAspectRatio: 3,
  /** DSH 单边准入上限；整图超过它会被拒收，必须切。 */
  maxAdmissionDimension: ADMISSION_LIMITS.maxDimension,
  /** DSH 整图像素准入上限。 */
  maxAdmissionPixels: ADMISSION_LIMITS.maxPixels,
  /** DSH 整图字节准入上限。 */
  maxAdmissionBytes: ADMISSION_LIMITS.maxBytes,
})

/**
 * 按「宽不变、纵向切片、片间重叠」规划切片。
 * @param {number} width - 源图宽度（像素）。
 * @param {number} height - 源图高度（像素）。
 * @param {object} [options] - 覆盖 {@link DEFAULT_LIMITS} 的字段。
 * @returns {Array<{top: number, bottom: number}>|null} 切片区间；无法切片时返回 null。
 */
export function planSlices(width, height, options = {}) {
  const maxDimension = options.maxDimension ?? DEFAULT_LIMITS.maxDimension
  const maxPixels = options.maxPixels ?? DEFAULT_LIMITS.maxPixels
  const overlap = options.overlap ?? DEFAULT_LIMITS.overlap

  if (!Number.isInteger(width) || width <= 0) return null
  if (!Number.isInteger(height) || height <= 0) return null
  // 宽本身就超单边：纵向切片救不了它，交给 DSH 报原生错误。
  if (width > maxDimension) return null

  const sliceHeight = Math.min(maxDimension, Math.floor(maxPixels / width))
  if (sliceHeight < 1) return null
  if (height <= sliceHeight) return [{ top: 0, bottom: height }]

  const gap = Math.max(0, Math.min(overlap, Math.floor(sliceHeight / 4)))
  const spans = []
  let top = 0
  while (top < height) {
    let bottom = Math.min(top + sliceHeight, height)
    // 末尾只剩一条窄边时并进上一片，避免产出几乎全空的碎片。
    if (spans.length > 0 && bottom < height && height - bottom <= gap) bottom = height
    spans.push({ top, bottom })
    if (bottom >= height) break
    top = bottom - gap
  }
  return spans
}

/**
 * 这张图是否需要切片。
 *
 * 只有两种「切了才有意义」的情况返回 true：
 *  - 超过 DSH 准入上限（不切会被拒收）；
 *  - 竖向超长截图（高 ≥ 宽 × longAspectRatio）且超过归一化直通预算
 *    （不切会被 DSH 等比压小，文字糊）。
 * 普通照片超过直通预算返回 false —— DSH 会接受并归一化，不该被切碎。
 *
 * @param {number} width - 源宽。
 * @param {number} height - 源高。
 * @param {number} bytes - 编码字节数。
 * @param {object} [options] - 覆盖 {@link DEFAULT_LIMITS} 的字段。
 * @returns {boolean} 需要切片返回 true。
 */
export function needsSplit(width, height, bytes, options = {}) {
  const maxAdmissionDimension = options.maxAdmissionDimension ?? DEFAULT_LIMITS.maxAdmissionDimension
  const maxAdmissionPixels = options.maxAdmissionPixels ?? DEFAULT_LIMITS.maxAdmissionPixels
  const maxAdmissionBytes = options.maxAdmissionBytes ?? DEFAULT_LIMITS.maxAdmissionBytes
  const overAdmission = Math.max(width, height) > maxAdmissionDimension
    || width * height > maxAdmissionPixels
    || bytes > maxAdmissionBytes
  if (overAdmission) return true

  const maxDimension = options.maxDimension ?? DEFAULT_LIMITS.maxDimension
  const maxPixels = options.maxPixels ?? DEFAULT_LIMITS.maxPixels
  const overPassThrough = Math.max(width, height) > maxDimension || width * height > maxPixels
  if (!overPassThrough) return false

  const longAspectRatio = options.longAspectRatio ?? DEFAULT_LIMITS.longAspectRatio
  return height >= width * longAspectRatio
}
