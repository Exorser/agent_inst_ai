import { IgClient } from "../client/IG-bot/IgClient";
import { SessionManager } from "./SessionManager";
import { ContentManager } from "./ContentManager";
import { DatabaseManager } from "./DatabaseManager";
import { StatsManager } from "./StatsManager";
import { ActionExecutor } from "./ActionExecutor";
import { NavigationManager } from "./NavigationManager";

import {
  SessionStats,
  InteractionResult,
  InteractionConfig,
  StatsReport,
  UniversalAction,
  ExecuteActionsOptions,
  ExecuteActionsResult,
} from "./schema";

export class InstagramAIAgent {
  private sessionManager: SessionManager;
  private contentManager: ContentManager;
  private databaseManager: DatabaseManager;
  private statsManager: StatsManager;
  private actionExecutor: ActionExecutor;
  private navigationManager: NavigationManager;

  constructor(private igClient: IgClient) {
    this.navigationManager = new NavigationManager(this.igClient);
    this.databaseManager = new DatabaseManager(this.igClient);
    this.contentManager = new ContentManager(
      this.igClient,
      this.navigationManager,
      this.databaseManager
    );
    this.actionExecutor = new ActionExecutor(
      this.contentManager,
      this.navigationManager
    );
    this.statsManager = new StatsManager(this.databaseManager);
    this.sessionManager = new SessionManager(
      this.contentManager,
      this.actionExecutor,
      this.navigationManager
    );

    console.log("🤖 Instagram AI Agent инициализирован");
  }

  setTargetAccount(username: string): void {
    this.databaseManager.setTargetAccount(username);
    console.log(`🎯 Установлен целевой аккаунт: @${username}`);
  }

  getTargetUsername(): string | null {
    return this.databaseManager.getTargetUsername();
  }

  async runSession(options: {
    type: "simple" | "realistic" | "scheduled" | "quick";
    durationMinutes?: number;
    target?: string;
    actions?: {
      likes?: boolean;
      comments?: boolean;
      stories?: boolean;
      reels?: boolean;
      feed?: boolean;
      explore?: boolean;
    };
    probabilities?: {
      like?: number;
      comment?: number;
      story?: number;
      reel?: number;
      feed_post?: number;
    };
    limits?: {
      maxActions?: number;
      maxPosts?: number;
      maxStories?: number;
      maxReels?: number;
    };
    behavior?: {
      humanLike?: boolean;
      randomBreaks?: boolean;
      extendedViewing?: boolean;
      forceProfileVisit?: boolean;
    };
    schedule?: {
      minDelay?: number;
      maxDelay?: number;
      actionDistribution?: {
        posts?: number;
        stories?: number;
        reels?: number;
        feed?: number;
      };
    };
  }): Promise<SessionStats> {
    return await this.sessionManager.runSession(options);
  }

  getSessionStats() {
    return this.sessionManager.getSessionStats();
  }

  async interactWithContent(
    options: InteractionConfig
  ): Promise<InteractionResult> {
    return await this.contentManager.interactWithContent(options);
  }

  async likePost(context: {
    url?: string;
    element?: any;
    mode: "target" | "feed";
  }): Promise<boolean> {
    return await this.contentManager.likePost(context);
  }

  async commentPost(context: {
    url?: string;
    element?: any;
    mode: "target" | "feed";
    comment?: string;
  }): Promise<boolean> {
    return await this.contentManager.commentPost(context);
  }

