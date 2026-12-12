import { Injectable, inject } from '@angular/core';
import { Rpc } from '@shared/api';
import type { PlayerSession } from '../model/room-sessions';
import type {
  BluffHostFact,
  EstateOfferDraft,
  BluffMyRound,
  GuessHostQuestion,
  HostAnswer,
  HostKey,
  JoinedRoom,
  NewRoom,
} from './room-api.types';

/** The game's database functions (see supabase/migrations). */
@Injectable({ providedIn: 'root' })
export class RoomApi {
  private readonly rpc = inject(Rpc);

  private hostCall<T>(fn: string, key: HostKey, args: Record<string, unknown> = {}): Promise<T> {
    return this.rpc.call(fn, { p_room_id: key.roomId, p_token: key.token, ...args });
  }

  create(quizId: string, quizToken: string): Promise<NewRoom> {
    return this.rpc.callRow('create_room', { p_quiz_id: quizId, p_quiz_token: quizToken });
  }
  isHost(key: HostKey): Promise<boolean> {
    return this.hostCall('is_room_host', key);
  }

  join(code: string, nickname: string): Promise<JoinedRoom> {
    return this.rpc.callRow('join_room', { p_code: code, p_nickname: nickname });
  }
  isPlayer(playerId: string, token: string): Promise<boolean> {
    return this.rpc.call('is_room_player', { p_player_id: playerId, p_token: token });
  }
  buzz(roomId: string, playerId: string, token: string): Promise<boolean> {
    return this.rpc.call('buzz', { p_room_id: roomId, p_player_id: playerId, p_token: token });
  }

  startGame(key: HostKey): Promise<void> {
    return this.hostCall('start_game', key);
  }
  openQuestion(key: HostKey, cellId: string): Promise<void> {
    return this.hostCall('open_question', key, { p_cell_id: cellId });
  }
  openBuzz(key: HostKey): Promise<void> {
    return this.hostCall('open_buzz', key);
  }
  async hostAnswer(key: HostKey): Promise<HostAnswer | null> {
    const rows = await this.hostCall<HostAnswer[]>('host_answer', key);
    return rows[0] ?? null;
  }
  judge(key: HostKey, correct: boolean): Promise<void> {
    return this.hostCall('judge', key, { p_correct: correct });
  }
  skipQuestion(key: HostKey): Promise<void> {
    return this.hostCall('skip_question', key);
  }
  returnToBoard(key: HostKey): Promise<void> {
    return this.hostCall('return_to_board', key);
  }
  nextRound(key: HostKey): Promise<void> {
    return this.hostCall('next_round', key);
  }
  finishGame(key: HostKey): Promise<void> {
    return this.hostCall('finish_game', key);
  }
  adjustScore(key: HostKey, playerId: string, delta: number): Promise<void> {
    return this.hostCall('adjust_score', key, { p_player_id: playerId, p_delta: delta });
  }

  // "Варіанти"
  bluffSubmit(roomId: string, playerId: string, token: string, text: string): Promise<void> {
    return this.rpc.call('bluff_submit', {
      p_room_id: roomId,
      p_player_id: playerId,
      p_token: token,
      p_text: text,
    });
  }
  bluffVote(roomId: string, playerId: string, token: string, optionId: string): Promise<void> {
    return this.rpc.call('bluff_vote', {
      p_room_id: roomId,
      p_player_id: playerId,
      p_token: token,
      p_option_id: optionId,
    });
  }
  async bluffMyRound(roomId: string, playerId: string, token: string): Promise<BluffMyRound> {
    const rows = await this.rpc.call<BluffMyRound[]>('bluff_my_round', {
      p_room_id: roomId,
      p_player_id: playerId,
      p_token: token,
    });
    return rows[0] ?? { answer: null, option_id: null };
  }
  bluffOpenVoting(key: HostKey): Promise<void> {
    return this.hostCall('bluff_open_voting', key);
  }
  bluffReveal(key: HostKey): Promise<void> {
    return this.hostCall('bluff_reveal', key);
  }
  bluffNext(key: HostKey): Promise<void> {
    return this.hostCall('bluff_next', key);
  }
  async bluffHostFact(key: HostKey): Promise<BluffHostFact | null> {
    const rows = await this.hostCall<BluffHostFact[]>('bluff_host_fact', key);
    return rows[0] ?? null;
  }

  // "На око"
  guessSubmit(roomId: string, playerId: string, token: string, value: number): Promise<void> {
    return this.rpc.call('guess_submit', {
      p_room_id: roomId,
      p_player_id: playerId,
      p_token: token,
      p_value: value,
    });
  }
  guessMyValue(roomId: string, playerId: string, token: string): Promise<number | null> {
    return this.rpc.call('guess_my_value', {
      p_room_id: roomId,
      p_player_id: playerId,
      p_token: token,
    });
  }
  guessReveal(key: HostKey): Promise<void> {
    return this.hostCall('guess_reveal', key);
  }
  guessNext(key: HostKey): Promise<void> {
    return this.hostCall('guess_next', key);
  }
  // "Господар"
  private playerCall(fn: string, session: PlayerSession, args: Record<string, unknown> = {}) {
    return this.rpc.call<void>(fn, {
      p_room_id: session.roomId,
      p_player_id: session.playerId,
      p_token: session.token,
      ...args,
    });
  }
  estate(
    action:
      | 'roll'
      | 'pay_bail'
      | 'buy'
      | 'decline'
      | 'end_turn'
      | 'pay_debt'
      | 'give_up'
      | 'cancel_offer',
    session: PlayerSession,
  ): Promise<void> {
    return this.playerCall(`estate_${action}`, session);
  }
  estateProperty(
    action: 'build' | 'sell_house' | 'mortgage' | 'redeem',
    session: PlayerSession,
    cell: number,
  ): Promise<void> {
    return this.playerCall(`estate_${action}`, session, { p_idx: cell });
  }
  estateBid(session: PlayerSession, amount: number): Promise<void> {
    return this.playerCall('estate_bid', session, { p_amount: amount });
  }
  estateOffer(session: PlayerSession, offer: EstateOfferDraft): Promise<void> {
    return this.playerCall('estate_offer', session, {
      p_to: offer.to,
      p_give_cells: offer.giveCells,
      p_get_cells: offer.getCells,
      p_give_money: offer.giveMoney,
      p_get_money: offer.getMoney,
    });
  }
  estateAnswer(session: PlayerSession, offerId: string, accept: boolean): Promise<void> {
    return this.playerCall('estate_answer', session, { p_offer_id: offerId, p_accept: accept });
  }
  /** Reports a deadline using either a host or player token. False means it is too early. */
  expirePhase(roomId: string, token: string): Promise<boolean> {
    return this.rpc.call('expire_phase', { p_room_id: roomId, p_token: token });
  }
  estateRemovePlayer(key: HostKey, playerId: string): Promise<void> {
    return this.hostCall('estate_remove_player', key, { p_player_id: playerId });
  }

  async guessHostQuestion(key: HostKey): Promise<GuessHostQuestion | null> {
    const rows = await this.hostCall<GuessHostQuestion[]>('guess_host_question', key);
    return rows[0] ?? null;
  }
}
