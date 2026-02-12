import TelegramBot from "node-telegram-bot-api";
import { IgClient } from "./IgClient";
import { InstagramAIAgent } from "../../Agent/InstagramAIAgent";

interface UserSession {
  client: IgClient;
  aiAgent: InstagramAIAgent;
  username: string;
  targetAccount?: string;
  isRunning: boolean;
  currentCycle: number;
  sessionStats: {
    totalPostsViewed: number;
    totalPostsLiked: number;
    totalPostsCommented: number;
    totalReelsViewed: number;
    totalReelsLiked: number;
    totalStoriesViewed: number;
    totalFollows: number;
    totalFeedPosts: number;
    totalFeedLikes: number;
    cyclesCompleted: number;
  };
}

export class InstagramManagerBot {
  private bot: TelegramBot;
  private userSessions: Map<number, UserSession> = new Map();
  private readonly MAX_CYCLES = 3;
  private readonly CYCLE_DURATION = 45; // minutes

  constructor(token: string) {
    try {
      console.log("🔄 Инициализация нового Telegram бота...");

      this.bot = new TelegramBot(token, {
        polling: {
          interval: 300,
          autoStart: true,
          params: {
            timeout: 10,
          },
        },
      });

      this.setupCommands();
      this.setupErrorHandling();
      console.log("✅ Новый Telegram бот успешно инициализирован");
    } catch (error) {
      console.error("❌ Ошибка инициализации Telegram бота:", error);
      throw error;
    }
  }

  private setupCommands() {
    this.bot.onText(/\/start/, async (msg) => {
      const chatId = msg.chat.id;

      await this.bot.sendMessage(
        chatId,
        `🤖 Instagram AI Assistant 2.0 - Полная Автоматизация\n\n` +
          `⚡ ОСНОВНЫЕ КОМАНДЫ:\n` +
          `🔹 /auto_start - Полная автоматизация (2-3 часа)\n` +
          `🔹 /quick_auto - Быстрая автоматизация (30-40 минут)\n\n` +
          `🔧 НАСТРОЙКА:\n` +
          `🔹 /setup username password target_user - Быстрая настройка\n` +
          `🔹 /login username password - Только вход\n` +
          `🔹 /target username - Установить цель\n\n` +
          `🎮 УПРАВЛЕНИЕ:\n` +
          `🔹 /status - Статус системы\n` +
          `🔹 /stop - Остановить автоматизацию\n` +
          `🔹 /stats - Детальная статистика\n\n` +
          `💡 ОСОБЕННОСТИ:\n` +
          `• 🤖 Полная автоматизация 2-3 часа\n` +
          `• ⚡ Быстрая автоматизация 30-40 минут\n` +
          `• 🎯 Естественное поведение человека\n` +
          `• 🔄 Умное чередование активностей\n` +
          `• 📊 Автоматическая статистика`
      );
    });

    this.bot.onText(/\/progress/, async (msg) => {
      const chatId = msg.chat.id;
      const session = this.userSessions.get(chatId);

      if (!session) {
        return await this.bot.sendMessage(
          chatId,
          "❌ Сначала настройте бота:\n/setup username password target_user"
        );
      }

      try {
        const monthlyStats = session.aiAgent.getMonthlyProgress();
        const overallProgress = session.aiAgent
          .getDatabaseManager()
          .getOverallProgress();

        const progressData = {
          monthlyStats,
          overallProgress,
        };

        const visualization = session.aiAgent
          .getContentManager()
          .getProgressVisualization(progressData);

        await this.bot.sendMessage(
          chatId,
          `📊 ДЕТАЛЬНАЯ СТАТИСТИКА ПРОГРЕССА\n\n${visualization}`
        );
      } catch (error) {
        await this.bot.sendMessage(
          chatId,
          "❌ Ошибка получения статистики прогресса"
        );
      }
    });

    this.bot.onText(/\/auto_start/, async (msg) => {
      const chatId = msg.chat.id;

      try {
        const session = this.userSessions.get(chatId);

        if (!session) {
          return await this.bot.sendMessage(
            chatId,
            "❌ Сначала настройте бота:\n/setup username password target_user"
          );
        }

        if (!session.targetAccount) {
          return await this.bot.sendMessage(
            chatId,
            "❌ Сначала установите целевой аккаунт:\n/target username"
          );
        }

        if (session.isRunning) {
          return await this.bot.sendMessage(
            chatId,
            "⚠️ Автоматизация уже запущена!\nИспользуйте /stop для остановки"
          );
        }

        session.isRunning = true;
        await this.startFullAutomation(chatId, session);
      } catch (error) {
        await this.bot.sendMessage(
          chatId,
          `❌ Ошибка запуска: ${
            error instanceof Error ? error.message : "Неизвестная ошибка"
          }`
        );
      }
    });

    this.bot.onText(/\/setup (.+) (.+) (.+)/, async (msg, match) => {
      const chatId = msg.chat.id;

      if (!match || match.length < 4) {
        return await this.bot.sendMessage(
          chatId,
          "❌ Формат: /setup username password target_user\nПример: /setup my_login my_pass target_account"
        );
      }

      const username = match[1];
      const password = match[2];
      const targetUser = match[3];

      try {
        await this.bot.sendMessage(
          chatId,
          "⚡ Начинаю быструю настройку системы..."
        );

        const igClient = new IgClient(username, password);
        await igClient.init();

        const aiAgent = new InstagramAIAgent(igClient);
        aiAgent.setTargetAccount(targetUser);

        this.userSessions.set(chatId, {
          client: igClient,
          aiAgent,
          username,
          targetAccount: targetUser,
          isRunning: false,
          currentCycle: 0,
          sessionStats: {
            totalPostsViewed: 0,
            totalPostsLiked: 0,
            totalPostsCommented: 0,
            totalReelsViewed: 0,
            totalReelsLiked: 0,
            totalStoriesViewed: 0,
            totalFollows: 0,
            totalFeedPosts: 0,
            totalFeedLikes: 0,
            cyclesCompleted: 0,
          },
        });

        await this.bot.sendMessage(
          chatId,
          `✅ Система настроена и готова!\n\n` +
            `👤 Аккаунт: @${username}\n` +
            `🎯 Цель: @${targetUser}\n\n` +
            `🚀 Запустите автоматизацию:\n/auto_start - полная (2-3 часа)\n/quick_auto - быстрая (30-40 мин)`
        );
      } catch (error) {
        await this.bot.sendMessage(
          chatId,
          `❌ Ошибка настройки: ${
            error instanceof Error ? error.message : "Неизвестная ошибка"
          }`
        );
      }
    });

    this.bot.onText(/\/login (.+) (.+)/, async (msg, match) => {
      const chatId = msg.chat.id;

      if (!match || match.length < 3) {
        return await this.bot.sendMessage(
          chatId,
          "❌ Формат: /login username password"
        );
      }

      const username = match[1];
      const password = match[2];

      try {
        const igClient = new IgClient(username, password);
        await igClient.init();

        const aiAgent = new InstagramAIAgent(igClient);

        this.userSessions.set(chatId, {
          client: igClient,
          aiAgent,
          username,
          isRunning: false,
          currentCycle: 0,
          sessionStats: {
            totalPostsViewed: 0,
            totalPostsLiked: 0,
            totalPostsCommented: 0,
            totalReelsViewed: 0,
            totalReelsLiked: 0,
            totalStoriesViewed: 0,
            totalFollows: 0,
            totalFeedPosts: 0,
            totalFeedLikes: 0,
            cyclesCompleted: 0,
          },
        });

        await this.bot.sendMessage(
          chatId,
          `✅ Успешный вход!\n👤 @${username}\n\n🎯 Установите цель:\n/target username`
        );
      } catch (error) {
        await this.bot.sendMessage(
          chatId,
          `❌ Ошибка входа: ${
            error instanceof Error ? error.message : "Неизвестная ошибка"
          }`
        );
      }
    });

    this.bot.onText(/\/target (.+)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const session = this.userSessions.get(chatId);

      if (!session) {
        return await this.bot.sendMessage(
          chatId,
          "❌ Сначала войдите в систему: /login username password"
        );
      }

      if (!match || !match[1]) {
        return await this.bot.sendMessage(
          chatId,
          "❌ Формат: /target username"
        );
      }

      const targetUser = match[1];
      session.targetAccount = targetUser;
      session.aiAgent.setTargetAccount(targetUser);

      await this.bot.sendMessage(
        chatId,
        `🎯 Целевой аккаунт установлен: @${targetUser}\n\n🚀 Запустите:\n/auto_start - полная\n/quick_auto - быстрая`
      );
    });

