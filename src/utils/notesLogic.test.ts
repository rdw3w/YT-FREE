import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createStudyNoteEntry,
  deleteStudyNoteEntry,
  filterStudyNotes,
  formatNotesAsMarkdown,
  parseTimestampInput,
  summarizeNoteStats,
  updateStudyNoteEntry,
} from './notesLogic';

test('parseTimestampInput parses MM:SS, HH:MM:SS, and raw seconds accurately', () => {
  assert.equal(parseTimestampInput('02:15'), 135);
  assert.equal(parseTimestampInput('1:02:03'), 3723);
  assert.equal(parseTimestampInput('90'), 90);
  assert.equal(parseTimestampInput('02:75'), null);
  assert.equal(parseTimestampInput('abc'), null);
  assert.equal(parseTimestampInput(''), null);
});

test('study note create, update, delete, and timestamp sorting work cleanly', () => {
  const n1 = createStudyNoteEntry({
    videoId: 'vidA',
    videoTitle: 'Algebra Lecture 1',
    kind: 'note',
    timestampSeconds: 185,
    title: 'Discriminant rule',
    englishText: 'If D > 0, roots are real and distinct.',
    hindiText: 'यदि D > 0 है, तो मूल वास्तविक और भिन्न होते हैं।',
  });
  const n2 = createStudyNoteEntry({
    videoId: 'vidA',
    videoTitle: 'Algebra Lecture 1',
    kind: 'formula',
    timestampSeconds: 65,
    title: 'Quadratic Formula',
    formula: 'x = (-b ± √(b² - 4ac)) / 2a',
    englishText: 'Solves ax² + bx + c = 0',
    hindiText: 'द्विघात समीकरण के मूल निकालने का सूत्र',
  });

  const sorted = filterStudyNotes([n1, n2], {
    scope: 'current',
    currentVideoId: 'vidA',
  });
  assert.equal(sorted.length, 2);
  assert.equal(sorted[0].id, n2.id);
  assert.equal(sorted[1].id, n1.id);

  const updated = updateStudyNoteEntry(sorted, n2.id, {
    hindiText: 'किसी भी द्विघात समीकरण का हल निकालने का मुख्य सूत्र',
  });
  assert.equal(
    updated[0].hindiText,
    'किसी भी द्विघात समीकरण का हल निकालने का मुख्य सूत्र'
  );

  const remaining = deleteStudyNoteEntry(updated, n1.id);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, n2.id);
});

test('filterStudyNotes searches across Hindi, English, and formula text and summarizes stats', () => {
  const f1 = createStudyNoteEntry({
    videoId: 'vidA',
    videoTitle: 'Percentage Part 1',
    kind: 'formula',
    timestampSeconds: 45,
    title: 'Percentage Change',
    formula: '% Change = ((New - Old) / Old) × 100',
    englishText: 'Positive means increase, negative means decrease',
    hindiText: 'प्रतिशत वृद्धि या कमी निकालने का सूत्र',
  });
  const n1 = createStudyNoteEntry({
    videoId: 'vidB',
    videoTitle: 'Percentage Part 2',
    kind: 'note',
    timestampSeconds: 120,
    title: 'Successive discount tip',
    englishText: 'Apply a + b - ab/100 for consecutive discounts',
    hindiText: 'लगातार छूट के लिए प्रभावी प्रतिशत',
  });

  const all = [f1, n1];
  const stats = summarizeNoteStats(all, 'vidA');
  assert.deepEqual(stats, {
    total: 2,
    currentVideoTotal: 1,
    notesCount: 0,
    formulasCount: 1,
  });

  const hindiMatches = filterStudyNotes(all, {
    query: 'लगातार',
    scope: 'all',
  });
  assert.equal(hindiMatches.length, 1);
  assert.equal(hindiMatches[0].id, n1.id);

  const formulaOnly = filterStudyNotes(all, {
    kind: 'formula',
    scope: 'all',
  });
  assert.equal(formulaOnly.length, 1);
  assert.equal(formulaOnly[0].id, f1.id);
});

