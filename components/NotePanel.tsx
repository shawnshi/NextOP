import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  NoteData,
  NoteSection,
  Specialty,
  PatientProfile,
  InstitutionalRuleItem,
} from '../types';
import { SPECIALTY_META } from '../constants';
import {
  Check,
  RefreshCw,
  Star,
  Copy,
  Edit3,
  Save,
  FileText,
  User,
  Database,
  Lightbulb,
  AlertCircle,
  Link2,
  Send,
  ArrowUpRight,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Plus,
  AlertTriangle,
  ArrowRight,
  Mic,
  ClipboardCheck,
} from 'lucide-react';

const AutoResizeTextarea: React.FC<{
  value: string;
  onChange: (v: string) => void;
}> = ({ value, onChange }) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.style.height = 'auto';
      ref.current.style.height = `${ref.current.scrollHeight}px`;
    }
  }, [value]);

  return (
    <textarea
      ref={ref}
      className="w-full text-[14px] leading-relaxed p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 outline-none resize-none mb-2 transition-all"
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
};

interface NotePanelProps {
  patient: PatientProfile;
  noteData: NoteData | null;
  isLoading: boolean;
  errorMessage: string | null;
  specialty: Specialty;
  generatedSpecialty: Specialty | null;
  institutionRules: InstitutionalRuleItem[];
  signedOrderIds: Set<string>;
  unresolvedHighRiskCount: number;
  pinnedStatementKey: string | null;
  onHoverEvidence: (quotes: string[]) => void;
  onLeaveEvidence: () => void;
  onPinStatement: (key: string | null, quotes: string[]) => void;
  onRegenerate: (overrideSpecialty?: Specialty) => void;
  onDiscard: () => void;
  onSignNote: () => void;
  isNoteSigned: boolean;
  signedAt: string | null;
  hasNextPatient: boolean;
  onNextPatient: () => void;
  onSendActionItemsToOrders: (descriptions: string[]) => void;
  onQuickOrderFromText: (label: string) => void;
  onNotify: (message: string) => void;
  onLoadDemo: () => void;
  onStartRecording: () => void;
}

const ACTION_TYPE_LABEL: Record<string, string> = {
  medication: '用药调整',
  lab: '检验项目',
  imaging: '影像检查',
  followup: '随访计划',
  other: '临床待办',
};

const SOAP_LETTER: Record<string, string> = {
  subjective: 'S',
  objective: 'O',
  assessment: 'A',
  plan: 'P',
};

const matchOrderIdForStatus = (raw: string): string | null => {
  const text = raw.toLowerCase();
  if (text.includes('心电图') || text.includes('ecg')) return 'ord-ecg';
  if (text.includes('肌钙蛋白') || text.includes('ctni')) return 'ord-troponin';
  if (text.includes('超声心动图') || text.includes('心脏超声') || text.includes('tte')) return 'ord-echo';
  if (text.includes('直立') || text.includes('卧立位')) return 'ord-ortho-bp';
  if (text.includes('糖化') || text.includes('hba1c')) return 'ord-hba1c';
  if (text.includes('血脂') || text.includes('ldl')) return 'ord-lipid';
  if (text.includes('眼底') || text.includes('眼科')) return 'ord-fundus';
  if (text.includes('血常规') || text.includes('cbc')) return 'ord-cbc';
  if (text.includes('代谢') || text.includes('电解质') || text.includes('cmp')) return 'ord-cmp';
  if (text.includes('右膝') && (text.includes('x线') || text.includes('x 线') || text.includes('平片'))) return 'ord-knee-xray';
  if (text.includes('ct')) return 'ord-ct-head';
  if (text.includes('赖诺普利')) return 'ord-lisinopril';
  if (text.includes('氯吡格雷')) return 'ord-clopidogrel';
  if (text.includes('硝酸甘油')) return 'ord-nitro';
  if (text.includes('塞来昔布')) return 'ord-celecoxib';
  if (text.includes('支具') || text.includes('制动')) return 'ord-brace';
  return null;
};

