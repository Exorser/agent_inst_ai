import { IgClient } from "../client/IG-bot/IgClient";
import * as puppeteer from "puppeteer";

export class NavigationManager {
  constructor(private igClient: IgClient) {}

  async navigateTo(options: {
    destination: "profile" | "feed" | "stories" | "reels" | "explore" | "post";
    target?: string;
    content?: any;
    waitForLoad?: boolean;
  }): Promise<boolean> {
    const { destination, target, content, waitForLoad = true } = options;
    const page = this.igClient.getPage();
    if (!page) return false;

    let url: string;

    try {
      switch (destination) {
        case "profile":
          if (!target) throw new Error("Target username required");
          url = `https://www.instagram.com/${target}/`;
          break;
        case "feed":
          url = "https://www.instagram.com/";
          break;
        case "stories":
          if (!target) throw new Error("Target username required");
          url = `https://www.instagram.com/stories/${target}/`;
          break;
        case "reels":
          console.log("🧭 Навигация к: https://www.instagram.com/reels/");
          await page.goto("https://www.instagram.com/reels/", {
            waitUntil: waitForLoad ? "networkidle0" : "domcontentloaded",
            timeout: 30000,
          });
          break;
        case "post":
          if (!content?.url) throw new Error("Post URL required");
          url = `https://www.instagram.com${content.url}`;
          break;
        default:
          throw new Error(`Unknown destination: ${destination}`);
      }

      await this.humanDelay(2000, 3000);
      console.log(`✅ Успешная навигация к: ${destination}`);
      return true;
    } catch (error) {
      console.log(`❌ Ошибка навигации к ${destination}:`, error);
      return false;
    }
  }

