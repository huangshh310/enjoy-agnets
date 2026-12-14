import { useSyncExternalStore } from "react"
import { useThemeSkin } from "./use-theme-skin"

const WIDE_TOOLS_QUERY = "(min-width: 900px) and (min-height: 601px)"
const viewport = () => typeof window !== "undefined" && typeof window.matchMedia === "function"
  ? window.matchMedia(WIDE_TOOLS_QUERY)
  : null

function subscribe(listener: () => void): () => void {
  const media = viewport()
  media?.addEventListener?.("change", listener)
  return () => media?.removeEventListener?.("change", listener)
}

export function useWideWorkspaceTools(): boolean {
  const classic = useThemeSkin() === "classic"
  const wide = useSyncExternalStore(subscribe, () => viewport()?.matches ?? false, () => false)
  return classic && wide
}
