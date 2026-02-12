import {
  StatsReport,
  StatsPeriod,
  StatsFilters,
  ContentTypeStats,
  ActionTypeStats,
  TrendData,
  TargetStats,
  SessionStats,
} from "./schema";

interface ActionHistory {
  action: string;
  contentType: string;
  timestamp: number;
  data?: any;
}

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
}

interface StoryData {
  storyId: string;
  viewed: boolean;
  viewedAt: Date;
  timesViewed: number;
}

export class StatsManager {
  constructor(private databaseManager: any) {}

  getUniversalStats(options: {
    type: "session" | "content" | "engagement" | "all" | "custom";
    period?: "current" | "today" | "week" | "month" | "custom";
    filters?: StatsFilters;
    customPeriod?: { start: Date; end: Date };
  }): StatsReport {
    const { type, period = "current", filters = {}, customPeriod } = options;

    const statsPeriod = this.getStatsPeriod(period, customPeriod);

    const baseStats = this.collectBaseStats(statsPeriod, filters);

    switch (type) {
      case "session":
        return this.generateSessionReport(baseStats, statsPeriod, filters);
      case "content":
        return this.generateContentReport(baseStats, statsPeriod, filters);
      case "engagement":
        return this.generateEngagementReport(baseStats, statsPeriod, filters);
      case "all":
        return this.generateFullReport(baseStats, statsPeriod, filters);
      case "custom":
        return this.generateCustomReport(baseStats, statsPeriod, filters);
      default:
        return this.generateFullReport(baseStats, statsPeriod, filters);
    }
  }

  private getStatsPeriod(
    period: string,
    customPeriod?: { start: Date; end: Date }
  ): StatsPeriod {
    const now = new Date();

    switch (period) {
      case "current":
        const sessionHistory = this.databaseManager.getSessionHistory();
        return {
          start: sessionHistory.sessionStart,
          end: sessionHistory.sessionEnd || now,
        };
      case "today":
        const todayStart = new Date(now);
        todayStart.setHours(0, 0, 0, 0);
        return { start: todayStart, end: now };
      case "week":
        const weekStart = new Date(now);
        weekStart.setDate(now.getDate() - 7);
        return { start: weekStart, end: now };
      case "month":
        const monthStart = new Date(now);
        monthStart.setDate(now.getDate() - 30);
        return { start: monthStart, end: now };
      case "custom":
        return customPeriod || { start: now, end: now };
      default:
        return { start: now, end: now };
    }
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
    const actionHistory = this.databaseManager.getActionHistory();
    const posts = this.databaseManager.getAllPosts();
    const stories = Array.from(
      this.databaseManager.getStoriesHistory().values()
    );

    const totalActions = actionHistory.length;
    const successfulActions = this.countSuccessfulActions(actionHistory);
    const successRate = this.calculateSuccessRate(actionHistory);

    const postStats = this.databaseManager.getDatabaseStats();
    const storiesStats = this.databaseManager.getStoriesStats();

    const period = this.getStatsPeriod("month");
    const baseStats = this.collectBaseStats(period, {});
    const topTarget =
      baseStats.targets.length > 0 ? baseStats.targets[0].username : null;

    return {
      totalActions,
      successfulActions,
      successRate,
      totalPosts: postStats.totalPosts,
      totalStories: storiesStats.totalStories,
      totalReels: 0,
      averageEngagement: postStats.viewRate,
      topTarget,
    };
  }

  private collectBaseStats(period: StatsPeriod, filters: StatsFilters): any {
    const actionHistory = this.databaseManager.getActionHistory();
    const posts = this.databaseManager.getAllPosts();

    const stories: StoryData[] = Array.from(
      this.databaseManager.getStoriesHistory().values()
    );

    const filteredActions = actionHistory.filter(
      (record: ActionHistory) =>
        record.timestamp >= period.start.getTime() &&
        record.timestamp <= period.end.getTime() &&
        this.filterAction(record, filters)
    );

    const filteredPosts = posts.filter((post: PostData) =>
      this.filterPost(post, period, filters)
    );

    const filteredStories = stories.filter(
      (story: StoryData) =>
        story.viewedAt >= period.start && story.viewedAt <= period.end
    );

    const targetStats = this.collectTargetStats(
      period,
      filters,
      filteredActions
    );

    return {
      actions: filteredActions,
      posts: filteredPosts,
      stories: filteredStories,
      targets: targetStats,
      period,
    };
  }

