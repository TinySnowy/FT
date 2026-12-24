import type { SourceType } from "../config/sectors";

export type RawItem = {
  id: string;
  sourceType: SourceType;
  source: string; // e.g. "arXiv cs.RO", "Semiconductor Engineering"
  title: string;
  summary: string;
  url: string;
  date: string; // ISO date
  sectorHint: string[]; // sector ids implied by where it was found
  metric?: string; // e.g. "1,240 stars", "312 points"
};

export type Signal = RawItem & {
  sectors: string[];
  headline: string;
  whatIsNew: string;
  novelty: number; // 1-5
  relevance: number; // 1-5, investment relevance
  themeId?: string;
};

export type CompanyLink = {
  name: string;
  ticker: string;
  impact: "positive" | "negative" | "mixed";
  rationale: string;
  inUniverse: boolean;
  link: "direct" | "inferred"; // direct = company named in the evidence text or as a patent applicant
};

export type Sample = { title: string; url: string; relevant: boolean | null };
export type Timeline = {
  months: string[];
  research: number[];
  mainstream: number[];
  majors: number[];
  precision: { research: number | null; mainstream: number | null };
  samples: { research: Sample[]; mainstream: Sample[] };
  firstMajor: string | null;
  leadMonths: number | null;
};

export type Status = "New" | "Accelerating" | "Broadening" | "Emerging" | "Crowding" | "Fading" | "Watch";

export type Theme = {
  id: string;
  name: string;
  type: "technology" | "policy" | "market";
  singleSource: boolean;
  sectors: string[];
  summary: string;
  sectorImplication: string;
  companies: CompanyLink[];
  signalIds: string[];
  sourceTypes: SourceType[];
  horizon: string;
  confidence: "low" | "medium" | "high";
  watchFor: string; // next observable that would confirm
  falsifier: string; // what would show the thesis is wrong
  keyPhrases: string[];
  newsQuery: string;
  status: Status;
  statusReason: string;
  momentum: { phrases: string[]; recent90: number; prior365: number; ratio: number | null; rawRatio: number | null } | null;
  patents: { recent12m: number; prior12m: number; applicants: string[] } | null;
  crowding: {
    provider: string; hits: number; majorOutlets: number; firstMajor: string | null;
    sample: { title: string; source: string; url: string; date: string }[];
  };
  timeline?: Timeline;
  scores: {
    momentum: number | null; corroboration: number; materiality: number; novelty: number; breadth: number; // 0-1 each
    base: number; // weighted 0-100 before crowding
    crowdingMultiplier: number; // 0.25-1
    overall: number; // base × multiplier
  };
};

export type Dataset = {
  generatedAt: string;
  windowDays: number;
  model: { classify: string; synthesise: string };
  patentsEnabled: boolean;
  arxivGrowth: number;
  quality?: { classifyBatches: number; batchSplits: number; unclassifiable: number }; // arXiv-wide rate ratio used to normalise momentum
  sourceStats: { source: string; sourceType: SourceType; fetched: number; kept: number; error?: string }[];
  signals: Signal[];
  themes: Theme[];
  backtest?: { name: string; phrases: string[]; timeline: Timeline }[];
};
