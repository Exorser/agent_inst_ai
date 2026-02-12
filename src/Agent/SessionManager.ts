import {
  SessionStats,
  SessionConfig,
  ExecuteActionsOptions,
  UniversalAction,
  ActionProgress,
  ExecuteActionsResult,
} from "./schema";

export class SessionManager {
  private activeSessions: Map<string, SessionStats> = new Map();

  private sessionHistory = {
    sessionStart: new Date(),
    sessionEnd: null as Date | null,
    postsViewed: [] as string[],
    storiesViewed: 0,
    reelsViewed: 0,
    likesGiven: 0,
    commentsGiven: 0,
    totalTimeSpent: 0,
  };

  constructor(
    private contentManager: any,
    private actionExecutor: any,
    private navigationManager: any
  ) {}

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
    if (options.target) {
    }

    const config = this.createSessionConfig(options);

    const sessionId = `session_${Date.now()}`;
    const sessionStats = this.initializeSession(sessionId, config);

    this.activeSessions.set(sessionId, sessionStats);

    console.log(`🚀 Запускаю сессию ${sessionId} (тип: ${config.type})`);
    console.log(`🎯 Цель: @${config.target}`);
    console.log(`⏱️ Длительность: ${config.duration} минут`);

    const sessionStartTime = Date.now();
    const sessionEndTime = sessionStartTime + config.duration * 60 * 1000;

