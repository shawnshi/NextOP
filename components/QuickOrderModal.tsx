import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Check,
  Pill,
  Activity,
  Syringe,
  AlertTriangle,
  Stethoscope,
  ArrowRight,
  ShieldAlert,
  Info,
} from 'lucide-react';
import {
  PatientProfile,
  InstitutionalRuleItem,
  OrderCatalogItem,
} from '../types';
import { ORDER_CATALOG } from '../constants';

interface QuickOrderModalProps {
  patient: PatientProfile;
  isOpen: boolean;
  initialSelectedIds: string[];
  institutionRules: InstitutionalRuleItem[];
  signedOrderIds: string[];
  onClose: () => void;
  onSign: (orders: OrderCatalogItem[]) => void;
}

interface RuleViolation {
  id: string;
  orderId: string;
  orderName: string;
  title: string;
  message: string;
  severity: 'hard-stop' | 'advisory';
  replacementOrderId?: string;
  replacementLabel?: string;
}

const CATEGORY_ICON: Record<OrderCatalogItem['category'], React.ElementType> = {
  lab: Syringe,
  imaging: Activity,
  medication: Pill,
  procedure: Stethoscope,
};

const QuickOrderModal: React.FC<QuickOrderModalProps> = ({
  patient,
  isOpen,
  initialSelectedIds,
  institutionRules,
  signedOrderIds,
  onClose,
  onSign,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | OrderCatalogItem['category']>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (isOpen) {
      setSelectedIds(Array.from(new Set(initialSelectedIds)));
      setSearchQuery('');
      setCategoryFilter('all');
    }
  }, [isOpen, initialSelectedIds]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const selectedOrders = useMemo(
    () => ORDER_CATALOG.filter((o) => selectedIds.includes(o.id)),
    [selectedIds]
  );

  // Real-time deterministic Institutional Rule Engine + Context-Aware Allergy Interceptor
  const violations = useMemo<RuleViolation[]>(() => {
    const found: RuleViolation[] = [];
    const enabledRules = institutionRules.filter((r) => r.enabled);

    selectedOrders.forEach((order) => {
      // 1. Patient Allergy / Intolerance Cross-Check with smart substitution
      if (
        order.allergyClass &&
        patient.allergies.some((a) => a.includes(order.allergyClass!))
      ) {
        const isAspirin = order.allergyClass === '阿司匹林';
        found.push({
          id: `allergy-${order.id}`,
          orderId: order.id,
          orderName: order.name,
          title: `高危禁忌拦截：${order.allergyClass}过敏 / 不耐受`,
          message: isAspirin
            ? `患者 EMR 记录存在阿司匹林消化道出血禁忌，严禁签署「${order.name}」，建议使用氯吡格雷替代。`
            : `患者 EMR 记录存在“${order.allergyClass}”过敏史，严禁签署「${order.name}」。`,
          severity: 'hard-stop',
          replacementOrderId: isAspirin ? 'ord-clopidogrel' : undefined,
          replacementLabel: isAspirin ? '硫酸氢氯吡格雷片 75mg' : undefined,
        });
      }

      // 2. Institutional Rules Engine with context-aware knee MRI vs brain MRI substitution
      enabledRules.forEach((rule) => {
        if (!rule.triggerKeyword) return;
        const kw = rule.triggerKeyword.toLowerCase();
        if (order.name.toLowerCase().includes(kw)) {
          if (order.allergyClass && rule.triggerKeyword.includes('阿莫西林')) return;

          const isKneeMri = order.id === 'ord-knee-mri';
          found.push({
            id: `${rule.id}-${order.id}`,
            orderId: order.id,
            orderName: order.name,
            title: rule.title,
            message: rule.description,
            severity: rule.severity,
            replacementOrderId: isKneeMri ? 'ord-knee-xray' : rule.replacementOrderId,
            replacementLabel: isKneeMri ? '右膝关节 X 线正侧位片' : rule.replacementLabel,
          });
        }
      });
    });

    return found;
  }, [selectedOrders, institutionRules, patient.allergies]);

  const hasHardStop = violations.some((v) => v.severity === 'hard-stop');

  const filteredOrders = useMemo(() => {
    return ORDER_CATALOG.filter((order) => {
      if (categoryFilter !== 'all' && order.category !== categoryFilter) return false;
      if (
        searchQuery.trim() &&
        !order.name.toLowerCase().includes(searchQuery.trim().toLowerCase()) &&
        !order.code.toLowerCase().includes(searchQuery.trim().toLowerCase()) &&
        !(order.spec || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [categoryFilter, searchQuery]);

  if (!isOpen) return null;

  const toggleOrder = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const applySmartSubstitution = (removeId: string, addId?: string) => {
    setSelectedIds((prev) => {
      const without = prev.filter((id) => id !== removeId);
      if (addId && !without.includes(addId)) {
        return [...without, addId];
      }
      return without;
    });
  };

  const handleSign = () => {
    if (selectedOrders.length === 0 || hasHardStop) return;
    onSign(selectedOrders);
    onClose();
  };

  const hasRealAllergies =
    patient.allergies.length > 0 && !patient.allergies[0].includes('无已知');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              智能医嘱开立与合规核验 (CPOE)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              患者：{patient.name} · <span className="font-mono-tabular">{patient.id}</span> · 过敏/禁忌：
              <span className={hasRealAllergies ? 'text-rose-700 font-medium' : 'text-slate-600'}>
                {patient.allergies.join('、')}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="关闭窗口"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search & Category Filters */}
        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/70 space-y-2.5 shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="搜索医嘱名称或编码（试试搜索 MRI、依那普利、阿司匹林、阿莫西林 体验实时拦截）..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-200/60 p-0.5 rounded-lg w-fit">
            {(
              [
                { id: 'all', label: '全部项目' },
                { id: 'imaging', label: '检查' },
                { id: 'lab', label: '检验' },
                { id: 'medication', label: '用药' },
                { id: 'procedure', label: '护理评估' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  categoryFilter === cat.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Order Catalog List */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
          <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
            {filteredOrders.map((order) => {
              const isSelected = selectedIds.includes(order.id);
              const alreadySigned = signedOrderIds.includes(order.id);
              const Icon = CATEGORY_ICON[order.category];
              const orderHasViolation = violations.some((v) => v.orderId === order.id);

              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => toggleOrder(order.id)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                    orderHasViolation
                      ? 'bg-rose-50/70 hover:bg-rose-50'
                      : isSelected
                      ? 'bg-teal-50/60 hover:bg-teal-50/80'
                      : 'bg-white hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        orderHasViolation
                          ? 'bg-rose-100 text-rose-700'
                          : isSelected
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Icon size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {order.name}
                        </span>
                        {alreadySigned && (
                          <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                            · 本诊次已签署
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                        <span>{order.categoryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{order.code}</span>
                        {order.spec && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{order.spec}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
                      orderHasViolation
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : isSelected
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'border-slate-300 text-transparent bg-white'
                    }`}
                  >
                    <Check size={13} />
                  </div>
                </button>
              );
            })}
            {filteredOrders.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500">
                未找到匹配 “{searchQuery}” 的医嘱项目。
              </div>
            )}
          </div>
        </div>

        {/* Real-time Institutional & Safety Interception Banner */}
        {violations.length > 0 && (
          <div className="px-6 py-3.5 bg-rose-50/90 border-t border-rose-200/80 space-y-2.5 max-h-48 overflow-y-auto shrink-0 animate-surface-enter">
            {violations.map((v) => (
              <div key={v.id} className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-2.5 min-w-0">
                  {v.severity === 'hard-stop' ? (
                    <ShieldAlert size={16} className="text-rose-700 shrink-0 mt-0.5" />
                  ) : (
                    <Info size={16} className="text-amber-700 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-rose-900">
                      {v.severity === 'hard-stop' ? '硬性拦截' : '合规提醒'} · {v.title}
                    </div>
                    <p className="text-xs text-rose-800/90 mt-0.5 leading-relaxed">{v.message}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {v.replacementOrderId && v.replacementLabel ? (
                    <button
                      type="button"
                      onClick={() => applySmartSubstitution(v.orderId, v.replacementOrderId)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>替换为 {v.replacementLabel}</span>
                      <ArrowRight size={12} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => applySmartSubstitution(v.orderId)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-rose-800 bg-white border border-rose-300 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap"
                    >
                      移除冲突项
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-slate-600">
            已勾选 <strong className="font-mono-tabular text-slate-900">{selectedOrders.length}</strong> 项医嘱
            {hasHardStop && (
              <span className="ml-2 text-rose-700 font-medium inline-flex items-center gap-1">
                <AlertTriangle size={12} />
                请先解决上方硬性拦截项
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSign}
              disabled={selectedOrders.length === 0 || hasHardStop}
              className="px-5 py-2 text-xs font-semibold rounded-lg transition-colors bg-teal-700 text-white hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed flex items-center gap-1.5 whitespace-nowrap"
            >
              <Check size={14} />
              <span>确认并签署医嘱</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuickOrderModal;
