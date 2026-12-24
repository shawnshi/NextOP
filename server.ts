import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const INSTITUTION_NAME = 'Next 综合医院';
const ALLOWED_SPECIALTIES = new Set(['Primary Care', 'Cardiology', 'Orthopedics']);

interface IncomingSegment {
  speaker: string;
  text: string;
  timestamp: string;
}

interface IncomingRule {
  category: string;
  title: string;
  description: string;
  enabled: boolean;
}

interface IncomingPatient {
  name?: string;
  id?: string;
  gender?: string;
  age?: number;
  chiefComplaint?: string;
  allergies?: string[];
  activeProblems?: Array<{ name: string; diagnosedAt?: string }>;
  currentMeds?: Array<{ name: string; dose?: string; frequency?: string }>;
  careGaps?: string[];
  vitals?: {
    bp?: string;
    hr?: string;
    temp?: string;
    spo2?: string;
  };
}

let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('服务端未配置 GEMINI_API_KEY，请在 Settings > Secrets 面板中确认密钥配置。');
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

interface ModelAttempt {
  model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  thinkingLevel?: 'low';
  delayBeforeMs: number;
  timeoutMs?: number;
}

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const PRIMARY_COOLDOWN_MS = 90_000;
let primaryModelCooldownUntil = 0;

