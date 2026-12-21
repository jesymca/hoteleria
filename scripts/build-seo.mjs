import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const API_DIR = path.join(ROOT_DIR, 'api');

const rawSiteUrl =
    process.env.SITE_URL ||
    process.env.PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
    'https://hoteleria-herrejose.vercel.app';

const SITE_URL = rawSiteUrl.trim().replace(/\/+$/, '');
const TODAY_ISO = new Date().toISOString().slice(0, 10);

function writeIfChanged(filePath, content) {
    const prev = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
    if (prev !== content) {
        fs.writeFileSync(filePath, content, 'utf8');
        return true;
    }
    return false;
}

function updateHtmlSeo(filePath, canonicalPath, isRoot = false) {
    let html = fs.readFileSync(filePath, 'utf8');
    const canonicalUrl = `${SITE_URL}${canonicalPath}`;
    const ogImageUrl = `${SITE_URL}/img/og-image.png`;

    html = html
        .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*>/i, `<link rel="canonical" href="${canonicalUrl}">`)
        .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*>/i, `<meta property="og:url" content="${canonicalUrl}">`)
        .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*>/i, `<meta property="og:image" content="${ogImageUrl}">`)
        .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*>/i, `<meta name="twitter:image" content="${ogImageUrl}">`);

    if (isRoot) {
        html = html.replace(
            /(<script\s+type="application\/ld\+json">\s*)([\s\S]*?)(\s*<\/script>)/i,
            (_match, open, jsonBody, close) => {
                const schema = JSON.parse(jsonBody);
                if (Array.isArray(schema['@graph'])) {
                    for (const node of schema['@graph']) {
                        if (node['@type'] === 'Organization') {
                            node['@id'] = `${SITE_URL}/#organization`;
                            node.url = `${SITE_URL}/`;
                            if (node.logo && typeof node.logo === 'object') {
                                node.logo.url = `${SITE_URL}/img/icon-512.png`;
                            }
                        } else if (node['@type'] === 'WebSite') {
                            node['@id'] = `${SITE_URL}/#website`;
                            node.url = `${SITE_URL}/`;
                            if (node.publisher && typeof node.publisher === 'object') {
                                node.publisher['@id'] = `${SITE_URL}/#organization`;
                            }
                            if (node.potentialAction && typeof node.potentialAction === 'object') {
                                node.potentialAction.target = `${SITE_URL}/#busca-un-hotel?q={search_term_string}`;
                            }
                        } else if (node['@type'] === 'SoftwareApplication') {
                            node.url = `${SITE_URL}/`;
                            if (node.provider && typeof node.provider === 'object') {
                                node.provider['@id'] = `${SITE_URL}/#organization`;
                            }
                        }
                    }
                }
                const formatted = JSON.stringify(schema, null, 2)
                    .split('\n')
                    .map((line, i) => (i === 0 ? line : `    ${line}`))
                    .join('\n');
                return `${open}${formatted}\n    ${close.trimStart()}`;
            }
        );
    }

    const changed = writeIfChanged(filePath, html);
    return { changed, html };
}