    this.bot.onText(/\/history/, async (msg) => {
      const chatId = msg.chat.id;
      const session = this.userSessions.get(chatId);

      if (!session) {
        return await this.bot.sendMessage(
          chatId,
          "❌ Сначала настройте бота:\n/setup username password target_user"
        );
      }

      try {
        const history = session.aiAgent
          .getDatabaseManager()
          .getProgressHistory(7); // 7 дней
        const overallProgress = session.aiAgent
          .getDatabaseManager()
          .getOverallProgress();

        let historyMessage = `📅 ИСТОРИЯ ПРОГРЕССА (7 дней):\n\n`;

        history.forEach((day) => {
          historyMessage +=
            `📅 ${day.date}:\n` +
            `├─ 📊 Прогресс: ${day.dailySummary.dailyProgress.toFixed(1)}%\n` +
            `├─ 📸 Посты: ${day.dailySummary.postsViewed} просмотрено\n` +
            `├─ 🎥 Рилы: ${day.dailySummary.reelsViewed} просмотрено\n` +
            `├─ 📱 Stories: ${day.dailySummary.storiesViewed} просмотрено\n` +
            `├─ 👥 Подписки: ${day.dailySummary.follows}\n` +
            `└─ ⏱️ Время: ${Math.round(day.dailySummary.totalTime)} мин\n\n`;
        });

        historyMessage +=
          `📈 ОБЩАЯ СТАТИСТИКА:\n` +
          `├─ 📅 Дней работы: ${overallProgress.totalDays}\n` +
          `├─ 🏆 Лучший день: ${
            overallProgress.bestDay
              ? `${overallProgress.bestDay.progress.toFixed(1)}%`
              : "Нет данных"
          }\n` +
          `└─ 📊 Средний прогресс: ${overallProgress.averageDailyProgress.toFixed(
            1
          )}%`;

        await this.bot.sendMessage(chatId, historyMessage);
      } catch (error) {
        await this.bot.sendMessage(chatId, "❌ Ошибка получения истории");
      }
    });

    this.bot.onText(/\/initial_setup/, async (msg) => {
      const chatId = msg.chat.id;

      try {
        const session = this.userSessions.get(chatId);

        if (!session) {
          return await this.bot.sendMessage(
            chatId,
            "❌ Сначала настройте бота:\n/setup username password target_user"
          );
        }

        if (!session.targetAccount) {
          return await this.bot.sendMessage(
            chatId,
            "❌ Сначала установите целевой аккаунт:\n/target username"
          );
        }

        if (session.isRunning) {
          return await this.bot.sendMessage(
            chatId,
            "⚠️ Автоматизация уже запущена!\nИспользуйте /stop для остановки"
          );
        }

        session.isRunning = true;
        await this.startInitialSetup(chatId, session);
      } catch (error) {
        await this.bot.sendMessage(
          chatId,
          `❌ Ошибка запуска: ${
            error instanceof Error ? error.message : "Неизвестная ошибка"
          }`
        );
      }
    });

    this.bot.onText(/\/status/, async (msg) => {
      const chatId = msg.chat.id;
      const session = this.userSessions.get(chatId);

      if (!session) {
        return await this.bot.sendMessage(
          chatId,
          "❌ Система не настроена\nИспользуйте: /setup username password target_user"
        );
      }

      const status = session.isRunning ? "🟢 Запущена" : "🔴 Остановлена";
      const target = session.targetAccount || "Не установлена"; // Безопасное отображение

      await this.bot.sendMessage(
        chatId,
        `🤖 Статус системы\n\n` +
          `👤 Аккаунт: @${session.username}\n` +
          `🎯 Цель: @${target}\n` +
          `🔄 Автоматизация: ${status}\n` +
          `📊 Цикл: ${session.currentCycle}/${this.MAX_CYCLES}`
      );
    });

    this.bot.onText(/\/stats/, async (msg) => {
      const chatId = msg.chat.id;
      const session = this.userSessions.get(chatId);

      if (!session) {
        return await this.bot.sendMessage(
          chatId,
          "❌ Сначала настройте систему"
        );
      }

      try {
        const stats = session.aiAgent.getStatsSummary();

        await this.bot.sendMessage(
          chatId,
          `📊 Детальная статистика\n\n` +
            `📈 Всего действий: ${stats.totalActions}\n` +
            `✅ Успешных: ${stats.successfulActions} (${stats.successRate}%)\n` +
            `📖 Постов в базе: ${stats.totalPosts}\n` +
            `📱 Сторис просмотрено: ${stats.totalStories}\n` +
            `🎥 Reels просмотрено: ${stats.totalReels}\n` +
            `💝 Средняя вовлеченность: ${stats.averageEngagement}%`
        );
      } catch (error) {
        await this.bot.sendMessage(chatId, "❌ Ошибка получения статистики");
      }
    });

    this.bot.onText(/\/stop/, async (msg) => {
      const chatId = msg.chat.id;
      const session = this.userSessions.get(chatId);

      if (!session) {
        return await this.bot.sendMessage(
          chatId,
          "❌ Активная сессия не найдена"
        );
      }

      session.isRunning = false;
      await this.bot.sendMessage(
        chatId,
        "🛑 Автоматизация остановлена\n\nДля продолжения: /auto_start или /quick_auto"
      );
    });