  private filterAction(record: ActionHistory, filters: StatsFilters): boolean {
    if (
      filters.contentType &&
      !filters.contentType.includes(record.contentType as any)
    ) {
      return false;
    }

    if (
      filters.actionType &&
      !filters.actionType.includes(record.action as any)
    ) {
      return false;
    }

    return true;
  }

  private filterPost(
    post: PostData,
    period: StatsPeriod,
    filters: StatsFilters
  ): boolean {
    const postDate = post.lastViewed || post.lastInteraction;
    if (postDate && (postDate < period.start || postDate > period.end)) {
      return false;
    }

    if (filters.minEngagement && post.engagementScore < filters.minEngagement) {
      return false;
    }

    if (filters.maxEngagement && post.engagementScore > filters.maxEngagement) {
      return false;
    }

    return true;
  }

  private collectTargetStats(
    period: StatsPeriod,
    filters: StatsFilters,
    actions: ActionHistory[]
  ): TargetStats[] {
    const targetMap = new Map<string, TargetStats>();

    actions.forEach((record) => {
      const username = this.extractTargetFromAction(record);
      if (username) {
        const existing = targetMap.get(username) || {
          username,
          interactions: 0,
          lastInteraction: new Date(record.timestamp),
          engagementScore: 0,
        };

        existing.interactions++;
        existing.lastInteraction = new Date(
          Math.max(existing.lastInteraction.getTime(), record.timestamp)
        );
        targetMap.set(username, existing);
      }
    });

    targetMap.forEach((stats, username) => {
      stats.engagementScore = this.calculateTargetEngagement(stats, period);
    });

    return Array.from(targetMap.values()).sort(
      (a, b) => b.interactions - a.interactions
    );
  }

  private extractTargetFromAction(record: ActionHistory): string | null {
    return this.databaseManager.getTargetUsername();
  }

  private calculateTargetEngagement(
    stats: TargetStats,
    period: StatsPeriod
  ): number {
    const durationDays =
      (period.end.getTime() - period.start.getTime()) / (1000 * 60 * 60 * 24);
    const interactionsPerDay = stats.interactions / Math.max(durationDays, 1);

    return Math.min(interactionsPerDay * 10, 100);
  }

  private generateSessionReport(
    baseStats: any,
    period: StatsPeriod,
    filters: StatsFilters
  ): StatsReport {
    const durationHours =
      (period.end.getTime() - period.start.getTime()) / (1000 * 60 * 60);

    return {
      period,
      summary: {
        totalActions: baseStats.actions.length,
        successfulActions: this.countSuccessfulActions(baseStats.actions),
        successRate: this.calculateSuccessRate(baseStats.actions),
        averageActionsPerHour:
          baseStats.actions.length / Math.max(durationHours, 1),
        totalTimeSpent: durationHours * 60,
      },
      byContentType: {
        posts: this.getContentTypeStats(baseStats, "post"),
        stories: this.getContentTypeStats(baseStats, "story"),
        reels: this.getContentTypeStats(baseStats, "reel"),
      },
      byActionType: {
        views: this.getActionTypeStats(baseStats, "view"),
        likes: this.getActionTypeStats(baseStats, "like"),
        comments: this.getActionTypeStats(baseStats, "comment"),
        shares: this.getActionTypeStats(baseStats, "share"),
      },
      engagement: this.calculateEngagementMetrics(baseStats, period),
      targets: baseStats.targets.slice(0, 5),
      recommendations: this.generateSessionRecommendations(baseStats),
    };
  }

