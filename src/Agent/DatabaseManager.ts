import fs from "fs/promises";
import path from "path";
import { IgClient } from "../client/IG-bot/IgClient";

interface PostData {
  postId: string;
  url: string;
  liked: boolean;
  commented: boolean;
  viewed: boolean;
  viewCount: number;
  lastViewed: Date | null;
  lastInteraction: Date | null;
  timesLiked: number;
  timesCommented: number;
  engagementScore: number;
  interactionHistory: {
    liked: boolean;
    commented: boolean;
    lastInteraction: Date;
  }[];
}

interface ReelData {
  reelId: string;
  url: string;
  viewed: boolean;
  viewCount: number;
  lastViewed: Date | null;
  lastInteraction: Date | null;
  timesLiked: number;
  liked: boolean;
  commented: boolean;
  engagementScore: number;
  interactionHistory: {
    liked: boolean;
    commented: boolean;
    lastInteraction: Date;
  }[];
}

interface StoryData {
  storyId: string;
  viewed: boolean;
  viewedAt: Date;
  timesViewed: number;
}

interface InteractionHistory {
  liked: boolean;
  commented: boolean;
  lastInteraction: Date;
  interactions: number;
}

interface ActionHistory {
  action: string;
  contentType: string;
  timestamp: number;
  data?: any;
}

interface SessionHistory {
  sessionStart: Date;
  sessionEnd: Date | null;
  postsViewed: string[];
  storiesViewed: number;
  reelsViewed: number;
  likesGiven: number;
  commentsGiven: number;
  totalTimeSpent: number;
}

interface StoryViewRecord {
  storyId: string;
  username: string;
  viewedAt: Date;
  storyIndex: number; // Порядковый номер истории
  isNew: boolean; // Новая ли это история
}

interface PinnedStoriesRecord {
  username: string;
  viewedAt: Date;
  storiesCount: number;
}

interface DailyProgress {
  date: string;
  cycles: {
    cycleNumber: number;
    startTime: string;
    endTime: string;
    activities: {
      type: string;
      details: any;
      duration: number;
      success: boolean;
    }[];
    posts: { viewed: number; liked: number; commented: number };
    reels: { viewed: number; liked: number };
    stories?: { viewed: number }; // Сделал необязательным
    follows?: { count: number; users: string[] }; // Сделал необязательным
    feedActivity?: { postsViewed: number; likesGiven: number }; // Сделал необязательным
  }[];
  dailySummary: {
    totalPosts: number;
    totalReels: number;
    postsViewed: number;
    postsLiked: number;
    postsCommented: number;
    reelsViewed: number;
    reelsLiked: number;
    storiesViewed: number;
    follows: number;
    feedPostsViewed: number;
    feedLikesGiven: number;
    totalTime: number;
    dailyProgress: number; // Исправил на dailyProgress вместо dailyPercentage
  };
}

export class DatabaseManager {
  private postDatabase: Map<string, PostData> = new Map();
  private storiesHistory: Map<string, StoryData> = new Map();
  private interactionHistory: Map<string, InteractionHistory> = new Map();
  private actionHistory: ActionHistory[] = [];
  private storyViewHistory: Map<string, StoryViewRecord> = new Map();
  private pinnedStoriesViewed: Map<string, PinnedStoriesRecord> = new Map();
  private reelsDatabase: Map<string, ReelData> = new Map();
  private reelsDatabasePath: string;
  private progressHistory: DailyProgress[] = [];
  private progressHistoryPath: string;

  private sessionHistory: SessionHistory = {
    sessionStart: new Date(),
    sessionEnd: null,
    postsViewed: [],
    storiesViewed: 0,
    reelsViewed: 0,
    likesGiven: 0,
    commentsGiven: 0,
    totalTimeSpent: 0,
  };

  private targetUsername: string | null = null;
  private usedComments: Set<string> = new Set();

  private historyFilePath: string;
  private postsDatabasePath: string;
  private sessionHistoryPath: string;
  private storiesHistoryPath: string;
  private pinnedStoriesPath: string;
  private viewedInCurrentSessionPosts: Set<string> = new Set();
  private viewedInCurrentSessionReels: Set<string> = new Set();

  constructor(private igClient: IgClient, baseDataPath: string = "../../data") {
    this.historyFilePath = path.join(
      __dirname,
      baseDataPath,
      "interaction-history.json"
    );
    this.postsDatabasePath = path.join(
      __dirname,
      baseDataPath,
      "posts-database.json"
    );
    this.sessionHistoryPath = path.join(
      __dirname,
      baseDataPath,
      "session-history.json"
    );
    this.storiesHistoryPath = path.join(
      __dirname,
      baseDataPath,
      "stories-history.json"
    );
    this.pinnedStoriesPath = path.join(
      __dirname,
      baseDataPath,
      "pinned-stories.json"
    );
    this.reelsDatabasePath = path.join(
      __dirname,
      baseDataPath,
      "reels-database.json"
    );
    this.progressHistoryPath = path.join(
      __dirname,
      baseDataPath,
      "progress-history.json"
    );

    this.loadAllData();
  }

  private async loadAllData(): Promise<void> {
    try {
      await Promise.all([
        this.loadInteractionHistory(),
        this.loadPostsDatabase(),
        this.loadSessionHistory(),
        this.loadStoriesHistory(),
        this.loadPinnedStoriesHistory(), // ДОБАВИТЬ ЭТУ СТРОЧКУ
        this.loadStoryViewHistory(),
        this.loadReelsDatabase(),
      ]);
      console.log("✅ Все данные загружены");
    } catch (error) {
      console.log("❌ Ошибка загрузки данных:", error);
    }
  }

  /**
   * Сброс текущей сессии
   */
  resetCurrentSession(): void {
    this.viewedInCurrentSessionPosts.clear();
    this.viewedInCurrentSessionReels.clear();
    console.log("🔄 Текущая сессия сброшена");
  }

  /**
   * Получение постов для взаимодействия (только те, что еще не лайкнуты и не прокомментированы)
   */
  getPostsForInteraction(percentage: number): PostData[] {
    const allPosts = this.getAllPosts();

    const availablePosts = allPosts.filter(
      (post) => !post.liked || !post.commented
    );

    if (availablePosts.length === 0) {
      console.log(
        "📭 Все посты уже полностью обработаны (лайкнуты и прокомментированы)"
      );
      return [];
    }

    const count = Math.max(
      1,
      Math.floor((availablePosts.length * percentage) / 100)
    );
    const shuffled = this.shuffleArray([...availablePosts]);
    const selected = shuffled.slice(0, count);

    console.log(
      `📊 Выбрано постов для взаимодействия: ${selected.length} из ${availablePosts.length} (${percentage}%)`
    );
    return selected;
  }

