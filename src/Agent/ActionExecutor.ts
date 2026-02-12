import {
  UniversalAction,
  ExecuteActionsOptions,
  ExecuteActionsResult,
  ActionProgress,
} from "./schema";

export class ActionExecutor {
  constructor(private contentManager: any, private navigationManager: any) {}

  async executeActions(
    actions: UniversalAction[],
    options: ExecuteActionsOptions = {}
  ): Promise<ExecuteActionsResult> {
    const {
      maxActions = actions.length,
      maxConcurrent = 1,
      minDelay = 2000,
      maxDelay = 10000,
      stopOnFailure = false,
      shuffle = false,
      retryFailed = true,
      timeout = 300000,
      progressCallback,
    } = options;

    console.log(`🚀 Запускаю выполнение ${actions.length} действий...`);

    const startTime = Date.now();
    const result: ExecuteActionsResult = {
      total: 0,
      successful: 0,
      failed: 0,
      duration: 0,
      actions: [],
      summary: {
        successRate: 0,
        averageTimePerAction: 0,
        fastestAction: Infinity,
        slowestAction: 0,
      },
    };

    try {
      let actionsToExecute = this.prepareActions(actions, {
        maxActions,
        shuffle,
      });
      result.total = actionsToExecute.length;

      if (maxConcurrent > 1) {
        await this.executeConcurrentActions(actionsToExecute, result, {
          minDelay,
          maxDelay,
          stopOnFailure,
          shuffle,
          retryFailed,
          maxConcurrent,
          progressCallback,
        });
      } else {
        await this.executeSequentialActions(actionsToExecute, result, {
          minDelay,
          maxDelay,
          stopOnFailure,
          shuffle,
          retryFailed,
          progressCallback,
        });
      }

      result.duration = (Date.now() - startTime) / 1000;
      result.summary = this.calculateActionSummary(result);

      console.log(`✅ Выполнение действий завершено!`);
      console.log(`📊 Успешных: ${result.successful}/${result.total}`);
      console.log(`⏱️ Общее время: ${Math.round(result.duration)} сек`);

      return result;
    } catch (error) {
      console.log(`❌ Критическая ошибка выполнения действий:`, error);
      result.duration = (Date.now() - startTime) / 1000;
      return result;
    }
  }

  private async executeSequentialActions(
    actions: UniversalAction[],
    result: ExecuteActionsResult,
    options: ExecuteActionsOptions
  ): Promise<void> {
    const minDelay = options.minDelay ?? 2000;
    const maxDelay = options.maxDelay ?? 10000;
    const stopOnFailure = options.stopOnFailure ?? false;
    const retryFailed = options.retryFailed ?? true;
    const progressCallback = options.progressCallback;

    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];

      this.updateProgress(progressCallback, {
        total: actions.length,
        completed: i,
        successful: result.successful,
        failed: result.failed,
        currentAction: action.description,
        estimatedTimeRemaining: this.estimateTimeRemaining(
          actions.length,
          i,
          minDelay,
          maxDelay
        ),
      });

      console.log(
        `🎯 Выполняю действие ${i + 1}/${actions.length}: ${action.description}`
      );

      const actionResult = await this.executeSingleAction(action, {
        retryFailed,
      });

      result.actions.push(actionResult);

      if (actionResult.success) {
        result.successful++;
        console.log(
          `✅ Действие выполнено успешно за ${actionResult.duration}мс`
        );
      } else {
        result.failed++;
        console.log(`❌ Действие не выполнено: ${actionResult.error}`);

        if (stopOnFailure) {
          console.log(`⏹️ Остановка из-за неудачного действия`);
          break;
        }
      }

