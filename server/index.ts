import cors from 'cors'
import express from 'express'
import fs from 'node:fs/promises'
import mammoth from 'mammoth'
import { renderWechatHtml, sanitizeCss } from './render.ts'
import {
  defaultPalettes,
  deleteTemplate,
  listTemplates,
  saveTemplate,
  slugify,
  type ThemePalette,
} from './theme.ts'

const app = express()
const port = Number(process.env.PORT || 8787)

app.use(cors())
app.use(express.json({ limit: '16mb' }))

app.get('/api/templates', async (_req, res, next) => {
  try {
    res.json(await listTemplates())
  } catch (error) {
    next(error)
  }
})

app.get('/api/sample', async (_req, res, next) => {
  try {
    const samplePath = '/Users/lizhiwei/MyDigtalLife/AI 超级个体/2026-05/Codex上手机：我的AI牛马随叫随到.md'
    const markdown = await fs.readFile(samplePath, 'utf8')
    res.json({ markdown })
  } catch (error) {
    next(error)
  }
})

app.post('/api/import-docx', async (req, res, next) => {
  try {
    const { base64 } = req.body ?? {}
    if (!base64) {
      res.status(400).json({ error: '缺少 docx 文件内容' })
      return
    }

    const buffer = Buffer.from(String(base64), 'base64')
    const result = await mammoth.convertToHtml({ buffer })
    res.json({
      markdown: htmlToMarkdown(result.value).trim(),
      warnings: result.messages.map((message: { message: string }) => message.message),
    })
  } catch (error) {
    next(error)
  }
})

app.post('/api/templates', async (req, res, next) => {
  try {
    const { name, description, css, previewColor, useCase, palettes, defaultPaletteId } = req.body ?? {}
    if (!name || !css) {
      res.status(400).json({ error: '模板名称和 CSS 必填' })
      return
    }

    const template = await saveTemplate({
      id: slugify(String(name)),
      name: String(name).slice(0, 40),
      description: String(description || '').slice(0, 160),
      css: sanitizeCss(String(css)),
      previewColor: String(previewColor || '#2f5f9f').slice(0, 24),
      useCase: String(useCase || '').slice(0, 120),
      palettes: Array.isArray(palettes) ? palettes : defaultPalettes,
      defaultPaletteId: String(defaultPaletteId || ''),
    })
    res.json(template)
  } catch (error) {
    next(error)
  }
})

app.delete('/api/templates/:id', async (req, res, next) => {
  try {
    await deleteTemplate(req.params.id)
    res.json({ ok: true })
  } catch (error) {
    next(error)
  }
})

app.post('/api/render', (req, res) => {
  const { markdown, css, palette } = req.body ?? {}
  res.json(renderWechatHtml(String(markdown || ''), String(css || ''), palette as ThemePalette | undefined))
})

app.post('/api/ai-theme', async (req, res, next) => {
  try {
    const parsed = await callThemeModel(req.body, 'generate')
    res.json(parsed)
  } catch (error) {
    next(error)
  }
})

app.post('/api/ai-template-edit', async (req, res, next) => {
  try {
    const parsed = await callThemeModel(req.body, 'edit')
    res.json(parsed)
  } catch (error) {
    next(error)
  }
})

app.post('/api/ai-article-edit', async (req, res, next) => {
  try {
    const { apiKey, endpoint, baseUrl, model, markdown, selection, prompt } = req.body ?? {}
    const url = resolveChatEndpoint(String(endpoint || baseUrl || ''))
    if (!apiKey || !url || !model || !markdown || !prompt) {
      res.status(400).json({ error: 'API Key、Endpoint、Model、文章和修改要求都要填' })
      return
    }

    const content = await callChatCompletion({
      apiKey: String(apiKey),
      endpoint: url,
      model: String(model),
      messages: [
        {
          role: 'system',
          content:
            '你是公众号文章编辑。只返回严格 JSON，不要 Markdown 代码块。字段：markdown。只改 Markdown 文本，不输出 HTML，不编造事实，不新增用户没有给出的数据。',
        },
        {
          role: 'user',
          content: `全文 Markdown：\n${markdown}\n\n选中片段：\n${selection || ''}\n\n修改要求：${prompt}\n\n如果有选中片段，只返回修改后的片段；如果没有选中片段，返回修改后的全文 Markdown。`,
        },
      ],
    })
    const parsed = parseAiJson(content) as { markdown?: string }
    if (!parsed.markdown) {
      res.status(422).json({ error: '模型返回内容缺少 markdown' })
      return
    }
    res.json({ markdown: parsed.markdown })
  } catch (error) {
    next(error)
  }
})

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  void _next
  const message = error instanceof Error ? error.message : '未知错误'
  res.status(500).json({ error: message })
})

