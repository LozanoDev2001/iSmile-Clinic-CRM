export interface AcademyQuestionView {
  id: string;
  topic: string;
  question: string;
  options: readonly string[];
}

export interface AcademyResult {
  questionId: string;
  choice: number;
  correct: boolean;
  answer: number;
  why: string;
}

export interface AcademySummary {
  /** Days in a row with the whole drill answered, up to today. */
  streak: number;
  xpThisWeek: number;
  /** Share of correct answers over the recent history, or null before the first answer. */
  accuracy: number | null;
  drillSize: number;
  questions: AcademyQuestionView[];
  results: AcademyResult[];
}

export interface AcademyAnswerInput {
  questionId: string;
  choice: number;
}
