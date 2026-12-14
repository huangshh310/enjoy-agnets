/** 留出窄窗与审批的布局预算；已露出的风险状态不进此开关。 */
import { useSyncExternalStore } from "react"
import { useThemeSkin } from "@renderer/hooks/use-theme-skin"

const query = "(min-width: 900px) and (min-height: 601px)"
const media = () => typeof window === "undefined" ? undefined : window.matchMedia?.(query)
const wide = () => media()?.matches ?? false
const server = () => false
function subscribe(callback: () => void) {
  const entry = media()
  entry?.addEventListener("change", callback)
  return () => entry?.removeEventListener("change", callback)
}

export function useSimpleComposerChrome(): boolean {
  const skin = useThemeSkin()
  const spacious = useSyncExternalStore(subscribe, wide, server)
  return skin === "classic" && spacious
}
