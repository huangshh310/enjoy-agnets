// Passed directly to page.evaluate: no Node dependencies or captured values.
export async function waitForPaintedApprovalGeometry(): Promise<void> {
  let frame = 0
  let timer = 0
  let last = ""
  let stable = 0
  const tail: Array<{ t: number; animations: string[]; geometry: string }> = []
  const channel = new MessageChannel()
  try {
    await new Promise<void>((resolve, reject) => {
      const sample = (t: number) => {
        const nodes = [
          '[data-testid="composer-attachment-tray"]', "[data-composer-shell]",
          "form[data-composer]", '[data-testid="chat-conversation"]', '[data-testid="approval-allow"]'
        ].map((selector) => document.querySelector(selector))
        const geometry = JSON.stringify(nodes.map((el) => el ? [
          el.getAttribute("data-tray-strip"), el.getAttribute("data-tray-approval-clip"),
          el.getBoundingClientRect().toJSON()
        ] : null))
        const animations = nodes.flatMap((node) => node?.getAnimations().flatMap((animation) => {
          const property = (animation as CSSTransition).transitionProperty
          return property && /^(padding|margin|(?:min-|max-)?(?:height|width)|row-gap|flex-basis)(?:-|$)/.test(property) &&
            (animation.pending || animation.playState === "running") ? [property] : []
        }) ?? [])
        tail.push({ t, animations, geometry })
        if (tail.length > 8) tail.shift()
        stable = animations.length === 0 && last === geometry ? stable + 1 : 0
        last = geometry
        if (stable >= 6) resolve()
        else frame = requestAnimationFrame((next) => channel.port2.postMessage(next))
      }
      channel.port1.onmessage = (event) => sample(event.data as number)
      timer = window.setTimeout(() => reject(new Error(`approval geometry did not settle across painted frames: ${JSON.stringify(tail)}`)), 3500)
      frame = requestAnimationFrame((t) => channel.port2.postMessage(t))
    })
  } finally {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    channel.port1.close()
    channel.port2.close()
  }
}
