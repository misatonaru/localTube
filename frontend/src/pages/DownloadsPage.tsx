import { useMemo, useState } from 'react'
import {
  Download,
  Link,
  Loader2,
  Music2,
  Video,
  Search,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react'

import { downloadsApi } from '../api/downloads'
import { useDownloads } from '../hooks/useDownloads'
import DownloadCard from '../components/DownloadCard'

import type {
  DownloadAnalysis,
  DownloadType,
  VideoQuality,
} from '../types/download'

const supportedQualities: VideoQuality[] = [
  '360',
  '480',
  '720',
  '1080',
  '1440',
  '2160',
]

function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—'

  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60)

  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`
}

export default function DownloadsPage() {
  const {
    downloads,
    loading,
    error,
    addDownload,
    cancelDownload,
  } = useDownloads()

  const [url, setUrl] = useState('')
  const [analysis, setAnalysis] = useState<DownloadAnalysis | null>(null)
  const [downloadType, setDownloadType] = useState<DownloadType>('video')
  const [quality, setQuality] = useState<VideoQuality>('720')

  const [analyzing, setAnalyzing] = useState(false)
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const availableQualities = useMemo(
    () =>
      analysis?.qualities
        .filter((item) =>
          supportedQualities.includes(String(item) as VideoQuality),
        )
        .map(String)
        .reverse() ?? [],
    [analysis],
  )

  const activeCount = downloads.filter(
    (item) =>
      item.status === 'pending' ||
      item.status === 'analyzing' ||
      item.status === 'downloading',
  ).length

  const completedCount = downloads.filter(
    (item) => item.status === 'completed',
  ).length

  async function handleAnalyze() {
    if (!url.trim()) {
      setFormError('Вставь ссылку')
      return
    }

    setAnalyzing(true)
    setFormError(null)
    setAnalysis(null)

    try {
      const result = await downloadsApi.analyze(url.trim())

      setAnalysis(result)

      const qualities = result.qualities
        .filter((item) =>
          supportedQualities.includes(String(item) as VideoQuality),
        )
        .map(String)
        .reverse()

      if (qualities.length > 0) {
        setQuality(qualities.includes('720') ? '720' : qualities[0] as VideoQuality)
      }
    } catch (error) {
      console.error(error)
      setFormError('Не удалось получить информацию. Проверь ссылку.')
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleCreate() {
    if (!analysis) return

    setCreating(true)
    setFormError(null)

    try {
      await addDownload({
        url: url.trim(),
        download_type: downloadType,
        quality: downloadType === 'video' ? quality : null,
      })

      setUrl('')
      setAnalysis(null)
    } catch (error) {
      console.error(error)
      setFormError('Не удалось добавить загрузку в очередь')
    } finally {
      setCreating(false)
    }
  }

  async function handleCancel(id: number) {
    try {
      await cancelDownload(id)
    } catch (error) {
      console.error(error)
      setFormError('Не удалось отменить загрузку')
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-white">
          Загрузки
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Загружай видео и аудио в свою медиатеку
        </p>
      </div>

      <section className="rounded-2xl border border-white/[0.06] bg-[#111113] p-5">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-400">
            <Link size={20} />
          </div>

          <div>
            <h2 className="font-medium text-white">
              Новая загрузка
            </h2>
            <p className="text-xs text-zinc-500">
              Вставь ссылку на видео
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            value={url}
            onChange={(event) => {
              setUrl(event.target.value)
              setAnalysis(null)
              setFormError(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !analyzing) {
                void handleAnalyze()
              }
            }}
            placeholder="https://youtube.com/watch?v=..."
            className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-[#09090b] px-4 py-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-violet-500/50"
          />

          <button
            type="button"
            onClick={() => void handleAnalyze()}
            disabled={analyzing || !url.trim()}
            className="flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {analyzing ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Search size={17} />
            )}
            Анализировать
          </button>
        </div>

        {formError && (
          <div className="mt-4 flex items-center gap-2 text-sm text-red-400">
            <AlertCircle size={16} />
            {formError}
          </div>
        )}

        {analysis && (
          <div className="mt-6 border-t border-white/[0.06] pt-5">
            <div className="flex flex-col gap-5 sm:flex-row">
              {analysis.thumbnail && (
                <img
                  src={analysis.thumbnail}
                  alt=""
                  className="aspect-video w-full rounded-xl object-cover sm:w-56"
                />
              )}

              <div className="min-w-0 flex-1">
                <h3 className="font-medium text-white">
                  {analysis.title}
                </h3>

                <p className="mt-2 text-sm text-zinc-500">
                  Длительность: {formatDuration(analysis.duration)}
                </p>

                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDownloadType('video')}
                    className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm transition ${
                      downloadType === 'video'
                        ? 'border-violet-500/40 bg-violet-500/10 text-violet-300'
                        : 'border-white/[0.08] text-zinc-400 hover:bg-white/[0.04]'
                    }`}
                  >
                    <Video size={16} />
                    Видео
                  </button>

                  <button
                    type="button"
                    onClick={() => setDownloadType('audio')}
                    className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm transition ${
                      downloadType === 'audio'
                        ? 'border-violet-500/40 bg-violet-500/10 text-violet-300'
                        : 'border-white/[0.08] text-zinc-400 hover:bg-white/[0.04]'
                    }`}
                  >
                    <Music2 size={16} />
                    Аудио MP3
                  </button>
                </div>

                {downloadType === 'video' && (
                  <div className="mt-4">
                    <label className="mb-2 block text-xs text-zinc-500">
                      Качество видео
                    </label>

                    <select
                      value={quality}
                      onChange={(event) =>
                        setQuality(event.target.value as VideoQuality)
                      }
                      className="rounded-lg border border-white/[0.08] bg-[#09090b] px-3 py-2 text-sm text-white outline-none focus:border-violet-500/50"
                    >
                      {availableQualities.length > 0 ? (
                        availableQualities.map((item) => (
                          <option key={item} value={item}>
                            {item}p
                          </option>
                        ))
                      ) : (
                        <option value="360">360p</option>
                      )}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleCreate()}
                  disabled={creating}
                  className="mt-5 flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
                >
                  {creating ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <Download size={17} />
                  )}
                  Добавить в очередь
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      <section>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Очередь загрузок
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Обновляется автоматически
            </p>
          </div>

          <div className="flex gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-violet-400">
              <Clock size={14} />
              Активные: {activeCount}
            </span>

            <span className="flex items-center gap-1.5 text-emerald-400">
              <CheckCircle2 size={14} />
              Готовые: {completedCount}
            </span>
          </div>
        </div>

        {error && (
          <p className="mb-4 text-sm text-red-400">
            {error}
          </p>
        )}

        {loading && downloads.length === 0 ? (
          <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-violet-400" />
          </div>
        ) : downloads.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.08] py-16 text-center">
            <Download
              size={32}
              className="mx-auto text-zinc-700"
            />
            <p className="mt-4 text-sm text-zinc-400">
              Пока нет загрузок
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              Добавь первую ссылку выше
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {downloads.map((download) => (
              <DownloadCard
                key={download.id}
                download={download}
                onCancel={(id) => void handleCancel(id)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}