  private generateContentReport(
    baseStats: any,
    period: StatsPeriod,
    filters: StatsFilters
  ): StatsReport {
    const report = this.generateSessionReport(baseStats, period, filters);

    return {
      ...report,
      recommendations: this.generateContentRecommendations(baseStats),
    };
  }

  private generateEngagementReport(
    baseStats: any,
    period: StatsPeriod,
    filters: StatsFilters
  ): StatsReport {
    const report = this.generateSessionReport(baseStats, period, filters);

    return {
      ...report,
      recommendations: this.generateEngagementRecommendations(baseStats),
    };
  }

  private generateFullReport(
    baseStats: any,
    period: StatsPeriod,
    filters: StatsFilters
  ): StatsReport {
    const report = this.generateSessionReport(baseStats, period, filters);

    return {
      ...report,
      recommendations: [
        ...report.recommendations,
        ...this.generateContentRecommendations(baseStats),
        ...this.generateEngagementRecommendations(baseStats),
      ],
    };
  }

  private generateCustomReport(
    baseStats: any,
    period: StatsPeriod,
    filters: StatsFilters
  ): StatsReport {
    const report = this.generateSessionReport(baseStats, period, filters);

    if (filters.contentType?.includes("post")) {
      report.recommendations.push(
        ...this.generatePostSpecificRecommendations(baseStats)
      );
    }

    if (filters.contentType?.includes("story")) {
      report.recommendations.push(
        ...this.generateStorySpecificRecommendations(baseStats)
      );
    }

    return report;
  }

  private countSuccessfulActions(actions: ActionHistory[]): number {
    return actions.filter((action) => {
      return action.data?.success !== false;
    }).length;
  }

  private calculateSuccessRate(actions: ActionHistory[]): number {
    if (actions.length === 0) return 0;
    const successful = this.countSuccessfulActions(actions);
    return (successful / actions.length) * 100;
  }

  private getContentTypeStats(
    baseStats: any,
    contentType: string
  ): ContentTypeStats {
    const actions = baseStats.actions.filter(
      (action: ActionHistory) => action.contentType === contentType
    );
    const successful = this.countSuccessfulActions(actions);

    return {
      total: actions.length,
      successful,
      successRate: this.calculateSuccessRate(actions),
      averageTime: this.calculateAverageTime(actions),
      engagement: this.calculateContentEngagement(baseStats, contentType),
    };
  }

  private getActionTypeStats(
    baseStats: any,
    actionType: string
  ): ActionTypeStats {
    const actions = baseStats.actions.filter(
      (action: ActionHistory) => action.action === actionType
    );
    const successful = this.countSuccessfulActions(actions);
    const durationHours =
      (baseStats.period.end.getTime() - baseStats.period.start.getTime()) /
      (1000 * 60 * 60);

    return {
      total: actions.length,
      successful,
      successRate: this.calculateSuccessRate(actions),
      frequency: actions.length / Math.max(durationHours, 1),
    };
  }

  private calculateAverageTime(actions: ActionHistory[]): number {
    return actions.length * 5;
  }

  private calculateContentEngagement(
    baseStats: any,
    contentType: string
  ): number {
    const actions = baseStats.actions.filter(
      (action: ActionHistory) => action.contentType === contentType
    );
    if (actions.length === 0) return 0;

    const successRate = this.calculateSuccessRate(actions);
    const frequency = actions.length / baseStats.actions.length;

    return (successRate * frequency) / 100;
  }

  private calculateEngagementMetrics(
    baseStats: any,
    period: StatsPeriod
  ): {
    overallScore: number;
    byPeriod: {
      hourly: number[];
      daily: number[];
      weekly: number[];
    };
    trends: {
      posts: TrendData;
      stories: TrendData;
      reels: TrendData;
    };
  } {
    const hourlyData = this.getHourlyEngagement(baseStats, period);
    const dailyData = this.getDailyEngagement(baseStats, period);
    const weeklyData = this.getWeeklyEngagement(baseStats, period);

    return {
      overallScore: this.calculateOverallEngagement(baseStats),
      byPeriod: {
        hourly: hourlyData,
        daily: dailyData,
        weekly: weeklyData,
      },
      trends: {
        posts: this.calculateTrend(baseStats, "post"),
        stories: this.calculateTrend(baseStats, "story"),
        reels: this.calculateTrend(baseStats, "reel"),
      },
    };
  }

