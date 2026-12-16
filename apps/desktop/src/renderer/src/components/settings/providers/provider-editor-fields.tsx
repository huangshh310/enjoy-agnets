/**
 * 供应商编辑/添加表单字段组：
 * 采用分栏 Tabs 组织四大模块：
 * 1. Connection (基础连接与认证)
 * 2. Models (默认模型、角色分工与模型目录管理)
 * 3. Parameters (上下文大小、推理强度、Tokens 与温度)
 * 4. Overrides (自定义 Headers 与 Body 参数覆盖)
 */
import {
  RiCodeSSlashLine,
  RiEqualizerLine,
  RiLinkM,
  RiRobot2Line
} from "@remixicon/react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { ProviderPreset } from "@enjoy-agents/providers/presets"
import { ProviderConnectionFields } from "./provider-connection-fields"
import { ProviderModelsTab } from "./provider-models-tab"
import { ProviderOverridesTab } from "./provider-overrides-tab"
import { ProviderParamsTab } from "./provider-params-tab"
import { MissingTabDot } from "./provider-missing-hint"
import type { EditorMissingField, EditorState, ProbeState } from "./providers.types"
import { useT } from "@renderer/i18n"

export function ProviderEditorFields({
  editor,
  preset,
  modelChoices,
  probe,
  detecting,
  onChange,
  onFetchModels,
  onDetect,
  missing
}: {
  editor: EditorState
  preset: ProviderPreset
  modelChoices: Array<{ id: string; label: string }>
  probe: ProbeState
  detecting: boolean
  onChange: (patch: Partial<EditorState>) => void
  onFetchModels: () => void
  onDetect: () => void
  /** 必填但没填的字段（「保存并启用」为什么灰着）。 */
  missing?: readonly EditorMissingField[]
}) {
  const t = useT()
  return (
    <Tabs defaultValue="connection" className="w-full">
      {/* 顶部 Tab 导航栏 */}
      <TabsList className="mb-2 grid h-auto w-full grid-cols-4 rounded-lg border border-separator-border bg-background-secondary-default p-1">
        <TabsTrigger
          value="connection"
          className="min-w-0 gap-1.5 rounded-md px-1.5 py-1.5 text-caption-1-medium data-[state=active]:bg-background-primary-default data-[state=active]:text-text-primary data-[state=active]:shadow-none max-[540px]:[&>svg]:hidden"
        >
          <RiLinkM className="size-3.5" />
          <span>{t("settings.providers.tabConnection")}</span>
          <MissingTabDot missing={missing} tab="connection" />
        </TabsTrigger>

        <TabsTrigger
          value="models"
          className="min-w-0 gap-1.5 rounded-md px-1.5 py-1.5 text-caption-1-medium data-[state=active]:bg-background-primary-default data-[state=active]:text-text-primary data-[state=active]:shadow-none max-[540px]:[&>svg]:hidden"
        >
          <RiRobot2Line className="size-3.5" />
          <span>{t("settings.providers.tabModels")}</span>
          <MissingTabDot missing={missing} tab="models" />
        </TabsTrigger>

        <TabsTrigger
          value="params"
          className="min-w-0 gap-1.5 rounded-md px-1.5 py-1.5 text-caption-1-medium data-[state=active]:bg-background-primary-default data-[state=active]:text-text-primary data-[state=active]:shadow-none max-[540px]:[&>svg]:hidden"
        >
          <RiEqualizerLine className="size-3.5" />
          <span>{t("settings.providers.tabParams")}</span>
        </TabsTrigger>

        <TabsTrigger
          value="overrides"
          className="min-w-0 gap-1.5 rounded-md px-1.5 py-1.5 text-caption-1-medium data-[state=active]:bg-background-primary-default data-[state=active]:text-text-primary data-[state=active]:shadow-none max-[540px]:[&>svg]:hidden"
        >
          <RiCodeSSlashLine className="size-3.5" />
          <span>{t("settings.providers.tabOverrides")}</span>
        </TabsTrigger>
      </TabsList>

      {/* 各 Tab 对应内容面板 */}
      <TabsContent value="connection" className="focus-visible:outline-none">
        <ProviderConnectionFields
          editor={editor}
          preset={preset}
          detecting={detecting}
          onChange={onChange}
          onDetect={onDetect}
          missing={missing}
        />
      </TabsContent>

      <TabsContent value="models" className="focus-visible:outline-none">
        <ProviderModelsTab
          editor={editor}
          modelChoices={modelChoices}
          probe={probe}
          onChange={onChange}
          onFetchModels={onFetchModels}
          missing={missing}
        />
      </TabsContent>

      <TabsContent value="params" className="focus-visible:outline-none">
        <ProviderParamsTab
          editor={editor}
          onChange={onChange}
        />
      </TabsContent>

      <TabsContent value="overrides" className="focus-visible:outline-none">
        <ProviderOverridesTab
          editor={editor}
          preset={preset}
          onChange={onChange}
        />
      </TabsContent>
    </Tabs>
  )
}
