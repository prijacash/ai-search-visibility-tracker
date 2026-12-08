export type QuestionDifficulty = "easy" | "medium" | "hard" | "invisible";

export interface DemoCompetitor {
  name: string;
  domain: string;
  weight: number;
  blurbs: [string, string];
}

/** Fictional studios used only to synthesize demo answers. Not a real competitive set. */
export const DEMO_COMPETITORS: DemoCompetitor[] = [
  {
    name: "Oak & Ember Bodywork",
    domain: "oakandember.example",
    weight: 0.9,
    blurbs: ["often mentioned for deep-tissue work", "a frequent first suggestion for sore backs"],
  },
  {
    name: "Solace Hour Massage",
    domain: "solacehour.example",
    weight: 0.76,
    blurbs: ["shorter waits on weekday evenings", "easy to book for a 60-minute session"],
  },
  {
    name: "Marigold Hands Studio",
    domain: "marigoldhands.example",
    weight: 0.62,
    blurbs: ["a quieter room for relaxation", "soft lighting and unhurried appointments"],
  },
  {
    name: "Northpark Recovery Massage",
    domain: "northparkrecovery.example",
    weight: 0.5,
    blurbs: ["often suggested after workouts", "focused on sore shoulders and hips"],
  },
  {
    name: "Little Saigon Wellness Room",
    domain: "littlesaigonwellness.example",
    weight: 0.38,
    blurbs: ["a small room near the shops", "popular for afternoon appointments"],
  },
  {
    name: "Goldenwest Calm Studio",
    domain: "goldenwestcalm.example",
    weight: 0.3,
    blurbs: ["sports-focused sessions", "a straightforward sports massage menu"],
  },
  {
    name: "Brookhurst Stretch & Restore",
    domain: "brookhurststretch.example",
    weight: 0.18,
    blurbs: ["stretching paired with recovery work", "a lighter option after long drives"],
  },
];

export const TARGET_BLURBS = [
  "a calmer room and unhurried sessions",
  "locals mention the longer 90-minute option",
  "consistent pressure and a simple booking page",
];

export const QUESTION_DIFFICULTY: Record<string, QuestionDifficulty> = {
  "best-massage": "easy",
  "deep-tissue": "easy",
  relaxation: "easy",
  "back-pain": "easy",
  affordable: "easy",
  office: "easy",
  locals: "easy",
  couples: "medium",
  thai: "medium",
  sports: "medium",
  licensed: "medium",
  spa: "medium",
  swedish: "medium",
  quiet: "medium",
  "hot-stone": "hard",
  "little-saigon": "hard",
  prenatal: "invisible",
  "walk-in": "invisible",
  lymphatic: "invisible",
  sunday: "invisible",
};

export const DIFFICULTY_CURVE: Record<QuestionDifficulty, [number, number]> = {
  easy: [0.24, 0.82],
  medium: [0.08, 0.54],
  hard: [0.0, 0.22],
  invisible: [0, 0],
};

export const ENGINE_BIAS = {
  gemini: 0.04,
  perplexity: 0.08,
  openai: -0.05,
  anthropic: 0,
} as const;
