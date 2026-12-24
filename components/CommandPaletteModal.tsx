import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  User,
  ShieldCheck,
  FileText,
  Mic,
  Sparkles,
  Plus,
  ArrowRight,
  Stethoscope,
} from 'lucide-react';
import { PatientProfile, Specialty } from '../types';
import { ORDER_CATALOG, SPECIALTY_META } from '../constants';

interface CommandPaletteModalProps {
  isOpen: boolean;
  patients: PatientProfile[];
  activePatientId: string;
  onClose: () => void;
  onSelectPatient: (id: string) => void;
  onSelectSpecialty: (spec: Specialty) => void;
  onOpenEMR: () => void;
  onOpenRules: () => void;
  onOpenOrderWithId: (orderId: string) => void;
  onStartRecording: () => void;
  onLoadDemo: () => void;
}

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  keywords: string;
  icon: React.ElementType;
  action: () => void;
}

const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  patients,
  activePatientId,
  onClose,
  onSelectPatient,
  onSelectSpecialty,
  onOpenEMR,
  onOpenRules,
  onOpenOrderWithId,
  onStartRecording,
  onLoadDemo,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      {
        id: 'act-record',
        group: '工作流操作',
        label: '开始 / 结束环境语音采集',
        hint: '启动聆听或完成本诊次病历生成',
        keywords: '录音 语音 开始 聆听 record mic',
        icon: Mic,
        action: onStartRecording,
      },
      {
        id: 'act-demo',
        group: '工作流操作',
        label: '一键载入当前患者完整问诊并生成病历',
        hint: '快速演示全链路临床工作流',
        keywords: '示例 演示 载入 生成 demo',
        icon: Sparkles,
        action: onLoadDemo,
      },
      {
        id: 'act-emr',
        group: '工作流操作',
        label: '打开完整患者电子病历 (EMR)',
        hint: '查看过敏史、体征趋势、长期用药与历史就诊',
        keywords: 'emr 病历 档案 患者 历史',
        icon: FileText,
        action: onOpenEMR,
      },
      {
        id: 'act-rules',
        group: '工作流操作',
        label: '配置医疗机构临床规则引擎',
        hint: '管理院内药事缺货、设备停机与质控拦截规则',
        keywords: '规则 机构 拦截 药事 设备 mri',
        icon: ShieldCheck,
        action: onOpenRules,
      },
    ];

    patients.forEach((p) => {
      list.push({
        id: `pt-${p.id}`,
        group: '切换今日门诊队列患者',
        label: `${p.name} · ${p.visitTime} ${p.visitType}`,
        hint:
          p.id === activePatientId
            ? `当前接诊中 · ${p.chiefComplaint}`
            : p.chiefComplaint,
        keywords: `${p.name} ${p.id} ${p.chiefComplaint} ${p.visitType}`,
        icon: User,
        action: () => onSelectPatient(p.id),
      });
    });

    (['Primary Care', 'Cardiology', 'Orthopedics'] as Specialty[]).forEach((spec) => {
      list.push({
        id: `spec-${spec}`,
        group: '切换专科视角模板',
        label: `切换至 ${SPECIALTY_META[spec].label}`,
        hint: SPECIALTY_META[spec].focusSummary,
        keywords: `${spec} ${SPECIALTY_META[spec].label} ${SPECIALTY_META[spec].shortLabel} 科室 专科`,
        icon: Stethoscope,
        action: () => onSelectSpecialty(spec),
      });
    });

    ORDER_CATALOG.slice(0, 10).forEach((ord) => {
      list.push({
        id: `ord-${ord.id}`,
        group: '快捷开立临床医嘱',
        label: `开具 ${ord.name}`,
        hint: `${ord.categoryLabel} · ${ord.code}${ord.spec ? ` · ${ord.spec}` : ''}`,
        keywords: `${ord.name} ${ord.code} ${ord.categoryLabel} 医嘱 开立`,
        icon: Plus,
        action: () => onOpenOrderWithId(ord.id),
      });
    });

    return list;
  }, [
    patients,
    activePatientId,
    onStartRecording,
    onLoadDemo,
    onOpenEMR,
    onOpenRules,
    onSelectPatient,
    onSelectSpecialty,
    onOpenOrderWithId,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 10);
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].action();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-900/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
          <Search size={16} className="text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="输入患者姓名、检查/用药名称、专科或临床指令..."
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
          />
          <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">ESC 关闭</span>
        </div>

        <div className="max-h-[380px] overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              未找到与 “{query}” 匹配的临床指令或医嘱。
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              return (
                <React.Fragment key={item.id}>
                  {item.group !== prevGroup && (
                    <div className="px-4 pt-2.5 pb-1 text-[11px] font-semibold text-slate-400">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => {
                      item.action();
                      onClose();
                    }}
                    className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-teal-50/80 text-teal-950' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <Icon size={14} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {item.hint}
                        </div>
                      </div>
                    </div>
                    {isSelected && <ArrowRight size={13} className="text-teal-700 shrink-0" />}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between text-[11px] text-slate-400">
          <span>↑↓ 选择 · Enter 执行</span>
          <span>全局临床快捷指令</span>
        </div>
      </div>
    </div>
  );
};

export default CommandPaletteModal;