    this.bot.onText(/\/cleanup/, async (msg) => {
      const chatId = msg.chat.id;
      const session = this.userSessions.get(chatId);

      if (session) {
        try {
          await session.client.close();
        } catch (error) {}
        this.userSessions.delete(chatId);
      }

      await this.bot.sendMessage(
        chatId,
        "🧹 Сессия очищена\n\nДля нового запуска: /setup username password target_user"
      );
    });
  }

  private async startInitialSetup(chatId: number, session: UserSession) {
    try {
      await this.bot.sendMessage(
        chatId,
        `🎯 ЗАПУСК ПЕРВОНАЧАЛЬНОЙ НАСТРОЙКИ\n\n` +
          `👤 Аккаунт: @${session.username}\n` +
          `🎯 Цель: @${session.targetAccount || ""}\n\n` +
          `📋 ПЛАН НАСТРОЙКИ:\n` +
          `1. 📸 Сканирование всех постов\n` +
          `2. 🎥 Сканирование всех рилсов\n` +
          `3. 📌 Просмотр закрепленных историй\n` +
          `4. 💾 Сохранение в базу данных\n\n` +
          `Система начинает работу...`
      );

      await this.bot.sendMessage(
        chatId,
        `📸 ШАГ 1: Начинаю сканирование всех постов...\n` +
          `Это может занять некоторое время`
      );

      const totalPosts = await session.aiAgent.scanAllPostsComprehensive();

      await this.bot.sendMessage(
        chatId,
        `✅ Сканирование постов завершено!\n` +
          `📊 Найдено постов: ${totalPosts}`
      );

      await this.bot.sendMessage(
        chatId,
        `🎥 ШАГ 2: Начинаю сканирование всех рилсов...\n` +
          `Собираю информацию о видео-контенте`
      );

      const totalReels = await session.aiAgent.scanAllReelsComprehensive();

      await this.bot.sendMessage(
        chatId,
        `✅ Сканирование рилсов завершено!\n` +
          `📊 Найдено рилсов: ${totalReels}`
      );

      await this.bot.sendMessage(
        chatId,
        `📌 ШАГ 3: Проверяю закрепленные истории...`
      );

      const pinnedStoriesSuccess = await session.aiAgent.watchPinnedStories();

      if (pinnedStoriesSuccess) {
        await this.bot.sendMessage(
          chatId,
          `✅ Все закрепленные истории просмотрены!\n💾 Сохранено в базу - больше не будем смотреть`
        );
      } else {
        await this.bot.sendMessage(
          chatId,
          `📌 Закрепленные истории не найдены или уже просмотрены`
        );
      }

      await session.aiAgent.saveAllData();

      const postStats = session.aiAgent.getDatabaseStats();
      const reelsStats = session.aiAgent.getReelsStats();

      await this.bot.sendMessage(
        chatId,
        `🎉 ПЕРВОНАЧАЛЬНАЯ НАСТРОЙКА ЗАВЕРШЕНА!\n\n` +
          `📊 ИТОГИ:\n` +
          `• 📸 Постов сохранено: ${totalPosts}\n` +
          `• 🎥 Рилсов сохранено: ${totalReels}\n` +
          `• 📌 Закрепленные истории просмотрены\n` +
          `• 💾 Все данные сохранены в базу\n\n` +
          `🚀 Теперь можно запускать автоматизацию:\n` +
          `/auto_start - полная (2-3 часа)\n` +
          `/quick_auto - быстрая (30-40 мин)`
      );

      session.isRunning = false;
    } catch (error) {
      await this.bot.sendMessage(
        chatId,
        `❌ Ошибка первоначальной настройки:\n\n${
          error instanceof Error ? error.message : "Неизвестная ошибка"
        }`
      );
      session.isRunning = false;
    }
  }

  private async startFullAutomation(chatId: number, session: UserSession) {
    if (!session.targetAccount) {
      await this.bot.sendMessage(
        chatId,
        "❌ Целевой аккаунт не установлен. Используйте /target username"
      );
      session.isRunning = false;
      return;
    }

    const targetAccount = session.targetAccount; // Сохраняем в константу для безопасного использования

    try {
      await this.bot.sendMessage(
        chatId,
        `🚀 ЗАПУСК АВТОМАТИЗАЦИИ\n\n` +
          `👤 Аккаунт: @${session.username}\n` +
          `🎯 Цель: @${targetAccount}\n` + // Используем сохраненную константу
          `⏱️ Продолжительность: 2-3 часа\n` +
          `🔄 Количество циклов: ${this.MAX_CYCLES}\n\n` +
          `Система начинает работу...`
      );

      session.aiAgent.getDatabaseManager().resetCurrentSession();

      const randomizedCycles = this.getRandomizedCycles();

      for (
        let cycle = 1;
        cycle <= this.MAX_CYCLES && session.isRunning;
        cycle++
      ) {
        session.currentCycle = cycle;
        const activityType = randomizedCycles[cycle - 1];

        await this.bot.sendMessage(
          chatId,
          `🔄 Цикл ${cycle}/${this.MAX_CYCLES}\n` +
            `Активность: ${this.getActivityName(activityType)}\n` +
            `Начинаю сессию...`
        );

        await this.executeAutomationCycle(
          chatId,
          session,
          cycle,
          false,
          activityType
        );

        if (session.isRunning) {
          await this.bot.sendMessage(
            chatId,
            `🏠 Возвращаюсь на базовую страницу...`
          );
          await session.aiAgent.navigateTo({
            destination: "profile",
            target: targetAccount, // Используем сохраненную константу
            waitForLoad: true,
          });

          if (cycle < this.MAX_CYCLES) {
            const pauseMinutes = 1 + Math.floor(Math.random() * 2);
            await this.bot.sendMessage(
              chatId,
              `⏸️ Короткая пауза: ${pauseMinutes} минут\n` +
                `Бот готовится к следующему циклу...`
            );
            await this.delay(pauseMinutes * 60 * 1000);
          }
        }
      }

      if (session.isRunning) {
        await this.sendFinalSessionReport(chatId, session);

        session.isRunning = false;
        session.currentCycle = 0;
      }
    } catch (error) {
      await this.bot.sendMessage(
        chatId,
        `❌ Критическая ошибка автоматизации:\n\n${
          error instanceof Error ? error.message : "Неизвестная ошибка"
        }`
      );
      session.isRunning = false;
    }
  }

  private getActivityName(activityType: string): string {
    const names: { [key: string]: string } = {
      target_interaction: "Взаимодействие с целевым пользователем",
      feed_exploration: "Исследование ленты и подписки",
      reels_exploration: "Просмотр рилсов и рекомендаций",
    };
    return names[activityType] || "Активность";
  }

  private getRandomizedCycles(): string[] {
    const cycles = [
      "target_interaction",
      "feed_exploration",
      "reels_exploration",
    ];

    for (let i = cycles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cycles[i], cycles[j]] = [cycles[j], cycles[i]];
    }

    console.log(`🎲 Рандомный порядок циклов: ${cycles.join(" -> ")}`);
    return cycles;
  }

  private async executeAutomationCycle(
    chatId: number,
    session: UserSession,
    cycle: number,
    isQuick: boolean,
    activityType: string
  ): Promise<void> {
    console.log(
      `🔄 ЗАПУСК ЦИКЛА ${cycle} (${activityType}, ${
        isQuick ? "быстрый" : "полный"
      })`
    );

    const cycleStartTime = Date.now();
    const cycleActivities: any[] = [];
    let cyclePosts = { viewed: 0, liked: 0, commented: 0 };
    let cycleReels = { viewed: 0, liked: 0 };
    let cycleStories = { viewed: 0 };
    let cycleFollows = { count: 0, users: [] as string[] };
    let cycleFeedActivity = { postsViewed: 0, likesGiven: 0 };

    try {
      console.log(`🎯 Начинаю выполнение цикла: ${activityType}`);

      switch (activityType) {
        case "target_interaction":
          await this.executeTargetInteraction(
            chatId,
            session,
            isQuick,
            cycleActivities,
            cyclePosts,
            cycleReels,
            cycleStories
          );
          break;
        case "feed_exploration":
          await this.executeFeedExploration(
            chatId,
            session,
            isQuick,
            cycleActivities,
            cycleFeedActivity,
            cycleFollows
          );
          break;
        case "reels_exploration":
          await this.executeReelsExploration(
            chatId,
            session,
            isQuick,
            cycleActivities,
            cycleReels,
            cycleFeedActivity
          );
          break;
      }

      session.sessionStats.totalPostsViewed += cyclePosts.viewed;
      session.sessionStats.totalPostsLiked += cyclePosts.liked;
      session.sessionStats.totalPostsCommented += cyclePosts.commented;
      session.sessionStats.totalReelsViewed += cycleReels.viewed;
      session.sessionStats.totalReelsLiked += cycleReels.liked;
      session.sessionStats.totalStoriesViewed += cycleStories.viewed || 0;
      session.sessionStats.totalFollows += cycleFollows.count || 0;
      session.sessionStats.totalFeedPosts += cycleFeedActivity.postsViewed || 0;
      session.sessionStats.totalFeedLikes += cycleFeedActivity.likesGiven || 0;
      session.sessionStats.cyclesCompleted = cycle;

      console.log(`📊 Данные для записи цикла ${cycle}:`, {
        activities: cycleActivities.length,
        posts: cyclePosts,
        reels: cycleReels,
        stories: cycleStories,
        follows: cycleFollows,
        feedActivity: cycleFeedActivity,
      });

      const cycleDuration = (Date.now() - cycleStartTime) / 60000;

      try {
        await session.aiAgent.getDatabaseManager().recordCycleProgress({
          cycleNumber: cycle,
          activities: cycleActivities,
          posts: cyclePosts,
          reels: cycleReels,
          stories: cycleStories,
          follows: cycleFollows,
          feedActivity: cycleFeedActivity,
          duration: cycleDuration,
        });
        console.log(`✅ Прогресс цикла ${cycle} записан`);
      } catch (error) {
        console.log(`❌ Ошибка записи прогресса цикла ${cycle}:`, error);
      }

      await this.sendCycleReport(chatId, cycle, activityType, {
        posts: cyclePosts,
        reels: cycleReels,
        stories: cycleStories,
        follows: cycleFollows,
        feedActivity: cycleFeedActivity,
        activities: cycleActivities,
        duration: cycleDuration,
      });
    } catch (error) {
      console.log(`❌ Ошибка в цикле ${cycle}:`, error);
      await this.bot.sendMessage(
        chatId,
        `❌ Цикл ${cycle} завершен с ошибкой: ${
          error instanceof Error ? error.message : "Неизвестная ошибка"
        }`
      );
    }
  }

  private async sendFinalSessionReport(
    chatId: number,
    session: UserSession
  ): Promise<void> {
    const stats = session.sessionStats;

    await this.bot.sendMessage(
      chatId,
      `🎉 АВТОМАТИЗАЦИЯ ЗАВЕРШЕНА!\n\n` +
        `📊 ИТОГИ ${stats.cyclesCompleted} ЦИКЛОВ:\n\n` +
        `🎯 ЦЕЛЕВОЙ ПОЛЬЗОВАТЕЛЬ:\n` +
        `├─ 📸 Постов просмотрено: ${stats.totalPostsViewed}\n` +
        `├─ ❤️ Постов лайкнуто: ${stats.totalPostsLiked}\n` +
        `├─ 💬 Постов прокомментировано: ${stats.totalPostsCommented}\n` +
        `├─ 🎥 Рилов просмотрено: ${stats.totalReelsViewed}\n` +
        `├─ ❤️ Рилов лайкнуто: ${stats.totalReelsLiked}\n` +
        `└─ 📱 Stories просмотрено: ${stats.totalStoriesViewed}\n\n` +
        `🌐 ОБЩАЯ АКТИВНОСТЬ:\n` +
        `├─ 👥 Подписок: ${stats.totalFollows}\n` +
        `├─ 📰 Постов в ленте: ${stats.totalFeedPosts}\n` +
        `└─ ❤️ Лайков в ленте: ${stats.totalFeedLikes}\n\n` +
        `🔄 Для нового запуска: /auto_start`
    );
  }

