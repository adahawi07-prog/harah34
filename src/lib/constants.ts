// ثوابت المشروع: المحافظات، الفئات العمرية، المراكز، أنواع الملاعب

export const JAZAN_GOVERNORATES = [
  "جازان",
  "صبيا",
  "أبو عريش",
  "صامطة",
  "أحد المسارحة",
  "بيش",
  "الدرب",
  "ضمد",
  "العارضة",
  "العيدابي",
  "الحرث",
  "الطوال",
  "الريث",
  "هروب",
  "فيفاء",
  "الدائر",
  "فرسان",
] as const;

export type AgeGroupKey = "U2012_2014" | "U2009_2011" | "U2006_2008";

export const AGE_GROUPS: Record<AgeGroupKey, { label: string; from: number; to: number }> = {
  U2012_2014: { label: "مواليد 2012–2014", from: 2012, to: 2014 },
  U2009_2011: { label: "مواليد 2009–2011", from: 2009, to: 2011 },
  U2006_2008: { label: "مواليد 2006–2008", from: 2006, to: 2008 },
};

export type PositionKey =
  | "GOALKEEPER"
  | "DEFENDER"
  | "FULLBACK"
  | "MIDFIELDER"
  | "WINGER"
  | "FORWARD";

export const POSITIONS: Record<PositionKey, string> = {
  GOALKEEPER: "حارس مرمى",
  DEFENDER: "مدافع",
  FULLBACK: "ظهير",
  MIDFIELDER: "وسط",
  WINGER: "جناح",
  FORWARD: "مهاجم",
};

export type PitchTypeKey = "GRASS" | "DIRT" | "NONE";

export const PITCH_TYPES: Record<PitchTypeKey, string> = {
  GRASS: "نعم، ملعب نجيلي",
  DIRT: "نعم، ملعب ترابي",
  NONE: "لا",
};

export const TEAM_SIZE = { min: 7, max: 15 } as const;

export const EVALUATION_CRITERIA = {
  technical: "المهارة الفنية",
  physical: "اللياقة والسرعة",
  tactical: "الفهم التكتيكي",
  discipline: "الانضباط والسلوك",
} as const;

export type CriterionKey = keyof typeof EVALUATION_CRITERIA;