function validateHtmlDocument(relPath, html) {
    const errors = [];

    if (!/<html[^>]*\blang="es"/i.test(html)) {
        errors.push(`${relPath}: missing <html lang="es">`);
    }
    if (!/<meta\s+charset="UTF-8"\s*>/i.test(html)) {
        errors.push(`${relPath}: missing <meta charset="UTF-8">`);
    }
    if (!/<meta\s+name="viewport"\s+content="width=device-width,\s*initial-scale=1\.0"\s*>/i.test(html)) {
        errors.push(`${relPath}: missing responsive viewport meta tag`);
    }

    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    if (!titleMatch || titleMatch[1].trim().length === 0) {
        errors.push(`${relPath}: missing <title>`);
    }

    const requiredPatterns = [
        { label: 'meta description', re: /<meta\s+name="description"\s+content="[^"]{20,}"/i },
        { label: 'meta robots', re: /<meta\s+name="robots"[^>]*\bcontent="index,\s*follow"/i },
        { label: 'meta theme-color', re: /<meta\s+name="theme-color"\s+content="#/i },
        { label: 'canonical HTTPS URL', re: /<link\s+rel="canonical"\s+href="https:\/\/[^"]+"/i },
        { label: 'favicon.ico', re: /<link\s+rel="icon"\s+href="\/favicon\.ico"/i },
        { label: 'favicon.svg', re: /<link\s+rel="icon"\s+href="\/favicon\.svg"/i },
        { label: 'apple-touch-icon.png', re: /<link\s+rel="apple-touch-icon"\s+href="\/apple-touch-icon\.png"/i },
        { label: 'site.webmanifest', re: /<link\s+rel="manifest"\s+href="\/site\.webmanifest"/i },
        { label: 'og:type', re: /<meta\s+property="og:type"\s+content="[^"]+"/i },
        { label: 'og:url', re: /<meta\s+property="og:url"\s+content="https:\/\/[^"]+"/i },
        { label: 'og:title', re: /<meta\s+property="og:title"\s+content="[^"]+"/i },
        { label: 'og:description', re: /<meta\s+property="og:description"\s+content="[^"]+"/i },
        { label: 'og:image', re: /<meta\s+property="og:image"\s+content="https:\/\/[^"]+\/img\/og-image\.png"/i },
        { label: 'og:image:width=1200', re: /<meta\s+property="og:image:width"\s+content="1200"/i },
        { label: 'og:image:height=630', re: /<meta\s+property="og:image:height"\s+content="630"/i },
        { label: 'og:locale', re: /<meta\s+property="og:locale"\s+content="es_VE"/i },
        { label: 'twitter:card', re: /<meta\s+name="twitter:card"\s+content="summary_large_image"/i },
        { label: 'twitter:image', re: /<meta\s+name="twitter:image"\s+content="https:\/\/[^"]+\/img\/og-image\.png"/i },
        { label: 'semantic <header>', re: /<header[\s>]/i },
        { label: 'semantic <nav>', re: /<nav[\s>]/i },
        { label: 'semantic <main>', re: /<main[\s>]/i },
        { label: 'semantic <footer>', re: /<footer[\s>]/i }
    ];

    for (const check of requiredPatterns) {
        if (!check.re.test(html)) {
            errors.push(`${relPath}: missing ${check.label}`);
        }
    }

    // Heading hierarchy check (unique <h1> and no skipped heading levels)
    const headings = [...html.matchAll(/<h([1-6])\b[^>]*>/gi)].map(m => Number(m[1]));
    const h1Count = headings.filter(level => level === 1).length;
    if (h1Count !== 1) {
        errors.push(`${relPath}: expected exactly 1 <h1>, found ${h1Count}`);
    }
    for (let i = 1; i < headings.length; i++) {
        if (headings[i] > headings[i - 1] + 1) {
            errors.push(`${relPath}: skipped heading level h${headings[i - 1]} -> h${headings[i]}`);
        }
    }

    // All static <img> tags must define non-empty alt text
    const imgTags = [...html.matchAll(/<img\b([^>]*)>/gi)];
    for (const m of imgTags) {
        const attrs = m[1];
        const altMatch = attrs.match(/\balt="([^"]*)"/i);
        if (!altMatch || altMatch[1].trim().length === 0) {
            errors.push(`${relPath}: <img> missing descriptive alt attribute -> ${m[0].slice(0, 80)}`);
        }
    }

    // All local /... href & src links inside stylesheets/scripts/icons must resolve under public/
    const localRefs = [...html.matchAll(/(?:href|src)="(\/(?!api\/)[^"?#]+)"/gi)].map(m => m[1]);
    for (const ref of localRefs) {
        if (ref === '/' || ref === '/privacy' || ref === '/terms' || ref.startsWith('/#')) continue;
        const targetPath = path.join(PUBLIC_DIR, ref.slice(1));
        if (!fs.existsSync(targetPath)) {
            errors.push(`${relPath}: referenced static asset missing -> ${ref}`);
        }
    }

    return errors;
}

function collectJsFiles(dir) {
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...collectJsFiles(full));
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            results.push(full);
        }
    }
    return results;
}

