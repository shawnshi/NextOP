# Next OP Workstation: 环境感知临床副驾驶 (Ambient Clinical Copilot)

![React](https://img.shields.io/badge/React-18.x-blue?style=flat-square&logo=react)
![Vite](https://img.shields.io/badge/Vite-5.x-646CFF?style=flat-square&logo=vite)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.x-38B2AC?style=flat-square&logo=tailwind-css)
![Google Gemini](https://img.shields.io/badge/AI-Google_Gemini_3.1-orange?style=flat-square)

Next 门诊工作站 (Next OP Workstation) 是一款专为门诊场景设计的下一代 AI 驱动电子病历 (EMR) 界面。它超越了传统的“AI 书记员”，作为**真正的临床副驾驶 (True Clinical Copilot)**，深度集成了环境语音转录、自动生成 SOAP 病历、实时临床决策支持 (CDS) 以及机构规则执行等功能。

## ✨ 核心特性 (Core Features)

### 1. 环境临床智能与自动书写 (Ambient Clinical Intelligence & Auto-Scribing)
*   **实时转录模拟**：精准捕捉医患对话（支持语码转换/中英文夹杂和复杂医学术语）。
*   **自动生成 SOAP 病历**：由 Google Gemini 驱动，将杂乱的转录内容智能综合成结构化的临床病历。
*   **证据溯源 (Linked Evidence)**：AI 生成的每一个临床声明都严格链接到源转录文本中的确切引用，彻底消除大模型“幻觉”风险，建立医生信任。

### 2. 高级临床副驾驶 (Advanced Clinical Copilot)
*   **智能 E&M 计费编码**：分析医疗决策 (MDM) 复杂度，自动推荐 CPT 计费代码（如 99214）并提供详细的评级推理，有效防止医院隐性收入流失。
*   **鉴别诊断 (DDx)**：基于患者的主诉和症状自动生成 DDx 列表，提供推理依据并推荐下一步的检查/检验方案。
*   **专科化 AI 适配**：根据选择的专科（全科、心内科、骨科），动态调整 AI 的关注点、专业术语和病历格式。

### 3. 价值导向医疗与健康缺口 (Value-Based Care & Care Gaps)
*   **主动健康管理**：在患者顶部信息栏醒目提示逾期的预防性医疗项目（如：糖化血红蛋白、糖尿病眼底筛查）。
*   **AI 自动闭环**：通过底层 Prompt 强指令，LLM 会在病历的“计划 (Plan)”部分自动处理这些健康缺口，并生成相应的待办医嘱 (Action Items)，无需医生额外点击即可确保医疗合规性。

### 4. 混合机构规则引擎 (Hybrid Institutional Rules Engine)
完美弥合大模型“通用世界知识”与医院“本地合规限制”之间的鸿沟：
*   **生成阶段 (RAG 注入)**：将机构限制（例如“本院 MRI 停机维护”、“首选降压药为赖诺普利”）动态注入 Gemini 提示词中。AI 在推荐治疗方案或 DDx 检查时原生遵守本院规则。
*   **执行阶段 (确定性拦截器)**：在快捷开单 (Quick Order) 弹窗中内置硬拦截规则引擎，防止医生签署不合规的医嘱（例如，在阶梯治疗要求先做 CT 时，硬拦截开具 MRI 的操作）。

## 🚀 快速开始

### 前置要求
*   Node.js (v18 或更高版本)
*   Google Gemini API Key

### 安装与运行

1. 克隆仓库并安装依赖：
   \`\`\`bash
   npm install
   \`\`\`

2. 在根目录创建一个 \`.env\` 文件，并添加您的 Gemini API 密钥：
   \`\`\`env
   GEMINI_API_KEY=your_api_key_here
   \`\`\`

3. 启动开发服务器：
   \`\`\`bash
   npm run dev
   \`\`\`

## 📂 项目结构

\`\`\`text
src/
├── components/
│   ├── MetricCard.tsx        # 质量指标展示卡片
│   ├── NotePanel.tsx         # AI 生成的 SOAP 病历与临床洞察 (Insights) UI
│   ├── PatientEMRModal.tsx   # 传统 EMR 视图模拟
│   ├── QuickOrderModal.tsx   # 带有规则引擎拦截器的 CPOE 快捷开单界面
│   └── TranscriptPanel.tsx   # 带有证据溯源高亮功能的实时转录面板
├── hooks/
│   └── useTranscriptSimulation.ts # 模拟环境监听与 CDS 触发逻辑
├── services/
│   └── geminiService.ts      # 核心 AI 逻辑、提示词工程 (Prompt Engineering) 与 RAG 注入
├── App.tsx                   # 主应用布局与状态管理
├── constants.ts              # 模拟患者数据、剧本与机构规则配置
└── types.ts                  # TypeScript 接口定义
\`\`\`

## 🧠 架构亮点

*   **模型选择**：使用 `gemini-3-flash-preview` 实现极速、结构化的 JSON 生成。
*   **提示词工程 (Prompt Engineering)**：采用严格的 JSON Schema (`responseSchema`) 保证输出 100% 结构化数据（如 FHIR 概念、计费代码、DDx）。
*   **脱敏流水线 (De-identification)**：在将数据发送给 LLM 之前进行轻量级 PHI 掩码（姓名/ID 替换），并在解析响应时重新识别 (Re-identification)，保障数据隐私。

## 🛡️ 免责声明
本项目仅供演示和开发参考使用。未经适当的 HIPAA 合规性审查、安全审计和监管批准，**严禁**在真实的临床环境中使用。
