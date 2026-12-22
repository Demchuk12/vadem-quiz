import { parseQuizDocument, quizProgress, type QuizDocument } from '@entities/quiz';
import { LOCALES } from '@shared/i18n';
import { demoQuiz } from './demo-quiz';

describe('demoQuiz', () => {
  it.each(LOCALES)('is complete and valid in "%s"', (locale) => {
    const quiz = demoQuiz(locale);
    expect(quizProgress(quiz)).toEqual({ complete: 18, total: 18, missingTitles: 0 });
    const { document } = parseQuizDocument(JSON.stringify(quiz), 'any');
    expect((document as QuizDocument).rounds).toEqual(quiz.rounds);
  });
});
