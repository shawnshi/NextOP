import React, { useState, useEffect } from 'react';
import { InstitutionalRuleItem, RuleCategory } from '../types';
import { INSTITUTION_NAME } from '../constants';
import { X, ShieldCheck, Plus, Trash2, AlertTriangle, Info } from 'lucide-react';

interface InstitutionRulesModalProps {
  isOpen: boolean;
  rules: InstitutionalRuleItem[];
  onClose: () => void;
  onToggleRule: (id: string) => void;
  onAddRule: (rule: Omit<InstitutionalRuleItem, 'id' | 'enabled'>) => void;
  onDeleteRule: (id: string) => void;
}

const CATEGORY_LABELS: Record<RuleCategory, string> = {
  formulary: '院内药事目录',
  equipment: '设备与资源约束',
  guideline: '临床质控规范',
};

const InstitutionRulesModal: React.FC<InstitutionRulesModalProps> = ({
  isOpen,
  rules,
  onClose,
  onToggleRule,
  onAddRule,
  onDeleteRule,
}) => {
  const [filter, setFilter] = useState<'all' | RuleCategory>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<RuleCategory>('guideline');
  const [severity, setSeverity] = useState<'hard-stop' | 'advisory'>('hard-stop');
  const [triggerKeyword, setTriggerKeyword] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredRules =
    filter === 'all' ? rules : rules.filter((r) => r.category === filter);

  const enabledCount = rules.filter((r) => r.enabled).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    onAddRule({
      title: title.trim(),
      category,
      severity,
      triggerKeyword: triggerKeyword.trim() || undefined,
      description: description.trim(),
    });
    setTitle('');
    setTriggerKeyword('');
    setDescription('');
    setShowAddForm(false);
  };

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
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-teal-700 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900">
                机构临床规则引擎
              </h2>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-xs text-slate-500">{INSTITUTION_NAME}</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              已启用 <strong className="font-mono-tabular text-slate-800">{enabledCount}/{rules.length}</strong> 条规则 · 实时作用于 AI 病历生成 (RAG) 与 CPOE 医嘱签署拦截
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
            aria-label="关闭窗口"
          >
            <X size={18} />
          </button>
        </div>

        {/* Filter & Add Toolbar */}
        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 bg-slate-200/60 p-0.5 rounded-lg">
            {(
              [
                { id: 'all', label: '全部规则' },
                { id: 'formulary', label: '药事目录' },
                { id: 'equipment', label: '设备约束' },
                { id: 'guideline', label: '质控规范' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200/80 hover:bg-teal-100 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus size={14} />
            <span>{showAddForm ? '收起表单' : '新增自定义规则'}</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-3">
          {showAddForm && (
            <form
              onSubmit={handleSubmit}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 mb-2 animate-surface-enter"
            >
              <div className="text-xs font-semibold text-slate-900">配置新的院内质控/资源规则</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    规则名称
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="如：二甲双胍肾功能监测规范"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    医嘱拦截关键词（可选）
                  </label>
                  <input
                    type="text"
                    value={triggerKeyword}
                    onChange={(e) => setTriggerKeyword(e.target.value)}
                    placeholder="如：MRI、依那普利、二甲双胍"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    规则类别
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as RuleCategory)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  >
                    <option value="formulary">院内药事目录</option>
                    <option value="equipment">设备与资源约束</option>
                    <option value="guideline">临床质控规范</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    执行级别
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as 'hard-stop' | 'advisory')}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  >
                    <option value="hard-stop">硬性拦截（禁止直接签署）</option>
                    <option value="advisory">临床提示（允许医生确认后签署）</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  规则说明与替代方案
                </label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="详细描述限制原因及推荐替代医嘱，AI 病历与医嘱拦截器将自动引用此说明。"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  保存并立即生效
                </button>
              </div>
            </form>
          )}

          {filteredRules.map((rule) => (
            <div
              key={rule.id}
              className={`p-4 rounded-xl border transition-colors ${
                rule.enabled
                  ? 'bg-white border-slate-200/90'
                  : 'bg-slate-50/70 border-slate-200/60 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 text-sm">{rule.title}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-500">{CATEGORY_LABELS[rule.category]}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        rule.severity === 'hard-stop' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      {rule.severity === 'hard-stop' ? (
                        <AlertTriangle size={12} />
                      ) : (
                        <Info size={12} />
                      )}
                      {rule.severity === 'hard-stop' ? '硬性拦截' : '临床提醒'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{rule.description}</p>
                  {(rule.triggerKeyword || rule.replacementLabel) && (
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500">
                      {rule.triggerKeyword && (
                        <span>
                          触发词：<code className="font-mono-tabular text-slate-800 font-medium">{rule.triggerKeyword}</code>
                        </span>
                      )}
                      {rule.replacementLabel && (
                        <span>
                          推荐替代：<strong className="text-teal-800 font-medium">{rule.replacementLabel}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.enabled}
                    onClick={() => onToggleRule(rule.id)}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                      rule.enabled ? 'bg-teal-700' : 'bg-slate-300'
                    }`}
                    title={rule.enabled ? '点击停用此规则' : '点击启用此规则'}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        rule.enabled ? 'translate-x-[18px]' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  {!rule.id.startsWith('rule-') && (
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md transition-colors"
                      aria-label="删除自定义规则"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>规则变更将在下一次病历重生成与实时医嘱开立中即时生效。</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
          >
            完成配置
          </button>
        </div>
      </div>
    </div>
  );
};

export default InstitutionRulesModal;
