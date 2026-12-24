import { useState, useRef, useEffect, useCallback } from 'react';
import {
  TranscriptSegment,
  ProcessingStatus,
  NoteData,
  Specialty,
  CDSAlert,
  PatientProfile,
  InstitutionalRuleItem,
  Speaker,
  CaptureMode,
  PatientEncounterSnapshot,
  SignedOrderRecord,
} from '../types';
import { generateClinicalNote } from '../services/geminiService';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const createEmptySnapshot = (patient: PatientProfile): PatientEncounterSnapshot => ({
  status: 'IDLE',
  segments: [],
  noteData: null,
  errorMessage: null,
  specialty: patient.recommendedSpecialty,
  generatedSpecialty: null,
  cdsAlerts: [],
  elapsedSeconds: 0,
  signedOrders: [],
  isNoteSigned: false,
  noteSignedAt: null,
});

const detectCDSAlerts = (
  text: string,
  existingIds: Set<string>,
  patient: PatientProfile
): CDSAlert[] => {
  const alerts: CDSAlert[] = [];

  if (
    (text.includes('胸闷') || text.includes('胸痛') || text.includes('压了块石头')) &&
    !existingIds.has('ecg')
  ) {
    existingIds.add('ecg');
    alerts.push({
      id: 'ecg',
      title: '胸闷/胸痛急性心电排查',
      description: '患者主诉胸前区压迫或胸闷感，建议立即开具 12 导联心电图 (ECG) 排除急性心肌缺血。',
      type: 'warning',
      recommendedOrderId: 'ord-ecg',
      recommendedOrderLabel: '开具 12 导联心电图',
      sourceQuote: text.includes('压了块石头') ? '压了块石头' : text.includes('胸痛') ? '胸痛' : '胸闷',
    });
  }

  if (
    (text.includes('压了块石头') || text.includes('左边肩膀') || text.includes('劳力性')) &&
    !existingIds.has('troponin')
  ) {
    existingIds.add('troponin');
    alerts.push({
      id: 'troponin',
      title: 'ACS 风险分层 — 肌钙蛋白急查',
      description: '劳力性胸骨后闷痛伴左肩放射酸胀，建议加测高敏肌钙蛋白 I (hs-cTnI) 排除不稳定心绞痛/NSTEMI。',
      type: 'warning',
      recommendedOrderId: 'ord-troponin',
      recommendedOrderLabel: '开具高敏肌钙蛋白 I',
      sourceQuote: text.includes('左边肩膀') ? '左边肩膀' : '压了块石头',
    });
  }

  if (
    (text.includes('阿司匹林') && (text.includes('黑便') || text.includes('不耐受') || text.includes('胃出血'))) &&
    !existingIds.has('aspirin-alt')
  ) {
    existingIds.add('aspirin-alt');
    alerts.push({
      id: 'aspirin-alt',
      title: '抗血小板药物替代路径',
      description: '患者存在阿司匹林消化道出血禁忌，建议使用硫酸氢氯吡格雷 75mg 作为一线抗血小板替代。',
      type: 'info',
      recommendedOrderId: 'ord-clopidogrel',
      recommendedOrderLabel: '开具氯吡格雷 75mg',
      sourceQuote: '阿司匹林',
    });
  }

  if ((text.includes('头晕') || text.includes('90/60')) && !existingIds.has('ortho')) {
    existingIds.add('ortho');
    alerts.push({
      id: 'ortho',
      title: '直立性低血压临床评估',
      description: '站立头晕伴晨起血压 90/60 mmHg（较上次骤降），建议监测卧立位血压并评估赖诺普利减量。',
      type: 'warning',
      recommendedOrderId: 'ord-ortho-bp',
      recommendedOrderLabel: '添加卧立位血压监测',
      sourceQuote: text.includes('90/60') ? '90/60' : '头晕',
    });
  }

  if (text.includes('布洛芬') && !existingIds.has('nsaid')) {
    existingIds.add('nsaid');
    alerts.push({
      id: 'nsaid',
      title: 'NSAIDs + ACEI 肾血流风险',
      description: '患者合用布洛芬与赖诺普利可能增加急性肾损伤与高钾风险，建议复查综合代谢与电解质全套 (CMP)。',
      type: 'info',
      recommendedOrderId: 'ord-cmp',
      recommendedOrderLabel: '开具综合代谢检测 (CMP)',
      sourceQuote: '布洛芬',
    });
  }

  if (
    (text.includes('右膝') || text.includes('卡住') || text.includes('半月板') || text.includes('咔哒')) &&
    !existingIds.has('knee-xray')
  ) {
    existingIds.add('knee-xray');
    alerts.push({
      id: 'knee-xray',
      title: '膝关节急性外伤阶梯影像提示',
      description: '伴关节弹响及交锁感提示半月板/韧带损伤。因今日 MRI 维护，建议先开具右膝 X 线正侧位排除撕脱骨折。',
      type: 'warning',
      recommendedOrderId: 'ord-knee-xray',
      recommendedOrderLabel: '开具右膝 X 线正侧位片',
      sourceQuote: text.includes('咔哒') ? '咔哒' : text.includes('卡住') ? '卡住' : '右膝',
    });
  }

  if (
    (text.includes('肿起来') || text.includes('浮髌')) &&
    patient.recommendedSpecialty === 'Orthopedics' &&
    !existingIds.has('knee-brace')
  ) {
    existingIds.add('knee-brace');
    alerts.push({
      id: 'knee-brace',
      title: '急性关节积液保护与消炎方案',
      description: '急性肿胀期建议配合铰链支具制动、RICE 冰敷抬高，并评估短期非甾体消炎镇痛。',
      type: 'info',
      recommendedOrderId: 'ord-brace',
      recommendedOrderLabel: '开具右膝支具制动指导',
      sourceQuote: text.includes('浮髌') ? '浮髌' : '肿起来',
    });
  }

  return alerts;
};

