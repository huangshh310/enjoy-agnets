/**
 * 挂上 xterm + PTY：原始按键、addons、WebGL 回落。
 */
import { Terminal } from "@xterm/xterm"
import { getIde } from "@renderer/lib/ide"
import { attachXtermAddons, attachXtermRenderer, type TerminalSearchApi } from "./attach-xterm-addons"

function terminalTheme(host: HTMLElement) {
  // xterm 不会继承 CSS 文本颜色；从与终端同底的宿主读取当前皮肤的语义色。
  const { backgroundColor, color } = getComputedStyle(host)
  return { background: backgroundColor, foreground: color, cursor: color, cursorAccent: backgroundColor }
}

export function createWorkspaceXterm(host: HTMLElement): Terminal {
  return new Terminal({
    // Unicode11Addon 读 proposed unicode API；不设会抛错并把整棵 React 打成白屏。
    allowProposedApi: true,
    cursorBlink: true,
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    fontSize: 13,
    minimumContrastRatio: 4.5,
    theme: terminalTheme(host)
  })
}

export function mountWorkspaceTerminal(input: {
  host: HTMLDivElement
  sessionId: string
  exitedLabel: () => string
  onSearch: (api: TerminalSearchApi | null) => void
}): () => void {
  const term = createWorkspaceXterm(input.host)
  const addons = attachXtermAddons(term)
  term.open(input.host)
  attachXtermRenderer(term, (mode) => {
    input.host.dataset.xtermRenderer = mode
  })
  input.onSearch(addons.search)
  const unbind = bindPty(term, input.sessionId, input.exitedLabel)
  let lastSize = ""
  const resize = () => {
    if (!input.host.clientWidth || !input.host.clientHeight) return
    addons.fit.fit()
    const size = `${term.cols}:${term.rows}`
    if (lastSize === size) return
    lastSize = size
    void getIde().terminal.resize({
      sessionId: input.sessionId,
      cols: term.cols,
      rows: term.rows
    })
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(input.host)
  const themeObserver = new MutationObserver(() => {
    term.options.theme = terminalTheme(input.host)
  })
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-skin"] })
  return () => {
    themeObserver.disconnect()
    observer.disconnect()
    unbind()
    input.onSearch(null)
    term.dispose()
  }
}

function bindPty(term: Terminal, sessionId: string, exitedLabel: () => string): () => void {
  const dataSub = term.onData((data) => {
    void getIde().terminal.write({ sessionId, data })
  })
  const offData = getIde().terminal.onData((event) => {
    if (event.sessionId === sessionId) term.write(event.text)
  })
  const offExit = getIde().terminal.onExit((event) => {
    if (event.sessionId !== sessionId) return
    term.write(`\r\n\x1b[2m${exitedLabel()}\x1b[0m\r\n`)
  })
  return () => {
    dataSub.dispose()
    offData()
    offExit()
  }
}
