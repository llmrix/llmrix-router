import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  KeyRound, Copy, Check, Terminal, ArrowRight, BookOpen, Layers,
  MessageSquare, Eye, Image as ImageIcon, AudioLines, Shield, Zap,
} from 'lucide-react'
import { useLocation } from 'wouter'
import { toast } from 'sonner'
import {
  fetchOpenPlatformOverview,
  type OpenPlatformOverview,
  type OpenPlatformRoute,
} from '@llmrix/shared/services/api'
import { useAuthStore, openLoginModal } from '@llmrix/shared/store/authStore'
import type { ModelsLocale } from '../i18n/locales/zh-CN'
import { useTranslations } from '../i18n/useTranslations'

type ModelDoc = {
  id: string
  title: string
  category: string
  blurb: string
  endpoint: string
  method: string
  request: string
  response: string
  icon: React.ReactNode
}

type OpenPlatformLocale = ModelsLocale['openPlatform']

function CopyButton({ text, id, copied, onCopy, copiedLabel, copyLabel }: {
  text: string
  id: string
  copied: string | null
  onCopy: (text: string, id: string) => void
  copiedLabel: string
  copyLabel: string
}) {
  return (
    <button
      type="button"
      onClick={() => onCopy(text, id)}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-gray-400 hover:bg-white/5 hover:text-gray-200"
    >
      {copied === id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      {copied === id ? copiedLabel : copyLabel}
    </button>
  )
}

function CodeBlock({
  code, copyId, copied, onCopy, label, copiedLabel, copyLabel,
}: {
  code: string
  copyId: string
  copied: string | null
  onCopy: (text: string, id: string) => void
  label?: string
  copiedLabel: string
  copyLabel: string
}) {
  return (
    <div className="overflow-hidden rounded-md border border-white/10 bg-[#0b1220]">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">{label ?? 'JSON'}</span>
        <CopyButton text={code} id={copyId} copied={copied} onCopy={onCopy} copiedLabel={copiedLabel} copyLabel={copyLabel} />
      </div>
      <pre className="custom-scrollbar max-h-[320px] overflow-auto p-3 text-[12px] leading-relaxed text-emerald-300/90 whitespace-pre-wrap break-all">
        {code}
      </pre>
    </div>
  )
}

function buildModelDefs(): Omit<ModelDoc, 'request' | 'response' | 'endpoint'>[] {
  return [
    { id: 'llmrix-chat', title: 'Chat', category: 'chat', blurb: 'chat', method: 'POST', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'llmrix-vision', title: 'Vision', category: 'vision', blurb: 'vision', method: 'POST', icon: <Eye className="h-4 w-4" /> },
    { id: 'llmrix-image', title: 'Image', category: 'image', blurb: 'image', method: 'POST', icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'llmrix-audio', title: 'Audio', category: 'audio', blurb: 'audio', method: 'POST', icon: <AudioLines className="h-4 w-4" /> },
  ]
}

function buildModelDocs(
  baseUrl: string,
  productRoutes: OpenPlatformRoute[],
  platformLabels: OpenPlatformLocale,
): ModelDoc[] {
  const list = productRoutes ?? []
  const byId = new Map(list.map(r => [r.id, r]))
  const defs = buildModelDefs()

  return defs
    .filter(d => byId.has(d.id) || list.length === 0)
    .map(d => {
      const meta = byId.get(d.id)
      const categoryKey = d.category as keyof typeof platformLabels.categories
      const blurbKey = d.blurb as keyof typeof platformLabels.blurbs
      return {
        ...d,
        title: meta?.title || d.title,
        category: platformLabels.categories[categoryKey] || d.category,
        blurb: platformLabels.blurbs[blurbKey] || d.blurb,
        endpoint: `${baseUrl}/chat/completions`,
        request: requestExample(d.id, platformLabels),
        response: responseExample(d.id, platformLabels),
      }
    })
}

function requestExample(model: string, platformLabels: OpenPlatformLocale): string {
  switch (model) {
    case 'llmrix-vision':
      return JSON.stringify({
        model: 'llmrix-vision',
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: platformLabels.examples.visionUser },
            { type: 'image_url', image_url: { url: 'https://example.com/screenshot.png' } },
          ],
        }],
        stream: false,
        temperature: 0.2,
      }, null, 2)
    case 'llmrix-image':
      return JSON.stringify({
        model: 'llmrix-image',
        messages: [{
          role: 'user',
          content: platformLabels.examples.imageUser,
        }],
        stream: false,
      }, null, 2)
    case 'llmrix-audio':
      return JSON.stringify({
        model: 'llmrix-audio',
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: platformLabels.examples.audioUser },
            {
              type: 'input_audio',
              input_audio: {
                data: '<base64-audio>',
                format: 'wav',
              },
            },
          ],
        }],
        stream: false,
      }, null, 2)
    default:
      return JSON.stringify({
        model: 'llmrix-chat',
        messages: [
          { role: 'system', content: 'You are a helpful assistant.' },
          { role: 'user', content: platformLabels.examples.chatUser },
        ],
        stream: false,
        temperature: 0.7,
      }, null, 2)
  }
}

