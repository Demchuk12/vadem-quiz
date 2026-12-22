import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { injectMessages } from '@shared/i18n';
import {
  GameBoard,
  HostSession,
  MIN_PLAYERS,
  RoomLinks,
  RoomStatus,
  RoomStore,
  Standings,
  WinnerBanner,
  endPhaseOnTime,
  normalizeRoomCode,
  playGameSounds,
  type Player,
  type RoomCell,
} from '@entities/room';
import { SavedQuizzes } from '@entities/quiz';
import { AdjustScoreDialog } from '@features/adjust-score';
import { FinishGameButton } from '@features/finish-game';
import { Sound } from '@shared/lib';
import { SidebarLayout } from '@shared/ui';
import { VD_ALERT } from '@vadem/ui/alert';
import { VdButton } from '@vadem/ui/button';
import { VD_CARD } from '@vadem/ui/card';
import { VdIcon } from '@vadem/ui/icon';
import { HostBluffPanel } from '@widgets/host-bluff-panel';
import { HostEstatePanel } from '@widgets/host-estate-panel';
import { HostGuessPanel } from '@widgets/host-guess-panel';
import { HostQuestionPanel } from '@widgets/host-question-panel';
import { RoomHeader } from '@widgets/room-header';
import { RoomJoinInfo } from '@widgets/room-join-info';
import { MESSAGES } from '../i18n/messages';

@Component({
  selector: 'vq-host-page',
  imports: [
    RouterLink,
    VD_ALERT,
    VdButton,
    VD_CARD,
    VdIcon,
    AdjustScoreDialog,
    FinishGameButton,
    GameBoard,
    HostBluffPanel,
    HostEstatePanel,
    HostGuessPanel,
    HostQuestionPanel,
    RoomHeader,
    RoomJoinInfo,
    RoomStatus,
    SidebarLayout,
    Standings,
    WinnerBanner,
  ],
  providers: [RoomStore, HostSession],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './host-page.scss',
  templateUrl: './host-page.html',
})
export class HostPage implements OnInit {
  protected readonly t = injectMessages(MESSAGES);
  /** Room code from the URL. */
  readonly room = input.required<string>();

  protected readonly store = inject(RoomStore);
  protected readonly host = inject(HostSession);
  private readonly links = inject(RoomLinks);
  private readonly quizzes = inject(SavedQuizzes);

  protected readonly adjusting = signal<Player | null>(null);
  private readonly code = computed(() => normalizeRoomCode(this.room()));
  protected readonly streamUrl = computed(() => this.links.stream(this.code()));
  protected readonly joinUrl = computed(() => this.links.join(this.code()));
  /** Someone who came to look has no friends at hand: they are shown how to play alone. */
  protected readonly demo = computed(() =>
    this.quizzes.list().some((quiz) => quiz.demo && quiz.lastRoomCode === this.code()),
  );
  protected readonly minPlayers = computed(() => MIN_PLAYERS[this.store.room()?.mode ?? 'board']);

  constructor() {
    playGameSounds(this.store, inject(Sound));
    endPhaseOnTime(() => (this.host.authorized() ? this.host.key.token : null));
  }

  async ngOnInit(): Promise<void> {
    await this.store.connect(this.code());
    const room = this.store.room();
    if (room) await this.host.authorize(this.code(), room.id);
  }

  protected act(action: 'startGame' | 'nextRound'): void {
    void this.host.act((api, key) => api[action](key));
  }

  protected openQuestion(cell: RoomCell): void {
    void this.host.act((api, key) => api.openQuestion(key, cell.id));
  }
}
