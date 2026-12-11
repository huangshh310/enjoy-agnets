/**
 * 仅 ENJOY_E2E_STUB=1 且未打包（读不到 app 当打包）、且有隔离 userData：
 * 不打真实 Provider，吐固定 fullStream，给窗口 E2E 用。
 *
 * 写盘：未放行时只吐 `write_file` 审批卡，**绝不**在允许前写 e2e-stub.txt。
 * 会话策略已放行（`isToolApproved`）时直接 tool-call + 落盘 +「stub-ok allowed write」，不弹卡。
 * 活泵允许后有 waiter，`executeStoredTool` 不会跑（那条路只给重启无 wait）。
 * `ENJOY_E2E_SLOW_TOOL=1`：无 waiter 时也不立刻写盘，先等 8s 再写，给 kill-9 打中 running。
 * 允许后必须先吐匹配 `toolCallId` 的 `tool-result`，再写 `ENJOY_E2E_WORKSPACE/e2e-stub.txt`，
 * 最后才发正文；否则工具停在 input-available，`finalizeRun` 会封成
 * output-error「No result received.」，账本显示「1 个失败」。
 * 上一轮的审批响应不得让下一句复读结果。
 *
 * 命令夹具（「run bash ls」/「run bash ls -la」/「run code」/「run long」/「run pipe」）见
 * `e2e-stub-shell.ts`：真审批卡、假输出，绝不真跑命令。
 *
 * 终端可点链接夹具（给 luna 验悬停）：
 * - stub 打开审查栏 Terminal 后会自动 echo `STUB_TERMINAL_LINK_URL`
 * - 非 stub 开发也可在终端输入 `echo https://example.com/docs`
 *
 * 首发失败夹具（luna 录屏）：`ENJOY_E2E_SEND=unreachable|rejected|forbidden|billing`
 * 走真实 classify / persist，闸同 seed（stub + 未打包 + 隔离 userData）。
 */
import type { ModelMessage } from "ai"
import { e2eStubPackaged, effectiveToolTimeoutMs, isE2eStub } from "./e2e-stub-gate.ts"
import { stubDesktopStreamParts } from "./e2e-stub-desktop.ts"
import {
  isVerySlowPrompt,
  isWriteSlowNotePrompt,
  STUB_VERY_SLOW_WORDS,
  verySlowDelayMs,
  verySlowHead,
  verySlowTail
} from "./e2e-stub-slow.ts"
import {
  stubApprovedWriteResult,
  stubPolicyAllowedWriteParts,
  stubRecordedReviewParts,
  isWriteHtmlPrompt,
  stubHtmlWriteParts,
  stubWriteApprovalPart,
  STUB_WRITE_INPUT,
  writeStubApprovedFile
} from "./e2e-stub-write.ts"
import {
  nextStubShellIds,
  stubShellApprovalPart,
  stubShellDoneText,
  stubShellFixtureFor,
  stubShellResultPart,
  stubShellToolCallIdFor,
  stubShellToolCallPart,
  type StubShellFixture
} from "./e2e-stub-shell.ts"
import {
  isMdShikiFencePrompt,
  STUB_MD_SHIKI_MARKDOWN
} from "./e2e-stub-md-shiki.ts"

export {
  STUB_LONG_COMMAND,
  STUB_SHELL_FIXTURES,
  stubShellFixtureFor
} from "./e2e-stub-shell.ts"

export {
  stubApprovedWriteResult,
  STUB_WRITE_CONTENT,
  STUB_WRITE_PATH,
  writeStubApprovedFile
} from "./e2e-stub-write.ts"
import { e2eSendFixture, e2eSendFixtureDelayMs, e2eSendFixtureError } from "./e2e-send-fixture.ts"
import { tmpdir } from "node:os"
import { runExecutableTree, setTreeLivenessOverride, clearTreeLivenessOverride } from "./command.ts"
import {
  begin as beginSideEffect,
  markBlocked,
  onRekill,
  settle as settleSideEffect,
  settleOrBlock,
  spawned as spawnedSideEffect
} from "./run-side-effects.ts"

