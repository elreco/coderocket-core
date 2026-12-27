import { firstPaint } from '../ui/appearance.ts'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { zipSync } from 'fflate'
import { runnerKit } from '../lib/archive.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const hosted = process.argv.includes('--cloud')
const outdir = hosted ? resolve('public/lab') : join(root, 'dist', 'lab')
await mkdir(outdir, { recursive: true })
await writeFile(join(outdir, 'appearance.js'), firstPaint)
const result = await build({
  entryPoints: [join(root, 'web', 'demo.tsx')],
  bundle: true,
  jsx: 'automatic',
  minify: true,
  target: 'es2022',
  outdir,
  entryNames: 'demo-[hash]',
  loader: { '.woff2': 'file' },
  publicPath: '/lab',
  metafile: true,
  define: {
    'process.env.NODE_ENV': '"production"',
    __HOSTED__: JSON.stringify(hosted),
    __KIT__: JSON.stringify(Buffer.from(zipSync(await runnerKit(root))).toString('base64')),
  },
})
const asset = (ext) =>
  '/lab/' +
  Object.keys(result.metafile.outputs)
    .find((p) => p.endsWith(ext))
    .split('/')
    .pop()
for (const fr of [false, true]) {
  const lang = fr ? 'fr' : 'en'
  const title = fr
    ? 'Démo du créateur de bots Telegram — CodeRocket'
    : 'Telegram bot builder playground — CodeRocket'
  const description = fr
    ? 'Modifiez un modèle, simulez Telegram et exportez le code dans votre navigateur. Sans inscription ni token.'
    : 'Edit a template, simulate Telegram messages and export source code in your browser. No sign-up or bot token required.'
  const host = 'https://coderocket.app'
  const seo = hosted
    ? `<link rel="canonical" href="${host}${fr ? '/fr' : ''}/demo"><link rel="alternate" hreflang="en" href="${host}/demo"><link rel="alternate" hreflang="fr" href="${host}/fr/demo"><link rel="alternate" hreflang="x-default" href="${host}/demo">
  <meta property="og:url" content="${host}${fr ? '/fr' : ''}/demo"><meta property="og:type" content="website"><meta property="og:locale" content="${fr ? 'fr_FR' : 'en_US'}"><meta name="twitter:card" content="summary_large_image"><meta property="og:image" content="${host}/core-assets/cover.png"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}">`
    : '<meta name="robots" content="noindex">'
  await writeFile(
    join(outdir, lang + '.html'),
    `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="description" content="${description}">${seo}
<script src="/lab/appearance.js"></script>
<link rel="icon" href="/icon.svg"><link rel="stylesheet" href="${asset('.css')}">
<script defer src="${asset('.js')}"></script></head>
<body><div id="root"><h1>${title}</h1><p>${description}</p><noscript>${fr ? 'Activez JavaScript pour ouvrir la démo.' : 'Enable JavaScript to run the demo.'}</noscript></div></body></html>`,
  )
}
