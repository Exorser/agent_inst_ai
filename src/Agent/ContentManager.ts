import { InteractionConfig, InteractionResult } from "./schema";
import { IgClient } from "../client/IG-bot/IgClient";
import * as puppeteer from "puppeteer";

export class ContentManager {
  private tattooComments: string[] = [
    "🔥 Невероятная работа! Мастер высшего класса!",
    "🎨 Потрясающая детализация, просто восхищен!",
  ];

  private usedComments: Set<string> = new Set();
  private interactionHistory: Map<
    string,
    {
      liked: boolean;
      commented: boolean;
      lastInteraction: Date;
      interactions: number;
    }
  > = new Map();

  constructor(
    private igClient: IgClient,
    private navigationManager: any,
    private databaseManager: any
  ) {}

  async interactWithContent(
    options: InteractionConfig
  ): Promise<InteractionResult> {
    const {
      type,
      contentType,
      mode,
      options: interactionOptions = {},
    } = options;

    console.log(`🎯 Взаимодействие: ${type} с ${contentType} (режим: ${mode})`);

    if (!this.canInteractWithContent(contentType, type, mode)) {
      return {
        success: false,
        type,
        error: `Невозможно взаимодействовать с ${contentType} действием ${type}`,
      };
    }

    try {
      let result: InteractionResult;

      switch (contentType) {
        case "post":
          result = await this.interactWithPost(type, mode, interactionOptions);
          break;
        case "story":
          result = await this.interactWithStory(type, mode, interactionOptions);
          break;
        case "reel":
          result = await this.interactWithReel(type, mode, interactionOptions);
          break;
        default:
          result = {
            success: false,
            type,
            error: `Неизвестный тип контента: ${contentType}`,
          };
      }

      if (result.success) {
        await this.databaseManager.updateContentData({
          type: contentType,
          action: type,
          content: result.data,
          data: interactionOptions,
        });
      }

      return result;
    } catch (error) {
      console.log(`❌ Ошибка взаимодействия с ${contentType}:`, error);
      return {
        success: false,
        type,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  async likePost(context: {
    url?: string;
    element?: puppeteer.ElementHandle<Element>;
    mode: "target" | "feed";
  }): Promise<boolean> {
    const { url, element, mode } = context;

    if (Math.random() > 0.7) {
      console.log(`⏭️ Пропускаю лайк (вероятность 70%)`);
      return false;
    }

    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      if (mode === "feed" && element) {
        console.log(`❤️ Ставлю лайк на ТЕКУЩИЙ пост в ленте...`);

        const liked = await this.likePostImproved();

        if (liked) {
          console.log(`✅ Лайк поставлен на текущий пост в ленте`);
          return true;
        }

        return false;
      }

      if (url && mode === "target") {
        const postId = this.extractPostId(url);
        const post = this.databaseManager.getPost(postId);

        if (post && post.liked) {
          console.log(`⏭️ Пост уже лайкнут, пропускаю: ${postId}`);
          return false;
        }
      }

      if (url) {
        await page.goto(`https://www.instagram.com${url}`, {
          waitUntil: "networkidle0",
          timeout: 20000,
        });
        await this.humanDelay(2000, 3000);
      }

      console.log(`❤️ Ставлю лайк (режим: ${mode})...`);
      const liked = await this.likePostImproved();

      if (liked) {
        if (mode === "target" && url) {
          const postId = this.extractPostId(url);
          await this.databaseManager.markPostAsLiked(postId);
        }
        console.log(`✅ Лайк поставлен (${mode})`);
        return true;
      }

      return false;
    } catch (error) {
      console.log(`❌ Ошибка лайка (${mode}):`, error);
      return false;
    }
  }

  async commentPost(context: {
    url?: string;
    element?: puppeteer.ElementHandle<Element>;
    mode: "target" | "feed";
    comment?: string;
  }): Promise<boolean> {
    const { url, element, mode, comment } = context;

    if (Math.random() > 0.1) {
      console.log(`⏭️ Пропускаю комментарий (вероятность 10%)`);
      return false;
    }

    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      if (url && mode === "target") {
        const postId = this.extractPostId(url);
        const post = this.databaseManager.getPost(postId);

        if (post && post.commented) {
          console.log(`⏭️ Пост уже прокомментирован, пропускаю: ${postId}`);
          return false;
        }
      }

      if (url) {
        await page.goto(`https://www.instagram.com${url}`, {
          waitUntil: "networkidle0",
          timeout: 20000,
        });
        await this.humanDelay(2000, 3000);
      }

      if (element && mode === "feed") {
        await element.click();
        await this.humanDelay(1000, 2000);
      }

      console.log(`💬 Оставляю комментарий (режим: ${mode})...`);

      const finalComment = comment || this.getUniqueComment();
      if (!finalComment) {
        console.log("⚠️ Нет доступных комментариев");
        return false;
      }

      const commented = await this.commentPostImproved();

      if (commented) {
        if (mode === "target" && url) {
          const postId = this.extractPostId(url);
          await this.databaseManager.markPostAsCommented(postId);
        }
        console.log(`✅ Комментарий оставлен (${mode})`);
        return true;
      }

      return false;
    } catch (error) {
      console.log(`❌ Ошибка комментария (${mode}):`, error);
      return false;
    }
  }

  async watchStories(options: {
    mode: "target" | "feed";
    maxStories?: number;
    extendedViewing?: boolean;
    forceProfileVisit?: boolean;
    watchAll?: boolean; // Новый параметр для просмотра всех историй
  }): Promise<number> {
    const {
      mode,
      maxStories = 5,
      extendedViewing = false,
      forceProfileVisit = false,
      watchAll = false, // По умолчанию false
    } = options;

    const page = this.igClient.getPage();
    if (!page) return 0;

    console.log(
      `📱 Запускаю просмотр историй (режим: ${mode}, все: ${watchAll})`
    );

    try {
      if (mode === "target") {
        if (forceProfileVisit) {
          await page.goto(
            `https://www.instagram.com/${this.databaseManager.getTargetUsername()}/`,
            {
              waitUntil: "networkidle0",
              timeout: 30000,
            }
          );
        } else {
          await page.goto(
            `https://www.instagram.com/stories/${this.databaseManager.getTargetUsername()}/`,
            {
              waitUntil: "networkidle0",
              timeout: 30000,
            }
          );
        }
      } else {
        await page.goto("https://www.instagram.com/", {
          waitUntil: "networkidle0",
          timeout: 30000,
        });
      }

      await this.humanDelay(3000, 5000);

      const storyElements = await this.findAllStoryElements(mode);

      if (storyElements.length === 0) {
        console.log(`❌ Истории не найдены (режим: ${mode})`);
        return 0;
      }

      console.log(`✅ Найдено элементов историй: ${storyElements.length}`);

      const storiesToWatch = watchAll
        ? storyElements.length
        : Math.min(maxStories, storyElements.length);

      const storiesWatched = await this.watchStoriesFromElements(
        storyElements,
        storiesToWatch,
        extendedViewing,
        watchAll // Передаем параметр дальше
      );

      await this.databaseManager.saveStoriesHistory();

      console.log(
        `✅ Просмотр историй завершен (режим: ${mode}). Просмотрено: ${storiesWatched}`
      );
      return storiesWatched;
    } catch (error) {
      console.log(`❌ Ошибка просмотра историй (${mode}):`, error);
      await this.closeStoriesSafe();
      return 0;
    }
  }

  async watchReels(options: {
    mode: "target" | "feed";
    maxReels?: number;
    likeProbability?: number;
  }): Promise<number> {
    const { mode, maxReels = 3, likeProbability = 0.3 } = options;

    const page = this.igClient.getPage();
    if (!page) return 0;

    console.log(`🎥 Запускаю просмотр Reels (режим: ${mode})`);

    try {
      if (mode === "target") {
        await page.goto(
          `https://www.instagram.com/${this.databaseManager.getTargetUsername()}/reels/`,
          {
            waitUntil: "networkidle0",
            timeout: 20000,
          }
        );
      } else {
        await page.goto("https://www.instagram.com/", {
          waitUntil: "networkidle0",
          timeout: 20000,
        });
      }

      await this.humanDelay(3000, 5000);

      let reelsWatched = 0;
      const reelsToWatch = Math.min(
        maxReels,
        1 + Math.floor(Math.random() * 3)
      );

      const reelSelectors = [
        'a[href*="/reel/"]',
        'div[role="button"][tabindex="0"]',
        "article video",
      ];

      let reelElements: puppeteer.ElementHandle<Element>[] = [];

      for (const selector of reelSelectors) {
        const elements = await page.$$(selector);
        if (elements.length > 0) {
          reelElements = elements;
          break;
        }
      }

      console.log(`✅ Найдено Reels: ${reelElements.length}`);

      for (let i = 0; i < Math.min(reelsToWatch, reelElements.length); i++) {
        const randomIndex = Math.floor(Math.random() * reelElements.length);

        try {
          await reelElements[randomIndex].click();
          await this.humanDelay(5000, 8000); // Смотрим Reels

          if (Math.random() < likeProbability) {
            await this.likePost({ mode, element: reelElements[randomIndex] });
          }

          await page.keyboard.press("Escape");
          await this.humanDelay(1000, 2000);

          reelsWatched++;
        } catch (error) {
          console.log(`⚠️ Ошибка просмотра Reels ${i + 1}:`, error);
          continue;
        }
      }

      console.log(
        `✅ Просмотр Reels завершен (режим: ${mode}). Просмотрено: ${reelsWatched}`
      );
      return reelsWatched;
    } catch (error) {
      console.log(`❌ Ошибка просмотра Reels (${mode}):`, error);
      return 0;
    }
  }

  async watchTargetReels(options: {
    maxReels?: number;
    likeProbability?: number;
  }): Promise<number> {
    const { maxReels = 3, likeProbability = 0.3 } = options;

    const page = this.igClient.getPage();
    if (!page) return 0;

    console.log(`🎥 Запускаю просмотр целевых Reels`);

    try {
      const targetUsername = this.databaseManager.getTargetUsername();
      if (!targetUsername) {
        console.log("❌ Целевой пользователь не установлен");
        return 0;
      }

      await page.goto(`https://www.instagram.com/${targetUsername}/reels/`, {
        waitUntil: "networkidle0",
        timeout: 20000,
      });

      await this.humanDelay(3000, 5000);

      let reelsWatched = 0;
      const reelsToWatch = Math.min(
        maxReels,
        1 + Math.floor(Math.random() * 3)
      );

      const reelSelectors = [
        'a[href*="/reel/"]',
        'div[role="button"][tabindex="0"]',
        "article video",
        'div[class*="reel"]',
      ];

      let reelElements: puppeteer.ElementHandle<Element>[] = [];

      for (const selector of reelSelectors) {
        try {
          const elements = await page.$$(selector);
          if (elements.length > 0) {
            reelElements = elements;
            console.log(
              `✅ Найдено Reels с селектором ${selector}: ${elements.length}`
            );
            break;
          }
        } catch (error) {
          continue;
        }
      }

      console.log(`✅ Всего найдено Reels: ${reelElements.length}`);

      for (let i = 0; i < Math.min(reelsToWatch, reelElements.length); i++) {
        const randomIndex = Math.floor(Math.random() * reelElements.length);

        try {
          await reelElements[randomIndex].click();
          await this.humanDelay(5000, 8000); // Смотрим Reels

          if (Math.random() < likeProbability) {
            await this.likePost({
              mode: "target",
              element: reelElements[randomIndex],
            });
          }

          await page.keyboard.press("Escape");
          await this.humanDelay(1000, 2000);

          reelsWatched++;
        } catch (error) {
          console.log(`⚠️ Ошибка просмотра Reels ${i + 1}:`, error);
          continue;
        }
      }

      console.log(
        `✅ Просмотр целевых Reels завершен. Просмотрено: ${reelsWatched}`
      );
      return reelsWatched;
    } catch (error) {
      console.log(`❌ Ошибка просмотра целевых Reels:`, error);
      return 0;
    }
  }

  async viewPost(context: {
    url?: string;
    element?: puppeteer.ElementHandle<Element>;
    mode: "target" | "feed";
    options?: {
      likeProbability?: number;
      commentProbability?: number;
      viewDuration?: { min: number; max: number };
    };
  }): Promise<{ viewed: boolean; liked: boolean; commented: boolean }> {
    const { url, element, mode, options = {} } = context;
    const {
      likeProbability = 0.3,
      commentProbability = 0.1,
      viewDuration = { min: 5000, max: 12000 },
    } = options;

    const page = this.igClient.getPage();
    if (!page) return { viewed: false, liked: false, commented: false };

    let liked = false;
    let commented = false;

    try {
      if (url) {
        await page.goto(`https://www.instagram.com${url}`, {
          waitUntil: "networkidle0",
          timeout: 15000,
        });
      } else if (element && mode === "feed") {
        await element.click();
      }

      await this.humanDelay(viewDuration.min, viewDuration.max);

      if (mode === "target" && url) {
        const postId = this.extractPostId(url);
        await this.databaseManager.markPostAsViewed(postId);
      }

      if (Math.random() < likeProbability) {
        liked = await this.likePost({ url, element, mode });
      }

      if (Math.random() < commentProbability) {
        commented = await this.commentPost({ url, element, mode });
      }

      return { viewed: true, liked, commented };
    } catch (error) {
      console.log(`❌ Ошибка просмотра поста (${mode}):`, error);
      return { viewed: false, liked: false, commented: false };
    }
  }

  async getContent(options: {
    type: "posts" | "stories" | "reels";
    source: "target" | "feed" | "explore";
    limit?: number;
    filters?: {
      viewed?: boolean;
      liked?: boolean;
      commented?: boolean;
      minEngagement?: number;
    };
  }): Promise<any[]> {
    const { type, source, limit = 10, filters = {} } = options;

    switch (type) {
      case "posts":
        return await this.getPostsUniversal({ source, limit, filters });
      case "stories":
        return await this.getStoriesUniversal({ source, limit });
      case "reels":
        return await this.getReelsUniversal({ source, limit });
      default:
        return [];
    }
  }

  private async getPostsUniversal(options: {
    source: "target" | "feed" | "explore";
    limit: number;
    filters: any;
  }): Promise<any[]> {
    if (options.source === "target") {
      const posts = await this.getRecentPostsFromTargetProfile(options.limit);
      return posts.map((url) => ({ url, type: "post" }));
    } else {
      const posts = await this.getRecentPostsImproved(options.limit);
      return posts.map((url) => ({ url, type: "post" }));
    }
  }

  private async getStoriesUniversal(options: {
    source: "target" | "feed" | "explore";
    limit: number;
  }): Promise<any[]> {
    return [];
  }

  private async getReelsUniversal(options: {
    source: "target" | "feed" | "explore";
    limit: number;
  }): Promise<any[]> {
    return [];
  }

  private async getRecentPostsFromTargetProfile(
    limit: number = 12
  ): Promise<string[]> {
    const page = this.igClient.getPage();
    if (!page) return [];

    try {
      await this.navigationManager.navigateTo({
        destination: "profile",
        target: this.databaseManager.getTargetUsername()!,
      });
      return await this.findPostsWithMultipleStrategies(limit);
    } catch (error) {
      console.log("❌ Ошибка получения постов целевого профиля:", error);
      return [];
    }
  }

  async findCurrentFeedPost(): Promise<puppeteer.ElementHandle<Element> | null> {
    const page = this.igClient.getPage();
    if (!page) return null;

    try {
      const postSelectors = [
        "article",
        'div[role="presentation"]',
        "main section",
        'div[data-testid="post-container"]',
        "section > div > div",
      ];

      for (const selector of postSelectors) {
        try {
          const elements = await page.$$(selector);
          if (elements.length > 0) {
            for (const element of elements) {
              const isVisible = await element.evaluate((el: Element) => {
                const rect = el.getBoundingClientRect();
                const isInViewport =
                  rect.top >= 0 && rect.top <= window.innerHeight * 0.8;
                const style = window.getComputedStyle(el);
                const isVisible =
                  style.visibility === "visible" &&
                  style.display !== "none" &&
                  style.opacity !== "0";

                return (
                  rect.width > 0 && rect.height > 0 && isInViewport && isVisible
                );
              });

              if (isVisible) {
                return element;
              }
            }
          }
        } catch (error) {
          continue;
        }
      }

      return null;
    } catch (error) {
      console.log("❌ Ошибка поиска поста в ленте:", error);
      return null;
    }
  }

  private async interactWithPost(
    action: "view" | "like" | "comment" | "share",
    mode: "target" | "feed",
    options: any
  ): Promise<InteractionResult> {
    switch (action) {
      case "view":
        return await this.viewPostUniversal(mode, options);
      case "like":
        return await this.likePostUniversal(mode, options);
      case "comment":
        return await this.commentPostUniversal(mode, options);
      case "share":
        return await this.sharePostUniversal(mode, options);
      default:
        return {
          success: false,
          type: action,
          error: `Неизвестное действие для поста: ${action}`,
        };
    }
  }

  private async interactWithStory(
    action: "view" | "like" | "comment" | "share",
    mode: "target" | "feed",
    options: any
  ): Promise<InteractionResult> {
    if (action !== "view") {
      return {
        success: false,
        type: action,
        error: `Сторис поддерживают только просмотр`,
      };
    }

    try {
      const storiesWatched = await this.watchStories({
        mode,
        maxStories: options.maxStories || 3,
        extendedViewing: options.extendedViewing,
        forceProfileVisit: options.forceProfileVisit,
      });

      return {
        success: storiesWatched > 0,
        type: "view",
        data: { storiesWatched },
      };
    } catch (error) {
      return {
        success: false,
        type: "view",
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  private async interactWithReel(
    action: "view" | "like" | "comment" | "share",
    mode: "target" | "feed",
    options: any
  ): Promise<InteractionResult> {
    if (action !== "view" && action !== "like") {
      return {
        success: false,
        type: action,
        error: `Рилсы поддерживают только просмотр и лайки`,
      };
    }

    try {
      const reelsWatched = await this.watchReels({
        mode,
        maxReels: options.maxReels || 2,
        likeProbability:
          action === "like" ? 1.0 : options.likeProbability || 0.3,
      });

      return {
        success: reelsWatched > 0,
        type: action,
        data: { reelsWatched },
      };
    } catch (error) {
      return {
        success: false,
        type: action,
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

async exploreFeedStrategy(
  options: {
    durationMinutes?: number;
    likeProbability?: number;
    maxPosts?: number;
  } = {}
): Promise<{
  postsViewed: number;
  likesGiven: number;
  duration: number;
}> {
  const {
    durationMinutes = 8, // Уменьшили время
    likeProbability = 0.4,
    maxPosts = 8, // Уменьшили количество постов
  } = options;

  const page = this.igClient.getPage();
  if (!page) return { postsViewed: 0, likesGiven: 0, duration: 0 };

  console.log(
    `📰 Запускаю улучшенное исследование ленты (${durationMinutes} минут)`
  );

  let postsViewed = 0;
  let likesGiven = 0;
  const startTime = Date.now();
  const endTime = startTime + durationMinutes * 60 * 1000;

  try {
    const navSuccess = await this.reliableNavigate(
      "https://www.instagram.com/",
      45000
    );
    if (!navSuccess) {
      console.log("❌ Не удалось загрузить ленту");
      return { postsViewed: 0, likesGiven: 0, duration: 0 };
    }

    await this.humanDelay(5000, 8000);

    while (Date.now() < endTime && postsViewed < maxPosts) {
      const postElement = await this.findCurrentFeedPostImproved();

      if (postElement) {
        try {
          postsViewed++;

          console.log(`📖 Просматриваю пост ${postsViewed}/${maxPosts}...`);

          // Просмотр поста на месте (без клика)
          const viewTime = 5000 + Math.random() * 5000; // 5-10 секунд
          await this.humanDelay(viewTime, viewTime);

          if (Math.random() < likeProbability) {
            console.log(`❤️ Пытаюсь поставить лайк...`);
            
            // Лайкаем пост НА МЕСТЕ (без открытия)
            const liked = await this.likePost({
              element: postElement,
              mode: "feed",
            });
            
            if (liked) {
              likesGiven++;
              console.log(`✅ Лайк поставлен!`);
            } else {
              console.log(`❌ Лайк не удался`);
            }
          }

          await this.humanDelay(2000, 4000);
        } catch (error) {
          console.log(`⚠️ Ошибка при работе с постом:`, error);
        }
      }

      // Плавный скролл к следующему посту
      await this.smoothScroll(600 + Math.random() * 400);

      // Случайные паузы между постами
      if (Math.random() < 0.3) {
        const pauseTime = 2000 + Math.random() * 3000;
        await this.humanDelay(pauseTime, pauseTime);
      }
    }

    const duration = (Date.now() - startTime) / 60000;
    console.log(
      `✅ Исследование ленты завершено: ${postsViewed} постов, ${likesGiven} лайков, ${duration.toFixed(
        1
      )} минут`
    );

    return {
      postsViewed,
      likesGiven,
      duration,
    };
  } catch (error) {
    console.log("❌ Критическая ошибка исследования ленты:", error);
    const duration = (Date.now() - startTime) / 60000;
    return {
      postsViewed,
      likesGiven,
      duration,
    };
  }
}

  async watchReelsFromReelsPage(
    options: {
      maxReels?: number;
      likeProbability?: number;
    } = {}
  ): Promise<{
    reelsViewed: number;
    reelsLiked: number;
    duration: number;
  }> {
    const { maxReels = 10, likeProbability = 0.4 } = options;

    const page = this.igClient.getPage();
    if (!page) return { reelsViewed: 0, reelsLiked: 0, duration: 0 };

    console.log(
      `🎥 Запускаю просмотр рилсов со страницы reels (макс: ${maxReels})`
    );

    let reelsViewed = 0;
    let reelsLiked = 0;
    const startTime = Date.now();

    try {
      await page.goto("https://www.instagram.com/reels/", {
        waitUntil: "networkidle0",
        timeout: 30000,
      });

      await this.humanDelay(3000, 5000);

      for (let i = 0; i < maxReels; i++) {
        try {
          reelsViewed++;

          const watchTime = 8000 + Math.random() * 7000;
          await this.humanDelay(watchTime, watchTime);

          if (Math.random() < likeProbability) {
            const liked = await this.likeCurrentReel();
            if (liked) reelsLiked++;
          }

          await page.keyboard.press("ArrowDown");
          await this.humanDelay(2000, 3000);
        } catch (error) {
          console.log(`❌ Ошибка с рилсом ${i + 1}:`, error);
          continue;
        }
      }

      const duration = (Date.now() - startTime) / 60000;
      console.log(
        `✅ Просмотр рилсов завершен: ${reelsViewed} рилсов, ${reelsLiked} лайков`
      );

      return {
        reelsViewed,
        reelsLiked,
        duration,
      };
    } catch (error) {
      console.log("❌ Ошибка просмотра рилсов:", error);
      const duration = (Date.now() - startTime) / 60000;
      return {
        reelsViewed,
        reelsLiked,
        duration,
      };
    }
  }

  private async likeCurrentReel(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const likeSelectors = [
        'svg[aria-label="Like"]',
        'svg[aria-label="Нравится"]',
        'button[aria-label="Like"]',
        'button[aria-label="Нравится"]',
      ];

      for (const selector of likeSelectors) {
        try {
          const likeElement = await page.$(selector);
          if (likeElement) {
            await likeElement.click();
            await this.humanDelay(1000, 2000);
            return true;
          }
        } catch (error) {
          continue;
        }
      }

      return false;
    } catch (error) {
      console.log("❌ Ошибка лайка рилса:", error);
      return false;
    }
  }

  private async findCurrentFeedPostImproved(): Promise<puppeteer.ElementHandle<Element> | null> {
    const page = this.igClient.getPage();
    if (!page) return null;

    try {
      await this.humanDelay(2000, 4000);

      const postSelectors = [
        "article",
        'div[role="presentation"]',
        "main section",
        'div[data-testid="post-container"]',
        "section > div > div",
        'div[class*="Post"]',
        'div[class*="post"]',
      ];

      for (const selector of postSelectors) {
        try {
          const elements = await page.$$(selector);
          console.log(
            `🔍 Селектор ${selector}: найдено ${elements.length} элементов`
          );

          if (elements.length > 0) {
            for (const element of elements) {
              const isVisible = await element.evaluate((el: Element) => {
                const rect = el.getBoundingClientRect();
                const isInViewport =
                  rect.top >= 0 && rect.top <= window.innerHeight * 0.8;
                const style = window.getComputedStyle(el);
                const isVisible =
                  style.visibility === "visible" &&
                  style.display !== "none" &&
                  style.opacity !== "0";

                return (
                  rect.width > 100 &&
                  rect.height > 100 &&
                  isInViewport &&
                  isVisible
                );
              });

              if (isVisible) {
                console.log(`✅ Найден видимый пост с селектором: ${selector}`);
                return element;
              }
            }
          }
        } catch (error) {
          console.log(`⚠️ Ошибка с селектором ${selector}:`);
          continue;
        }
      }

      console.log("🔍 Видимые посты не найдены, пробую скролл...");
      return null;
    } catch (error) {
      console.log("❌ Ошибка поиска поста в ленте:", error);
      return null;
    }
  }

  async exploreUsersStrategy(
    options: {
      maxUsers?: number;
      followProbability?: number;
      exploreHashtags?: string[];
    } = {}
  ): Promise<{
    usersExplored: number;
    follows: number;
    followedUsers: string[];
  }> {
    const {
      maxUsers = 3,
      followProbability = 0.2,
      exploreHashtags = ["tattoo", "art", "design"],
    } = options;

    const page = this.igClient.getPage();
    if (!page) return { usersExplored: 0, follows: 0, followedUsers: [] };

    console.log(`🔍 Запускаю исследование пользователей`);

    let usersExplored = 0;
    let follows = 0;
    const followedUsers: string[] = [];

    try {
      const randomHashtag =
        exploreHashtags[Math.floor(Math.random() * exploreHashtags.length)];

      await page.goto(
        `https://www.instagram.com/explore/tags/${randomHashtag}/`,
        {
          waitUntil: "networkidle0",
          timeout: 15000,
        }
      );
      await this.humanDelay(3000, 5000);

      for (let i = 0; i < maxUsers && usersExplored < maxUsers; i++) {
        try {
          const postSelectors = [
            "article a",
            'div[role="button"] a',
            'a[href*="/p/"]',
          ];

          let postElement = null;
          for (const selector of postSelectors) {
            const elements = await page.$$(selector);
            if (elements.length > 0) {
              const randomIndex = Math.floor(Math.random() * elements.length);
              postElement = elements[randomIndex];
              break;
            }
          }

          if (postElement) {
            await postElement.click();
            await this.humanDelay(3000, 5000);

            const currentUrl = page.url();
            const usernameMatch = currentUrl.match(/instagram\.com\/([^\/]+)/);

            if (usernameMatch && usernameMatch[1]) {
              const username = usernameMatch[1];
              usersExplored++;

              await this.humanDelay(5000, 8000);

              if (
                Math.random() < followProbability &&
                username !== this.databaseManager.getTargetUsername()
              ) {
                const followSuccess = await this.followUser(username);
                if (followSuccess) {
                  follows++;
                  followedUsers.push(username);
                  console.log(`✅ Подписался на пользователя: @${username}`);
                }
              }

              await page.goBack();
              await this.humanDelay(2000, 3000);
            }

            await this.smoothScroll(600);
            await this.humanDelay(2000, 3000);
          }
        } catch (error) {
          console.log(`⚠️ Ошибка с пользователем ${i + 1}:`, error);
          continue;
        }
      }

      console.log(
        `✅ Исследование пользователей завершено: ${usersExplored} пользователей, ${follows} подписок`
      );
      return { usersExplored, follows, followedUsers };
    } catch (error) {
      console.log("❌ Ошибка исследования пользователей:", error);
      return { usersExplored, follows, followedUsers };
    }
  }

  async explorePageStrategy(
    options: {
      durationMinutes?: number;
      likeProbability?: number;
      maxPosts?: number;
    } = {}
  ): Promise<{
    postsViewed: number;
    likesGiven: number;
    duration: number;
  }> {
    const {
      durationMinutes = 10, // Увеличим время
      likeProbability = 0.35,
      maxPosts = 12,
    } = options;

    const page = this.igClient.getPage();
    if (!page) return { postsViewed: 0, likesGiven: 0, duration: 0 };

    console.log(`🌐 Запускаю улучшенное исследование страницы Explore`);

    let postsViewed = 0;
    let likesGiven = 0;
    const startTime = Date.now();
    const endTime = startTime + durationMinutes * 60 * 1000;

    try {
      const navSuccess = await this.reliableNavigate(
        "https://www.instagram.com/explore/",
        45000
      );
      if (!navSuccess) {
        console.log("❌ Не удалось загрузить Explore");
        return { postsViewed: 0, likesGiven: 0, duration: 0 };
      }

      await this.humanDelay(5000, 8000);

      while (Date.now() < endTime && postsViewed < maxPosts) {
        const postSelectors = [
          "article",
          'div[role="button"]',
          'a[href*="/p/"]',
          'div[class*="Post"]',
          'div[class*="post"]',
        ];

        let postElement = null;
        for (const selector of postSelectors) {
          try {
            const elements = await page.$$(selector);
            if (elements.length > 0) {
              const randomIndex = Math.floor(Math.random() * elements.length);
              postElement = elements[randomIndex];
              console.log(`✅ Найден пост в Explore с селектором: ${selector}`);
              break;
            }
          } catch (error) {
            continue;
          }
        }

        if (postElement) {
          try {
            await postElement.click();
            await this.humanDelay(4000, 7000);

            postsViewed++;

            if (Math.random() < likeProbability) {
              const liked = await this.likePost({
                element: postElement,
                mode: "feed",
              });
              if (liked) likesGiven++;
            }

            await page.goBack();
            await this.humanDelay(3000, 5000);

            await this.smoothScroll(500 + Math.random() * 400);
            await this.humanDelay(3000, 5000);

            if (Math.random() < 0.3) {
              await this.humanDelay(6000, 10000);
            }
          } catch (error) {
            console.log("⚠️ Ошибка при работе с постом в Explore:", error);

            try {
              await page.goBack();
            } catch (e) {}
          }
        } else {
          if (Math.random() < 0.5) {
            await page.reload();
            await this.humanDelay(5000, 8000);
          } else {
            await this.smoothScroll(800);
            await this.humanDelay(4000, 6000);
          }
        }
      }

      const duration = (Date.now() - startTime) / 60000;
      console.log(
        `✅ Исследование Explore завершено: ${postsViewed} постов, ${likesGiven} лайков, ${duration.toFixed(
          1
        )} минут`
      );

      return {
        postsViewed,
        likesGiven,
        duration,
      };
    } catch (error) {
      console.log("❌ Критическая ошибка исследования Explore:", error);
      const duration = (Date.now() - startTime) / 60000;
      return {
        postsViewed,
        likesGiven,
        duration,
      };
    }
  }

  async exploreStoriesStrategy(
    options: {
      maxStories?: number;
      watchFromFeed?: boolean;
    } = {}
  ): Promise<{
    storiesViewed: number;
    duration: number;
  }> {
    const { maxStories = 5, watchFromFeed = true } = options;

    console.log(`📱 Запускаю просмотр Stories из ленты`);

    const startTime = Date.now();

    try {
      const storiesViewed = await this.watchStories({
        mode: "feed",
        maxStories,
        forceProfileVisit: false,
      });

      const duration = (Date.now() - startTime) / 60000;
      console.log(`✅ Просмотр Stories завершен: ${storiesViewed} историй`);

      return {
        storiesViewed,
        duration,
      };
    } catch (error) {
      console.log("❌ Ошибка просмотра Stories:", error);
      return {
        storiesViewed: 0,
        duration: (Date.now() - startTime) / 60000,
      };
    }
  }

  private async followUser(username: string): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.goto(`https://www.instagram.com/${username}/`, {
        waitUntil: "networkidle0",
        timeout: 10000,
      });
      await this.humanDelay(2000, 3000);

      const followSelectors = [
        'button:has-text("Follow")',
        'button:has-text("Подписаться")',
        'div[role="button"]:has-text("Follow")',
        'div[role="button"]:has-text("Подписаться")',
      ];

      for (const selector of followSelectors) {
        try {
          const followButton = await page.$(selector);
          if (followButton) {
            await followButton.click();
            await this.humanDelay(2000, 3000);
            console.log(`✅ Подписался на @${username}`);
            return true;
          }
        } catch (error) {
          continue;
        }
      }

      console.log(`❌ Не удалось найти кнопку подписки для @${username}`);
      return false;
    } catch (error) {
      console.log(`❌ Ошибка подписки на @${username}:`, error);
      return false;
    }
  }

  private async reliableNavigate(
    url: string,
    timeout: number = 45000,
    maxRetries: number = 3
  ): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`🧭 Попытка ${attempt}/${maxRetries}: Навигация к ${url}`);

        await page.goto(url, {
          waitUntil: "networkidle0",
          timeout: timeout,
        });

        await this.humanDelay(3000, 5000);

        console.log(`✅ Навигация успешна (попытка ${attempt})`);
        return true;
      } catch (error) {
        console.log(`❌ Ошибка навигации (попытка ${attempt}):`);

        if (attempt < maxRetries) {
          const backoffDelay = 5000 * attempt; // Увеличивающаяся задержка
          console.log(`⏳ Повтор через ${backoffDelay / 1000} секунд...`);
          await this.humanDelay(backoffDelay, backoffDelay);
        }
      }
    }

    return false;
  }