function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener("abort", () => {
      clearTimeout(timer)
      resolve()
    }, { once: true })
  })
}

export const STUB_TERMINAL_LINK_URL = "https://example.com/docs"
export const STUB_TERMINAL_LINK_ECHO = `echo ${STUB_TERMINAL_LINK_URL}`
/** 开发 / e2e 夹具：发送这句让本轮以存储失败收口，验红条。打包态不生效。 */
export const STUB_STORE_ERROR_PROMPT = "stub store error"
export const STUB_STORE_ERROR_PROMPT_ZH = "夹具：存储失败"

export type E2eStubStreamOpts = {
  /** 会话策略已放行写盘时为真，stub 直接执行、不弹卡。 */
  isToolApproved?: (toolName: string, input: unknown) => boolean
  /** 测试注入：首发失败夹具读这份 env，不改 process.env。 */
  env?: NodeJS.ProcessEnv
  /** 测试注入：隔离 userData 路径。 */
  userData?: string
  /** 本轮 runId，给慢工具 / STUCK 夹具登记账本。 */
  runId?: string
}

export { isE2eStub, setE2eStubPackagedForTest } from "./e2e-stub-gate.ts"

/** COST-P3 复检夹具：开发态 stub 才吐带单价的 totalUsage。 */
export function isE2eCostSeed(): boolean {
  return isE2eStub() && process.env.ENJOY_DEV_SEED_COST === "1"
}

export function isStubStoreErrorPrompt(text: string): boolean {
  const trimmed = text.trim()
  return trimmed === STUB_STORE_ERROR_PROMPT || trimmed === STUB_STORE_ERROR_PROMPT_ZH
}

export function shouldFailStubStore(prompt: string): boolean {
  return isE2eStub() && isStubStoreErrorPrompt(prompt)
}

let stubWriteSeq = 0

export { isE2eCuReady } from "./e2e-stub-desktop.ts"

function userText(message: ModelMessage | undefined): string {
  if (!message) return ""
  if (typeof message.content === "string") return message.content
  if (!Array.isArray(message.content)) return ""
  return message.content
    .map((part) => {
      if (typeof part === "string") return part
      if (part && typeof part === "object" && "text" in part) return String(part.text ?? "")
      return ""
    })
    .join(" ")
}

function isCiteUser(message: ModelMessage): boolean {
  return userText(message).startsWith("Cite these workspace sources:")
}

/** Stop 会丢掉空助手气泡，下一句和未完成用户句连在一起；cite 又会再垫一条。取最后一条非 cite 用户句。 */
function lastRealUser(messages: ModelMessage[]): ModelMessage | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message?.role !== "user") continue
    if (isCiteUser(message)) continue
    return message
  }
  return undefined
}

export function lastUserText(messages: ModelMessage[]): string {
  return userText(lastRealUser(messages))
}

export function stubApprovedWrite(messages: ModelMessage[]): boolean {
  return hasApprovalResponse(currentTurnMessages(messages), true)
}

/** 拒绝后不得再吐同一张审批卡，否则会撞 approvals.id。 */
export function stubDeniedApproval(messages: ModelMessage[]): boolean {
  return hasApprovalResponse(currentTurnMessages(messages), false)
}

/** 只看本轮：上一轮允许写盘后，下一句 hello 不得再复读 stub-ok allowed write。 */
function currentTurnMessages(messages: ModelMessage[]): ModelMessage[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (message?.role !== "user") continue
    if (isCiteUser(message)) continue
    return messages.slice(i)
  }
  return messages
}

function hasApprovalResponse(messages: ModelMessage[], approved: boolean): boolean {
  return messages.some((message) => {
    if (message.role !== "tool" || !Array.isArray(message.content)) return false
    return message.content.some((part) => {
      if (!part || typeof part !== "object") return false
      const rec = part as { type?: string; approved?: boolean }
      return rec.type === "tool-approval-response" && rec.approved === approved
    })
  })
}