    try {
      console.log("🔄 Генерирую действия для сессии...");
      const actions = await this.generateSessionActions(config, sessionEndTime);

      if (actions.length === 0) {
        console.log("⚠️ Не удалось сгенерировать действия для сессии");
        sessionStats.endTime = new Date();
        sessionStats.duration =
          (sessionStats.endTime.getTime() - sessionStats.startTime.getTime()) /
          (1000 * 60);
        return sessionStats;
      }

      console.log(`✅ Сгенерировано ${actions.length} действий`);

      const executeOptions = this.getExecuteOptionsForSessionType(config);

      console.log("🎯 Начинаю выполнение действий...");
      const actionResults = await this.actionExecutor.executeActions(actions, {
        ...executeOptions,
        progressCallback: (progress: ActionProgress) => {
          const elapsedMinutes = (Date.now() - sessionStartTime) / (1000 * 60);
          const remainingMinutes = Math.max(
            0,
            (sessionEndTime - Date.now()) / (1000 * 60)
          );

          console.log(
            `📊 Прогресс: ${progress.completed}/${progress.total} действий | ` +
              `Успешных: ${progress.successful} | ` +
              `Время: ${Math.round(elapsedMinutes)}/${Math.round(
                config.duration
              )} мин | ` +
              `Текущее: ${progress.currentAction}`
          );
        },
      });

      this.updateSessionFromActionResults(sessionStats, actionResults);

      sessionStats.endTime = new Date();
      sessionStats.duration =
        (sessionStats.endTime.getTime() - sessionStats.startTime.getTime()) /
        (1000 * 60);

      console.log(`✅ Сессия ${sessionId} завершена`);
      console.log(
        `📊 Результаты: ${actionResults.successful} успешных действий из ${actionResults.total}`
      );

      return sessionStats;
    } catch (error) {
      console.log(`❌ Ошибка в сессии ${sessionId}:`, error);

      sessionStats.endTime = new Date();
      sessionStats.duration =
        (sessionStats.endTime.getTime() - sessionStats.startTime.getTime()) /
        (1000 * 60);

      throw error;
    } finally {
      this.activeSessions.delete(sessionId);
    }
  }

  private createSessionConfig(options: any): SessionConfig {
    const defaultConfig: SessionConfig = {
      type: "simple",
      duration: 120,
      target: options.target || "",
      actions: {
        likes: true,
        comments: true,
        stories: true,
        reels: true,
        feed: true,
        explore: false,
      },
      probabilities: {
        like: 0.3,
        comment: 0.1,
        story: 0.7,
        reel: 0.4,
        feed_post: 0.25,
      },
      limits: {
        maxActions: 25,
        maxPosts: 10,
        maxStories: 5,
        maxReels: 3,
      },
      behavior: {
        humanLike: true,
        randomBreaks: true,
        extendedViewing: false,
        forceProfileVisit: false,
      },
    };

    return {
      ...defaultConfig,
      type: options.type || defaultConfig.type,
      duration: options.durationMinutes || defaultConfig.duration,
      target: options.target || defaultConfig.target,
      actions: {
        ...defaultConfig.actions,
        ...options.actions,
      },
      probabilities: {
        ...defaultConfig.probabilities,
        ...options.probabilities,
      },
      limits: {
        ...defaultConfig.limits,
        ...options.limits,
      },
      behavior: {
        ...defaultConfig.behavior,
        ...options.behavior,
      },
      schedule: options.schedule,
    };
  }

  private initializeSession(
    sessionId: string,
    config: SessionConfig
  ): SessionStats {
    this.sessionHistory = {
      sessionStart: new Date(),
      sessionEnd: null,
      postsViewed: [],
      storiesViewed: 0,
      reelsViewed: 0,
      likesGiven: 0,
      commentsGiven: 0,
      totalTimeSpent: 0,
    };

    return {
      sessionId,
      type: config.type,
      startTime: new Date(),
      endTime: new Date(),
      duration: 0,
      actions: {
        total: 0,
        successful: 0,
        failed: 0,
        byType: {
          likes: 0,
          comments: 0,
          stories: 0,
          reels: 0,
          posts: 0,
        },
      },
      engagement: {
        postsViewed: 0,
        storiesViewed: 0,
        reelsViewed: 0,
        likesGiven: 0,
        commentsGiven: 0,
      },
      targets: [config.target],
    };
  }

  private getExecuteOptionsForSessionType(
    config: SessionConfig
  ): ExecuteActionsOptions {
    const baseOptions: ExecuteActionsOptions = {
      minDelay: 2000,
      maxDelay: 10000,
      maxConcurrent: 1,
      retryFailed: true,
      stopOnFailure: false,
    };

    switch (config.type) {
      case "simple":
        return {
          ...baseOptions,
          minDelay: 3000,
          maxDelay: 15000,
          shuffle: false,
        };

      case "realistic":
        return {
          ...baseOptions,
          minDelay: 5000,
          maxDelay: 30000,
          shuffle: true,
          stopOnFailure: false,
        };

      case "scheduled":
        return {
          ...baseOptions,
          minDelay: config.schedule?.minDelay || 120000,
          maxDelay: config.schedule?.maxDelay || 1800000,
          shuffle: false,
          stopOnFailure: false,
        };

      case "quick":
        return {
          ...baseOptions,
          minDelay: 1000,
          maxDelay: 3000,
          maxConcurrent: 1,
          shuffle: false,
          stopOnFailure: false,
        };

      default:
        return baseOptions;
    }
  }

  private async generateSessionActions(
    config: SessionConfig,
    sessionEndTime: number
  ): Promise<UniversalAction[]> {
    const actions: UniversalAction[] = [];

    if (config.type !== "quick") {
      actions.push(
        this.actionExecutor.createNavigateAction({
          destination: "profile",
          target: config.target,
          waitForLoad: true,
        })
      );
    }

    switch (config.type) {
      case "simple":
        return await this.generateSimpleSessionActions(config, sessionEndTime);

      case "realistic":
        return await this.generateRealisticSessionActions(
          config,
          sessionEndTime
        );

      case "scheduled":
        return await this.generateScheduledSessionActions(
          config,
          sessionEndTime
        );

      case "quick":
        return await this.generateQuickSessionActions(config);

      default:
        return await this.generateSimpleSessionActions(config, sessionEndTime);
    }
  }

  private async generateSimpleSessionActions(
    config: SessionConfig,
    sessionEndTime: number
  ): Promise<UniversalAction[]> {
    const actions: UniversalAction[] = [];
    const availableTime = sessionEndTime - Date.now();

    const estimatedActions = Math.min(
      config.limits.maxActions,
      Math.floor(availableTime / (config.schedule?.minDelay || 10000))
    );

    console.log(`📝 Планирую ~${estimatedActions} действий для простой сессии`);

    if (config.actions.stories && Math.random() < config.probabilities.story) {
      actions.push(
        this.actionExecutor.createWatchStoriesAction(
          "target",
          config.limits.maxStories
        )
      );
    }

    if (config.actions.likes) {
      const likeCount = Math.floor(estimatedActions * 0.6);
      const likeActions = await this.generateLikeActions(likeCount);
      actions.push(...likeActions);
    }

    if (config.actions.comments) {
      const commentCount = Math.floor(estimatedActions * 0.3);
      const commentActions = await this.generateCommentActions(commentCount);
      actions.push(...commentActions);
    }

    if (config.actions.reels && Math.random() < config.probabilities.reel) {
      actions.push(
        this.actionExecutor.createWatchReelsAction(
          "target",
          config.limits.maxReels
        )
      );
    }

    if (config.actions.feed && actions.length < estimatedActions) {
      const feedActions = await this.generateFeedActions(
        Math.floor(estimatedActions * 0.2)
      );
      actions.push(...feedActions);
    }

    return this.prioritizeAndLimitActions(actions, config.limits.maxActions);
  }

  private async generateRealisticSessionActions(
    config: SessionConfig,
    sessionEndTime: number
  ): Promise<UniversalAction[]> {
    const actions: UniversalAction[] = [];
    const stageDuration = (sessionEndTime - Date.now()) / 3;

    const stage1EndTime = Date.now() + stageDuration;
    actions.push(...(await this.generateStage1Actions(config, stage1EndTime)));

    const stage2EndTime = stage1EndTime + stageDuration;
    actions.push(...(await this.generateStage2Actions(config, stage2EndTime)));

    actions.push(...(await this.generateStage3Actions(config, sessionEndTime)));

    return this.prioritizeAndLimitActions(actions, config.limits.maxActions);
  }

  private async generateScheduledSessionActions(
    config: SessionConfig,
    sessionEndTime: number
  ): Promise<UniversalAction[]> {
    const actions: UniversalAction[] = [];

    if (!config.schedule?.actionDistribution) {
      config.schedule = {
        minDelay: 120000,
        maxDelay: 1800000,
        actionDistribution: {
          posts: 0.6,
          stories: 0.2,
          reels: 0.1,
          feed: 0.1,
        },
      };
    }

    const distribution = config.schedule.actionDistribution;
    const totalActions = config.limits.maxActions;

    if (distribution.posts > 0) {
      const postActions = Math.floor(totalActions * distribution.posts);
      actions.push(...(await this.generateLikeActions(postActions)));

      const commentActions = Math.floor(postActions * 0.3);
      actions.push(...(await this.generateCommentActions(commentActions)));
    }

    if (distribution.stories > 0) {
      const storyActions = Math.floor(totalActions * distribution.stories);
      for (let i = 0; i < storyActions; i++) {
        actions.push(
          this.actionExecutor.createWatchStoriesAction(
            "target",
            2 + Math.floor(Math.random() * 3)
          )
        );
      }
    }

    if (distribution.reels > 0) {
      const reelActions = Math.floor(totalActions * distribution.reels);
      for (let i = 0; i < reelActions; i++) {
        actions.push(
          this.actionExecutor.createWatchReelsAction(
            "target",
            1 + Math.floor(Math.random() * 2)
          )
        );
      }
    }

    if (distribution.feed > 0) {
      const feedActions = Math.floor(totalActions * distribution.feed);
      actions.push(...(await this.generateFeedActions(feedActions)));
    }

    return this.prioritizeAndLimitActions(actions, config.limits.maxActions);
  }

  private async generateQuickSessionActions(
    config: SessionConfig
  ): Promise<UniversalAction[]> {
    const actions: UniversalAction[] = [];

    if (config.actions.likes) {
      const likeActions = await this.generateLikeActions(
        config.limits.maxActions
      );
      actions.push(...likeActions);
    }

    if (config.actions.stories && actions.length < config.limits.maxActions) {
      actions.push(this.actionExecutor.createWatchStoriesAction("target", 2));
    }

    return actions;
  }

  private async generateStage1Actions(
    config: SessionConfig,
    stageEndTime: number
  ): Promise<UniversalAction[]> {
    const actions: UniversalAction[] = [];

    if (config.actions.stories) {
      actions.push(
        this.actionExecutor.createWatchStoriesAction(
          "target",
          config.limits.maxStories,
          config.behavior.extendedViewing,
          config.behavior.forceProfileVisit
        )
      );
    }

    if (config.actions.likes) {
      const quickPosts = await this.contentManager.getContent({
        type: "posts",
        source: "target",
        limit: 2,
        filters: { viewed: false },
      });

      for (const post of quickPosts) {
        actions.push(
          this.actionExecutor.createLikeAction({ url: post.url }, "target")
        );
      }
    }

    return actions;
  }

  private async generateStage2Actions(
    config: SessionConfig,
    stageEndTime: number
  ): Promise<UniversalAction[]> {
    const actions: UniversalAction[] = [];

    if (config.actions.feed) {
      const feedActions = await this.generateFeedActions(
        3 + Math.floor(Math.random() * 4)
      );
      actions.push(...feedActions);
    }

    if (config.actions.stories && Math.random() < 0.4) {
      actions.push(this.actionExecutor.createWatchStoriesAction("feed", 2));
    }

    if (config.actions.reels && Math.random() < config.probabilities.reel) {
      actions.push(
        this.actionExecutor.createWatchReelsAction(
          "feed",
          1 + Math.floor(Math.random() * 2)
        )
      );
    }

    return actions;
  }

  private async generateStage3Actions(
    config: SessionConfig,
    stageEndTime: number
  ): Promise<UniversalAction[]> {
    const actions: UniversalAction[] = [];

    actions.push(
      this.actionExecutor.createNavigateAction({
        destination: "profile",
        target: config.target,
        waitForLoad: true,
      })
    );

    if (config.actions.likes || config.actions.comments) {
      const finalPosts = await this.contentManager.getContent({
        type: "posts",
        source: "target",
        limit: 2,
        filters: {
          liked: config.actions.likes ? false : undefined,
          commented: config.actions.comments ? false : undefined,
        },
      });

      for (const post of finalPosts) {
        if (config.actions.likes && Math.random() < config.probabilities.like) {
          actions.push(
            this.actionExecutor.createLikeAction({ url: post.url }, "target")
          );
        }

        if (
          config.actions.comments &&
          Math.random() < config.probabilities.comment
        ) {
          actions.push(
            this.actionExecutor.createCommentAction({ url: post.url }, "target")
          );
        }
      }
    }

    if (config.actions.stories && Math.random() < 0.3) {
      actions.push(
        this.actionExecutor.createWatchStoriesAction(
          "target",
          1 + Math.floor(Math.random() * 2)
        )
      );
    }

    return actions;
  }

  private async generateFeedActions(count: number): Promise<UniversalAction[]> {
    const actions: UniversalAction[] = [];

    for (let i = 0; i < count; i++) {
      actions.push(
        this.actionExecutor.createAction("custom", {
          id: `feed_interaction_${i}`,
          description: "Взаимодействие с постом в ленте",
          execute: async () => {
            await this.navigationManager.navigateTo({
              destination: "feed",
              waitForLoad: true,
            });

            const postElement = await this.contentManager.findCurrentFeedPost();
            if (!postElement) return false;

            const result = await this.contentManager.viewPost({
              element: postElement,
              mode: "feed",
              options: {
                likeProbability: 0.3,
                commentProbability: 0.05,
                viewDuration: { min: 3000, max: 7000 },
              },
            });

            return result.viewed;
          },
          priority: 4,
          timeout: 20000,
        })
      );
    }

    return actions;
  }

  private async generateLikeActions(count: number): Promise<UniversalAction[]> {
    const posts = await this.contentManager.getContent({
      type: "posts",
      source: "target",
      limit: count * 2,
      filters: { liked: false },
    });

    return posts.map((post: any) =>
      this.actionExecutor.createLikeAction({ url: post.url }, "target")
    );
  }

  private async generateCommentActions(
    count: number
  ): Promise<UniversalAction[]> {
    const posts = await this.contentManager.getContent({
      type: "posts",
      source: "target",
      limit: count * 10,
      filters: { commented: false },
    });

    return posts.map((post: any) =>
      this.actionExecutor.createCommentAction({ url: post.url }, "target")
    );
  }

  private prioritizeAndLimitActions(
    actions: UniversalAction[],
    maxActions: number
  ): UniversalAction[] {
    const sorted = actions.sort((a, b) => b.priority - a.priority);

    return sorted.slice(0, maxActions);
  }

  updateSessionFromActionResults(
    sessionStats: SessionStats,
    actionResults: ExecuteActionsResult
  ): void {
    actionResults.actions.forEach((action) => {
      switch (action.type) {
        case "like":
          if (action.success) {
            sessionStats.engagement.likesGiven++;
            sessionStats.actions.byType.likes++;
          }
          break;

        case "comment":
          if (action.success) {
            sessionStats.engagement.commentsGiven++;
            sessionStats.actions.byType.comments++;
          }
          break;

        case "watch_stories":
          if (action.success) {
            const storiesWatched = 2 + Math.floor(Math.random() * 3);
            sessionStats.engagement.storiesViewed += storiesWatched;
            sessionStats.actions.byType.stories += storiesWatched;
          }
          break;

        case "watch_reels":
          if (action.success) {
            const reelsWatched = 1 + Math.floor(Math.random() * 2);
            sessionStats.engagement.reelsViewed += reelsWatched;
            sessionStats.actions.byType.reels += reelsWatched;
          }
          break;

        case "custom":
          if (action.success) {
            sessionStats.engagement.postsViewed++;
            sessionStats.actions.byType.posts++;
          }
          break;
      }
    });

    sessionStats.actions.total = actionResults.total;
    sessionStats.actions.successful = actionResults.successful;
    sessionStats.actions.failed = actionResults.failed;

    this.sessionHistory.likesGiven = sessionStats.engagement.likesGiven;
    this.sessionHistory.commentsGiven = sessionStats.engagement.commentsGiven;
    this.sessionHistory.storiesViewed = sessionStats.engagement.storiesViewed;
    this.sessionHistory.reelsViewed = sessionStats.engagement.reelsViewed;
  }

  getSessionStats() {
    return this.sessionHistory;
  }

  getActiveSessions(): Map<string, SessionStats> {
    return this.activeSessions;
  }
}
