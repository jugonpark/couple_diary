// Sample the rendered backdrop, including translucent HUD controls over WebGL.
export async function audit(page, name, scope = '.space-top, .space-dock') {
  const style = await page.addStyleTag({
    content:
      scope
        .split(',')
        .map((s) => s + ' *')
        .join(',') + '{-webkit-text-fill-color:transparent!important;text-shadow:none!important}',
  })
  try {
    const png = await page.screenshot()
    return await page.evaluate(
      async ({ scope, url, name }) => {
        const img = new Image()
        img.src = url
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0)
        const pixels = ctx.getImageData(0, 0, img.width, img.height).data
        function luminance(rgb) {
          return rgb.reduce((sum, n, i) => {
            const v = n / 255
            return (
              sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
            )
          }, 0)
        }
        const problems = []
        const buttons = []
        let min = 21,
          count = 0
        for (const root of document.querySelectorAll(scope)) {
          const bounds = root.getBoundingClientRect()
          if (root.scrollWidth > root.clientWidth + 1) problems.push('horizontal overflow ' + root.className)
          for (const el of root.querySelectorAll('*')) {
            if (
              !(el instanceof HTMLElement) ||
              !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
            )
              continue
            const r = el.getBoundingClientRect()
            if (getComputedStyle(el).clipPath === 'inset(50%)') continue // screen reader legend
            if (r.bottom <= 0 || r.top >= innerHeight || !r.width || !r.height) continue
            if (el.matches('button')) {
              if (
                buttons.some(
                  (b) =>
                    Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 &&
                    Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1,
                )
              )
                problems.push('overlap ' + el.outerHTML.slice(0, 90))
              buttons.push(r)
            }
            for (const node of el.childNodes) {
              if (node.nodeType !== 3 || !node.textContent.trim()) continue
              const range = document.createRange()
              range.selectNodeContents(node)
              const text = node.textContent.trim()
              const fg = luminance(
                getComputedStyle(el)
                  .color.match(/[0-9.]+/g)
                  .slice(0, 3)
                  .map(Number),
              )
              for (const box of range.getClientRects()) {
                if (
                  !box.width ||
                  box.top < Math.max(bounds.top, 0) ||
                  box.bottom > Math.min(bounds.bottom, innerHeight)
                )
                  continue
                if (
                  box.left < bounds.left - 1 ||
                  box.right > bounds.right + 1 ||
                  (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'hidden')
                )
                  problems.push('clipped ' + text)
                const values = []
                for (let x = Math.ceil(box.left + 1); x < box.right - 1; x += 2)
                  for (let y = Math.ceil(box.top + 2); y < box.bottom - 2; y += 2) {
                    const i = (y * img.width + x) * 4
                    const bg = luminance(pixels.slice(i, i + 3))
                    values.push((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05))
                  }
                if (!values.length) continue
                const ratio = values.sort((a, b) => a - b)[0]
                min = Math.min(min, ratio)
                count++
                if (ratio < 4.5) problems.push(text + ' ' + ratio.toFixed(2))
              }
            }
          }
        }
        return { name, min: min.toFixed(2), count, problems }
      },
      { scope, url: 'data:image/png;base64,' + png.toString('base64'), name },
    )
  } finally {
    await style.evaluate((el) => el.remove())
  }
}
