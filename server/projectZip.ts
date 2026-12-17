import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

export interface ProjectFileEntry {
  path: string;
  size: number;
  category: 'Frontend' | 'Backend (Flask)' | 'Database (MySQL)' | 'DevOps & Config' | 'Preview Server';
}

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.aistudio',
  '__pycache__',
  '.pytest_cache',
  '.venv',
  'venv',
]);

const EXCLUDED_FILES = new Set([
  '.DS_Store',
  'Thumbs.db',
  'bun.lock',
]);

function isExcludedFile(name: string): boolean {
  if (EXCLUDED_FILES.has(name)) return true;
  if (name === '.env' || (name.startsWith('.env.') && name !== '.env.example')) return true;
  if (
    name.endsWith('.db') ||
    name.endsWith('.db-shm') ||
    name.endsWith('.db-wal') ||
    name.endsWith('.sqlite') ||
    name.endsWith('.sqlite3') ||
    name.endsWith('.zip') ||
    name.endsWith('.pyc')
  ) {
    return true;
  }
  return false;
}

function classifyFile(relPath: string): ProjectFileEntry['category'] {
  if (relPath.startsWith('backend/')) return 'Backend (Flask)';
  if (relPath.startsWith('database/')) return 'Database (MySQL)';
  if (relPath.startsWith('server/') || relPath === 'server.ts') return 'Preview Server';
  if (relPath.startsWith('frontend/') || relPath.startsWith('src/') || relPath === 'index.html') {
    return 'Frontend';
  }
  return 'DevOps & Config';
}

function walkProjectFiles(rootDir: string): ProjectFileEntry[] {
  const realRoot = fs.realpathSync(rootDir);
  const results: ProjectFileEntry[] = [];

  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const absPath = path.join(currentDir, entry.name);
      const realPath = fs.realpathSync(absPath);
      if (!realPath.startsWith(realRoot + path.sep)) continue;

      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name)) continue;
        walk(absPath);
      } else if (entry.isFile()) {
        if (isExcludedFile(entry.name)) continue;
        const relPath = path.relative(realRoot, realPath).split(path.sep).join('/');
        const stat = fs.statSync(realPath);
        results.push({
          path: relPath,
          size: stat.size,
          category: classifyFile(relPath),
        });
      }
    }
  }

  walk(realRoot);
  results.sort((a, b) => a.path.localeCompare(b.path));
  return results;
}

export function getProjectManifest(rootDir = process.cwd()): {
  projectName: string;
  archiveFilename: string;
  totalFiles: number;
  totalBytes: number;
  files: ProjectFileEntry[];
} {
  const files = walkProjectFiles(rootDir);
  const totalBytes = files.reduce((acc, f) => acc + f.size, 0);
  return {
    projectName: 'Bengaluru Regional Blood Bank Management System',
    archiveFilename: 'bengaluru-blood-bank-source.zip',
    totalFiles: files.length,
    totalBytes,
    files,
  };
}

export async function buildProjectZipBuffer(rootDir = process.cwd()): Promise<Buffer> {
  const realRoot = fs.realpathSync(rootDir);
  const files = walkProjectFiles(realRoot);
  const zip = new JSZip();
  const rootFolder = zip.folder('bengaluru-blood-bank-management-system');
  if (!rootFolder) {
    throw new Error('Failed to initialize ZIP root folder.');
  }

  for (const file of files) {
    const absPath = path.resolve(realRoot, file.path);
    if (!absPath.startsWith(realRoot + path.sep)) continue;
    const content = fs.readFileSync(absPath);
    rootFolder.file(file.path, content);
  }

  return zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