  async smoothScroll(distance: number): Promise<void> {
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

  async humanLikeScroll(): Promise<void> {
    const scrollCount = 1 + Math.floor(Math.random() * 3);

    for (let i = 0; i < scrollCount; i++) {
      const scrollDistance = 600 + Math.random() * 800;
      await this.smoothScroll(scrollDistance);

      if (i < scrollCount - 1 && Math.random() < 0.7) {
        await this.humanDelay(1000, 3000);
      }
    }
  }

  async waitForPageLoad(timeout: number = 30000): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.waitForNavigation({
        waitUntil: "networkidle0",
        timeout,
      });
      return true;
    } catch (error) {
      console.log("❌ Ошибка ожидания загрузки страницы:", error);
      return false;
    }
  }

  async checkIfPageLoaded(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      return await page.evaluate(() => {
        return document.readyState === "complete";
      });
    } catch (error) {
      return false;
    }
  }

  humanDelay(min: number, max: number): Promise<void> {
    const delay = min + Math.random() * (max - min);
    return new Promise((resolve) => setTimeout(resolve, delay));
  }

  randomDelay(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async goBack(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.goBack();
      await this.humanDelay(1000, 2000);
      return true;
    } catch (error) {
      console.log("❌ Ошибка возврата назад:", error);
      return false;
    }
  }

  async reloadPage(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.reload();
      await this.waitForPageLoad();
      return true;
    } catch (error) {
      console.log("❌ Ошибка перезагрузки страницы:", error);
      return false;
    }
  }

  getCurrentUrl(): string | null {
    const page = this.igClient.getPage();
    if (!page) return null;

    return page.url();
  }

  async waitForSelector(
    selector: string,
    timeout: number = 10000
  ): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.waitForSelector(selector, { timeout });
      return true;
    } catch (error) {
      console.log(`❌ Селектор не найден: ${selector}`);
      return false;
    }
  }

  async waitForXPath(xpath: string, timeout: number = 10000): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.waitForSelector(`xpath/${xpath}`, { timeout });
      return true;
    } catch (error) {
      console.log(`❌ XPath не найден: ${xpath}`);
      return false;
    }
  }

  async clickElement(selector: string): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.click(selector);
      await this.humanDelay(500, 1500);
      return true;
    } catch (error) {
      console.log(`❌ Ошибка клика по селектору: ${selector}`, error);
      return false;
    }
  }

  async typeText(selector: string, text: string): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.click(selector); // Фокусируемся на поле
      await this.humanDelay(500, 1000);

      await page.evaluate((selector) => {
        const element = document.querySelector(selector) as HTMLInputElement;
        if (element) element.value = "";
      }, selector);

      for (const char of text) {
        await page.keyboard.type(char, { delay: this.randomDelay(50, 150) });
      }

      await this.humanDelay(500, 1000);
      return true;
    } catch (error) {
      console.log(`❌ Ошибка ввода текста в селектор: ${selector}`, error);
      return false;
    }
  }

  async isElementVisible(selector: string): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      return await page.evaluate((selector) => {
        const element = document.querySelector(selector);
        if (!element) return false;

        const style = window.getComputedStyle(element);
        const isVisible =
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          style.opacity !== "0";

        const rect = element.getBoundingClientRect();
        const inViewport =
          rect.top >= 0 &&
          rect.left >= 0 &&
          rect.bottom <= window.innerHeight &&
          rect.right <= window.innerWidth;

        return isVisible && inViewport;
      }, selector);
    } catch (error) {
      return false;
    }
  }

  async getElementCount(selector: string): Promise<number> {
    const page = this.igClient.getPage();
    if (!page) return 0;

    try {
      return await page.$$eval(selector, (elements) => elements.length);
    } catch (error) {
      return 0;
    }
  }

  async getCookies(): Promise<any[]> {
    const page = this.igClient.getPage();
    if (!page) return [];

    try {
      return await page.cookies();
    } catch (error) {
      console.log("❌ Ошибка получения куки:", error);
      return [];
    }
  }

  async setCookies(cookies: any[]): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.setCookie(...cookies);
      return true;
    } catch (error) {
      console.log("❌ Ошибка установки куки:", error);
      return false;
    }
  }

  async clearCookies(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const cookies = await page.cookies();
      await page.deleteCookie(...cookies);
      return true;
    } catch (error) {
      console.log("❌ Ошибка очистки куки:", error);
      return false;
    }
  }

  async takeScreenshot(name?: string): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const screenshotName = name
        ? `screenshot-${name}-${Date.now()}.png`
        : `screenshot-${Date.now()}.png`;
      await page.screenshot({ path: screenshotName, fullPage: true });
      console.log(`📸 Скриншот сохранен: ${screenshotName}`);
      return true;
    } catch (error) {
      console.log("❌ Ошибка создания скриншота:", error);
      return false;
    }
  }

  async takeElementScreenshot(
    selector: string,
    name?: string
  ): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const element = await page.$(selector);
      if (!element) {
        console.log(`❌ Элемент не найден: ${selector}`);
        return false;
      }

      const screenshotName = name
        ? `element-${name}-${Date.now()}.png`
        : `element-${Date.now()}.png`;
      await element.screenshot({ path: screenshotName });
      console.log(`📸 Скриншот элемента сохранен: ${screenshotName}`);
      return true;
    } catch (error) {
      console.log(`❌ Ошибка создания скриншота элемента: ${selector}`, error);
      return false;
    }
  }

  async switchToMainFrame(): Promise<void> {
    const page = this.igClient.getPage();
    if (!page) return;

    try {
      const frames = page.frames();
      if (frames.length > 1) {
        page.mainFrame();
      }
    } catch (error) {
      console.log("❌ Ошибка переключения на основной фрейм:", error);
    }
  }

  async getAllFrames(): Promise<puppeteer.Frame[]> {
    const page = this.igClient.getPage();
    if (!page) return [];

    try {
      return page.frames();
    } catch (error) {
      console.log("❌ Ошибка получения фреймов:", error);
      return [];
    }
  }

  async dismissDialog(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.keyboard.press("Escape");
      await this.humanDelay(500, 1000);
      return true;
    } catch (error) {
      console.log("❌ Ошибка закрытия диалога:", error);
      return false;
    }
  }

  async acceptAlert(): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      page.on("dialog", async (dialog) => {
        await dialog.accept();
      });
      return true;
    } catch (error) {
      console.log("❌ Ошибка принятия алерта:", error);
      return false;
    }
  }

  async getNetworkConditions(): Promise<any> {
    const page = this.igClient.getPage();
    if (!page) return null;

    try {
      const client = await page.target().createCDPSession();
      const conditions = await client.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 100, // ms
        downloadThroughput: 1024 * 1024, // 1 Mbps
        uploadThroughput: 512 * 1024, // 0.5 Mbps
      });
      return conditions;
    } catch (error) {
      console.log("❌ Ошибка получения сетевых условий:", error);
      return null;
    }
  }

  async setSlowNetwork(): Promise<void> {
    const page = this.igClient.getPage();
    if (!page) return;

    try {
      const client = await page.target().createCDPSession();
      await client.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 500, // ms
        downloadThroughput: 500 * 1024, // 500 Kbps
        uploadThroughput: 250 * 1024, // 250 Kbps
      });
      console.log("🌐 Установлены медленные сетевые условия");
    } catch (error) {
      console.log("❌ Ошибка установки медленных сетевых условий:", error);
    }
  }

  async setFastNetwork(): Promise<void> {
    const page = this.igClient.getPage();
    if (!page) return;

    try {
      const client = await page.target().createCDPSession();
      await client.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 10, // ms
        downloadThroughput: 10 * 1024 * 1024, // 10 Mbps
        uploadThroughput: 5 * 1024 * 1024, // 5 Mbps
      });
      console.log("🌐 Установлены быстрые сетевые условия");
    } catch (error) {
      console.log("❌ Ошибка установки быстрых сетевых условий:", error);
    }
  }

  async setGeolocation(latitude: number, longitude: number): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const context = page.browserContext();
      await context.overridePermissions("https://www.instagram.com", [
        "geolocation",
      ]);

      await page.setGeolocation({ latitude, longitude });
      console.log(`📍 Установлена геолокация: ${latitude}, ${longitude}`);
      return true;
    } catch (error) {
      console.log("❌ Ошибка установки геолокации:", error);
      return false;
    }
  }

  async emulateMobileDevice(
    deviceName: string = "iPhone 12"
  ): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      const devices = require("puppeteer/DeviceDescriptors");
      const device = devices[deviceName];

      if (device) {
        await page.emulate(device);
        console.log(`📱 Эмулируется устройство: ${deviceName}`);
        return true;
      } else {
        console.log(`❌ Устройство не найдено: ${deviceName}`);
        return false;
      }
    } catch (error) {
      console.log("❌ Ошибка эмуляции устройства:", error);
      return false;
    }
  }

  async setViewport(width: number, height: number): Promise<boolean> {
    const page = this.igClient.getPage();
    if (!page) return false;

    try {
      await page.setViewport({ width, height });
      console.log(`🖥️ Установлен размер viewport: ${width}x${height}`);
      return true;
    } catch (error) {
      console.log("❌ Ошибка установки viewport:", error);
      return false;
    }
  }

  async enableDebugMode(): Promise<void> {
    const page = this.igClient.getPage();
    if (!page) return;

    try {
      page.on("console", (msg) => {
        console.log("PAGE LOG:", msg.text());
      });

      page.on("request", (request) => {
        console.log("REQUEST:", request.url());
      });

      page.on("response", (response) => {
        console.log("RESPONSE:", response.url(), response.status());
      });

      console.log("🔧 Режим отладки включен");
    } catch (error) {
      console.log("❌ Ошибка включения режима отладки:", error);
    }
  }

  async disableDebugMode(): Promise<void> {
    const page = this.igClient.getPage();
    if (!page) return;

    try {
      page.removeAllListeners("console");
      page.removeAllListeners("request");
      page.removeAllListeners("response");

      console.log("🔧 Режим отладки выключен");
    } catch (error) {
      console.log("❌ Ошибка выключения режима отладки:", error);
    }
  }
}
