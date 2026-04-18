# ClC Dashboard Handoff

## 当前目标

继续完善本地 ADDH 驾驶舱，使其更接近 `milk-ADDH` 的核心能力定义，但**不要大改架构**。本地 Dashboard 仍是主控制面。

## 已完成内容

### 之前已完成

- 本地 dashboard 已作为主控制面运行
- 已有 mailbox、approvals、cockpit action、passport demo 等基础链路
- 已有 `vsc` 收件人、passport demo 入口、打开 VS Code 查看通关文牒按钮
- 已有 mailbox 自动签收 watcher

### ClC 最近一轮已完成

1. **里程碑进度可视化**
   - 自动识别第一个未完成里程碑为“当前进行中”
   - 已完成里程碑显示 100% 进度
   - 当前里程碑有更明显的高亮和进度条

2. **流水线当前阶段高亮**
   - 第一个非终止阶段自动标为“当前阶段”
   - 当前阶段卡片有更强的高亮样式

3. **审批状态回写可见性**
   - 批准/驳回后原位更新状态，无需刷新
   - 待审批数字会同步更新

4. **操作反馈 Toast**
   - 成功/失败动作有短提示弹层

5. **里程碑连接线**
   - 视觉上更像一条连续流水线

## 关键文件

- `dashboard/index.html`
  - 主页面结构
  - 各 panel 容器、按钮入口

- `dashboard/app.js`
  - 驾驶舱前端交互主逻辑
  - 里程碑、审批、mailbox、workflow、session drawer、toast 等都在这里

- `dashboard/styles.css`
  - 当前 cockpit 的主要视觉样式
  - 里程碑高亮、workflow 高亮、toast、mailbox 面板样式都在这里

- `dashboard/server.js`
  - 本地 dashboard API
  - mailbox、approval、passport demo、VS Code 打开动作、watcher 启动都在这里

- `hub/runtime/poll-mailbox.ps1`
  - mailbox 轮询与自动签收

- `hub/runtime/run-passport-demo.ps1`
  - 多 Agent 通关文牒演示

- `C:\Users\Milk\.claude\skills\milk-ADDH`
  - ADDH 目标能力和方法论参考

## 当前已知缺口 / 下一步优先级

按优先级继续：

1. **让 dashboard 更像完整 cockpit，而不是功能拼盘**
   - 检查各模块之间的视觉统一性和信息层级
   - 重点看 banner、ticker、workflow、approvals、milestones 之间是否连贯

2. **增强“当前状态感”**
   - 哪个任务正在推进
   - 哪个 Agent 当前是活跃责任人
   - 哪个审批最需要用户现在看

3. **增强按钮交互和对话交互的一致性**
   - 避免某些动作有即时反馈，某些没有
   - session drawer / quick action / toast 三者要更顺滑

4. **增强状态回写可见性**
   - 用户应更容易看到“动作已生效、状态已变化、接下来该看哪里”

5. **补足 ADDH 核心能力的最后 5% 左右**
   - 不是加新系统，而是补齐现有面板的连贯度、可感知度、交互闭环

## 不要重复做的事 / 约束条件

- **不要**切回云端 dashboard 作为主控制面
- **不要**大改整体架构
- **不要**为了“完整”而引入一堆新系统
- **不要**研究外部仓库
- **不要**碰密钥管理、凭据分发这类敏感中枢设计
- 只有遇到**必须由人决定**的事项才停下

## 新 ClC 会话最小启动词

```text
请先阅读 `C:\Users\Milk\ai-dev-hq\CLC_DASHBOARD_HANDOFF.md`，然后直接接手继续完善本地 ADDH 驾驶舱。

约束：
1. 本地 dashboard 仍是主控制面
2. 不大改架构，只补高价值缺口
3. 优先补 cockpit 的连贯性、当前状态感、交互闭环、状态回写可见性
4. 不研究外部仓库，不写泛泛计划
5. 只有遇到必须由人决定的事项才停下

读完后直接开始检查并实施。
```