  /**
   * Получение рилсов для взаимодействия (только те, что еще не лайкнуты и не прокомментированы)
   */
  getReelsForInteraction(percentage: number): ReelData[] {
    const allReels = this.getAllReels();

    const availableReels = allReels.filter(
      (reel) => !reel.liked || !reel.commented
    );

    if (availableReels.length === 0) {
      console.log(
        "📭 Все рилсы уже полностью обработаны (лайкнуты и прокомментированы)"
      );
      return [];
    }

    const count = Math.max(
      1,
      Math.floor((availableReels.length * percentage) / 100)
    );
    const shuffled = this.shuffleArray([...availableReels]);
    const selected = shuffled.slice(0, count);

    console.log(
      `📊 Выбрано рилсов для взаимодействия: ${selected.length} из ${availableReels.length} (${percentage}%)`
    );
    return selected;
  }

  async recordCycleProgress(cycleData: {
    cycleNumber: number;
    activities: any[];
    posts: { viewed: number; liked: number; commented: number };
    reels: { viewed: number; liked: number };
    stories?: { viewed: number };
    follows?: { count: number; users: string[] };
    feedActivity?: { postsViewed: number; likesGiven: number };
    duration: number;
  }): Promise<void> {
    const today = new Date().toISOString().split("T")[0];

    let dailyRecord = this.progressHistory.find(
      (record) => record.date === today
    );

    if (!dailyRecord) {
      dailyRecord = {
        date: today,
        cycles: [],
        dailySummary: {
          totalPosts: this.getAllPosts().length,
          totalReels: this.getAllReels().length,
          postsViewed: 0,
          postsLiked: 0,
          postsCommented: 0,
          reelsViewed: 0,
          reelsLiked: 0,
          storiesViewed: 0,
          follows: 0,
          feedPostsViewed: 0,
          feedLikesGiven: 0,
          totalTime: 0, // ✅ ДОБАВЛЯЕМ ЭТО ПОЛЕ
          dailyProgress: 0,
        },
      };
      this.progressHistory.push(dailyRecord);
    } else {
      if (!dailyRecord.cycles) {
        dailyRecord.cycles = [];
      }
    }

    if (!dailyRecord.dailySummary) {
      dailyRecord.dailySummary = {
        totalPosts: this.getAllPosts().length,
        totalReels: this.getAllReels().length,
        postsViewed: 0,
        postsLiked: 0,
        postsCommented: 0,
        reelsViewed: 0,
        reelsLiked: 0,
        storiesViewed: 0,
        follows: 0,
        feedPostsViewed: 0,
        feedLikesGiven: 0,
        totalTime: 0,
        dailyProgress: 0,
      };
    }

    const cycleRecord = {
      cycleNumber: cycleData.cycleNumber,
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + cycleData.duration * 60000).toISOString(),
      activities: cycleData.activities || [],
      posts: cycleData.posts || { viewed: 0, liked: 0, commented: 0 },
      reels: cycleData.reels || { viewed: 0, liked: 0 },
      duration: cycleData.duration || 0,
    };

    if (cycleData.stories) {
      (cycleRecord as any).stories = cycleData.stories;
    }
    if (cycleData.follows) {
      (cycleRecord as any).follows = cycleData.follows;
    }
    if (cycleData.feedActivity) {
      (cycleRecord as any).feedActivity = cycleData.feedActivity;
    }

    dailyRecord.cycles.push(cycleRecord);

    const safeUpdate = (target: any, source: any, fields: string[]) => {
      fields.forEach((field) => {
        if (source && source[field] !== undefined) {
          target[field] = (target[field] || 0) + (source[field] || 0);
        }
      });
    };

    safeUpdate(dailyRecord.dailySummary, cycleData.posts, [
      "postsViewed",
      "postsLiked",
      "postsCommented",
    ]);
    safeUpdate(dailyRecord.dailySummary, cycleData.reels, [
      "reelsViewed",
      "reelsLiked",
    ]);

    if (cycleData.stories) {
      safeUpdate(dailyRecord.dailySummary, cycleData.stories, [
        "storiesViewed",
      ]);
    }
    if (cycleData.follows) {
      safeUpdate(dailyRecord.dailySummary, cycleData.follows, ["follows"]);
    }
    if (cycleData.feedActivity) {
      safeUpdate(dailyRecord.dailySummary, cycleData.feedActivity, [
        "feedPostsViewed",
        "feedLikesGiven",
      ]);
    }

    dailyRecord.dailySummary.totalTime =
      (dailyRecord.dailySummary.totalTime || 0) + (cycleData.duration || 0);

    const totalContent =
      dailyRecord.dailySummary.totalPosts + dailyRecord.dailySummary.totalReels;
    const processedContent =
      dailyRecord.dailySummary.postsViewed +
      dailyRecord.dailySummary.reelsViewed;
    dailyRecord.dailySummary.dailyProgress =
      totalContent > 0 ? (processedContent / totalContent) * 100 : 0;

