// Co-located post attachments (PDFs, slides, data files, ...).
//
// Astro only processes co-located *images*; any other file next to a post's
// index.md would never reach the built site. This module gives those files a
// public URL under /assets/attachments/<post-folder>/<file>, and provides:
//   - rehypeColocatedAttachments: rewrites relative links (./slides.pdf) to that URL
//   - postAttachments: an Astro integration that copies the files into the build
//     and serves them from the dev server
// Both sides derive the URL from the file's location only, so they always agree.

import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const attachmentsPrefix = '/assets/attachments/';

// Images are handled by Astro's own asset pipeline; Markdown files are posts.
const nonAttachmentExtensions = new Set(['.md', '.avif', '.gif', '.jpeg', '.jpg', '.png', '.svg', '.webp']);

/** True when a co-located file should be published as an attachment. */
export function isAttachmentFile(path) {
  const name = basename(path);
  return !name.startsWith('.') && !nonAttachmentExtensions.has(extname(name).toLowerCase());
}

// Content types for the dev server (the static host sets its own in production).
const devContentTypes = { '.pdf': 'application/pdf', '.csv': 'text/csv', '.txt': 'text/plain', '.json': 'application/json', '.zip': 'application/zip' };

/** URL-safe folder name, e.g. "2026-11-13 - my-post" -> "2026-11-13-my-post". */
function slugifyFolder(folder) {
  return folder.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Public URL of an attachment, given its post folder name and file name. */
export function attachmentUrl(postFolder, fileName) {
  return `${attachmentsPrefix}${slugifyFolder(postFolder)}/${encodeURIComponent(fileName)}`;
}

/** True when a post's frontmatter hides it (published: false); drafts must not leak files. */
function isUnpublished(indexFile) {
  const frontmatter = readFileSync(indexFile, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] || '';
  return /^published:\s*false\s*(?:#.*)?$/m.test(frontmatter);
}

/** All attachments of published directory posts, as { source, url } pairs. */
export function listAttachments(postsDir) {
  const attachments = [];
  for (const entry of readdirSync(postsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const postDir = join(postsDir, entry.name);
    const indexFile = join(postDir, 'index.md');
    if (!existsSync(indexFile) || isUnpublished(indexFile)) continue;

    for (const file of readdirSync(postDir, { withFileTypes: true })) {
      if (file.isFile() && isAttachmentFile(file.name)) {
        attachments.push({ source: join(postDir, file.name), url: attachmentUrl(entry.name, file.name) });
      }
    }
  }
  return attachments;
}

/** True for hrefs that are relative file paths (not URLs, anchors, or root paths). */
function isRelativeHref(href) {
  return !/^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(href);
}

/** Rehype plugin: point relative links to co-located attachments at their public URL. */
export function rehypeColocatedAttachments() {
  return (tree, file) => {
    // Only directory posts (…/<folder>/index.md) can own attachments.
    if (!file.path || basename(file.path) !== 'index.md') return;
    const postDir = dirname(file.path);
    const postFolder = basename(postDir);

    function visit(node) {
      const href = node.type === 'element' && node.tagName === 'a' ? node.properties?.href : undefined;
      if (typeof href === 'string' && isRelativeHref(href)) {
        const [path, suffix = ''] = href.split(/(?=[#?])/, 2);
        const fileName = decodeURIComponent(path);
        const target = resolve(postDir, fileName);
        // Only files directly inside the post folder, matching what the integration copies.
        if (dirname(target) === postDir && isAttachmentFile(target) && existsSync(target)) {
          node.properties.href = attachmentUrl(postFolder, basename(target)) + suffix;
        }
      }
      node.children?.forEach(visit);
    }

    visit(tree);
  };
}

/** Astro integration: copy attachments into the build and serve them in dev. */
export function postAttachments({ postsDir = 'content/posts' } = {}) {
  let root;
  const postsPath = () => resolve(root, postsDir);

  return {
    name: 'post-attachments',
    hooks: {
      'astro:config:done': ({ config }) => {
        root = fileURLToPath(config.root);
      },

      'astro:server:setup': ({ server }) => {
        server.middlewares.use((req, res, next) => {
          const pathname = decodeURIComponent((req.url || '').split('?')[0]);
          if (!pathname.includes(attachmentsPrefix)) return next();
          const requested = pathname.slice(pathname.indexOf(attachmentsPrefix));
          const match = listAttachments(postsPath()).find(({ url }) => decodeURIComponent(url) === requested);
          if (!match) return next();
          res.setHeader('Content-Type', devContentTypes[extname(match.source).toLowerCase()] || 'application/octet-stream');
          res.setHeader('Content-Length', statSync(match.source).size);
          createReadStream(match.source).pipe(res);
        });
      },

      'astro:build:done': ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);
        const attachments = listAttachments(postsPath());
        for (const { source, url } of attachments) {
          const target = join(outDir, ...decodeURIComponent(url).split('/').filter(Boolean));
          mkdirSync(dirname(target), { recursive: true });
          copyFileSync(source, target);
        }
        logger.info(`Copied ${attachments.length} post attachment(s) to ${attachmentsPrefix}`);
      },
    },
  };
}
