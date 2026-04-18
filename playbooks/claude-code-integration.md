# Claude Code 接入说明

## 为什么先接 Claude Code

因为它是这套体系里最适合先接入的**本地执行手**：
- 本地项目修改最直接
- 不依赖云端网络
- 最容易先把“任务分发 → 执行 → 回传 → 审核”这条链跑通

## 接入目标

让 Claude Code 在这套体系中的角色固定为：
- **输入**：接收 Hub 派发的 implementation-task
- **执行**：在指定项目目录内完成代码工作
- **输出**：按统一结果结构回传 Hub

## 现在系统里已经准备好的文件

- Claude Code 适配器配置：`hub\\adapters\\claude-code.json`
- Claude Code 适配器样例：`hub\\adapters\\claude-code.example.json`
- Claude Code 输入样例：`hub\\runtime\\claude-code-task.sample.json`
- Claude Code 输出样例：`hub\\runtime\\claude-code-result.sample.json`
- 主配置入口：`hub\\config.active.json`
- 配置样例：`hub\\config.example.json`

## 最短接入步骤

1. **确认本地 Claude Code 启动命令**
   - 你的本机命令已确认是 `claude`
   - 如果将来命令变化，只改 `hub\\config.active.json` 和适配器文件中的 `command`

2. **确认项目工作目录**
   - 把 Claude Code 真正要工作的项目目录填进：
     - `hub\\config.example.json`
     - `hub\\runtime\\claude-code-task.sample.json` 的 `workingDirectory`

3. **用 Hub 信封派任务**
   - 任务必须带：
     - 目标
     - 验收标准
     - 限制条件
     - 参考资料

4. **让 Claude Code 回传结构化结果**
   - 最少回传：
     - `summary`
     - `changedAssets`
     - `openRisks`
     - `needsApproval`
     - `nextSuggestedStage`

5. **Hub 接管后续动作**
   - 更新看板状态
   - 写入审计日志
   - 推进到验证阶段
   - 如需人类拍板，写入审批队列

## 你现在应该怎么做

如果你要正式跑 Claude Code，当前只差最后一个现实信息：

- **第一个真实任务要在哪个项目目录执行**

现在命令已经确定，这套骨架已经进入“可用待试跑”状态。

## 推荐顺序

1. 先用一个非常小的真实项目任务试跑
2. 让 Claude Code 回传结构化结果
3. 由 Copilot CLI 做审查和推进
4. 跑通后再接 OpenClaw 和 Hermes
