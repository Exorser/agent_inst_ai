import { IgClient } from './IgClient';

export class InstagramManager {
    public instances: Map<number, IgClient> = new Map();

    async login(chatId: number, username: string, password: string): Promise<boolean> {
        try {
            const igClient = new IgClient(username, password);
            await igClient.init();
            this.instances.set(chatId, igClient);
            return true;
        } catch (error) {
            console.error('Login error:', error);
            return false;
        }
    }

    getClient(chatId: number): IgClient | null {
        return this.instances.get(chatId) || null;
    }
}