  async checkForNewPosts(): Promise<number> {
    console.log("🔍 Проверяю новые посты ЦЕЛЕВОГО пользователя...");

    const page = this.igClient.getPage();
    if (!page) return 0;

    const targetUsername = this.getTargetUsername();
    if (!targetUsername) {
      console.log("❌ Целевой пользователь не установлен");
      return 0;
    }

    let newPostsCount = 0;

    try {
      await this.navigateTo({
        destination: "profile",
        target: targetUsername,
        waitForLoad: true,
      });

      await this.humanDelay(2000, 3000);

      const existingPostIds = new Set(
        this.databaseManager.getAllPosts().map((post) => post.postId)
      );
      const seenPosts = new Set<string>();

      console.log(
        "🔄 Проверяю новые посты на профиле целевого пользователя..."
      );

      const maxScrollAttempts = 2; // Только 2 скролла для проверки новых постов

      for (let i = 0; i < maxScrollAttempts; i++) {
        const currentPosts = await this.extractAllVisiblePosts();

        let newPostsFound = 0;
        for (const postUrl of currentPosts) {
          const postId = this.extractPostId(postUrl);

          if (!existingPostIds.has(postId) && !seenPosts.has(postId)) {
            seenPosts.add(postId);
            await this.databaseManager.addPostToDatabase(postUrl);
            newPostsCount++;
            newPostsFound++;
            console.log(`🆕 Найден новый пост: ${postId}`);
          }
        }

        console.log(
          `📊 На скролле ${i + 1}: найдено ${newPostsFound} новых постов`
        );

        if (newPostsFound === 0) {
          console.log("✅ Новых постов не найдено, завершаю проверку");
          break;
        }

        await this.smoothHumanLikeScroll();
        await this.humanDelay(1500, 2500);
      }

      if (newPostsCount > 0) {
        await this.databaseManager.savePostsDatabase();
        console.log(
          `✅ Проверка завершена. Найдено новых постов: ${newPostsCount}`
        );
      } else {
        console.log("✅ Новых постов не найдено");
      }

      return newPostsCount;
    } catch (error) {
      console.log("❌ Ошибка проверки новых постов:", error);
      return newPostsCount;
    }
  }

  private extractPostId(postUrl: string): string {
    const match = postUrl.match(/\/p\/([^\/]+)/);
    return match ? match[1] : postUrl;
  }

  async watchStories(options: {
    mode: "target" | "feed";
    maxStories?: number;
    extendedViewing?: boolean;
    forceProfileVisit?: boolean;
  }): Promise<number> {
    return await this.contentManager.watchStories(options);
  }

  async watchReels(options: {
    mode: "target" | "feed";
    maxReels?: number;
    likeProbability?: number;
  }): Promise<number> {
    return await this.contentManager.watchReels(options);
  }

  async watchAllTargetStories(
    options: {
      forceProfileVisit?: boolean;
      extendedViewing?: boolean;
    } = {}
  ): Promise<number> {
    return await this.contentManager.watchStories({
      mode: "target",
      watchAll: true,
      ...options,
    });
  }

  async watchTargetReels(
    options: {
      maxReels?: number;
      likeProbability?: number;
    } = {}
  ): Promise<number> {
    return await this.contentManager.watchTargetReels(options);
  }

  async watchAllStoriesReliable(
    options: {
      mode?: "target" | "feed";
      forceProfileVisit?: boolean;
    } = {}
  ): Promise<boolean> {
    return await this.contentManager.watchAllStoriesReliable(options);
  }

  async viewPost(context: {
    url?: string;
    element?: any;
    mode: "target" | "feed";
    options?: {
      likeProbability?: number;
      commentProbability?: number;
      viewDuration?: { min: number; max: number };
    };
  }): Promise<{ viewed: boolean; liked: boolean; commented: boolean }> {
    return await this.contentManager.viewPost(context);
  }

  async scanAllPosts(): Promise<number> {
    return await this.databaseManager.scanAllPosts();
  }

  async updatePostsDatabase(): Promise<number> {
    return await this.databaseManager.updatePostsDatabase();
  }

  getDatabaseStats(): any {
    return this.databaseManager.getDatabaseStats();
  }

  async watchStoriesIntelligent(
    options: {
      mode?: "target" | "feed";
      checkForNew?: boolean;
    } = {}
  ): Promise<boolean> {
    return await this.contentManager.watchStoriesIntelligent(options);
  }

  getStoriesStats(username: string): {
    totalViewed: number;
    lastViewed: Date | null;
    hasNewStories: boolean;
    newStoriesCount: number;
  } {
    return this.databaseManager.getStoriesStats(username);
  }

  async watchNewStoriesReliable(): Promise<boolean> {
    return await this.contentManager.watchNewStoriesReliable();
  }

  async checkForNewStories(): Promise<boolean> {
    return await this.contentManager.checkForNewStories();
  }

