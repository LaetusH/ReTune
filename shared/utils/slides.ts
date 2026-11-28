/** Clamps a 0-based slide index to `[0, pageCount - 1]` (0 when there are no pages). */
export function clampSlide(index: number, pageCount: number) {
  if (!Number.isFinite(index) || pageCount <= 0) return 0
  return Math.min(Math.max(0, Math.trunc(index)), pageCount - 1)
}

/** 1-based label for the UI, e.g. "3 / 24". */
export function slideLabel(index: number, pageCount: number) {
  return { current: Math.min(index + 1, pageCount), total: pageCount }
}
