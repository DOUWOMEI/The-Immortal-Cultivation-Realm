# 仙途 · 核心制作团队编制（Team Charter）

本项目以「专家分工 + 铁律驱动」组织。每位负责人对其领域的交付与验收负责。

| 角色 | 负责范围 | 关键交付 | 对应代码/文件 |
|---|---|---|---|
| 制作人 / 总监 (Executive Producer) | 范围、里程碑、四阶段路线图 | 阶段验收、取舍决策 | 本文件、README |
| 首席系统设计 (Lead Systems Designer) | 境界战力、灵根、金手指、业力、经济数值 | 数值表与公式 | `js/data.js` |
| 首席战斗程序 (Combat Lead) | 伤害公式、五行克制、技能、怪物 AI | 战斗手感、平衡 | `js/world.js`, `js/engine.js` |
| 世界与关卡设计 (Level Designer) | 10 场景布局、传送、怪物分布 | 场景体验、节奏 | `js/data.js` (SCENES) |
| 任务与叙事设计 (Narrative / Quest) | 七幕主线、宗门任务、NPC 对话 | 剧情与任务流 | `js/data.js` (QUESTS, NPCS) |
| 引擎/架构工程 (Engine Architect) | 事件总线、存档、状态管理 | Bus 通道、存档结构 | `js/engine.js` |
| UI/UX 工程师 | HUD、面板、对话、渡劫演出 | 可读性与操作流 | `js/ui.js`, `css/style.css` |
| 技术美术 / 视觉 (Tech Art) | 色阶、特效、演出节奏 | 品质色、粒子、天劫闪白 | `css/style.css`, `js/world.js` |
| 音频设计 (Audio) | 程序化音效（当前）→ 正式配乐 | 战斗/升级/失败音效 | `js/ui.js` (sfx) |
| QA / 测试 | 功能回归、数值回归、存档兼容 | 测试清单 | `docs/QA.md`（后续） |
| 本地化 (Localization) | 简体中文优先，字符串集中 | 文案无硬编码英文 | 全部玩家可见文本为简体中文 |
| 资产管线 (Asset Pipeline) | 外部素材归档、来源说明、中文命名 | 来源说明/CREDITS | `docs/ARCHIVE_UE5.md` |

## 铁律（来自开发档案）
1. 无穿模：所有可见实体必须有真实碰撞（当前：圆形/矩形碰撞）。
2. 可见即有碰撞：装饰物与 NPC/怪物均参与碰撞计算。
3. 玩家可见文本全部为简体中文；代码标识符为英文。
4. 外部素材按中文命名归档，并记录来源（`来源说明.md` / `CREDITS.md`）。

## 当前版本定位
- 当前交付为「可玩原型」：浏览器 HTML5 + Canvas，单机离线，数值与剧情取自完整 UE5 开发档案。
- 完整 3A 版本需在 Unreal Engine 5.9 中实现（C++20 + Blueprint、Lumen/Nanite、World Partition、PCG、Chaos 物理）。
  参见 `docs/ARCHIVE_UE5.md` 的第 0 部分（UE5 基线）与路线图。