  private calculateOverallEngagement(baseStats: any): number {
    if (baseStats.actions.length === 0) return 0;

    const successRate = this.calculateSuccessRate(baseStats.actions);
    const frequency = baseStats.actions.length / 100;

    return Math.min(successRate * frequency, 100);
  }

  private getHourlyEngagement(baseStats: any, period: StatsPeriod): number[] {
    const hourlyCounts = new Array(24).fill(0);

    baseStats.actions.forEach((action: ActionHistory) => {
      const hour = new Date(action.timestamp).getHours();
      hourlyCounts[hour]++;
    });

    return hourlyCounts;
  }

  private getDailyEngagement(baseStats: any, period: StatsPeriod): number[] {
    const dailyCounts = new Array(7).fill(0);
    const oneDay = 24 * 60 * 60 * 1000;

    baseStats.actions.forEach((action: ActionHistory) => {
      const daysAgo = Math.floor(
        (period.end.getTime() - action.timestamp) / oneDay
      );
      if (daysAgo >= 0 && daysAgo < 7) {
        dailyCounts[daysAgo]++;
      }
    });

    return dailyCounts;
  }

  private getWeeklyEngagement(baseStats: any, period: StatsPeriod): number[] {
    const weeklyCounts = new Array(4).fill(0);
    const oneWeek = 7 * 24 * 60 * 60 * 1000;

    baseStats.actions.forEach((action: ActionHistory) => {
      const weeksAgo = Math.floor(
        (period.end.getTime() - action.timestamp) / oneWeek
      );
      if (weeksAgo >= 0 && weeksAgo < 4) {
        weeklyCounts[weeksAgo]++;
      }
    });

    return weeklyCounts;
  }

  private calculateTrend(baseStats: any, contentType: string): TrendData {
    const currentPeriodActions = baseStats.actions.filter(
      (action: ActionHistory) => action.contentType === contentType
    );

    const previousPeriod = {
      start: new Date(
        baseStats.period.start.getTime() -
          (baseStats.period.end.getTime() - baseStats.period.start.getTime())
      ),
      end: baseStats.period.start,
    };

    const previousStats = this.collectBaseStats(previousPeriod, {});
    const previousPeriodActions = previousStats.actions.filter(
      (action: ActionHistory) => action.contentType === contentType
    );

    const current = currentPeriodActions.length;
    const previous = previousPeriodActions.length;
    const change = previous > 0 ? ((current - previous) / previous) * 100 : 0;

    let trend: "up" | "down" | "stable" = "stable";
    if (change > 10) trend = "up";
    else if (change < -10) trend = "down";

    return {
      current,
      previous,
      change,
      trend,
    };
  }

  private generateSessionRecommendations(baseStats: any): string[] {
    const recommendations: string[] = [];
    const successRate = this.calculateSuccessRate(baseStats.actions);

    if (successRate < 50) {
      recommendations.push(
        "❌ Низкий процент успешных действий. Проверьте подключение и настройки."
      );
    }

    if (baseStats.actions.length < 10) {
      recommendations.push(
        "📈 Увеличьте количество действий для лучшей статистики."
      );
    }

    const hourlyData = this.getHourlyEngagement(baseStats, baseStats.period);
    const peakHour = hourlyData.indexOf(Math.max(...hourlyData));
    recommendations.push(
      `⏰ Пик активности в ${peakHour}:00. Используйте это время для важных действий.`
    );

    return recommendations;
  }

