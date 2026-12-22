import type { QuizDocument } from '@entities/quiz';
import type { Locale } from '@shared/i18n';

/** Question, answer, and why it is right. */
type Card = [string, string, string];

const QUIZZES: Record<Locale, { title: string; rounds: Record<string, Card[]>[] }> = {
  uk: {
    title: 'Демо: трохи про все',
    rounds: [
      {
        Географія: [
          ['Найвища гора України?', 'Говерла', 'Її висота 2061 метр.'],
          ['У якій країні живе найбільше людей?', 'Індія', 'У 2023 році вона випередила Китай.'],
          ['Найглибше озеро світу?', 'Байкал', 'Його глибина понад 1600 метрів.'],
          [
            'Столиця Австралії?',
            'Канберра',
            'Її збудували, щоб не обирати між Сіднеєм і Мельбурном.',
          ],
        ],
        Наука: [
          [
            'Найбільша планета Сонячної системи?',
            'Юпітер',
            'Він важчий за всі інші планети разом.',
          ],
          ['Який хімічний символ золота?', 'Au', 'Від латинського aurum.'],
          [
            'Скільки кісток у дорослої людини?',
            '206',
            'У немовляти їх більше: частина згодом зростається.',
          ],
          [
            'Яка морська тварина має три серця й блакитну кров?',
            'Восьминіг',
            'Кисень у його крові переносить мідь, а не залізо.',
          ],
        ],
        'Кіно й музика': [
          [
            'Який гурт переміг на Євробаченні 2022 року з піснею «Стефанія»?',
            'Kalush Orchestra',
            'Це була третя перемога України.',
          ],
          ['Як звуть ковбоя з «Історії іграшок»?', 'Вуді', 'Його найкращий друг — Базз Лайтер.'],
          ['Скільки клавіш у звичайного фортепіано?', '88', '52 білі та 36 чорних.'],
          [
            'Перший повнометражний мультфільм студії Disney?',
            '«Білосніжка та семеро гномів»',
            'Прем’єра відбулася 1937 року.',
          ],
        ],
      },
      {
        Історія: [
          ['У якому році Україна проголосила незалежність?', '1991', 'Акт ухвалили 24 серпня.'],
          ['Хто першим ступив на Місяць?', 'Ніл Армстронг', 'Це сталося в липні 1969 року.'],
          [
            'Як раніше називався Стамбул, столиця Візантії?',
            'Константинополь',
            'Місто носило ім’я імператора Костянтина.',
          ],
        ],
        Їжа: [
          ['З чого роблять хумус?', 'З нуту', 'До нього додають кунжутну пасту, лимон і часник.'],
          [
            'З якого міста походить піца?',
            'Неаполь',
            'Мистецтво неаполітанських піцайоло є у списку ЮНЕСКО.',
          ],
          ['Найдорожча у світі спеція?', 'Шафран', 'Це приймочки крокуса, які збирають вручну.'],
        ],
      },
    ],
  },
  en: {
    title: 'Demo: a bit of everything',
    rounds: [
      {
        Geography: [
          ['The highest mountain above sea level?', 'Everest', 'It is 8,849 metres high.'],
          ['Which country has the most people?', 'India', 'It overtook China in 2023.'],
          ['The deepest lake in the world?', 'Baikal', 'It is over 1,600 metres deep.'],
          [
            'The capital of Australia?',
            'Canberra',
            'It was built so as not to choose between Sydney and Melbourne.',
          ],
        ],
        Science: [
          [
            'The largest planet of the Solar System?',
            'Jupiter',
            'It is heavier than all the other planets together.',
          ],
          ['What is the chemical symbol of gold?', 'Au', 'From the Latin aurum.'],
          [
            'How many bones does an adult have?',
            '206',
            'A baby has more: some grow together later.',
          ],
          [
            'Which sea animal has three hearts and blue blood?',
            'The octopus',
            'Its blood carries oxygen with copper instead of iron.',
          ],
        ],
        'Films and music': [
          [
            'Which band won Eurovision 2022 with the song “Stefania”?',
            'Kalush Orchestra',
            'It was the third win for Ukraine.',
          ],
          [
            'What is the cowboy in “Toy Story” called?',
            'Woody',
            'His best friend is Buzz Lightyear.',
          ],
          ['How many keys does a standard piano have?', '88', '52 white and 36 black.'],
          [
            'Disney’s first full-length animated film?',
            '“Snow White and the Seven Dwarfs”',
            'It premiered in 1937.',
          ],
        ],
      },
      {
        History: [
          ['In which year did the Berlin Wall fall?', '1989', 'It had stood for 28 years.'],
          ['Who was the first to walk on the Moon?', 'Neil Armstrong', 'It happened in July 1969.'],
          [
            'What was Istanbul called as the capital of Byzantium?',
            'Constantinople',
            'It bore the name of Emperor Constantine.',
          ],
        ],
        Food: [
          ['What is hummus made of?', 'Chickpeas', 'With sesame paste, lemon and garlic.'],
          [
            'Which city does pizza come from?',
            'Naples',
            'The art of its pizza makers is on a UNESCO list.',
          ],
          [
            'The most expensive spice in the world?',
            'Saffron',
            'These are crocus stigmas, picked by hand.',
          ],
        ],
      },
    ],
  },
};

/** A short ready board: two rounds, the second one for double points. */
export function demoQuiz(locale: Locale): QuizDocument {
  const { title, rounds } = QUIZZES[locale];
  return {
    title,
    roundMultipliers: rounds.map((_, index) => index + 1),
    rounds: rounds.map((categories) => ({
      categories: Object.entries(categories).map(([name, cards]) => ({
        title: name,
        questions: cards.map(([text, answerText, explanation], index) => ({
          basePoints: (index + 1) * 200,
          text,
          imagePath: null,
          answerText,
          answerImagePath: null,
          explanation,
        })),
      })),
    })),
  };
}