private async executeTargetInteraction(
  chatId: number,
  session: UserSession,
  isQuick: boolean,
  cycleActivities: any[],
  cyclePosts: { viewed: number; liked: number; commented: number },
  cycleReels: { viewed: number; liked: number },
  cycleStories: { viewed: number }
): Promise<void> {
  if (!session.targetAccount) {
    await this.bot.sendMessage(chatId, "❌ Целевой аккаунт не установлен");
    return;
  }

  const targetAccount = session.targetAccount;

  await this.bot.sendMessage(
    chatId, 
    `🎯 ЦИКЛ: Взаимодействие с @${targetAccount}`
  );

  try {
    // 1. Переходим на профиль
    await this.bot.sendMessage(chatId, `🧭 Перехожу на профиль...`);
    
    const page = session.aiAgent.getIgClient().getPage();
    if (!page) return;

    await page.goto(`https://www.instagram.com/${targetAccount}/`, {
      waitUntil: 'networkidle0',
      timeout: 60000
    });

    // Ждем загрузки 10 секунд
    await session.aiAgent.humanDelay(10000, 10000);
    await this.bot.sendMessage(chatId, `✅ Профиль загружен`);

    // 2. Проверяем новые посты (2 скролла)
    const newPostsCount = await this.checkForNewPostsFromProfile(
      chatId, 
      session, 
      targetAccount
    );

    // 3. ✅ ДОБАВЛЯЕМ ПРОВЕРКУ СВЕЖИХ ИСТОРИЙ
    const storiesWatched = await this.checkAndWatchFreshStories(
      chatId,
      session,
      targetAccount
    );
    cycleStories.viewed = storiesWatched;

    // 4. Взаимодействие с постами
    await this.bot.sendMessage(chatId, `📸 Начинаю просмотр постов...`);
    
    const postsResult = await this.smartInteractWithTargetPosts(
      chatId, 
      session, 
      isQuick ? 10 : 15
    );
    
    Object.assign(cyclePosts, postsResult);

    // 5. Взаимодействие с рилсами
    await this.bot.sendMessage(chatId, `🎥 Начинаю просмотр рилсов...`);
    
    const reelsResult = await this.smartInteractWithTargetReels(
      chatId, 
      session, 
      isQuick ? 8 : 12
    );
    
    Object.assign(cycleReels, reelsResult);

    // ТОЛЬКО ОДНО ИТОГОВОЕ СООБЩЕНИЕ
    await this.bot.sendMessage(
      chatId,
      `✅ Взаимодействие завершено:\n` +
      `📸 Постов: ${postsResult.viewed} просмотрено, ${postsResult.liked} лайков, ${postsResult.commented} комментариев\n` +
      `🎥 Рилов: ${reelsResult.viewed} просмотрено, ${reelsResult.liked} лайков\n` +
      `📱 Историй: ${storiesWatched} просмотрено`
    );

    cycleActivities.push({
      type: "target_interaction",
      details: { 
        posts: postsResult, 
        reels: reelsResult,
        stories: { viewed: storiesWatched }
      },
      duration: 20,
      success: postsResult.viewed > 0 || reelsResult.viewed > 0 || storiesWatched > 0,
    });

  } catch (error) {
    console.log(`❌ Ошибка в target_interaction:`, error);
    await this.bot.sendMessage(chatId, `❌ Ошибка в цикле взаимодействия: ${error}`);
  }
}

private async checkForNewPostsFromProfile(
  chatId: number,
  session: UserSession,
  targetAccount: string
): Promise<number> {
  const page = session.aiAgent.getIgClient().getPage();
  if (!page) return 0;

  try {
    await this.bot.sendMessage(chatId, `🔍 Проверяю новые посты...`);

    await session.aiAgent.humanDelay(5000, 7000);

    const existingPostIds = new Set(
      session.aiAgent.getDatabaseManager().getAllPosts().map((post: any) => post.postId)
    );

    let newPostsCount = 0;
    const seenPosts = new Set<string>();

    for (let scroll = 0; scroll < 2; scroll++) {
      const currentPosts = await this.extractAllVisiblePostsFromProfile(page);
      
      let newPostsFound = 0;
      for (const postUrl of currentPosts) {
        const postId = this.extractPostId(postUrl);
        if (!existingPostIds.has(postId) && !seenPosts.has(postId)) {
          seenPosts.add(postId);
          await session.aiAgent.getDatabaseManager().addPostToDatabase(postUrl);
          newPostsCount++;
          newPostsFound++;
          console.log(`🆕 Найден новый пост: ${postId}`);
        }
      }

      console.log(`📊 На скролле ${scroll + 1}: найдено ${newPostsFound} новых постов`);

      // Скроллим вниз
      if (scroll < 1) { // Скроллим только 1 раз (второй раз уже не нужно)
        await page.evaluate(() => {
          window.scrollBy(0, 800);
        });
        await session.aiAgent.humanDelay(2000, 3000);
      }
    }

    if (newPostsCount > 0) {
      await session.aiAgent.getDatabaseManager().savePostsDatabase();
      await this.bot.sendMessage(chatId, `✅ Найдено новых постов: ${newPostsCount}`);
    } else {
      await this.bot.sendMessage(chatId, `✅ Новых постов не найдено`);
    }

    return newPostsCount;

  } catch (error) {
    console.log("❌ Ошибка проверки новых постов:", error);
    await this.bot.sendMessage(chatId, `❌ Ошибка проверки новых постов`);
    return 0;
  }
}

private async extractAllVisiblePostsFromProfile(page: any): Promise<string[]> {
  try {
    const posts = await page.$$eval('a[href*="/p/"]', (links: any[]) => {
      return links
        .map(link => link.getAttribute("href"))
        .filter(href => href && href.includes("/p/") && !href.includes("/p/guide/"));
    });
    return posts;
  } catch (error) {
    return [];
  }
}