  private generateContentRecommendations(baseStats: any): string[] {
    const recommendations: string[] = [];

    const postStats = this.getContentTypeStats(baseStats, "post");
    const storyStats = this.getContentTypeStats(baseStats, "story");
    const reelStats = this.getContentTypeStats(baseStats, "reel");

    if (postStats.successRate < storyStats.successRate) {
      recommendations.push(
        "📖 Улучшите взаимодействие с постами - возможно, нужно настроить селекторы."
      );
    }

    if (reelStats.total === 0) {
      recommendations.push(
        "🎥 Добавьте просмотр Reels для разнообразия активности."
      );
    }

    const mostSuccessful = [postStats, storyStats, reelStats].reduce(
      (prev, current) =>
        current.successRate > prev.successRate ? current : prev
    );

    recommendations.push(
      `✅ Наиболее успешный тип контента: ${this.getContentTypeName(
        mostSuccessful
      )}`
    );

    return recommendations;
  }

  private generateEngagementRecommendations(baseStats: any): string[] {
    const recommendations: string[] = [];
    const engagement = this.calculateOverallEngagement(baseStats);

    if (engagement < 30) {
      recommendations.push(
        "💔 Низкий уровень вовлеченности. Попробуйте изменить стратегию взаимодействия."
      );
    }

    const trends = this.calculateEngagementMetrics(
      baseStats,
      baseStats.period
    ).trends;

    Object.entries(trends).forEach(([contentType, trend]) => {
      const trendData = trend as TrendData;
      if (trendData.trend === "down") {
        recommendations.push(
          `📉 Вовлеченность с ${this.getContentTypeName(
            contentType
          )} снижается.`
        );
      } else if (trendData.trend === "up") {
        recommendations.push(
          `📈 Вовлеченность с ${this.getContentTypeName(contentType)} растет!`
        );
      }
    });

    if (baseStats.targets.length > 0) {
      const topTarget = baseStats.targets[0];
      recommendations.push(
        `🎯 Основной целевой пользователь: @${topTarget.username} (${topTarget.interactions} взаимодействий)`
      );
    }

    return recommendations;
  }

  private generatePostSpecificRecommendations(baseStats: any): string[] {
    const recommendations: string[] = [];
    const posts = baseStats.posts;

    const avgEngagement =
      posts.reduce(
        (sum: number, post: PostData) => sum + post.engagementScore,
        0
      ) / posts.length;

    if (avgEngagement < 5) {
      recommendations.push(
        "📊 Низкий средний engagement score постов. Увеличьте частоту лайков и комментариев."
      );
    }

    const unviewedPosts = posts.filter((post: PostData) => !post.viewed).length;
    if (unviewedPosts > 0) {
      recommendations.push(`👀 ${unviewedPosts} постов еще не просмотрено.`);
    }

    return recommendations;
  }

  private generateStorySpecificRecommendations(baseStats: any): string[] {
    const recommendations: string[] = [];
    const stories = baseStats.stories;

    const totalStoriesWatched = stories.filter(
      (story: StoryData) => story.viewed
    ).length;
    if (totalStoriesWatched < 10) {
      recommendations.push("📱 Увеличьте просмотр сторис для лучшего охвата.");
    }

    return recommendations;
  }

  private getContentTypeName(contentType: string | any): string {
    if (typeof contentType === "string") {
      switch (contentType) {
        case "post":
          return "посты";
        case "story":
          return "сторис";
        case "reel":
          return "рилсы";
        default:
          return contentType;
      }
    }

    if (contentType.contentType) {
      switch (contentType.contentType) {
        case "post":
          return "посты";
        case "story":
          return "сторис";
        case "reel":
          return "рилсы";
        default:
          return contentType.contentType;
      }
    }

    if (contentType.total !== undefined) {
      if (contentType.averageTime > 10) return "рилсы";
      if (contentType.engagement > 5) return "сторис";
      return "посты";
    }

    return "контент";
  }

