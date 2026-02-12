import * as puppeteer from "puppeteer";
import puppeteerExtra from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import AdblockerPlugin from "puppeteer-extra-plugin-adblocker";
import { Instagram_cookiesExist, loadCookies, saveCookies } from "../../utils";
import fs from "fs/promises";
import { InstagramAIAgent } from "../../Agent/InstagramAIAgent";

// Add stealth plugin to puppeteer
puppeteerExtra.use(StealthPlugin());
puppeteerExtra.use(
  AdblockerPlugin({
    // Optionally enable Cooperative Mode for several request interceptors
    interceptResolutionPriority:
      puppeteer.DEFAULT_INTERCEPT_RESOLUTION_PRIORITY,
  })
);

export class IgClient {
  private browser: puppeteer.Browser | null = null;
  private page: puppeteer.Page | null = null;
  private username: string;
  private password: string;

  constructor(username?: string, password?: string) {
    this.username = username || "";
    this.password = password || "";
  }

  async init(useCookies: boolean = true) {
    try {
      console.log("🚀 Initializing Instagram client...");

      this.browser = await puppeteerExtra.launch({
        headless: false,
        args: [`--window-size=1280,800`],
      });

      this.page = await this.browser.newPage();
      await this.page.setViewport({ width: 1280, height: 800 });

      const cookiesExist = await Instagram_cookiesExist();
      console.log(`🍪 Cookies exist: ${cookiesExist}`);

      if (cookiesExist && useCookies) {
        console.log("🔄 Attempting cookie login...");
        await this.loginWithCookies();
      } else {
        console.log("🔐 Starting credentials login...");
        await this.loginWithCredentials();
      }
      console.log("✅ Instagram client initialized successfully");
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      console.log("❌ Failed to initialize Instagram client:", errorMessage);
      throw error;
    }
  }

  private async openProfile(username?: string) {
    if (!this.page) throw new Error("Page not initialized");

    const profileUsername = username || this.username;
    console.log(`👤 Opening profile: ${profileUsername}`);

    await this.page.goto(`https://www.instagram.com/${profileUsername}/`, {
      waitUntil: "networkidle2",
    });

    await this.delay(3000);
    console.log("✅ Profile opened");
  }

  private async loginWithCookies() {
    if (!this.browser || !this.page) throw new Error("Browser not initialized");

    console.log("🔄 Trying to login with cookies...");

    try {
      const cookies = await loadCookies("./cookies/Instagramcookies.json");
      console.log(`📦 Loaded ${cookies.length} cookies from file`);

      if (cookies.length === 0) {
        throw new Error("No cookies found in file");
      }

      await this.page.setCookie(...cookies);
      console.log("✅ Cookies set in browser");

      await this.page.goto("https://www.instagram.com/", {
        waitUntil: "networkidle2",
        timeout: 30000,
      });

      console.log("🌐 Navigated to Instagram, checking authentication...");

      // Проверяем валидность куков
      const isValid = await this.validateCookies();

      if (!isValid) {
        console.log("❌ Cookies expired or invalid");
        await this.clearCookies();
        throw new Error("Invalid cookies");
      }

      console.log("✅ Successfully logged in with cookies");
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      console.log("❌ Cookie login failed:", errorMessage);
      console.log("🔄 Falling back to credentials login...");
      await this.loginWithCredentials();
    }
  }

  private async clearCookies(): Promise<void> {
    try {
      await fs.unlink("./cookies/Instagramcookies.json");
      console.log("✅ Cookies cleared");
    } catch (error) {
      // Безопасная обработка ошибок
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      console.log("ℹ️ No cookies to clear or error:", errorMessage);
    }
  }

  async ensureAuthenticated() {
    if (!this.page) throw new Error("Page not initialized");

    // Проверяем текущий статус аутентификации
    const isLoggedIn = await this.validateCookies();

    if (!isLoggedIn) {
      console.log("🔄 Session expired, re-authenticating...");
      await this.clearCookies();
      await this.loginWithCredentials();
    }
  }

