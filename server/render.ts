import hljs from 'highlight.js'
import juice from 'juice'
import MarkdownIt from 'markdown-it'
import type { ThemePalette } from './theme.ts'

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: false,
  highlight(code, lang) {
    const safeLang = lang && hljs.getLanguage(lang) ? lang : 'plaintext'
    const highlighted = hljs.highlight(code, { language: safeLang }).value
    return `<pre class="code-block"><code class="hljs language-${safeLang}">${highlighted}</code></pre>`
  },
})

md.renderer.rules.heading_open = (tokens, idx) => {
  const tag = tokens[idx].tag
  return tag === 'h2' ? '<h2><span class="content">' : `<${tag}>`
}

md.renderer.rules.heading_close = (tokens, idx) => {
  const tag = tokens[idx].tag
  return tag === 'h2' ? '</span></h2>\n' : `</${tag}>\n`
}

const defaultImageRenderer =
  md.renderer.rules.image ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))

md.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx]
  const src = token.attrGet('src') || ''
  const alt = token.content || token.attrGet('alt') || ''
  const image = defaultImageRenderer(tokens, idx, options, env, self)
  const caption = alt ? `<figcaption>${escapeHtml(alt)}</figcaption>` : ''

  if (src && !/^https?:\/\//i.test(src) && !/^data:image\//i.test(src)) {
    token.attrSet('data-local-image-warning', 'true')
  }

  return `<figure>${image}${caption}</figure>`
}

export function sanitizeCss(css: string) {
  return css
    .replace(/<[^>]*>/g, '')
    .replace(/@import[^;]+;/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/behavior\s*:[^;]+;/gi, '')
    .replace(/-moz-binding\s*:[^;]+;/gi, '')
    .replace(/position\s*:\s*(fixed|absolute|sticky)\s*;?/gi, '')
    .replace(/float\s*:\s*[^;]+;?/gi, '')
    .replace(/margin-(left|right)\s*:\s*-\d+[^;]*;?/gi, '')
    .replace(/width\s*:\s*(?:[2-9]\d{3,}px|1[1-9]\d%|[2-9]\d{2,}%)\s*;?/gi, '')
    .replace(/max-width\s*:\s*(?:[2-9]\d{3,}px|1[1-9]\d%|[2-9]\d{2,}%)\s*;?/gi, '')
}

export function applyPalette(css: string, palette?: ThemePalette) {
  if (!palette) return css
  return css
    .replaceAll('{{accent}}', palette.accent)
    .replaceAll('{{accentSoft}}', palette.accentSoft)
    .replaceAll('{{text}}', palette.text)
    .replaceAll('{{border}}', palette.border)
    .replaceAll('{{background}}', palette.background)
}

export function renderWechatHtml(markdown: string, css: string, palette?: ThemePalette) {
  const warnings: string[] = []
  const html = md.render(markdown)

  if (/<img[^>]+data-local-image-warning="true"/i.test(html)) {
    warnings.push('检测到本地图片路径。公众号粘贴前，建议先上传图床并换成 http/https 图片地址。')
  }

  const guardCss = `
    #nice { box-sizing: border-box; max-width: 100%; overflow-wrap: break-word; word-break: break-word; }
    #nice * { box-sizing: border-box; max-width: 100%; }
    #nice figure { max-width: 100%; }
    #nice img { display: block; margin-left: auto; margin-right: auto; max-width: 100%; height: auto; }
    #nice table { width: 100%; max-width: 100%; }
    #nice pre { max-width: 100%; overflow-x: auto; }
  `
  const wrapped = `<section id="nice" data-tool="wechat-style-lab">${html}</section>`
  const safeCss = `${sanitizeCss(applyPalette(css, palette))}\n${guardCss}`
  const inlined = juice.inlineContent(wrapped, safeCss, {
    applyStyleTags: true,
    removeStyleTags: true,
    preserveMediaQueries: false,
    preserveImportant: true,
    webResources: { images: false },
  })

  const cleaned = cleanWechatHtml(inlined)

  return {
    html: cleaned,
    plainText: htmlToText(cleaned),
    warnings,
  }
}

function cleanWechatHtml(html: string) {
  return html
    .replace(/\sdata-local-image-warning="true"/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .trim()
}

function htmlToText(html: string) {
  return html
    .replace(/<figcaption[^>]*>/gi, '\n')
    .replace(/<\/(p|h1|h2|h3|li|blockquote|figcaption|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

