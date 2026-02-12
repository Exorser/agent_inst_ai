// utils/fileUtils.ts
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { promisify } from 'util';
import { pipeline } from 'stream';

const pipelineAsync = promisify(pipeline);

export class FileUtils {
    static async ensureImageCompatibility(filePath: string): Promise<string> {
        try {
            const stats = fs.statSync(filePath);
            const fileSizeMB = stats.size / (1024 * 1024);
            
            // Если файл слишком большой, сжимаем его
            if (fileSizeMB > 8) {
                console.log("📦 Compressing large image...");
                const compressedPath = filePath.replace(path.extname(filePath), '_compressed.jpg');
                
                await sharp(filePath)
                    .jpeg({ 
                        quality: 85,
                        mozjpeg: true 
                    })
                    .resize(1080, 1080, {
                        fit: 'inside',
                        withoutEnlargement: true
                    })
                    .toFile(compressedPath);
                    
                fs.unlinkSync(filePath);
                return compressedPath;
            }
            
            return filePath;
        } catch (error) {
            console.error("Error ensuring image compatibility:", error);
            return filePath;
        }
    }

    static async convertToSupportedFormat(filePath: string): Promise<string> {
        try {
            const ext = path.extname(filePath).toLowerCase();
            
            // Конвертируем нестандартные форматы
            if (['.bmp', '.tiff', '.webp'].includes(ext)) {
                console.log("🔄 Converting image format...");
                const convertedPath = filePath.replace(ext, '.jpg');
                
                await sharp(filePath)
                    .jpeg({ quality: 90 })
                    .toFile(convertedPath);
                    
                fs.unlinkSync(filePath);
                return convertedPath;
            }
            
            return filePath;
        } catch (error) {
            console.error("Error converting format:", error);
            return filePath;
        }
    }

    static async cleanupTempFiles(): Promise<void> {
        try {
            const tempDir = './temp';
            if (!fs.existsSync(tempDir)) return;
            
            const files = fs.readdirSync(tempDir);
            const now = Date.now();
            
            for (const file of files) {
                const filePath = path.join(tempDir, file);
                const stats = fs.statSync(filePath);
                
                // Удаляем файлы старше 1 часа
                if (now - stats.mtimeMs > 3600000) {
                    fs.unlinkSync(filePath);
                }
            }
        } catch (error) {
            console.log("Cleanup error:", error);
        }
    }

    static async downloadFile(stream: NodeJS.ReadableStream, filePath: string): Promise<void> {
        return new Promise((resolve, reject) => {
            const writer = fs.createWriteStream(filePath);
            
            writer.on('finish', resolve);
            writer.on('error', reject);
            
            stream.pipe(writer);
        });
    }

    static getFileExtension(filename: string): string {
        return path.extname(filename) || '.bin';
    }
}