private async smartInteractWithTargetPosts(
  chatId: number,
  session: UserSession,
  percentage: number
): Promise<{ viewed: number; liked: number; commented: number; skipped: number }> {
  const posts = session.aiAgent.getDatabaseManager().getPostsForInteraction(percentage);

  let viewed = 0;
  let liked = 0;
  let commented = 0;
  let skipped = 0;

  const page = session.aiAgent.getIgClient().getPage();
  if (!page) return { viewed: 0, liked: 0, commented: 0, skipped: 0 };

  await this.bot.sendMessage(
    chatId,
    `📸 Начинаю взаимодействие с ${posts.length} постами...`
  );

  for (const post of posts) {
    try {
      const needsLike = !post.liked;
      const needsComment = !post.commented;

      if (!needsLike && !needsComment) {
        skipped++;
        continue;
      }

      console.log(`📸 Обрабатываю пост: ${post.postId}`);
      
      // Быстро открываем пост
      const postUrl = `https://www.instagram.com${post.url}`;
      
      await page.goto(postUrl, {
        waitUntil: 'networkidle0',
        timeout: 30000 // Уменьшили таймаут
      });

      // Быстрая загрузка
      await session.aiAgent.humanDelay(2000, 3000);

      // Проверяем загрузку
      const currentUrl = page.url();
      if (!currentUrl.includes('/p/')) {
        console.log(`❌ Не удалось загрузить пост ${post.postId}`);
        skipped++;
        continue;
      }

      viewed++;
      await session.aiAgent.getDatabaseManager().markPostAsViewed(post.postId);

      // ✅ БЫСТРЫЙ ЛАЙК
      if (needsLike && Math.random() < 0.8) { // Увеличили вероятность лайка
        console.log(`❤️ Ставлю лайк на пост ${post.postId}...`);
        
        const likeSuccess = await this.likePostOnPostPage(page, session);
        if (likeSuccess) {
          liked++;
          console.log(`✅ Лайк успешно поставлен на пост ${post.postId}`);
          
          // Обновляем базу данных
          await session.aiAgent.getDatabaseManager().updatePostInteraction(
            post.postId,
            { liked: true }
          );
        } else {
          console.log(`❌ Не удалось поставить лайк на пост ${post.postId}`);
        }
        
        // Короткая пауза после лайка
        await session.aiAgent.humanDelay(1000, 2000);
      }

      // Комментарий (редко)
      if (needsComment && Math.random() < 0.05) { // Уменьшили вероятность комментария
        console.log(`💬 Пытаюсь оставить комментарий...`);
        
        const commentSuccess = await this.commentOnPostPage(page, session);
        if (commentSuccess) {
          commented++;
          console.log(`✅ Комментарий оставлен!`);
          
          await session.aiAgent.getDatabaseManager().updatePostInteraction(
            post.postId,
            { commented: true }
          );
        }
      }

    } catch (error) {
      console.log(`❌ Ошибка с постом ${post.postId}:`, error);
      skipped++;
      continue;
    }
  }

  // Быстро возвращаемся на профиль
  if (session.targetAccount && posts.length > 0) {
    try {
      await page.goto(`https://www.instagram.com/${session.targetAccount}/`, {
        waitUntil: 'networkidle0',
        timeout: 10000
      });
    } catch (error) {
      console.log("⚠️ Не удалось быстро вернуться на профиль");
    }
  }

  await this.bot.sendMessage(
    chatId,
    `✅ Взаимодействие с постами завершено:\n` +
    `├─ Просмотрено: ${viewed}\n` +
    `├─ Лайков: ${liked}\n` +
    `├─ Комментариев: ${commented}\n` +
    `└─ Пропущено: ${skipped}`
  );

  return { viewed, liked, commented, skipped };
}


private async likePostOnPostPage(page: any, session: UserSession): Promise<boolean> {
  try {
    console.log("❤️ Начинаю процесс лайка поста...");
    
    // Ждем полной загрузки страницы
    await session.aiAgent.humanDelay(3000, 5000);

    // ✅ ПРОВЕРЯЕМ, НЕ ПОСТАВЛЕН ЛИ УЖЕ ЛАЙК
    const isAlreadyLiked = await this.checkIfAlreadyLiked(page);
    if (isAlreadyLiked) {
      console.log("✅ Лайк уже поставлен ранее");
      return true;
    }

    // ✅ ПРОСТОЙ И НАДЕЖНЫЙ МЕТОД ЛАЙКА
    console.log("🔄 Использую простой метод лайка...");
    
    // Способ 1: Клик по SVG (самый надежный)
    const likeSuccess1 = await this.simpleLikeClick(page, session);
    if (likeSuccess1) {
      console.log("✅ Лайк успешно поставлен через SVG клик!");
      return true;
    }

    // Способ 3: Клик по кнопке
    const likeSuccess3 = await this.buttonLikeClick(page, session);
    if (likeSuccess3) {
      console.log("✅ Лайк успешно поставлен через кнопку!");
      return true;
    }

    console.log("❌ Все методы лайка не сработали");
    return false;

  } catch (error) {
    console.log("❌ Ошибка в процессе лайка:", error);
    return false;
  }
}

// ✅ ПРОСТОЙ КЛИК ПО SVG
private async simpleLikeClick(page: any, session: UserSession): Promise<boolean> {
  try {
    console.log("🖱️ Пытаюсь кликнуть по SVG...");
    
    const svgSelectors = [
      'svg[aria-label="Like"]',
      'svg[aria-label="Нравится"]',
      'svg[aria-label="Like"][fill="#8e8e8e"]',
      'svg[aria-label="Нравится"][fill="#8e8e8e"]',
      'article svg[aria-label="Like"]',
      'section svg[aria-label="Like"]'
    ];

    for (const selector of svgSelectors) {
      try {
        const likeSvg = await page.$(selector);
        if (likeSvg) {
          console.log(`✅ Найден SVG для лайка: ${selector}`);
          
          // Простой клик
          await likeSvg.click();
          await session.aiAgent.humanDelay(1500, 2500);
          
          // Проверяем успех
          const success = await this.verifyLikeSuccess(page);
          if (success) {
            console.log(`✅ Лайк через SVG успешен!`);
            return true;
          }
        }
      } catch (error) {
        continue;
      }
    }
    
    return false;
  } catch (error) {
    console.log("❌ Ошибка SVG клика:", error);
    return false;
  }
}

// ✅ КЛИК ПО КНОПКЕ
private async buttonLikeClick(page: any, session: UserSession): Promise<boolean> {
  try {
    console.log("🔘 Пытаюсь кликнуть по кнопке...");
    
    const buttonSelectors = [
      'button[aria-label="Like"]',
      'button[aria-label="Нравится"]',
      'button svg[aria-label="Like"]',
      'button svg[aria-label="Нравится"]'
    ];

    for (const selector of buttonSelectors) {
      try {
        const likeButton = await page.$(selector);
        if (likeButton) {
          console.log(`✅ Найдена кнопка лайка: ${selector}`);
          
          await likeButton.click();
          await session.aiAgent.humanDelay(1500, 2500);
          
          const success = await this.verifyLikeSuccess(page);
          if (success) {
            console.log(`✅ Лайк через кнопку успешен!`);
            return true;
          }
        }
      } catch (error) {
        continue;
      }
    }
    
    return false;
  } catch (error) {
    console.log("❌ Ошибка кнопочного клика:", error);
    return false;
  }
}

// ✅ УЛУЧШЕННАЯ ПРОВЕРКА УЖЕ ПОСТАВЛЕННОГО ЛАЙКА
private async checkIfAlreadyLiked(page: any): Promise<boolean> {
  try {
    const likedSelectors = [
      'svg[aria-label="Unlike"]',
      'svg[aria-label="Не нравится"]',
      'svg[fill="#ed4956"]',
      'svg[fill="rgb(237, 73, 86)"]',
      'button[aria-label="Unlike"]',
      'button[aria-label="Не нравится"]',
    ];

    // Проверяем селекторы
    for (const selector of likedSelectors) {
      const element = await page.$(selector);
      if (element) {
        console.log(`✅ Пост уже лайкнут (${selector})`);
        return true;
      }
    }

    // Проверяем по цвету всех SVG
    const heartElements = await page.$$('svg');
    for (const heart of heartElements) {
      const fillColor = await heart.evaluate((el: Element) => {
        return (el as SVGElement).getAttribute('fill');
      });
      
      if (fillColor === '#ed4956' || fillColor === 'rgb(237, 73, 86)') {
        const ariaLabel = await heart.evaluate((el: Element) => {
          return (el as SVGElement).getAttribute('aria-label');
        });
        
        if (ariaLabel && (ariaLabel.includes('Unlike') || ariaLabel.includes('Не нравится'))) {
          console.log("✅ Пост уже лайкнут (по цвету и aria-label)");
          return true;
        }
      }
    }

    return false;
  } catch (error) {
    console.log("❌ Ошибка проверки лайка:", error);
    return false;
  }
}

