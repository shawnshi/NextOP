import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Speaker,
  TranscriptSegment,
  ProcessingStatus,
  PatientProfile,
  CaptureMode,
} from '../types';
import {
  Search,
  X,
  Send,
  Mic,
  Sparkles,
  ArrowDown,
  SkipForward,
  Link2,
} from 'lucide-react';
import { DOCTOR_PROFILE } from '../constants';

export interface TranscriptCitationRef {
  statementKey: string;
  sectionTitle: string;
  quote: string;
}

interface TranscriptPanelProps {
  patient: PatientProfile;
  segments: TranscriptSegment[];
  status: ProcessingStatus;
  captureMode: CaptureMode;
  playbackSpeed: 1 | 2;
  interimTranscript: string;
  elapsedSeconds: number;
  highlightedQuotes: string[];
  pinnedQuotes: string[];
  citedByNoteMap: Record<string, TranscriptCitationRef[]>;
  onClearPin: () => void;
  onSelectCitationInNote: (citation: TranscriptCitationRef) => void;
  onAppendSegment: (speaker: Speaker, text: string) => void;
  onToggleSpeed: () => void;
  onStepNext: () => void;
  onStartDemo: () => void;
  onStartRecording: () => void;
}

const formatDuration = (totalSeconds: number) => {
  const mins = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, '0');
  const secs = (totalSeconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
};