  async executeActions(
    actions: UniversalAction[],
    options: ExecuteActionsOptions = {}
  ): Promise<ExecuteActionsResult> {
    return await this.actionExecutor.executeActions(actions, options);
  }

  createLikeAction(
    target: { url?: string; element?: any },
    mode: "target" | "feed"
  ): UniversalAction {
    return this.actionExecutor.createLikeAction(target, mode);
  }

  createCommentAction(
    target: { url?: string; element?: any },
    mode: "target" | "feed",
    comment?: string
  ): UniversalAction {
    return this.actionExecutor.createCommentAction(target, mode, comment);
  }

  async watchPinnedStories(): Promise<boolean> {
    return await this.contentManager.watchPinnedStories();
  }
  async watchNewStoriesFromFeed(): Promise<number> {
    return await this.contentManager.watchNewStoriesFromFeed();
  }
  async watchFreshStoriesDirect(): Promise<boolean> {
    return await this.contentManager.watchFreshStoriesDirect();
  }

  async checkForFreshStories(): Promise<boolean> {
    return await this.contentManager.checkForFreshStories();
  }

  async interactWithRandomPosts(percentage: number): Promise<{
    viewed: number;
    liked: number;
    commented: number;
  }> {
    return await this.contentManager.interactWithRandomPosts(percentage);
  }

  async interactWithRandomReels(percentage: number): Promise<{
    viewed: number;
    liked: number;
  }> {
    return await this.contentManager.interactWithRandomReels(percentage);
  }

  getDatabaseManager(): DatabaseManager {
    return this.databaseManager;
  }

  getContentProcessingStats(): {
    totalPosts: number;
    processedPosts: number;
    totalReels: number;
    processedReels: number;
    postCompletionRate: number;
    reelCompletionRate: number;
  } {
    return this.databaseManager.getContentProcessingStats();
  }

  getPinnedStoriesStatus(): {
    viewed: boolean;
    viewedAt?: Date;
    storiesCount?: number;
  } {
    const targetUsername = this.databaseManager.getTargetUsername();
    if (!targetUsername) {
      return { viewed: false };
    }

    const viewRecord =
      this.databaseManager.getPinnedStoriesView(targetUsername);
    return {
      viewed: !!viewRecord,
      viewedAt: viewRecord?.viewedAt,
      storiesCount: viewRecord?.storiesCount,
    };
  }

  createWatchStoriesAction(
    mode: "target" | "feed",
    maxStories: number = 3,
    extendedViewing?: boolean,
    forceProfileVisit?: boolean
  ): UniversalAction {
    return this.actionExecutor.createWatchStoriesAction(
      mode,
      maxStories,
      extendedViewing,
      forceProfileVisit
    );
  }

  createWatchReelsAction(
    mode: "target" | "feed",
    maxReels: number = 2
  ): UniversalAction {
    return this.actionExecutor.createWatchReelsAction(mode, maxReels);
  }
  
  createNavigateAction(destination: any): UniversalAction {
    return this.actionExecutor.createNavigateAction(destination);
  }

  getUniversalStats(options: {
    type: "session" | "content" | "engagement" | "all" | "custom";
    period?: "current" | "today" | "week" | "month" | "custom";
    filters?: any;
    customPeriod?: { start: Date; end: Date };
  }): StatsReport {
    return this.statsManager.getUniversalStats(options);
  }

  getStatsSummary(): {
    totalActions: number;
    successfulActions: number;
    successRate: number;
    totalPosts: number;
    totalStories: number;
    totalReels: number;
    averageEngagement: number;
    topTarget: string | null;
  } {
    return this.statsManager.getStatsSummary();
  }

  getEngagementTrends(days: number = 7): {
    dates: string[];
    likes: number[];
    comments: number[];
    stories: number[];
    reels: number[];
  } {
    return this.statsManager.getEngagementTrends(days);
  }

  async navigateTo(options: {
    destination: "profile" | "feed" | "stories" | "reels" | "explore" | "post";
    target?: string;
    content?: any;
    waitForLoad?: boolean;
  }): Promise<boolean> {
    return await this.navigationManager.navigateTo(options);
  }