export const useOutpatientWorkstation = (
  patients: PatientProfile[],
  institutionRules: InstitutionalRuleItem[]
) => {
  const [activePatientId, setActivePatientId] = useState<string>(patients[0].id);
  const [encounters, setEncounters] = useState<Record<string, PatientEncounterSnapshot>>(() => {
    const initial: Record<string, PatientEncounterSnapshot> = {};
    patients.forEach((p) => {
      initial[p.id] = createEmptySnapshot(p);
    });
    return initial;
  });

  const [captureMode, setCaptureMode] = useState<CaptureMode>('simulation');
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [micUnsupportedNote, setMicUnsupportedNote] = useState<string | null>(null);

  const activePatient =
    patients.find((p) => p.id === activePatientId) || patients[0];
  const current = encounters[activePatient.id] || createEmptySnapshot(activePatient);

  const simulationInterval = useRef<number | null>(null);
  const timerInterval = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const currentIndexRef = useRef<number>(0);
  const encountersRef = useRef(encounters);
  const activePatientRef = useRef(activePatient);
  const rulesRef = useRef(institutionRules);
  const speedRef = useRef(playbackSpeed);

  useEffect(() => {
    encountersRef.current = encounters;
  }, [encounters]);

  useEffect(() => {
    activePatientRef.current = activePatient;
  }, [activePatient]);

  useEffect(() => {
    rulesRef.current = institutionRules;
  }, [institutionRules]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  const updateEncounter = useCallback(
    (
      patientId: string,
      updater: (prev: PatientEncounterSnapshot) => PatientEncounterSnapshot
    ) => {
      setEncounters((prev) => {
        const targetPatient = patients.find((p) => p.id === patientId) || patients[0];
        const base = prev[patientId] || createEmptySnapshot(targetPatient);
        return {
          ...prev,
          [patientId]: updater(base),
        };
      });
    },
    [patients]
  );

  const stopAllCapture = useCallback(() => {
    if (simulationInterval.current) {
      clearInterval(simulationInterval.current);
      simulationInterval.current = null;
    }
    if (timerInterval.current) {
      clearInterval(timerInterval.current);
      timerInterval.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore already stopped
      }
      recognitionRef.current = null;
    }
    setInterimTranscript('');
  }, []);

  useEffect(() => {
    return () => stopAllCapture();
  }, [stopAllCapture]);

  const runGeneration = useCallback(
    async (
      patient: PatientProfile,
      sourceSegments: TranscriptSegment[],
      targetSpecialty?: Specialty
    ) => {
      const snap = encountersRef.current[patient.id] || createEmptySnapshot(patient);
      const activeSpec = targetSpecialty || snap.specialty;
      updateEncounter(patient.id, (prev) => ({
        ...prev,
        status: 'PROCESSING',
        errorMessage: null,
      }));

      try {
        const data = await generateClinicalNote(
          sourceSegments,
          patient,
          activeSpec,
          rulesRef.current
        );
        updateEncounter(patient.id, (prev) => ({
          ...prev,
          noteData: data,
          generatedSpecialty: activeSpec,
          status: 'COMPLETED',
          errorMessage: null,
        }));
      } catch (err) {
        console.error('Error generating note:', err);
        updateEncounter(patient.id, (prev) => ({
          ...prev,
          status: 'COMPLETED',
          errorMessage:
            err instanceof Error
              ? err.message
              : '无法生成临床病历，请稍后重试。',
        }));
      }
    },
    [updateEncounter]
  );

  const appendSegmentForPatient = useCallback(
    (patient: PatientProfile, speaker: Speaker, text: string, customTimestamp?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const timestamp = customTimestamp || new Date().toTimeString().slice(0, 8);
      const newSeg: TranscriptSegment = {
        id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        speaker,
        text: trimmed,
        timestamp,
        isNew: true,
      };
      updateEncounter(patient.id, (prev) => {
        const existingIds = new Set<string>(prev.cdsAlerts.map((a) => a.id));
        const newlyTriggered = detectCDSAlerts(trimmed, existingIds, patient);
        return {
          ...prev,
          segments: [...prev.segments, newSeg],
          cdsAlerts: newlyTriggered.length > 0 ? [...prev.cdsAlerts, ...newlyTriggered] : prev.cdsAlerts,
        };
      });
    },
    [updateEncounter]
  );

  const stopRecording = useCallback(() => {
    stopAllCapture();
    const patient = activePatientRef.current;
    const snap = encountersRef.current[patient.id] || createEmptySnapshot(patient);
    const sourceSegments = snap.segments.length > 0 ? snap.segments : patient.demoScript;

    if (snap.segments.length === 0) {
      const existingIds = new Set<string>();
      const alerts: CDSAlert[] = [];
      patient.demoScript.forEach((seg) => {
        alerts.push(...detectCDSAlerts(seg.text, existingIds, patient));
      });
      updateEncounter(patient.id, (prev) => ({
        ...prev,
        segments: patient.demoScript,
        cdsAlerts: alerts,
      }));
    }

    runGeneration(patient, sourceSegments);
  }, [stopAllCapture, updateEncounter, runGeneration]);

  const startSimulationLoop = useCallback(
    (patient: PatientProfile) => {
      stopAllCapture();

      timerInterval.current = window.setInterval(() => {
        updateEncounter(patient.id, (prev) => ({
          ...prev,
          elapsedSeconds: prev.elapsedSeconds + 1,
        }));
      }, 1000);

      const intervalMs = speedRef.current === 2 ? 1100 : 2200;
      simulationInterval.current = window.setInterval(() => {
        const idx = currentIndexRef.current;
        if (idx >= patient.demoScript.length) {
          stopRecording();
          return;
        }
        const nextSeg = { ...patient.demoScript[idx], isNew: true };
        updateEncounter(patient.id, (prev) => {
          const existingIds = new Set<string>(prev.cdsAlerts.map((a) => a.id));
          const newlyTriggered = detectCDSAlerts(nextSeg.text, existingIds, patient);
          return {
            ...prev,
            segments: [...prev.segments, nextSeg],
            cdsAlerts: newlyTriggered.length > 0 ? [...prev.cdsAlerts, ...newlyTriggered] : prev.cdsAlerts,
          };
        });
        currentIndexRef.current = idx + 1;
      }, intervalMs);
    },
    [stopAllCapture, updateEncounter, stopRecording]
  );

  const startMicrophoneCapture = useCallback(
    (patient: PatientProfile) => {
      stopAllCapture();
      setMicUnsupportedNote(null);

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (!SpeechRec) {
        setMicUnsupportedNote('当前浏览器暂不支持实时语音转写，已自动切换为临床模拟问诊模式。');
        setCaptureMode('simulation');
        return false;
      }

      try {
        const recognition = new SpeechRec();
        recognition.lang = 'zh-CN';
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const transcript = result[0]?.transcript || '';
            if (result.isFinal) {
              appendSegmentForPatient(patient, Speaker.DOCTOR, transcript);
            } else {
              interim += transcript;
            }
          }
          setInterimTranscript(interim);
        };

        recognition.onerror = (event: { error: string }) => {
          if (event.error === 'not-allowed') {
            setMicUnsupportedNote('未获得麦克风权限，请允许浏览器麦克风访问或切换至模拟问诊模式。');
            stopAllCapture();
            updateEncounter(patient.id, (prev) => ({ ...prev, status: 'PAUSED' }));
          }
        };

        recognition.onend = () => {
          const latest = encountersRef.current[patient.id];
          if (latest?.status === 'RECORDING' && recognitionRef.current === recognition) {
            try {
              recognition.start();
            } catch {
              // ignore restart race
            }
          }
        };

        recognition.start();
        recognitionRef.current = recognition;

        timerInterval.current = window.setInterval(() => {
          updateEncounter(patient.id, (prev) => ({
            ...prev,
            elapsedSeconds: prev.elapsedSeconds + 1,
          }));
        }, 1000);

        return true;
      } catch {
        setMicUnsupportedNote('无法启动麦克风采集，已切换为临床模拟问诊模式。');
        setCaptureMode('simulation');
        return false;
      }
    },
    [stopAllCapture, appendSegmentForPatient, updateEncounter]
  );

  const startRecording = useCallback(() => {
    const patient = activePatientRef.current;
    stopAllCapture();
    setMicUnsupportedNote(null);
    currentIndexRef.current = 0;

    updateEncounter(patient.id, (prev) => ({
      ...prev,
      status: 'RECORDING',
      segments: [],
      noteData: null,
      errorMessage: null,
      generatedSpecialty: null,
      cdsAlerts: [],
      elapsedSeconds: 0,
      isNoteSigned: false,
      noteSignedAt: null,
    }));

    if (captureMode === 'microphone') {
      const ok = startMicrophoneCapture(patient);
      if (ok) return;
    }

    // Simulation mode: emit first line immediately for instant feedback
    const firstSeg = { ...patient.demoScript[0], isNew: true };
    const existingIds = new Set<string>();
    const firstAlerts = detectCDSAlerts(firstSeg.text, existingIds, patient);
    updateEncounter(patient.id, (prev) => ({
      ...prev,
      segments: [firstSeg],
      cdsAlerts: firstAlerts,
    }));
    currentIndexRef.current = 1;
    startSimulationLoop(patient);
  }, [captureMode, stopAllCapture, updateEncounter, startMicrophoneCapture, startSimulationLoop]);

  const pauseRecording = useCallback(() => {
    const patient = activePatientRef.current;
    const snap = encountersRef.current[patient.id];
    if (!snap) return;

    if (snap.status === 'RECORDING') {
      stopAllCapture();
      updateEncounter(patient.id, (prev) => ({ ...prev, status: 'PAUSED' }));
    } else if (snap.status === 'PAUSED') {
      updateEncounter(patient.id, (prev) => ({ ...prev, status: 'RECORDING' }));
      if (captureMode === 'microphone') {
        startMicrophoneCapture(patient);
      } else {
        startSimulationLoop(patient);
      }
    }
  }, [captureMode, stopAllCapture, updateEncounter, startMicrophoneCapture, startSimulationLoop]);

  const toggleRecording = useCallback(() => {
    const snap = encountersRef.current[activePatientRef.current.id];
    if (!snap || snap.status === 'IDLE' || snap.status === 'COMPLETED') {
      startRecording();
    } else if (snap.status === 'RECORDING' || snap.status === 'PAUSED') {
      stopRecording();
    }
  }, [startRecording, stopRecording]);

  const stepNextSegment = useCallback(() => {
    const patient = activePatientRef.current;
    const idx = currentIndexRef.current;
    if (idx >= patient.demoScript.length) {
      stopRecording();
      return;
    }
    const nextSeg = { ...patient.demoScript[idx], isNew: true };
    updateEncounter(patient.id, (prev) => {
      const existingIds = new Set<string>(prev.cdsAlerts.map((a) => a.id));
      const newlyTriggered = detectCDSAlerts(nextSeg.text, existingIds, patient);
      return {
        ...prev,
        segments: [...prev.segments, nextSeg],
        cdsAlerts: newlyTriggered.length > 0 ? [...prev.cdsAlerts, ...newlyTriggered] : prev.cdsAlerts,
      };
    });
    currentIndexRef.current = idx + 1;
  }, [stopRecording, updateEncounter]);

  const togglePlaybackSpeed = useCallback(() => {
    setPlaybackSpeed((prev) => {
      const next = prev === 1 ? 2 : 1;
      speedRef.current = next;
      const patient = activePatientRef.current;
      if (encountersRef.current[patient.id]?.status === 'RECORDING' && captureMode === 'simulation') {
        startSimulationLoop(patient);
      }
      return next;
    });
  }, [captureMode, startSimulationLoop]);

  const loadDemoEncounter = useCallback(() => {
    const patient = activePatientRef.current;
    stopAllCapture();
    const existingIds = new Set<string>();
    const allAlerts: CDSAlert[] = [];
    patient.demoScript.forEach((seg) => {
      allAlerts.push(...detectCDSAlerts(seg.text, existingIds, patient));
    });
    currentIndexRef.current = patient.demoScript.length;

    updateEncounter(patient.id, (prev) => ({
      ...prev,
      segments: patient.demoScript,
      cdsAlerts: allAlerts,
      noteData: null,
      errorMessage: null,
      elapsedSeconds: patient.demoScript.length * 6,
      isNoteSigned: false,
      noteSignedAt: null,
    }));

    runGeneration(patient, patient.demoScript);
  }, [stopAllCapture, updateEncounter, runGeneration]);

  const resetSession = useCallback(() => {
    const patient = activePatientRef.current;
    stopAllCapture();
    currentIndexRef.current = 0;
    updateEncounter(patient.id, () => createEmptySnapshot(patient));
  }, [stopAllCapture, updateEncounter]);

  const selectPatient = useCallback(
    (patientId: string) => {
      if (patientId === activePatientRef.current.id) return;
      // Pause active recording safely if switching patients mid-capture
      const prevId = activePatientRef.current.id;
      if (encountersRef.current[prevId]?.status === 'RECORDING') {
        stopAllCapture();
        updateEncounter(prevId, (prev) => ({ ...prev, status: 'PAUSED' }));
      }
      setActivePatientId(patientId);
      const nextSnap = encountersRef.current[patientId];
      currentIndexRef.current = nextSnap ? nextSnap.segments.length : 0;
    },
    [stopAllCapture, updateEncounter]
  );

  const setSpecialty = useCallback(
    (spec: Specialty) => {
      updateEncounter(activePatientRef.current.id, (prev) => ({
        ...prev,
        specialty: spec,
      }));
    },
    [updateEncounter]
  );

  const appendManualSegment = useCallback(
    (speaker: Speaker, text: string) => {
      appendSegmentForPatient(activePatientRef.current, speaker, text);
    },
    [appendSegmentForPatient]
  );

  const markAlertResolved = useCallback(
    (alertId: string) => {
      updateEncounter(activePatientRef.current.id, (prev) => ({
        ...prev,
        cdsAlerts: prev.cdsAlerts.map((a) =>
          a.id === alertId ? { ...a, resolved: true } : a
        ),
      }));
    },
    [updateEncounter]
  );

  const dismissAlert = useCallback(
    (alertId: string) => {
      updateEncounter(activePatientRef.current.id, (prev) => ({
        ...prev,
        cdsAlerts: prev.cdsAlerts.filter((a) => a.id !== alertId),
      }));
    },
    [updateEncounter]
  );

  const addSignedOrders = useCallback(
    (records: SignedOrderRecord[]) => {
      const signedIds = new Set(records.map((r) => r.orderId));
      updateEncounter(activePatientRef.current.id, (prev) => ({
        ...prev,
        signedOrders: [...records, ...prev.signedOrders],
        cdsAlerts: prev.cdsAlerts.map((alert) =>
          alert.recommendedOrderId && signedIds.has(alert.recommendedOrderId)
            ? { ...alert, resolved: true }
            : alert
        ),
      }));
    },
    [updateEncounter]
  );

  const signCurrentNote = useCallback((signedAt: string) => {
    updateEncounter(activePatientRef.current.id, (prev) => ({
      ...prev,
      isNoteSigned: true,
      noteSignedAt: signedAt,
    }));
  }, [updateEncounter]);

  const regenerateNote = useCallback(
    (targetSpecialty?: Specialty) => {
      const patient = activePatientRef.current;
      const snap = encountersRef.current[patient.id];
      const source = snap && snap.segments.length > 0 ? snap.segments : patient.demoScript;
      updateEncounter(patient.id, (prev) => ({
        ...prev,
        isNoteSigned: false,
        noteSignedAt: null,
      }));
      runGeneration(patient, source, targetSpecialty);
    },
    [updateEncounter, runGeneration]
  );

  const setNoteData = useCallback(
    (data: NoteData | null) => {
      updateEncounter(activePatientRef.current.id, (prev) => ({
        ...prev,
        noteData: data,
      }));
    },
    [updateEncounter]
  );

  return {
    activePatient,
    encounters,
    selectPatient,
    status: current.status,
    segments: current.segments,
    noteData: current.noteData,
    setNoteData,
    errorMessage: current.errorMessage,
    specialty: current.specialty,
    setSpecialty,
    generatedSpecialty: current.generatedSpecialty,
    cdsAlerts: current.cdsAlerts,
    elapsedSeconds: current.elapsedSeconds,
    signedOrders: current.signedOrders,
    isNoteSigned: current.isNoteSigned,
    noteSignedAt: current.noteSignedAt,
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
    markAlertResolved,
    dismissAlert,
    addSignedOrders,
    signCurrentNote,
    regenerateNote,
  };
};