/** `apr_stub_N` → `tool_stub_N`，与审批卡同一 id，否则 fold 对不上、finalize 会封成失败。 */
export function stubApprovedWriteToolCallId(messages: ModelMessage[]): string {
  const approvalId = currentTurnApprovedId(messages)
  const match = /^apr_stub_(\d+)$/.exec(approvalId)
  if (match?.[1]) return `tool_stub_${match[1]}`
  if (stubWriteSeq > 0) return `tool_stub_${stubWriteSeq}`
  return "tool_stub_1"
}

function currentTurnApprovedId(messages: ModelMessage[]): string {
  for (const message of currentTurnMessages(messages)) {
    if (message.role !== "tool" || !Array.isArray(message.content)) continue
    for (const part of message.content) {
      if (!part || typeof part !== "object") continue
      const rec = part as { type?: string; approvalId?: string; approved?: boolean }
      if (rec.type === "tool-approval-response" && rec.approved === true) {
        return String(rec.approvalId ?? "")
      }
    }
  }
  return ""
}

export async function* createE2eStubStream(
  messages: ModelMessage[],
  signal: AbortSignal,
  opts?: E2eStubStreamOpts
): AsyncGenerator<Record<string, unknown>> {
  const real = lastRealUser(messages)
  const prompt = userText(real)
  const sendFail = e2eSendFixture(opts?.env ?? process.env, e2eStubPackaged(), opts?.userData)
  if (sendFail) {
    const delay = e2eSendFixtureDelayMs(opts?.env ?? process.env)
    if (delay > 0) await abortableDelay(delay, signal)
    throw e2eSendFixtureError(sendFail)
  }
  if (shouldFailStubStore(prompt)) {
    throw new Error("INTERNAL_STORE_ERROR")
  }
  if (stubDeniedApproval(messages)) {
    yield { type: "finish", usage: { inputTokens: 2, outputTokens: 2, totalTokens: 4 } }
    return
  }
  if (hasApprovalResponse(messages, true) && stubDesktopStreamParts(prompt)) {
    yield { type: "finish", usage: { inputTokens: 2, outputTokens: 2, totalTokens: 4 } }
    return
  }
  const desktop = stubDesktopStreamParts(prompt)
  if (desktop) {
    for (const part of desktop) yield part
    return
  }
  const shell = stubShellFixtureFor(prompt)
  if (shell) {
    yield* emitStubShellTurn(shell, messages, signal, opts)
    return
  }
  if (stubApprovedWrite(messages)) {
    const toolCallId = stubApprovedWriteToolCallId(messages)
    if (process.env.ENJOY_E2E_STUCK_TOOL === "1") {
      await runStuckToolFixture(opts?.runId, toolCallId, signal)
      return
    }
    if (process.env.ENJOY_E2E_SLOW_TOOL === "1") {
      const entry = opts?.runId
        ? beginSideEffect("stub_write", { runId: opts.runId, toolCallId })
        : undefined
      await abortableDelay(8_000, signal)
      if (signal.aborted) {
        if (entry) markBlocked(entry.id)
        return
      }
      const written = await writeStubApprovedFile(undefined, { signal })
      if (entry) settleSideEffect(entry.id, written ? "ok" : "error")
    } else {
      await writeStubApprovedFile(undefined, { signal })
    }
    if (signal.aborted) return
    yield stubApprovedWriteResult(toolCallId)
    if (isWriteSlowNotePrompt(prompt)) {
      yield* emitText(STUB_VERY_SLOW_WORDS.join(" "), signal, verySlowDelayMs())
      return
    }
    if (isVerySlowPrompt(prompt)) {
      yield* emitText(verySlowTail(), signal, verySlowDelayMs())
      return
    }
    yield* emitText("stub-ok allowed write", signal)
    return
  }
  if (isMdShikiFencePrompt(prompt)) {
    yield* emitRawMarkdown(STUB_MD_SHIKI_MARKDOWN, signal)
    return
  }
  if (isVerySlowPrompt(prompt)) {
    yield* emitText(verySlowHead(), signal, verySlowDelayMs())
    yield* emitStubWriteTurn(signal, opts)
    return
  }
  const recordedReview = await stubRecordedReviewParts(prompt, `tool_stub_review_${stubWriteSeq + 1}`)
  if (recordedReview) {
    stubWriteSeq += 1
    for (const part of recordedReview) yield part
    yield* emitText("stub-ok recorded review", signal)
    return
  }
  if (isWriteHtmlPrompt(prompt)) {
    stubWriteSeq += 1
    for (const part of await stubHtmlWriteParts(`tool_stub_html_${stubWriteSeq}`)) yield part
    yield* emitText("stub-ok wrote html", signal)
    return
  }
  if (/\bwrite\b/i.test(prompt)) {
    yield* emitStubWriteTurn(signal, opts)
    return
  }
  const attached = attachmentNames(real ? [real] : [])
  if (attached.length) {
    yield* emitText(`stub-ok attached:${attached.join(",")}`, signal)
    return
  }
  const body = `stub-ok ${prompt.slice(0, 48)}`.trim()
  // 「slow hold」：每 400ms 吐一个词、永远不自己结束，直到 Stop（abort）——给「整段检查期间都在跑」的 e2e 用（#228 neo）。
  if (/\bslow hold\b/i.test(prompt)) {
    yield* emitHold(body, signal, 400)
    return
  }
  const slow = /\bslow\b/i.test(prompt)
  yield* emitText(body, signal, slow ? 400 : 0)
}