  async smoothScroll(distance: number): Promise<void> {
    return await this.navigationManager.smoothScroll(distance);
  }

  async humanLikeScroll(): Promise<void> {
    return await this.navigationManager.humanLikeScroll();
  }

  humanDelay(min: number, max: number): Promise<void> {
    return this.navigationManager.humanDelay(min, max);
  }

  async saveAllData(): Promise<void> {
    await this.databaseManager.saveAllData();
  }

  getIgClient(): IgClient {
    return this.igClient;
  }

  isPageAvailable(): boolean {
    return this.igClient.getPage() !== null;
  }

  async enableDebugMode(): Promise<void> {
    await this.navigationManager.enableDebugMode();
  }

  async disableDebugMode(): Promise<void> {
    await this.navigationManager.disableDebugMode();
  }

  async takeScreenshot(name?: string): Promise<boolean> {
    return await this.navigationManager.takeScreenshot(name);
  }

  async takeElementScreenshot(
    selector: string,
    name?: string
  ): Promise<boolean> {
    return await this.navigationManager.takeElementScreenshot(selector, name);
  }

  async setSlowNetwork(): Promise<void> {
    await this.navigationManager.setSlowNetwork();
  }

  async setFastNetwork(): Promise<void> {
    await this.navigationManager.setFastNetwork();
  }

  async emulateMobileDevice(
    deviceName: string = "iPhone 12"
  ): Promise<boolean> {
    return await this.navigationManager.emulateMobileDevice(deviceName);
  }

  async setViewport(width: number, height: number): Promise<boolean> {
    return await this.navigationManager.setViewport(width, height);
  }

  async setGeolocation(latitude: number, longitude: number): Promise<boolean> {
    return await this.navigationManager.setGeolocation(latitude, longitude);
  }

  getSessionPerformance(sessionStats: SessionStats): {
    efficiency: number;
    engagementRate: number;
    completionRate: number;
  } {
    return this.statsManager.getSessionPerformance(sessionStats);
  }

  getContentPerformance(): {
    bestPerformingPosts: any[];
    worstPerformingPosts: any[];
    averageEngagement: number;
  } {
    return this.statsManager.getContentPerformance();
  }

  exportStatsToCSV(stats: any): string {
    return this.statsManager.exportStatsToCSV(stats);
  }

  validateAction(action: UniversalAction): {
    isValid: boolean;
    errors: string[];
  } {
    return this.actionExecutor.validateAction(action);
  }

  async executeActionWithRetry(
    action: UniversalAction,
    maxRetries: number = 3
  ): Promise<{
    success: boolean;
    duration: number;
    retries: number;
    error?: string;
  }> {
    return await this.actionExecutor.executeActionWithRetry(action, maxRetries);
  }

  createBatchAction(
    actions: UniversalAction[],
    description: string = `Пакет из ${actions.length} действий`
  ): UniversalAction {
    return this.actionExecutor.createBatchAction(actions, description);
  }

  createSequenceAction(
    actions: UniversalAction[],
    description: string = `Последовательность из ${actions.length} действий`
  ): UniversalAction {
    return this.actionExecutor.createSequenceAction(actions, description);
  }

  createConditionalAction(
    condition: () => Promise<boolean>,
    trueAction: UniversalAction,
    falseAction?: UniversalAction,
    description: string = "Условное действие"
  ): UniversalAction {
    return this.actionExecutor.createConditionalAction(
      condition,
      trueAction,
      falseAction,
      description
    );
  }

  async getCookies(): Promise<any[]> {
    return await this.navigationManager.getCookies();
  }

  async setCookies(cookies: any[]): Promise<boolean> {
    return await this.navigationManager.setCookies(cookies);
  }

  async clearCookies(): Promise<boolean> {
    return await this.navigationManager.clearCookies();
  }

