import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { connectDatabase, disconnectDatabase } from './connection.js';
import { BudgetTier, CustomizationOption, CustomizationStep, Product } from './models/index.js';

export async function seedIfEmpty(): Promise<void> {
  const existingBudgets = await BudgetTier.countDocuments();
  if (existingBudgets > 0) {
    return;
  }

  logger.info('Database is empty — seeding initial SLIME FACTORY catalog...');

  const budgets = await BudgetTier.insertMany([
    { label: 'До 249 ₴', maxPrice: 249, sortOrder: 1, isActive: true },
    { label: 'До 299 ₴', maxPrice: 299, sortOrder: 2, isActive: true },
    { label: 'До 349 ₴', maxPrice: 349, sortOrder: 3, isActive: true },
    { label: 'До 449 ₴', maxPrice: 449, sortOrder: 4, isActive: true },
  ]);

  const budgetIds = budgets.map((b) => b._id);

  await Product.insertMany([
    {
      slug: 'slime-pizza',
      name: 'Слайм-піца',
      description: 'Апетитний сенсорний набір у вигляді міні-піци з топінгами та соусом.',
      safetyWarning: 'Призначено для дітей 4–8 років під наглядом дорослих. Не є їстівним.',
      imageUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800',
      basePrice: 199,
      isActive: true,
      allowedBudgetIds: budgetIds,
      sortOrder: 1,
    },
    {
      slug: 'slime-donut',
      name: 'Слайм-пончик',
      description: 'Ніжний пончик з глазурʼю та яскравими декоративними посипками.',
      safetyWarning: 'Призначено для дітей 4–8 років під наглядом дорослих. Не є їстівним.',
      imageUrl: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=800',
      basePrice: 189,
      isActive: true,
      allowedBudgetIds: budgetIds,
      sortOrder: 2,
    },
    {
      slug: 'slime-ice-cream',
      name: 'Слайм-морозиво',
      description: 'Повітряний сенсорний ріжок або креманка з кульками та топінгом.',
      safetyWarning: 'Призначено для дітей 4–8 років під наглядом дорослих. Не є їстівним.',
      imageUrl: 'https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=800',
      basePrice: 179,
      isActive: true,
      allowedBudgetIds: budgetIds,
      sortOrder: 3,
    },
    {
      slug: 'slime-cupcake',
      name: 'Слайм-капкейк',
      description: 'Чарівний капкейк з пишною «кремовою» шапочкою та шармиками.',
      safetyWarning: 'Призначено для дітей 4–8 років під наглядом дорослих. Не є їстівним.',
      imageUrl: 'https://images.unsplash.com/photo-1576618148400-f54bed99fcfd?w=800',
      basePrice: 189,
      isActive: true,
      allowedBudgetIds: budgetIds,
      sortOrder: 4,
    },
    {
      slug: 'slime-cake',
      name: 'Слайм-торт',
      description: 'Великий святковий сенсорний торт з кількома шарами та декором.',
      safetyWarning: 'Призначено для дітей 4–8 років під наглядом дорослих. Не є їстівним.',
      imageUrl: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800',
      basePrice: 249,
      isActive: true,
      allowedBudgetIds: budgetIds.slice(1), // 299+ UAH
      sortOrder: 5,
    },
  ]);

  await CustomizationStep.insertMany([
    {
      key: 'texture',
      title: 'Текстура бази',
      promptText: 'Оберіть базову текстуру сенсорного виробу:',
      stepType: 'single_choice',
      isRequired: true,
      isSkippable: false,
      isActive: true,
      sortOrder: 1,
      productIds: [],
    },
    {
      key: 'color',
      title: 'Колір',
      promptText: 'Оберіть основний колір:',
      stepType: 'single_choice',
      isRequired: true,
      isSkippable: false,
      isActive: true,
      sortOrder: 2,
      productIds: [],
    },
    {
      key: 'scent',
      title: 'Аромат',
      promptText: 'Оберіть приємний аромат (сертифіковані ароматизатори для дитячих іграшок):',
      stepType: 'single_choice',
      isRequired: false,
      isSkippable: true,
      isActive: true,
      sortOrder: 3,
      productIds: [],
    },
    {
      key: 'decorations',
      title: 'Декор та наповнення',
      promptText: 'Оберіть один або декілька декоративних елементів:',
      stepType: 'multi_choice',
      isRequired: false,
      isSkippable: true,
      isActive: true,
      sortOrder: 4,
      productIds: [],
    },
    {
      key: 'packaging',
      title: 'Пакування',
      promptText: 'Оберіть варіант пакування:',
      stepType: 'single_choice',
      isRequired: true,
      isSkippable: false,
      isActive: true,
      sortOrder: 5,
      productIds: [],
    },
    {
      key: 'personalization',
      title: 'Персональна назва',
      promptText:
        'Введіть коротку персональну назву або побажання для етикетки (до 24 символів), або натисніть «Пропустити»:',
      stepType: 'text_input',
      isRequired: false,
      isSkippable: true,
      isActive: true,
      sortOrder: 6,
      maxLength: 24,
      additionalPriceForText: 20,
      productIds: [],
    },
  ]);

  await CustomizationOption.insertMany([
    // Textures
    {
      stepKey: 'texture',
      name: 'Глянцева (Glossy)',
      description: 'Гладка та блискуча текстура, приємно тягнеться.',
      additionalPrice: 0,
      isDefault: true,
      isActive: true,
      sortOrder: 1,
    },
    {
      stepKey: 'texture',
      name: 'Матова (Butter)',
      description: 'Ніжна кремова текстура, наче мʼяке вершкове масло.',
      additionalPrice: 15,
      isDefault: false,
      isActive: true,
      sortOrder: 2,
    },
    {
      stepKey: 'texture',
      name: 'Прозора (Clear)',
      description: 'Кришталево прозора основа — ідеально для блискіток.',
      additionalPrice: 20,
      isDefault: false,
      isActive: true,
      sortOrder: 3,
    },
    {
      stepKey: 'texture',
      name: 'Пухнаста (Fluffy)',
      description: 'Легка повітряна пінка, схожа на зефір.',
      additionalPrice: 20,
      isDefault: false,
      isActive: true,
      sortOrder: 4,
    },
    {
      stepKey: 'texture',
      name: 'Желейна (Jelly)',
      description: 'Пружна прохолодна желейна текстура.',
      additionalPrice: 15,
      isDefault: false,
      isActive: true,
      sortOrder: 5,
    },

    // Colors
    {
      stepKey: 'color',
      name: 'Рожевий',
      colorHex: '#FF85B3',
      colorEmoji: '🩷',
      additionalPrice: 0,
      isDefault: true,
      isActive: true,
      sortOrder: 1,
    },
    {
      stepKey: 'color',
      name: 'Блакитний',
      colorHex: '#7DD3FC',
      colorEmoji: '🩵',
      additionalPrice: 0,
      isDefault: false,
      isActive: true,
      sortOrder: 2,
    },
    {
      stepKey: 'color',
      name: 'Фіолетовий',
      colorHex: '#C084FC',
      colorEmoji: '💜',
      additionalPrice: 0,
      isDefault: false,
      isActive: true,
      sortOrder: 3,
    },
    {
      stepKey: 'color',
      name: 'Жовтий',
      colorHex: '#FDE047',
      colorEmoji: '💛',
      additionalPrice: 0,
      isDefault: false,
      isActive: true,
      sortOrder: 4,
    },
    {
      stepKey: 'color',
      name: 'Зелений',
      colorHex: '#86EFAC',
      colorEmoji: '💚',
      additionalPrice: 0,
      isDefault: false,
      isActive: true,
      sortOrder: 5,
    },
    {
      stepKey: 'color',
      name: 'Білий',
      colorHex: '#F8FAFC',
      colorEmoji: '🤍',
      additionalPrice: 0,
      isDefault: false,
      isActive: true,
      sortOrder: 6,
    },
    {
      stepKey: 'color',
      name: 'Червоний',
      colorHex: '#FB7185',
      colorEmoji: '❤️',
      additionalPrice: 0,
      isDefault: false,
      isActive: true,
      sortOrder: 7,
    },

    // Scents
    {
      stepKey: 'scent',
      name: 'Полуниця',
      description: 'Солодкий ягідний аромат стиглої полуниці.',
      colorEmoji: '🍓',
      additionalPrice: 0,
      isDefault: true,
      isActive: true,
      sortOrder: 1,
    },
    {
      stepKey: 'scent',
      name: 'Ваніль',
      description: 'Теплий ніжний аромат вершкової ванілі.',
      colorEmoji: '🍦',
      additionalPrice: 0,
      isDefault: false,
      isActive: true,
      sortOrder: 2,
    },
    {
      stepKey: 'scent',
      name: 'Бабл-гам',
      description: 'Веселий аромат солодкої жуйки.',
      colorEmoji: '🫧',
      additionalPrice: 10,
      isDefault: false,
      isActive: true,
      sortOrder: 3,
    },
    {
      stepKey: 'scent',
      name: 'Кавун',
      description: 'Свіжий літній аромат соковитого кавуна.',
      colorEmoji: '🍉',
      additionalPrice: 10,
      isDefault: false,
      isActive: true,
      sortOrder: 4,
    },
    {
      stepKey: 'scent',
      name: 'Чорниця',
      description: 'Ніжний лісовий ягідний аромат.',
      colorEmoji: '🫐',
      additionalPrice: 10,
      isDefault: false,
      isActive: true,
      sortOrder: 5,
    },
    {
      stepKey: 'scent',
      name: 'Кокос',
      description: 'Тропічний вершковий аромат кокосу.',
      colorEmoji: '🥥',
      additionalPrice: 10,
      isDefault: false,
      isActive: true,
      sortOrder: 6,
    },
    {
      stepKey: 'scent',
      name: 'Без аромату',
      description: 'Нейтральний варіант без додавання ароматизатора.',
      colorEmoji: '🚫',
      additionalPrice: 0,
      isDefault: false,
      isActive: true,
      sortOrder: 7,
    },

    // Decorations (multi-choice)
    {
      stepKey: 'decorations',
      name: 'Кольорова посипка',
      colorEmoji: '🌈',
      additionalPrice: 15,
      isDefault: false,
      isActive: true,
      sortOrder: 1,
    },
    {
      stepKey: 'decorations',
      name: 'Міні-фігурки десертів',
      colorEmoji: '🧁',
      additionalPrice: 25,
      isDefault: false,
      isActive: true,
      sortOrder: 2,
    },
    {
      stepKey: 'decorations',
      name: 'Зірочки',
      colorEmoji: '⭐',
      additionalPrice: 15,
      isDefault: false,
      isActive: true,
      sortOrder: 3,
    },
    {
      stepKey: 'decorations',
      name: 'Сердечка',
      colorEmoji: '💖',
      additionalPrice: 15,
      isDefault: false,
      isActive: true,
      sortOrder: 4,
    },
    {
      stepKey: 'decorations',
      name: 'Блискітки (Глітер)',
      colorEmoji: '✨',
      additionalPrice: 15,
      isDefault: false,
      isActive: true,
      sortOrder: 5,
    },
    {
      stepKey: 'decorations',
      name: 'Декоративні кульки',
      colorEmoji: '🔮',
      additionalPrice: 20,
      isDefault: false,
      isActive: true,
      sortOrder: 6,
    },

    // Packaging
    {
      stepKey: 'packaging',
      name: 'Стандартне пакування',
      description: 'Міцний герметичний контейнер з наліпкою бренду.',
      colorEmoji: '📦',
      additionalPrice: 0,
      isDefault: true,
      isActive: true,
      sortOrder: 1,
    },
    {
      stepKey: 'packaging',
      name: 'Подарункове пакування',
      description: 'Святкова коробочка зі стрічкою та конфеті.',
      colorEmoji: '🎁',
      additionalPrice: 40,
      isDefault: false,
      isActive: true,
      sortOrder: 2,
    },
    {
      stepKey: 'packaging',
      name: 'Іменна етикетка',
      description: 'Індивідуальна наліпка з імʼям дитини або написом.',
      colorEmoji: '🏷',
      additionalPrice: 25,
      isDefault: false,
      isActive: true,
      sortOrder: 3,
    },
  ]);

  logger.info('Seeded initial budgets, 5 products, 6 steps, and 27 options.');
}

// Allow running via `npm run seed`
const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
  connectDatabase(config.MONGODB_URI)
    .then(() => seedIfEmpty())
    .then(() => disconnectDatabase())
    .catch((err) => {
      logger.error(err, 'Failed to seed database');
      process.exit(1);
    });
}
