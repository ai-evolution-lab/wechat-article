import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export type ThemePalette = {
  id: string
  name: string
  accent: string
  accentSoft: string
  text: string
  border: string
  background: string
}

export type ThemeTemplate = {
  id: string
  name: string
  description: string
  css: string
  previewColor: string
  useCase: string
  palettes: ThemePalette[]
  defaultPaletteId: string
}

export const defaultPalettes: ThemePalette[] = [
  {
    id: 'ink-blue',
    name: '墨蓝',
    accent: '#2f5f9f',
    accentSoft: '#edf4ff',
    text: '#26313d',
    border: '#c9d9ef',
    background: '#ffffff',
  },
  {
    id: 'bamboo',
    name: '竹青',
    accent: '#2f7d63',
    accentSoft: '#edf8f3',
    text: '#26352f',
    border: '#c8e4d8',
    background: '#ffffff',
  },
  {
    id: 'graphite',
    name: '石墨',
    accent: '#202124',
    accentSoft: '#f2f3f5',
    text: '#282b2f',
    border: '#d8dde3',
    background: '#ffffff',
  },
  {
    id: 'rose-gray',
    name: '灰玫',
    accent: '#9a4f66',
    accentSoft: '#fbf1f4',
    text: '#352b2f',
    border: '#ead0d8',
    background: '#ffffff',
  },
]

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const templatesDir = path.join(rootDir, 'templates')

export function slugify(input: string) {
  const slug = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || `theme-${Date.now()}`
}

export async function listTemplates(): Promise<ThemeTemplate[]> {
  await fs.mkdir(templatesDir, { recursive: true })
  const files = await fs.readdir(templatesDir)
  const templates = await Promise.all(
    files
      .filter((file) => file.endsWith('.json'))
      .map(async (file) => {
        const raw = await fs.readFile(path.join(templatesDir, file), 'utf8')
        return normalizeTemplate(JSON.parse(raw))
      }),
  )

  return templates.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
}

export async function saveTemplate(input: Partial<ThemeTemplate> & Pick<ThemeTemplate, 'name' | 'css'>) {
  await fs.mkdir(templatesDir, { recursive: true })
  const id = await uniqueTemplateId(input.id?.trim() || slugify(input.name))
  const palettes = normalizePalettes(input.palettes)
  const template: ThemeTemplate = {
    id,
    name: input.name.trim(),
    description: String(input.description || '').trim(),
    css: input.css,
    previewColor: String(input.previewColor || palettes[0].accent).trim(),
    useCase: String(input.useCase || '公众号排版').trim(),
    palettes,
    defaultPaletteId: input.defaultPaletteId || palettes[0].id,
  }
  await fs.writeFile(path.join(templatesDir, `${id}.json`), `${JSON.stringify(template, null, 2)}\n`)
  return template
}

export async function deleteTemplate(id: string) {
  const safeId = slugify(id)
  await fs.unlink(path.join(templatesDir, `${safeId}.json`))
}

export function normalizeTemplate(raw: Partial<ThemeTemplate>): ThemeTemplate {
  const palettes = normalizePalettes(raw.palettes)
  return {
    id: String(raw.id || slugify(raw.name || 'theme')),
    name: String(raw.name || '未命名模板'),
    description: String(raw.description || ''),
    css: String(raw.css || ''),
    previewColor: String(raw.previewColor || palettes[0].accent),
    useCase: String(raw.useCase || '公众号排版'),
    palettes,
    defaultPaletteId: raw.defaultPaletteId || palettes[0].id,
  }
}

function normalizePalettes(input?: ThemePalette[]) {
  if (!input || input.length === 0) return defaultPalettes
  return input.map((palette, index) => ({
    id: palette.id || `palette-${index + 1}`,
    name: palette.name || `配色 ${index + 1}`,
    accent: palette.accent || defaultPalettes[0].accent,
    accentSoft: palette.accentSoft || defaultPalettes[0].accentSoft,
    text: palette.text || defaultPalettes[0].text,
    border: palette.border || defaultPalettes[0].border,
    background: palette.background || defaultPalettes[0].background,
  }))
}

async function uniqueTemplateId(baseId: string) {
  await fs.mkdir(templatesDir, { recursive: true })
  const base = slugify(baseId)
  let id = base
  let index = 2

  while (await exists(path.join(templatesDir, `${id}.json`))) {
    id = `${base}-${index}`
    index += 1
  }

  return id
}

async function exists(file: string) {
  try {
    await fs.access(file)
    return true
  } catch {
    return false
  }
}