// ✅ БЫСТРАЯ ПРОВЕРКА УСПЕШНОСТИ ЛАЙКА
private async verifyLikeSuccess(page: any): Promise<boolean> {
  try {
    // Проверяем изменение состояния
    const success = await page.evaluate(() => {
      // Ищем признаки лайкнутого поста
      const unlikeSvg = document.querySelector('svg[aria-label="Unlike"], svg[aria-label="Не нравится"]');
      if (unlikeSvg) return true;
      
      // Проверяем изменение цвета
      const likedHearts = document.querySelectorAll('svg[fill="#ed4956"], svg[fill="rgb(237, 73, 86)"]');
      for (const heart of likedHearts) {
        const ariaLabel = heart.getAttribute('aria-label');
        if (ariaLabel && (ariaLabel.includes('Like') || ariaLabel.includes('Нравится'))) {
          return true;
        }
      }
      
      return false;
    });

    console.log(success ? "✅ Лайк подтвержден!" : "❌ Лайк не подтвержден");
    return success;
    
  } catch (error) {
    console.log("❌ Ошибка проверки успешности лайка:", error);
    return false;
  }
}

private async checkAndWatchFreshStories(
  chatId: number,
  session: UserSession,
  targetAccount: string
): Promise<number> {
  const page = session.aiAgent.getIgClient().getPage();
  if (!page) return 0;

  try {
    await this.bot.sendMessage(chatId, `📱 Проверяю свежие истории...`);

    // Прямой переход к историям через URL
    const storiesUrl = `https://www.instagram.com/stories/${targetAccount}/`;
    
    await page.goto(storiesUrl, {
      waitUntil: 'networkidle0',
      timeout: 15000
    });

    await session.aiAgent.humanDelay(3000, 5000);

    // Проверяем, загрузились ли истории
    const currentUrl = page.url();
    const hasStories = currentUrl.includes('/stories/') && !currentUrl.includes('/stories/highlights/');

    if (!hasStories) {
      await this.bot.sendMessage(chatId, `✅ Свежих историй нет`);
      
      // Возвращаемся на профиль
      await page.goto(`https://www.instagram.com/${targetAccount}/`, {
        waitUntil: 'networkidle0',
        timeout: 10000
      });
      return 0;
    }

    await this.bot.sendMessage(chatId, `🆕 Найдены свежие истории! Начинаю просмотр...`);

    let storiesWatched = 0;
    const maxStories = 5;

    // Просмотр историй
    for (let i = 0; i < maxStories; i++) {
      try {
        storiesWatched++;
        
        // Смотрим историю 7-12 секунд
        await session.aiAgent.humanDelay(7000, 12000);
        
        // Проверяем, остались ли истории
        const stillInStories = await page.evaluate(() => {
          return window.location.href.includes('/stories/') && 
                 document.querySelector('video') !== null;
        });

        if (!stillInStories) {
          break;
        }

        // Переход к следующей истории (только если не последняя)
        if (i < maxStories - 1) {
          await page.keyboard.press('ArrowRight');
          await session.aiAgent.humanDelay(2000, 3000);
        }

      } catch (error) {
        console.log(`❌ Ошибка с историей ${i + 1}:`, error);
        break;
      }
    }

    // Возвращаемся на профиль
    await page.goto(`https://www.instagram.com/${targetAccount}/`, {
      waitUntil: 'networkidle0',
      timeout: 10000
    });

    await this.bot.sendMessage(chatId, `✅ Просмотрено историй: ${storiesWatched}`);
    return storiesWatched;

  } catch (error) {
    console.log('❌ Ошибка проверки историй:', error);
    
    // Пытаемся вернуться на профиль при ошибке
    try {
      await page.goto(`https://www.instagram.com/${targetAccount}/`, {
        waitUntil: 'networkidle0',
        timeout: 10000
      });
    } catch (e) {}
    
    return 0;
  }
}

private async commentOnPostPage(page: any, session: UserSession): Promise<boolean> {
  try {
    console.log("💬 Ищу поле для комментария...");
    
    // Селекторы для поля комментария
    const commentSelectors = [
      'textarea[placeholder*="комментарий"]',
      'textarea[placeholder*="comment"]',
      'div[role="textbox"]',
      'div[contenteditable="true"]',
    ];

    let commentField = null;
    
    for (const selector of commentSelectors) {
      commentField = await page.$(selector);
      if (commentField) {
        console.log(`✅ Найдено поле комментария: ${selector}`);
        break;
      }
    }

    if (!commentField) {
      console.log("❌ Не удалось найти поле для комментария");
      return false;
    }

    // Получаем случайный комментарий
    const comment = this.getRandomComment();
    
    // Кликаем на поле и вводим текст
    await commentField.click();
    await session.aiAgent.humanDelay(1000, 2000);
    
    // Вводим комментарий посимвольно
    for (const char of comment) {
      await page.keyboard.type(char, { delay: 50 + Math.random() * 100 });
    }
    
    await session.aiAgent.humanDelay(1000, 2000);
    
    // Отправляем комментарий
    await page.keyboard.press('Enter');
    await session.aiAgent.humanDelay(2000, 3000);
    
    console.log("✅ Комментарий отправлен!");
    return true;
    
  } catch (error) {
    console.log("❌ Ошибка комментария:", error);
    return false;
  }
}

private getRandomComment(): string {
  const comments = [
    "🔥 Отличная работа!",
    "🎨 Потрясающе!",
    "❤️ Очень круто!",
    "👏 Браво!",
    "🌟 Восхитительно!",
    "💫 Невероятно!",
    "👍 Супер!",
    "😍 Обожаю!",
  ];
  
  return comments[Math.floor(Math.random() * comments.length)];
}

private async smartInteractWithTargetReels(
  chatId: number,
  session: UserSession,
  percentage: number
): Promise<{ viewed: number; liked: number; skipped: number }> {
  const reels = session.aiAgent.getDatabaseManager().getReelsForInteraction(percentage);

  let viewed = 0;
  let liked = 0;
  let skipped = 0;

  const page = session.aiAgent.getIgClient().getPage();
  if (!page) return { viewed: 0, liked: 0, skipped: 0 };

  for (const reel of reels) {
    try {
      const needsLike = !reel.liked;

      if (!needsLike) {
        skipped++;
        continue;
      }

      // ✅ ПРОСТО ОТКРЫВАЕМ РИЛС И РАБОТАЕМ С НИМ
      console.log(`🎥 Открываю рилс: ${reel.reelId}`);
      
      const reelUrl = `https://www.instagram.com${reel.url}`;
      
      await page.goto(reelUrl, {
        waitUntil: 'networkidle0',
        timeout: 60000
      });

      // ✅ ЖДЕМ ЗАГРУЗКИ РИЛСА И НИЧЕГО НЕ ДЕЛАЕМ
      await session.aiAgent.humanDelay(5000, 8000);

      // Проверяем, что рилс загрузился
      const currentUrl = page.url();
      if (!currentUrl.includes('/reel/')) {
        console.log(`❌ Не удалось загрузить рилс ${reel.reelId}`);
        skipped++;
        continue;
      }

      console.log(`✅ Риле загружен, начинаю просмотр...`);

      // ПРОСТО СМОТРИМ РИЛС
      viewed++;
      await session.aiAgent.getDatabaseManager().markReelAsViewed(reel.reelId);

      // ✅ ЛАЙК - ПРОСТО СТАВИМ ЛАЙК НА СТРАНИЦЕ РИЛСА
      if (needsLike && Math.random() < 0.7) {
        console.log(`❤️ Пытаюсь поставить лайк на рилс...`);
        
        await session.aiAgent.humanDelay(3000, 5000);
        
        const likeSuccess = await this.likePostOnPostPage(page, session);
        if (likeSuccess) {
          liked++;
          console.log(`✅ Лайк на рилс поставлен!`);
          
          await session.aiAgent.getDatabaseManager().updateReelInteraction(
            reel.reelId,
            { liked: true }
          );
          
          await session.aiAgent.humanDelay(2000, 3000);
        } else {
          console.log(`❌ Не удалось поставить лайк на рилс`);
        }
      }

      // ✅ ДОПОЛНИТЕЛЬНОЕ ВРЕМЯ ПРОСМОТРА РИЛСА
      await session.aiAgent.humanDelay(5000, 8000);

      // ✅ ВСЁ! ПЕРЕХОДИМ К СЛЕДУЮЩЕМУ РИЛСУ

    } catch (error) {
      console.log(`❌ Ошибка с рилсом ${reel.reelId}:`, error);
      skipped++;
      continue;
    }
  }

  // ✅ ВОЗВРАЩАЕМСЯ НА ПРОФИЛЬ ТОЛЬКО ПОСЛЕ ВСЕХ РИЛСОВ
  if (session.targetAccount && reels.length > 0) {
    try {
      await page.goto(`https://www.instagram.com/${session.targetAccount}/`, {
        waitUntil: 'networkidle0',
        timeout: 15000
      });
      console.log(`↩️ Вернулся на профиль после всех рилсов`);
    } catch (error) {
      console.log("⚠️ Не удалось вернуться на профиль");
    }
  }

  return { viewed, liked, skipped };
}