  getSessionPerformance(sessionStats: SessionStats): {
    efficiency: number;
    engagementRate: number;
    completionRate: number;
  } {
    const totalActions = sessionStats.actions.total;
    const successfulActions = sessionStats.actions.successful;
    const totalEngagement =
      sessionStats.engagement.likesGiven +
      sessionStats.engagement.commentsGiven +
      sessionStats.engagement.storiesViewed;

    return {
      efficiency:
        totalActions > 0 ? (successfulActions / totalActions) * 100 : 0,
      engagementRate:
        totalActions > 0 ? (totalEngagement / totalActions) * 100 : 0,
      completionRate:
        sessionStats.duration > 0
          ? (totalActions / (sessionStats.duration / 60)) * 100
          : 0,
    };
  }

  getContentPerformance(): {
    bestPerformingPosts: PostData[];
    worstPerformingPosts: PostData[];
    averageEngagement: number;
  } {
    const posts = this.databaseManager.getAllPosts();

    if (posts.length === 0) {
      return {
        bestPerformingPosts: [],
        worstPerformingPosts: [],
        averageEngagement: 0,
      };
    }

    const sortedPosts = [...posts].sort(
      (a, b) => b.engagementScore - a.engagementScore
    );
    const averageEngagement =
      posts.reduce(
        (sum: number, post: PostData) => sum + post.engagementScore,
        0
      ) / posts.length;

    return {
      bestPerformingPosts: sortedPosts.slice(0, 5),
      worstPerformingPosts: sortedPosts.slice(-5),
      averageEngagement,
    };
  }

  getEngagementTrends(days: number = 7): {
    dates: string[];
    likes: number[];
    comments: number[];
    stories: number[];
    reels: number[];
  } {
    const actionHistory = this.databaseManager.getActionHistory();
    const dates: string[] = [];
    const likes: number[] = [];
    const comments: number[] = [];
    const stories: number[] = [];
    const reels: number[] = [];

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      dates.push(date.toISOString().split("T")[0]);
    }

    dates.forEach((date) => {
      const dayActions = actionHistory.filter((action: ActionHistory) => {
        const actionDate = new Date(action.timestamp)
          .toISOString()
          .split("T")[0];
        return actionDate === date;
      });

      likes.push(
        dayActions.filter((a: ActionHistory) => a.action === "like").length
      );
      comments.push(
        dayActions.filter((a: ActionHistory) => a.action === "comment").length
      );
      stories.push(
        dayActions.filter(
          (a: ActionHistory) => a.action === "view" && a.contentType === "story"
        ).length
      );
      reels.push(
        dayActions.filter(
          (a: ActionHistory) => a.action === "view" && a.contentType === "reel"
        ).length
      );
    });

    return { dates, likes, comments, stories, reels };
  }

  exportStatsToCSV(stats: any): string {
    const headers = Object.keys(stats).join(",");
    const values = Object.values(stats).join(",");
    return `${headers}\n${values}`;
  }

  generateStatsSummary(): {
    totalActions: number;
    successfulActions: number;
    successRate: number;
    totalPosts: number;
    totalStories: number;
    totalReels: number;
    averageEngagement: number;
    topTarget: string | null;
  } {
    const actionHistory = this.databaseManager.getActionHistory();
    const posts = this.databaseManager.getAllPosts();
    const stories = Array.from(
      this.databaseManager.getStoriesHistory().values()
    );

    const totalActions = actionHistory.length;
    const successfulActions = this.countSuccessfulActions(actionHistory);
    const successRate = this.calculateSuccessRate(actionHistory);

    const postStats = this.databaseManager.getDatabaseStats();
    const storiesStats = this.databaseManager.getStoriesStats();

    const period = this.getStatsPeriod("month");
    const baseStats = this.collectBaseStats(period, {});
    const topTarget =
      baseStats.targets.length > 0 ? baseStats.targets[0].username : null;

    return {
      totalActions,
      successfulActions,
      successRate,
      totalPosts: postStats.totalPosts,
      totalStories: storiesStats.totalStories,
      totalReels: 0,
      averageEngagement: postStats.viewRate,
      topTarget,
    };
  }
}
