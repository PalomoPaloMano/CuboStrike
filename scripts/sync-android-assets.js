import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const distDir = path.resolve(__dirname, '../dist');
const targetAssetsDir = path.resolve(__dirname, '../android/app/src/main/assets/public');

if (!fs.existsSync(distDir)) {
  console.error('Error: dist/ directory not found. Please run "npm run build" first.');
  process.exit(1);
}

fs.mkdirSync(targetAssetsDir, { recursive: true });
fs.cpSync(distDir, targetAssetsDir, { recursive: true, force: true });

console.log('✓ Successfully synchronized web assets to android/app/src/main/assets/public/');
