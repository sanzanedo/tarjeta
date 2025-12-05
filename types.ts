export enum AppState {
  TOPIC_SELECTION = 'TOPIC_SELECTION',
  GENERATING_CARD = 'GENERATING_CARD',
  DESCRIBING = 'DESCRIBING',
  ANALYZING = 'ANALYZING',
  FEEDBACK = 'FEEDBACK',
}

export interface Topic {
  id: string;
  title: string;
  description: string;
  icon: string;
  vocabulary: string[];
}

export interface DiscussionCard {
  title: string;
  context: string;
  pointsToDiscuss: string[];
}

export interface GrammarCorrection {
  error: string;
  correction: string;
  explanation: string;
}

export interface ScoreBreakdown {
  grammar: number;
  vocabulary: number;
  coherence: number;
  pronunciation?: number; // Optional, only if audio was provided
}

export interface FeedbackResponse {
  grammarCorrections: GrammarCorrection[];
  vocabularySuggestions: string[];
  coherenceCheck: string;
  pronunciationFeedback?: string; // Optional, only if audio was provided
  score: number;
  scoreBreakdown: ScoreBreakdown;
  generalAdvice: string;
}