app.listen(port, () => {
  console.log(`wechat-style-lab api listening on http://localhost:${port}`)
})

async function callThemeModel(body: Record<string, unknown>, mode: 'generate' | 'edit') {
  const { apiKey, endpoint, baseUrl, model, prompt, template, palette, markdown } = body
  const url = resolveChatEndpoint(String(endpoint || baseUrl || ''))
  if (!apiKey || !url || !model || !prompt) {
    throw new Error('API Key、Endpoint、Model、提示词都要填')
  }

  const action = mode === 'generate' ? '生成一套新模板' : '基于当前模板修改 CSS'
  const content = await callChatCompletion({
    apiKey: String(apiKey),
    endpoint: url,
    model: String(model),
    messages: [
      {
        role: 'system',
        content:
          '你是微信公众号排版主题设计师。只返回严格 JSON，不要 Markdown 代码块。字段：name, description, previewColor, useCase, css, palettes, defaultPaletteId。CSS 必须只使用 #nice 内选择器。必须使用颜色 token：{{accent}}, {{accentSoft}}, {{text}}, {{border}}, {{background}}。禁止 position fixed/absolute/sticky、float、@import、外链字体、动画、script、全局选择器。图片必须保持 max-width:100%、display:block、居中。',
      },
      {
        role: 'user',
        content: `${action}。\n\n当前模板：${JSON.stringify(template || {})}\n当前配色：${JSON.stringify(palette || {})}\n文章片段：\n${String(markdown || '').slice(0, 4000)}\n\n需求：${prompt}`,
      },
    ],
  })

  const parsed = parseAiJson(content) as {
    name?: string
    description?: string
    css?: string
    previewColor?: string
    useCase?: string
    palettes?: ThemePalette[]
    defaultPaletteId?: string
  }
  parsed.css = sanitizeCss(parsed.css || '')

  if (!parsed.name || !parsed.css) {
    throw new Error('模型返回内容缺少 name 或 css')
  }

  return {
    name: parsed.name,
    description: parsed.description || '',
    css: parsed.css,
    previewColor: parsed.previewColor || '#2f5f9f',
    useCase: parsed.useCase || '公众号排版',
    palettes: Array.isArray(parsed.palettes) && parsed.palettes.length > 0 ? parsed.palettes : defaultPalettes,
    defaultPaletteId: parsed.defaultPaletteId || defaultPalettes[0].id,
  }
}

async function callChatCompletion(input: {
  apiKey: string
  endpoint: string
  model: string
  messages: Array<{ role: 'system' | 'user'; content: string }>
}) {
  const response = await fetch(input.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: input.model,
      messages: input.messages,
      temperature: 0.7,
      response_format: { type: 'json_object' },
    }),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(text.slice(0, 600))
  }

  const data = await response.json()
  return String(data?.choices?.[0]?.message?.content || '')
}

function parseAiJson(content: string) {
  const cleaned = content
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1) {
    throw new Error('模型没有返回 JSON')
  }
  return JSON.parse(cleaned.slice(start, end + 1))
}

function resolveChatEndpoint(value: string) {
  const trimmed = value.trim().replace(/\/$/, '')
  if (!trimmed) return ''
  if (trimmed.endsWith('/chat/completions')) return trimmed
  return `${trimmed}/chat/completions`
}

function htmlToMarkdown(html: string) {
  return html
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<\/(ul|ol)>/gi, '\n')
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
    .replace(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
}