      if (i < actions.length - 1) {
        const delay = this.calculateOptimalDelay(minDelay, maxDelay, result);
        console.log(`⏳ Задержка: ${Math.round(delay / 1000)} сек`);
        await this.delay(delay);
      }
    }
  }

  private async executeConcurrentActions(
    actions: UniversalAction[],
    result: ExecuteActionsResult,
    options: ExecuteActionsOptions
  ): Promise<void> {
    const maxConcurrent = options.maxConcurrent ?? 1;
    const retryFailed = options.retryFailed ?? true;
    const minDelay = options.minDelay ?? 2000;
    const maxDelay = options.maxDelay ?? 10000;
    const progressCallback = options.progressCallback;

    console.log(`🔄 Запускаю ${maxConcurrent} параллельных действий`);

    const batches = this.splitIntoBatches(actions, maxConcurrent);

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex];

      console.log(`📦 Выполняю батч ${batchIndex + 1}/${batches.length}`);

      const batchPromises = batch.map((action) =>
        this.executeSingleAction(action, { retryFailed })
      );

      const batchResults = await Promise.all(batchPromises);

      for (const actionResult of batchResults) {
        result.actions.push(actionResult);

        if (actionResult.success) {
          result.successful++;
        } else {
          result.failed++;
        }
      }

      const completed = (batchIndex + 1) * batch.length;
      this.updateProgress(progressCallback, {
        total: actions.length,
        completed,
        successful: result.successful,
        failed: result.failed,
        currentAction: `Батч ${batchIndex + 1}/${batches.length}`,
        estimatedTimeRemaining: this.estimateTimeRemaining(
          batches.length,
          batchIndex,
          minDelay,
          maxDelay
        ),
      });

      if (batchIndex < batches.length - 1) {
        const delay = this.calculateOptimalDelay(minDelay, maxDelay, result);
        await this.delay(delay);
      }
    }
  }

  private async executeSingleAction(
    action: UniversalAction,
    options: { retryFailed: boolean }
  ): Promise<ExecuteActionsResult["actions"][0]> {
    const startTime = Date.now();
    let retries = 0;
    const maxRetries = action.retryCount || 3;

    while (retries <= maxRetries) {
      try {
        console.log(
          `🔄 Выполняю ${action.description}${
            retries > 0 ? ` (попытка ${retries + 1})` : ""
          }`
        );

        const timeout = action.timeout || 30000;
        const success = await this.executeWithTimeout(action.execute, timeout);

        const duration = Date.now() - startTime;

        return {
          id: action.id,
          type: action.type,
          success,
          duration,
          retries,
          error: success ? undefined : "Действие вернуло false",
        };
      } catch (error) {
        retries++;

        if (retries > maxRetries || !options.retryFailed) {
          const duration = Date.now() - startTime;
          return {
            id: action.id,
            type: action.type,
            success: false,
            duration,
            retries,
            error: error instanceof Error ? error.message : "Unknown error",
          };
        }

        const retryDelay = 2000 * retries;
        console.log(`⏱️ Повторная попытка через ${retryDelay}мс`);
        await this.delay(retryDelay);
      }
    }

    return {
      id: action.id,
      type: action.type,
      success: false,
      duration: Date.now() - startTime,
      retries,
      error: "Max retries exceeded",
    };
  }

  private async executeWithTimeout(
    execute: () => Promise<boolean>,
    timeout: number
  ): Promise<boolean> {
    return new Promise(async (resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`Таймаут действия (${timeout}мс)`));
      }, timeout);

      try {
        const result = await execute();
        clearTimeout(timeoutId);
        resolve(result);
      } catch (error) {
        clearTimeout(timeoutId);
        reject(error);
      }
    });
  }

  createAction<T extends UniversalAction["type"]>(
    type: T,
    config: Omit<UniversalAction, "type" | "execute"> & {
      execute: UniversalAction["execute"];
    }
  ): UniversalAction {
    return {
      type,
      ...config,
      id:
        config.id ||
        `${type}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      priority: config.priority || 5,
      retryCount: config.retryCount ?? 3,
    };
  }

  createLikeAction(
    target: { url?: string; element?: any },
    mode: "target" | "feed"
  ): UniversalAction {
    return this.createAction("like", {
      id: `like_${Date.now()}`,
      description: `Лайк ${
        mode === "target" ? "поста целевого пользователя" : "поста в ленте"
      }`,
      execute: async () => {
        return await this.contentManager.likePost({ ...target, mode });
      },
      priority: 7,
      timeout: 15000,
    });
  }

  createCommentAction(
    target: { url?: string; element?: any },
    mode: "target" | "feed",
    comment?: string
  ): UniversalAction {
    return this.createAction("comment", {
      id: `comment_${Date.now()}`,
      description: `Комментарий ${
        mode === "target" ? "к посту целевого пользователя" : "к посту в ленте"
      }`,
      execute: async () => {
        return await this.contentManager.commentPost({
          ...target,
          mode,
          comment,
        });
      },
      priority: 6,
      timeout: 20000,
    });
  }

  createWatchStoriesAction(
    mode: "target" | "feed",
    maxStories: number = 3,
    extendedViewing?: boolean,
    forceProfileVisit?: boolean
  ): UniversalAction {
    return this.createAction("watch_stories", {
      id: `watch_stories_${Date.now()}`,
      description: `Просмотр сторис (${mode})`,
      execute: async () => {
        const count = await this.contentManager.watchStories({
          mode,
          maxStories,
          extendedViewing,
          forceProfileVisit,
        });
        return count > 0;
      },
      priority: 8,
      timeout: 60000,
    });
  }

  createWatchReelsAction(
    mode: "target" | "feed",
    maxReels: number = 2
  ): UniversalAction {
    return this.createAction("watch_reels", {
      id: `watch_reels_${Date.now()}`,
      description: `Просмотр Reels (${mode})`,
      execute: async () => {
        const count = await this.contentManager.watchReels({ mode, maxReels });
        return count > 0;
      },
      priority: 5,
      timeout: 45000,
    });
  }

  createNavigateAction(destination: any): UniversalAction {
    return this.createAction("navigate", {
      id: `navigate_${Date.now()}`,
      description: `Навигация к ${destination.destination}`,
      execute: async () => {
        return await this.navigationManager.navigateTo(destination);
      },
      priority: 9,
      timeout: 30000,
    });
  }

  private prepareActions(
    actions: UniversalAction[],
    options: { maxActions: number; shuffle: boolean }
  ): UniversalAction[] {
    let preparedActions = [...actions];

    if (preparedActions.length > options.maxActions) {
      preparedActions = preparedActions.slice(0, options.maxActions);
      console.log(`📋 Ограничено количество действий: ${options.maxActions}`);
    }

    if (options.shuffle) {
      this.shuffleArray(preparedActions);
      console.log(`🔀 Действия перемешаны`);
    }

    preparedActions.sort((a, b) => b.priority - a.priority);

    console.log(`📝 Подготовлено ${preparedActions.length} действий`);
    return preparedActions;
  }

  private calculateOptimalDelay(
    minDelay: number,
    maxDelay: number,
    result: ExecuteActionsResult
  ): number {
    const successRate = result.total > 0 ? result.successful / result.total : 1;

    let adaptiveDelay = minDelay + (maxDelay - minDelay) * (1 - successRate);

    const randomFactor = 0.8 + Math.random() * 0.4;
    adaptiveDelay *= randomFactor;

    return Math.max(minDelay, Math.min(maxDelay, adaptiveDelay));
  }

  private estimateTimeRemaining(
    total: number,
    completed: number,
    minDelay: number,
    maxDelay: number
  ): number {
    if (completed === 0) return 0;

    const averageDelay = (minDelay + maxDelay) / 2;
    const remainingActions = total - completed;
    const estimatedTime = (remainingActions * averageDelay) / 1000;

    return Math.round(estimatedTime);
  }

  private updateProgress(
    callback: ((progress: ActionProgress) => void) | undefined,
    progress: ActionProgress
  ): void {
    if (callback) {
      try {
        callback(progress);
      } catch (error) {
        console.log("❌ Ошибка в callback прогресса:", error);
      }
    }
  }

  private splitIntoBatches<T>(array: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < array.length; i += batchSize) {
      batches.push(array.slice(i, i + batchSize));
    }
    return batches;
  }

  private calculateActionSummary(
    result: ExecuteActionsResult
  ): ExecuteActionsResult["summary"] {
    if (result.actions.length === 0) {
      return {
        successRate: 0,
        averageTimePerAction: 0,
        fastestAction: 0,
        slowestAction: 0,
      };
    }

    const successfulActions = result.actions.filter((a) => a.success);
    const durations = result.actions.map((a) => a.duration);

    return {
      successRate: (result.successful / result.total) * 100,
      averageTimePerAction:
        durations.reduce((a, b) => a + b, 0) / durations.length,
      fastestAction: Math.min(...durations),
      slowestAction: Math.max(...durations),
    };
  }

  private shuffleArray<T>(array: T[]): void {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  validateAction(action: UniversalAction): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (!action.id) {
      errors.push("Действие должно иметь ID");
    }

    if (!action.description) {
      errors.push("Действие должно иметь описание");
    }

    if (!action.execute || typeof action.execute !== "function") {
      errors.push("Действие должно иметь функцию execute");
    }

    if (
      action.priority === undefined ||
      action.priority < 1 ||
      action.priority > 10
    ) {
      errors.push("Приоритет должен быть числом от 1 до 10");
    }

    if (action.timeout && (action.timeout < 1000 || action.timeout > 300000)) {
      errors.push("Таймаут должен быть между 1000 и 300000 мс");
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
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
    const startTime = Date.now();
    let retries = 0;

    while (retries <= maxRetries) {
      try {
        console.log(
          `🔄 Выполняю ${action.description} (попытка ${retries + 1})`
        );

        const success = await this.executeWithTimeout(
          action.execute,
          action.timeout || 30000
        );
        const duration = Date.now() - startTime;

        return {
          success,
          duration,
          retries,
          error: success ? undefined : "Действие вернуло false",
        };
      } catch (error) {
        retries++;

        if (retries > maxRetries) {
          const duration = Date.now() - startTime;
          return {
            success: false,
            duration,
            retries,
            error: error instanceof Error ? error.message : "Unknown error",
          };
        }

        const retryDelay = 2000 * retries;
        console.log(`⏱️ Повторная попытка через ${retryDelay}мс`);
        await this.delay(retryDelay);
      }
    }

    return {
      success: false,
      duration: Date.now() - startTime,
      retries,
      error: "Max retries exceeded",
    };
  }

  createBatchAction(
    actions: UniversalAction[],
    description: string = `Пакет из ${actions.length} действий`
  ): UniversalAction {
    return this.createAction("batch", {
      id: `batch_${Date.now()}`,
      description,
      execute: async () => {
        console.log(`📦 Выполняю пакет действий: ${description}`);

        const results = await Promise.allSettled(
          actions.map((action) =>
            this.executeSingleAction(action, { retryFailed: true })
          )
        );

        const successful = results.filter(
          (result) => result.status === "fulfilled" && result.value.success
        ).length;

        console.log(
          `📊 Результаты пакета: ${successful}/${actions.length} успешных`
        );

        return successful > 0;
      },
      priority: 6,
      timeout: 120000,
    });
  }

  createSequenceAction(
    actions: UniversalAction[],
    description: string = `Последовательность из ${actions.length} действий`
  ): UniversalAction {
    return this.createAction("sequence", {
      id: `sequence_${Date.now()}`,
      description,
      execute: async () => {
        console.log(`🔄 Выполняю последовательность: ${description}`);

        for (let i = 0; i < actions.length; i++) {
          const action = actions[i];
          console.log(
            `🎯 Действие ${i + 1}/${actions.length}: ${action.description}`
          );

          const result = await this.executeSingleAction(action, {
            retryFailed: true,
          });

          if (!result.success) {
            console.log(`❌ Последовательность прервана на действии ${i + 1}`);
            return false;
          }

          if (i < actions.length - 1) {
            await this.delay(2000 + Math.random() * 3000);
          }
        }

        console.log(`✅ Последовательность выполнена успешно`);
        return true;
      },
      priority: 7,
      timeout: actions.reduce(
        (total, action) => total + (action.timeout || 30000),
        0
      ),
    });
  }

  createConditionalAction(
    condition: () => Promise<boolean>,
    trueAction: UniversalAction,
    falseAction?: UniversalAction,
    description: string = "Условное действие"
  ): UniversalAction {
    return this.createAction("conditional", {
      id: `conditional_${Date.now()}`,
      description,
      execute: async () => {
        console.log(`❓ Проверяю условие: ${description}`);

        const conditionResult = await condition();
        console.log(`✅ Условие: ${conditionResult}`);

        const actionToExecute = conditionResult
          ? trueAction
          : falseAction || this.createNoOpAction();

        return await this.executeSingleAction(actionToExecute, {
          retryFailed: true,
        }).then((r) => r.success);
      },
      priority: 8,
      timeout:
        Math.max(trueAction.timeout || 30000, falseAction?.timeout || 30000) +
        5000,
    });
  }

  createNoOpAction(description: string = "Пустое действие"): UniversalAction {
    return this.createAction("noop", {
      id: `noop_${Date.now()}`,
      description,
      execute: async () => {
        console.log(`⚪ ${description}`);
        return true;
      },
      priority: 1,
      timeout: 1000,
    });
  }

  prioritizeActionsByType(actions: UniversalAction[]): UniversalAction[] {
    const priorityWeights: Record<string, number> = {
      navigate: 10,
      watch_stories: 9,
      like: 8,
      comment: 7,
      watch_reels: 6,
      view: 5,
      custom: 4,
      batch: 3,
      sequence: 2,
      noop: 1,
    };

    return actions.sort((a, b) => {
      const weightA = priorityWeights[a.type] || 5;
      const weightB = priorityWeights[b.type] || 5;

      if (weightA !== weightB) {
        return weightB - weightA;
      }

      return b.priority - a.priority;
    });
  }

  filterActionsByPriority(
    actions: UniversalAction[],
    minPriority: number = 5
  ): UniversalAction[] {
    return actions.filter((action) => action.priority >= minPriority);
  }

  getActionPerformanceStats(actions: ExecuteActionsResult["actions"]): {
    averageDuration: number;
    successRate: number;
    mostCommonErrors: string[];
    retryStatistics: { [retries: number]: number };
  } {
    if (actions.length === 0) {
      return {
        averageDuration: 0,
        successRate: 0,
        mostCommonErrors: [],
        retryStatistics: {},
      };
    }

    const successfulActions = actions.filter((a) => a.success);
    const durations = actions.map((a) => a.duration);

    const errorCounts: { [error: string]: number } = {};
    actions.forEach((action) => {
      if (action.error) {
        errorCounts[action.error] = (errorCounts[action.error] || 0) + 1;
      }
    });

    const retryStats: { [retries: number]: number } = {};
    actions.forEach((action) => {
      retryStats[action.retries] = (retryStats[action.retries] || 0) + 1;
    });

    const mostCommonErrors = Object.entries(errorCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([error]) => error);

    return {
      averageDuration: durations.reduce((a, b) => a + b, 0) / durations.length,
      successRate: (successfulActions.length / actions.length) * 100,
      mostCommonErrors,
      retryStatistics: retryStats,
    };
  }
}
