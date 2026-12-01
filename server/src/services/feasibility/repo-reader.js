import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, resolve } from 'path';

const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.venv', '__pycache__', '.next', 'coverage']);
const TEXT_EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.py', '.json', '.yml', '.yaml', '.md', '.sql', '.sh', '.css', '.html', '.txt']);

function isSafeTextFile(name) {
  const lower = name.toLowerCase();
  if (lower.startsWith('.env')) return false;
  if (lower === 'dockerfile') return true;
  const dot = lower.lastIndexOf('.');
  return dot !== -1 && TEXT_EXTS.has(lower.slice(dot));
}

function parseGitHubRepo(ref) {
  const trimmed = String(ref || '').trim();
  const urlMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/#?]+)/i);
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2].replace(/\.git$/, '') };
  }
  const slugMatch = trimmed.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
  if (slugMatch && !existsSync(trimmed)) {
    return { owner: slugMatch[1], repo: slugMatch[2].replace(/\.git$/, '') };
  }
  return null;
}

/**
 * Create a read-only repository adapter for a local path or GitHub repo.
 */
export function createRepoReader(repoRef, { githubToken = process.env.GITHUB_TOKEN || '' } = {}) {
  const trimmed = String(repoRef || '').trim();
  if (!trimmed) return null;

  const gh = parseGitHubRepo(trimmed);
  if (gh) {
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'BoloBrief-Feasibility-Investigator',
      ...(githubToken ? { Authorization: `Bearer ${githubToken}` } : {}),
    };

    const fetchTree = async () => {
      const res = await fetch(`https://api.github.com/repos/${gh.owner}/${gh.repo}/git/trees/HEAD?recursive=1`, { headers });
      if (!res.ok) throw new Error(`GitHub tree fetch failed (${res.status})`);
      const data = await res.json();
      return (data.tree || [])
        .filter((item) => item.type === 'blob' && isSafeTextFile(item.path))
        .slice(0, 300)
        .map((item) => item.path);
    };

    const readFileRaw = async (filePath) => {
      const res = await fetch(`https://api.github.com/repos/${gh.owner}/${gh.repo}/contents/${filePath}`, { headers });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data.content) return null;
      return Buffer.from(data.content, 'base64').toString('utf8');
    };

    const readFileSlice = async (filePath, startLine = 1, endLine = 40) => {
      const raw = await readFileRaw(filePath);
      if (raw === null) return null;
      const lines = raw.split('\n');
      const s = Math.max(1, startLine);
      const e = Math.min(lines.length, endLine);
      return {
        file_path: filePath,
        start_line: s,
        end_line: e,
        snippet: lines.slice(s - 1, e).join('\n'),
      };
    };

    const searchCode = async (keywords = []) => {
      const tree = await fetchTree();
      const lowerKws = keywords.map((k) => k.toLowerCase()).filter(Boolean);
      const candidates = tree.filter((p) => lowerKws.some((k) => p.toLowerCase().includes(k))).slice(0, 8);
      const results = [];
      for (const filePath of candidates) {
        const raw = await readFileRaw(filePath);
        if (!raw) continue;
        const lines = raw.split('\n');
        const idx = lines.findIndex((l) => lowerKws.some((k) => l.toLowerCase().includes(k)));
        const start = Math.max(1, (idx >= 0 ? idx + 1 : 1) - 3);
        const end = Math.min(lines.length, start + 24);
        results.push({
          file_path: filePath,
          start_line: start,
          end_line: end,
          snippet: lines.slice(start - 1, end).join('\n'),
        });
      }
      return results;
    };

    return { type: 'github', ref: `${gh.owner}/${gh.repo}`, fetchTree, readFileSlice, searchCode };
  }

  // Local read-only directory
  const root = resolve(trimmed);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    throw new Error(`Repository path not found or not a directory: ${trimmed}`);
  }

  const walk = (dir, acc = []) => {
    if (acc.length >= 400) return acc;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, acc);
      } else if (entry.isFile() && isSafeTextFile(entry.name)) {
        acc.push(relative(root, full).replace(/\\/g, '/'));
      }
    }
    return acc;
  };

  const safeResolve = (filePath) => {
    const target = resolve(root, filePath);
    if (!target.startsWith(root)) throw new Error('Path traversal blocked');
    return target;
  };

  return {
    type: 'local',
    ref: root,
    async fetchTree() {
      return walk(root);
    },
    async readFileSlice(filePath, startLine = 1, endLine = 40) {
      const target = safeResolve(filePath);
      if (!existsSync(target) || !statSync(target).isFile()) return null;
      const lines = readFileSync(target, 'utf8').split('\n');
      const s = Math.max(1, startLine);
      const e = Math.min(lines.length, endLine);
      return {
        file_path: filePath,
        start_line: s,
        end_line: e,
        snippet: lines.slice(s - 1, e).join('\n'),
      };
    },
    async searchCode(keywords = []) {
      const files = walk(root);
      const lowerKws = keywords.map((k) => k.toLowerCase()).filter(Boolean);
      const hits = [];

      for (const rel of files) {
        if (hits.length >= 8) break;
        try {
          const target = safeResolve(rel);
          if (statSync(target).size > 256 * 1024) continue;
          const lines = readFileSync(target, 'utf8').split('\n');
          const matchIdx = lines.findIndex((l) => lowerKws.some((k) => l.toLowerCase().includes(k)));
          if (matchIdx !== -1 || lowerKws.some((k) => rel.toLowerCase().includes(k))) {
            const start = Math.max(1, (matchIdx >= 0 ? matchIdx + 1 : 1) - 3);
            const end = Math.min(lines.length, start + 24);
            hits.push({
              file_path: rel,
              start_line: start,
              end_line: end,
              snippet: lines.slice(start - 1, end).join('\n'),
            });
          }
        } catch {
          // Skip unreadable files
        }
      }
      return hits;
    },
  };
}
