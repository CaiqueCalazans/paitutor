export type GeminiModelId = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
export type ReportFormat = 'auto' | 'txt' | 'md' | 'doc' | 'html';
export type ActiveTab = 'quiz' | 'flashcards';
export type MascotEvent = 'idle' | 'thinking' | 'correct' | 'combo' | 'secondChance' | 'powerup' | 'wrong' | 'finish';

export interface StudentProfile {
  name: string;
  grade: string;
  subject: string;
}

export interface DetectedMetadata {
  studentName: string;
  grade: string;
  subject: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  category: 'image' | 'document';
  previewUrl: string;
  base64Data: string;
  extractedText: string;
}

export interface McQuestion {
  id: number;
  type: 'mc';
  question: string;
  options: string[];
  correctIndex: number;
  hint: string;
  explanation: string;
}

export interface EssayQuestion {
  id: number;
  type: 'essay';
  question: string;
  expectedAnswer: string;
  keywords: string[];
  hint: string;
  explanation: string;
}

export type StudyQuestion = McQuestion | EssayQuestion;

export interface FlashcardItem {
  front: string;
  back: string;
  tip: string;
}

export interface StudyPack {
  detectedMetadata: DetectedMetadata;
  questions: StudyQuestion[];
  flashcards: FlashcardItem[];
}

export interface McQuizAnswer {
  type: 'mc';
  selectedIndex: number;
  isCorrect: boolean;
  score: number;
  praise: string;
  answeredAt?: string;
}

export interface EssayQuizAnswer {
  status: 'graded';
  type: 'essay';
  userText: string;
  attempt: number;
  score: number;
  baseScore: number;
  penalty: number;
  typoIssues: string[];
  highlightedTokens: string[];
  aiFeedback: string;
  recoveredWithShield: boolean;
  isCorrect: boolean;
  praise: string;
  source: 'gemini' | 'local';
  answeredAt?: string;
}

export type QuizAnswer = McQuizAnswer | EssayQuizAnswer;

export interface EssayRevisionState {
  status: 'needs_revision';
  attempt: number;
  baseScore: number;
  typoIssues: string[];
  wrongTokens: string[];
  aiFeedback: string;
  message: string;
}

export interface MascotState {
  event: MascotEvent;
  emoji: string;
  name: string;
  mood: string;
  line: string;
  combo: number;
}

export interface AgentTraceEntry {
  id: string;
  skillId: string;
  skillName: string;
  version: string;
  action: string;
  status: 'ok' | 'error';
  durationMs: number;
  time: string;
  error?: string;
}

export interface ReportDetailItem {
  number: number;
  typeLabel: string;
  question: string;
  score: number;
  explanation: string;
  userAnswer: string;
  correctAnswer: string;
  typoNotes: string[];
  answeredAtStr: string;
}

export interface ReportData {
  filename: string;
  ext: 'txt' | 'md' | 'doc' | 'html';
  studentName: string;
  grade: string;
  subject: string;
  dateStr: string;
  timeStr: string;
  mcCount: number;
  essayCount: number;
  mcTotal: number;
  essayTotal: number;
  finalTotal: number;
  strengths: string[];
  improvements: string[];
  details: ReportDetailItem[];
}

export interface StatusFeedback {
  message: string;
  tone: 'neutral' | 'loading' | 'success' | 'error';
}
