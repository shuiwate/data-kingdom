# Data Kingdom · M2 自动审查与验收

本目录的首个提交 `e28d62649b43c2b0d38bbf33e375186d5800f930` 是独立英文游戏的 **M2 测试快照**。没有更早的 Git 历史，不能据此认定 M1 通过。原交付件、历史验收、临时副本均不纳入 Git。初次配置时仅有本地 dev/m2，未关联远程，未启用远程保护或部署。

## 运行与触发

使用 Node 24.13.0、npm 11.6.2、Git 和已安装的 Chrome。克隆后运行 `npm ci` 和 `npm run hooks:install`，后者只设置本仓库的 core.hooksPath。安装前如已有自定义 hooksPath，先合并钩子。命令从项目根目录执行。

### 构建一致性

- Node 以 `.node-version` 为准，npm 以 `package.json` 的 `packageManager` 为准。Actions 和本地共用版本检查。依赖由 `package-lock.json` 和 `npm ci` 固定。升级时一起复核工具版本与构建摘要。
- `.gitattributes` 指定文本检出为 LF，图片和字体按二进制处理。旧工作树即便 Git 显示干净，也可能残留 CRLF。先保全本地改动，再将相同提交克隆到新目录，用 `git ls-files --eol` 核对。无需修改全局 Git 配置。网页构建、离线构建和 CI 均在执行前检查输入字节。
- 推送和完整检查分别在本轮的 `site/`、`repeat/` 构建两次。两个目录的相对路径和文件 SHA-256 必须逐项相等。两份清单保留为 `build.sha256`、`rebuild.sha256`。浏览器只测第一份。相同提交跨环境复核时，比较 `summary.json` 中的 sha、node、npm、platform、arch、lock、manifestSha256 及完整清单。构建不一致时保留现场并停止验收。