test('formatNotesAsMarkdown exports timestamped formulas and bilingual notes', () => {
  const f1 = createStudyNoteEntry({
    videoId: 'vidA',
    videoTitle: 'Trigonometry',
    kind: 'formula',
    timestampSeconds: 95,
    title: 'Pythagorean Identity',
    formula: 'sin²θ + cos²θ = 1',
    englishText: 'Fundamental identity for right triangles',
    hindiText: 'समकोण त्रिभुज की मूल त्रिकोणमितीय सर्वसमिका',
  });
  const md = formatNotesAsMarkdown([f1], 'Trigonometry');
  assert.match(md, /# Trigonometry/);
  assert.match(md, /## Key Formulas/);
  assert.match(md, /\[01:35\] Pythagorean Identity/);
  assert.match(md, /`sin²θ \+ cos²θ = 1`/);
  assert.match(md, /समकोण त्रिभुज/);
});

import {
  filterPracticeQuestions,
  formatPracticeQuestionsAsMarkdown,
  isOptionCorrect,
  mapAutoPackToStudyRecords,
} from './notesLogic';

test('mapAutoPackToStudyRecords maps formulas, Hindi notes, and all question types cleanly', () => {
  const mapped = mapAutoPackToStudyRecords(
    {
      topicTitle: 'लाभ और हानि (Profit & Loss)',
      hindiNotes: [
        {
          title: 'क्रय मूल्य और विक्रय मूल्य',
          hindiText: 'लाभ हमेशा क्रय मूल्य (CP) पर गिना जाता है।',
          englishText: 'Profit percentage is always calculated on Cost Price.',
        },
      ],
      formulas: [
        {
          title: 'लाभ प्रतिशत सूत्र',
          formula: 'लाभ % = ((SP - CP) / CP) × 100',
          hindiText: 'यदि विक्रय मूल्य (SP) क्रय मूल्य (CP) से अधिक हो तो लाभ होता है।',
          englishText: 'Profit percent when SP > CP',
        },
      ],
      questions: [
        {
          questionType: 'mcq',
          difficulty: 'easy',
          relatedFormula: 'लाभ % = ((SP - CP) / CP) × 100',
          questionText: 'यदि CP = ₹200 और SP = ₹250 है, तो लाभ % कितना होगा?',
          options: ['A) 20%', 'B) 25%', 'C) 30%', 'D) 50%'],
          correctAnswer: 'B) 25%',
          hindiSolution: 'लाभ = 250 - 200 = ₹50, लाभ % = (50 / 200) × 100 = 25%',
        },
        {
          questionType: 'numerical',
          difficulty: 'medium',
          relatedFormula: 'लाभ % = ((SP - CP) / CP) × 100',
          questionText: '₹400 की वस्तु को 15% लाभ पर बेचने पर विक्रय मूल्य ज्ञात कीजिए।',
          options: [],
          correctAnswer: '₹460',
          hindiSolution: 'SP = 400 + (400 × 15 / 100) = 400 + 60 = ₹460',
        },
        {
          questionType: 'true_false',
          difficulty: 'easy',
          relatedFormula: 'लाभ % = ((SP - CP) / CP) × 100',
          questionText: 'हानि प्रतिशत की गणना विक्रय मूल्य पर की जाती है।',
          options: ['सत्य (True)', 'असत्य (False)'],
          correctAnswer: 'असत्य (False)',
          hindiSolution: 'हानि प्रतिशत की गणना भी हमेशा क्रय मूल्य (CP) पर होती है।',
        },
      ],
    },
    {
      videoId: 'vidPL1',
      videoTitle: 'Profit & Loss Lecture',
      timestampSeconds: 210,
    }
  );

  assert.equal(mapped.noteEntries.length, 2);
  assert.equal(mapped.noteEntries[0].kind, 'formula');
  assert.equal(mapped.noteEntries[1].kind, 'note');
  assert.equal(mapped.noteEntries[0].timestampSeconds, 210);
  assert.equal(mapped.questions.length, 3);

  const numericalOnly = filterPracticeQuestions(mapped.questions, {
    questionType: 'numerical',
    scope: 'current',
    currentVideoId: 'vidPL1',
  });
  assert.equal(numericalOnly.length, 1);
  assert.equal(numericalOnly[0].correctAnswer, '₹460');

  assert.equal(isOptionCorrect('B) 25%', '25%'), true);
  assert.equal(isOptionCorrect('A) 20%', 'B) 25%'), false);

  const md = formatPracticeQuestionsAsMarkdown(
    mapped.questions,
    'Profit & Loss Practice'
  );
  assert.match(md, /प्रश्न 1\. \[03:30\]/);
  assert.match(md, /Numerical \(संख्यात्मक\)/);
  assert.match(md, /₹460/);
});