const CLINICAL_NOTE_MODEL_PLAN: readonly ModelAttempt[] = [
  { model: PRIMARY_MODEL, thinkingLevel: 'low', delayBeforeMs: 0, timeoutMs: 12_000 },
  { model: 'gemini-3.5-flash-lite', delayBeforeMs: 0 },
  { model: 'gemini-3.5-flash-lite', delayBeforeMs: 800 },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`503 ${label} request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  // Prevent unhandled rejection if the underlying request settles after timeout
  promise.catch(() => undefined);

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  });
}

function extractErrorDetails(error: unknown): { status: number | null; message: string } {
  let status: number | null = null;
  let message = 'Unknown upstream error';

  if (error && typeof error === 'object') {
    const rec = error as Record<string, unknown>;
    if (typeof rec.statusCode === 'number') {
      status = rec.statusCode;
    } else if (typeof rec.status === 'number') {
      status = rec.status;
    } else if (rec.data$ && typeof rec.data$ === 'object') {
      const dataRec = rec.data$ as Record<string, unknown>;
      const nestedErr = dataRec.error as Record<string, unknown> | undefined;
      if (nestedErr && typeof nestedErr.code === 'number') {
        status = nestedErr.code;
      }
      if (nestedErr && typeof nestedErr.message === 'string' && nestedErr.message.trim()) {
        message = nestedErr.message.trim();
      }
    }

    if (typeof rec.message === 'string' && rec.message.trim()) {
      message = rec.message.trim();
    }
  } else if (typeof error === 'string' && error.trim()) {
    message = error.trim();
  }

  if (status === null) {
    const codeMatch = message.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (codeMatch) {
      status = Number(codeMatch[1]);
    }
  }

  return { status, message: message.slice(0, 300) };
}

function isTransientUpstreamError(status: number | null, message: string): boolean {
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const lower = message.toLowerCase();
  return (
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily') ||
    lower.includes('try again later') ||
    lower.includes('timed out') ||
    lower.includes('deadline exceeded') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed')
  );
}

async function requestClinicalNoteWithFallback(
  ai: GoogleGenAI,
  prompt: string
): Promise<string | undefined> {
  let lastError: unknown = null;
  const now = Date.now();
  const plan =
    now < primaryModelCooldownUntil
      ? CLINICAL_NOTE_MODEL_PLAN.filter((step) => step.model !== PRIMARY_MODEL)
      : CLINICAL_NOTE_MODEL_PLAN;

  for (let i = 0; i < plan.length; i += 1) {
    const attempt = plan[i];
    if (attempt.delayBeforeMs > 0) {
      await sleep(attempt.delayBeforeMs);
    }

    try {
      const requestPromise = ai.interactions.create({
        model: attempt.model,
        input: prompt,
        store: false,
        ...(attempt.thinkingLevel
          ? { generation_config: { thinking_level: attempt.thinkingLevel } }
          : {}),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CLINICAL_NOTE_RESPONSE_SCHEMA,
        },
      });

      const interaction = attempt.timeoutMs
        ? await withTimeout(requestPromise, attempt.timeoutMs, attempt.model)
        : await requestPromise;

      const text = interaction.output_text;
      if (text && text.trim().length > 0) {
        return text;
      }

      lastError = new Error(`Model ${attempt.model} returned empty output_text`);
    } catch (error) {
      lastError = error;
      const { status, message } = extractErrorDetails(error);
      const isAuthError =
        status === 401 ||
        status === 403 ||
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED');

      if (isAuthError) {
        throw error;
      }

      const transient = isTransientUpstreamError(status, message);
      if (attempt.model === PRIMARY_MODEL && transient) {
        primaryModelCooldownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
      }

      const hasNextAttempt = i < plan.length - 1;
      if (!hasNextAttempt || (!transient && status !== 404)) {
        throw error;
      }

      const nextModel = plan[i + 1].model;
      console.warn(
        `[clinical-note] ${attempt.model} transient failure${status ? ` (${status})` : ''}; falling back to ${nextModel}.`
      );
    }
  }

  throw lastError ?? new Error('All Gemini clinical note attempts failed.');
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

const FHIR_CONCEPT_SCHEMA = {
  type: 'object',
  properties: {
    display: { type: 'string', description: '中文临床术语名称' },
    code: { type: 'string', description: '标准编码（如 ICD-10、RxNorm、LOINC）' },
    system: { type: 'string', description: '编码体系（如 ICD-10、RxNorm、LOINC）' },
  },
  required: ['display'],
};

const CLINICAL_NOTE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          statements: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                text: { type: 'string' },
                evidences: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      quote: { type: 'string' },
                    },
                    required: ['quote'],
                  },
                },
              },
              required: ['text', 'evidences'],
            },
          },
        },
        required: ['id', 'title', 'statements'],
      },
    },
    actionItems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['type', 'description'],
      },
    },
    patientSummary: { type: 'string' },
    structuredData: {
      type: 'object',
      properties: {
        diagnoses: { type: 'array', items: FHIR_CONCEPT_SCHEMA },
        medications: { type: 'array', items: FHIR_CONCEPT_SCHEMA },
        vitals: { type: 'array', items: FHIR_CONCEPT_SCHEMA },
      },
    },
    billing: {
      type: 'object',
      properties: {
        cptCode: { type: 'string' },
        level: { type: 'string' },
        reasoning: { type: 'string' },
      },
    },
    ddx: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          condition: { type: 'string' },
          reasoning: { type: 'string' },
          recommendedTests: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      },
    },
  },
  required: ['sections'],
};

function buildClinicalPrompt(
  segments: IncomingSegment[],
  patientContext: IncomingPatient | undefined,
  specialty: string,
  institutionRules: IncomingRule[]
): { prompt: string; deIdName: string; deIdId: string } {
  const deIdName = sanitizeText(patientContext?.name, 100) || 'Patient';
  const deIdId = sanitizeText(patientContext?.id, 60) || 'ID';

  let transcriptText = segments
    .map((s) => `[${s.timestamp}] ${s.speaker}: ${s.text}`)
    .join('\n');
  transcriptText = transcriptText.replaceAll(deIdName, '[PATIENT_NAME]');
  transcriptText = transcriptText.replaceAll(deIdId, '[PATIENT_ID]');

  const activeProblemsStr = Array.isArray(patientContext?.activeProblems)
    ? patientContext.activeProblems
        .slice(0, 20)
        .map((p) => `${sanitizeText(p.name, 80)}（${sanitizeText(p.diagnosedAt, 30)}确诊）`)
        .join('、')
    : '';

  const currentMedsStr = Array.isArray(patientContext?.currentMeds)
    ? patientContext.currentMeds
        .slice(0, 20)
        .map(
          (m) =>
            `${sanitizeText(m.name, 80)} ${sanitizeText(m.dose, 30)} ${sanitizeText(m.frequency, 30)}`
        )
        .join('、')
    : '';

  const allergiesStr = Array.isArray(patientContext?.allergies)
    ? patientContext.allergies.slice(0, 20).map((a) => sanitizeText(a, 50)).join('、')
    : '无';

  const careGapsStr = Array.isArray(patientContext?.careGaps)
    ? patientContext.careGaps.slice(0, 10).map((g) => sanitizeText(g, 120)).join('；')
    : '';

  const patientContextStr = patientContext
    ? `
    患者临床上下文：
    - 姓名：[PATIENT_NAME]
    - 性别/年龄：${sanitizeText(patientContext.gender, 10)} / ${Number(patientContext.age) || 0}岁
    - 主诉：${sanitizeText(patientContext.chiefComplaint, 200)}
    - 既往与活动性问题：${activeProblemsStr}
    - 当前规律用药：${currentMedsStr}
    - 药物及食物过敏史：${allergiesStr || '无'}
    - 近期体征：血压 ${sanitizeText(patientContext.vitals?.bp, 20)} mmHg，心率 ${sanitizeText(patientContext.vitals?.hr, 20)} bpm，体温 ${sanitizeText(patientContext.vitals?.temp, 20)} °C，血氧 ${sanitizeText(patientContext.vitals?.spo2, 20)}
    - 预防性健康缺口（逾期项）：${careGapsStr}

    要求：
    1. 结合患者既往史与当前用药撰写临床评估与诊疗计划，重点识别药物相关低血压风险。
    2. 必须在“诊疗计划 (Plan)”及 actionItems 中明确处理上述逾期的健康缺口（例如补查糖化血红蛋白、安排年度眼底检查）。
  `
    : '';

  let specialtyInstructions = '';
  if (specialty === 'Cardiology') {
    specialtyInstructions = `
    专科视角 — 心血管内科 (Cardiology)：
    - 重点分析心血管危险因素、血流动力学变化（体位性低血压 vs 心源性胸闷）、心绞痛/晕厥危险分层。
    - 客观检查 (O) 侧重心血管体格检查记录（颈静脉充盈、心音、杂音、外周水肿与脉搏、卧立位血压）。
    - 评估与计划 (A/P) 优先围绕心源性排查、指南导向药物治疗 (GDMT) 剂量调整与心脏检查（12 导联心电图、超声心动图/Holter 随访）。
    `;
  } else if (specialty === 'Orthopedics') {
    specialtyInstructions = `
    专科视角 — 骨科与运动医学 (Orthopedics)：
    - 重点鉴别胸壁肌肉骨骼疼痛与非肌骨系统原因，明确疼痛性质、诱因、布洛芬镇痛无效的临床意义及跌倒风险。
    - 客观检查 (O) 规范描述肌肉骨骼与神经血管状态（关节活动度 ROM、肌力分级、末梢血运及感觉、站立平衡评估）。
    - 评估与计划 (A/P) 明确是否需排除内科急症后再行保守观察与防跌倒指导。
    `;
  } else {
    specialtyInstructions = `
    专科视角 — 全科医学科 (Primary Care)：
    - 强调全人照护、多病共存（高血压 + 2 型糖尿病）综合评估、降压药物不良反应排查与预防性健康维护闭环。
    - 明确记录所有活动性慢病管理方案与随访节点。
    `;
  }

  const enabledRules = institutionRules.filter((r) => r.enabled).slice(0, 30);
  const formularyRules = enabledRules
    .filter((r) => r.category === 'formulary')
    .map((r) => `${r.title}：${r.description}`);
  const equipmentRules = enabledRules
    .filter((r) => r.category === 'equipment')
    .map((r) => `${r.title}：${r.description}`);
  const guidelineRules = enabledRules
    .filter((r) => r.category === 'guideline')
    .map((r) => `${r.title}：${r.description}`);

  const institutionRulesStr =
    enabledRules.length > 0
      ? `
    医疗机构个性化规则与红线约束（${INSTITUTION_NAME}）：
    - 院内药事目录限制：${formularyRules.length > 0 ? formularyRules.join('；') : '无'}
    - 设备运行与资源限制：${equipmentRules.length > 0 ? equipmentRules.join('；') : '无'}
    - 临床质控与阶梯诊疗规范：${guidelineRules.length > 0 ? guidelineRules.join('；') : '无'}

    强制要求：生成“诊疗计划”、actionItems 及 ddx 推荐检查时，必须 100% 遵守以上已启用的机构规则，严禁推荐受限设备或过敏/缺货药品，必要时注明采用院内推荐替代方案。
  `
      : '';

  const prompt = `
    你是一名顶级临床 AI 病历书记员，当前工作科室为：${specialty}。
    请根据下方医患问诊转录内容，生成一份专业、规范、精炼的中文结构化门诊病历 (SOAP 格式)。
    ${patientContextStr}
    ${specialtyInstructions}
    ${institutionRulesStr}

    核心要求 — “双向关联证据 (Linked Evidence)”：
    - 将每个 SOAP 章节拆分为清晰独立的临床陈述句（statements）。
    - 每一条基于对话产生的陈述句，必须在 evidences 数组中提供与原始转录逐字完全一致的连续中文子串 (quote)，以便前端在左侧对话原文中精准高亮定位。如果某句为医生基于既往 EMR 或临床推理补充，则 evidences 可为空数组。
    - 严格区分低血压 (Hypotension) 与高血压 (Hypertension)、已服用药物与当前建议用药。
    - 全程使用专业、自然、符合中国三甲医院规范的中文临床表述。章节标题请使用：
      1. id: "subjective", title: "主诉与现病史 (Subjective)"
      2. id: "objective", title: "客观数据与体征 (Objective)"
      3. id: "assessment", title: "临床评估 (Assessment)"
      4. id: "plan", title: "诊疗计划 (Plan)"

    同时提取以下临床结构化输出（全部使用中文）：
    1. actionItems：可执行的门诊医嘱与随访待办（必须包含健康缺口补齐项）。
    2. patientSummary：写给患者的温和、通俗、易懂的中文就诊总结与居家注意事项（直接称呼患者）。
    3. structuredData：用于 EMR 同步的 FHIR 风格离散数据（diagnoses 附 ICD-10 编码、medications 附 RxNorm 编码、vitals 附 LOINC 编码）。
    4. billing：基于本次医疗决策复杂度 (MDM) 推荐 E&M CPT 计费编码（如 99214）、复杂度等级及中文依据。
    5. ddx：鉴别诊断列表（2-4 项），每项包含中文疾病名、临床推理依据及遵守机构规则的推荐检查项目列表。

    问诊转录原文：
    ${transcriptText}
  `;

  return { prompt, deIdName, deIdId };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/clinical-note', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        transcriptSegments?: unknown;
        patientContext?: IncomingPatient;
        specialty?: unknown;
        institutionRules?: unknown;
      };

      if (!Array.isArray(body?.transcriptSegments) || body.transcriptSegments.length === 0) {
        return res.status(400).json({ error: '请提供有效的问诊转录对话内容。' });
      }

      const sanitizedSegments: IncomingSegment[] = body.transcriptSegments
        .slice(0, 200)
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s) => ({
          speaker: sanitizeText(s.speaker, 30) || 'Speaker',
          text: sanitizeText(s.text, 1000),
          timestamp: sanitizeText(s.timestamp, 20) || '00:00:00',
        }))
        .filter((s) => s.text.length > 0);

      if (sanitizedSegments.length === 0) {
        return res.status(400).json({ error: '转录对话文本为空，无法生成病历。' });
      }

      const specialty =
        typeof body.specialty === 'string' && ALLOWED_SPECIALTIES.has(body.specialty)
          ? body.specialty
          : 'Primary Care';

      const sanitizedRules: IncomingRule[] = Array.isArray(body.institutionRules)
        ? body.institutionRules
            .slice(0, 50)
            .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
            .map((r) => ({
              category: sanitizeText(r.category, 30),
              title: sanitizeText(r.title, 120),
              description: sanitizeText(r.description, 500),
              enabled: Boolean(r.enabled),
            }))
        : [];

      const { prompt, deIdName, deIdId } = buildClinicalPrompt(
        sanitizedSegments,
        body.patientContext,
        specialty,
        sanitizedRules
      );

      const ai = getAiClient();
      const rawText = await requestClinicalNoteWithFallback(ai, prompt);
      if (!rawText) {
        return res.status(502).json({ error: 'AI 服务返回为空，请稍后重试。' });
      }

      let cleanText = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      cleanText = cleanText.replaceAll('[PATIENT_NAME]', deIdName);
      cleanText = cleanText.replaceAll('[PATIENT_ID]', deIdId);

      const data = JSON.parse(cleanText) as { sections?: unknown };
      if (!data.sections || !Array.isArray(data.sections)) {
        return res.status(502).json({ error: 'AI 响应结构不完整，请尝试重新生成。' });
      }

      return res.json(data);
    } catch (error) {
      const { status, message } = extractErrorDetails(error);
      console.warn(
        `[clinical-note] Upstream error${status ? ` (${status})` : ''}: ${message}`
      );

      if (
        status === 401 ||
        status === 403 ||
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED')
      ) {
        return res
          .status(403)
          .json({ error: 'AI 服务认证失败，请检查服务端 GEMINI_API_KEY 密钥配置。' });
      }

      if (
        status === 429 ||
        message.includes('RESOURCE_EXHAUSTED') ||
        message.includes('quota')
      ) {
        return res
          .status(429)
          .json({ error: 'AI 服务调用频次已达上限，请稍后再点击“重新生成病历”。' });
      }

      if (isTransientUpstreamError(status, message)) {
        return res.status(503).json({
          error: 'AI 模型服务当前处于高负载高峰期，请等待几秒后点击“重新生成病历”重试。',
        });
      }

      return res.status(500).json({
        error: '生成临床病历时发生服务异常，请稍后重试。',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Next OP Workstation server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