| 时机 | 入口 | 检查 |
| --- | --- | --- |
| 本地提交前 | pre-commit → `npm run check:quick` | 暂存差异空白检查、工作树格式和 ESLint、全量快速单测及基线核对。部分暂存时以提交后的干净检出为准 |
| 推送 dev/m2、fix、fix/** 或 fix-* | `npm run ci:push` | 安装至构建全程。与 push 前 SHA 比较，除仅 README.md 或 notes/ 变动外，追加所有浏览器集成与回归。新分支、无法确定差异时也全跑 |
| 指向 main 的 PR | `npm run ci:full` | 打开、更新、重开、转为可审、编辑目标时检查合并候选，记录 PR 头和基线 SHA |
| 手动复测、正式验收前 | `npm run ci:full` 或 Actions → Data Kingdom CI → Run workflow | 选择候选分支，执行全部步骤。GitHub 手动入口需默认分支已包含工作流 |

完整和推送模式要求干净检出，自动执行 npm ci 重建该检出的 node_modules。建议在独立克隆中运行。每轮使用 `tmp/ci/<模式>-<短SHA>-<随机后缀>/`，site 为本次构建，reports 含 summary.json、分步日志、vitest.json、build.sha256 和浏览器证据。日志名对应下表。失败即退出，浏览器仍有页面时尝试留图。GitHub 始终尝试上传 reports，保留 14 天。禁止把 site、原 dist 或历史压缩包作为自动发布目标。

## 检查清单

| 顺序 | 命令或入口 | 范围 |
| --- | --- | --- |
| 1 | `npm ci --no-audit --no-fund` | package-lock.json 锁定依赖，记录锁文件 SHA-256 |
| 2 | `npm run format:check`、`npm run lint`、`npm run typecheck` | UTF-8、缩进制表符、尾空白、冲突标记、结尾换行，ESLint 零警告，TypeScript 严格检查 |
| 3 | `npm test`、`node scripts/check-unit.mjs <vitest.json>` | src 下 comparison 4、compiler 10、diagnosis 5、judge 4、routes 12、storage 21、trace 31、contracts 8。按相对文件名和完整用例名核对 scripts/m2-tests.json，拒绝缺失、重复、跳过、失败或目录外结果。允许新增。测试重命名必须评审映射 |
| 4 | `npm run test:guild` | Vite 加载真实模块，sql.js 数据库验证 12 关、编译、判题、试运行、危险写入限制、隔离、备份和计分 |
| 5 | `node tests/guild-design.mjs` | 在上述引擎回归后核对 154 个设计变量、145 个值、37 个图形和 18 组对比度 |
| 6 | `npm run build -- --outDir <本轮目录>` | 类型与 Vite 生产构建，两次独立输出并核对逐文件 SHA-256 |
| 7 | `node tests/guild-<套件>.cjs` | 由 CI 指定 GUILD_DIST 与各自的 GUILD_OUTPUT。不要使用默认输出复测历史交付 |

- m2 覆盖 7 种视口、首关错误和修正、Worker/WASM、补槽、重置、复练、奖励、刷新和解锁。另测 UI-01 桌面与窄屏长行、选区、多行对齐和结果，以及 UX-02 递归与 JOIN 真实超时、草稿、失败计数和重试。
- m0、m1 覆盖入口、路由、按钮、损坏存档、序章、星图、旧进度、图片降级和布局。
- p0 覆盖 Q01–Q10，含关卡巡检、结果差异、竞态、存档、键盘和触控。
- p1 不传过滤参数，覆盖 Q11–Q15 和性能采样，含布局、教学、动画时序、开场音乐、静音、降级和压力测试。采样数据需人工对照目标设备；自动音频断言不能证明真机听感。

## 失败与回退

1. 任一必要检查失败、证据缺失或提交不匹配均暂停合并、验收与发布。先看 summary.json 的 sha、source、steps 和首个失败日志，结合截图与 git diff 定位文件。环境中断未生成报告时保留 Actions 原始日志。
2. 用相同 SHA 的独立检出复现。按代码缺陷、锁文件或依赖问题、Node/Chrome/运行环境问题、不稳定测试分类。仅已证实的临时环境故障可直接重跑，注明证据及次数。时序不稳定要保留现场并修复同步或隔离。
3. 在 dev/m2 或 fix/<问题> 修复并补回归，提交后由新 SHA 重新触发。禁止删除用例、跳过断言、降低阈值或不断重试取绿。必要时在修复分支用 `git revert <问题提交>` 生成反向提交，走同一 PR 与完整验收。禁止强推或覆盖发布包。
4. 未解决问题记录 SHA、平台与版本、触发步骤、期望与实际、影响范围、原因或待证假设、日志和截图路径、负责人、下一步与复测结果。全部必要检查重新通过后才恢复验收。

## GitHub 分支保护待启用

本地 pre-push 拒绝所有指向 refs/heads/main 的更新或删除。其他克隆或服务端不受本地钩子控制。接入经确认的 GitHub 仓库后，由管理员核实默认分支及共同历史，先在 PR 上获得一次完整检查记录。

1. Settings → Rules → Rulesets → New branch ruleset，目标 main，启用 Active，旁路名单保持为空。
2. 勾选 Restrict deletions 和 Block force pushes。启用 Require a pull request before merging，至少 1 名独立审批人，推送新提交撤销旧批准，要求最新可审查推送获批。
3. 启用 Require status checks to pass，选择 GitHub Actions 的 **M2 full checks**，要求分支保持最新。不要以 M2 push checks 代替。保存后通过测试 PR 核实失败时不能合并、未经审批不能合并。参考 [GitHub 规则说明](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)。

## 正式验收门禁

- [ ] 在干净候选上执行完整 CI。核对 git rev-parse HEAD 与 summary.sha。PR 同时核对 source 为最新 PR head、base 为目标 SHA，保留合并候选 SHA。提交或基线变化必须重验。
- [ ] 所有必要步骤通过，95 个基线用例齐全且新增测试通过。核对 site 与 build.sha256，归档日志、截图与回归报告。检查未决缺陷和既有长行行号遮挡问题。
- [ ] 用同一构建真机验证键盘、触控、旋转、保存恢复、实际交互和性能。记录设备、系统、浏览器、SHA、测试人、日期和结论。
- [ ] **真机声音独立签字**。首次用户手势、延迟进入及继续游戏的开场仅一次，开关静音、切后台与返回、施法及失败提示、扬声器与耳机听感逐项记录。未取得真机记录保持待验。
- [ ] 远程必要检查、main 保护和人工审批已确认。所有阻断项闭环后由负责人决定是否验收。CI 无发布步骤。