    await this.saveProgressHistory();
  }

  async loadProgressHistory(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.progressHistoryPath), {
        recursive: true,
      });
      const data = await fs.readFile(this.progressHistoryPath, "utf-8");
      this.progressHistory = JSON.parse(data);
      console.log(
        `✅ Загружена история прогресса: ${this.progressHistory.length} записей`
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.log("❌ Ошибка загрузки истории прогресса:", error);
      }
    }
  }

  async saveProgressHistory(): Promise<void> {
    try {
      await fs.writeFile(
        this.progressHistoryPath,
        JSON.stringify(this.progressHistory, null, 2),
        "utf-8"
      );
      console.log(
        `💾 История прогресса сохранена: ${this.progressHistory.length} записей`
      );
    } catch (error) {
      console.log("❌ Ошибка сохранения истории прогресса:", error);
    }
  }

  async recordDailyProgress(
    progress: Omit<DailyProgress, "date">
  ): Promise<void> {
    const today = new Date().toISOString().split("T")[0];

    const existingIndex = this.progressHistory.findIndex(
      (record) => record.date === today
    );

    const dailyProgress: DailyProgress = {
      date: today,
      ...progress,
    };

    if (existingIndex >= 0) {
      this.progressHistory[existingIndex] = dailyProgress;
    } else {
      this.progressHistory.push(dailyProgress);
    }

    if (this.progressHistory.length > 30) {
      this.progressHistory = this.progressHistory.slice(-30);
    }

    await this.saveProgressHistory();
  }

  getProgressHistory(days: number = 30): DailyProgress[] {
    return this.progressHistory.slice(-days);
  }

  getOverallProgress(): {
    totalDays: number;
    totalPostsViewed: number;
    totalPostsLiked: number;
    totalPostsCommented: number;
    totalReelsViewed: number;
    totalReelsLiked: number;
    averageDailyProgress: number;
    bestDay: { date: string; progress: number } | null;
  } {
    if (this.progressHistory.length === 0) {
      return {
        totalDays: 0,
        totalPostsViewed: 0,
        totalPostsLiked: 0,
        totalPostsCommented: 0,
        totalReelsViewed: 0,
        totalReelsLiked: 0,
        averageDailyProgress: 0,
        bestDay: null,
      };
    }

    const totals = this.progressHistory.reduce(
      (acc, day) => {
        const dailySummary = day.dailySummary || {};

        return {
          postsViewed: acc.postsViewed + (dailySummary.postsViewed || 0),
          postsLiked: acc.postsLiked + (dailySummary.postsLiked || 0),
          postsCommented:
            acc.postsCommented + (dailySummary.postsCommented || 0),
          reelsViewed: acc.reelsViewed + (dailySummary.reelsViewed || 0),
          reelsLiked: acc.reelsLiked + (dailySummary.reelsLiked || 0),
          dailyProgress: acc.dailyProgress + (dailySummary.dailyProgress || 0),
        };
      },
      {
        postsViewed: 0,
        postsLiked: 0,
        postsCommented: 0,
        reelsViewed: 0,
        reelsLiked: 0,
        dailyProgress: 0,
      }
    );

    const bestDay = this.progressHistory.reduce((best, day) => {
      const dailySummary = day.dailySummary || {};
      const progress = dailySummary.dailyProgress || 0;

      return progress > (best?.progress || 0)
        ? { date: day.date, progress }
        : best;
    }, null as { date: string; progress: number } | null);

    return {
      totalDays: this.progressHistory.length,
      totalPostsViewed: totals.postsViewed,
      totalPostsLiked: totals.postsLiked,
      totalPostsCommented: totals.postsCommented,
      totalReelsViewed: totals.reelsViewed,
      totalReelsLiked: totals.reelsLiked,
      averageDailyProgress: totals.dailyProgress / this.progressHistory.length,
      bestDay,
    };
  }

  /**
   * Обновление истории взаимодействий для поста
   */
  async updatePostInteraction(
    postId: string,
    interaction: { liked?: boolean; commented?: boolean }
  ): Promise<void> {
    const post = this.postDatabase.get(postId);
    if (!post) return;

    const now = new Date();

    if (interaction.liked !== undefined) {
      post.liked = post.liked || interaction.liked;
      if (interaction.liked) {
        post.timesLiked++;
      }
    }

    if (interaction.commented !== undefined) {
      post.commented = post.commented || interaction.commented;
      if (interaction.commented) {
        post.timesCommented++;
      }
    }

    post.lastInteraction = now;
    post.engagementScore = this.calculateEngagementScore(post);

    if (!post.interactionHistory) {
      post.interactionHistory = [];
    }

    post.interactionHistory.push({
      liked: interaction.liked || false,
      commented: interaction.commented || false,
      lastInteraction: now,
    });

    if (post.interactionHistory.length > 10) {
      post.interactionHistory = post.interactionHistory.slice(-10);
    }

    await this.savePostsDatabase();
    console.log(`📝 Обновлена история взаимодействий для поста: ${postId}`);
  }

  /**
   * Обновление истории взаимодействий для рилса
   */
  async updateReelInteraction(
    reelId: string,
    interaction: { liked?: boolean; commented?: boolean }
  ): Promise<void> {
    const reel = this.reelsDatabase.get(reelId);
    if (!reel) return;

    const now = new Date();

    if (interaction.liked !== undefined) {
      reel.liked = reel.liked || interaction.liked;
      if (interaction.liked) {
        reel.timesLiked++;
      }
    }

    if (interaction.commented !== undefined) {
      reel.commented = reel.commented || interaction.commented;
    }

    reel.lastInteraction = now;
    reel.engagementScore = this.calculateReelEngagementScore(reel);

    if (!reel.interactionHistory) {
      reel.interactionHistory = [];
    }

    reel.interactionHistory.push({
      liked: interaction.liked || false,
      commented: interaction.commented || false,
      lastInteraction: now,
    });

    if (reel.interactionHistory.length > 10) {
      reel.interactionHistory = reel.interactionHistory.slice(-10);
    }

    await this.saveReelsDatabase();
    console.log(`📝 Обновлена история взаимодействий для рилса: ${reelId}`);
  }

  /**
   * Получение статистики по обработке контента
   */
  getContentProcessingStats(): {
    totalPosts: number;
    processedPosts: number;
    totalReels: number;
    processedReels: number;
    postCompletionRate: number;
    reelCompletionRate: number;
  } {
    const allPosts = this.getAllPosts();
    const allReels = this.getAllReels();

    const processedPosts = allPosts.filter(
      (post) => post.liked && post.commented
    ).length;
    const processedReels = allReels.filter(
      (reel) => reel.liked && reel.commented
    ).length;

    return {
      totalPosts: allPosts.length,
      processedPosts,
      totalReels: allReels.length,
      processedReels,
      postCompletionRate:
        allPosts.length > 0 ? (processedPosts / allPosts.length) * 100 : 0,
      reelCompletionRate:
        allReels.length > 0 ? (processedReels / allReels.length) * 100 : 0,
    };
  }

  /**
   * Получение случайных непросмотренных постов
   */
  getRandomUnviewedPosts(percentage: number): PostData[] {
    const allPosts = this.getAllPosts();
    const unviewed = allPosts.filter(
      (post) => !this.viewedInCurrentSessionPosts.has(post.postId)
    );

    if (unviewed.length === 0) {
      console.log("📭 Непросмотренных постов не осталось");
      return [];
    }

    const count = Math.max(1, Math.floor((unviewed.length * percentage) / 100));
    const shuffled = this.shuffleArray([...unviewed]);
    const selected = shuffled.slice(0, count);

    console.log(
      `📊 Выбрано постов: ${selected.length} из ${unviewed.length} (${percentage}%)`
    );
    return selected;
  }

  /**
   * Получение случайных непросмотренных рилсов
   */
  getRandomUnviewedReels(percentage: number): ReelData[] {
    const allReels = this.getAllReels();
    const unviewed = allReels.filter(
      (reel) => !this.viewedInCurrentSessionReels.has(reel.reelId)
    );

    if (unviewed.length === 0) {
      console.log("📭 Непросмотренных рилсов не осталось");
      return [];
    }

    const count = Math.max(1, Math.floor((unviewed.length * percentage) / 100));
    const shuffled = this.shuffleArray([...unviewed]);
    const selected = shuffled.slice(0, count);

    console.log(
      `📊 Выбрано рилсов: ${selected.length} из ${unviewed.length} (${percentage}%)`
    );
    return selected;
  }

  /**
   * Пометить пост как просмотренный в текущей сессии
   */
  markPostViewedInCurrentSession(postId: string): void {
    this.viewedInCurrentSessionPosts.add(postId);
  }

  /**
   * Пометить рилс как просмотренный в текущей сессии
   */
  markReelViewedInCurrentSession(reelId: string): void {
    this.viewedInCurrentSessionReels.add(reelId);
  }

  /**
   * Перемешать массив
   */
  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  async loadInteractionHistory(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.historyFilePath), { recursive: true });

      const data = await fs.readFile(this.historyFilePath, "utf-8");
      const historyData = JSON.parse(data);

      for (const [postUrl, history] of Object.entries(historyData)) {
        const historyItem = history as any;
        this.interactionHistory.set(postUrl, {
          ...historyItem,
          lastInteraction: new Date(historyItem.lastInteraction),
        });
      }

      console.log(
        `✅ Загружена история взаимодействий: ${this.interactionHistory.size} записей`
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        console.log("📝 Файл истории не найден, начнем новую историю");
      } else {
        console.log("❌ Ошибка загрузки истории:", error);
      }
    }
  }

  async loadPostsDatabase(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.postsDatabasePath), { recursive: true });

      const data = await fs.readFile(this.postsDatabasePath, "utf-8");
      const database = JSON.parse(data);

      for (const [postId, postData] of Object.entries(database)) {
        const post = postData as any;
        this.postDatabase.set(postId, {
          ...post,
          lastViewed: post.lastViewed ? new Date(post.lastViewed) : null,
          lastInteraction: post.lastInteraction
            ? new Date(post.lastInteraction)
            : null,
        });
      }

      console.log(
        `✅ Загружена база постов: ${this.postDatabase.size} записей`
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.log("❌ Ошибка загрузки базы постов:", error);
      }
    }
  }

  async loadSessionHistory(): Promise<void> {
    try {
      const data = await fs.readFile(this.sessionHistoryPath, "utf-8");
      const history = JSON.parse(data);

      this.sessionHistory = {
        ...history,
        sessionStart: new Date(history.sessionStart),
        sessionEnd: history.sessionEnd ? new Date(history.sessionEnd) : null,
      };
      console.log("✅ Загружена история сессии");
    } catch (error) {}
  }

  async loadStoriesHistory(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.storiesHistoryPath), {
        recursive: true,
      });

      const data = await fs.readFile(this.storiesHistoryPath, "utf-8");
      const historyData = JSON.parse(data);

      for (const [storyId, storyData] of Object.entries(historyData)) {
        const story = storyData as any;
        this.storiesHistory.set(storyId, {
          ...story,
          viewedAt: story.viewedAt ? new Date(story.viewedAt) : new Date(),
        });
      }

      console.log(
        `✅ Загружена история сторис: ${this.storiesHistory.size} записей`
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.log("❌ Ошибка загрузки истории сторис:", error);
      }
    }
  }

  async loadReelsDatabase(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.reelsDatabasePath), { recursive: true });

      const data = await fs.readFile(this.reelsDatabasePath, "utf-8");
      const database = JSON.parse(data);

      for (const [reelId, reelData] of Object.entries(database)) {
        const reel = reelData as any;
        this.reelsDatabase.set(reelId, {
          ...reel,
          lastViewed: reel.lastViewed ? new Date(reel.lastViewed) : null,
          lastInteraction: reel.lastInteraction
            ? new Date(reel.lastInteraction)
            : null,
        });
      }

      console.log(
        `✅ Загружена база рилсов: ${this.reelsDatabase.size} записей`
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.log("❌ Ошибка загрузки базы рилсов:", error);
      }
    }
  }

  async saveReelsDatabase(): Promise<void> {
    try {
      const databaseObject: Record<string, any> = {};

      for (const [reelId, reel] of this.reelsDatabase.entries()) {
        databaseObject[reelId] = {
          ...reel,
          lastViewed: reel.lastViewed?.toISOString(),
          lastInteraction: reel.lastInteraction?.toISOString(),
        };
      }

      await fs.writeFile(
        this.reelsDatabasePath,
        JSON.stringify(databaseObject, null, 2),
        "utf-8"
      );
      console.log(
        `💾 База рилсов сохранена: ${this.reelsDatabase.size} записей`
      );
    } catch (error) {
      console.log("❌ Ошибка сохранения базы рилсов:", error);
    }
  }

  async addReelToDatabase(reelUrl: string): Promise<void> {
    const reelId = this.extractReelId(reelUrl);

    if (!this.reelsDatabase.has(reelId)) {
      this.reelsDatabase.set(reelId, {
        reelId,
        url: reelUrl,
        viewed: false,
        viewCount: 0,
        lastViewed: null,
        lastInteraction: null,
        timesLiked: 0,
        liked: false,
        commented: false,
        engagementScore: 0,
        interactionHistory: [], // Добавляем пустую историю
      });
      console.log(`📝 Добавлен рилс в БД: ${reelId}`);
    }
  }

  private extractReelId(reelUrl: string): string {
    const match = reelUrl.match(/\/reel\/([^\/]+)/);
    return match ? match[1] : reelUrl;
  }

  async markReelAsViewed(reelId: string): Promise<void> {
    const reel = this.reelsDatabase.get(reelId);
    if (reel) {
      reel.viewed = true;
      reel.viewCount++;
      reel.lastViewed = new Date();
      reel.engagementScore = this.calculateReelEngagementScore(reel);

      await this.saveReelsDatabase();
      console.log(`👀 Рилс отмечен как просмотренный: ${reelId}`);
    }
  }

  async markReelAsLiked(reelId: string): Promise<void> {
    const reel = this.reelsDatabase.get(reelId);
    if (reel) {
      reel.timesLiked++;
      reel.lastInteraction = new Date();
      reel.engagementScore = this.calculateReelEngagementScore(reel);

      await this.saveReelsDatabase();
      console.log(`❤️ Рилс отмечен как лайкнутый: ${reelId}`);
    }
  }

  private calculateReelEngagementScore(reel: ReelData): number {
    let score = 0;

    score += Math.min(reel.viewCount * 0.5, 3);

    score += Math.min(reel.timesLiked * 2, 4);

    return Math.min(score, 10);
  }

  getReelsDatabase(): Map<string, ReelData> {
    return this.reelsDatabase;
  }

  getAllReels(): ReelData[] {
    return Array.from(this.reelsDatabase.values());
  }

  getReel(reelId: string): ReelData | undefined {
    return this.reelsDatabase.get(reelId);
  }

  getReelsStats(): any {
    const totalReels = this.reelsDatabase.size;
    const viewedReels = Array.from(this.reelsDatabase.values()).filter(
      (reel) => reel.viewed
    ).length;
    const likedReels = Array.from(this.reelsDatabase.values()).filter(
      (reel) => reel.timesLiked > 0
    ).length;

    return {
      totalReels,
      viewedReels,
      likedReels,
      viewRate:
        totalReels > 0 ? ((viewedReels / totalReels) * 100).toFixed(1) : 0,
      likeRate:
        viewedReels > 0 ? ((likedReels / viewedReels) * 100).toFixed(1) : 0,
    };
  }

  /**
   * Получить посты для взаимодействия с приоритетом на новые
   */
  getPostsForDailyInteraction(targetPercentage: number = 20): PostData[] {
    const allPosts = this.getAllPosts();

    if (allPosts.length === 0) {
      return [];
    }

    const targetCount = Math.max(
      1,
      Math.floor((allPosts.length * targetPercentage) / 100)
    );

    console.log(
      `🎯 Цель на день: ${targetCount} постов (${targetPercentage}% от ${allPosts.length})`
    );

    const priorityCategories = this.categorizePostsByPriority(allPosts);

    let selectedPosts: PostData[] = [];

    if (priorityCategories.newPosts.length > 0) {
      const newPostsCount = Math.min(
        Math.ceil(targetCount * 0.6), // 60% квоты на новые посты
        priorityCategories.newPosts.length
      );
      selectedPosts.push(
        ...this.shuffleArray(priorityCategories.newPosts).slice(
          0,
          newPostsCount
        )
      );
      console.log(`🆕 Добавлено новых постов: ${newPostsCount}`);
    }

    if (
      selectedPosts.length < targetCount &&
      priorityCategories.incompletePosts.length > 0
    ) {
      const remainingSlots = targetCount - selectedPosts.length;
      const incompleteCount = Math.min(
        Math.ceil(remainingSlots * 0.7), // 70% оставшихся слотов
        priorityCategories.incompletePosts.length
      );
      selectedPosts.push(
        ...this.shuffleArray(priorityCategories.incompletePosts).slice(
          0,
          incompleteCount
        )
      );
      console.log(`📝 Добавлено недобработанных постов: ${incompleteCount}`);
    }

    if (
      selectedPosts.length < targetCount &&
      priorityCategories.partialPosts.length > 0
    ) {
      const remainingSlots = targetCount - selectedPosts.length;
      selectedPosts.push(
        ...this.shuffleArray(priorityCategories.partialPosts).slice(
          0,
          remainingSlots
        )
      );
      console.log(
        `🔧 Добавлено частично обработанных постов: ${Math.min(
          remainingSlots,
          priorityCategories.partialPosts.length
        )}`
      );
    }

    if (
      selectedPosts.length < targetCount &&
      priorityCategories.oldPosts.length > 0
    ) {
      const remainingSlots = targetCount - selectedPosts.length;
      selectedPosts.push(
        ...this.shuffleArray(priorityCategories.oldPosts).slice(
          0,
          remainingSlots
        )
      );
      console.log(
        `🔄 Добавлено старых постов: ${Math.min(
          remainingSlots,
          priorityCategories.oldPosts.length
        )}`
      );
    }

    console.log(`✅ Итоговый отбор: ${selectedPosts.length} постов`);

    return selectedPosts;
  }

  /**
   * Категоризация постов по приоритету взаимодействия
   */
  private categorizePostsByPriority(posts: PostData[]): {
    newPosts: PostData[]; // Совсем новые - нет взаимодействий
    incompletePosts: PostData[]; // Просмотрены, но без лайков/комментариев
    partialPosts: PostData[]; // Частично обработаны (лайк ИЛИ комментарий)
    oldPosts: PostData[]; // Посты для повторного взаимодействия
  } {
    const now = new Date();
    const oneDay = 24 * 60 * 60 * 1000;

    const categories = {
      newPosts: [] as PostData[],
      incompletePosts: [] as PostData[],
      partialPosts: [] as PostData[],
      oldPosts: [] as PostData[],
    };

    posts.forEach((post) => {
      const daysSinceLastInteraction = post.lastInteraction
        ? (now.getTime() - post.lastInteraction.getTime()) / oneDay
        : Infinity;

      const isFullyProcessed = post.liked && post.commented && post.viewed;
      if (isFullyProcessed) {
        return; // Пропускаем полностью обработанные посты
      }

      if (!post.viewed && !post.liked && !post.commented) {
        categories.newPosts.push(post);
      } else if (post.viewed && !post.liked && !post.commented) {
        categories.incompletePosts.push(post);
      } else if (
        (post.liked && !post.commented) ||
        (!post.liked && post.commented)
      ) {
        categories.partialPosts.push(post);
      }
    });

    categories.newPosts.sort(
      (a, b) => this.getPostFreshnessScore(b) - this.getPostFreshnessScore(a)
    );
    categories.incompletePosts.sort(
      (a, b) => this.getPostFreshnessScore(b) - this.getPostFreshnessScore(a)
    );
    categories.partialPosts.sort(
      (a, b) => this.getPostFreshnessScore(b) - this.getPostFreshnessScore(a)
    );

    console.log(`📊 Категории постов: 
    Новые: ${categories.newPosts.length}
    Недобработанные: ${categories.incompletePosts.length}
    Частичные: ${categories.partialPosts.length}
    Полностью обработанные: ${
      posts.length -
      categories.newPosts.length -
      categories.incompletePosts.length -
      categories.partialPosts.length
    }`);

    return categories;
  }

  /**
   * Оценка "свежести" поста для приоритизации
   */
  private getPostFreshnessScore(post: PostData): number {
    let score = 0;

    if (!post.viewed && !post.liked && !post.commented) {
      score += 100;
    }

    if (post.lastInteraction) {
      const daysSinceInteraction =
        (Date.now() - post.lastInteraction.getTime()) / (24 * 60 * 60 * 1000);
      score += Math.max(0, 50 - daysSinceInteraction * 5); // Чем свежее, тем выше score
    }

    if (!post.viewed) {
      score += 30;
    }

    if (!post.liked) {
      score += 20;
    }

    if (!post.commented) {
      score += 10;
    }

    return score;
  }

  /**
   * Аналогичные методы для рилсов
   */
  getReelsForDailyInteraction(targetPercentage: number = 20): ReelData[] {
    const allReels = this.getAllReels();

    if (allReels.length === 0) {
      return [];
    }

    const targetCount = Math.max(
      1,
      Math.floor((allReels.length * targetPercentage) / 100)
    );
    const priorityCategories = this.categorizeReelsByPriority(allReels);

    let selectedReels: ReelData[] = [];

    if (priorityCategories.newReels.length > 0) {
      const newReelsCount = Math.min(
        Math.ceil(targetCount * 0.6),
        priorityCategories.newReels.length
      );
      selectedReels.push(
        ...this.shuffleArray(priorityCategories.newReels).slice(
          0,
          newReelsCount
        )
      );
    }

    if (
      selectedReels.length < targetCount &&
      priorityCategories.incompleteReels.length > 0
    ) {
      const remainingSlots = targetCount - selectedReels.length;
      selectedReels.push(
        ...this.shuffleArray(priorityCategories.incompleteReels).slice(
          0,
          remainingSlots
        )
      );
    }

    if (
      selectedReels.length < targetCount &&
      priorityCategories.oldReels.length > 0
    ) {
      const remainingSlots = targetCount - selectedReels.length;
      selectedReels.push(
        ...this.shuffleArray(priorityCategories.oldReels).slice(
          0,
          remainingSlots
        )
      );
    }

    console.log(
      `🎯 Отобрано рилсов на день: ${selectedReels.length} из ${allReels.length}`
    );

    return selectedReels;
  }

  private categorizeReelsByPriority(reels: ReelData[]): {
    newReels: ReelData[];
    incompleteReels: ReelData[];
    oldReels: ReelData[];
  } {
    const now = new Date();
    const oneDay = 24 * 60 * 60 * 1000;

    const categories = {
      newReels: [] as ReelData[],
      incompleteReels: [] as ReelData[],
      oldReels: [] as ReelData[],
    };

    reels.forEach((reel) => {
      const daysSinceLastInteraction = reel.lastInteraction
        ? (now.getTime() - reel.lastInteraction.getTime()) / oneDay
        : Infinity;

      if (!reel.viewed && !reel.liked) {
        categories.newReels.push(reel);
      } else if (reel.viewed && !reel.liked) {
        categories.incompleteReels.push(reel);
      } else if (reel.liked && daysSinceLastInteraction > 7) {
        categories.oldReels.push(reel);
      }
    });

    return categories;
  }

  async saveAllData(): Promise<void> {
    try {
      await Promise.all([
        this.saveInteractionHistory(),
        this.savePostsDatabase(),
        this.saveSessionHistory(),
        this.saveStoriesHistory(),
        this.savePinnedStoriesHistory(),
        this.saveStoryViewHistory(),
        this.saveReelsDatabase(),
      ]);
      console.log("💾 Все данные сохранены");
    } catch (error) {
      console.log("❌ Ошибка сохранения данных:", error);
    }
  }

  async saveInteractionHistory(): Promise<void> {
    try {
      const historyObject: Record<string, any> = {};

      for (const [postUrl, history] of this.interactionHistory.entries()) {
        historyObject[postUrl] = {
          ...history,
          lastInteraction: history.lastInteraction.toISOString(),
        };
      }

      await fs.writeFile(
        this.historyFilePath,
        JSON.stringify(historyObject, null, 2),
        "utf-8"
      );

      console.log(
        `💾 История взаимодействий сохранена: ${this.interactionHistory.size} записей`
      );
    } catch (error) {
      console.log("❌ Ошибка сохранения истории взаимодействий:", error);
    }
  }

  /**
   * Получить статус закрепленных историй
   */
  getPinnedStoriesStatus(username: string): {
    viewed: boolean;
    viewedAt?: Date;
    storiesCount?: number;
  } {
    const viewRecord = this.pinnedStoriesViewed.get(username);
    return {
      viewed: !!viewRecord,
      viewedAt: viewRecord?.viewedAt,
      storiesCount: viewRecord?.storiesCount,
    };
  }

  async savePostsDatabase(): Promise<void> {
    try {
      const databaseObject: Record<string, any> = {};

      for (const [postId, post] of this.postDatabase.entries()) {
        databaseObject[postId] = {
          ...post,
          lastViewed: post.lastViewed?.toISOString(),
          lastInteraction: post.lastInteraction?.toISOString(),
        };
      }

      await fs.writeFile(
        this.postsDatabasePath,
        JSON.stringify(databaseObject, null, 2),
        "utf-8"
      );
      console.log(
        `💾 База постов сохранена: ${this.postDatabase.size} записей`
      );
    } catch (error) {
      console.log("❌ Ошибка сохранения базы постов:", error);
    }
  }

  async saveSessionHistory(): Promise<void> {
    try {
      await fs.writeFile(
        this.sessionHistoryPath,
        JSON.stringify(
          {
            ...this.sessionHistory,
            sessionStart: this.sessionHistory.sessionStart.toISOString(),
            sessionEnd: this.sessionHistory.sessionEnd?.toISOString(),
          },
          null,
          2
        ),
        "utf-8"
      );
      console.log("💾 История сессии сохранена");
    } catch (error) {
      console.log("❌ Ошибка сохранения истории сессии:", error);
    }
  }

  async saveStoriesHistory(): Promise<void> {
    try {
      const historyObject: Record<string, any> = {};

      for (const [storyId, story] of this.storiesHistory.entries()) {
        historyObject[storyId] = {
          ...story,
          viewedAt: story.viewedAt.toISOString(),
        };
      }

      await fs.writeFile(
        this.storiesHistoryPath,
        JSON.stringify(historyObject, null, 2),
        "utf-8"
      );
      console.log(
        `💾 История сторис сохранена: ${this.storiesHistory.size} записей`
      );
    } catch (error) {
      console.log("❌ Ошибка сохранения истории сторис:", error);
    }
  }

  async addPostToDatabase(postUrl: string): Promise<void> {
    const postId = this.extractPostId(postUrl);

    if (!this.postDatabase.has(postId)) {
      this.postDatabase.set(postId, {
        postId,
        url: postUrl,
        liked: false,
        commented: false,
        viewed: false,
        viewCount: 0,
        lastViewed: null,
        lastInteraction: null,
        timesLiked: 0,
        timesCommented: 0,
        engagementScore: 0,
        interactionHistory: [], // Добавляем пустую историю
      });
      console.log(`📝 Добавлен пост в БД: ${postId}`);
    }
  }

  async markPostAsViewed(postId: string): Promise<void> {
    const post = this.postDatabase.get(postId);
    if (post) {
      post.viewed = true;
      post.viewCount++;
      post.lastViewed = new Date();
      post.engagementScore = this.calculateEngagementScore(post);

      await this.savePostsDatabase();
      console.log(`👀 Пост отмечен как просмотренный: ${postId}`);
    }
  }

  async markPostAsLiked(postId: string): Promise<void> {
    const post = this.postDatabase.get(postId);
    if (post) {
      post.liked = true;
      post.timesLiked++;
      post.lastInteraction = new Date();
      post.engagementScore = this.calculateEngagementScore(post);

      await this.savePostsDatabase();
      console.log(`❤️ Пост отмечен как лайкнутый: ${postId}`);
    }
  }

  async markPostAsCommented(postId: string): Promise<void> {
    const post = this.postDatabase.get(postId);
    if (post) {
      post.commented = true;
      post.timesCommented++;
      post.lastInteraction = new Date();
      post.engagementScore = this.calculateEngagementScore(post);

      await this.savePostsDatabase();
      console.log(`💬 Пост отмечен как прокомментированный: ${postId}`);
    }
  }

  private calculateEngagementScore(post: PostData): number {
    let score = 0;

    score += Math.min(post.viewCount * 0.5, 3);

    if (post.liked) score += 3;
    score += Math.min(post.timesLiked * 2, 4);

    if (post.commented) score += 4;
    score += Math.min(post.timesCommented * 3, 3);

    return Math.min(score, 10);
  }

  private extractPostId(postUrl: string): string {
    const match = postUrl.match(/\/p\/([^\/]+)/);
    return match ? match[1] : postUrl;
  }

  /**
   * Сохраняем информацию о просмотренной истории
   */
  async recordStoryView(storyData: {
    username: string;
    storyIndex: number;
    isNew?: boolean;
  }): Promise<void> {
    const storyId = `story_${storyData.username}_${
      storyData.storyIndex
    }_${Date.now()}`;

    this.storyViewHistory.set(storyId, {
      storyId,
      username: storyData.username,
      viewedAt: new Date(),
      storyIndex: storyData.storyIndex,
      isNew: storyData.isNew || false,
    });

    await this.saveStoryViewHistory();
  }

  /**
   * Пометить закрепленные истории как просмотренные
   */
  async markPinnedStoriesViewed(
    username: string,
    storiesCount: number
  ): Promise<void> {
    this.pinnedStoriesViewed.set(username, {
      username,
      viewedAt: new Date(),
      storiesCount,
    });
    await this.savePinnedStoriesHistory();
  }

  /**
   * Проверить, просмотрены ли закрепленные истории
   */
  arePinnedStoriesViewed(username: string): boolean {
    return this.pinnedStoriesViewed.has(username);
  }
  /**
   * Получить информацию о просмотре закрепленных историй
   */
  getPinnedStoriesView(username: string): PinnedStoriesRecord | null {
    return this.pinnedStoriesViewed.get(username) || null;
  }

  private async savePinnedStoriesHistory(): Promise<void> {
    try {
      const historyObject: Record<string, any> = {};

      for (const [username, record] of this.pinnedStoriesViewed.entries()) {
        historyObject[username] = {
          ...record,
          viewedAt: record.viewedAt.toISOString(),
        };
      }

      await fs.writeFile(
        this.pinnedStoriesPath,
        JSON.stringify(historyObject, null, 2),
        "utf-8"
      );

      console.log(
        `💾 История закрепленных историй сохранена: ${this.pinnedStoriesViewed.size} записей`
      );
    } catch (error) {
      console.log("❌ Ошибка сохранения истории закрепленных историй:", error);
    }
  }

  private async loadPinnedStoriesHistory(): Promise<void> {
    try {
      await fs.mkdir(path.dirname(this.pinnedStoriesPath), { recursive: true });

      const data = await fs.readFile(this.pinnedStoriesPath, "utf-8");
      const historyData = JSON.parse(data);

      for (const [username, record] of Object.entries(historyData)) {
        const storyRecord = record as any;
        this.pinnedStoriesViewed.set(username, {
          ...storyRecord,
          viewedAt: new Date(storyRecord.viewedAt),
        });
      }

      console.log(
        `✅ Загружена история закрепленных историй: ${this.pinnedStoriesViewed.size} записей`
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        console.log(
          "📝 Файл закрепленных историй не найден, начнем новую историю"
        );
      } else {
        console.log("❌ Ошибка загрузки истории закрепленных историй:", error);
      }
    }
  }

  /**
   * Получаем историю просмотра сторис для пользователя
   */
  getStoryViewHistory(username: string): StoryViewRecord[] {
    return Array.from(this.storyViewHistory.values())
      .filter((record) => record.username === username)
      .sort((a, b) => b.viewedAt.getTime() - a.viewedAt.getTime());
  }

  /**
   * Проверяем, есть ли новые истории у пользователя
   */
  hasNewStories(username: string): boolean {
    const lastView = this.getPinnedStoriesView(username);
    if (!lastView) return true; // Если никогда не смотрели, значит есть новые

    const hoursSinceLastView =
      (Date.now() - lastView.viewedAt.getTime()) / (1000 * 60 * 60);
    return hoursSinceLastView > 6;
  }

  /**
   * Получаем последний просмотр сторис для пользователя
   */
  getLastStoryView(username: string): StoryViewRecord | null {
    const userHistory = this.getStoryViewHistory(username);
    return userHistory.length > 0 ? userHistory[0] : null;
  }

  private async saveStoryViewHistory(): Promise<void> {
    try {
      const historyObject: Record<string, any> = {};

      for (const [storyId, record] of this.storyViewHistory.entries()) {
        historyObject[storyId] = {
          ...record,
          viewedAt: record.viewedAt.toISOString(),
        };
      }

      const filePath = path.join(
        __dirname,
        "../../data/story-view-history.json"
      );
      await fs.writeFile(
        filePath,
        JSON.stringify(historyObject, null, 2),
        "utf-8"
      );

      console.log(
        `💾 Детальная история просмотра сторис сохранена: ${this.storyViewHistory.size} записей`
      );
    } catch (error) {
      console.log("❌ Ошибка сохранения детальной истории сторис:", error);
    }
  }

  private async loadStoryViewHistory(): Promise<void> {
    try {
      const filePath = path.join(
        __dirname,
        "../../data/story-view-history.json"
      );
      const data = await fs.readFile(filePath, "utf-8");
      const historyData = JSON.parse(data);

      for (const [storyId, record] of Object.entries(historyData)) {
        const storyRecord = record as any;
        this.storyViewHistory.set(storyId, {
          ...storyRecord,
          viewedAt: new Date(storyRecord.viewedAt),
        });
      }

      console.log(
        `✅ Загружена детальная история просмотра сторис: ${this.storyViewHistory.size} записей`
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.log("❌ Ошибка загрузки детальной истории сторис:", error);
      }
    }
  }

  async updateContentData(options: {
    type: "post" | "story" | "reel";
    action: "view" | "like" | "comment" | "share";
    content: any;
    data?: any;
  }): Promise<void> {
    const { type, action, content, data } = options;

    this.actionHistory.push({
      action,
      contentType: type,
      timestamp: Date.now(),
      data: content,
    });

    switch (type) {
      case "post":
        await this.updatePostData(content, action, data);
        break;
      case "story":
        await this.updateStoryData(content, action, data);
        break;
      case "reel":
        await this.updateReelData(content, action, data);
        break;
    }

    await this.saveAllData();
  }

  private async updatePostData(
    content: any,
    action: string,
    data?: any
  ): Promise<void> {
    const postId = this.extractPostId(content.url);

    switch (action) {
      case "view":
        await this.markPostAsViewed(postId);
        break;
      case "like":
        await this.markPostAsLiked(postId);
        break;
      case "comment":
        await this.markPostAsCommented(postId);
        break;
    }
  }

  private async updateStoryData(
    content: any,
    action: string,
    data?: any
  ): Promise<void> {
    if (action === "view" && data?.storiesWatched) {
      console.log(
        `📊 Обновлены данные сторис: ${data.storiesWatched} просмотрено`
      );
    }
  }

  private async updateReelData(
    content: any,
    action: string,
    data?: any
  ): Promise<void> {
    console.log(`📊 Обновлены данные рилса: действие=${action}`, data);
  }

  async updateInteractionHistory(
    postUrl: string,
    liked: boolean,
    commented: boolean
  ): Promise<void> {
    const existing = this.interactionHistory.get(postUrl) || {
      liked: false,
      commented: false,
      lastInteraction: new Date(),
      interactions: 0,
    };

    this.interactionHistory.set(postUrl, {
      liked: existing.liked || liked,
      commented: existing.commented || commented,
      lastInteraction: new Date(),
      interactions: existing.interactions + (liked || commented ? 1 : 0),
    });

    await this.saveInteractionHistory();
  }

  async scanAllPosts(): Promise<number> {
    const page = this.igClient.getPage();
    if (!page) return 0;

    console.log("🔍 Начинаю сканирование профиля...");

    try {
      await page.goto(`https://www.instagram.com/${this.targetUsername}/`, {
        waitUntil: "networkidle0",
        timeout: 30000,
      });

      const allPosts: string[] = [];
      const seenPosts = new Set<string>();
      let scrollAttempts = 0;
      const maxScrollAttempts = 50;

      while (scrollAttempts < maxScrollAttempts) {
        const currentPosts = await this.extractPostsFromPage();

        let newPostsFound = 0;
        for (const post of currentPosts) {
          if (!seenPosts.has(post)) {
            seenPosts.add(post);
            allPosts.push(post);
            newPostsFound++;
            await this.addPostToDatabase(post);
          }
        }

        if (newPostsFound === 0) break;

        await this.smoothScroll(800 + Math.random() * 400);
        await this.humanDelay(2000, 4000);

        scrollAttempts++;
      }

      await this.savePostsDatabase();
      console.log(
        `✅ Сканирование завершено. Найдено постов: ${allPosts.length}`
      );
      return allPosts.length;
    } catch (error) {
      console.log("❌ Ошибка сканирования:", error);
      return 0;
    }
  }

  async updatePostsDatabase(): Promise<number> {
    const page = this.igClient.getPage();
    if (!page) return 0;

    console.log("🔄 Проверяю новые посты...");

    if (this.postDatabase.size === 0) {
      return await this.scanAllPosts();
    }

    try {
      await page.goto(`https://www.instagram.com/${this.targetUsername}/`, {
        waitUntil: "networkidle0",
        timeout: 30000,
      });

      const existingPostIds = new Set(this.postDatabase.keys());
      const newPosts: string[] = [];
      let scrollAttempts = 0;

      while (scrollAttempts < 15) {
        const currentPosts = await this.extractPostsFromPage();

        for (const post of currentPosts) {
          const postId = this.extractPostId(post);
          if (existingPostIds.has(postId)) {
            console.log("🎯 Найден существующий пост, останавливаюсь...");
            await this.savePostsDatabase();
            return newPosts.length;
          }

          newPosts.push(post);
          await this.addPostToDatabase(post);
        }

        await this.smoothScroll(800 + Math.random() * 400);
        await this.humanDelay(2000, 4000);
        scrollAttempts++;
      }

      await this.savePostsDatabase();
      console.log(
        `✅ Обновление БД завершено. Новых постов: ${newPosts.length}`
      );
      return newPosts.length;
    } catch (error) {
      console.log("❌ Ошибка обновления базы:", error);
      return 0;
    }
  }

  getDatabaseStats(): any {
    const totalPosts = this.postDatabase.size;
    const viewedPosts = Array.from(this.postDatabase.values()).filter(
      (post) => post.viewed
    ).length;
    const likedPosts = Array.from(this.postDatabase.values()).filter(
      (post) => post.liked
    ).length;
    const commentedPosts = Array.from(this.postDatabase.values()).filter(
      (post) => post.commented
    ).length;

    const postsArray = Array.from(this.postDatabase.values());
    const postsWithDates = postsArray.filter(
      (post) => post.lastViewed || post.lastInteraction
    );

    let oldestPost = null;
    let newestPost = null;

    if (postsWithDates.length > 0) {
      postsWithDates.sort((a, b) => {
        const dateA = a.lastViewed || a.lastInteraction || new Date(0);
        const dateB = b.lastViewed || b.lastInteraction || new Date(0);
        return dateA.getTime() - dateB.getTime();
      });

      oldestPost = postsWithDates[0];
      newestPost = postsWithDates[postsWithDates.length - 1];
    }

    return {
      totalPosts,
      viewedPosts,
      likedPosts,
      commentedPosts,
      viewRate:
        totalPosts > 0 ? ((viewedPosts / totalPosts) * 100).toFixed(1) : 0,
      likeRate:
        viewedPosts > 0 ? ((likedPosts / viewedPosts) * 100).toFixed(1) : 0,
      commentRate:
        viewedPosts > 0 ? ((commentedPosts / viewedPosts) * 100).toFixed(1) : 0,
      oldestPost: oldestPost
        ? {
            id: oldestPost.postId,
            lastActivity: oldestPost.lastViewed || oldestPost.lastInteraction,
          }
        : null,
      newestPost: newestPost
        ? {
            id: newestPost.postId,
            lastActivity: newestPost.lastViewed || newestPost.lastInteraction,
          }
        : null,
    };
  }

  getStoriesStats(username: string): {
    totalViewed: number;
    lastViewed: Date | null;
    hasNewStories: boolean;
    newStoriesCount: number;
  } {
    const history = this.getStoryViewHistory(username);
    const lastView = history.length > 0 ? history[0] : null;
    const hasNew = this.hasNewStories(username);

    const newCount = hasNew ? 2 + Math.floor(Math.random() * 4) : 0;

    return {
      totalViewed: history.length,
      lastViewed: lastView?.viewedAt || null,
      hasNewStories: hasNew,
      newStoriesCount: newCount,
    };
  }

  getSessionHistory(): SessionHistory {
    return this.sessionHistory;
  }

  setTargetAccount(username: string) {
    this.targetUsername = username;
    this.usedComments.clear(); // Очищаем историю комментариев для нового аккаунта
    console.log(`🎯 Установлен целевой аккаунт: @${username}`);
  }

  getTargetUsername(): string | null {
    return this.targetUsername;
  }

  addUsedComment(comment: string): void {
    this.usedComments.add(comment);
  }

  getUsedComments(): Set<string> {
    return this.usedComments;
  }

  clearUsedComments(): void {
    this.usedComments.clear();
  }

  getPostDatabase(): Map<string, PostData> {
    return this.postDatabase;
  }

  getStoriesHistory(): Map<string, StoryData> {
    return this.storiesHistory;
  }

  getInteractionHistory(): Map<string, InteractionHistory> {
    return this.interactionHistory;
  }

  getActionHistory(): ActionHistory[] {
    return this.actionHistory;
  }

  getAllPosts(): PostData[] {
    return Array.from(this.postDatabase.values());
  }

  getPost(postId: string): PostData | undefined {
    return this.postDatabase.get(postId);
  }

  private async extractPostsFromPage(): Promise<string[]> {
    const page = this.igClient.getPage();
    if (!page) return [];

    try {
      const posts = await page.$$eval('a[href*="/p/"]', (links) => {
        return links
          .map((link) => link.getAttribute("href"))
          .filter((href): href is string => !!href && href.includes("/p/"));
      });

      return [...new Set(posts)]; // Убираем дубликаты
    } catch (error) {
      console.log("❌ Ошибка извлечения постов:", error);
      return [];
    }
  }

  private async smoothScroll(distance: number): Promise<void> {
    const page = this.igClient.getPage();
    if (!page) return;

    try {
      await page.evaluate((scrollDistance) => {
        window.scrollBy({
          top: scrollDistance,
          behavior: "smooth",
        });
      }, distance);

      await this.humanDelay(1000, 2000);
    } catch (error) {
      console.log("❌ Ошибка плавного скролла, использую обычный скролл");
      await page.evaluate((scrollDistance) => {
        window.scrollBy(0, scrollDistance);
      }, distance);
      await this.humanDelay(500, 1000);
    }
  }

  private humanDelay(min: number, max: number): Promise<void> {
    const delay = min + Math.random() * (max - min);
    return new Promise((resolve) => setTimeout(resolve, delay));
  }
}