private extractPostId(postUrl: string): string {
  const match = postUrl.match(/\/p\/([^\/]+)/);
  return match ? match[1] : postUrl;
}

  private async executeFeedExploration(
    chatId: number,
    session: UserSession,
    isQuick: boolean,
    cycleActivities: any[],
    cycleFeedActivity: { postsViewed: number; likesGiven: number },
    cycleFollows: { count: number; users: string[] }
  ): Promise<void> {
    await this.bot.sendMessage(
      chatId,
      `📰 ЦИКЛ: Исследование ленты и подписки`
    );

    try {
      await this.bot.sendMessage(chatId, `📖 Исследую ленту новостей...`);

      const feedResult = await session.aiAgent
        .getContentManager()
        .exploreFeedStrategy({
          durationMinutes: isQuick ? 5 : 8,
          likeProbability: 0.4,
          maxPosts: isQuick ? 6 : 10,
        });

      cycleFeedActivity.postsViewed = feedResult.postsViewed;
      cycleFeedActivity.likesGiven = feedResult.likesGiven;

      cycleActivities.push({
        type: "feed_exploration",
        details: feedResult,
        duration: feedResult.duration,
        success: feedResult.postsViewed > 0,
      });

      await this.bot.sendMessage(
        chatId,
        `✅ Лента исследована: ${feedResult.postsViewed} постов, ${feedResult.likesGiven} лайков`
      );

      await this.bot.sendMessage(chatId, `👥 Ищу рекомендации для подписки...`);

      const followResult = await this.followRecommendedUsersFromExplore(
        chatId,
        session,
        isQuick ? 1 : 2 // 1-2 подписки
      );

      cycleFollows.count = followResult.followedCount;
      cycleFollows.users = followResult.followedUsers;

      cycleActivities.push({
        type: "follow_from_explore",
        details: followResult,
        duration: followResult.duration,
        success: followResult.followedCount > 0,
      });

      if (followResult.followedCount > 0) {
        await this.bot.sendMessage(
          chatId,
          `✅ Подписки из рекомендаций: ${followResult.followedCount} пользователей\n` +
            `📋 @${followResult.followedUsers.join(", @")}`
        );
      } else {
        await this.bot.sendMessage(
          chatId,
          `❌ Не удалось найти пользователей для подписки в рекомендациях`
        );
      }
    } catch (error) {
      console.log("❌ Ошибка в исследовании ленты:", error);
      await this.bot.sendMessage(
        chatId,
        `❌ Ошибка в цикле ленты: ${
          error instanceof Error ? error.message : "Неизвестная ошибка"
        }`
      );
    }
  }

private async followRecommendedUsersFromExplore(
  chatId: number,
  session: UserSession,
  maxFollows: number = 2
): Promise<{
  followedCount: number;
  followedUsers: string[];
  duration: number;
}> {
  const page = session.aiAgent.getIgClient().getPage();
  if (!page) return { followedCount: 0, followedUsers: [], duration: 0 };

  const startTime = Date.now();
  const followedUsers: string[] = [];
  let followedCount = 0;

  try {
    await this.bot.sendMessage(chatId, `👥 Ищу пользователей для подписки...`);

    // ПРОСТОЙ ПОИСК КНОПОК BUTTON
    const followButtons = await page.$$('button');
    console.log(`🔍 Найдено всего кнопок: ${followButtons.length}`);

    for (const button of followButtons) {
      if (followedCount >= maxFollows) break;

      try {
        const buttonText = await button.evaluate((el: Element) => el.textContent?.trim());
        console.log(`📝 Текст кнопки: "${buttonText}"`);

        // Ищем кнопки с текстом "Follow" или "Подписаться"
        if (buttonText && (buttonText === 'Follow' || buttonText === 'Подписаться')) {
          
          // Пропускаем с вероятностью 30% для естественности
          if (Math.random() < 0.3) continue;

          await this.bot.sendMessage(chatId, `🔄 Нашел кнопку подписки: "${buttonText}"`);

          // Кликаем на кнопку
          await button.click();
          await session.aiAgent.humanDelay(2000, 3000);

          // Получаем username (попробуем найти рядом)
          const username = await this.extractUsernameNearButton(button, page);
          
          followedCount++;
          if (username) {
            followedUsers.push(username);
          }
          
          await this.bot.sendMessage(
            chatId,
            `✅ Подписался ${username ? 'на: @' + username : 'на пользователя'} (${followedCount}/${maxFollows})`
          );

          await session.aiAgent.humanDelay(3000, 5000);
        }
      } catch (error) {
        console.log("⚠️ Ошибка с кнопкой:", error);
        continue;
      }
    }

    // Если не нашли кнопок, пробуем проскроллить 1 раз
    if (followedCount === 0) {
      await this.bot.sendMessage(chatId, `🔍 Не нашел кнопок, пробую проскроллить...`);
      
      await page.evaluate(() => {
        window.scrollBy(0, 600);
      });
      await session.aiAgent.humanDelay(2000, 3000);

      // Повторный поиск после скролла
      const newButtons = await page.$$('button');
      for (const button of newButtons) {
        if (followedCount >= maxFollows) break;

        try {
          const buttonText = await button.evaluate((el: Element) => el.textContent?.trim());
          if (buttonText && (buttonText === 'Follow' || buttonText === 'Подписаться')) {
            
            await button.click();
            await session.aiAgent.humanDelay(2000, 3000);

            const username = await this.extractUsernameNearButton(button, page);
            followedCount++;
            if (username) followedUsers.push(username);
            
            await this.bot.sendMessage(
              chatId,
              `✅ Подписался ${username ? 'на: @' + username : ''} (${followedCount}/${maxFollows})`
            );
            
            break;
          }
        } catch (error) {
          continue;
        }
      }
    }

    const duration = (Date.now() - startTime) / 60000;

    if (followedCount > 0) {
      await this.bot.sendMessage(
        chatId,
        `✅ Подписки завершены: ${followedCount} пользователей`
      );
    } else {
      await this.bot.sendMessage(chatId, `❌ Не удалось найти кнопки подписки`);
    }

    return { followedCount, followedUsers, duration };
  } catch (error) {
    console.log("❌ Ошибка подписки:", error);
    const duration = (Date.now() - startTime) / 60000;
    return { followedCount, followedUsers, duration };
  }
}

private async extractUsernameNearButton(button: any, page: any): Promise<string | null> {
  try {
    return await button.evaluate((btn: Element) => {
      let container = btn.closest('div') || btn.closest('section') || btn.closest('article');
      
      if (container) {
        const links = container.querySelectorAll('a[href^="/"]');
        for (const link of links) {
          const href = link.getAttribute('href');
          if (href && href !== '/' && !href.includes('/p/') && !href.includes('/explore/')) {
            const username = href.replace('/', '');
            if (username && !username.includes('?')) {
              return username;
            }
          }
        }
      }
      return null;
    });
  } catch (error) {
    return null;
  }
}

  private async executeReelsExploration(
  chatId: number,
  session: UserSession,
  isQuick: boolean,
  cycleActivities: any[],
  cycleReels: { viewed: number; liked: number },
  cycleFeedActivity: { postsViewed: number; likesGiven: number }
): Promise<void> {
  await this.bot.sendMessage(chatId, `🎪 ЦИКЛ: Просмотр рилсов`);

  try {
    const reelsResult = await this.watchReelsFromReelsPage(
      chatId,
      session,
      isQuick ? 8 : 15
    );

    cycleReels.viewed = reelsResult.viewed;
    cycleReels.liked = reelsResult.liked;

    cycleActivities.push({
      type: "reels_exploration",
      details: reelsResult,
      duration: reelsResult.duration,
      success: reelsResult.viewed > 0,
    });

    await this.bot.sendMessage(
      chatId,
      `✅ Просмотр рилсов завершен: ${reelsResult.viewed} рилсов, ${reelsResult.liked} лайков`
    );
  } catch (error) {
    console.log("❌ Ошибка в цикле рилсов:", error);
    await this.bot.sendMessage(chatId, `❌ Ошибка в цикле рилсов: ${error}`);
  }
}