  async scanAllPostsComprehensive(): Promise<number> {
    console.log("📸 Запускаю сканирование ВСЕХ постов...");

    const page = this.igClient.getPage();
    if (!page) return 0;

    const targetUsername = this.getTargetUsername();
    if (!targetUsername) {
      console.log("❌ Целевой пользователь не установлен");
      return 0;
    }

    let totalPosts = 0;

    try {
      await this.navigateTo({
        destination: "profile",
        target: targetUsername,
        waitForLoad: true,
      });

      await this.humanDelay(3000, 5000);

      const seenPosts = new Set<string>();
      let hasNewPosts = true;

      console.log("🔄 Начинаю сканирование всех постов...");

      while (hasNewPosts) {
        const currentPosts = await this.extractAllVisiblePosts();

        let newPostsFound = 0;
        for (const post of currentPosts) {
          if (!seenPosts.has(post)) {
            seenPosts.add(post);
            await this.databaseManager.addPostToDatabase(post);
            newPostsFound++;
            totalPosts++;
          }
        }

        console.log(
          `📊 Найдено постов на этой странице: ${newPostsFound}, всего: ${totalPosts}`
        );

        if (newPostsFound === 0) {
          const isEndReached = await this.checkIfScrollEndReached();
          if (isEndReached) {
            console.log("✅ Достигнут конец страницы, сканирование завершено");
            hasNewPosts = false;
          } else {
            console.log("🔄 Новых постов не найдено, продолжаю скроллить...");
          }
        }

        await this.smoothHumanLikeScroll();

        await this.humanDelay(4000, 6000);
      }

      await this.databaseManager.savePostsDatabase();

      console.log(`✅ Сканирование завершено. Всего постов: ${totalPosts}`);
      return totalPosts;
    } catch (error) {
      console.log("❌ Ошибка сканирования:", error);
      await this.databaseManager.savePostsDatabase();
      return totalPosts;
    }
  }

  private async extractAllVisiblePosts(): Promise<string[]> {
    const page = this.igClient.getPage();
    if (!page) return [];

    try {
      const posts = await page.$$eval('a[href*="/p/"]', (links) => {
        return links
          .map((link) => link.getAttribute("href"))
          .filter(
            (href): href is string =>
              !!href &&
              href.includes("/p/") &&
              !href.includes("/p/guide/") && // Исключаем guides
              !href.includes("/p/tagged/") // Исключаем tagged
          );
      });

      return [...new Set(posts)]; // Убираем дубликаты
    } catch (error) {
      console.log("❌ Ошибка извлечения постов:", error);
      return [];
    }
  }

  private async checkIfScrollEndReached(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return true;

    try {
      return await page.evaluate(() => {
        const endIndicators = [
          document
            .querySelector('div[role="main"]')
            ?.textContent?.includes("Больше публикаций нет"),
          document
            .querySelector("span")
            ?.textContent?.includes("Больше публикаций нет"),
          document
            .querySelector("div")
            ?.textContent?.includes("End of results"),

          window.innerHeight + window.scrollY >=
            document.body.scrollHeight - 100,
        ];

        return endIndicators.some((indicator) => indicator === true);
      });
    } catch (error) {
      console.log("❌ Ошибка проверки конца страницы:", error);
      return false;
    }
  }

  private async smoothHumanLikeScroll(): Promise<void> {
    const page = this.igClient.getPage();
    if (!page) return;

    try {
      const scrollDistance = 400 + Math.random() * 600;

      await page.evaluate(async (distance) => {
        const step = distance / 10;
        for (let i = 0; i < 10; i++) {
          window.scrollBy(0, step);

          await new Promise((resolve) =>
            setTimeout(resolve, 100 + Math.random() * 200)
          );
        }
      }, scrollDistance);

      await this.humanDelay(4000, 6000);
    } catch (error) {
      console.log("❌ Ошибка плавного скролла:", error);

      await page.evaluate(() => {
        window.scrollBy(0, 600);
      });
    }
  }

  getMonthlyProgress(): {
    totalPosts: number;
    totalReels: number;
    processedPosts: number;
    processedReels: number;
    postsCompletion: number;
    reelsCompletion: number;
    overallCompletion: number;
    estimatedDaysRemaining: number;
  } {
    return this.contentManager.getMonthlyProgress();
  }

  getContentManager(): ContentManager {
    return this.contentManager;
  }

