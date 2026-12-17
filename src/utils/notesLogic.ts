import type {
  LectureNoteEntry,
  StudyEntryKind,
  StudyNotesScope,
} from '../types/study';
import { formatTimestamp } from './youtube';

export interface CreateStudyNoteInput {
  videoId: string;
  videoTitle: string;
  kind: StudyEntryKind;
  timestampSeconds: number;
  title: string;
  formula?: string;
  englishText: string;
  hindiText: string;
}

export function createStudyNoteId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `note_${crypto.randomUUID()}`;
  }
  return `note_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeTimestampSeconds(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

/**
 * Parses timestamps like "12:34", "1:02:03", or plain seconds "95".
 * Returns null if invalid.
 */
export function parseTimestampInput(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  if (/^\d+$/.test(cleaned)) {
    const secs = Number(cleaned);
    return Number.isFinite(secs) && secs >= 0 ? Math.floor(secs) : null;
  }

  const parts = cleaned.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  if (parts.some((p) => !/^\d+$/.test(p))) return null;

  const nums = parts.map(Number);
  if (parts.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

export function createStudyNoteEntry(
  input: CreateStudyNoteInput
): LectureNoteEntry {
  const now = new Date().toISOString();
  return {
    id: createStudyNoteId(),
    videoId: input.videoId.trim(),
    videoTitle: input.videoTitle.trim() || 'Untitled Lecture',
    kind: input.kind,
    timestampSeconds: normalizeTimestampSeconds(input.timestampSeconds),
    title: input.title.trim(),
    formula: (input.formula || '').trim(),
    englishText: input.englishText.trim(),
    hindiText: input.hindiText.trim(),
    createdAt: now,
    updatedAt: now,
  };
}

export function updateStudyNoteEntry(
  entries: LectureNoteEntry[],
  id: string,
  patch: Partial<
    Pick<
      LectureNoteEntry,
      'kind' | 'timestampSeconds' | 'title' | 'formula' | 'englishText' | 'hindiText'
    >
  >
): LectureNoteEntry[] {
  const now = new Date().toISOString();
  return entries.map((entry) => {
    if (entry.id !== id) return entry;
    return {
      ...entry,
      kind: patch.kind ?? entry.kind,
      timestampSeconds:
        patch.timestampSeconds !== undefined
          ? normalizeTimestampSeconds(patch.timestampSeconds)
          : entry.timestampSeconds,
      title: patch.title !== undefined ? patch.title.trim() : entry.title,
      formula: patch.formula !== undefined ? patch.formula.trim() : entry.formula,
      englishText:
        patch.englishText !== undefined
          ? patch.englishText.trim()
          : entry.englishText,
      hindiText:
        patch.hindiText !== undefined ? patch.hindiText.trim() : entry.hindiText,
      updatedAt: now,
    };
  });
}

export function deleteStudyNoteEntry(
  entries: LectureNoteEntry[],
  id: string
): LectureNoteEntry[] {
  return entries.filter((e) => e.id !== id);
}

export function sortNotesByTimestamp(
  entries: LectureNoteEntry[]
): LectureNoteEntry[] {
  return [...entries].sort((a, b) => {
    if (a.timestampSeconds !== b.timestampSeconds) {
      return a.timestampSeconds - b.timestampSeconds;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function filterStudyNotes(
  entries: LectureNoteEntry[],
  options: {
    query?: string;
    kind?: 'all' | StudyEntryKind;
    scope?: StudyNotesScope;
    currentVideoId?: string;
  }
): LectureNoteEntry[] {
  const { query = '', kind = 'all', scope = 'current', currentVideoId = '' } = options;
  const q = query.trim().toLowerCase();

  const filtered = entries.filter((entry) => {
    if (scope === 'current' && currentVideoId) {
      if (entry.videoId !== currentVideoId) return false;
    }
    if (kind !== 'all' && entry.kind !== kind) return false;
    if (!q) return true;

    return (
      entry.title.toLowerCase().includes(q) ||
      entry.formula.toLowerCase().includes(q) ||
      entry.englishText.toLowerCase().includes(q) ||
      entry.hindiText.toLowerCase().includes(q) ||
      entry.videoTitle.toLowerCase().includes(q) ||
      formatTimestamp(entry.timestampSeconds).includes(q)
    );
  });

  return sortNotesByTimestamp(filtered);
}

export function summarizeNoteStats(
  entries: LectureNoteEntry[],
  currentVideoId: string
): {
  total: number;
  currentVideoTotal: number;
  notesCount: number;
  formulasCount: number;
} {
  const scoped = currentVideoId
    ? entries.filter((e) => e.videoId === currentVideoId)
    : entries;

  return {
    total: entries.length,
    currentVideoTotal: scoped.length,
    notesCount: scoped.filter((e) => e.kind === 'note').length,
    formulasCount: scoped.filter((e) => e.kind === 'formula').length,
  };
}

export function formatNotesAsMarkdown(
  entries: LectureNoteEntry[],
  headingTitle: string
): string {
  const sorted = sortNotesByTimestamp(entries);
  const notes = sorted.filter((e) => e.kind === 'note');
  const formulas = sorted.filter((e) => e.kind === 'formula');

  const lines: string[] = [];
  lines.push(`# ${headingTitle || 'Lecture Notes & Formula Summary'}`);
  lines.push('');

  if (formulas.length > 0) {
    lines.push('## Key Formulas (प्रमुख सूत्र)');
    lines.push('');
    for (const item of formulas) {
      const ts = formatTimestamp(item.timestampSeconds);
      const label = item.title || 'Formula';
      lines.push(`### [${ts}] ${label}`);
      if (item.formula) lines.push(`- **Formula:** \`${item.formula}\``);
      if (item.englishText) lines.push(`- **English:** ${item.englishText}`);
      if (item.hindiText) lines.push(`- **हिंदी:** ${item.hindiText}`);
      lines.push('');
    }
  }

  if (notes.length > 0) {
    lines.push('## Timestamped Lecture Notes (लेक्चर नोट्स)');
    lines.push('');
    for (const item of notes) {
      const ts = formatTimestamp(item.timestampSeconds);
      const label = item.title || 'Lecture Note';
      lines.push(`### [${ts}] ${label}`);
      if (item.englishText) lines.push(`- **English:** ${item.englishText}`);
      if (item.hindiText) lines.push(`- **हिंदी:** ${item.hindiText}`);
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function createPracticeQuestionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `qst_${crypto.randomUUID()}`;
  }
  return `qst_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function mapAutoPackToStudyRecords(
  pack: import('../types/study').AutoGeneratedStudyPack,
  context: {
    videoId: string;
    videoTitle: string;
    timestampSeconds: number;
  }
): {
  noteEntries: LectureNoteEntry[];
  questions: import('../types/study').PracticeQuestion[];
} {
  const now = new Date().toISOString();
  const safeVideoId = context.videoId.trim() || 'general';
  const safeTitle =
    context.videoTitle.trim() || pack.topicTitle.trim() || 'Study Lecture';
  const ts = normalizeTimestampSeconds(context.timestampSeconds);

  const formulaEntries: LectureNoteEntry[] = (pack.formulas || [])
    .filter((f) => f && (f.formula?.trim() || f.hindiText?.trim()))
    .map((f) => ({
      id: createStudyNoteId(),
      videoId: safeVideoId,
      videoTitle: safeTitle,
      kind: 'formula',
      timestampSeconds: ts,
      title: (f.title || pack.topicTitle || 'मुख्य सूत्र').trim(),
      formula: (f.formula || '').trim(),
      englishText: (f.englishText || '').trim(),
      hindiText: (f.hindiText || '').trim(),
      createdAt: now,
      updatedAt: now,
    }));

  const noteEntries: LectureNoteEntry[] = (pack.hindiNotes || [])
    .filter((n) => n && (n.hindiText?.trim() || n.englishText?.trim()))
    .map((n) => ({
      id: createStudyNoteId(),
      videoId: safeVideoId,
      videoTitle: safeTitle,
      kind: 'note',
      timestampSeconds: ts,
      title: (n.title || pack.topicTitle || 'लेक्चर नोट').trim(),
      formula: '',
      englishText: (n.englishText || '').trim(),
      hindiText: (n.hindiText || '').trim(),
      createdAt: now,
      updatedAt: now,
    }));

  const questions: import('../types/study').PracticeQuestion[] = (
    pack.questions || []
  )
    .filter((q) => q && q.questionText?.trim())
    .map((q) => ({
      id: createPracticeQuestionId(),
      videoId: safeVideoId,
      videoTitle: safeTitle,
      timestampSeconds: ts,
      questionType: q.questionType || 'mcq',
      difficulty: q.difficulty || 'medium',
      relatedFormula: (q.relatedFormula || '').trim(),
      questionText: q.questionText.trim(),
      options: Array.isArray(q.options)
        ? q.options.map((o) => String(o).trim()).filter(Boolean)
        : [],
      correctAnswer: (q.correctAnswer || '').trim(),
      hindiSolution: (q.hindiSolution || '').trim(),
      createdAt: now,
    }));

  return {
    noteEntries: [...formulaEntries, ...noteEntries],
    questions,
  };
}

export function filterPracticeQuestions(
  questions: import('../types/study').PracticeQuestion[],
  options: {
    query?: string;
    questionType?: 'all' | import('../types/study').QuestionType;
    scope?: StudyNotesScope;
    currentVideoId?: string;
  }
): import('../types/study').PracticeQuestion[] {
  const {
    query = '',
    questionType = 'all',
    scope = 'current',
    currentVideoId = '',
  } = options;
  const q = query.trim().toLowerCase();

  return questions.filter((item) => {
    if (scope === 'current' && currentVideoId && item.videoId !== currentVideoId) {
      return false;
    }
    if (questionType !== 'all' && item.questionType !== questionType) {
      return false;
    }
    if (!q) return true;

    return (
      item.questionText.toLowerCase().includes(q) ||
      item.relatedFormula.toLowerCase().includes(q) ||
      item.correctAnswer.toLowerCase().includes(q) ||
      item.hindiSolution.toLowerCase().includes(q) ||
      item.videoTitle.toLowerCase().includes(q)
    );
  });
}

export function isOptionCorrect(
  selectedOption: string,
  correctAnswer: string
): boolean {
  const s = selectedOption.trim().toLowerCase();
  const c = correctAnswer.trim().toLowerCase();
  if (!s || !c) return false;
  if (s === c) return true;
  // Support option prefixes like "A) 25%" vs "25%" or "A"
  const stripPrefix = (val: string) =>
    val.replace(/^[a-d1-4][).:\-\s]+/i, '').trim();
  return stripPrefix(s) === stripPrefix(c);
}

export function formatQuestionTypeLabel(
  type: import('../types/study').QuestionType
): string {
  switch (type) {
    case 'mcq':
      return 'MCQ (बहुविकल्पीय)';
    case 'numerical':
      return 'Numerical (संख्यात्मक)';
    case 'short_answer':
      return 'Short Answer (लघु उत्तरीय)';
    case 'true_false':
      return 'True / False (सत्य/असत्य)';
    case 'fill_blank':
      return 'Fill Blank (रिक्त स्थान)';
    default:
      return type;
  }
}

export function formatPracticeQuestionsAsMarkdown(
  questions: import('../types/study').PracticeQuestion[],
  headingTitle: string
): string {
  const lines: string[] = [];
  lines.push(`# ${headingTitle || 'Practice Questions Bank (अभ्यास प्रश्न)'}`);
  lines.push('');

  questions.forEach((q, idx) => {
    const ts = formatTimestamp(q.timestampSeconds);
    lines.push(
      `## प्रश्न ${idx + 1}. [${ts}] (${formatQuestionTypeLabel(q.questionType)})`
    );
    if (q.relatedFormula) {
      lines.push(`- **Formula (सूत्र):** \`${q.relatedFormula}\``);
    }
    lines.push('');
    lines.push(q.questionText);
    if (q.options.length > 0) {
      lines.push('');
      for (const opt of q.options) {
        lines.push(`  - ${opt}`);
      }
    }
    lines.push('');
    if (q.correctAnswer) lines.push(`- **उत्तर (Answer):** ${q.correctAnswer}`);
    if (q.hindiSolution) lines.push(`- **हल (Solution):** ${q.hindiSolution}`);
    lines.push('');
  });

  return lines.join('\n').trim() + '\n';
}

