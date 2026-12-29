// Dad's contact wallpaper. The canopy on the old family walk matches
// the one he brought to Dongho, before the cut reveals it on the sill.
export function familyPhoto() {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 800
  const c = canvas.getContext('2d')!
  const sky = c.createLinearGradient(0, 18, 0, 774)
  for (const [y, color] of [
    [0, '#12313f'],
    [0.28, '#305160'],
    [0.4, '#9ab1b1'],
    [0.53, '#ffddb0'],
    [0.64, '#e99966'],
    [0.78, '#315261'],
    [1, '#101f33'],
  ] as const) sky.addColorStop(y, color)
  c.fillStyle = sky
  c.fillRect(0, 0, 384, 800)
  function shape(color: string, path: string) {
    c.fillStyle = color
    c.fill(new Path2D(path))
  }
  for (let i = 0; i < 46; i++) {
    const x = (i * 873) % 384
    const h = 16 + 77 * Math.sin(i * 7.88) ** 4
    c.fillStyle = '#3554693a'
    c.fillRect(x, 476 - h, 10 + (i % 12), h)
    c.fillStyle = '#fff4c980'
    c.fillRect(x, 476 - h, 3, h)
  }
  c.fillStyle = '#1e404ae6'
  for (const y of [407, 440, 471]) c.fillRect(0, y, 384, 3)
  for (let x = 7; x < 384; x += 29) c.fillRect(x, 407, 3, 70)
  c.fillRect(0, 473, 384, 4)
  // Two elongated reflections on the wet walkway.
  for (let i = 0; i < 148; i++) {
    const f = i / 148
    const j = 25 * Math.sin(i * 87.154)
    c.fillStyle = i % 4 ? '#1834425e' : '#ecba66ad'
    c.fillRect(140 + j, 472 + i, (87 - 32 * f) * Math.abs(Math.cos(i)), 2)
    c.fillRect(216 + j * 0.6, 472 + i * 0.8, 32, 2)
  }
  const dark = '#132635'
  shape(dark, 'M194 345 L194 391 L198 391 L197 341 Z')
  shape(dark, 'M134 477 L136 473 L145 470 L150 432 L141 431 L145 401 L139 418 L132 414 L140 386 Q141 380 158 375 L158 370 Q142 354 157 347 Q171 340 178 355 L178 363 L172 373 L181 376 L190 388 L194 380 Q197 378 200 382 L196 397 L189 400 L182 396 L188 430 L179 430 L185 470 L192 474 L192 477 L174 477 L164 438 L157 477 Z')
  shape(dark, 'M210 457 L218 421 L191 399 L195 392 L220 410 L226 408 Q216 397 225 388 Q241 380 244 398 L240 405 Q253 397 253 416 L244 410 L259 434 L253 437 L242 424 L249 458 L242 458 L247 470 L253 473 L253 477 L238 477 L234 456 L227 456 L223 477 L209 477 L211 472 L217 469 L219 457 Z')
  shape('#a64d1c', 'M84 346 Q190 342 295 335 Q190 314 84 346')
  shape('#ffbd25', 'M83 347 Q106 293 186 285 L187 273 L192 273 L195 284 Q260 284 297 336 Q269 326 248 341 Q223 330 191 347 Q157 334 129 350 Q101 340 83 347')
  shape('#ffdf6a', 'M84 346 Q107 295 186 285 Q136 305 129 350 Q101 340 84 346')
  shape('#ec8a16', 'M193 284 Q240 294 248 341 Q222 331 191 347 Q202 310 193 284')
  return canvas
}
