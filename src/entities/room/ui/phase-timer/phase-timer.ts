import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { injectMessages } from '@shared/i18n';
import { secondsLeft } from '../../lib/phase-clock';
import { RoomStore } from '../../model/room-store';
import { MESSAGES } from '../../i18n/messages';

/** The countdown of the current phase. Hidden when the phase has no clock. */
@Component({
  selector: 'vq-phase-timer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './phase-timer.scss',
  templateUrl: './phase-timer.html',
})
export class PhaseTimer {
  protected readonly t = injectMessages(MESSAGES);
  private readonly store = inject(RoomStore);
  private readonly now = signal(Date.now());

  readonly game = input(false);
  private readonly endsAt = computed(() =>
    this.game() ? this.store.gameEndsAt() : this.store.phaseEndsAt(),
  );
  protected readonly left = computed(() => secondsLeft(this.endsAt(), this.now()));
  protected readonly running = computed(() => this.endsAt() !== null);
  protected readonly display = computed(() => {
    const left = this.left();
    return this.game() ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 250);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
