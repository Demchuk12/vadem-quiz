import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { I18n, injectMessages, type Locale } from '@shared/i18n';
import { QuizApi, SavedQuizzes, type SavedQuiz } from '@entities/quiz';
import { RoomApi, RoomSessions } from '@entities/room';
import { apiAction } from '@shared/api';
import { VdButton } from '@vadem/ui/button';
import { VdIcon } from '@vadem/ui/icon';
import { MESSAGES } from '../../i18n/messages';

/** Opens a room with a ready quiz, for someone who came to look and has nothing to play yet. */
@Component({
  selector: 'vq-try-demo-button',
  imports: [VdButton, VdIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './try-demo-button.scss',
  templateUrl: './try-demo-button.html',
})
export class TryDemoButton {
  protected readonly t = injectMessages(MESSAGES);
  private readonly i18n = inject(I18n);
  private readonly quizzes = inject(QuizApi);
  private readonly rooms = inject(RoomApi);
  private readonly saved = inject(SavedQuizzes);
  private readonly sessions = inject(RoomSessions);
  private readonly router = inject(Router);
  private readonly action = apiAction();

  protected readonly busy = this.action.busy;

  protected async start(): Promise<void> {
    await this.action.run(async () => {
      const quiz = await this.quiz(this.i18n.locale());
      const room = await this.rooms.create(quiz.id, quiz.token);
      this.sessions.saveHostToken(room.room_code, room.host_token);
      this.saved.save({ ...quiz, lastRoomCode: room.room_code });
      await this.router.navigate(['/host', room.room_code]);
    });
  }

  /** One demo quiz per language and browser, or every click would leave another in the database. */
  private async quiz(locale: Locale): Promise<SavedQuiz> {
    const existing = this.saved.list().find((quiz) => quiz.demo === locale);
    if (existing) return existing;

    const { demoQuiz } = await import('../../config/demo-quiz');
    const document = demoQuiz(locale);
    const { quiz_id: id, owner_token: token } = await this.quizzes.create(document.title);
    await this.quizzes.save(id, token, document);
    const quiz: SavedQuiz = { id, token, title: document.title, mode: 'board', demo: locale };
    this.saved.save(quiz);
    return quiz;
  }
}