  private async viewPostUniversal(
    mode: "target" | "feed",
    options: any
  ): Promise<InteractionResult> {
    try {
      let result: { viewed: boolean; liked: boolean; commented: boolean };

      if (mode === "target") {
        const posts = await this.getContent({
          type: "posts",
          source: "target",
          limit: 1,
          filters: { viewed: false },
        });

        if (posts.length === 0) {
          return {
            success: false,
            type: "view",
            error: "Нет доступных постов для просмотра",
          };
        }

        result = await this.viewPost({
          url: posts[0].url,
          mode: "target",
          options: {
            likeProbability: 0, // Без лайка при обычном просмотре
            commentProbability: 0,
            viewDuration: options.duration || { min: 5000, max: 10000 },
          },
        });
      } else {
        const postElement = await this.findCurrentFeedPost();
        if (!postElement) {
          return {
            success: false,
            type: "view",
            error: "Не удалось найти пост в ленте",
          };
        }

        result = await this.viewPost({
          element: postElement,
          mode: "feed",
          options: {
            likeProbability: 0,
            commentProbability: 0,
            viewDuration: options.duration || { min: 3000, max: 7000 },
          },
        });
      }

      return {
        success: result.viewed,
        type: "view",
        data: result,
      };
    } catch (error) {
      return {
        success: false,
        type: "view",
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  private async likePostUniversal(
    mode: "target" | "feed",
    options: any
  ): Promise<InteractionResult> {
    try {
      let liked = false;
      let postUrl: string | undefined;

      if (mode === "target") {
        const posts = await this.getContent({
          type: "posts",
          source: "target",
          limit: 1,
          filters: { liked: false },
        });

        if (posts.length === 0) {
          return {
            success: false,
            type: "like",
            error: "Нет постов для лайка",
          };
        }

        postUrl = posts[0].url;
        liked = await this.likePost({ url: postUrl, mode: "target" });
      } else {
        const postElement = await this.findCurrentFeedPost();
        if (!postElement) {
          return {
            success: false,
            type: "like",
            error: "Не удалось найти пост в ленте",
          };
        }

        liked = await this.likePost({ element: postElement, mode: "feed" });
      }

      if (liked && postUrl && mode === "target") {
        await this.updateInteractionHistory(postUrl, true, false);
      }

      return { success: liked, type: "like", data: { liked } };
    } catch (error) {
      return {
        success: false,
        type: "like",
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  private async commentPostUniversal(
    mode: "target" | "feed",
    options: any
  ): Promise<InteractionResult> {
    try {
      let commented = false;
      let postUrl: string | undefined;

      if (mode === "target") {
        const posts = await this.getContent({
          type: "posts",
          source: "target",
          limit: 1,
          filters: { commented: false },
        });

        if (posts.length === 0) {
          return {
            success: false,
            type: "comment",
            error: "Нет постов для комментария",
          };
        }

        postUrl = posts[0].url;
        commented = await this.commentPost({
          url: postUrl,
          mode: "target",
          comment: options.commentText,
        });
      } else {
        const postElement = await this.findCurrentFeedPost();
        if (!postElement) {
          return {
            success: false,
            type: "comment",
            error: "Не удалось найти пост в ленте",
          };
        }

        commented = await this.commentPost({
          element: postElement,
          mode: "feed",
          comment: options.commentText,
        });
      }

      if (commented && postUrl && mode === "target") {
        await this.updateInteractionHistory(postUrl, false, true);
      }

      return { success: commented, type: "comment", data: { commented } };
    } catch (error) {
      return {
        success: false,
        type: "comment",
        error: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }

  private async sharePostUniversal(
    mode: "target" | "feed",
    options: any
  ): Promise<InteractionResult> {
    return {
      success: false,
      type: "share",
      error: "Шаринг постов пока не реализован",
    };
  }

  private canInteractWithContent(
    contentType: "post" | "story" | "reel",
    action: "view" | "like" | "comment" | "share",
    mode: "target" | "feed"
  ): boolean {
    if (!this.igClient.getPage()) {
      console.log("❌ Страница не доступна");
      return false;
    }

    if (mode === "target" && !this.databaseManager.getTargetUsername()) {
      console.log("❌ Целевой пользователь не установлен");
      return false;
    }

    if (!this.checkActionFrequency(action, contentType)) {
      console.log(`❌ Слишком частые действия: ${action} для ${contentType}`);
      return false;
    }

    switch (contentType) {
      case "post":
        return this.canInteractWithPost(action, mode);
      case "story":
        return this.canInteractWithStory(action, mode);
      case "reel":
        return this.canInteractWithReel(action, mode);
      default:
        return false;
    }
  }

  private canInteractWithPost(
    action: "view" | "like" | "comment" | "share",
    mode: "target" | "feed"
  ): boolean {
    if (action === "view" && mode === "feed") {
      return true;
    }

    if (action === "share") {
      return false;
    }

    if (mode === "target") {
      const availablePosts = this.getAvailablePostsForAction(action);
      return availablePosts.length > 0;
    }

    return true;
  }

  private canInteractWithStory(
    action: "view" | "like" | "comment" | "share",
    mode: "target" | "feed"
  ): boolean {
    return action === "view";
  }

  private canInteractWithReel(
    action: "view" | "like" | "comment" | "share",
    mode: "target" | "feed"
  ): boolean {
    return action === "view" || action === "like";
  }

  private checkActionFrequency(action: string, contentType: string): boolean {
    const now = Date.now();

    const recentActions = this.databaseManager
      .getActionHistory()
      .filter(
        (record: any) =>
          record.timestamp > now - 60 * 60 * 1000 &&
          record.action === action &&
          record.contentType === contentType
      );

    const limits: Record<string, number> = {
      view_post: 50,
      like_post: 30,
      comment_post: 10,
      view_story: 20,
      view_reel: 15,
      like_reel: 10,
    };

    const limit = limits[`${action}_${contentType}`] || 10;
    return recentActions.length < limit;
  }

  private getAvailablePostsForAction(
    action: "view" | "like" | "comment" | "share"
  ): any[] {
    const allPosts = this.databaseManager.getAllPosts();

    switch (action) {
      case "view":
        return allPosts.filter(
          (post: any) =>
            !this.databaseManager
              .getSessionHistory()
              .postsViewed.includes(post.postId) &&
            this.canInteractWithPostByUrl(post.url, "target")
        );
      case "like":
        return allPosts.filter((post: any) => !post.liked);
      case "comment":
        return allPosts.filter((post: any) => !post.commented);
      case "share":
        return [];
      default:
        return [];
    }
  }

  private canInteractWithPostByUrl(
    postUrl: string,
    mode: "target" | "feed"
  ): boolean {
    const postId = this.extractPostId(postUrl);
    const post = this.databaseManager.getPost(postId);

    if (!post) return true; // Если пост не в базе, можно взаимодействовать

    const hoursSinceLastView = post.lastViewed
      ? (Date.now() - post.lastViewed.getTime()) / (1000 * 60 * 60)
      : Infinity;

    return !(post.liked && post.commented) && hoursSinceLastView > 24;
  }

  private async findAllStoryElements(
    mode: "target" | "feed"
  ): Promise<puppeteer.ElementHandle<Element>[]> {
    const page = this.igClient.getPage();
    if (!page) return [];

    const selectors =
      mode === "target"
        ? [
            "header canvas",
            'canvas[aria-label="Story"]',
            'div[role="button"] canvas',
          ]
        : [
            'div[role="button"] > canvas',
            'section[role="menu"] button',
            'a[href*="/stories/"]',
          ];

    const validElements: puppeteer.ElementHandle<Element>[] = [];

    for (const selector of selectors) {
      try {
        const elements = await page.$$(selector);
        console.log(
          `🔍 Селектор ${selector}: найдено ${elements.length} элементов`
        );

        for (const element of elements) {
          try {
            const isVisible = await element.evaluate((el: Element) => {
              const rect = el.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            });

            if (isVisible) {
              validElements.push(element);
            }
          } catch (error) {
            continue;
          }
        }

        if (validElements.length > 0) {
          console.log(
            `✅ Использую селектор: ${selector} (элементов: ${validElements.length})`
          );
          break;
        }
      } catch (error) {
        continue;
      }
    }

    console.log(`📊 Всего найдено валидных элементов: ${validElements.length}`);
    return validElements;
  }

  async watchPinnedStories(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    const targetUsername = this.databaseManager.getTargetUsername();
    if (!targetUsername) {
      console.log("❌ Целевой пользователь не установлен");
      return false;
    }

    if (this.databaseManager.arePinnedStoriesViewed(targetUsername)) {
      console.log(
        `📌 Закрепленные истории уже просмотрены для @${targetUsername}`
      );
      return true;
    }

    console.log(
      `📌 Запускаю просмотр закрепленных историй для @${targetUsername}`
    );

    try {
      await page.goto(`https://www.instagram.com/${targetUsername}/`, {
        waitUntil: "networkidle0",
        timeout: 30000,
      });
      await this.humanDelay(3000, 5000);

      const storyElement = await page.$(
        'canvas[aria-label="Story"], header canvas, div[role="button"] canvas'
      );

      if (!storyElement) {
        console.log("❌ Закрепленные истории не найдены");
        await this.databaseManager.markPinnedStoriesViewed(targetUsername, 0);
        return false;
      }

      console.log("✅ Нашел закрепленные истории, открываю...");

      await storyElement.click();

      await this.humanDelay(5000, 5000);

      const originalUrl = page.url();

      console.log("🎬 Начинаю просмотр всех закрепленных историй...");

      while (true) {
        const stillInStories = await this.checkIfStillInStories(originalUrl);

        if (!stillInStories) {
          console.log("✅ Все закрепленные истории просмотрены!");
          break;
        }

        await this.humanDelay(5000, 5000);
      }

      await this.databaseManager.markPinnedStoriesViewed(targetUsername, 1);
      await this.databaseManager.saveAllData();

      console.log(`✅ Все закрепленные истории просмотрены и сохранены`);
      return true;
    } catch (error) {
      console.log(`❌ Ошибка просмотра закрепленных историй:`, error);

      await this.databaseManager.markPinnedStoriesViewed(targetUsername, 0);
      return false;
    }
  }

  async checkForNewStories(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    const targetUsername = this.databaseManager.getTargetUsername();
    if (!targetUsername) return false;

    try {
      await page.goto(`https://www.instagram.com/${targetUsername}/`, {
        waitUntil: "networkidle0",
        timeout: 15000,
      });
      await this.humanDelay(2000, 3000);

      const hasNewStories = await page.evaluate(() => {
        const storySelectors = [
          'div[role="button"] canvas',
          "header canvas",
          'canvas[aria-label="Story"]',
          'a[href*="/stories/"]',
        ];

        for (const selector of storySelectors) {
          const elements = document.querySelectorAll(selector);
          if (elements.length > 0) {
            for (const element of elements) {
              const style = window.getComputedStyle(element);

              const hasGradient =
                style.backgroundImage.includes("gradient") ||
                style.border.includes("gradient") ||
                element.getAttribute("aria-label")?.includes("Story");

              if (hasGradient) {
                return true;
              }
            }
          }
        }
        return false;
      });

      console.log(
        `🔍 Проверка новых историй: ${
          hasNewStories ? "Есть новые!" : "Нет новых"
        }`
      );
      return hasNewStories;
    } catch (error) {
      console.log("❌ Ошибка проверки новых историй:", error);
      return false;
    }
  }

  async watchNewStoriesReliable(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    const targetUsername = this.databaseManager.getTargetUsername();
    if (!targetUsername) {
      console.log("❌ Целевой пользователь не установлен");
      return false;
    }

    console.log(
      `📱 Запускаю надежный просмотр новых историй для @${targetUsername}`
    );

    try {
      await page.goto(`https://www.instagram.com/stories/${targetUsername}/`, {
        waitUntil: "networkidle0",
        timeout: 30000,
      });

      await this.humanDelay(3000, 5000);

      const currentUrl = page.url();
      if (!currentUrl.includes("/stories/")) {
        console.log(
          "❌ Не удалось открыть истории напрямую, пробую через профиль..."
        );

        await page.goto(`https://www.instagram.com/${targetUsername}/`, {
          waitUntil: "networkidle0",
          timeout: 30000,
        });
        await this.humanDelay(2000, 3000);

        const storySelectors = [
          'div[role="button"] canvas',
          "header canvas",
          'canvas[aria-label="Story"]',
        ];

        let storyClicked = false;
        for (const selector of storySelectors) {
          try {
            const storyElement = await page.$(selector);
            if (storyElement) {
              console.log(`✅ Нашел истории с селектором: ${selector}`);
              await storyElement.click();
              await this.humanDelay(3000, 5000);
              storyClicked = true;
              break;
            }
          } catch (error) {
            continue;
          }
        }

        if (!storyClicked) {
          console.log("❌ Не удалось найти или кликнуть на истории");
          return false;
        }
      }

      console.log("✅ Истории открыты, начинаю просмотр...");

      const watched = await this.simpleWatchAllStories();

      if (watched) {
        console.log(`✅ Новые истории просмотрены успешно`);
        return true;
      } else {
        console.log("❌ Не удалось просмотреть истории");
        return false;
      }
    } catch (error) {
      console.log(`❌ Ошибка надежного просмотра историй:`, error);
      return false;
    }
  }

  private async simpleWatchAllStories(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const startTime = Date.now();
      const maxWatchTime = 120000; // Максимум 2 минуты на просмотр

      console.log("🎬 Начинаю простой просмотр историй...");

      while (Date.now() - startTime < maxWatchTime) {
        const currentUrl = page.url();

        if (!currentUrl.includes("/stories/")) {
          console.log("✅ Просмотр историй завершен (вернулись из историй)");
          return true;
        }

        await this.humanDelay(5000, 8000);

        try {
          await page.keyboard.press("ArrowRight");
          await this.humanDelay(1000, 2000);
        } catch (error) {}
      }

      console.log("⏰ Время просмотра вышло, закрываю истории...");
      await page.keyboard.press("Escape");
      await this.humanDelay(2000, 3000);

      return true;
    } catch (error) {
      console.log("❌ Ошибка простого просмотра историй:", error);
      return false;
    }
  }

  async watchStoriesIntelligent(
    options: {
      mode?: "target" | "feed";
      checkForNew?: boolean;
    } = {}
  ): Promise<boolean> {
    const { mode = "target", checkForNew = false } = options;

    if (checkForNew && !(await this.checkForNewStories())) {
      console.log("✅ Новых историй нет, пропускаю просмотр");
      return false;
    }

    console.log(`📱 Запускаю улучшенный просмотр историй (режим: ${mode})`);

    const success = await this.watchNewStoriesReliable();

    console.log(
      `✅ Улучшенный просмотр завершен: ${success ? "успешно" : "не успешно"}`
    );
    return success;
  }

  getIgClient(): IgClient {
    return this.igClient;
  }

  async watchStoriesSimple(): Promise<number> {
    const page = this.igClient.getPage();
    if (!page) return 0;

    try {
      console.log("🎬 Начинаю простой просмотр историй...");

      const startTime = Date.now();
      const startUrl = page.url();

      while (Date.now() - startTime < 120000) {
        await this.humanDelay(5000, 8000);

        const currentUrl = page.url();

        if (!currentUrl.includes("/stories/")) {
          const timeSpent = Date.now() - startTime;
          const estimatedStories = Math.max(1, Math.floor(timeSpent / 10000));

          console.log(`✅ Просмотр историй завершен автоматически`);
          console.log(`📊 Примерно просмотрено: ${estimatedStories} историй`);

          return estimatedStories;
        }
      }

      console.log("⏰ Время просмотра вышло, закрываю истории...");
      await page.keyboard.press("Escape");
      await this.humanDelay(2000, 3000);

      const timeSpent = Date.now() - startTime;
      const estimatedStories = Math.max(1, Math.floor(timeSpent / 10000));

      return estimatedStories;
    } catch (error) {
      console.log("❌ Ошибка простого просмотра:", error);
      return 0;
    }
  }

  async watchNewStoriesFromFeed(): Promise<number> {
    const page = this.igClient.getPage();
    if (!page) return 0;

    const targetUsername = this.databaseManager.getTargetUsername();
    if (!targetUsername) {
      console.log("❌ Целевой пользователь не установлен");
      return 0;
    }

    console.log(`🔍 Ищу новые истории @${targetUsername} в ленте...`);

    try {
      let storiesWatched = 0;
      const originalUrl = page.url();

      const storySelectors = [
        `a[href*="/stories/${targetUsername}/"]`,
        `div[role="button"][tabindex="0"] canvas`,
      ];

      for (const selector of storySelectors) {
        try {
          const storyElements = await page.$$(selector);
          console.log(`🔍 Найдено элементов: ${storyElements.length}`);

          for (const element of storyElements) {
            if (storiesWatched >= 2) break; // Максимум 2 истории за раз из ленты

            try {
              const isTargetStory = await element.evaluate((el, username) => {
                const href = el.getAttribute("href");
                return href?.includes(username);
              }, targetUsername);

              if (!isTargetStory) continue;

              console.log(`🎯 Нашел новую историю @${targetUsername}`);

              await element.click();
              await this.humanDelay(4000, 6000);

              const currentUrl = page.url();
              if (!currentUrl.includes("/stories/")) {
                console.log("❌ Не удалось открыть историю");
                continue;
              }

              console.log("👀 Смотрю историю из ленты...");

              await this.humanDelay(8000, 12000); // 8-12 секунд на просмотр

              if (page.url().includes("/stories/")) {
                await page.keyboard.press("Escape");
                await this.humanDelay(2000, 3000);
              }

              if (!page.url().includes("instagram.com/")) {
                await page.goto("https://www.instagram.com/", {
                  waitUntil: "networkidle0",
                  timeout: 10000,
                });
              }

              storiesWatched++;
              console.log(`✅ Просмотрена новая история из ленты`);
            } catch (error) {
              console.log("⚠️ Ошибка при просмотре истории:", error);
              continue;
            }
          }

          if (storiesWatched > 0) break;
        } catch (error) {
          console.log(`❌ Ошибка с селектором:`, error);
          continue;
        }
      }

      console.log(
        `✅ Поиск новых историй завершен. Найдено: ${storiesWatched}`
      );
      return storiesWatched;
    } catch (error) {
      console.log(`❌ Ошибка поиска новых историй:`, error);
      return 0;
    }
  }

  async watchFreshStoriesDirect(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    const targetUsername = this.databaseManager.getTargetUsername();
    if (!targetUsername) {
      console.log("❌ Целевой пользователь не установлен");
      return false;
    }

    console.log(
      `📱 Пытаюсь открыть свежие истории @${targetUsername} через прямой URL...`
    );

    try {
      const originalUrl = page.url();

      const storiesUrl = `https://www.instagram.com/stories/${targetUsername}/`;

      try {
        await page.goto(storiesUrl, {
          waitUntil: "networkidle0",
          timeout: 10000,
        });
      } catch (error) {
        console.log("⚠️ Таймаут навигации, проверяем текущий URL...");
      }

      await this.humanDelay(3000, 5000);

      const currentUrl = page.url();
      console.log(`🔗 Текущий URL после навигации: ${currentUrl}`);

      const isInStories = await page.evaluate(() => {
        return (
          window.location.href.includes("/stories/") &&
          !window.location.href.includes("/stories/highlights/") &&
          (document.querySelector("video") !== null ||
            document.querySelector('div[role="presentation"]') !== null)
        );
      });

      if (isInStories) {
        console.log("✅ Успешно вошли в свежие истории! Начинаю просмотр...");

        const watchedSuccessfully = await this.watchAllStoriesInViewer();

        if (watchedSuccessfully) {
          console.log("✅ Все свежие истории просмотрены!");
          return true;
        } else {
          console.log("❌ Не удалось полностью просмотреть истории");
          return false;
        }
      } else {
        console.log("❌ Не удалось войти в свежие истории. Возможно, их нет.");

        try {
          await page.goto(originalUrl, {
            waitUntil: "networkidle0",
            timeout: 10000,
          });
        } catch (error) {
          await page.goto("https://www.instagram.com/", {
            waitUntil: "networkidle0",
            timeout: 10000,
          });
        }
        return false;
      }
    } catch (error) {
      console.log(`❌ Ошибка при открытии свежих историй:`, error);
      return false;
    }
  }

  private async watchAllStoriesInViewer(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const startTime = Date.now();
      const maxWatchTime = 120000; // Максимум 2 минуты
      let storiesWatched = 0;

      console.log("🎬 Начинаю просмотр всех историй...");

      while (Date.now() - startTime < maxWatchTime) {
        const currentUrl = page.url();

        if (!currentUrl.includes("/stories/")) {
          console.log(
            `✅ Просмотр историй завершен. Просмотрено: ${storiesWatched} историй`
          );
          return true;
        }

        const storyTime = 5000 + Math.random() * 3000;
        await this.humanDelay(storyTime, storyTime);

        storiesWatched++;

        try {
          await page.keyboard.press("ArrowRight");
          console.log(`➡️ Переход к следующей истории... (${storiesWatched})`);
          await this.humanDelay(1000, 2000);
        } catch (error) {
          console.log(
            "⏹️ Не удалось перейти к следующей истории, возможно все просмотрены"
          );
          break;
        }
      }

      if (page.url().includes("/stories/")) {
        console.log("⏰ Время просмотра вышло, закрываю истории...");
        await page.keyboard.press("Escape");
        await this.humanDelay(2000, 3000);
      }

      console.log(`🎉 Просмотрено историй: ${storiesWatched}`);
      return storiesWatched > 0;
    } catch (error) {
      console.log("❌ Ошибка просмотра историй в просмотрщике:", error);

      try {
        await page.keyboard.press("Escape");
        await this.humanDelay(2000, 3000);
      } catch (e) {}

      return false;
    }
  }

  async checkForFreshStories(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    const targetUsername = this.databaseManager.getTargetUsername();
    if (!targetUsername) return false;

    try {
      const originalUrl = page.url();

      await page.goto(`https://www.instagram.com/stories/${targetUsername}/`, {
        waitUntil: "networkidle0",
        timeout: 10000,
      });

      await this.humanDelay(2000, 3000);

      const currentUrl = page.url();
      const hasStories =
        currentUrl.includes("/stories/") &&
        !currentUrl.includes("/stories/highlights/");

      await page.goto(originalUrl, {
        waitUntil: "networkidle0",
        timeout: 10000,
      });

      console.log(
        `🔍 Проверка свежих историй: ${hasStories ? "Есть!" : "Нет"}`
      );
      return hasStories;
    } catch (error) {
      console.log("❌ Ошибка проверки свежих историй:", error);
      return false;
    }
  }

  async watchAllStoriesReliable(
    options: {
      mode?: "target" | "feed";
      forceProfileVisit?: boolean;
    } = {}
  ): Promise<boolean> {
    const { mode = "target", forceProfileVisit = false } = options;

    const page = this.igClient.getPage();
    if (!page) return false;

    console.log(`📱 Запускаю просмотр ВСЕХ историй (режим: ${mode})`);

    try {
      if (mode === "target") {
        const targetUsername = this.databaseManager.getTargetUsername();
        if (!targetUsername) {
          console.log("❌ Целевой пользователь не установлен");
          return false;
        }

        await page.goto(
          `https://www.instagram.com/stories/${targetUsername}/`,
          {
            waitUntil: "networkidle0",
            timeout: 30000,
          }
        );
      } else {
        await page.goto("https://www.instagram.com/", {
          waitUntil: "networkidle0",
          timeout: 30000,
        });
      }

      await this.humanDelay(3000, 5000);

      const storyElement = await page.$('canvas[aria-label="Story"]');
      if (!storyElement) {
        console.log("❌ Истории не найдены");
        return false;
      }

      console.log("✅ Нашел истории, открываю...");
      await storyElement.click();

      await this.humanDelay(5000, 5000);

      const originalUrl = page.url();

      console.log("🎬 Начинаю просмотр всех историй...");

      while (true) {
        const stillInStories = await this.checkIfStillInStories(originalUrl);

        if (!stillInStories) {
          console.log("✅ Все истории просмотрены!");
          break;
        }

        await this.humanDelay(5000, 5000);
      }

      console.log(`✅ Все истории просмотрены`);
      return true;
    } catch (error) {
      console.log(`❌ Ошибка просмотра историй:`, error);
      return false;
    }
  }

  private async checkIfStillInStories(originalUrl: string): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const currentUrl = page.url();

      if (!currentUrl.includes("/stories/") && currentUrl !== originalUrl) {
        return false;
      }

      const storySelectors = [
        'div[role="presentation"]',
        'section[role="dialog"]',
        "video",
        '[aria-label="Story"]',
        '[role="progressbar"]',
      ];

      for (const selector of storySelectors) {
        const element = await page.$(selector);
        if (element) {
          return true;
        }
      }

      const targetUsername = this.databaseManager.getTargetUsername();
      if (targetUsername && currentUrl.includes(`/${targetUsername}/`)) {
        return false;
      }

      return false;
    } catch (error) {
      console.log("❌ Ошибка проверки состояния историй:", error);
      return false;
    }
  }

  async checkStoriesStatus(): Promise<{
    hasStories: boolean;
    url: string;
    reason: string;
  }> {
    const page = this.igClient.getPage();
    if (!page)
      return { hasStories: false, url: "", reason: "Страница не доступна" };

    const targetUsername = this.databaseManager.getTargetUsername();
    if (!targetUsername) {
      return {
        hasStories: false,
        url: "",
        reason: "Целевой пользователь не установлен",
      };
    }

    try {
      const currentUrl = page.url();

      if (currentUrl.includes("/stories/")) {
        return {
          hasStories: true,
          url: currentUrl,
          reason: "Уже в режиме просмотра историй",
        };
      }

      await page.goto(`https://www.instagram.com/${targetUsername}/`, {
        waitUntil: "networkidle0",
        timeout: 15000,
      });
      await this.humanDelay(2000, 3000);

      const newUrl = page.url();

      const selectors = [
        'canvas[aria-label="Story"]',
        "header canvas",
        'div[role="button"] canvas',
        'a[href*="/stories/"]',
      ];

      for (const selector of selectors) {
        const element = await page.$(selector);
        if (element) {
          return {
            hasStories: true,
            url: newUrl,
            reason: `Найден селектор: ${selector}`,
          };
        }
      }

      return {
        hasStories: false,
        url: newUrl,
        reason: "Ни один селектор не сработал",
      };
    } catch (error) {
      return {
        hasStories: false,
        url: "",
        reason: `Ошибка проверки: ${error}`,
      };
    }
  }

  async watchStoriesSmart(): Promise<number> {
    const page = this.igClient.getPage();
    if (!page) return 0;

    try {
      const originalUrl = page.url();
      let storiesWatched = 0;

      console.log("🎬 Начинаю умный просмотр историй...");

      while (true) {
        const currentUrl = page.url();
        const inStories = currentUrl.includes("/stories/");

        if (!inStories) {
          console.log(
            "✅ Просмотр историй завершен (вернулись на исходную страницу)"
          );
          break;
        }

        storiesWatched++;
        console.log(`👀 Смотрю историю ${storiesWatched}...`);

        const viewingTime = 8000 + Math.random() * 7000; // 8-15 секунд
        await this.humanDelay(viewingTime, viewingTime);

        await page.keyboard.press("ArrowRight");
        await this.humanDelay(3000, 5000);

        if (storiesWatched > 50) {
          console.log(
            "🛑 Достигнут лимит историй (защита от бесконечного цикла)"
          );
          break;
        }
      }

      const finalUrl = page.url();
      if (finalUrl.includes("/stories/")) {
        console.log("🔒 Завершаю просмотр вручную...");
        await page.keyboard.press("Escape");
        await this.humanDelay(2000, 3000);
      }

      console.log(
        `🎉 Умный просмотр завершен. Просмотрено: ${storiesWatched} историй`
      );
      return storiesWatched;
    } catch (error) {
      console.log("❌ Ошибка умного просмотра историй:", error);
      return 0;
    }
  }

  async watchStoriesSafe(
    options: {
      maxStories?: number;
      ensureReturn?: boolean;
    } = {}
  ): Promise<number> {
    const { maxStories = 20, ensureReturn = true } = options;
    const page = this.igClient.getPage();
    if (!page) return 0;

    const originalUrl = page.url();
    let storiesWatched = 0;

    try {
      console.log("🛡️ Запускаю безопасный просмотр историй...");

      while (storiesWatched < maxStories) {
        const currentUrl = page.url();

        if (!currentUrl.includes("/stories/")) {
          console.log("✅ Просмотр историй завершен");
          break;
        }

        storiesWatched++;
        console.log(`👀 Смотрю историю ${storiesWatched}...`);

        await this.humanDelay(7000, 12000);

        await page.keyboard.press("ArrowRight");
        await this.humanDelay(2000, 4000);
      }
    } catch (error) {
      console.log("⚠️ Ошибка при безопасном просмотре:", error);
    } finally {
      if (ensureReturn) {
        try {
          const finalUrl = page.url();
          if (finalUrl.includes("/stories/")) {
            console.log("🔒 Завершаю просмотр и возвращаюсь...");
            await page.keyboard.press("Escape");
            await this.humanDelay(2000, 3000);
          }

          if (
            !page.url().includes(originalUrl) &&
            !page.url().includes("instagram.com/")
          ) {
            console.log("↩️ Возвращаюсь на исходную страницу...");
            await page.goto(originalUrl, {
              waitUntil: "networkidle0",
              timeout: 10000,
            });
          }
        } catch (error) {
          console.log("⚠️ Ошибка при возврате, пробую вернуться в ленту...");
          await page.goto("https://www.instagram.com/", {
            waitUntil: "networkidle0",
            timeout: 10000,
          });
        }
      }
    }

    console.log(
      `🛡️ Безопасный просмотр завершен. Просмотрено: ${storiesWatched}`
    );
    return storiesWatched;
  }

private async likePostImproved(element?: any): Promise<boolean> {
  const page = this.igClient.getPage();
  if (!page) return false;

  try {
    console.log("❤️ Ищу кнопку лайка...");

    // ✅ УБИРАЕМ ВСЯКИЙ СКРОЛЛИНГ И ЛИШНИЕ ДЕЙСТВИЯ
    await this.humanDelay(2000, 3000);

    const likeSelectors = [
      'svg[aria-label="Like"]',
      'svg[aria-label="Нравится"]',
      'button[aria-label="Like"]',
      'button[aria-label="Нравится"]',
    ];

    let likeElement = null;

    // Просто ищем кнопку - не скроллим!
    for (const selector of likeSelectors) {
      likeElement = await page.$(selector);
      if (likeElement) {
        console.log(`✅ Найдена кнопка лайка: ${selector}`);
        break;
      }
    }

    if (!likeElement) {
      console.log("❌ Кнопка лайка не найдена");
      return false;
    }

    // ✅ ПРОСТО КЛИКАЕМ - НЕ СКРОЛЛИМ ДАЖЕ ЕСЛИ НЕ ВИДНО!
    await likeElement.click();
    await this.humanDelay(2000, 3000);

    console.log("✅ Лайк поставлен!");
    return true;

  } catch (error) {
    console.log("❌ Ошибка лайка:", error);
    return false;
  }
}

  private async commentPostImproved(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      console.log("💬 Начинаю комментирование...");

      const comment = this.getUniqueComment();
      if (!comment) {
        console.log("⚠️ Все комментарии использованы");
        return false;
      }

      console.log(`📝 Буду писать комментарий: ${comment}`);

      const commentFieldSelectors = [
        "form textarea",
        'textarea[placeholder*="комментарий"]',
        'textarea[placeholder*="comment"]',
        'div[role="textbox"]',
        'div[contenteditable="true"]',
        "section form textarea",
      ];

      let commentField = null;
      for (const selector of commentFieldSelectors) {
        commentField = await page.$(selector);
        if (commentField) {
          console.log(`✅ Найдено поле комментария: ${selector}`);
          break;
        }
      }

      if (!commentField) {
        console.log("❌ Поле комментария не найдено, пробую поиск по форме");

        const forms = await page.$$("form");
        for (const form of forms) {
          const textareas = await form.$$("textarea");
          if (textareas.length > 0) {
            commentField = textareas[0];
            break;
          }
        }
      }

      if (!commentField) {
        console.log("❌ Поле комментария не найдено после расширенного поиска");
        return false;
      }

      await commentField.click();
      await this.humanDelay(1000, 2000);

      await page.evaluate(() => {
        const activeElement = document.activeElement as HTMLTextAreaElement;
        if (activeElement && activeElement.value) {
          activeElement.value = "";
        }
      });

      await this.humanDelay(500, 1000);

      for (const char of comment) {
        await page.keyboard.type(char, { delay: this.randomDelay(50, 150) });

        if (char === " " && Math.random() < 0.3) {
          await this.humanDelay(100, 300);
        }
      }

      await this.humanDelay(1500, 2500);

      const submitSelectors = [
        'button[type="submit"]',
        "form button:not([type])",
        'div[role="button"]:has-text("Опубликовать")',
        'div[role="button"]:has-text("Post")',
        'button:has-text("Опубликовать")',
        'button:has-text("Post")',
      ];

      let submitButton = null;
      for (const selector of submitSelectors) {
        try {
          submitButton = await page.waitForSelector(selector, {
            timeout: 3000,
          });
          if (submitButton) {
            console.log(`✅ Найдена кнопка отправки: ${selector}`);
            break;
          }
        } catch (error) {
          continue;
        }
      }

      if (!submitButton) {
        console.log("❌ Кнопка отправки не найдена, пробую Enter");
        await page.keyboard.press("Enter");
      } else {
        const isDisabled = await submitButton.evaluate((el: Element) => {
          return (
            el.getAttribute("disabled") !== null ||
            el.getAttribute("aria-disabled") === "true"
          );
        });

        if (isDisabled) {
          console.log("⚠️ Кнопка отправки неактивна");
          return false;
        }

        await submitButton.click();
      }

      await this.humanDelay(2000, 3000);

      const commentSent = await this.checkIfCommentSent(comment);
      if (commentSent) {
        this.usedComments.add(comment);
        console.log("✅ Комментарий успешно отправлен!");
        return true;
      } else {
        console.log("⚠️ Комментарий не отправился");
        return false;
      }
    } catch (error) {
      console.log("❌ Ошибка комментария:", error);
      await this.igClient.takeScreenshot("comment-error");
      return false;
    }
  }

  private async watchStoriesFromElements(
    elements: puppeteer.ElementHandle<Element>[],
    maxStories: number,
    extendedViewing: boolean,
    watchAll: boolean = false
  ): Promise<number> {
    const page = this.igClient.getPage();
    if (!page) return 0;

    let totalStoriesWatched = 0;

    const maxUsers = watchAll ? elements.length : extendedViewing ? 5 : 3;

    console.log(
      `🎯 Начинаю просмотр из ${elements.length} элементов (пользователей: ${maxUsers})...`
    );

    for (
      let userIndex = 0;
      userIndex < Math.min(elements.length, maxUsers);
      userIndex++
    ) {
      if (totalStoriesWatched >= maxStories && !watchAll) {
        console.log("🎯 Достигнут лимит сторис, завершаю...");
        break;
      }

      const element = elements[userIndex];

      try {
        console.log(`🎬 Попытка ${userIndex + 1}: Открываю истории...`);

        const elementInfo = await this.getElementInfo(element);
        if (!elementInfo.isValid) {
          console.log(`⚠️ Элемент ${userIndex + 1} невалиден, пропускаю`);
          continue;
        }

        console.log(
          `✅ Элемент валиден, координаты: ${elementInfo.x}, ${elementInfo.y}`
        );

        await page.mouse.click(elementInfo.x, elementInfo.y);
        await this.humanDelay(3000, 5000);

        const storiesOpened = await this.simpleCheckIfStoriesOpen();
        if (!storiesOpened) {
          console.log(
            "❌ Сторис не открылись после клика, пробую альтернативный метод..."
          );

          const videoExists = (await page.$("video")) !== null;
          const storyViewerExists =
            (await page.$('div[role="presentation"]')) !== null;

          if (!videoExists && !storyViewerExists) {
            console.log(
              "❌ Сторис действительно не открылись, пропускаю пользователя"
            );
            continue;
          } else {
            console.log("✅ Сторис открылись (альтернативная проверка)");
          }
        } else {
          console.log("✅ Сторис успешно открылись!");
        }

        const storiesPerUser = watchAll ? 20 : extendedViewing ? 5 : 3;

        console.log(
          `👀 Буду смотреть до ${storiesPerUser} сторис этого пользователя`
        );

        const watched = await this.simpleWatchStoriesInViewer(
          storiesPerUser,
          extendedViewing
        );
        totalStoriesWatched += watched;

        console.log(
          `✅ Для пользователя ${userIndex + 1} просмотрено: ${watched} сторис`
        );

        await this.simpleCloseStories();
        await this.humanDelay(2000, 3000);
      } catch (error) {
        console.log(`❌ Ошибка с пользователем ${userIndex + 1}:`, error);

        await this.simpleCloseStories().catch(() => {});
      }
    }

    console.log(`🎉 Итог: всего просмотрено ${totalStoriesWatched} сторис`);
    return totalStoriesWatched;
  }

  private async simpleCheckIfStoriesOpen(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const checks = await Promise.all([
        page.$('div[role="presentation"]'),
        page.$('section[role="dialog"]'),
        page.$("video"),
        page.$('[role="progressbar"]'),
      ]);

      return checks.some((check) => check !== null);
    } catch (error) {
      return false;
    }
  }

  private async simpleWatchStoriesInViewer(
    maxStories: number = 3,
    extendedViewing: boolean = false
  ): Promise<number> {
    const page = this.igClient.getPage();
    if (!page) return 0;

    let storiesWatched = 0;

    try {
      storiesWatched++;
      console.log("👀 Смотрю первую сторис...");

      const firstStoryTime = extendedViewing
        ? 7000 + Math.random() * 5000 // 7-12 секунд
        : 5000 + Math.random() * 3000; // 5-8 секунд

      await this.humanDelay(firstStoryTime, firstStoryTime);

      for (let i = 1; i < maxStories; i++) {
        console.log(`🔄 Пытаюсь перейти к сторис ${i + 1}...`);

        await page.keyboard.press("ArrowRight");
        await this.humanDelay(2000, 3000);

        const isPlaying = await page.evaluate(() => {
          const video = document.querySelector("video");
          return !!(video && !video.paused && video.duration > 0);
        });

        if (isPlaying) {
          storiesWatched++;
          console.log(`👀 Смотрю сторис ${i + 1}...`);
          const storyTime = extendedViewing
            ? 5000 + Math.random() * 4000 // 5-9 секунд
            : 3000 + Math.random() * 3000; // 3-6 секунд
          await this.humanDelay(storyTime, storyTime);
        } else {
          console.log(
            "⏹️ Не удалось переключить сторис, возможно они закончились"
          );
          break;
        }
      }

      console.log(`✅ В этом просмотре просмотрено: ${storiesWatched} сторис`);
      return storiesWatched;
    } catch (error) {
      console.log("❌ Ошибка в просмотре сторис:", error);
      return storiesWatched;
    }
  }

  async scanAllReelsComprehensive(): Promise<number> {
    console.log("🎥 Запускаю сканирование ВСЕХ рилсов...");

    const page = this.igClient.getPage();
    if (!page) return 0;

    const targetUsername = this.databaseManager.getTargetUsername();
    if (!targetUsername) {
      console.log("❌ Целевой пользователь не установлен");
      return 0;
    }

    let totalReels = 0;

    try {
      await page.goto(`https://www.instagram.com/${targetUsername}/reels/`, {
        waitUntil: "networkidle0",
        timeout: 30000,
      });

      await this.humanDelay(3000, 5000);

      const seenReels = new Set<string>();
      let hasNewReels = true;

      console.log("🔄 Начинаю сканирование всех рилсов...");

      while (hasNewReels) {
        const currentReels = await this.extractAllVisibleReels();

        let newReelsFound = 0;
        for (const reel of currentReels) {
          if (!seenReels.has(reel)) {
            seenReels.add(reel);
            await this.databaseManager.addReelToDatabase(reel);
            newReelsFound++;
            totalReels++;
          }
        }

        console.log(
          `📊 Найдено рилсов на этой странице: ${newReelsFound}, всего: ${totalReels}`
        );

        if (newReelsFound === 0) {
          const isEndReached = await this.checkIfReelsScrollEndReached();
          if (isEndReached) {
            console.log("✅ Достигнут конец страницы, сканирование завершено");
            hasNewReels = false;
          } else {
            console.log("🔄 Новых рилсов не найдено, продолжаю скроллить...");
          }
        }

        await this.smoothHumanLikeScroll();

        await this.humanDelay(4000, 6000);
      }

      await this.databaseManager.saveReelsDatabase();

      console.log(
        `✅ Сканирование рилсов завершено. Всего рилсов: ${totalReels}`
      );
      return totalReels;
    } catch (error) {
      console.log("❌ Ошибка сканирования рилсов:", error);
      await this.databaseManager.saveReelsDatabase();
      return totalReels;
    }
  }

  private async extractAllVisibleReels(): Promise<string[]> {
    const page = this.igClient.getPage();
    if (!page) return [];

    try {
      const reels = await page.$$eval('a[href*="/reel/"]', (links) => {
        return links
          .map((link) => link.getAttribute("href"))
          .filter(
            (href): href is string =>
              !!href &&
              href.includes("/reel/") &&
              !href.includes("/reel/guide/") // Исключаем guides
          );
      });

      return [...new Set(reels)]; // Убираем дубликаты
    } catch (error) {
      console.log("❌ Ошибка извлечения рилсов:", error);
      return [];
    }
  }

  private async checkIfReelsScrollEndReached(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return true;

    try {
      return await page.evaluate(() => {
        const endIndicators = [
          document
            .querySelector('div[role="main"]')
            ?.textContent?.includes("Больше рилсов нет"),
          document
            .querySelector("span")
            ?.textContent?.includes("Больше рилсов нет"),
          document
            .querySelector("div")
            ?.textContent?.includes("End of results"),

          window.innerHeight + window.scrollY >=
            document.body.scrollHeight - 100,
        ];

        return endIndicators.some((indicator) => indicator === true);
      });
    } catch (error) {
      console.log("❌ Ошибка проверки конца страницы рилсов:", error);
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

  private async closeStoriesSafe(): Promise<void> {
    const page = this.igClient.getPage();
    if (!page) return;

    const closeMethods = [
      async () => {
        await page.keyboard.press("Escape");
      },
      async () => {
        await page.mouse.click(50, 50);
      },
      async () => {
        await page.keyboard.press("Backspace");
      },
      async () => {
        await page.evaluate(() => {
          const overlay = document.querySelector('div[role="presentation"]');
          if (overlay) (overlay as HTMLElement).click();
        });
      },
    ];

    for (const method of closeMethods) {
      try {
        await method();
        await this.humanDelay(1000, 2000);

        const isClosed = await page.evaluate(() => {
          return (
            document.querySelector('div[role="presentation"]') === null &&
            window.getComputedStyle(document.body).overflow !== "hidden"
          );
        });

        if (isClosed) {
          console.log("✅ Сторис успешно закрыты");
          return;
        }
      } catch (error) {
        continue;
      }
    }

    console.log("⚠️ Не удалось полностью закрыть сторис, продолжаем...");
  }

  private async simpleCloseStories(): Promise<void> {
    const page = this.igClient.getPage();
    if (!page) return;

    try {
      await page.keyboard.press("Escape");
      await this.humanDelay(1000, 2000);
      console.log("✅ Сторис закрыты");
    } catch (error) {
      console.log("⚠️ Не удалось закрыть сторис, продолжаем...");
    }
  }

  private async checkIfLiked(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await this.humanDelay(1000, 2000);

      const likedSelectors = [
        'svg[aria-label="Unlike"]',
        'svg[aria-label="Не нравится"]',
        'svg[fill="#ed4956"]',
        'svg[fill="rgb(237, 73, 86)"]',
      ];

      for (const selector of likedSelectors) {
        const element = await page.$(selector);
        if (element) {
          console.log(`✅ Лайк подтвержден: ${selector}`);
          return true;
        }
      }

      const heartSvgs = await page.$$("svg");
      for (const svg of heartSvgs) {
        try {
          const isLiked = await svg.evaluate((el: Element) => {
            const paths = el.querySelectorAll("path");
            for (const path of paths) {
              const fill = path.getAttribute("fill");
              if (
                fill &&
                (fill.includes("ed4956") ||
                  fill.includes("#f00") ||
                  fill.includes("red"))
              ) {
                return true;
              }
            }
            return false;
          });

          if (isLiked) {
            console.log("✅ Лайк подтвержден по цвету");
            return true;
          }
        } catch (error) {
          continue;
        }
      }

      return false;
    } catch (error) {
      console.log("❌ Ошибка проверки лайка:", error);
      return false;
    }
  }

  private async checkIfCommentSent(comment: string): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await this.humanDelay(2000, 3000);

      const commentField = await page.$(
        'div[role="textbox"][aria-label*="комментарий"]'
      );
      if (!commentField) {
        return true; // Поле исчезло - комментарий отправлен
      }

      const fieldContent = await commentField.evaluate(
        (el: Element) => el.textContent
      );
      if (!fieldContent || fieldContent.trim() === "") {
        return true; // Поле очистилось - комментарий отправлен
      }

      const commentElements = await page.$$('[dir="auto"]'); // Обычно комментарии в таких элементах
      for (const element of commentElements) {
        const text = await element.evaluate((el: Element) => el.textContent);
        if (text && text.includes(comment)) {
          return true;
        }
      }

      return false;
    } catch (error) {
      console.log("❌ Ошибка проверки комментария:", error);
      return false;
    }
  }

  private getUniqueComment(): string | null {
    const availableComments = this.tattooComments.filter(
      (comment) => !this.usedComments.has(comment)
    );

    if (availableComments.length === 0) {
      this.usedComments.clear();
      return this.tattooComments[
        Math.floor(Math.random() * this.tattooComments.length)
      ];
    }

    return availableComments[
      Math.floor(Math.random() * availableComments.length)
    ];
  }

  async clickSvgLike(
    svgElement: puppeteer.ElementHandle<Element>
  ): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      console.log("🎯 Ищу кликабельный элемент для лайка...");

      console.log("🔍 Метод 1: Ищу родительскую кнопку...");
      const parentButton = await page.evaluateHandle((svg: Element) => {
        let parent = svg.parentElement;
        let depth = 0;
        while (parent && depth < 10) {
          const tagName = parent.tagName.toLowerCase();
          const role = parent.getAttribute("role");
          const tabIndex = parent.getAttribute("tabindex");

          if (
            tagName === "button" ||
            role === "button" ||
            tabIndex === "0" ||
            parent.hasAttribute("onclick")
          ) {
            return parent;
          }
          parent = parent.parentElement;
          depth++;
        }
        return null;
      }, svgElement);

      if (parentButton.asElement()) {
        const buttonElement =
          parentButton.asElement() as puppeteer.ElementHandle<HTMLElement>;
        if (buttonElement) {
          console.log("✅ Найдена родительская кнопка, пробую клик...");

          const clickAttempts = [
            async () => {
              console.log("🖱️ Попытка 1: Обычный клик");
              await buttonElement.click();
            },
            async () => {
              console.log("🖱️ Попытка 2: Клик с задержкой");
              await buttonElement.click({ delay: 100 });
            },
            async () => {
              console.log("🖱️ Попытка 3: JavaScript клик");
              await buttonElement.evaluate((el: HTMLElement) => el.click());
            },
            async () => {
              console.log("🖱️ Попытка 4: Клик по координатам");
              const box = await buttonElement.boundingBox();
              if (box) {
                await page.mouse.click(
                  box.x + box.width / 2,
                  box.y + box.height / 2
                );
              }
            },
          ];

          for (const attempt of clickAttempts) {
            try {
              await attempt();
              await this.humanDelay(1000, 1500);

              if (await this.checkIfLiked()) {
                console.log(
                  "🎉 Лайк успешно поставлен через родительскую кнопку!"
                );
                return true;
              } else {
                console.log(
                  "⚠️ Лайк не подтвердился, пробую следующий метод..."
                );
              }
            } catch (error) {
              console.log(`❌ Ошибка клика: ${error}`);
            }
          }
        }
      }

      console.log("🔍 Метод 2: Прямой клик по SVG...");
      const svgClickAttempts = [
        async () => {
          console.log("🖱️ Попытка 1: Обычный клик по SVG");
          await (svgElement as puppeteer.ElementHandle<HTMLElement>).click();
        },
        async () => {
          console.log("🖱️ Попытка 2: Клик по SVG с задержкой");
          await (svgElement as puppeteer.ElementHandle<HTMLElement>).click({
            delay: 100,
          });
        },
        async () => {
          console.log("🖱️ Попытка 3: JavaScript клик по SVG");
          await svgElement.evaluate((el: Element) => {
            const event = new MouseEvent("click", {
              view: window,
              bubbles: true,
              cancelable: true,
              clientX: 0,
              clientY: 0,
            });
            el.dispatchEvent(event);
          });
        },
        async () => {
          console.log("🖱️ Попытка 4: JavaScript click() метод");
          await svgElement.evaluate((el: Element) => {
            if ("click" in el && typeof (el as any).click === "function") {
              (el as any).click();
            }
          });
        },
        async () => {
          console.log("🖱️ Попытка 5: Клик по координатам SVG");
          const box = await svgElement.boundingBox();
          if (box) {
            await page.mouse.click(
              box.x + box.width / 2,
              box.y + box.height / 2
            );
          }
        },
        async () => {
          console.log("🖱️ Попытка 6: Двойной клик по координатам");
          const box = await svgElement.boundingBox();
          if (box) {
            await page.mouse.click(
              box.x + box.width / 2,
              box.y + box.height / 2
            );
            await this.humanDelay(200, 400);
            await page.mouse.click(
              box.x + box.width / 2,
              box.y + box.height / 2
            );
          }
        },
      ];

      for (const attempt of svgClickAttempts) {
        try {
          await attempt();
          await this.humanDelay(1000, 1500);

          if (await this.checkIfLiked()) {
            console.log("🎉 Лайк успешно поставлен через прямой клик SVG!");
            return true;
          } else {
            console.log("⚠️ Лайк не подтвердился, пробую следующий метод...");
          }
        } catch (error) {
          console.log(`❌ Ошибка клика SVG: ${error}`);
        }
      }

      console.log("❌ Все методы клика не сработали");
      return false;
    } catch (error) {
      console.log("❌ Критическая ошибка в clickSvgLike:", error);
      return false;
    }
  }

  private async getElementInfo(
    element: puppeteer.ElementHandle<Element>
  ): Promise<{
    isValid: boolean;
    isClickable: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
  }> {
    const page = this.igClient.getPage();
    if (!page)
      return {
        isValid: false,
        isClickable: false,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
      };

    try {
      return await element.evaluate((el: Element) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);

        const isValid =
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility === "visible" &&
          style.display !== "none" &&
          style.opacity !== "0";

        const isClickable = isValid && style.pointerEvents !== "none";

        return {
          isValid,
          isClickable,
          x: rect.x + rect.width / 2,
          y: rect.y + rect.height / 2,
          width: rect.width,
          height: rect.height,
        };
      });
    } catch (error) {
      return {
        isValid: false,
        isClickable: false,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
      };
    }
  }

  private extractPostId(postUrl: string): string {
    const match = postUrl.match(/\/p\/([^\/]+)/);
    return match ? match[1] : postUrl;
  }

  async interactWithRandomPosts(percentage: number): Promise<{
    viewed: number;
    liked: number;
    commented: number;
  }> {
    const posts = this.databaseManager.getRandomUnviewedPosts(percentage);

    if (posts.length === 0) {
      return { viewed: 0, liked: 0, commented: 0 };
    }

    console.log(
      `📸 Начинаю взаимодействие с ${posts.length} случайными постами`
    );

    let viewed = 0;
    let liked = 0;
    let commented = 0;

    for (const post of posts) {
      try {
        const viewResult = await this.viewPost({
          url: post.url,
          mode: "target",
          options: {
            likeProbability: 0, // Отключаем автоматические лайки
            commentProbability: 0, // Отключаем автоматические комментарии
            viewDuration: { min: 3000, max: 7000 },
          },
        });

        if (viewResult.viewed) {
          viewed++;
          this.databaseManager.markPostViewedInCurrentSession(post.postId);
          await this.databaseManager.markPostAsViewed(post.postId);

          if (Math.random() < 0.7) {
            const likeSuccess = await this.likePost({
              url: post.url,
              mode: "target",
            });

            if (likeSuccess) {
              liked++;
              await this.databaseManager.markPostAsLiked(post.postId);
            }
          }

          if (Math.random() < 0.1) {
            const commentSuccess = await this.commentPost({
              url: post.url,
              mode: "target",
            });

            if (commentSuccess) {
              commented++;
              await this.databaseManager.markPostAsCommented(post.postId);
            }
          }
        }

        await this.humanDelay(2000, 4000);
      } catch (error) {
        console.log(`❌ Ошибка взаимодействия с постом ${post.postId}:`, error);
        continue;
      }
    }

    console.log(
      `✅ Взаимодействие с постами завершено: ${viewed} просмотрено, ${liked} лайков, ${commented} комментариев`
    );
    return { viewed, liked, commented };
  }

