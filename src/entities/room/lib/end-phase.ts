import { effect, inject } from '@angular/core';
import { ApiError } from '@shared/api';
import { RoomApi } from '../api/room-api';
import { RoomStore } from '../model/room-store';

const RETRY_MS = 2_000;

/** Any participant with a room token can report a deadline. The server decides when to advance. */
export function endPhaseOnTime(getToken: () => string | null): void {
  const store = inject(RoomStore);
  const api = inject(RoomApi);

  effect((onCleanup) => {
    const token = getToken();
    const roomId = store.roomId();
    const deadline = store.nextDeadline();
    if (!token || !roomId || deadline === null) return;

    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const report = async () => {
      try {
        if (await api.expirePhase(roomId, token)) return;
      } catch (error) {
        if (error instanceof ApiError && error.code === 'not_authorized') return;
      }
      if (active) timer = setTimeout(report, RETRY_MS);
    };

    timer = setTimeout(report, Math.max(0, deadline - Date.now()));
    onCleanup(() => {
      active = false;
      clearTimeout(timer);
    });
  });
}
