import { promises as fs } from 'fs';
import * as path from 'path';

async function walk(dir: string): Promise<string[]> {
  let results: string[] = [];
  const list = await fs.readdir(dir);
  for (const file of list) {
    const filePath = path.join(dir, file);
    const stat = await fs.stat(filePath);
    if (stat && stat.isDirectory()) {
      if (!['node_modules', '.next', '.git'].includes(file)) {
        results = results.concat(await walk(filePath));
      }
    } else {
      if (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) {
        results.push(filePath);
      }
    }
  }
  return results;
}

async function run() {
  const files = await walk('./');
  let changed = 0;
  for (const file of files) {
    let content = await fs.readFile(file, 'utf8');
    const original = content;
    
    // Replace '@/lib/data' -> '@/lib/data'
    content = content.replace(/@\/lib\/firebase\/data/g, '@/lib/data');
    
    // Replace relative paths
    content = content.replace(/(\.\.\/)+lib\/firebase\/data/g, (match) => {
      return match.replace('/firebase/data', '/data');
    });
    
    // Also change firebase/client imports to throw error or replace with API client?
    // Let's just fix data for now
    if (content !== original) {
      await fs.writeFile(file, content, 'utf8');
      changed++;
      console.log(`Updated ${file}`);
    }
  }
  console.log(`Changed ${changed} files.`);
}

run().catch(console.error);
