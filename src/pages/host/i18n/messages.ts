import { defineMessages, plural } from '@shared/i18n';

export const MESSAGES = defineMessages({
  uk: {
    notHost: 'Ви не ведучий цієї гри',
    notHostText: 'Панель керування відкривається лише на пристрої, де гру створили.',
    toQuizzes: 'До моїх квізів',
    stream: 'Екран для стріму',
    start: 'Почати гру',
    minPlayers: (count: number) =>
      `Для цієї гри потрібно щонайменше ${count} ${plural('uk', count, { one: 'гравець', few: 'гравці', other: 'гравців' })}.`,
    demo: 'Це демо. Відкрийте гравця в новій вкладці, введіть нікнейм і поверніться сюди, щоб почати гру.',
    demoPlayer: 'Відкрити гравця',
    endRound: 'Завершити раунд достроково',
    roundOver: (round: number) => `Раунд ${round} завершено`,
    nextRound: 'Наступний раунд',
    results: 'Підбити підсумки',
    score: 'Рахунок',
  },
  en: {
    notHost: 'You are not the host of this game',
    notHostText: 'The controls open only on the device that created the game.',
    toQuizzes: 'To my quizzes',
    stream: 'Stream screen',
    start: 'Start the game',
    minPlayers: (count) => `This game needs at least ${count} players.`,
    demo: 'This is a demo. Open a player in a new tab, enter a nickname and come back here to start the game.',
    demoPlayer: 'Open a player',
    endRound: 'End the round early',
    roundOver: (round) => `Round ${round} is over`,
    nextRound: 'Next round',
    results: 'Show the results',
    score: 'Score',
  },
});