/** 命令夹具：允许后吐假结果；会话已放行（真实 resolveToolApproval）则不弹卡直接假执行；否则吐审批卡。 */
async function* emitStubShellTurn(
  fixture: StubShellFixture,
  messages: ModelMessage[],
  signal: AbortSignal,
  opts?: E2eStubStreamOpts
): AsyncGenerator<Record<string, unknown>> {
  const approvedCallId = stubShellToolCallIdFor(currentTurnApprovedId(messages))
  if (approvedCallId) {
    yield stubShellResultPart(fixture, approvedCallId)
    yield* emitText(stubShellDoneText(fixture), signal)
    return
  }
  const ids = nextStubShellIds(fixture)
  if (opts?.isToolApproved?.(fixture.toolName, fixture.input)) {
    yield stubShellToolCallPart(fixture, ids.toolCallId)
    yield stubShellResultPart(fixture, ids.toolCallId)
    yield* emitText(stubShellDoneText(fixture), signal)
    return
  }
  yield stubShellApprovalPart(fixture, ids)
}

async function* emitStubWriteTurn(
  signal: AbortSignal,
  opts?: E2eStubStreamOpts
): AsyncGenerator<Record<string, unknown>> {
  stubWriteSeq += 1
  if (opts?.isToolApproved?.("write_file", STUB_WRITE_INPUT)) {
    for (const part of await stubPolicyAllowedWriteParts(`tool_stub_${stubWriteSeq}`)) {
      yield part
    }
    yield* emitText("stub-ok allowed write", signal)
    return
  }
  yield stubWriteApprovalPart(stubWriteSeq)
}

/** 整段 Markdown 一次吐出，避免按空格切开破坏围栏。 */
async function* emitRawMarkdown(
  text: string,
  signal: AbortSignal
): AsyncGenerator<Record<string, unknown>> {
  yield { type: "text-start", id: "text" }
  if (!signal.aborted) yield { type: "text-delta", text }
  yield { type: "text-end", id: "text" }
  yield { type: "finish", usage: { inputTokens: 4, outputTokens: 8, totalTokens: 12 } }
}

async function* emitHold(text: string, signal: AbortSignal, delayMs: number): AsyncGenerator<Record<string, unknown>> {
  yield { type: "text-start", id: "text" }
  yield { type: "text-delta", text: `${text} ` }
  for (let i = 0; !signal.aborted; i += 1) {
    await wait(delayMs)
    if (signal.aborted) return
    yield { type: "text-delta", text: `h${i} ` }
  }
}

