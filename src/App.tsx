import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Clipboard,
  Code2,
  Download,
  FileText,
  GripVertical,
  HelpCircle,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react'
import './App.css'
import type { AiThemeResult, RenderResult, ThemeTemplate } from './types'

const starterMarkdown = `# 公众号排版预览

把 Markdown、TXT 或 DOCX 文件拖进来，或者点击“载入测试稿”。

## 一、先看排版

这里会把文章渲染成公众号更容易保留的内联 HTML。

- 标题
- 段落
- 图片说明
- 列表和引用

> 第一版先走复制粘贴，不碰公众号密钥。
`

const defaultAiPrompt = '基于当前模板，做一套克制、清爽、有层次的公众号排版，不要花哨，图片和正文必须稳定不跑偏。'
const defaultArticlePrompt = '把这段写得更像真人表达，保留事实，不新增数据，语气更顺嘴。'
const storageKey = 'wechat-style-lab:v3'

type AiConfig = {
  apiKey: string
  endpoint: string
  model: string
}

type SavedState = {
  markdown?: string
  aiConfig?: AiConfig
  selectedId?: string
  paletteId?: string
  columns?: [number, number, number]
  tab?: RightTab
}

type RightTab = 'template' | 'article' | 'css'

const saved = readSavedState()

function App() {
  const [templates, setTemplates] = useState<ThemeTemplate[]>([])
  const [selectedId, setSelectedId] = useState(saved.selectedId || '')
  const [selectedPaletteId, setSelectedPaletteId] = useState(saved.paletteId || '')
  const [markdown, setMarkdown] = useState(saved.markdown || starterMarkdown)
  const [cssDraft, setCssDraft] = useState('')
  const [rendered, setRendered] = useState<RenderResult>({ html: '', plainText: '', warnings: [] })
  const [status, setStatus] = useState('就绪')
  const [copied, setCopied] = useState(false)
  const [sourceCopied, setSourceCopied] = useState(false)
  const [isRendering, setIsRendering] = useState(false)
  const [isAiLoading, setIsAiLoading] = useState(false)
  const [rightTab, setRightTab] = useState<RightTab>(saved.tab || 'template')
  const [columns, setColumns] = useState<[number, number, number]>(saved.columns || [29, 43, 28])
  const [aiConfig, setAiConfig] = useState<AiConfig>(
    saved.aiConfig || {
      apiKey: '',
      endpoint: 'https://api.deepseek.com/chat/completions',
      model: 'deepseek-v4-flash',
    },
  )
  const [templatePrompt, setTemplatePrompt] = useState(defaultAiPrompt)
  const [articlePrompt, setArticlePrompt] = useState(defaultArticlePrompt)
  const [aiResult, setAiResult] = useState<AiThemeResult | null>(null)

  const panelsRef = useRef<HTMLElement | null>(null)
  const editorRef = useRef<HTMLTextAreaElement | null>(null)
  const selectedIdRef = useRef(selectedId)

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.id === selectedId),
    [selectedId, templates],
  )

  const selectedPalette = useMemo(() => {
    if (!selectedTemplate) return undefined
    return (
      selectedTemplate.palettes.find((palette) => palette.id === selectedPaletteId) ||
      selectedTemplate.palettes.find((palette) => palette.id === selectedTemplate.defaultPaletteId) ||
      selectedTemplate.palettes[0]
    )
  }, [selectedPaletteId, selectedTemplate])

  const previewDoc = useMemo(
    () => `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:#fff;}#preview-root{padding:26px 18px;}</style></head><body><main id="preview-root">${rendered.html}</main></body></html>`,
    [rendered.html],
  )

  const render = useCallback(async (nextMarkdown = markdown, nextCss = cssDraft, nextPalette = selectedPalette) => {
    if (!nextCss.trim()) return
    setIsRendering(true)
    try {
      const result = await request<RenderResult>('/api/render', {
        method: 'POST',
        body: JSON.stringify({ markdown: nextMarkdown, css: nextCss, palette: nextPalette }),
      })
      setRendered(result)
      setStatus(result.warnings[0] || '预览已更新')
    } catch (error) {
      setStatus(getError(error))
    } finally {
      setIsRendering(false)
    }
  }, [cssDraft, markdown, selectedPalette])

  const loadTemplates = useCallback(async (nextSelectedId?: string) => {
    const data = await request<ThemeTemplate[]>('/api/templates')
    setTemplates(data)

    const nextId = nextSelectedId || selectedIdRef.current || data[0]?.id || ''
    const nextTemplate = data.find((template) => template.id === nextId) || data[0]
    if (nextTemplate) {
      setSelectedId(nextTemplate.id)
      setCssDraft(nextTemplate.css)
      setSelectedPaletteId((current) =>
        nextTemplate.palettes.some((palette) => palette.id === current) ? current : nextTemplate.defaultPaletteId,
      )
    } else {
      setSelectedId('')
      setCssDraft('')
      setSelectedPaletteId('')
    }
  }, [])

  useEffect(() => {
    selectedIdRef.current = selectedId
  }, [selectedId])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadTemplates()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadTemplates])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void render(markdown, cssDraft, selectedPalette)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [markdown, cssDraft, selectedPalette, render])

  useEffect(() => {
    writeSavedState({
      markdown,
      aiConfig,
      selectedId,
      paletteId: selectedPaletteId,
      columns,
      tab: rightTab,
    })
  }, [aiConfig, columns, markdown, rightTab, selectedId, selectedPaletteId])

  function selectTemplate(template: ThemeTemplate) {
    setSelectedId(template.id)
    setCssDraft(template.css)
    setSelectedPaletteId(template.defaultPaletteId)
    setAiResult(null)
    setStatus(`已切换：${template.name}`)
  }

  async function loadSample() {
    const data = await request<{ markdown: string }>('/api/sample')
    setMarkdown(data.markdown)
    setStatus('已载入 Codex 测试稿')
  }

  async function handleFile(file: File) {
    const name = file.name.toLowerCase()
    if (name.endsWith('.docx')) {
      const base64 = await fileToBase64(file)
      const data = await request<{ markdown: string; warnings: string[] }>('/api/import-docx', {
        method: 'POST',
        body: JSON.stringify({ base64 }),
      })
      setMarkdown(data.markdown)
      setStatus(data.warnings[0] || `已导入：${file.name}`)
      return
    }

    if (name.endsWith('.md') || name.endsWith('.markdown') || name.endsWith('.txt')) {
      setMarkdown(await file.text())
      setStatus(`已导入：${file.name}`)
      return
    }

    setStatus('仅支持 md、txt、docx 文件')
  }

  async function copyHtml() {
    if (!rendered.html) return

    try {
      if (navigator.clipboard && 'ClipboardItem' in window) {
        const item = new ClipboardItem({
          'text/html': new Blob([rendered.html], { type: 'text/html' }),
          'text/plain': new Blob([rendered.plainText || rendered.html], { type: 'text/plain' }),
        })
        await navigator.clipboard.write([item])
      } else {
        copyRichHtml(rendered.html)
      }
    } catch {
      try {
        copyRichHtml(rendered.html)
      } catch {
        setStatus('浏览器拦截富文本复制，可点“源码”复制 HTML')
        return
      }
    }

    setCopied(true)
    setStatus('已复制带格式内容，去公众号草稿箱粘贴')
    window.setTimeout(() => setCopied(false), 1600)
  }

  async function copyHtmlSource() {
    if (!rendered.html) return
    try {
      await navigator.clipboard.writeText(rendered.html)
      setSourceCopied(true)
      setStatus('已复制 HTML 源码')
      window.setTimeout(() => setSourceCopied(false), 1600)
    } catch {
      setStatus('浏览器拦截源码复制，可下载 HTML')
    }
  }

  function downloadHtml() {
    if (!rendered.html) return
    const page = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>wechat-article</title>
</head>
<body>
${rendered.html}
</body>
</html>`
    const blob = new Blob([page], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'wechat-article.html'
    link.click()
    URL.revokeObjectURL(url)
  }

  async function generateTheme(mode: 'new' | 'edit') {
    setIsAiLoading(true)
    setStatus(mode === 'new' ? '正在生成新模板...' : '正在修改当前模板...')
    try {
      const result = await request<AiThemeResult>(mode === 'new' ? '/api/ai-theme' : '/api/ai-template-edit', {
        method: 'POST',
        body: JSON.stringify({
          ...aiConfig,
          prompt: templatePrompt,
          template: selectedTemplate,
          palette: selectedPalette,
          markdown,
        }),
      })
      setAiResult(result)
      setCssDraft(result.css)
      if (result.defaultPaletteId) setSelectedPaletteId(result.defaultPaletteId)
      setStatus(`AI 已生成：${result.name}，预览满意后添加到模板`)
    } catch (error) {
      setStatus(getError(error))
    } finally {
      setIsAiLoading(false)
    }
  }

  async function editArticle() {
    const editor = editorRef.current
    const start = editor?.selectionStart ?? 0
    const end = editor?.selectionEnd ?? 0
    const selection = start !== end ? markdown.slice(start, end) : ''
    setIsAiLoading(true)
    setStatus(selection ? '正在让 AI 修改选中片段...' : '正在让 AI 修改全文...')

    try {
      const result = await request<{ markdown: string }>('/api/ai-article-edit', {
        method: 'POST',
        body: JSON.stringify({
          ...aiConfig,
          markdown,
          selection,
          prompt: articlePrompt,
        }),
      })

      if (selection) {
        setMarkdown(`${markdown.slice(0, start)}${result.markdown}${markdown.slice(end)}`)
      } else {
        setMarkdown(result.markdown)
      }
      setStatus('AI 改文已应用')
    } catch (error) {
      setStatus(getError(error))
    } finally {
      setIsAiLoading(false)
    }
  }

  async function saveTemplate(source?: AiThemeResult) {
    const name = source?.name || window.prompt('模板名称', selectedTemplate ? `${selectedTemplate.name} 改` : '新模板')
    if (!name) return

    const palettes = source?.palettes || selectedTemplate?.palettes || []
    const defaultPaletteId = source?.defaultPaletteId || selectedPalette?.id || selectedTemplate?.defaultPaletteId
    const saved = await request<ThemeTemplate>('/api/templates', {
      method: 'POST',
      body: JSON.stringify({
        name,
        description: source?.description || '手动新增的本地模板',
        previewColor: source?.previewColor || selectedPalette?.accent || '#2f5f9f',
        useCase: source?.useCase || selectedTemplate?.useCase || '公众号排版',
        css: source?.css || cssDraft,
        palettes,
        defaultPaletteId,
      }),
    })
    setAiResult(null)
    await loadTemplates(saved.id)
    setStatus(`已添加模板：${saved.name}`)
  }

  async function deleteSelectedTemplate() {
    if (!selectedTemplate) return
    if (!window.confirm(`确定删除模板“${selectedTemplate.name}”？只会删除本地模板文件。`)) return

    await request<{ ok: boolean }>(`/api/templates/${encodeURIComponent(selectedTemplate.id)}`, {
      method: 'DELETE',
    })

    const index = templates.findIndex((template) => template.id === selectedTemplate.id)
    const nextTemplate = templates[index + 1] || templates[index - 1]
    await loadTemplates(nextTemplate?.id)
    setStatus(`已删除模板：${selectedTemplate.name}`)
  }

  function beginResize(index: 0 | 1, event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    const rect = panelsRef.current?.getBoundingClientRect()
    if (!rect) return
    const panelRect = rect
    const startX = event.clientX
    const startColumns = [...columns] as [number, number, number]

    function move(moveEvent: PointerEvent) {
      const delta = ((moveEvent.clientX - startX) / panelRect.width) * 100
      const next = [...startColumns] as [number, number, number]
      next[index] = clamp(startColumns[index] + delta, 18, 64)
      next[index + 1] = clamp(startColumns[index + 1] - delta, 18, 64)
      const sum = next[0] + next[1] + next[2]
      setColumns([next[0] * (100 / sum), next[1] * (100 / sum), next[2] * (100 / sum)])
    }

    function up() {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <main className="workspace">
      <header className="topbar">
        <div>
          <h1>公众号排版工坊</h1>
          <p>写稿、换肤、AI 微调，最后复制到公众号。</p>
        </div>
        <div className="status" aria-live="polite">
          {isRendering ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
          <span>{status}</span>
        </div>
      </header>

      <section
        className="panels"
        ref={panelsRef}
        style={{ gridTemplateColumns: `${columns[0]}fr 8px ${columns[1]}fr 8px ${columns[2]}fr` }}
      >
        <aside className="panel editor-panel">
          <div className="panel-head">
            <h2>稿件</h2>
            <button type="button" className="icon-button" title="载入测试稿" onClick={() => void loadSample()}>
              <RefreshCw size={17} />
            </button>
          </div>

          <label
            className="upload-card"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const file = event.dataTransfer.files[0]
              if (file) void handleFile(file)
            }}
          >
            <UploadCloud size={24} />
            <span>上传稿件</span>
            <small>支持 md / txt / docx，也可以拖进来</small>
            <input
              type="file"
              accept=".md,.markdown,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void handleFile(file)
              }}
            />
          </label>

          <textarea
            ref={editorRef}
            className="markdown-input"
            value={markdown}
            spellCheck={false}
            onChange={(event) => setMarkdown(event.target.value)}
          />

          <div className="template-list">
            <div className="section-title">
              <Palette size={16} />
              <span>模板</span>
              <button type="button" className="mini-button" title="新增当前 CSS 为模板" onClick={() => void saveTemplate()}>
                <Plus size={14} />
              </button>
              <button type="button" className="mini-button danger" title="删除当前模板" onClick={() => void deleteSelectedTemplate()}>
                <Trash2 size={14} />
              </button>
            </div>
            {templates.map((template) => (
              <button
                type="button"
                className={`template-item ${template.id === selectedId ? 'active' : ''}`}
                key={template.id}
                onClick={() => selectTemplate(template)}
              >
                <span className="swatch" style={{ background: template.previewColor }} />
                <span>
                  <strong>{template.name}</strong>
                  <small>{template.useCase}</small>
                </span>
              </button>
            ))}
          </div>
        </aside>

        <div className="resizer" onPointerDown={(event) => beginResize(0, event)} title="拖动调整宽度">
          <GripVertical size={16} />
        </div>

        <section className="panel preview-panel">
          <div className="panel-head">
            <h2>预览</h2>
            <div className="actions">
              <button type="button" className="text-button" onClick={() => void copyHtml()}>
                {copied ? <Check size={16} /> : <Clipboard size={16} />}
                {copied ? '已复制' : '复制'}
              </button>
              <button type="button" className="text-button" onClick={() => void copyHtmlSource()}>
                {sourceCopied ? <Check size={16} /> : <Code2 size={16} />}
                源码
              </button>
              <button type="button" className="icon-button" title="下载 HTML" onClick={downloadHtml}>
                <Download size={17} />
              </button>
            </div>
          </div>
          {rendered.warnings.length > 0 && <div className="warning">{rendered.warnings[0]}</div>}
          <iframe className="preview-frame" title="公众号预览" srcDoc={previewDoc} />
        </section>

        <div className="resizer" onPointerDown={(event) => beginResize(1, event)} title="拖动调整宽度">
          <GripVertical size={16} />
        </div>

        <aside className="panel tune-panel">
          <div className="panel-head">
            <h2>控制台</h2>
            <button type="button" className="text-button" onClick={() => void saveTemplate()}>
              <Save size={16} />
              新增
            </button>
          </div>

          <div className="tabbar">
            <button className={rightTab === 'template' ? 'active' : ''} onClick={() => setRightTab('template')}>AI 模板</button>
            <button className={rightTab === 'article' ? 'active' : ''} onClick={() => setRightTab('article')}>AI 改文</button>
            <button className={rightTab === 'css' ? 'active' : ''} onClick={() => setRightTab('css')}>CSS 高级</button>
          </div>

          <div className="control-section">
            <label>
              API Key
              <input
                value={aiConfig.apiKey}
                type="password"
                placeholder="sk-..."
                onChange={(event) => setAiConfig({ ...aiConfig, apiKey: event.target.value })}
              />
            </label>
            <label>
              Endpoint
              <input
                value={aiConfig.endpoint}
                onChange={(event) => setAiConfig({ ...aiConfig, endpoint: event.target.value })}
              />
            </label>
            <label>
              Model
              <input
                value={aiConfig.model}
                onChange={(event) => setAiConfig({ ...aiConfig, model: event.target.value })}
              />
            </label>
          </div>

          {selectedTemplate && (
            <div className="control-section">
              <div className="section-title compact">
                <Palette size={16} />
                <span>一键换色</span>
              </div>
              <div className="palette-grid">
                {selectedTemplate.palettes.map((palette) => (
                  <button
                    type="button"
                    className={`palette-button ${palette.id === selectedPalette?.id ? 'active' : ''}`}
                    key={palette.id}
                    onClick={() => setSelectedPaletteId(palette.id)}
                    title={palette.name}
                  >
                    <span style={{ background: palette.accent }} />
                    {palette.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {rightTab === 'template' && (
            <div className="control-section">
              <label>
                模板需求
                <textarea
                  className="prompt-input"
                  value={templatePrompt}
                  onChange={(event) => setTemplatePrompt(event.target.value)}
                />
              </label>
              <div className="button-row">
                <button type="button" className="primary-button" onClick={() => void generateTheme('edit')} disabled={isAiLoading}>
                  {isAiLoading ? <Loader2 className="spin" size={17} /> : <Wand2 size={17} />}
                  AI 修改当前模板
                </button>
                <button type="button" className="secondary-button" onClick={() => void generateTheme('new')} disabled={isAiLoading}>
                  <Sparkles size={17} />
                  生成新模板
                </button>
              </div>
              {aiResult && (
                <div className="ai-result pending">
                  <strong>{aiResult.name}</strong>
                  <span>{aiResult.description}</span>
                  <div className="ai-actions">
                    <button type="button" className="text-button" onClick={() => void saveTemplate(aiResult)}>
                      <Plus size={15} />
                      添加到模板
                    </button>
                    <button type="button" className="icon-button" title="放弃 AI 模板" onClick={() => setAiResult(null)}>
                      <X size={15} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {rightTab === 'article' && (
            <div className="control-section">
              <p className="hint">选中左侧一段文字再点击修改，会只替换选中片段；不选中则改全文。</p>
              <label>
                改文要求
                <textarea
                  className="prompt-input"
                  value={articlePrompt}
                  onChange={(event) => setArticlePrompt(event.target.value)}
                />
              </label>
              <button type="button" className="primary-button" onClick={() => void editArticle()} disabled={isAiLoading}>
                {isAiLoading ? <Loader2 className="spin" size={17} /> : <FileText size={17} />}
                修改 Markdown
              </button>
            </div>
          )}

          {rightTab === 'css' && (
            <div className="control-section">
              <label className="css-label">
                <span className="label-row">
                  CSS
                  <span title="这是当前模板的样式源码。可手动修改，也可让 AI 基于这份 CSS 继续改。{{accent}} 等 token 会被当前配色替换。">
                    <HelpCircle size={15} />
                  </span>
                </span>
                <textarea
                  className="css-input"
                  value={cssDraft}
                  spellCheck={false}
                  onChange={(event) => setCssDraft(event.target.value)}
                />
              </label>
            </div>
          )}
        </aside>
      </section>
    </main>
  )
}

function copyRichHtml(html: string) {
  const holder = document.createElement('div')
  holder.contentEditable = 'true'
  holder.style.position = 'fixed'
  holder.style.left = '-9999px'
  holder.style.top = '0'
  holder.innerHTML = html
  document.body.appendChild(holder)

  const range = document.createRange()
  range.selectNodeContents(holder)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)

  const ok = document.execCommand('copy')
  selection?.removeAllRanges()
  holder.remove()

  if (!ok) {
    throw new Error('复制失败')
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  const data = await response.json()
  if (!response.ok) {
    throw new Error(data?.error || '请求失败')
  }
  return data as T
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function readSavedState(): SavedState {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || '{}') as SavedState
  } catch {
    return {}
  }
}

function writeSavedState(state: SavedState) {
  localStorage.setItem(storageKey, JSON.stringify(state))
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function getError(error: unknown) {
  return error instanceof Error ? error.message : '操作失败'
}

export default App