  async runDailyInteraction(
    options: {
      postsPercentage?: number;
      reelsPercentage?: number;
      checkForNewContent?: boolean;
    } = {}
  ): Promise<{
    posts: { viewed: number; liked: number; commented: number };
    reels: { viewed: number; liked: number };
    dailyProgress: number;
    monthlyStats: any;
    overallProgress: any;
    progressVisualization: string;
  }> {
    const {
      postsPercentage = 15,
      reelsPercentage = 15,
      checkForNewContent = true,
    } = options;

    console.log("📅 ЗАПУСК ЕЖЕДНЕВНОЙ СЕССИИ ВЗАИМОДЕЙСТВИЯ");

    if (checkForNewContent) {
      console.log("🔍 Проверяю новый контент...");
      await this.checkForNewPosts();
      await this.contentManager.scanAllReelsComprehensive?.();
    }

    const result = await this.contentManager.dailySmartInteraction({
      postsPercentage,
      reelsPercentage,
    });

    const progressVisualization =
      this.contentManager.getProgressVisualization(result);

    return {
      ...result,
      progressVisualization,
    };
  }

  async smartInteractWithPosts(percentage: number): Promise<{
    viewed: number;
    liked: number;
    commented: number;
    skipped: number;
  }> {
    const posts = this.databaseManager.getPostsForDailyInteraction(percentage);

    let viewed = 0;
    let liked = 0;
    let commented = 0;
    let skipped = 0;

    for (const post of posts) {
      try {
        const result = await this.contentManager.viewPost({
          url: post.url,
          mode: "target",
          options: {
            likeProbability: 0.7,
            commentProbability: 0.1,
            viewDuration: { min: 3000, max: 7000 },
          },
        });

        if (result.viewed) {
          viewed++;
          await this.databaseManager.markPostAsViewed(post.postId);

          if (result.liked) {
            liked++;
            await this.databaseManager.markPostAsLiked(post.postId);
          }

          if (result.commented) {
            commented++;
            await this.databaseManager.markPostAsCommented(post.postId);
          }
        }

        await this.humanDelay(2000, 4000);
      } catch (error) {
        console.log(`❌ Ошибка с постом ${post.postId}:`, error);
        skipped++;
        continue;
      }
    }

    return { viewed, liked, commented, skipped };
  }

  async smartInteractWithReels(percentage: number): Promise<{
    viewed: number;
    liked: number;
    skipped: number;
  }> {
    const reels = this.databaseManager.getReelsForDailyInteraction(percentage);

    let viewed = 0;
    let liked = 0;
    let skipped = 0;

    for (const reel of reels) {
      try {
        const result = await this.contentManager.viewReel({
          url: reel.url,
          options: {
            likeProbability: 0.6,
            viewDuration: { min: 10000, max: 15000 },
          },
        });

        if (result.viewed) {
          viewed++;
          await this.databaseManager.markReelAsViewed(reel.reelId);

          if (result.liked) {
            liked++;
            await this.databaseManager.markReelAsLiked(reel.reelId);
          }
        }

        await this.humanDelay(3000, 5000);
      } catch (error) {
        console.log(`❌ Ошибка с рилсом ${reel.reelId}:`, error);
        skipped++;
        continue;
      }
    }

    return { viewed, liked, skipped };
  }

  getReelsStats(): any {
    return this.databaseManager.getReelsStats();
  }

  async scanAllReelsComprehensive(): Promise<number> {
    return await this.contentManager.scanAllReelsComprehensive();
  }

  async shutdown(): Promise<void> {
    console.log("🛑 Завершение работы Instagram AI Agent...");

    await this.saveAllData();

    await this.disableDebugMode();

    console.log("✅ Instagram AI Agent завершил работу");
  }

  getVersion(): string {
    return "2.0.0"; // Версия после рефакторинга
  }

  getStatus(): {
    version: string;
    pageAvailable: boolean;
    targetUsername: string | null;
    managers: string[];
  } {
    return {
      version: this.getVersion(),
      pageAvailable: this.isPageAvailable(),
      targetUsername: this.getTargetUsername(),
      managers: [
        "SessionManager",
        "ContentManager",
        "DatabaseManager",
        "StatsManager",
        "ActionExecutor",
        "NavigationManager",
      ],
    };
  }
}