function main() {
    console.log(`[build-seo] Resolving SITE_URL = ${SITE_URL}`);
    const errors = [];

    // 1. Update HTML files idempotently
    const htmlTargets = [
        { rel: 'public/index.html', canonicalPath: '/', isRoot: true },
        { rel: 'public/privacy/index.html', canonicalPath: '/privacy', isRoot: false },
        { rel: 'public/terms/index.html', canonicalPath: '/terms', isRoot: false }
    ];

    for (const target of htmlTargets) {
        const absPath = path.join(ROOT_DIR, target.rel);
        const { changed, html } = updateHtmlSeo(absPath, target.canonicalPath, target.isRoot);
        if (changed) console.log(`[build-seo] Updated ${target.rel}`);
        errors.push(...validateHtmlDocument(target.rel, html));
    }

    // 2. Update robots.txt & sitemap.xml idempotently
    const robotsContent = [
        'User-agent: *',
        'Allow: /',
        'Allow: /privacy',
        'Allow: /terms',
        'Disallow: /api/',
        '',
        `Sitemap: ${SITE_URL}/sitemap.xml`,
        ''
    ].join('\n');
    if (writeIfChanged(path.join(PUBLIC_DIR, 'robots.txt'), robotsContent)) {
        console.log('[build-seo] Updated public/robots.txt');
    }

    const sitemapContent = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}/</loc>
    <lastmod>${TODAY_ISO}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${SITE_URL}/terms</loc>
    <lastmod>${TODAY_ISO}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.4</priority>
  </url>
  <url>
    <loc>${SITE_URL}/privacy</loc>
    <lastmod>${TODAY_ISO}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.4</priority>
  </url>
</urlset>
`;
    if (writeIfChanged(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapContent)) {
        console.log('[build-seo] Updated public/sitemap.xml');
    }

    // 3. Validate PWA manifest & public assets
    const manifestPath = path.join(PUBLIC_DIR, 'site.webmanifest');
    try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (!manifest.name || !manifest.short_name || manifest.display !== 'standalone') {
            errors.push('public/site.webmanifest: missing required PWA metadata');
        }
        const iconSizes = new Set((manifest.icons || []).map(i => i.sizes));
        if (!iconSizes.has('192x192') || !iconSizes.has('512x512')) {
            errors.push('public/site.webmanifest: icons must include 192x192 and 512x512');
        }
        for (const icon of manifest.icons || []) {
            const p = path.join(PUBLIC_DIR, String(icon.src || '').replace(/^\//, ''));
            if (!fs.existsSync(p)) {
                errors.push(`public/site.webmanifest: icon file not found -> ${icon.src}`);
            }
        }
    } catch (e) {
        errors.push(`public/site.webmanifest invalid JSON: ${e.message}`);
    }

    const requiredAssets = [
        { rel: 'favicon.ico', maxBytes: 100_000 },
        { rel: 'favicon.svg', maxBytes: 50_000 },
        { rel: 'apple-touch-icon.png', maxBytes: 250_000 },
        { rel: 'site.webmanifest', maxBytes: 20_000 },
        { rel: 'img/icon-192.png', maxBytes: 250_000 },
        { rel: 'img/icon-512.png', maxBytes: 500_000 },
        { rel: 'img/og-image.png', maxBytes: 1_048_576 },
        { rel: 'img/logo.svg', maxBytes: 50_000 },
        { rel: 'robots.txt', maxBytes: 10_000 },
        { rel: 'sitemap.xml', maxBytes: 50_000 }
    ];

    for (const asset of requiredAssets) {
        const p = path.join(PUBLIC_DIR, asset.rel);
        if (!fs.existsSync(p)) {
            errors.push(`Missing required asset: public/${asset.rel}`);
            continue;
        }
        const size = fs.statSync(p).size;
        if (size === 0) errors.push(`Empty asset: public/${asset.rel}`);
        if (size > asset.maxBytes) {
            errors.push(`Asset exceeds max size (${size} > ${asset.maxBytes} bytes): public/${asset.rel}`);
        }
    }

    // 4. Syntax-check all JS files in api/ and public/js/
    const jsFiles = [
        ...collectJsFiles(API_DIR),
        ...collectJsFiles(path.join(PUBLIC_DIR, 'js'))
    ];
    for (const jsFile of jsFiles) {
        try {
            execFileSync('node', ['--check', jsFile], { stdio: 'pipe' });
        } catch (err) {
            const rel = path.relative(ROOT_DIR, jsFile);
            errors.push(`JS syntax error in ${rel}: ${err.stderr?.toString() || err.message}`);
        }
    }

    if (errors.length > 0) {
        console.error('[build-seo] Verification failed:');
        for (const err of errors) console.error(`  - ${err}`);
        process.exit(1);
    }

    console.log(`[build-seo] Verified ${htmlTargets.length} HTML documents, ${requiredAssets.length} SEO/PWA assets, and ${jsFiles.length} JS modules with 0 errors.`);
}

main();