const NotePanel: React.FC<NotePanelProps> = ({
  patient,
  noteData,
  isLoading,
  errorMessage,
  specialty,
  generatedSpecialty,
  institutionRules,
  signedOrderIds,
  unresolvedHighRiskCount,
  pinnedStatementKey,
  onHoverEvidence,
  onLeaveEvidence,
  onPinStatement,
  onRegenerate,
  onDiscard,
  onSignNote,
  isNoteSigned,
  signedAt,
  hasNextPatient,
  onNextPatient,
  onSendActionItemsToOrders,
  onQuickOrderFromText,
  onNotify,
  onLoadDemo,
  onStartRecording,
}) => {
  const [rating, setRating] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editableNoteData, setEditableNoteData] = useState<NoteData | null>(null);
  const [activeTab, setActiveTab] = useState<'note' | 'structured' | 'insights' | 'patient'>('note');
  const [checkedActions, setCheckedActions] = useState<Record<number, boolean>>({});
  const [emrSynced, setEmrSynced] = useState(false);
  const [portalSent, setPortalSent] = useState(false);

  const statementRefs = useRef<Record<string, HTMLSpanElement | null>>({});

  const enabledRules = useMemo(
    () => institutionRules.filter((r) => r.enabled),
    [institutionRules]
  );

  useEffect(() => {
    if (noteData) {
      setEditableNoteData(JSON.parse(JSON.stringify(noteData)));
      const initialChecked: Record<number, boolean> = {};
      (noteData.actionItems || []).forEach((_, idx) => {
        initialChecked[idx] = true;
      });
      setCheckedActions(initialChecked);
      setEmrSynced(false);
      setPortalSent(false);
      setIsEditing(false);
    } else {
      setEditableNoteData(null);
      setRating(0);
    }
  }, [noteData, patient.id]);

  // Bi-directional scroll when a transcript utterance selects a statement in the SOAP note
  useEffect(() => {
    if (!pinnedStatementKey) return;
    if (activeTab !== 'note') {
      setActiveTab('note');
    }
    const timer = window.setTimeout(() => {
      const el = statementRefs.current[pinnedStatementKey];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [pinnedStatementKey, activeTab]);

  const selectedActionDescriptions = useMemo(() => {
    if (!editableNoteData?.actionItems) return [];
    return editableNoteData.actionItems
      .filter((_, idx) => checkedActions[idx])
      .map((item) => item.description);
  }, [editableNoteData, checkedActions]);

  const structuredRows = useMemo(() => {
    if (!editableNoteData?.structuredData) return [];
    const sd = editableNoteData.structuredData;
    return [
      ...(sd.diagnoses || []).map((item) => ({ ...item, group: '临床诊断' })),
      ...(sd.medications || []).map((item) => ({ ...item, group: '药物医嘱' })),
      ...(sd.vitals || []).map((item) => ({ ...item, group: '生命体征' })),
    ];
  }, [editableNoteData]);

  const evidenceCoverage = useMemo(() => {
    if (!editableNoteData?.sections) return null;
    let total = 0;
    let linked = 0;
    editableNoteData.sections.forEach((s) => {
      (s.statements || []).forEach((st) => {
        total += 1;
        if (st.evidences && st.evidences.length > 0) linked += 1;
      });
    });
    return { total, linked };
  }, [editableNoteData]);

  const handleCopy = () => {
    if (!editableNoteData) return;
    const text =
      activeTab === 'patient' && editableNoteData.patientSummary
        ? editableNoteData.patientSummary
        : editableNoteData.sections
            .map(
              (s) =>
                `【${s.title}】\n${
                  s.statements?.map((stmt) => stmt.text).join('') || s.content || ''
                }`
            )
            .join('\n\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    onNotify(activeTab === 'patient' ? '已复制患者宣教总结' : '已复制三甲标准格式 SOAP 病历');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleStatementChange = (sectionIdx: number, stmtIdx: number, newText: string) => {
    if (!editableNoteData) return;
    const next = { ...editableNoteData, sections: [...editableNoteData.sections] };
    const sectionCopy = {
      ...next.sections[sectionIdx],
      statements: [...(next.sections[sectionIdx].statements || [])],
    };
    sectionCopy.statements[stmtIdx] = {
      ...sectionCopy.statements[stmtIdx],
      text: newText,
    };
    next.sections[sectionIdx] = sectionCopy;
    setEditableNoteData(next);
  };

  const renderInteractiveContent = (section: NoteSection, sectionIdx: number) => {
    if (!section.statements || section.statements.length === 0) {
      return (
        <p className="text-[14px] text-slate-700 leading-[1.75]">
          {section.content || '暂无内容。'}
        </p>
      );
    }

    if (isEditing) {
      return (
        <div className="space-y-1">
          {section.statements.map((stmt, idx) => (
            <AutoResizeTextarea
              key={idx}
              value={stmt.text}
              onChange={(val) => handleStatementChange(sectionIdx, idx, val)}
            />
          ))}
        </div>
      );
    }

    return (
      <div className="text-[14px] text-slate-700 leading-[1.8]">
        {section.statements.map((stmt, idx) => {
          const stmtKey = `${section.id}-${idx}`;
          const quotes = stmt.evidences?.map((e) => e.quote).filter(Boolean) || [];
          const hasEvidence = quotes.length > 0;
          const isPinned = pinnedStatementKey === stmtKey;

          return (
            <React.Fragment key={stmtKey}>
              <span
                ref={(el) => {
                  statementRefs.current[stmtKey] = el;
                }}
                role={hasEvidence ? 'button' : undefined}
                tabIndex={hasEvidence ? 0 : undefined}
                onMouseEnter={() => hasEvidence && onHoverEvidence(quotes)}
                onMouseLeave={onLeaveEvidence}
                onClick={() => {
                  if (!hasEvidence) return;
                  onPinStatement(isPinned ? null : stmtKey, isPinned ? [] : quotes);
                }}
                onKeyDown={(e) => {
                  if (hasEvidence && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onPinStatement(isPinned ? null : stmtKey, isPinned ? [] : quotes);
                  }
                }}
                className={`inline rounded px-0.5 transition-colors duration-150 ${
                  hasEvidence
                    ? isPinned
                      ? 'bg-amber-100 text-slate-900 underline decoration-amber-500 decoration-2 underline-offset-4 cursor-pointer'
                      : 'hover:bg-teal-50/90 hover:text-slate-900 cursor-pointer underline decoration-slate-300/80 decoration-dotted underline-offset-4 hover:decoration-teal-600'
                    : ''
                }`}
                title={hasEvidence ? '悬停定位左侧对话 · 点击锁定证据' : undefined}
              >
                {stmt.text}
                {hasEvidence && (
                  <Link2
                    size={11}
                    className={`inline-block ml-1 -mt-0.5 ${
                      isPinned ? 'text-amber-700' : 'text-teal-600/70'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </span>{' '}
              {isPinned && hasEvidence && (
                <span className="block my-2 px-3 py-2 rounded-lg bg-amber-50/85 border border-amber-200/80 text-xs text-slate-700 animate-surface-enter">
                  <span className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-900 mb-1">
                    <span>溯源对话原文（已在左侧高亮定位）</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPinStatement(null, []);
                      }}
                      className="text-amber-800 hover:underline font-medium"
                    >
                      取消锁定
                    </button>
                  </span>
                  <span className="block text-slate-700 leading-relaxed">
                    “{quotes.join('” / “')}”
                  </span>
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  if (isLoading) {
    return (
      <section className="flex flex-col h-full min-h-0 bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-teal-700 animate-pulse" />
            <h2 className="text-sm font-semibold text-slate-900">正在生成专科临床病历</h2>
          </div>
          <span className="text-xs text-slate-500">
            {SPECIALTY_META[specialty].shortLabel}模板 · {enabledRules.length} 条院内规则生效
          </span>
        </div>
        <div className="flex-1 p-6 space-y-6 overflow-hidden">
          {['主诉与现病史 (S)', '客观数据与体征 (O)', '临床评估 (A)', '诊疗计划 (P)'].map(
            (title, i) => (
              <div key={title} className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-400">{title}</div>
                <div className="space-y-2 animate-pulse">
                  <div className="h-3.5 bg-slate-100 rounded w-full" />
                  <div className="h-3.5 bg-slate-100 rounded w-11/12" />
                  {i % 2 === 0 && <div className="h-3.5 bg-slate-100 rounded w-4/5" />}
                </div>
              </div>
            )
          )}
        </div>
      </section>
    );
  }

  if (errorMessage && !editableNoteData) {
    return (
      <section className="flex flex-col h-full min-h-0 bg-white rounded-xl border border-slate-200/90 items-center justify-center p-8 text-center">
        <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200/70 flex items-center justify-center text-rose-700 mb-4">
          <AlertCircle size={20} />
        </div>
        <h3 className="text-sm font-semibold text-slate-900">病历生成未完成</h3>
        <p className="text-xs text-slate-500 mt-1.5 max-w-sm leading-relaxed">{errorMessage}</p>
        <button
          type="button"
          onClick={() => onRegenerate()}
          className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors flex items-center gap-1.5"
        >
          <RefreshCw size={13} />
          重新生成病历
        </button>
      </section>
    );
  }

  // High-value Pre-Visit 10-Second Clinical Brief before encounter completion
  if (!editableNoteData) {
    const bpAbnormal = patient.vitals.bpStatus !== 'normal';
    return (
      <section className="flex flex-col h-full min-h-0 bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardCheck size={15} className="text-teal-700 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 whitespace-nowrap">
              诊前 10 秒智能速览
            </h2>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-xs text-slate-500 truncate">
              {SPECIALTY_META[specialty].label}
            </span>
          </div>
          <span className="text-xs text-slate-400 font-mono-tabular whitespace-nowrap shrink-0">
            {enabledRules.length} 条院内规则就绪
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-5">
          {/* Vitals Trend Comparison Alert if abnormal */}
          {bpAbnormal && (
            <div className="p-4 rounded-xl bg-rose-50/60 border border-rose-200/80 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                  <AlertTriangle size={13} />
                  分诊血压显著异常
                </span>
                <div className="font-mono-tabular text-xs flex items-center gap-1.5">
                  {patient.vitals.previousBp && (
                    <>
                      <span className="text-slate-500">{patient.vitals.previousBp}</span>
                      <ArrowRight size={11} className="text-slate-400" />
                    </>
                  )}
                  <span className="font-bold text-rose-700">{patient.vitals.bp} mmHg</span>
                </div>
              </div>
              {patient.vitals.bpNote && (
                <p className="text-xs text-rose-800/85 leading-relaxed">{patient.vitals.bpNote}</p>
              )}
            </div>
          )}

          {/* Last Visit Context */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-semibold text-slate-900">上次就诊与病史摘要</h3>
              <span className="text-slate-400 font-mono-tabular">
                {patient.preVisitBrief.lastVisitDate}
              </span>
            </div>
            <p className="text-[13px] text-slate-600 leading-[1.7] bg-slate-50/80 border border-slate-200/70 rounded-lg px-3.5 py-3">
              {patient.preVisitBrief.lastVisitSummary}
            </p>
          </div>

          {/* Focus Checklist for This Visit */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-900">
              本次问诊重点核查路径（{SPECIALTY_META[specialty].shortLabel}视角）
            </h3>
            <ol className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg overflow-hidden">
              {patient.preVisitBrief.focusChecklist.map((point, idx) => (
                <li
                  key={idx}
                  className="px-3.5 py-2.5 bg-white flex items-start gap-2.5 text-[13px] text-slate-700 leading-relaxed"
                >
                  <span className="font-mono-tabular text-xs font-semibold text-teal-700 mt-0.5 shrink-0">
                    0{idx + 1}.
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* Current Medications Quick Snapshot */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-900">当前在用药物</h3>
            {patient.currentMeds.length > 0 ? (
              <div className="border border-slate-200/80 rounded-lg divide-y divide-slate-100 text-xs">
                {patient.currentMeds.map((med) => (
                  <div
                    key={med.name}
                    className="px-3.5 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="font-medium text-slate-900">{med.name}</span>
                    <span className="text-slate-500 font-mono-tabular">
                      {med.dose} · {med.frequency}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">无长期规律用药记录。</p>
            )}
          </div>
        </div>

        {/* Action Footer for Pre-Visit Brief */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-slate-500 truncate">
            完成问诊采集后，此处将自动切换为结构化 SOAP 病历
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onStartRecording}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Mic size={13} />
              <span>开始接诊聆听</span>
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              className="px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200/80 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap"
            >
              直接生成示例病历
            </button>
          </div>
        </div>
      </section>
    );
  }

  const specialtyMismatch = generatedSpecialty && generatedSpecialty !== specialty;

  return (
    <section className="flex flex-col h-full min-h-0 bg-white rounded-xl border border-slate-200/90 overflow-hidden">
      {/* Sticky Header: 2 clean rows */}
      <div className="px-4 pt-3 pb-2.5 border-b border-slate-100 bg-white shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 whitespace-nowrap">
              临床文档工作台
            </h2>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-xs text-slate-500 truncate">
              {SPECIALTY_META[generatedSpecialty || specialty].shortLabel}视图
            </span>
            {isNoteSigned && signedAt && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
                  <CheckCircle2 size={13} />
                  已签署 {signedAt}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                isEditing
                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {isEditing ? <Save size={13} /> : <Edit3 size={13} />}
              <span>{isEditing ? '完成编辑' : '编辑'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              <span className={copied ? 'text-emerald-700' : ''}>
                {copied ? '已复制' : '复制'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onRegenerate()}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              title="按最新对话、专科与机构规则重新生成"
              aria-label="重新生成"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        {/* Always-visible 4-tab segmented bar */}
        <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-lg">
          {(
            [
              { id: 'note', label: '临床病历', icon: FileText },
              { id: 'structured', label: '结构化编码', icon: Database },
              { id: 'insights', label: '洞察与计费', icon: Lightbulb },
              { id: 'patient', label: '患者宣教', icon: User },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon size={13} className="shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Specialty Switch Contextual Prompt */}
      {specialtyMismatch && (
        <div className="px-4 py-2 bg-teal-50/80 border-b border-teal-100 flex items-center justify-between gap-3 shrink-0 animate-surface-enter">
          <p className="text-xs text-teal-900 truncate">
            当前已切换至 <strong>{SPECIALTY_META[specialty].label}</strong>，可按该专科重点重新撰写病历。
          </p>
          <button
            type="button"
            onClick={() => onRegenerate(specialty)}
            className="px-2.5 py-1 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            按新科室重生成
          </button>
        </div>
      )}

      {/* Main Scrollable Tab Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5">
        {activeTab === 'note' && (
          <div className="space-y-6">
            {/* Concise Evidence Coverage Strip */}
            <div className="flex items-center justify-between text-xs text-slate-500 pb-3 border-b border-slate-100">
              <span>悬停病历定位对话原文，点击可锁定双向证据对照。</span>
              {evidenceCoverage && evidenceCoverage.total > 0 && (
                <span className="font-mono-tabular text-teal-800 font-medium shrink-0 ml-2">
                  溯源 {evidenceCoverage.linked}/{evidenceCoverage.total} 句
                </span>
              )}
            </div>

            {editableNoteData.sections.map((section, idx) => {
              const letter = SOAP_LETTER[section.id.toLowerCase()] || `${idx + 1}`;
              return (
                <div key={section.id} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold font-mono-tabular flex items-center justify-center shrink-0">
                      {letter}
                    </span>
                    <h3 className="text-xs font-semibold text-slate-900 tracking-wide">
                      {section.title}
                    </h3>
                  </div>
                  <div className="pl-7">{renderInteractiveContent(section, idx)}</div>
                </div>
              );
            })}

            {/* AI Draft Orders -> Live Status + Direct CPOE Integration */}
            {editableNoteData.actionItems && editableNoteData.actionItems.length > 0 && (
              <div className="pt-5 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900">
                    AI 建议医嘱与随访待办
                  </h3>
                  <button
                    type="button"
                    disabled={selectedActionDescriptions.length === 0}
                    onClick={() => onSendActionItemsToOrders(selectedActionDescriptions)}
                    className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200/80 hover:bg-teal-100 disabled:opacity-40 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>一键转入医嘱核验 ({selectedActionDescriptions.length})</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg overflow-hidden">
                  {editableNoteData.actionItems.map((item, idx) => {
                    const isChecked = !!checkedActions[idx];
                    const mappedOrderId = matchOrderIdForStatus(item.description);
                    const alreadySigned = mappedOrderId ? signedOrderIds.has(mappedOrderId) : false;
                    const matchesRuleWarning = enabledRules.some(
                      (r) =>
                        r.triggerKeyword &&
                        item.description.toLowerCase().includes(r.triggerKeyword.toLowerCase())
                    );

                    return (
                      <label
                        key={idx}
                        className={`flex items-start gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                          alreadySigned
                            ? 'bg-emerald-50/40'
                            : isChecked
                            ? 'bg-slate-50/70'
                            : 'bg-white hover:bg-slate-50/40'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            setCheckedActions((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="font-medium text-slate-500">
                              {ACTION_TYPE_LABEL[item.type] || item.type}
                            </span>
                            {alreadySigned && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span className="font-semibold text-emerald-700 inline-flex items-center gap-0.5">
                                  <CheckCircle2 size={11} />
                                  本诊次已签署
                                </span>
                              </>
                            )}
                            {matchesRuleWarning && !alreadySigned && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span className="font-semibold text-amber-700 inline-flex items-center gap-0.5">
                                  <AlertTriangle size={11} />
                                  受院内规则约束
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-[13px] text-slate-800 font-medium leading-snug mt-0.5">
                            {item.description}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'structured' && (
          <div className="space-y-5 animate-surface-enter">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">FHIR 临床结构化编码</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  点击编码可快速复制，支持一键写入院内 EMR 流程单
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmrSynced(true);
                  onNotify(`已将 ${structuredRows.length} 项结构化编码同步至 EMR 流程单`);
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  emrSynced
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-teal-700 text-white hover:bg-teal-800'
                }`}
              >
                <Check size={14} />
                <span>{emrSynced ? '已同步至 EMR' : '同步至 EMR 流程单'}</span>
              </button>
            </div>

            {structuredRows.length > 0 ? (
              <div className="border border-slate-200/90 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-3.5">类别</th>
                      <th className="py-2.5 px-3.5">临床术语</th>
                      <th className="py-2.5 px-3.5">标准编码</th>
                      <th className="py-2.5 px-3.5 text-right">体系</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {structuredRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3.5 text-slate-500 whitespace-nowrap">
                          {row.group}
                        </td>
                        <td className="py-2.5 px-3.5 font-medium text-slate-900">
                          {row.display}
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          {row.code ? (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(`${row.system || ''} ${row.code}`.trim());
                                onNotify(`已复制标准编码：${row.code}`);
                              }}
                              className="font-mono-tabular text-teal-800 font-medium hover:underline"
                              title="点击复制编码"
                            >
                              {row.code}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-right text-slate-500 font-mono-tabular whitespace-nowrap">
                          {row.system || 'FHIR'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-8 text-center">
                本次对话未提取到离散临床编码。
              </p>
            )}
          </div>
        )}

        {activeTab === 'insights' && (
          <div className="space-y-6 animate-surface-enter">
            {/* E&M Billing Section */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-500">门诊 E&M 复杂度与计费建议</h3>
              {editableNoteData.billing ? (
                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/90 space-y-2">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-xl font-bold font-mono-tabular text-slate-900">
                      CPT {editableNoteData.billing.cptCode}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-xs font-semibold text-teal-800">
                      {editableNoteData.billing.level}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {editableNoteData.billing.reasoning}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">未生成计费评估。</p>
              )}
            </div>

            {/* Differential Diagnosis (DDx) with clickable live-status test buttons */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-500">
                  鉴别诊断与推荐排查 (DDx)
                </h3>
                <span className="text-[11px] text-slate-400">点击下方检查项目可直接开立</span>
              </div>

              <div className="space-y-3">
                {editableNoteData.ddx && editableNoteData.ddx.length > 0 ? (
                  editableNoteData.ddx.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-2.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">
                          0{idx + 1}. {item.condition}
                        </h4>
                        <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                          {idx === 0 ? '首要考虑' : '重点鉴别'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{item.reasoning}</p>
                      {item.recommendedTests && item.recommendedTests.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {item.recommendedTests.map((test, tIdx) => {
                            const matchedId = matchOrderIdForStatus(test);
                            const isOrdered = matchedId ? signedOrderIds.has(matchedId) : false;
                            return (
                              <button
                                key={tIdx}
                                type="button"
                                onClick={() => onQuickOrderFromText(test)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                                  isOrdered
                                    ? 'text-emerald-800 bg-emerald-50 border border-emerald-200'
                                    : 'text-teal-800 bg-teal-50/70 border border-teal-200/80 hover:bg-teal-100'
                                }`}
                              >
                                {isOrdered ? <Check size={12} /> : <Plus size={12} />}
                                <span>{test}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">未生成鉴别诊断列表。</p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'patient' && (
          <div className="space-y-4 animate-surface-enter">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">患者端就诊总结与居家宣教</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                以通俗清晰的语言告知患者本次结论、用药注意事项与复诊红旗警示
              </p>
            </div>

            <div className="p-5 rounded-xl bg-slate-50/80 border border-slate-200/90 text-[14px] text-slate-700 leading-[1.85] whitespace-pre-wrap">
              {editableNoteData.patientSummary || '未生成患者总结。'}
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
              >
                复制宣教文本
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalSent(true);
                  onNotify(`已将宣教单推送至 ${patient.name} 的患者门户与微信随访端`);
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                  portalSent
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-teal-700 text-white hover:bg-teal-800'
                }`}
              >
                {portalSent ? <Check size={14} /> : <Send size={13} />}
                <span>{portalSent ? '已推送至患者门户' : '发送至患者门户'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Sticky Clinical Closure Footer */}
      <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/75 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-0.5" role="group" aria-label="评价病历质量">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => {
                  setRating(star);
                  onNotify(`已记录 ${star} 星临床病历质量反馈`);
                }}
                className={`p-0.5 rounded transition-colors ${
                  rating >= star ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                }`}
                aria-label={`${star} 星`}
              >
                <Star size={14} fill={rating >= star ? 'currentColor' : 'none'} />
              </button>
            ))}
          </div>
          {!isNoteSigned && unresolvedHighRiskCount > 0 && (
            <span className="text-[11px] font-medium text-amber-700 hidden sm:inline-flex items-center gap-1 truncate">
              <AlertTriangle size={12} className="shrink-0" />
              仍有 {unresolvedHighRiskCount} 项高危提示待处置
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onDiscard}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap"
          >
            <RotateCcw size={13} />
            <span>重置</span>
          </button>

          {isNoteSigned && hasNextPatient ? (
            <button
              type="button"
              onClick={onNextPatient}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>接诊下一位患者</span>
              <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignNote}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                isNoteSigned
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-teal-700 text-white hover:bg-teal-800'
              }`}
            >
              <Check size={14} />
              <span>{isNoteSigned ? '已签署并归档 EMR' : '批准并签署病历'}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

export default NotePanel;
