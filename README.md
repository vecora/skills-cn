# skills-cn

开放 Agent Skills 生态系统的 CLI 工具 —— **中国大陆加速版**。

> [!NOTE]
> 本项目是 [vercel-labs/skills](https://github.com/vercel-labs/skills) 的 fork，当前基于上游 **v1.12.2**。
> 与原版唯一的功能差异是：匿名 GitHub 请求可以走反向代理，解决国内访问 github.com 缓慢或失败的问题。其余命令、行为与上游保持一致。

[**English**](./README-en.md) | 中文

## 特性

- 🚀 **GitHub 加速**：克隆、GitHub API、raw 文件拉取默认走 `gh-proxy.org` 镜像，失败自动回落直连
- 📦 **完整功能**：`add` / `use` / `remove` / `list` / `find` / `check` / `update` / `migrate` / `init` / `sync` / `config` 与上游同步
- 🌐 **多 Agent 支持**：Claude Code、Codex、Cursor、OpenCode、Trae、Qwen Code 等 40+ 种 Agent
- 🔒 **凭据不外泄**：带 token 的私有仓库请求、SSH 克隆一律直连，不经过任何第三方代理
- 🧾 **锁文件可移植**：`SKILL.md` 与 lock 文件里记录的是标准 `owner/repo`，不含代理地址

## 为什么需要这个版本

国内通过 `skills.sh` 生态安装 skills 时，质量很高，但 `git clone github.com/...` 经常超时。本项目在**不改变上游任何命令语义**的前提下，把网络请求换成可替换的镜像前缀，让安装稳定下来。

| 对比项 | vercel-labs/skills | skills-cn |
| --- | --- | --- |
| GitHub 访问 | 直连 | 默认走 `gh-proxy.org`，失败回落直连 |
| CLI 命令 | `npx skills` | `npx skills-cn` |
| 代理地址 | 无 | 可用 `SKILLS_GITHUB_PROXY` 换成任意 gh-proxy 兼容镜像 |
| 维护 | Vercel 官方 | 社区维护，跟进上游 tag |

## 快速开始

```bash
# 安装（默认全局安装到 ~/.agents/skills，再链接到检测到的 Agent）
npx skills-cn add vercel-labs/agent-skills

# 只看仓库里有哪些 skills，不安装
npx skills-cn add vercel-labs/agent-skills --list

# 项目内安装（写入 ./skills-lock.json，可提交到仓库）
npx skills-cn add vercel-labs/agent-skills -p

# 不安装，直接生成使用某个 skill 的提示词
npx skills-cn use vercel-labs/agent-skills@react-best-practices
```

支持的来源格式：`owner/repo`、`owner/repo/skills/name`、`owner/repo@skill-name`、完整 GitHub URL、GitLab URL、任意 `.git` 地址、本地路径、well-known 站点。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `skills-cn add <source>` | 安装 skill（`-g` 全局 / `-p` 项目） |
| `skills-cn list` | 列出已安装 skills（别名 `ls`） |
| `skills-cn find [query]` | 搜索 skills.sh 上的 skills |
| `skills-cn check` | 检查更新与本地改动，不写入 |
| `skills-cn update` | 更新到最新版本（别名 `upgrade`） |
| `skills-cn remove` | 卸载 skills |
| `skills-cn migrate` | 把旧目录（`.claude/skills` 等）的 skill 迁移到 `.agents/skills` |
| `skills-cn install` | 按 `skills-lock.json` 恢复安装（CI 友好） |
| `skills-cn sync` | 把 node_modules 里的 skills 同步到 Agent 目录 |
| `skills-cn init [name]` | 新建一个 skill 模板 |
| `skills-cn config` | 查看 / 编辑 / 校验 YAML 配置 |

完整参数、字段说明与故障排查见 [`docs/`](./docs)：[commands.md](./docs/commands.md)、[creating-skills.md](./docs/creating-skills.md)、[api.md](./docs/api.md)、[troubleshooting.md](./docs/troubleshooting.md)。

## 代理配置

代理默认开启，零配置可用。以下环境变量都可选：

| 变量 | 说明 |
| --- | --- |
| `SKILLS_GITHUB_PROXY` | 代理地址，默认 `https://v6.gh-proxy.org`。设为空字符串即关闭代理 |
| `SKILLS_NO_PROXY` | 设为 `1` 彻底关闭代理（等价于直连上游行为） |
| `GITHUB_PROXY_URL` | 旧版变量名，`SKILLS_GITHUB_PROXY` 未设置时生效 |

```bash
# 换成别的 gh-proxy 兼容镜像
SKILLS_GITHUB_PROXY=https://gh-proxy.org npx skills-cn add vercel-labs/agent-skills

# 临时直连（比如镜像故障时）
SKILLS_NO_PROXY=1 npx skills-cn add vercel-labs/agent-skills
```

代理只作用于三类请求，且**只代理匿名请求**：

1. `https://github.com/owner/repo.git` 克隆 —— 先试镜像，失败自动重试直连；
2. `https://api.github.com/...`（Trees API 等）—— 无 token 时走镜像，有 token 时直连；
3. `https://raw.githubusercontent.com/...`（SKILL.md 内容）—— 始终匿名，可安全走镜像。

`GH_TOKEN` / `GITHUB_TOKEN` / `gh auth` 提供的凭据、SSH 克隆、以及 `GH_HOST` 指向的企业版 GitHub 一律不经过代理。

## 维护说明（跟进上游）

本项目对上游的自定义改动集中在一个文件 `src/utils/github-proxy.ts` 加 4 处调用点，跟进新版本时：

```bash
git fetch upstream --tags
git switch -c upgrade/vX.Y.Z vX.Y.Z     # 以新 tag 为基线
git checkout upgrade/vX.Y.Z -- src/utils/github-proxy.ts  # 重新挂上代理模块
# 重新应用 4 处调用点（src/sources/git.ts、src/sources/blob.ts、src/commands/update/notice.ts）
git diff vX.Y.Z --stat                  # 确认自定义 delta 只有这几个文件
```

`src/**` 的 `npx skills` 文案统一替换为 `npx skills-cn`（`grep -rn "npx skills " src` 应为空）。

## 开发

```bash
pnpm install
pnpm dev add vercel-labs/agent-skills --list   # 本地跑 CLI
pnpm test                                      # vitest
pnpm type-check
pnpm build
```

## 致谢与许可

基于 [vercel-labs/skills](https://github.com/vercel-labs/skills)（MIT），第三方依赖许可见 [ThirdPartyNoticeText.txt](./ThirdPartyNoticeText.txt)。
