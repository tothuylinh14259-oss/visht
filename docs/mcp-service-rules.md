# MCP 服务调用规则（Phase 1）

本文件定义了在本项目中使用 MCP（Model Context Protocol）相关服务时的统一规则和约束。该规则作为 AICilization 在 Godot 复刻项目的第一阶段交付内容，用于规范智能体/自动化脚本在本地与外部服务之间的交互方式，确保可控、可追溯与高效。

---

## 核心策略

- 审慎单选：优先离线工具，确需外呼时每轮最多 1 个 MCP 服务
- 序贯调用：多服务需求时必须串行，明确说明每步理由和产出预期
- 最小范围：精确限定查询参数，避免过度抓取和噪声
- 可追溯性：答复末尾统一附加"工具调用简报"

## 服务选择优先级

### 1. Serena（本地代码分析+编辑优先）

工具能力：
- 符号操作: find_symbol, find_referencing_symbols, get_symbols_overview, replace_symbol_body, insert_after_symbol, insert_before_symbol
- 文件操作: read_file, create_text_file, list_dir, find_file
- 代码搜索: search_for_pattern (支持正则+glob+上下文控制)
- 文本编辑: replace_regex (正则替换，支持 allow_multiple_occurrences)
- Shell 执行: execute_shell_command (仅限非交互式命令)
- 项目管理: activate_project, switch_modes, get_current_config
- 记忆系统: write_memory, read_memory, list_memories, delete_memory
- 引导规划: check_onboarding_performed, onboarding, think_about_* 系列

触发场景：代码检索、架构分析、跨文件引用、项目理解、代码编辑、重构、文档生成、项目知识管理

调用策略：
- 理解阶段: get_symbols_overview → 快速了解文件结构与顶层符号
- 定位阶段: find_symbol (支持 name_path 模式/substring_matching/include_kinds) → 精确定位符号
- 分析阶段: find_referencing_symbols → 分析依赖关系与调用链
- 搜索阶段: search_for_pattern (限定 paths_include_glob/restrict_search_to_code_files) → 复杂模式搜索
- 编辑阶段:
  - 优先使用符号级操作 (replace_symbol_body/insert_*_symbol)
  - 复杂替换使用 replace_regex (明确 allow_multiple_occurrences)
  - 新增文件使用 create_text_file
- 项目管理:
  - 首次使用检查 check_onboarding_performed
  - 多项目切换使用 activate_project
  - 关键知识写入 write_memory (便于跨会话复用)
- 思考节点:
  - 搜索后调用 think_about_collected_information
  - 编辑前调用 think_about_task_adherence
  - 任务末尾调用 think_about_whether_you_are_done
- 范围控制:
  - 始终限制 relative_path 到相关目录
  - 使用 paths_include_glob/paths_exclude_glob 精准过滤
  - 避免全项目无过滤扫描

### 2. Context7（官方文档查询）

流程：resolve-library-id → get-library-docs

触发场景：框架 API、配置文档、版本差异、迁移指南

限制参数：tokens≤5000, topic 指定聚焦范围

### 3. Sequential Thinking（复杂规划）

触发场景：多步骤任务分解、架构设计、问题诊断流程

输出要求：生成 6 到 10 步可执行计划，不暴露推理过程

参数控制：total_thoughts≤10，每步一句话描述

### 4. DuckDuckGo（外部信息）

触发场景：最新信息、官方公告、breaking changes

查询优化：≤12 关键词 + 限定词（site:, after:, filetype:）

结果控制：≤35 条，优先官方域名，过滤内容农场

### 5. Playwright（浏览器自动化）

触发场景：网页截图、表单测试、SPA 交互验证

安全限制：仅开发测试用途

---

## 错误处理和降级

### 失败策略

- 429 限流：退避 20s，降低参数范围
- 5xx/超时：单次重试，退避 2s
- 无结果：缩小范围或请求澄清

### 降级链路

1. Context7 → DuckDuckGo(site:官方域名)
2. DuckDuckGo → 请求用户提供线索
3. Serena → 使用 Claude Code 本地工具
4. 最终降级 → 保守离线答案 + 标注不确定性

---

## 实际调用约束

### 禁用场景

- 网络受限且未明确授权
- 查询包含敏感代码/密钥
- 本地工具可充分完成任务

### 并发控制

- 严格串行：禁止同轮并发调用多个 MCP 服务
- 意图分解：多服务需求时拆分为多轮对话
- 明确预期：每次调用前说明预期产出和后续步骤

---

## 工具调用简报格式

【MCP调用简报】
服务: <serena|context7|sequential-thinking|ddg-search|playwright>
触发: <具体原因>
参数: <关键参数摘要>
结果: <命中数/主要来源>
状态: <成功|重试|降级>

---

## 典型调用模式

### 代码分析模式

1. serena.get_symbols_overview → 了解文件结构
2. serena.find_symbol → 定位具体实现
3. serena.find_referencing_symbols → 分析调用关系

### 文档查询模式

1. context7.resolve-library-id → 确定库标识
2. context7.get-library-docs → 获取相关文档段落

### 规划执行模式

1. sequential-thinking → 生成执行计划
2. serena 工具链 → 逐步实施代码修改
3. 验证测试 → 确保修改正确性
