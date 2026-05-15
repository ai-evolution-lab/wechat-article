import fs from 'node:fs/promises'
import path from 'node:path'
import { renderWechatHtml } from './render.ts'
import { listTemplates } from './theme.ts'

const articlePath = '/Users/lizhiwei/MyDigtalLife/AI 超级个体/2026-05/Codex上手机：我的AI牛马随叫随到.md'
const markdown = await fs.readFile(articlePath, 'utf8')
const templates = await listTemplates()

if (templates.length < 5) {
  throw new Error(`模板数量不足：${templates.length}`)
}

for (const template of templates) {
  const palette =
    template.palettes.find((item) => item.id === template.defaultPaletteId) || template.palettes[0]
  const result = renderWechatHtml(markdown, template.css, palette)
  if (!result.html.includes('data-tool="wechat-style-lab"')) {
    throw new Error(`${template.name} 缺少根节点标记`)
  }
  if (!/style="/.test(result.html)) {
    throw new Error(`${template.name} 没有内联样式`)
  }
  if (/<script/i.test(result.html)) {
    throw new Error(`${template.name} 输出包含 script`)
  }
  if (!result.html.includes('OpenAI：Work with Codex from anywhere')) {
    throw new Error(`${template.name} 来源链接文本丢失`)
  }
  if (result.plainText.includes('## ') || result.plainText.includes('![Codex')) {
    throw new Error(`${template.name} plainText 仍包含 Markdown 语法`)
  }
  if (result.html.includes('{{accent}}') || result.html.includes('{{text}}')) {
    throw new Error(`${template.name} 配色 token 没有被替换`)
  }
  if (!/max-width:\s*100%/.test(result.html)) {
    throw new Error(`${template.name} 缺少图片/容器保护样式`)
  }

  await fs.mkdir('tmp', { recursive: true })
  await fs.writeFile(path.join('tmp', `${template.id}.html`), result.html)
}

console.log(`render smoke ok: ${templates.length} templates`)
