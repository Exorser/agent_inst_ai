import { IgApiClient, MediaRepositoryConfigureResponseRootObject } from 'instagram-private-api';
import { get } from 'request-promise';
import { CronJob } from 'cron';



interface IInstagramClient {
    username: string;
    password: string;
    ig: IgApiClient;
    login(): Promise<void>;
}

// InstagramClient Class
class InstagramClient implements IInstagramClient {
    username: string;
    password: string;
    ig: IgApiClient;

    constructor(username: string, password: string) {
        if (!username || !password) {
            throw new Error("Username and password are required.");
        }
        this.ig = new IgApiClient();
        this.username = username;
        this.password = password;
    }

    async login(): Promise<void> {
        console.log(`Logging in as ${this.username}...`);
        this.ig.state.generateDevice(this.username);
        await this.ig.account.login(this.username, this.password);
        console.log("Login successful!");
    }

}

// Usage Example
(async () => {
    const username = process.env.IG_USERNAME; // Set your Instagram username in environment variables
    const password = process.env.IG_PASSWORD; // Set your Instagram password in environment variables

    if (!username || !password) {
        console.error("Please set IG_USERNAME and IG_PASSWORD in environment variables.");
        return;
    }

    const client = new InstagramClient(username, password);

    try {
        await client.login();
    } catch (error) {
        console.error("Error:", (error as Error).message);
    }
})();