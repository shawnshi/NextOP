import {
  TranscriptSegment,
  NoteData,
  PatientProfile,
  InstitutionalRuleItem,
  Specialty,
} from "../types";
import { DEFAULT_INSTITUTION_RULES } from "../constants";

export const generateClinicalNote = async (
  transcriptSegments: TranscriptSegment[],
  patientContext?: PatientProfile,
  specialty: Specialty = "Primary Care",
  institutionRules: InstitutionalRuleItem[] = DEFAULT_INSTITUTION_RULES
): Promise<NoteData> => {
  const response = await fetch("/api/clinical-note", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      transcriptSegments,
      patientContext,
      specialty,
      institutionRules,
    }),
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      payload && typeof payload.error === "string"
        ? payload.error
        : `病历生成服务请求失败 (${response.status})`;
    throw new Error(message);
  }

  if (!payload || !Array.isArray(payload.sections)) {
    throw new Error("服务端返回的数据结构不完整，请尝试重新生成。");
  }

  return payload as NoteData;
};