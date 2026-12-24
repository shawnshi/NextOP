import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  Mic,
  Square,
  Pause,
  Play,
  AlertTriangle,
  Plus,
  CheckCircle2,
  X,
  Info,
  Sparkles,
  ArrowRight,
  ChevronDown,
  Check,
  LocateFixed,
  Circle,
} from 'lucide-react';
import TranscriptPanel, { TranscriptCitationRef } from './components/TranscriptPanel';
import NotePanel from './components/NotePanel';
import MetricCard from './components/MetricCard';
import PatientEMRModal from './components/PatientEMRModal';
import QuickOrderModal from './components/QuickOrderModal';
import InstitutionRulesModal from './components/InstitutionRulesModal';
import CommandPaletteModal from './components/CommandPaletteModal';
import {
  OUTPATIENT_QUEUE,
  DEFAULT_INSTITUTION_RULES,
  SPECIALTY_META,
} from './constants';
import {
  Specialty,
  InstitutionalRuleItem,
  OrderCatalogItem,
  SignedOrderRecord,
  CaptureMode,
} from './types';
import { useOutpatientWorkstation } from './hooks/useTranscriptSimulation';

const formatTimer = (totalSeconds: number) => {
  const m = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, '0');
  const s = (totalSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
};

const matchOrderIdsFromDescriptions = (descriptions: string[]): string[] => {
  const ids = new Set<string>();
  descriptions.forEach((raw) => {
    const text = raw.toLowerCase();
    if (text.includes('心电图') || text.includes('ecg')) ids.add('ord-ecg');
    if (text.includes('肌钙蛋白') || text.includes('ctni')) ids.add('ord-troponin');
    if (text.includes('超声心动图') || text.includes('心脏超声') || text.includes('tte')) ids.add('ord-echo');
    if (text.includes('直立') || text.includes('卧立位')) ids.add('ord-ortho-bp');
    if (text.includes('糖化') || text.includes('hba1c')) ids.add('ord-hba1c');
    if (text.includes('血脂') || text.includes('ldl')) ids.add('ord-lipid');
    if (text.includes('眼底') || text.includes('眼科')) ids.add('ord-fundus');
    if (text.includes('血常规') || text.includes('全血') || text.includes('cbc')) ids.add('ord-cbc');
    if (text.includes('代谢') || text.includes('电解质') || text.includes('肾功') || text.includes('cmp')) ids.add('ord-cmp');
    if (text.includes('右膝') && (text.includes('x线') || text.includes('x 线') || text.includes('平片'))) ids.add('ord-knee-xray');
    if (text.includes('右膝') && (text.includes('mri') || text.includes('核磁'))) ids.add('ord-knee-mri');
    if (text.includes('头部') && text.includes('ct')) ids.add('ord-ct-head');
    else if (text.includes('ct') && !text.includes('ctni')) ids.add('ord-ct-head');
    if (!text.includes('右膝') && (text.includes('mri') || text.includes('核磁'))) ids.add('ord-mri-brain');
    if (text.includes('赖诺普利') || text.includes('降压药') || text.includes('减量')) ids.add('ord-lisinopril');
    if (text.includes('依那普利')) ids.add('ord-enalapril');
    if (text.includes('氯吡格雷')) ids.add('ord-clopidogrel');
    if (text.includes('阿司匹林')) ids.add('ord-aspirin');
    if (text.includes('硝酸甘油')) ids.add('ord-nitro');
    if (text.includes('塞来昔布')) ids.add('ord-celecoxib');
    if (text.includes('支具') || text.includes('制动')) ids.add('ord-brace');
    if (text.includes('二甲双胍')) ids.add('ord-metformin');
    if (text.includes('阿莫西林')) ids.add('ord-amoxicillin');
  });
  return Array.from(ids);
};

