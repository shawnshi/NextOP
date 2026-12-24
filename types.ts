export enum Speaker {
  DOCTOR = 'Doctor',
  PATIENT = 'Patient',
}

export interface TranscriptSegment {
  id: string;
  speaker: Speaker;
  text: string;
  timestamp: string;
  isNew?: boolean;
}

export interface LinkedEvidence {
  quote: string;
}

export interface NoteStatement {
  text: string;
  evidences: LinkedEvidence[];
}

export interface NoteSection {
  id: string;
  title: string;
  statements: NoteStatement[];
  content?: string;
}

export interface FHIRConcept {
  display: string;
  code?: string;
  system?: string;
}

export interface BillingInfo {
  cptCode: string;
  level: string;
  reasoning: string;
}

export interface DDxItem {
  condition: string;
  reasoning: string;
  recommendedTests: string[];
}

export interface StructuredData {
  diagnoses: FHIRConcept[];
  medications: FHIRConcept[];
  vitals: FHIRConcept[];
}

export interface ActionItem {
  type: 'medication' | 'lab' | 'imaging' | 'followup' | 'other';
  description: string;
}

export interface NoteData {
  sections: NoteSection[];
  actionItems?: ActionItem[];
  patientSummary?: string;
  structuredData?: StructuredData;
  billing?: BillingInfo;
  ddx?: DDxItem[];
}

export interface CDSAlert {
  id: string;
  title: string;
  description: string;
  type: 'warning' | 'info';
  recommendedOrderId?: string;
  recommendedOrderLabel?: string;
  sourceQuote?: string;
  resolved?: boolean;
}

export type Specialty = 'Primary Care' | 'Cardiology' | 'Orthopedics';

export type RuleCategory = 'formulary' | 'equipment' | 'guideline';

export interface InstitutionalRuleItem {
  id: string;
  category: RuleCategory;
  title: string;
  description: string;
  triggerKeyword?: string;
  replacementOrderId?: string;
  replacementLabel?: string;
  severity: 'hard-stop' | 'advisory';
  enabled: boolean;
}

export interface CareGapItem {
  id: string;
  title: string;
  detail: string;
  overdueLabel: string;
  recommendedOrderId: string;
  recommendedOrderName: string;
}

export interface PatientVitals {
  bp: string;
  previousBp?: string;
  bpStatus: 'low' | 'normal' | 'high';
  bpNote?: string;
  hr: string;
  temp: string;
  spo2: string;
  weight: string;
}

export interface ClinicalMacro {
  label: string;
  text: string;
}

export interface PreVisitBrief {
  lastVisitDate: string;
  lastVisitSummary: string;
  focusChecklist: string[];
  examMacros: ClinicalMacro[];
}

export interface PastEncounter {
  date: string;
  department: string;
  type: string;
  summary: string;
}

export interface PatientProfile {
  name: string;
  shortInitial: string;
  gender: string;
  age: number;
  id: string;
  dob: string;
  avatar: string;
  visitTime: string;
  visitType: string;
  recommendedSpecialty: Specialty;
  chiefComplaint: string;
  allergies: string[];
  activeProblems: { name: string; diagnosedAt: string; status: string }[];
  currentMeds: { name: string; dose: string; frequency: string; startedAt: string }[];
  careGaps: string[];
  careGapItems: CareGapItem[];
  vitals: PatientVitals;
  preVisitBrief: PreVisitBrief;
  pastEncounters: PastEncounter[];
  demoScript: TranscriptSegment[];
}

export interface OrderCatalogItem {
  id: string;
  name: string;
  code: string;
  category: 'lab' | 'imaging' | 'medication' | 'procedure';
  categoryLabel: string;
  spec?: string;
  allergyClass?: string;
}

export interface SignedOrderRecord {
  id: string;
  orderId: string;
  name: string;
  categoryLabel: string;
  signedAt: string;
}

export type ProcessingStatus = 'IDLE' | 'RECORDING' | 'PAUSED' | 'PROCESSING' | 'COMPLETED';

export type CaptureMode = 'simulation' | 'microphone';

export interface PatientEncounterSnapshot {
  status: ProcessingStatus;
  segments: TranscriptSegment[];
  noteData: NoteData | null;
  errorMessage: string | null;
  specialty: Specialty;
  generatedSpecialty: Specialty | null;
  cdsAlerts: CDSAlert[];
  elapsedSeconds: number;
  signedOrders: SignedOrderRecord[];
  isNoteSigned: boolean;
  noteSignedAt: string | null;
}