const TranscriptPanel: React.FC<TranscriptPanelProps> = ({
  patient,
  segments,
  status,
  captureMode,
  playbackSpeed,
  interimTranscript,
  elapsedSeconds,
  highlightedQuotes,
  pinnedQuotes,
  citedByNoteMap,
  onClearPin,
  onSelectCitationInNote,
  onAppendSegment,
  onToggleSpeed,
  onStepNext,
  onStartDemo,
  onStartRecording,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState<'ALL' | Speaker>('ALL');
  const [manualText, setManualText] = useState('');
  const [manualSpeaker, setManualSpeaker] = useState<Speaker>(Speaker.DOCTOR);
  const [showJumpBottom, setShowJumpBottom] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const segmentRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Reset local search/filter when switching patients
  useEffect(() => {
    setSearchQuery('');
    setSpeakerFilter('ALL');
  }, [patient.id]);

  const activeQuotes = useMemo(() => {
    const combined = highlightedQuotes.length > 0 ? highlightedQuotes : pinnedQuotes;
    return combined
      .filter((q) => q && q.trim().length > 0)
      .sort((a, b) => b.length - a.length);
  }, [highlightedQuotes, pinnedQuotes]);

  const matchedSegmentIds = useMemo(() => {
    if (activeQuotes.length === 0) return new Set<string>();
    const ids = new Set<string>();
    segments.forEach((seg) => {
      const lower = seg.text.toLowerCase();
      if (activeQuotes.some((q) => lower.includes(q.toLowerCase().trim()))) {
        ids.add(seg.id);
      }
    });
    return ids;
  }, [segments, activeQuotes]);

  useEffect(() => {
    if (status === 'RECORDING' && (segments.length > 0 || interimTranscript)) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [segments.length, interimTranscript, status]);

  useEffect(() => {
    if (matchedSegmentIds.size === 0) return;
    const firstId = Array.from(matchedSegmentIds)[0];
    const targetEl = segmentRefs.current[firstId];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [matchedSegmentIds]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowJumpBottom(distanceFromBottom > 140 && segments.length > 4);
  };

  const filteredSegments = useMemo(() => {
    return segments.filter((seg) => {
      if (speakerFilter !== 'ALL' && seg.speaker !== speakerFilter) return false;
      if (
        searchQuery.trim() &&
        !seg.text.toLowerCase().includes(searchQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [segments, speakerFilter, searchQuery]);

  const renderSegmentText = (text: string) => {
    const query = searchQuery.trim();
    const termsToHighlight = activeQuotes.length > 0 ? activeQuotes : query ? [query] : [];

    if (termsToHighlight.length === 0) return text;

    const lowerText = text.toLowerCase();
    for (const term of termsToHighlight) {
      const cleanTerm = term.trim();
      if (!cleanTerm) continue;
      const idx = lowerText.indexOf(cleanTerm.toLowerCase());
      if (idx !== -1) {
        const before = text.slice(0, idx);
        const match = text.slice(idx, idx + cleanTerm.length);
        const after = text.slice(idx + cleanTerm.length);
        return (
          <>
            {before}
            <mark className="evidence-mark font-medium">{match}</mark>
            {after}
          </>
        );
      }
    }
    return text;
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    onAppendSegment(manualSpeaker, manualText);
    setManualText('');
    window.setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 50);
  };

  const handleInsertMacro = (macroText: string) => {
    onAppendSegment(Speaker.DOCTOR, macroText);
    window.setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 50);
  };

  const statusMeta: Record<ProcessingStatus, { label: string; tone: string }> = {
    IDLE: { label: '等待问诊', tone: 'text-slate-500' },
    RECORDING: {
      label: `${captureMode === 'microphone' ? '麦克风实时转写' : '问诊采集中'} ${formatDuration(
        elapsedSeconds
      )}`,
      tone: 'text-rose-700',
    },
    PAUSED: { label: `已暂停 ${formatDuration(elapsedSeconds)}`, tone: 'text-amber-700' },
    PROCESSING: { label: '语音已封存 · 解析中', tone: 'text-teal-700' },
    COMPLETED: { label: `已采集 · ${segments.length} 条记录`, tone: 'text-emerald-700' },
  };

  const hasEvidenceFocus = activeQuotes.length > 0 && matchedSegmentIds.size > 0;

  return (
    <section className="flex flex-col h-full min-h-0 bg-white rounded-xl border border-slate-200/90 overflow-hidden">
      {/* Header Row 1 */}
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0 bg-white">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 whitespace-nowrap">问诊实时转录</h2>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <div
            className={`flex items-center gap-1.5 text-xs font-medium font-mono-tabular truncate ${statusMeta[status].tone}`}
          >
            {status === 'RECORDING' && (
              <span className="inline-flex items-end gap-[2px] h-3 mr-0.5 shrink-0" aria-hidden="true">
                <span className="w-[2px] h-full bg-rose-600 rounded-full wave-bar" style={{ animationDelay: '0ms' }} />
                <span className="w-[2px] h-full bg-rose-600 rounded-full wave-bar" style={{ animationDelay: '180ms' }} />
                <span className="w-[2px] h-full bg-rose-600 rounded-full wave-bar" style={{ animationDelay: '340ms' }} />
              </span>
            )}
            <span className="truncate">{statusMeta[status].label}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {status === 'RECORDING' && captureMode === 'simulation' && (
            <>
              <button
                type="button"
                onClick={onToggleSpeed}
                className="px-2 py-1 text-[11px] font-mono-tabular font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                title="切换模拟语速"
              >
                {playbackSpeed}x
              </button>
              <button
                type="button"
                onClick={onStepNext}
                className="p-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                title="立即推进下一句对话"
                aria-label="下一句"
              >
                <SkipForward size={13} />
              </button>
            </>
          )}

          {/* Speaker Segmented Filter */}
          <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg">
            {(
              [
                { id: 'ALL', label: '全部' },
                { id: Speaker.DOCTOR, label: '医生' },
                { id: Speaker.PATIENT, label: '患者' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSpeakerFilter(item.id)}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  speakerFilter === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Header Row 2: Live Search & Pinned Evidence Banner */}
      {segments.length > 0 && (
        <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="检索症状、药物或关键体征..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200/90 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="清除搜索"
              >
                <X size={13} />
              </button>
            )}
          </div>
          {pinnedQuotes.length > 0 && (
            <button
              type="button"
              onClick={onClearPin}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
            >
              <span>已锁定溯源 ({matchedSegmentIds.size})</span>
              <X size={12} />
            </button>
          )}
        </div>
      )}

      {/* Scrollable Conversation Timeline */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-2.5 relative"
      >
        {segments.length === 0 && !interimTranscript ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-8 max-w-sm mx-auto">
            <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-700 mb-3.5">
              <Mic size={20} />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              准备接诊：{patient.name}
            </h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              开启环境聆听后，系统将实时分离医患声纹、触发临床决策预警，并在病历生成后支持点击原文与病历双向对照核验。
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-5">
              <button
                type="button"
                onClick={onStartRecording}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
              >
                {captureMode === 'microphone' ? '启动麦克风采集' : '开始模拟聆听'}
              </button>
              <button
                type="button"
                onClick={onStartDemo}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sparkles size={13} className="text-teal-700" />
                载入完整示例问诊
              </button>
            </div>
          </div>
        ) : filteredSegments.length === 0 && !interimTranscript ? (
          <div className="py-16 text-center text-xs text-slate-500">
            未找到匹配当前筛选条件的对话内容。
          </div>
        ) : (
          <>
            {filteredSegments.map((segment) => {
              const isDoctor = segment.speaker === Speaker.DOCTOR;
              const isMatched = matchedSegmentIds.has(segment.id);
              const citations = citedByNoteMap[segment.id] || [];

              return (
                <div
                  key={segment.id}
                  ref={(el) => {
                    segmentRefs.current[segment.id] = el;
                  }}
                  className={`rounded-lg px-3.5 py-3 transition-all duration-150 ${
                    segment.isNew ? 'animate-surface-enter' : ''
                  } ${
                    isMatched
                      ? 'bg-amber-50/80 ring-1 ring-amber-300/90'
                      : isDoctor
                      ? 'bg-slate-50/85 border border-slate-100'
                      : 'bg-white border border-slate-200/75'
                  } ${hasEvidenceFocus && !isMatched ? 'opacity-45' : 'opacity-100'}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 text-xs min-w-0">
                      <span
                        className={`font-semibold whitespace-nowrap ${
                          isDoctor ? 'text-teal-800' : 'text-slate-900'
                        }`}
                      >
                        {isDoctor ? DOCTOR_PROFILE.name : `${patient.name.split(' ')[0]} (患者)`}
                      </span>
                      {isMatched ? (
                        <>
                          <span className="text-amber-400" aria-hidden="true">·</span>
                          <span className="text-[11px] font-medium text-amber-800 whitespace-nowrap">
                            病历溯源定位
                          </span>
                        </>
                      ) : citations.length > 0 ? (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onSelectCitationInNote(citations[0])}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
                            title={`点击跳转至右侧病历对应句子（${citations[0].sectionTitle}）`}
                          >
                            <Link2 size={11} />
                            <span>病历引用 ({citations.length})</span>
                          </button>
                        </>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono-tabular shrink-0">
                      {segment.timestamp}
                    </span>
                  </div>
                  <p className="text-[14px] text-slate-700 leading-[1.65]">
                    {renderSegmentText(segment.text)}
                  </p>
                </div>
              );
            })}

            {interimTranscript && (
              <div className="rounded-lg px-3.5 py-2.5 bg-teal-50/50 border border-dashed border-teal-300 text-xs text-teal-900">
                <div className="text-[11px] font-medium text-teal-700 mb-0.5">正在实时识别...</div>
                <p className="text-[13px] leading-relaxed">{interimTranscript}</p>
              </div>
            )}
          </>
        )}
        <div ref={bottomRef} className="h-1" />

        {showJumpBottom && (
          <button
            type="button"
            onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })}
            className="sticky bottom-2 left-1/2 -translate-x-1/2 mx-auto flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-md hover:bg-slate-800 transition-colors"
          >
            <ArrowDown size={13} />
            回到底部
          </button>
        )}
      </div>

      {/* Bottom Clinical Exam Macros + Quick Append Bar */}
      <div className="border-t border-slate-100 bg-slate-50/60 shrink-0">
        {patient.preVisitBrief.examMacros.length > 0 && (
          <div className="px-3.5 pt-2 pb-1 flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
            <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
              快捷查体宏：
            </span>
            {patient.preVisitBrief.examMacros.map((macro) => (
              <button
                key={macro.label}
                type="button"
                onClick={() => handleInsertMacro(macro.text)}
                className="px-2 py-0.5 text-[11px] font-medium text-slate-600 bg-white border border-slate-200/90 hover:border-teal-600 hover:text-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                title={macro.text}
              >
                {macro.label}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleManualSubmit} className="px-3.5 py-2 flex items-center gap-2">
          <select
            value={manualSpeaker}
            onChange={(e) => setManualSpeaker(e.target.value as Speaker)}
            aria-label="发言人"
            className="text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-teal-600 cursor-pointer shrink-0"
          >
            <option value={Speaker.DOCTOR}>医生补充</option>
            <option value={Speaker.PATIENT}>患者口述</option>
          </select>
          <input
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="补充体格检查或口述信息（回车即时加入并检测 CDS）..."
            className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 transition-all"
          />
          <button
            type="submit"
            disabled={!manualText.trim()}
            className="p-2 rounded-lg text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 transition-colors shrink-0"
            aria-label="追加对话"
          >
            <Send size={14} />
          </button>
        </form>
      </div>
    </section>
  );
};

export default TranscriptPanel;
