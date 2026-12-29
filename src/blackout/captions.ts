// The touch controls use CSS pixels, while the HUD scales to the viewport.
// Keep radio traffic below the thumb clusters and reserve room on both
// sides for health and ammunition. Cutscenes need neither reservation.
export const captionStrip = (width: number, height: number, scale: number, touch: boolean) =>
  width * scale > 520 && (touch || height < 625)

export function captionLayout(
  ctx: CanvasRenderingContext2D,
  body: string,
  label: string,
  width: number,
  height: number,
  scale: number,
  cinema: boolean,
  touch: boolean,
  large: boolean,
) {
  const compact = height < 550 || width < 690
  const strip = !cinema && captionStrip(width, height, scale, touch)
  const small = width < 740 || height < 535
  const pad = cinema ? (compact ? 12 : 16) : touch || strip ? 8 : 10
  const size = cinema ? (large ? 28 : 22) : large ? 22 : 17
  const labelSize = large ? 16 : 13
  const lineHeight = size + (cinema ? 6 : 4)
  const heading = labelSize + (cinema ? 8 : 5)
  const limit = strip ? width - (small ? 342 : 376) : width - 36
  const maxText = Math.min(limit - 2 * pad - 8, cinema ? (large ? 920 : 780) : large ? 780 : 650)

  ctx.save()
  ctx.font = 'bold ' + labelSize + 'px Arial, sans-serif'
  let longest = Math.max(175, ctx.measureText(label).width)
  ctx.font = 'bold ' + size + 'px Arial, sans-serif'
  const measure = (s: string) => ctx.measureText(s).width
  const rows: string[] = []
  let row = ''
  for (const word of body.split(' ')) {
    const next = row ? row + ' ' + word : word
    if (row && measure(next) > maxText) {
      rows.push(row)
      row = word
    } else row = next
  }
  rows.push(row)
  // Avoid one-word tails on a cut. This is only run when a line changes.
  if (rows.length > 1) {
    const i = rows.length - 1
    const words = rows[i - 1].split(' ')
    while (words.length > 1) {
      const last = words.pop() + ' ' + rows[i]
      const previous = words.join(' ')
      if (measure(previous) < measure(last) || measure(last) > maxText) break
      rows[i - 1] = previous
      rows[i] = last
    }
  }
  for (const text of rows) longest = Math.max(longest, measure(text))
  ctx.restore()
  const boxWidth = longest + pad * 2 + 8
  const boxHeight = rows.length * lineHeight + heading + pad * 2
  // A short desktop window uses the same band. Taller windows keep
  // weapon slots and input hints below the dialogue.
  const coversSlots = !small && !touch && (width - boxWidth) / 2 < 233
  const bottom = cinema
    ? height * (compact ? 0.9 : 0.885)
    : strip
      ? height - (small ? 11 : 17)
      : height - (coversSlots ? 132 : small ? 76 : 90)
  return {
    rows,
    size,
    labelSize,
    lineHeight,
    heading,
    pad,
    left: (width - boxWidth) / 2,
    top: bottom - boxHeight,
    width: boxWidth,
    height: boxHeight,
  }
}