async smartInteractWithPosts(percentage: number): Promise<{
  viewed: number;
  liked: number;
  commented: number;
  skipped: number;
}> {
  const posts = this.databaseManager.getPostsForInteraction(percentage);

  if (posts.length === 0) {
    return { viewed: 0, liked: 0, commented: 0, skipped: 0 };
  }

  console.log(`📸 Умное взаимодействие с ${posts.length} постами`);

  let viewed = 0;
  let liked = 0;
  let commented = 0;
  let skipped = 0;

  for (const post of posts) {
    try {
      const needsLike = !post.liked;
      const needsComment = !post.commented;

      if (!needsLike && !needsComment) {
        console.log(`⏭️ Пост ${post.postId} уже полностью обработан, пропускаю`);
        skipped++;
        continue;
      }

      // Уменьшаем задержки просмотра
      const viewResult = await this.viewPost({
        url: post.url,
        mode: "target",
        options: {
          likeProbability: 0, // Отключаем автоматические лайки
          commentProbability: 0, // Отключаем автоматические комментарии
          viewDuration: { min: 2000, max: 5000 }, // Уменьшаем время просмотра
        },
      });

      if (viewResult.viewed) {
        viewed++;
        await this.databaseManager.markPostAsViewed(post.postId);

        const interaction: { liked?: boolean; commented?: boolean } = {};

        // Лайк с улучшенной проверкой
        if (needsLike && Math.random() < 0.7) {
          const likeSuccess = await this.likePostImproved(); // Используем улучшенный метод
          if (likeSuccess) {
            liked++;
            interaction.liked = true;
            console.log(`❤️ Поставлен лайк на пост: ${post.postId}`);
          }
        }

        // Комментарий
        if (needsComment && Math.random() < 0.1 && !interaction.liked) {
          const commentSuccess = await this.commentPost({
            url: post.url,
            mode: "target",
          });

          if (commentSuccess) {
            commented++;
            interaction.commented = true;
            console.log(`💬 Оставлен комментарий на пост: ${post.postId}`);
          }
        }

        if (interaction.liked || interaction.commented) {
          await this.databaseManager.updatePostInteraction(post.postId, interaction);
        }
      }

      // Уменьшаем задержку между постами
      await this.humanDelay(1000, 2000);

    } catch (error) {
      console.log(`❌ Ошибка взаимодействия с постом ${post.postId}:`, error);
      skipped++;
      continue;
    }
  }

  console.log(`✅ Умное взаимодействие с постами завершено: ${viewed} просмотрено, ${liked} лайков, ${commented} комментариев, ${skipped} пропущено`);
  return { viewed, liked, commented, skipped };
}

  async smartInteractWithReels(percentage: number): Promise<{
    viewed: number;
    liked: number;
    skipped: number;
  }> {
    const reels = this.databaseManager.getReelsForInteraction(percentage);

    if (reels.length === 0) {
      return { viewed: 0, liked: 0, skipped: 0 };
    }

    console.log(`🎥 Умное взаимодействие с ${reels.length} рилсами`);

    let viewed = 0;
    let liked = 0;
    let skipped = 0;

    for (const reel of reels) {
      try {
        const needsLike = !reel.liked;

        if (!needsLike) {
          console.log(`⏭️ Рилс ${reel.reelId} уже лайкнут, пропускаю`);
          skipped++;
          continue;
        }

        const viewResult = await this.viewReel({
          url: reel.url,
          options: {
            likeProbability: 0, // Отключаем автоматические лайки
            viewDuration: { min: 10000, max: 15000 },
          },
        });

        if (viewResult.viewed) {
          viewed++;
          await this.databaseManager.markReelAsViewed(reel.reelId);

          const interaction: { liked?: boolean; commented?: boolean } = {};

          if (needsLike && Math.random() < 0.7) {
            const likeSuccess = await this.likePost({
              url: reel.url,
              mode: "target",
            });

            if (likeSuccess) {
              liked++;
              interaction.liked = true;
              console.log(`❤️ Поставлен лайк на рилс: ${reel.reelId}`);
            }
          }

          if (interaction.liked) {
            await this.databaseManager.updateReelInteraction(
              reel.reelId,
              interaction
            );
          }
        }

        await this.humanDelay(3000, 5000);
      } catch (error) {
        console.log(`❌ Ошибка взаимодействия с рилсом ${reel.reelId}:`, error);
        continue;
      }
    }

    console.log(
      `✅ Умное взаимодействие с рилсами завершено: ${viewed} просмотрено, ${liked} лайков, ${skipped} пропущено`
    );
    return { viewed, liked, skipped };
  }

  async interactWithRandomReels(percentage: number): Promise<{
    viewed: number;
    liked: number;
  }> {
    const reels = this.databaseManager.getRandomUnviewedReels(percentage);

    if (reels.length === 0) {
      return { viewed: 0, liked: 0 };
    }

    console.log(
      `🎥 Начинаю взаимодействие с ${reels.length} случайными рилсами`
    );

    let viewed = 0;
    let liked = 0;

    for (const reel of reels) {
      try {
        const viewResult = await this.viewReel({
          url: reel.url,
          options: {
            likeProbability: 0, // Отключаем автоматические лайки
            viewDuration: { min: 10000, max: 15000 }, // Рилы смотрим дольше
          },
        });

        if (viewResult.viewed) {
          viewed++;
          this.databaseManager.markReelViewedInCurrentSession(reel.reelId);
          await this.databaseManager.markReelAsViewed(reel.reelId);

          if (Math.random() < 0.7) {
            const likeSuccess = await this.likePost({
              url: reel.url,
              mode: "target",
            });

            if (likeSuccess) {
              liked++;
              await this.databaseManager.markReelAsLiked(reel.reelId);
            }
          }
        }

        await this.humanDelay(3000, 5000);
      } catch (error) {
        console.log(`❌ Ошибка взаимодействия с рилсом ${reel.reelId}:`, error);
        continue;
      }
    }

    console.log(
      `✅ Взаимодействие с рилсами завершено: ${viewed} просмотрено, ${liked} лайков`
    );
    return { viewed, liked };
  }

  async viewReel(context: {
    url: string;
    options?: {
      likeProbability?: number;
      viewDuration?: { min: number; max: number };
    };
  }): Promise<{ viewed: boolean; liked: boolean }> {
    const page = this.igClient.getPage();
    if (!page) return { viewed: false, liked: false };

    const { url, options = {} } = context;
    const { likeProbability = 0, viewDuration = { min: 10000, max: 15000 } } =
      options;

    try {
      await page.goto(`https://www.instagram.com${url}`, {
        waitUntil: "networkidle0",
        timeout: 15000,
      });

      await this.humanDelay(2000, 3000);

      const viewTime =
        viewDuration.min +
        Math.random() * (viewDuration.max - viewDuration.min);
      await this.humanDelay(viewTime, viewTime);

      let liked = false;

      if (Math.random() < likeProbability) {
        liked = await this.likePost({ url, mode: "target" });
      }

      return { viewed: true, liked };
    } catch (error) {
      console.log(`❌ Ошибка просмотра рилса:`, error);
      return { viewed: false, liked: false };
    }
  }

  private async findPostsWithMultipleStrategies(
    limit: number
  ): Promise<string[]> {
    const page = this.igClient.getPage();
    if (!page) return [];

    const strategies = [
      async () => {
        return await page.$$eval(
          'a[href*="/p/"]',
          (links, limit) => {
            return links
              .slice(0, limit)
              .map((link) => link.getAttribute("href"))
              .filter((href): href is string => !!href && href.includes("/p/"));
          },
          limit
        );
      },

      async () => {
        return await page.$$eval(
          "article a",
          (links, limit) => {
            return links
              .slice(0, limit)
              .map((link) => link.getAttribute("href"))
              .filter((href): href is string => !!href && href.includes("/p/"));
          },
          limit
        );
      },

      async () => {
        return await page.$$eval(
          "a",
          (links, limit) => {
            return links
              .map((link) => link.getAttribute("href"))
              .filter(
                (href): href is string =>
                  !!href && href.includes("/p/") && !href.includes("/p/guide/")
              )
              .slice(0, limit);
          },
          limit
        );
      },
    ];

    for (const strategy of strategies) {
      try {
        const posts = await strategy();
        if (posts.length > 0) {
          console.log(`✅ Стратегия найдена, постов: ${posts.length}`);

          return [...new Set(posts)];
        }
      } catch (error) {
        console.log("⚠️ Стратегия не сработала:", error);
        continue;
      }
    }

    return [];
  }

  async getRecentPostsImproved(limit: number = 12): Promise<string[]> {
    const page = this.igClient.getPage();
    if (!page) return [];

    try {
      console.log("🔄 Ждем загрузки профиля...");

      await page
        .waitForSelector('main, article, [role="main"]', {
          timeout: 15000,
        })
        .catch(() => {
          console.log("⚠️ Основной контент не загрузился, продолжаем...");
        });

      const postSelectors = [
        'article a[href*="/p/"]',
        'main a[href*="/p/"]',
        'a[href*="/p/"]',
        'div[role="button"] a[href*="/p/"]',
        'section a[href*="/p/"]',
      ];

      let postLinks: string[] = [];

      for (const selector of postSelectors) {
        try {
          console.log(`🔍 Ищем посты с селектором: ${selector}`);

          await page.waitForSelector(selector, { timeout: 5000 });

          const links = await page.$$eval(
            selector,
            (links, limit) => {
              return links
                .slice(0, limit)
                .map((link) => link.getAttribute("href"))
                .filter(
                  (href): href is string => !!href && href.includes("/p/")
                );
            },
            limit
          );

          if (links.length > 0) {
            console.log(
              `✅ Найдено постов с селектором ${selector}: ${links.length}`
            );
            postLinks = links;
            break;
          }
        } catch (error) {
          console.log(`❌ Селектор ${selector} не сработал:`, error);
          continue;
        }
      }

      if (postLinks.length === 0) {
        console.log("🔄 Посты не найдены, пробуем скроллить...");
        await page.evaluate(() => window.scrollBy(0, 800));
        await this.humanDelay(2000, 3000);

        try {
          postLinks = await page.$$eval(
            'a[href*="/p/"]',
            (links, limit) => {
              return links
                .slice(0, limit)
                .map((link) => link.getAttribute("href"))
                .filter(
                  (href): href is string => !!href && href.includes("/p/")
                );
            },
            limit
          );
        } catch (error) {
          console.log("❌ Посты не найдены даже после скролла");
        }
      }

      const uniqueLinks = [...new Set(postLinks)];
      console.log(`📸 Всего найдено уникальных постов: ${uniqueLinks.length}`);

      return uniqueLinks;
    } catch (error) {
      console.log("❌ Критическая ошибка получения постов:", error);
      await this.igClient.takeScreenshot("posts-error");
      return [];
    }
  }

  private async updateInteractionHistory(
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

    await this.databaseManager.saveInteractionHistory();
  }

  async dailySmartInteraction(
    options: {
      postsPercentage?: number;
      reelsPercentage?: number;
      prioritizeNewContent?: boolean;
    } = {}
  ): Promise<{
    posts: { viewed: number; liked: number; commented: number };
    reels: { viewed: number; liked: number };
    dailyProgress: number;
    monthlyStats: any;
    overallProgress: any;
  }> {
    const {
      postsPercentage = 15,
      reelsPercentage = 15,
      prioritizeNewContent = true,
    } = options;

    console.log("📅 ЗАПУСК ЕЖЕДНЕВНОГО ВЗАИМОДЕЙСТВИЯ");
    console.log(
      `🎯 Цели: ${postsPercentage}% постов, ${reelsPercentage}% рилсов`
    );

    const dailyPosts =
      this.databaseManager.getPostsForDailyInteraction(postsPercentage);
    const dailyReels =
      this.databaseManager.getReelsForDailyInteraction(reelsPercentage);

    console.log(
      `📊 На день: ${dailyPosts.length} постов, ${dailyReels.length} рилсов`
    );

    let postsViewed = 0;
    let postsLiked = 0;
    let postsCommented = 0;
    let reelsViewed = 0;
    let reelsLiked = 0;

    console.log("📸 Начинаю взаимодействие с постами...");
    for (const post of dailyPosts) {
      try {
        const result = await this.viewPost({
          url: post.url,
          mode: "target" as const,
          options: {
            likeProbability: 0.7, // 70% на лайк
            commentProbability: 0.1, // 10% на комментарий
            viewDuration: { min: 3000, max: 8000 },
          },
        });

        if (result.viewed) {
          postsViewed++;
          await this.databaseManager.markPostAsViewed(post.postId);

          if (result.liked) {
            postsLiked++;
            await this.databaseManager.markPostAsLiked(post.postId);
          }

          if (result.commented) {
            postsCommented++;
            await this.databaseManager.markPostAsCommented(post.postId);
          }
        }

        await this.humanDelay(2000, 4000);
      } catch (error) {
        console.log(`❌ Ошибка с постом ${post.postId}:`, error);
        continue;
      }
    }

    console.log("🎥 Начинаю взаимодействие с рилсами...");
    for (const reel of dailyReels) {
      try {
        const result = await this.viewReel({
          url: reel.url,
          options: {
            likeProbability: 0.6, // 60% на лайк рилса
            viewDuration: { min: 10000, max: 15000 },
          },
        });

        if (result.viewed) {
          reelsViewed++;
          await this.databaseManager.markReelAsViewed(reel.reelId);

          if (result.liked) {
            reelsLiked++;
            await this.databaseManager.markReelAsLiked(reel.reelId);
          }
        }

        await this.humanDelay(3000, 5000);
      } catch (error) {
        console.log(`❌ Ошибка с рилсом ${reel.reelId}:`, error);
        continue;
      }
    }

    const totalPosts = this.databaseManager.getAllPosts().length;
    const totalReels = this.databaseManager.getAllReels().length;

    const postsProgress = totalPosts > 0 ? (postsViewed / totalPosts) * 100 : 0;
    const reelsProgress = totalReels > 0 ? (reelsViewed / totalReels) * 100 : 0;
    const dailyProgress = (postsProgress + reelsProgress) / 2;

    const monthlyStats = this.getMonthlyProgress();
    await this.databaseManager.recordDailyProgress({
      posts: {
        viewed: postsViewed,
        liked: postsLiked,
        commented: postsCommented,
        total: totalPosts,
      },
      reels: {
        viewed: reelsViewed,
        liked: reelsLiked,
        total: totalReels,
      },
      dailyPercentage: dailyProgress,
      monthlyProgress: monthlyStats.overallCompletion,
    });

    const overallProgress = this.databaseManager.getOverallProgress();

    const result = {
      posts: {
        viewed: postsViewed,
        liked: postsLiked,
        commented: postsCommented,
      },
      reels: { viewed: reelsViewed, liked: reelsLiked },
      dailyProgress,
      monthlyStats,
      overallProgress,
    };

    console.log(`✅ ЕЖЕДНЕВНОЕ ВЗАИМОДЕЙСТВИЕ ЗАВЕРШЕНО`);

    return result;
  }

  getProgressVisualization(progress: any): string {
    const { monthlyStats, overallProgress } = progress;

    const postsBar = this.createProgressBar(monthlyStats.postsCompletion, 20);
    const reelsBar = this.createProgressBar(monthlyStats.reelsCompletion, 20);
    const overallBar = this.createProgressBar(
      monthlyStats.overallCompletion,
      20
    );

    return `
📊 ПРОЙДЕННЫЙ МАРШРУТ:

🎯 ТЕКУЩИЙ ПРОГРЕСС МЕСЯЦА:
${postsBar} Посты: ${monthlyStats.postsCompletion.toFixed(1)}%
${reelsBar} Рилы: ${monthlyStats.reelsCompletion.toFixed(1)}%
${overallBar} Общий: ${monthlyStats.overallCompletion.toFixed(1)}%

📈 ИСТОРИЧЕСКАЯ СТАТИСТИКА:
├─ 📅 Всего дней работы: ${overallProgress.totalDays}
├─ 🏆 Лучший день: ${
      overallProgress.bestDay
        ? `${overallProgress.bestDay.progress.toFixed(1)}% (${
            overallProgress.bestDay.date
          })`
        : "Нет данных"
    }
├─ 📊 Средний прогресс/день: ${overallProgress.averageDailyProgress.toFixed(1)}%

🎉 ВСЕГО ВЫПОЛНЕНО:
├─ 📸 Постов просмотрено: ${overallProgress.totalPostsViewed}
├─ ❤️ Постов лайкнуто: ${overallProgress.totalPostsLiked}
├─ 💬 Постов прокомментировано: ${overallProgress.totalPostsCommented}
├─ 🎥 Рилов просмотрено: ${overallProgress.totalReelsViewed}
└─ ❤️ Рилов лайкнуто: ${overallProgress.totalReelsLiked}

⏱️ ОСТАВШЕЕСЯ ВРЕМЯ: ~${monthlyStats.estimatedDaysRemaining} дней
  `.trim();
  }

  private createProgressBar(percentage: number, length: number = 20): string {
    const filled = Math.round((percentage / 100) * length);
    const empty = length - filled;
    const bar = "█".repeat(filled) + "░".repeat(empty);
    return `[${bar}]`;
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
    const allPosts = this.databaseManager.getAllPosts();
    const allReels = this.databaseManager.getAllReels();

    const processedPosts = allPosts.filter(
      (post: any) => post.liked && post.commented
    ).length;
    const processedReels = allReels.filter((reel: any) => reel.liked).length;

    const postsCompletion =
      allPosts.length > 0 ? (processedPosts / allPosts.length) * 100 : 0;
    const reelsCompletion =
      allReels.length > 0 ? (processedReels / allReels.length) * 100 : 0;
    const overallCompletion = (postsCompletion + reelsCompletion) / 2;

    const remainingPostsWork = (100 - postsCompletion) / 15;
    const remainingReelsWork = (100 - reelsCompletion) / 15;
    const estimatedDaysRemaining = Math.ceil(
      Math.max(remainingPostsWork, remainingReelsWork)
    );

    return {
      totalPosts: allPosts.length,
      totalReels: allReels.length,
      processedPosts,
      processedReels,
      postsCompletion: Math.round(postsCompletion * 10) / 10,
      reelsCompletion: Math.round(reelsCompletion * 10) / 10,
      overallCompletion: Math.round(overallCompletion * 10) / 10,
      estimatedDaysRemaining,
    };
  }

  humanDelay(min: number, max: number): Promise<void> {
    const delay = min + Math.random() * (max - min);
    return new Promise((resolve) => setTimeout(resolve, delay));
  }

  private randomDelay(min: number, max: number): number {
    return min + Math.random() * (max - min);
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
}