function responseExample(model: string, platformLabels: OpenPlatformLocale): string {
  const base = {
    id: 'chatcmpl-llmrix-demo',
    object: 'chat.completion',
    created: 1710000000,
    model,
    choices: [{
      index: 0,
      message: {
        role: 'assistant',
        content: model === 'llmrix-image'
          ? '![generated](https://cdn.example.com/gen/abc.png)'
          : platformLabels.examples.responseText,
      },
      finish_reason: 'stop',
    }],
    usage: {
      prompt_tokens: 42,
      completion_tokens: 86,
      total_tokens: 128,
    },
  }
  return JSON.stringify(base, null, 2)
}

export function OpenPlatformPage() {
  const user = useAuthStore(s => s.user)
  const [, navigate] = useLocation()
  const platformLabels = useTranslations('openPlatform')
  const [overview, setOverview] = useState<OpenPlatformOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState<string | null>(null)
  const [activeModel, setActiveModel] = useState('llmrix-chat')

  const load = useCallback(async () => {
    if (!user) {
      setOverview(null)
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const ov = await fetchOpenPlatformOverview()
      if (!ov) {
        setOverview(null)
        return
      }
      setOverview(ov)
      const first = ov.productRoutes?.[0]?.id || ov.defaultRoute || 'llmrix-chat'
      setActiveModel(first)
    } catch (e) {
      setOverview(null)
      toast.error(e instanceof Error ? e.message : platformLabels.loadFailed)
    } finally {
      setLoading(false)
    }
  }, [user, platformLabels.loadFailed])

  useEffect(() => { void load() }, [load])

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied(null), 1600)
      toast.success(platformLabels.copied)
    } catch {
      toast.error(platformLabels.copyFailed)
    }
  }

  const baseUrl = overview?.baseUrl ?? 'https://api.llmrix.com/api/v1'
  const productRoutes: OpenPlatformRoute[] = overview?.productRoutes?.length
    ? overview.productRoutes
    : (overview?.routes ?? []).filter(r => r?.product !== false && String(r?.id || '').startsWith('llmrix-'))

  const modelDocs = useMemo(
    () => buildModelDocs(baseUrl, productRoutes, platformLabels),
    [baseUrl, productRoutes, platformLabels],
  )
  const currentDoc = modelDocs.find(m => m.id === activeModel) ?? modelDocs[0]

  const quickstart = useMemo(() => `from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}",
    api_key="sk-your-api-key",
)

resp = client.chat.completions.create(
    model="${overview?.defaultRoute ?? 'llmrix-chat'}",
    messages=[{"role": "user", "content": "Hello, LLMRix Models"}],
)
print(resp.choices[0].message.content)`, [baseUrl, overview?.defaultRoute])

  if (!user) {
    return (
      <div className="flex h-full items-center justify-center bg-gray-50 px-4 dark:bg-gray-950">
        <div className="max-w-md text-center">
          <BookOpen className="mx-auto mb-4 h-10 w-10 text-primary" />
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">{platformLabels.title}</h2>
          <p className="mt-2 text-sm text-gray-500">{platformLabels.loginHint}</p>
          <button
            type="button"
            onClick={() => openLoginModal()}
            className="mt-6 rounded-md bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-gray-900"
          >
            {platformLabels.loginContinue}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="custom-scrollbar h-full overflow-y-auto bg-gray-50 px-4 py-10 dark:bg-gray-950 sm:px-8">
      <div className="mx-auto max-w-5xl">
        {/* Hero */}
        <div className="mb-8">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em] text-primary">LLMRix Official Models</p>
          <h2 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
            {platformLabels.title}
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-gray-500">
            {platformLabels.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/models/api-keys')}
          className="mb-8 flex w-full items-center justify-between gap-3 rounded-md border border-primary/20 bg-primary/[0.06] px-4 py-3.5 text-left transition-colors hover:bg-primary/10"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/15">
              <KeyRound className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900 dark:text-white">{platformLabels.getApiKey}</p>
              <p className="text-xs text-gray-500">{platformLabels.authSeparated}</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-primary" />
        </button>

        {/* Provider facts */}
        <div className="mb-10 grid gap-3 sm:grid-cols-3">
          {[
            { label: 'Base URL', value: loading ? '—' : baseUrl, copy: baseUrl, icon: <Zap className="h-3.5 w-3.5" /> },
            { label: platformLabels.auth, value: overview?.authHeader ?? 'Authorization: Bearer sk-…', icon: <Shield className="h-3.5 w-3.5" /> },
            { label: platformLabels.defaultModel, value: loading ? '—' : (overview?.defaultRoute ?? 'llmrix-chat'), copy: overview?.defaultRoute, icon: <Layers className="h-3.5 w-3.5" /> },
          ].map(card => (
            <div key={card.label} className="rounded-md border border-black/[0.06] bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                <span className="inline-flex items-center gap-1.5">{card.icon}{card.label}</span>
                {card.copy ? (
                  <button type="button" onClick={() => void handleCopy(card.copy!, `meta-${card.label}`)} className="rounded p-1 hover:bg-gray-100 dark:hover:bg-white/10">
                    {copied === `meta-${card.label}` ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                ) : null}
              </div>
              <p className="break-all font-mono text-sm font-semibold text-gray-900 dark:text-white">{card.value}</p>
            </div>
          ))}
        </div>

        {/* Access */}
        <section className="mb-10">
          <div className="mb-4 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" />
            <h3 className="text-base font-bold text-gray-900 dark:text-white">{platformLabels.accessMethod}</h3>
          </div>
          <div className="space-y-3 rounded-md border border-black/[0.06] bg-white p-5 text-sm leading-relaxed text-gray-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-300">
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              <li>{platformLabels.accessStep1}</li>
              <li>{platformLabels.accessStep2}</li>
              <li>{platformLabels.accessStep3}</li>
            </ol>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs text-gray-500">
              <li>{platformLabels.endpointChat}</li>
              <li>{platformLabels.endpointModels}</li>
              <li>{platformLabels.endpointStream}</li>
            </ul>
            {overview?.endpoints?.length ? (
              <div className="mt-4 overflow-hidden rounded-md border border-gray-100 dark:border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-[11px] uppercase tracking-wide text-gray-400 dark:bg-white/[0.04]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Method</th>
                      <th className="px-3 py-2 font-semibold">Path</th>
                      <th className="px-3 py-2 font-semibold">{platformLabels.colDesc}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.endpoints.map(ep => (
                      <tr key={ep.path} className="border-t border-gray-100 dark:border-white/5">
                        <td className="px-3 py-2 font-mono font-bold text-primary">{ep.method}</td>
                        <td className="px-3 py-2 font-mono text-gray-800 dark:text-gray-200">{ep.path}</td>
                        <td className="px-3 py-2 text-gray-500">{ep.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </section>

        {/* Model catalog */}
        <section className="mb-10">
          <div className="mb-4 flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            <h3 className="text-base font-bold text-gray-900 dark:text-white">{platformLabels.modelCatalog}</h3>
          </div>
          <p className="mb-4 text-xs text-gray-500">
            {platformLabels.modelParamHint}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {modelDocs.map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveModel(m.id)}
                className={`rounded-md border p-4 text-left transition-colors ${
                  activeModel === m.id
                    ? 'border-primary/40 bg-primary/[0.06] shadow-sm'
                    : 'border-black/[0.06] bg-white hover:border-primary/20 dark:border-white/10 dark:bg-white/[0.03]'
                }`}
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-md ${
                    activeModel === m.id ? 'bg-primary text-white' : 'bg-gray-100 text-gray-500 dark:bg-white/10'
                  }`}>
                    {m.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{m.title}</p>
                    <p className="font-mono text-[11px] text-primary">{m.id}</p>
                  </div>
                  {overview?.defaultRoute === m.id ? (
                    <span className="ml-auto rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">default</span>
                  ) : null}
                </div>
                <p className="text-xs leading-relaxed text-gray-500">{m.blurb}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Per-model API examples */}
        {currentDoc ? (
          <section className="mb-10">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-primary" />
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  {currentDoc.title} · {platformLabels.apiIoSuffix}
                </h3>
              </div>
              <p className="font-mono text-xs text-gray-400">
                <span className="font-bold text-primary">{currentDoc.method}</span>{' '}
                {currentDoc.endpoint}
              </p>
            </div>

            <div className="mb-3 rounded-md border border-black/[0.06] bg-white px-4 py-3 text-xs text-gray-500 dark:border-white/10 dark:bg-white/[0.03]">
              {platformLabels.headerLabel}<code className="text-gray-800 dark:text-gray-200">Authorization: Bearer sk-…</code>
              {' · '}
              <code className="text-gray-800 dark:text-gray-200">Content-Type: application/json</code>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Request body</p>
                <CodeBlock
                  code={currentDoc.request}
                  copyId={`req-${currentDoc.id}`}
                  copied={copied}
                  onCopy={(t, id) => void handleCopy(t, id)}
                  label="Request"
                  copiedLabel={platformLabels.copied}
                  copyLabel={platformLabels.copy}
                />
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Response example</p>
                <CodeBlock
                  code={currentDoc.response}
                  copyId={`res-${currentDoc.id}`}
                  copied={copied}
                  onCopy={(t, id) => void handleCopy(t, id)}
                  label="Response 200"
                  copiedLabel={platformLabels.copied}
                  copyLabel={platformLabels.copy}
                />
              </div>
            </div>
          </section>
        ) : null}

        {/* SDK quickstart */}
        <section className="mb-8">
          <div className="mb-4 flex items-center gap-2">
            <Terminal className="h-4 w-4 text-primary" />
            <h3 className="text-base font-bold text-gray-900 dark:text-white">{platformLabels.sdkQuickstart}</h3>
          </div>
          <CodeBlock
            code={quickstart}
            copyId="sdk-py"
            copied={copied}
            onCopy={(t, id) => void handleCopy(t, id)}
            label="Python · openai"
            copiedLabel={platformLabels.copied}
            copyLabel={platformLabels.copy}
          />
          <p className="mt-3 text-xs text-gray-400">
            {platformLabels.sdkHint}
          </p>
        </section>
      </div>
    </div>
  )
}