private async watchReelsFromReelsPage(
  chatId: number,
  session: UserSession,
  targetReelsCount: number
): Promise<{ viewed: number; liked: number; duration: number }> {
  const page = session.aiAgent.getIgClient().getPage();
  if (!page) return { viewed: 0, liked: 0, duration: 0 };

  let reelsViewed = 0;
  let reelsLiked = 0;
  const startTime = Date.now();

  try {
    await this.bot.sendMessage(chatId, `🎬 Запускаю просмотр рилсов БЕЗ лайков...`);

    // Переходим на страницу рилсов
    await page.goto("https://www.instagram.com/reels/", {
      waitUntil: "networkidle0",
      timeout: 60000,
    });

    await session.aiAgent.humanDelay(3000, 5000);

    // Проверяем, что загрузилась страница рилсов
    const currentUrl = page.url();
    if (!currentUrl.includes("/reels")) {
      await this.bot.sendMessage(chatId, `❌ Не удалось загрузить страницу рилсов`);
      return { viewed: 0, liked: 0, duration: 0 };
    }

    await this.bot.sendMessage(
      chatId,
      `🔍 Начинаю просмотр рилсов... (цель: ${targetReelsCount})`
    );

    // Основной цикл просмотра рилсов БЕЗ ЛАЙКОВ
    for (let i = 0; i < targetReelsCount; i++) {
      try {
        reelsViewed++;
        
        await this.bot.sendMessage(
          chatId,
          `🎥 Рилы ${reelsViewed}/${targetReelsCount}...\n` +
          `⏱️ Смотрю 10 секунд...`
        );

        // Смотрим рилс 10 секунд (фиксированное время)
        console.log(`👀 Смотрю рилс ${reelsViewed}... (10 секунд)`);
        await session.aiAgent.humanDelay(10000, 10000); // Фиксированная задержка 10 секунд

        // УБРАЛИ ЛАЙКИ - никаких лайков не ставим

        // Переход к следующему рилсу (только если не последний)
        if (reelsViewed < targetReelsCount) {
          await this.goToNextReelSimple(page, session);
          await session.aiAgent.humanDelay(2000, 3000);
        }

      } catch (error) {
        console.log(`❌ Ошибка с рилсом ${i + 1}:`, error);
        await this.bot.sendMessage(chatId, `⚠️ Проблема с рилсом ${i + 1}, продолжаю...`);
        continue;
      }
    }

    const duration = (Date.now() - startTime) / 60000;

    await this.bot.sendMessage(
      chatId,
      `✅ Просмотр рилсов завершен:\n` +
      `├─ Просмотрено: ${reelsViewed} рилсов\n` +
      `├─ ⏱️ Время: ${Math.round(duration)} минут\n` +
      `└─ ❤️ Лайки: ОТКЛЮЧЕНЫ (по требованию)`
    );

    // Возвращаемся на главную страницу
    await page.goto("https://www.instagram.com/", {
      waitUntil: "networkidle0",
      timeout: 15000,
    });

    return { viewed: reelsViewed, liked: 0, duration }; // Всегда 0 лайков

  } catch (error) {
    console.log("❌ Ошибка просмотра рилсов:", error);
    await this.bot.sendMessage(chatId, `❌ Ошибка просмотра рилсов: ${error}`);
    
    // Пытаемся вернуться на главную даже при ошибке
    try {
      await page.goto("https://www.instagram.com/", {
        waitUntil: "networkidle0",
        timeout: 10000,
      });
    } catch (e) {}
    
    const duration = (Date.now() - startTime) / 60000;
    return { viewed: reelsViewed, liked: 0, duration };
  }
}

private async goToNextReelSimple(page: any, session: UserSession): Promise<boolean> {
  try {
    const previousUrl = page.url();
    
    const methods = [
      async () => {
        await page.keyboard.press("ArrowDown");
        await session.aiAgent.humanDelay(1000, 2000);
      },
      async () => {
        await page.mouse.wheel({ deltaY: 500 });
        await session.aiAgent.humanDelay(1000, 2000);
      },
      async () => {
        const viewport = page.viewport();
        await page.mouse.click(viewport.width / 2, viewport.height - 100);
        await session.aiAgent.humanDelay(1000, 2000);
      }
    ];

    for (const method of methods) {
      try {
        await method();
        
        // Проверяем, изменился ли контент
        const currentUrl = page.url();
        if (currentUrl !== previousUrl) {
          return true; // URL изменился - переход успешен
        }
        
        // Дополнительная проверка по наличию видео
        const hasNewVideo = await page.evaluate(() => {
          const videos = document.querySelectorAll('video');
          return videos.length > 0;
        });
        
        if (hasNewVideo) {
          return true;
        }
        
      } catch (error) {
        continue;
      }
    }
    
    return false;
  } catch (error) {
    console.log("❌ Ошибка перехода между рилсами:", error);
    return false;
  }
}

  private async sendCycleReport(
    chatId: number,
    cycle: number,
    activityType: string,
    results: any
  ): Promise<void> {
    try {
      const activityName = this.getActivityName(activityType);

      const posts = results.posts || { viewed: 0, liked: 0, commented: 0 };
      const reels = results.reels || { viewed: 0, liked: 0 };
      const stories = results.stories || { viewed: 0 };
      const follows = results.follows || { count: 0, users: [] };
      const feedActivity = results.feedActivity || {
        postsViewed: 0,
        likesGiven: 0,
      };
      const activities = results.activities || [];
      const duration = results.duration || 0;

      const activitySummary =
        activities
          .map((activity: any) => {
            const success =
              activity.success !== undefined ? activity.success : true;
            const duration = activity.duration || 0;
            return `${success ? "✅" : "❌"} ${activity.type} (${Math.round(
              duration
            )} мин)`;
          })
          .join("\n") || "📊 Действия не зарегистрированы";

      const reportMessage =
        `📊 ОТЧЕТ ПО ЦИКЛУ ${cycle}: ${activityName}\n\n` +
        `🎯 АКТИВНОСТИ:\n${activitySummary}\n\n` +
        `📈 РЕЗУЛЬТАТЫ:\n` +
        `├─ 📸 Посты: ${posts.viewed} просмотрено, ${posts.liked} лайков, ${posts.commented} комментариев\n` +
        `├─ 🎥 Рилы: ${reels.viewed} просмотрено, ${reels.liked} лайков\n` +
        `├─ 📱 Stories: ${stories.viewed} просмотрено\n` +
        `├─ 👥 Подписки: ${follows.count} новых\n` +
        `├─ 📰 Лента: ${feedActivity.postsViewed} постов, ${feedActivity.likesGiven} лайков\n` +
        `└─ ⏱️ Время: ${Math.round(duration)} минут\n\n` +
        `🔄 Цикл завершен!`;

      await this.bot.sendMessage(chatId, reportMessage);
    } catch (error) {
      console.log(`❌ Ошибка формирования отчета по циклу ${cycle}:`, error);
      await this.bot.sendMessage(
        chatId,
        `📊 Цикл ${cycle} завершен, но возникла ошибка при формировании отчета`
      );
    }
  }

  private setupErrorHandling() {
    this.bot.on("polling_error", (error) => {
      console.log("❌ Ошибка polling:", error);
    });

    this.bot.on("webhook_error", (error) => {
      console.log("❌ Ошибка webhook:", error);
    });

    this.bot.on("error", (error) => {
      console.log("❌ Общая ошибка бота:", error);
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  public async shutdown() {
    console.log("🛑 Остановка бота...");

    for (const [chatId, session] of this.userSessions.entries()) {
      session.isRunning = false;
      try {
        await session.client.close();
      } catch (error) {
        console.log(`⚠️ Ошибка закрытия сессии ${chatId}:`, error);
      }
    }

    this.userSessions.clear();
    this.bot.stopPolling();
    console.log("✅ Бот остановлен");
  }
}