  private async loginWithCredentials() {
    if (!this.browser) throw new Error("Browser not initialized");

    console.log("🔐 Starting AUTO login...");

    this.page = await this.browser.newPage();
    await this.page.setViewport({ width: 1280, height: 800 });

    // Переходим на страницу логина
    await this.page.goto("https://www.instagram.com/accounts/login/", {
      waitUntil: "networkidle2",
      timeout: 30000,
    });

    // Ждем загрузки страницы
    await this.delay(3000);

    // 1. ВВОДИМ USERNAME АВТОМАТИЧЕСКИ
    console.log("⌨️ Auto-filling username...");
    const usernameField = await this.page.$('input[name="username"]');
    if (usernameField) {
      await usernameField.click({ clickCount: 3 });
      await usernameField.type(this.username, { delay: 50 });
      console.log("✅ Username filled");
    } else {
      console.log("❌ Username field not found");
      await this.takeScreenshot("username-error");
    }

    await this.delay(1000);

    // 2. ВВОДИМ PASSWORD АВТОМАТИЧЕСКИ
    console.log("⌨️ Auto-filling password...");
    const passwordField = await this.page.$('input[name="password"]');
    if (passwordField) {
      await passwordField.click({ clickCount: 3 });
      await passwordField.type(this.password, { delay: 50 });
      console.log("✅ Password filled");
    } else {
      console.log("❌ Password field not found");
      await this.takeScreenshot("password-error");
    }

    await this.delay(1000);

    // 3. НАЖИМАЕМ КНОПКУ LOGIN АВТОМАТИЧЕСКИ
    console.log("🖱️ Clicking login button...");
    const loginButton = await this.page.$('button[type="submit"]');
    if (loginButton) {
      await loginButton.click();
      console.log("✅ Login button clicked");
    } else {
      console.log("❌ Login button not found, trying alternative...");

      // Альтернативный поиск кнопки
      const buttons = await this.page.$$('button, div[role="button"]');
      for (const button of buttons) {
        const text = await button.evaluate((el) => el.textContent?.trim());
        if (text === "Log in" || text === "Log In" || text === "Войти") {
          await button.click();
          console.log("✅ Found and clicked alternative login button");
          break;
        }
      }
    }

    // Ждем завершения логина
    console.log("⏳ Waiting for login to complete...");
    try {
      await this.page.waitForNavigation({
        waitUntil: ["networkidle2", "domcontentloaded"],
        timeout: 15000,
      });
      console.log("✅ Navigation completed");
    } catch (error) {
      console.log("⚠️ Navigation timeout, checking if login was successful...");
    }

    // Проверяем успешность логина
    const loginSuccessful = await this.verifyLogin();
    if (loginSuccessful) {
      console.log("✅ Login successful!");

      // Сохраняем куки для будущих сессий
      const cookies = await this.getCookies();
      await saveCookies("./cookies/Instagramcookies.json", cookies);
      console.log("💾 Cookies saved");

      // Открываем профиль
      await this.openProfile();
    } else {
      console.log("❌ Login failed");
      await this.takeScreenshot("login-failed");
      throw new Error("Login failed");
    }
  }

  private async getCookies(): Promise<puppeteer.Cookie[]> {
    if (!this.browser) throw new Error("Browser not initialized");
    try {
      const cookies = await this.browser.cookies();
      console.log(`🍪 Retrieved ${cookies.length} cookies from browser`);
      return cookies;
    } catch (error) {
      // Безопасная обработка ошибок
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      console.log("❌ Failed to get cookies from browser:", errorMessage);
      return [];
    }
  }

  private async validateCookies(): Promise<boolean> {
    if (!this.page) return false;

    try {
      console.log("🔍 Validating cookies...");

      // Проверяем по URL
      const url = this.page.url();
      console.log(`Current URL: ${url}`);

      const isLoginPage =
        url.includes("/login") || url.includes("/accounts/login");
      if (isLoginPage) {
        console.log("❌ On login page - cookies invalid");
        return false;
      }

      // Проверяем наличие элементов главной страницы
      const selectors = [
        '[data-testid="user-avatar"]',
        "nav",
        'a[href="/direct/inbox/"]',
        'svg[aria-label="Home"]',
      ];

      for (const selector of selectors) {
        const element = await this.page.$(selector);
        if (element) {
          console.log(`✅ Found ${selector} - cookies valid`);
          return true;
        }
      }

      console.log("❌ No home page elements found - cookies invalid");
      return false;
    } catch (error) {
      // Безопасная обработка ошибок
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      console.log("❌ Cookie validation error:", errorMessage);
      return false;
    }
  }

  async takeScreenshot(name: string): Promise<void> {
    if (!this.page) return;
    try {
      // Создаем папку debug если ее нет
      await fs.mkdir("debug", { recursive: true });
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const path = `debug/${name}-${timestamp}.png`;
      await this.page.screenshot({ path, fullPage: true });
      console.log(`📸 Screenshot saved: ${path}`);
    } catch (error) {
      console.log(`❌ Failed to take screenshot: ${error}`);
    }
  }

  private async verifyLogin(): Promise<boolean> {
    if (!this.page) return false;

    const url = this.page.url();
    console.log(`🔍 Checking login status, current URL: ${url}`);

    // Если мы не на странице логина - значит залогинены
    const isLoginPage =
      url.includes("/login") || url.includes("/accounts/login");

    // Проверяем элементы главной страницы
    const homeSelectors = [
      '[data-testid="user-avatar"]',
      "nav",
      'a[href="/direct/inbox/"]',
      'svg[aria-label="Home"]',
    ];

    for (const selector of homeSelectors) {
      const element = await this.page.$(selector);
      if (element) {
        console.log(`✅ Found home element: ${selector}`);
        return true;
      }
    }

    return !isLoginPage;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

   public createAIAgent() {
    return new InstagramAIAgent(this);
  }

  // Геттер для page (должен уже быть)
  public getPage(): puppeteer.Page | null {
    return this.page;
  }

  public async close() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.page = null;
    }
  }

  

}