async function* emitText(
  text: string,
  signal: AbortSignal,
  delayMs = 0
): AsyncGenerator<Record<string, unknown>> {
  yield { type: "text-start", id: "text" }
  for (const chunk of text.split(" ")) {
    if (signal.aborted) return
    if (delayMs) await wait(delayMs)
    yield { type: "text-delta", text: `${chunk} ` }
  }
  yield { type: "text-end", id: "text" }
  if (isE2eCostSeed()) {
    yield {
      type: "finish-step",
      id: "s1",
      usage: { inputTokens: 800_000, outputTokens: 20_000 }
    }
    yield {
      type: "finish",
      usage: { inputTokens: 1, outputTokens: 1 },
      totalUsage: {
        inputTokens: 1_000_000,
        outputTokens: 20_000,
        totalTokens: 1_020_000,
        cachedInputTokens: 200_000,
        reasoningTokens: 8_000
      }
    }
    return
  }
  yield { type: "finish", usage: { inputTokens: 4, outputTokens: 8, totalTokens: 12 } }
}

function attachmentNames(messages: ModelMessage[]): string[] {
  const names: string[] = []
  for (const message of messages) collectAttachmentNames(message, names)
  return names
}

function collectAttachmentNames(message: ModelMessage, names: string[]) {
  const blobs: string[] = []
  if (typeof message.content === "string") blobs.push(message.content)
  else if (Array.isArray(message.content)) {
    for (const part of message.content) {
      if (!part || typeof part !== "object") continue
      if ("text" in part && typeof part.text === "string") blobs.push(part.text)
      if ("type" in part && part.type === "file" && "filename" in part && typeof part.filename === "string") {
        names.push(part.filename)
      }
    }
  }
  pushAttachedNames(blobs.join("\n"), names)
}

function pushAttachedNames(text: string, names: string[]) {
  for (const match of text.matchAll(/Attached file:\s*(\S+)/g)) {
    if (match[1]) names.push(match[1])
  }
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}


/**
 * ENJOY_E2E_STUCK_TOOL：从最底层把探活钉成仍存活，走与真实进程同一套
 * 探活 / rekill / 最迟上限代码。rekill 后取消覆盖，下一轮探活见到死亡即落定。
 * 不写盘。只在 isE2eStub() 下生效。
 */
async function runStuckToolFixture(
  runId: string | undefined,
  toolCallId: string,
  signal: AbortSignal
): Promise<void> {
  if (!isE2eStub()) return
  const entry = runId
    ? beginSideEffect("bash", {
        runId,
        toolCallId,
        toolTimeoutMs: effectiveToolTimeoutMs(30_000)
      })
    : undefined
  let pid: number | undefined
  const clearOverride = () => {
    if (typeof pid === "number") clearTreeLivenessOverride(pid)
  }
  const off = runId
    ? onRekill(runId, () => {
        clearOverride()
      })
    : () => undefined
  try {
    const result = await runExecutableTree(tmpdir(), process.execPath, ["-e", "setTimeout(() => {}, 120000)"], {
      signal,
      timeoutMs: 120_000,
      // Electron 主进程里 execPath 是 electron 本体：不带 ELECTRON_RUN_AS_NODE 会把 -e 当 app 路径，约 0.2s 就退出。
      extraEnv: { ELECTRON_RUN_AS_NODE: "1" },
      onSpawn: (spawnedPid) => {
        pid = spawnedPid
        setTreeLivenessOverride(spawnedPid, true)
        if (entry) spawnedSideEffect(entry.id, spawnedPid)
      }
    })
    if (entry) {
      const outcome =
        result.processExit === "exited" || result.processExit === "killed" || result.processExit === "unconfirmed"
          ? result.processExit
          : "exited"
      settleSideEffect(entry.id, outcome)
    }
  } catch (error) {
    if (entry) settleOrBlock(entry.id, "error")
    throw error
  } finally {
    off()
    clearOverride()
  }
}
