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

export type RenderResult = {
  html: string
  plainText: string
  warnings: string[]
}

export type AiThemeResult = {
  name: string
  description: string
  css: string
  previewColor: string
  useCase: string
  palettes?: ThemePalette[]
  defaultPaletteId?: string
}

