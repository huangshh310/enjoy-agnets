/**
 * postinstall 包装：执行 electron-builder install-app-deps 前修整子进程环境。
 *
 * 背景与已知坑（详见 design/specs/workspace.md）：
 * 1. pnpm >= v10 不会把 .npmrc 里的 electron_mirror 转发为 npm_config_* 环境变量
 *    传给 postinstall（npm 会、pnpm 不会）。@electron/get 拿不到镜像配置就直连
 *    GitHub releases；而它底层 got 默认无视 HTTP(S)_PROXY（除非显式设置
 *    ELECTRON_GET_USE_PROXY=true），国内网络下表现为永久挂起。
 *    因此这里显式兜底注入 ELECTRON_MIRROR（npm 淘宝镜像），用户已自行设置时尊重原值。
 * 2. 若父进程环境带有 NoDefaultCurrentDirectoryInExePath（cmd 安全加固变量，
 *    部分终端启动器/IDE 会注入），winpty.gyp 用裸文件名调用
 *    `cmd /c "cd shared && GetCommitHash.bat"` 会因"当前目录不参与可执行文件解析"
 *    而报 'GetCommitHash.bat' is not recognized，导致 node-gyp configure 失败。
 *    该变量只在进程环境（非注册表）时才需要剥除，删除它对正常 cmd 行为无副作用
 *    （默认行为即搜索当前目录）。
 */
const { execFileSync } = require('node:child_process')

const env = { ...process.env }

// 坑 1：镜像兜底（仅当用户未设置时）
env.ELECTRON_MIRROR ??= 'https://npmmirror.com/mirrors/electron/'
env.ELECTRON_BUILDER_BINARIES_MIRROR ??= 'https://npmmirror.com/mirrors/electron-builder-binaries/'

// 坑 2：剥除 cmd 当前目录解析加固变量，否则 winpty 的 gyp configure 必败
delete env.NoDefaultCurrentDirectoryInExePath

// electron-builder 是跨平台 CLI；用 node 直接调它的入口避免 Windows 批处理 shim 差异
const electronBuilderCli = require.resolve('electron-builder/out/cli/cli.js')

execFileSync(process.execPath, [electronBuilderCli, 'install-app-deps'], {
  stdio: 'inherit',
  env,
})
