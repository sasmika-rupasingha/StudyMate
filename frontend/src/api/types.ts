export type PageId = "today" | "library" | "review" | "quiz" | "planner" | "insights" | "settings";
export type Grade = "again" | "hard" | "good" | "easy";

export interface Me {
  id: string;
  name: string;
  first: string;
  email: string;
  /** Minutes free per weekday, "0" = Sunday. */
  availability: Record<string, number>;
  dailyGoal: number;
}

export interface Topic {
  id: string;
  name: string;
  cards: number;
}

export interface Course {
  id: string;
  name: string;
  code: string;
  color: string;
  topics: Topic[];
}

export interface Card {
  id: string;
  topicId: string;
  front: string;
  back: string;
  source: "manual" | "gemini" | "offline";
  due: string;
  reps: number;
  lapses: number;
  interval: number;
  /** Days until next review per button (review queue only). */
  next?: Record<Grade, number>;
}

export interface Exam {
  id: string;
  courseId: string;
  title: string;
  date: string;
}

export interface PlanBlock {
  date: string;
  courseId: string;
  course: string;
  color: string;
  topicId: string | null;
  topic: string;
  minutes: number;
  kind: "learn" | "review";
}

export interface TopicStat {
  topicId: string;
  topic: string;
  courseId: string;
  course: string;
  color: string;
  accuracy: number | null;
  quizzes: number;
  cards: number;
  lapses: number;
  weakness: number;
  known: boolean;
}

export interface TodayView {
  due: number;
  reviewedToday: number;
  dailyGoal: number;
  focusMinutes: number;
  week: { date: string; minutes: number }[];
  exams: (Exam & { daysLeft: number })[];
  plan: PlanBlock[];
}

export interface QuizQuestion {
  cardId: string;
  question: string;
  options: string[];
  answer: number;
}
