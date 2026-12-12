import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ApiError } from '@shared/api';
import { vi } from 'vitest';
import { RoomApi } from '../api/room-api';
import { RoomStore } from '../model/room-store';
import { endPhaseOnTime } from './end-phase';

describe('endPhaseOnTime', () => {
  afterEach(() => vi.useRealTimers());

  it('retries a failed or early deadline report and stops after it is accepted', async () => {
    vi.useFakeTimers();
    const expirePhase = vi
      .fn()
      .mockRejectedValueOnce(new ApiError('network'))
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RoomStore,
          useValue: { roomId: signal('room'), nextDeadline: signal(Date.now() + 500) },
        },
        { provide: RoomApi, useValue: { expirePhase } },
      ],
    });

    TestBed.runInInjectionContext(() => endPhaseOnTime(() => 'token'));
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(499);
    expect(expirePhase).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(expirePhase).toHaveBeenCalledWith('room', 'token');
    await vi.advanceTimersByTimeAsync(4_000);
    expect(expirePhase).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(expirePhase).toHaveBeenCalledTimes(3);
  });
});
