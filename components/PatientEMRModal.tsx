import React, { useEffect, useState } from 'react';
import { X, AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { PatientProfile, SignedOrderRecord } from '../types';

interface PatientEMRModalProps {
  patient: PatientProfile;
  isOpen: boolean;
  signedOrders: SignedOrderRecord[];
  onClose: () => void;
  onOrderCareGap: (orderId: string) => void;
}

const PatientEMRModal: React.FC<PatientEMRModalProps> = ({
  patient,
  isOpen,
  signedOrders,
  onClose,
  onOrderCareGap,
}) => {
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [patient.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const signedOrderIds = new Set(signedOrders.map((o) => o.orderId));
  const hasRealAllergies =
    patient.allergies.length > 0 && !patient.allergies[0].includes('无已知');

  const bpStatusText =
    patient.vitals.bpStatus === 'low'
      ? 'mmHg · 偏低'
      : patient.vitals.bpStatus === 'high'
      ? 'mmHg · 偏高'
      : 'mmHg · 正常';

  const bpToneClass =
    patient.vitals.bpStatus === 'normal' ? 'text-slate-900' : 'text-rose-700';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-5xl h-[86vh] flex flex-col overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 bg-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            {!avatarError ? (
              <img
                src={patient.avatar}
                alt={patient.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-semibold text-sm flex items-center justify-center shrink-0">
                {patient.shortInitial}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 truncate">{patient.name}</h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                <span className="font-mono-tabular">{patient.id}</span>
                <span aria-hidden="true">·</span>
                <span>{patient.gender}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{patient.age} 岁</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">出生日期 {patient.dob}</span>
                <span aria-hidden="true">·</span>
                <span>{patient.visitType}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
            aria-label="关闭患者档案"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 bg-slate-50/50">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Safety & Vitals */}
            <div className="lg:col-span-4 space-y-5">
              {/* Allergies */}
              <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-3">
                <div
                  className={`flex items-center gap-2 text-xs font-semibold ${
                    hasRealAllergies ? 'text-rose-700' : 'text-slate-700'
                  }`}
                >
                  <AlertTriangle size={14} />
                  <span>过敏与药物禁忌</span>
                </div>
                {hasRealAllergies ? (
                  <div className="divide-y divide-slate-100">
                    {patient.allergies.map((allergy) => (
                      <div key={allergy} className="py-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">{allergy}</span>
                        <span className="text-rose-700 font-medium">严格禁忌</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">无已知药物或食物过敏史。</p>
                )}
              </div>

              {/* Vitals */}
              <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">本次分诊生命体征</h3>
                <div className="divide-y divide-slate-100 text-xs">
                  <div className="py-2.5 flex items-baseline justify-between">
                    <span className="text-slate-500">血压 (BP)</span>
                    <div className="text-right">
                      <span className={`text-base font-semibold font-mono-tabular ${bpToneClass}`}>
                        {patient.vitals.bp}
                      </span>
                      <span className="text-[11px] text-slate-500 ml-1">{bpStatusText}</span>
                    </div>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between">
                    <span className="text-slate-500">心率 (HR)</span>
                    <div>
                      <span className="text-base font-semibold font-mono-tabular text-slate-900">
                        {patient.vitals.hr}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">bpm</span>
                    </div>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between">
                    <span className="text-slate-500">体温 (T)</span>
                    <div>
                      <span className="text-base font-semibold font-mono-tabular text-slate-900">
                        {patient.vitals.temp}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">°C</span>
                    </div>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between">
                    <span className="text-slate-500">血氧饱和度 (SpO2)</span>
                    <span className="text-base font-semibold font-mono-tabular text-slate-900">
                      {patient.vitals.spo2}
                    </span>
                  </div>
                  <div className="pt-2.5 flex items-baseline justify-between">
                    <span className="text-slate-500">体重</span>
                    <div>
                      <span className="text-base font-semibold font-mono-tabular text-slate-900">
                        {patient.vitals.weight}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1">kg</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Care Gaps */}
              <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">预防性健康缺口追踪</h3>
                {patient.careGapItems.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {patient.careGapItems.map((gap) => {
                      const resolved = signedOrderIds.has(gap.recommendedOrderId);
                      return (
                        <div key={gap.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">{gap.title}</span>
                            {resolved ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                <CheckCircle2 size={12} />
                                已开立
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium text-amber-700">
                                {gap.overdueLabel}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">{gap.detail}</p>
                          {!resolved && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOrderCareGap(gap.recommendedOrderId);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:text-teal-900"
                            >
                              <Plus size={12} />
                              <span>直接开具 {gap.recommendedOrderName}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">当前无逾期健康维护缺口。</p>
                )}
              </div>
            </div>

            {/* Right Column: Problems, Meds, Encounters */}
            <div className="lg:col-span-8 space-y-5">
              {/* Active Problems */}
              <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">活动性诊断问题列表</h3>
                <div className="divide-y divide-slate-100">
                  {patient.activeProblems.map((prob) => (
                    <div
                      key={prob.name}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-baseline justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-900">{prob.name}</div>
                        <div className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                          记录时间 {prob.diagnosedAt}
                        </div>
                      </div>
                      <span className="text-xs text-slate-500">{prob.status}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Current Medications */}
              <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">当前长期用药清单</h3>
                {patient.currentMeds.length > 0 ? (
                  <div className="overflow-x-auto border border-slate-200/80 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-500 font-semibold">
                          <th className="py-2.5 px-3.5">药品名称</th>
                          <th className="py-2.5 px-3.5">单次剂量</th>
                          <th className="py-2.5 px-3.5">频次</th>
                          <th className="py-2.5 px-3.5 text-right">启用日期</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {patient.currentMeds.map((med) => (
                          <tr key={med.name} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3.5 font-semibold text-slate-900">
                              {med.name}
                            </td>
                            <td className="py-2.5 px-3.5 font-mono-tabular text-slate-700">
                              {med.dose}
                            </td>
                            <td className="py-2.5 px-3.5 text-slate-600">{med.frequency}</td>
                            <td className="py-2.5 px-3.5 text-right font-mono-tabular text-slate-500">
                              {med.startedAt}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">患者目前无长期规律用药。</p>
                )}
              </div>

              {/* Encounter Timeline + Current Session Signed Orders */}
              <div className="bg-white p-5 rounded-xl border border-slate-200/90 space-y-4">
                <h3 className="text-xs font-semibold text-slate-900">近期就诊与本次已签署医嘱</h3>
                <div className="space-y-4 divide-y divide-slate-100">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-teal-800">今日门诊 · {patient.visitTime}</span>
                      <span aria-hidden="true">·</span>
                      <span>主诉：{patient.chiefComplaint}</span>
                    </div>
                    {signedOrders.length > 0 ? (
                      <div className="pt-1 space-y-1">
                        {signedOrders.map((ord) => (
                          <div
                            key={ord.id}
                            className="flex items-center justify-between text-xs py-1 text-slate-700"
                          >
                            <span className="font-medium">
                              {ord.name} ·{' '}
                              <span className="text-slate-500 font-normal">
                                {ord.categoryLabel}
                              </span>
                            </span>
                            <span className="font-mono-tabular text-emerald-700">
                              已签署 {ord.signedAt}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">本诊次尚未签署新医嘱。</p>
                    )}
                  </div>

                  {patient.pastEncounters.map((enc) => (
                    <div key={`${enc.date}-${enc.type}`} className="pt-4 space-y-1">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono-tabular">{enc.date}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {enc.department} · {enc.type}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{enc.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PatientEMRModal;