const App: React.FC = () => {
  const [institutionRules, setInstitutionRules] = useState<InstitutionalRuleItem[]>(
    DEFAULT_INSTITUTION_RULES
  );
  const [highlightedQuotes, setHighlightedQuotes] = useState<string[]>([]);
  const [pinnedStatementKey, setPinnedStatementKey] = useState<string | null>(null);
  const [pinnedQuotes, setPinnedQuotes] = useState<string[]>([]);
  const [leftTab, setLeftTab] = useState<'copilot' | 'closure'>('copilot');
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isEMRModalOpen, setIsEMRModalOpen] = useState(false);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [pendingOrderIds, setPendingOrderIds] = useState<string[]>([]);
  const [avatarErrors, setAvatarErrors] = useState<Record<string, boolean>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const queueDropdownRef = useRef<HTMLDivElement>(null);

  const {
    activePatient,
    encounters,
    selectPatient,
    status,
    segments,
    noteData,
    errorMessage,
    specialty,
    setSpecialty,
    generatedSpecialty,
    cdsAlerts,
    elapsedSeconds,
    signedOrders,
    isNoteSigned,
    noteSignedAt,
    captureMode,
    setCaptureMode,
    playbackSpeed,
    togglePlaybackSpeed,
    stepNextSegment,
    interimTranscript,
    micUnsupportedNote,
    toggleRecording,
    pauseRecording,
    loadDemoEncounter,
    resetSession,
    appendManualSegment,
    dismissAlert,
    addSignedOrders,
    signCurrentNote,
    regenerateNote,
  } = useOutpatientWorkstation(OUTPATIENT_QUEUE, institutionRules);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  // Global Cmd/Ctrl + K Command Palette shortcut
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  // Close queue popover on outside click
  useEffect(() => {
    if (!isQueueOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        queueDropdownRef.current &&
        !queueDropdownRef.current.contains(e.target as Node)
      ) {
        setIsQueueOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isQueueOpen]);

  // Clear pinned evidence when switching patient
  useEffect(() => {
    setHighlightedQuotes([]);
    setPinnedStatementKey(null);
    setPinnedQuotes([]);
  }, [activePatient.id]);

  useEffect(() => {
    if (micUnsupportedNote) {
      showToast(micUnsupportedNote);
    }
  }, [micUnsupportedNote, showToast]);

  const enabledRulesCount = useMemo(
    () => institutionRules.filter((r) => r.enabled).length,
    [institutionRules]
  );

  const signedOrderIdSet = useMemo(
    () => new Set(signedOrders.map((o) => o.orderId)),
    [signedOrders]
  );

  const completedPatientCount = useMemo(() => {
    return OUTPATIENT_QUEUE.filter((p) => encounters[p.id]?.isNoteSigned).length;
  }, [encounters]);

  const activePatientIndex = OUTPATIENT_QUEUE.findIndex((p) => p.id === activePatient.id);
  const nextPatient =
    OUTPATIENT_QUEUE[(activePatientIndex + 1) % OUTPATIENT_QUEUE.length];
  const hasAnotherPatient = OUTPATIENT_QUEUE.length > 1;

  // Compute reverse citation map (Transcript Segment ID -> Note Statement Refs) for true bi-directional verification
  const citedByNoteMap = useMemo<Record<string, TranscriptCitationRef[]>>(() => {
    const map: Record<string, TranscriptCitationRef[]> = {};
    if (!noteData?.sections || segments.length === 0) return map;

    noteData.sections.forEach((section) => {
      (section.statements || []).forEach((stmt, idx) => {
        const key = `${section.id}-${idx}`;
        (stmt.evidences || []).forEach((ev) => {
          const cleanQuote = ev.quote?.trim();
          if (!cleanQuote) return;
          const lowerQ = cleanQuote.toLowerCase();
          segments.forEach((seg) => {
            if (seg.text.toLowerCase().includes(lowerQ)) {
              if (!map[seg.id]) map[seg.id] = [];
              if (!map[seg.id].some((c) => c.statementKey === key)) {
                map[seg.id].push({
                  statementKey: key,
                  sectionTitle: section.title,
                  quote: cleanQuote,
                });
              }
            }
          });
        });
      });
    });

    return map;
  }, [noteData, segments]);

  const evidenceStats = useMemo(() => {
    if (!noteData?.sections) return null;
    let total = 0;
    let linked = 0;
    noteData.sections.forEach((sec) => {
      (sec.statements || []).forEach((st) => {
        total += 1;
        if (st.evidences && st.evidences.length > 0) linked += 1;
      });
    });
    if (total === 0) return null;
    return {
      total,
      linked,
      rate: `${Math.round((linked / total) * 100)}%`,
    };
  }, [noteData]);

  const unresolvedWarningAlertsCount = useMemo(() => {
    return cdsAlerts.filter((alert) => {
      if (alert.type !== 'warning') return false;
      const ordered =
        alert.resolved ||
        (alert.recommendedOrderId ? signedOrderIdSet.has(alert.recommendedOrderId) : false);
      return !ordered;
    }).length;
  }, [cdsAlerts, signedOrderIdSet]);

  const unresolvedGapsCount = useMemo(() => {
    return activePatient.careGapItems.filter(
      (g) => !signedOrderIdSet.has(g.recommendedOrderId)
    ).length;
  }, [activePatient, signedOrderIdSet]);

  const openOrderModalWithIds = useCallback((ids: string[]) => {
    setPendingOrderIds(ids);
    setIsOrderModalOpen(true);
  }, []);

  const handleSignOrders = useCallback(
    (orders: OrderCatalogItem[]) => {
      const nowStr = new Date().toTimeString().slice(0, 5);
      const newRecords: SignedOrderRecord[] = orders.map((o) => ({
        id: `${o.id}-${Date.now()}`,
        orderId: o.id,
        name: o.name,
        categoryLabel: o.categoryLabel,
        signedAt: nowStr,
      }));
      addSignedOrders(newRecords);
      showToast(`已通过过敏与院内规则核验，签署 ${orders.length} 项医嘱`);
    },
    [addSignedOrders, showToast]
  );

  const handleToggleRule = (id: string) => {
    setInstitutionRules((prev) =>
      prev.map((rule) => (rule.id === id ? { ...rule, enabled: !rule.enabled } : rule))
    );
  };

  const handleAddRule = (newRule: Omit<InstitutionalRuleItem, 'id' | 'enabled'>) => {
    setInstitutionRules((prev) => [
      { ...newRule, id: `custom-${Date.now()}`, enabled: true },
      ...prev,
    ]);
    showToast(`已新增院内规则：${newRule.title}`);
  };

  const handleDeleteRule = (id: string) => {
    setInstitutionRules((prev) => prev.filter((r) => r.id !== id));
    showToast('已删除自定义规则');
  };

  const handlePinStatement = (key: string | null, quotes: string[]) => {
    setPinnedStatementKey(key);
    setPinnedQuotes(quotes);
  };

  const handleClearPin = () => {
    setPinnedStatementKey(null);
    setPinnedQuotes([]);
  };

  const handleSelectCitationFromTranscript = (citation: TranscriptCitationRef) => {
    setPinnedStatementKey(citation.statementKey);
    setPinnedQuotes([citation.quote]);
  };

  const handleDiscard = () => {
    resetSession();
    handleClearPin();
    showToast('已重置当前患者问诊会话');
  };

  const handleSignNote = () => {
    const nowStr = new Date().toTimeString().slice(0, 5);
    signCurrentNote(nowStr);
    showToast(`${activePatient.name} 的门诊病历已签署并归档至 EMR`);
  };

  const handleActionItemsToOrders = (descriptions: string[]) => {
    const matched = matchOrderIdsFromDescriptions(descriptions);
    openOrderModalWithIds(matched);
    if (matched.length > 0) {
      showToast(`已从 AI 诊疗计划自动匹配 ${matched.length} 项标准医嘱`);
    }
  };

  const handleQuickOrderFromText = (label: string) => {
    const matched = matchOrderIdsFromDescriptions([label]);
    openOrderModalWithIds(matched);
  };

  const handleSwitchPatient = (patientId: string) => {
    selectPatient(patientId);
    setIsQueueOpen(false);
    const target = OUTPATIENT_QUEUE.find((p) => p.id === patientId);
    if (target) {
      showToast(`已切换至患者：${target.name}（${SPECIALTY_META[target.recommendedSpecialty].shortLabel}）`);
    }
  };

  const hasRealAllergies =
    activePatient.allergies.length > 0 && !activePatient.allergies[0].includes('无已知');

  // Encounter Progress Stages
  const encounterSteps = [
    { label: '采集', done: segments.length > 0 },
    { label: '病历', done: Boolean(noteData) },
    { label: '医嘱', done: signedOrders.length > 0 },
    { label: '归档', done: isNoteSigned },
  ];

  // Closure checklist rows
  const closureChecklist = [
    { label: '问诊语音 / 对话记录', done: segments.length > 0, detail: `${segments.length} 条记录` },
    { label: '专科 SOAP 病历生成', done: Boolean(noteData), detail: noteData ? '已生成' : '待生成' },
    {
      label: '高危 CDS 提醒处置',
      done: cdsAlerts.length > 0 && unresolvedWarningAlertsCount === 0,
      detail:
        cdsAlerts.length === 0
          ? '暂无触发'
          : unresolvedWarningAlertsCount === 0
          ? '全部闭环'
          : `${unresolvedWarningAlertsCount} 项待处置`,
    },
    {
      label: '预防性健康缺口闭环',
      done: unresolvedGapsCount === 0,
      detail:
        activePatient.careGapItems.length === 0
          ? '无逾期项'
          : unresolvedGapsCount === 0
          ? '已补齐'
          : `${unresolvedGapsCount} 项逾期`,
    },
    {
      label: '病历批准签署归档',
      done: isNoteSigned,
      detail: isNoteSigned && noteSignedAt ? `已签 ${noteSignedAt}` : '待签署',
    },
  ];

  return (
    <div className="h-screen w-full flex flex-col bg-[#F6F8FA] text-slate-900 overflow-hidden">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="h-14 bg-white border-b border-slate-200/90 px-6 flex items-center justify-between gap-8 shrink-0 z-30">
        {/* Zone 1: Crisp single-line brand wordmark */}
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Next OP Workstation
        </a>

        {/* Zone 2: Clean single-line functional navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setIsQueueOpen((prev) => !prev)}
            className="hover:text-slate-900 hover:underline underline-offset-4 decoration-teal-700 transition-colors whitespace-nowrap shrink-0"
          >
            今日候诊 ({completedPatientCount}/{OUTPATIENT_QUEUE.length})
          </button>
          <button
            type="button"
            onClick={() => setIsEMRModalOpen(true)}
            className="hover:text-slate-900 hover:underline underline-offset-4 decoration-teal-700 transition-colors whitespace-nowrap shrink-0"
          >
            患者档案
          </button>
          <button
            type="button"
            onClick={() => setIsRulesModalOpen(true)}
            className="hover:text-slate-900 hover:underline underline-offset-4 decoration-teal-700 transition-colors whitespace-nowrap shrink-0"
          >
            机构规则 ({enabledRulesCount})
          </button>
          <button
            type="button"
            onClick={() => setIsCommandPaletteOpen(true)}
            className="hover:text-slate-900 hover:underline underline-offset-4 decoration-teal-700 transition-colors whitespace-nowrap shrink-0"
          >
            快捷指令 ⌘K
          </button>
        </nav>

        {/* Zone 3: Single primary action CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => openOrderModalWithIds([])}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus size={14} />
            <span>开立医嘱</span>
          </button>
        </div>
      </header>

      {/* Clinical Patient Context Ribbon + Outpatient Queue Switcher + Specialty & Progress */}
      <div className="bg-white border-b border-slate-200/80 px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 shrink-0 relative z-20">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          {/* Interactive Patient Switcher Anchor */}
          <div className="relative" ref={queueDropdownRef}>
            <button
              type="button"
              onClick={() => setIsQueueOpen((prev) => !prev)}
              className="flex items-center gap-3 text-left rounded-lg -mx-1.5 px-1.5 py-1 hover:bg-slate-50 transition-colors group"
              title="点击切换今日门诊候诊患者"
            >
              {!avatarErrors[activePatient.id] ? (
                <img
                  src={activePatient.avatar}
                  alt={activePatient.name}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setAvatarErrors((prev) => ({ ...prev, [activePatient.id]: true }))
                  }
                  className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-semibold text-xs flex items-center justify-center shrink-0">
                  {activePatient.shortInitial}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm">
                  <span className="font-semibold text-slate-900 group-hover:text-teal-800 transition-colors whitespace-nowrap">
                    {activePatient.name}
                  </span>
                  <ChevronDown
                    size={14}
                    className={`text-slate-400 transition-transform ${
                      isQueueOpen ? 'rotate-180 text-teal-700' : ''
                    }`}
                  />
                  <span className="text-slate-300 hidden sm:inline" aria-hidden="true">·</span>
                  <span className="text-xs text-slate-500 font-mono-tabular hidden sm:inline whitespace-nowrap">
                    {activePatient.id}
                  </span>
                  <span className="text-slate-300 hidden sm:inline" aria-hidden="true">·</span>
                  <span className="text-xs text-slate-500 hidden sm:inline whitespace-nowrap">
                    {activePatient.gender} {activePatient.age}岁
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                  <span className="truncate max-w-xs sm:max-w-sm text-slate-700">
                    主诉：{activePatient.chiefComplaint}
                  </span>
                  <span className="text-slate-300 hidden md:inline" aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                      hasRealAllergies ? 'text-rose-700' : 'text-slate-500'
                    }`}
                  >
                    {hasRealAllergies && <AlertTriangle size={12} className="shrink-0" />}
                    <span>过敏：{activePatient.allergies.join('、')}</span>
                  </span>
                </div>
              </div>
            </button>

            {/* Outpatient Queue Dropdown Panel */}
            {isQueueOpen && (
              <div className="absolute left-0 top-full mt-2 w-[360px] bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden z-40 animate-modal-enter">
                <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">今日上午门诊候诊队列</span>
                  <span className="font-mono-tabular text-slate-500">
                    已归档 {completedPatientCount}/{OUTPATIENT_QUEUE.length}
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {OUTPATIENT_QUEUE.map((pt) => {
                    const snap = encounters[pt.id];
                    const isCurrent = pt.id === activePatient.id;
                    const stateLabel = snap?.isNoteSigned
                      ? '已归档'
                      : snap && (snap.segments.length > 0 || snap.noteData)
                      ? '接诊中'
                      : '待诊';
                    const stateTone = snap?.isNoteSigned
                      ? 'text-emerald-700'
                      : stateLabel === '接诊中'
                      ? 'text-teal-700'
                      : 'text-slate-400';

                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => handleSwitchPatient(pt.id)}
                        className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                          isCurrent ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        {!avatarErrors[pt.id] ? (
                          <img
                            src={pt.avatar}
                            alt={pt.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setAvatarErrors((prev) => ({ ...prev, [pt.id]: true }))
                            }
                            className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
                            {pt.shortInitial}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="font-mono-tabular text-slate-400">{pt.visitTime}</span>
                              <span className="font-semibold text-slate-900">{pt.name}</span>
                              <span className="text-slate-400">
                                {pt.gender} {pt.age}岁
                              </span>
                            </div>
                            <span className={`text-[11px] font-semibold whitespace-nowrap ${stateTone}`}>
                              {stateLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 truncate mt-0.5">
                            {pt.visitType} · {pt.chiefComplaint}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Inline Tabular Vitals */}
          <div className="hidden xl:flex items-center gap-4 pl-4 border-l border-slate-200 text-xs shrink-0">
            <div>
              <span className="text-slate-400 mr-1.5">BP</span>
              <span
                className={`font-mono-tabular font-semibold ${
                  activePatient.vitals.bpStatus === 'normal'
                    ? 'text-slate-800'
                    : 'text-rose-700'
                }`}
              >
                {activePatient.vitals.bp}
              </span>
              {activePatient.vitals.bpStatus !== 'normal' && (
                <span className="text-[11px] text-rose-600 ml-1">
                  {activePatient.vitals.bpStatus === 'low' ? '↓偏低' : '↑偏高'}
                </span>
              )}
            </div>
            <div>
              <span className="text-slate-400 mr-1.5">HR</span>
              <span className="font-mono-tabular font-medium text-slate-800">
                {activePatient.vitals.hr}
              </span>
            </div>
            <div>
              <span className="text-slate-400 mr-1.5">T</span>
              <span className="font-mono-tabular font-medium text-slate-800">
                {activePatient.vitals.temp}°C
              </span>
            </div>
          </div>
        </div>

        {/* Right Side of Context Ribbon: Encounter Progress + Specialty Switcher */}
        <div className="flex items-center gap-4 shrink-0">
          {/* Compact Encounter Closure Progress */}
          <div className="hidden 2xl:flex items-center gap-2 text-xs pr-4 border-r border-slate-200">
            {encounterSteps.map((step, i) => (
              <React.Fragment key={step.label}>
                <span
                  className={`inline-flex items-center gap-1 whitespace-nowrap ${
                    step.done ? 'text-teal-800 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {step.done ? (
                    <Check size={12} className="text-teal-700" />
                  ) : (
                    <Circle size={8} className="text-slate-300" />
                  )}
                  <span>{step.label}</span>
                </span>
                {i < encounterSteps.length - 1 && (
                  <span className="text-slate-300" aria-hidden="true">/</span>
                )}
              </React.Fragment>
            ))}
          </div>

          <div
            className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg"
            role="group"
            aria-label="选择专科模板"
          >
            {(['Primary Care', 'Cardiology', 'Orthopedics'] as Specialty[]).map((spec) => (
              <button
                key={spec}
                type="button"
                onClick={() => setSpecialty(spec)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  specialty === spec
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {SPECIALTY_META[spec].shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main 3-Pane Clinical Workspace */}
      <main className="flex-1 min-h-0 p-4 lg:p-5 flex flex-col lg:flex-row gap-4 max-w-[1680px] mx-auto w-full overflow-hidden">
        {/* Pane 1: Left Clinical Command Rail */}
        <aside className="lg:w-[300px] xl:w-[316px] shrink-0 flex flex-col gap-3.5 lg:h-full min-h-0">
          {/* Compact Ambient Capture Dock */}
          <div className="bg-white p-4 rounded-xl border border-slate-200/90 space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                {(
                  [
                    { id: 'simulation', label: '模拟问诊' },
                    { id: 'microphone', label: '真实麦克风' },
                  ] as { id: CaptureMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    disabled={status === 'RECORDING' || status === 'PAUSED'}
                    onClick={() => setCaptureMode(mode.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap disabled:opacity-50 ${
                      captureMode === mode.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <span className="text-xs font-mono-tabular text-slate-500">
                {formatTimer(elapsedSeconds)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleRecording}
                disabled={status === 'PROCESSING'}
                className={`flex-1 py-2.5 px-3.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                  status === 'RECORDING' || status === 'PAUSED'
                    ? 'bg-rose-700 hover:bg-rose-800 text-white'
                    : status === 'PROCESSING'
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : 'bg-teal-700 hover:bg-teal-800 text-white'
                }`}
              >
                {status === 'RECORDING' || status === 'PAUSED' ? (
                  <>
                    <Square size={12} fill="currentColor" />
                    <span>结束并生成病历</span>
                  </>
                ) : status === 'PROCESSING' ? (
                  <span>AI 正在生成病历...</span>
                ) : (
                  <>
                    <Mic size={14} />
                    <span>
                      {status === 'COMPLETED'
                        ? '重新开始问诊'
                        : captureMode === 'microphone'
                        ? '开启麦克风聆听'
                        : '开始环境聆听'}
                    </span>
                  </>
                )}
              </button>

              {(status === 'RECORDING' || status === 'PAUSED') && (
                <button
                  type="button"
                  onClick={pauseRecording}
                  className="p-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors shrink-0"
                  title={status === 'PAUSED' ? '继续采集' : '暂停采集'}
                  aria-label={status === 'PAUSED' ? '继续采集' : '暂停采集'}
                >
                  {status === 'PAUSED' ? <Play size={14} /> : <Pause size={14} />}
                </button>
              )}
            </div>

            {status === 'IDLE' && segments.length === 0 && (
              <button
                type="button"
                onClick={loadDemoEncounter}
                className="w-full py-2 px-3 rounded-lg border border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors flex items-center justify-center gap-1.5"
              >
                <Sparkles size={13} className="text-teal-700" />
                <span>一键载入完整问诊</span>
              </button>
            )}
          </div>

          {/* Unified 2-Tab Clinical Inbox (Zero Scroll Burial!) */}
          <div className="flex-1 min-h-0 bg-white rounded-xl border border-slate-200/90 flex flex-col overflow-hidden">
            <div className="p-2.5 border-b border-slate-100 shrink-0">
              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setLeftTab('copilot')}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    leftTab === 'copilot'
                      ? 'bg-white text-teal-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  实时辅助 ({cdsAlerts.filter((a) => !a.resolved).length + unresolvedGapsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('closure')}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    leftTab === 'closure'
                      ? 'bg-white text-teal-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  诊次闭环 ({closureChecklist.filter((c) => c.done).length}/5)
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
              {leftTab === 'copilot' ? (
                <>
                  {/* Live CDS Section */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <h3 className="font-semibold text-slate-900">实时临床决策 (CDS)</h3>
                      <span className="text-[11px] font-mono-tabular text-slate-500">
                        {cdsAlerts.length} 条触发
                      </span>
                    </div>

                    {cdsAlerts.length === 0 ? (
                      <p className="text-xs text-slate-400 leading-relaxed">
                        聆听医患对话后，将基于主诉、体征与禁忌实时推送高危临床决策提示。
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {cdsAlerts.map((alert) => {
                          const isOrdered =
                            alert.resolved ||
                            (alert.recommendedOrderId
                              ? signedOrderIdSet.has(alert.recommendedOrderId)
                              : false);
                          return (
                            <div
                              key={alert.id}
                              className={`p-3 rounded-lg border space-y-2 animate-surface-enter ${
                                isOrdered
                                  ? 'bg-emerald-50/50 border-emerald-200/70'
                                  : alert.type === 'warning'
                                  ? 'bg-amber-50/70 border-amber-200/80'
                                  : 'bg-slate-50/80 border-slate-200/80'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                                  {isOrdered ? (
                                    <CheckCircle2 size={13} className="text-emerald-700 shrink-0" />
                                  ) : alert.type === 'warning' ? (
                                    <AlertTriangle size={13} className="text-amber-700 shrink-0" />
                                  ) : (
                                    <Info size={13} className="text-teal-700 shrink-0" />
                                  )}
                                  <span>{alert.title}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => dismissAlert(alert.id)}
                                  className="text-slate-400 hover:text-slate-700 p-0.5"
                                  aria-label="忽略提示"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                              <p className="text-[11px] text-slate-600 leading-relaxed">
                                {alert.description}
                              </p>
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                {alert.recommendedOrderId && alert.recommendedOrderLabel ? (
                                  isOrdered ? (
                                    <span className="text-[11px] font-medium text-emerald-700">
                                      已开立对应医嘱
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openOrderModalWithIds([alert.recommendedOrderId!])
                                      }
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 hover:text-teal-950"
                                    >
                                      <span>{alert.recommendedOrderLabel}</span>
                                      <ArrowRight size={11} />
                                    </button>
                                  )
                                ) : (
                                  <span />
                                )}

                                {alert.sourceQuote && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPinnedStatementKey(null);
                                      setPinnedQuotes([alert.sourceQuote!]);
                                    }}
                                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 whitespace-nowrap"
                                    title="在转录原文中定位触发语段"
                                  >
                                    <LocateFixed size={11} />
                                    <span>定位</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Preventive Care Gaps */}
                  <div className="pt-4 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <h3 className="font-semibold text-slate-900">预防性健康缺口</h3>
                      <span
                        className={`text-[11px] font-mono-tabular font-medium ${
                          unresolvedGapsCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {activePatient.careGapItems.length === 0
                          ? '无逾期'
                          : unresolvedGapsCount > 0
                          ? `${unresolvedGapsCount} 项逾期`
                          : '已闭环'}
                      </span>
                    </div>

                    {activePatient.careGapItems.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        该患者当前无逾期慢病或预防筛查缺口。
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {activePatient.careGapItems.map((gap) => {
                          const done = signedOrderIdSet.has(gap.recommendedOrderId);
                          return (
                            <div key={gap.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-slate-800">
                                  {gap.title}
                                </span>
                                {done ? (
                                  <span className="text-[11px] font-medium text-emerald-700 inline-flex items-center gap-1 shrink-0">
                                    <CheckCircle2 size={12} />
                                    已补齐
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openOrderModalWithIds([gap.recommendedOrderId])
                                    }
                                    className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
                                  >
                                    + 开立
                                  </button>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500">{gap.detail}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Clinical Closure Checklist */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-900">门诊闭环质控核查</h3>
                    <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg overflow-hidden">
                      {closureChecklist.map((row) => (
                        <div
                          key={row.label}
                          className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs bg-white"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {row.done ? (
                              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                            ) : (
                              <Circle size={13} className="text-slate-300 shrink-0" />
                            )}
                            <span
                              className={`truncate ${
                                row.done ? 'text-slate-900 font-medium' : 'text-slate-500'
                              }`}
                            >
                              {row.label}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0">
                            {row.detail}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Live Truthful Session Metrics */}
                  <div className="pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-xs font-semibold text-slate-900">实时质量与合规统计</h3>
                      <button
                        type="button"
                        onClick={() => setIsRulesModalOpen(true)}
                        className="text-[11px] font-medium text-teal-700 hover:underline"
                      >
                        配置规则
                      </button>
                    </div>
                    <MetricCard
                      label="证据溯源覆盖率"
                      value={evidenceStats ? evidenceStats.rate : '—'}
                      detail={
                        evidenceStats
                          ? `${evidenceStats.linked} / ${evidenceStats.total} 句关联原文`
                          : '生成病历后计算'
                      }
                      tone={evidenceStats ? 'teal' : 'slate'}
                    />
                    <MetricCard
                      label="已签署合规医嘱"
                      value={`${signedOrders.length}`}
                      detail="全部通过过敏与机构规则核验"
                      tone={signedOrders.length > 0 ? 'emerald' : 'slate'}
                    />
                    <MetricCard
                      label="生效机构规则"
                      value={`${enabledRulesCount} / ${institutionRules.length}`}
                      detail="实时作用于 AI 与 CPOE"
                      tone="slate"
                    />
                  </div>

                  {/* Signed Orders Mini Ledger */}
                  {signedOrders.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <h3 className="text-xs font-semibold text-slate-900">本诊次已签署医嘱</h3>
                      <div className="space-y-1.5">
                        {signedOrders.map((ord) => (
                          <div
                            key={ord.id}
                            className="flex items-center justify-between gap-2 text-xs text-slate-700"
                          >
                            <span className="truncate">{ord.name}</span>
                            <span className="text-[11px] font-mono-tabular text-emerald-700 shrink-0">
                              {ord.signedAt}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </aside>

        {/* Pane 2: Center Live Transcript & Bi-Directional Evidence Spotlight */}
        <div className="flex-1 min-w-0 h-[460px] lg:h-full min-h-0">
          <TranscriptPanel
            patient={activePatient}
            segments={segments}
            status={status}
            captureMode={captureMode}
            playbackSpeed={playbackSpeed}
            interimTranscript={interimTranscript}
            elapsedSeconds={elapsedSeconds}
            highlightedQuotes={highlightedQuotes}
            pinnedQuotes={pinnedQuotes}
            citedByNoteMap={citedByNoteMap}
            onClearPin={handleClearPin}
            onSelectCitationInNote={handleSelectCitationFromTranscript}
            onAppendSegment={(speaker, text) => {
              appendManualSegment(speaker, text);
              if (noteData) {
                showToast('已追加临床记录，可点击病历右上角刷新按钮同步更新 SOAP');
              }
            }}
            onToggleSpeed={togglePlaybackSpeed}
            onStepNext={stepNextSegment}
            onStartDemo={loadDemoEncounter}
            onStartRecording={toggleRecording}
          />
        </div>

        {/* Pane 3: Right Pre-Visit Brief / Clinical Documentation Workbench */}
        <div className="flex-[1.18] min-w-0 h-[520px] lg:h-full min-h-0">
          <NotePanel
            patient={activePatient}
            noteData={noteData}
            isLoading={status === 'PROCESSING'}
            errorMessage={errorMessage}
            specialty={specialty}
            generatedSpecialty={generatedSpecialty}
            institutionRules={institutionRules}
            signedOrderIds={signedOrderIdSet}
            unresolvedHighRiskCount={unresolvedWarningAlertsCount}
            pinnedStatementKey={pinnedStatementKey}
            onHoverEvidence={setHighlightedQuotes}
            onLeaveEvidence={() => setHighlightedQuotes([])}
            onPinStatement={handlePinStatement}
            onRegenerate={(overrideSpec) => {
              handleClearPin();
              regenerateNote(overrideSpec);
            }}
            onDiscard={handleDiscard}
            onSignNote={handleSignNote}
            isNoteSigned={isNoteSigned}
            signedAt={noteSignedAt}
            hasNextPatient={hasAnotherPatient}
            onNextPatient={() => handleSwitchPatient(nextPatient.id)}
            onSendActionItemsToOrders={handleActionItemsToOrders}
            onQuickOrderFromText={handleQuickOrderFromText}
            onNotify={showToast}
            onLoadDemo={loadDemoEncounter}
            onStartRecording={toggleRecording}
          />
        </div>
      </main>

      {/* Modals */}
      <PatientEMRModal
        patient={activePatient}
        isOpen={isEMRModalOpen}
        signedOrders={signedOrders}
        onClose={() => setIsEMRModalOpen(false)}
        onOrderCareGap={(orderId) => openOrderModalWithIds([orderId])}
      />

      <QuickOrderModal
        patient={activePatient}
        isOpen={isOrderModalOpen}
        initialSelectedIds={pendingOrderIds}
        institutionRules={institutionRules}
        signedOrderIds={Array.from(signedOrderIdSet)}
        onClose={() => setIsOrderModalOpen(false)}
        onSign={handleSignOrders}
      />

      <InstitutionRulesModal
        isOpen={isRulesModalOpen}
        rules={institutionRules}
        onClose={() => setIsRulesModalOpen(false)}
        onToggleRule={handleToggleRule}
        onAddRule={handleAddRule}
        onDeleteRule={handleDeleteRule}
      />

      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        patients={OUTPATIENT_QUEUE}
        activePatientId={activePatient.id}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectPatient={handleSwitchPatient}
        onSelectSpecialty={setSpecialty}
        onOpenEMR={() => setIsEMRModalOpen(true)}
        onOpenRules={() => setIsRulesModalOpen(true)}
        onOpenOrderWithId={(orderId) => openOrderModalWithIds([orderId])}
        onStartRecording={toggleRecording}
        onLoadDemo={loadDemoEncounter}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-lg text-xs font-medium flex items-center gap-2 animate-surface-enter"
        >
          <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};

export default App;
