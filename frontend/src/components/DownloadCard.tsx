import {
  CheckCircle2,
  XCircle,
  Clock,
  Download,
  Music2,
  Video,
  X,
  Gauge,
} from 'lucide-react'

import type {
  DownloadResponse,
  DownloadStatus,
} from '../types/download'

interface DownloadCardProps {
  download: DownloadResponse
  onCancel: (id: number) => void
}

function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes <= 0) return '—'

  const units = ['Б', 'КБ', 'МБ', 'ГБ']
  let value = bytes
  let unit = 0

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }

  return `${value.toFixed(1)} ${units[unit]}`
}

function formatSpeed(speed: number | null): string {
  if (speed === null || speed <= 0) return '—'

  return `${formatBytes(speed)}/с`
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds < 0) return '—'

  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60

  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`
}

const statusLabels: Record<DownloadStatus, string> = {
  pending: 'В очереди',
  analyzing: 'Анализ',
  downloading: 'Загрузка',
  completed: 'Завершено',
  failed: 'Ошибка',
  cancelled: 'Отменено',
}

const statusColors: Record<DownloadStatus, string> = {
  pending: 'text-zinc-400',
  analyzing: 'text-blue-400',
  downloading: 'text-violet-400',
  completed: 'text-emerald-400',
  failed: 'text-red-400',
  cancelled: 'text-zinc-500',
}

export default function DownloadCard({
  download,
  onCancel,
}: DownloadCardProps) {
  const isActive =
    download.status === 'pending' ||
    download.status === 'analyzing' ||
    download.status === 'downloading'

  const isCompleted = download.status === 'completed'
  const isFailed = download.status === 'failed'

  return (
    <article className="rounded-2xl border border-white/[0.06] bg-[#111113] p-4 transition hover:border-white/[0.1]">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-400">
          {download.download_type === 'audio' ? (
            <Music2 size={22} />
          ) : (
            <Video size={22} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-medium text-zinc-100">
              {download.title || download.url}
            </h3>

            <span
              className={`shrink-0 text-xs ${statusColors[download.status]}`}
            >
              {statusLabels[download.status]}
            </span>
          </div>

          <p className="mt-1 truncate text-xs text-zinc-500">
            {download.url}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-500">
            <span className="flex items-center gap-1.5">
              <Download size={13} />
              {formatBytes(download.downloaded_bytes)}
              {download.total_bytes !== null &&
                ` / ${formatBytes(download.total_bytes)}`}
            </span>

            {download.status === 'downloading' && (
              <span className="flex items-center gap-1.5">
                <Gauge size={13} />
                {formatSpeed(download.speed)}
              </span>
            )}

            {download.eta !== null &&
              download.status === 'downloading' && (
                <span className="flex items-center gap-1.5">
                  <Clock size={13} />
                  Осталось {formatDuration(download.eta)}
                </span>
              )}

            {download.quality && (
              <span>{download.quality}p</span>
            )}

            {isCompleted && (
              <span className="flex items-center gap-1 text-emerald-400">
                <CheckCircle2 size={13} />
                Готово
              </span>
            )}

            {isFailed && (
              <span className="flex items-center gap-1 text-red-400">
                <XCircle size={13} />
                Ошибка
              </span>
            )}
          </div>

          {isFailed && download.error && (
            <p className="mt-2 break-words text-xs text-red-400/80">
              {download.error}
            </p>
          )}

          {download.file_path && isCompleted && (
            <p className="mt-2 truncate text-xs text-zinc-600">
              {download.file_path}
            </p>
          )}

          {isActive && (
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-zinc-500">
                  {download.status === 'pending'
                    ? 'Ожидание'
                    : download.status === 'analyzing'
                      ? 'Анализ ссылки'
                      : 'Загрузка файла'}
                </span>

                <span className="font-medium tabular-nums text-zinc-300">
                  {Math.round(download.progress)}%
                </span>
              </div>

              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-violet-500 transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.max(0, download.progress))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {isActive && (
          <button
            type="button"
            onClick={() => onCancel(download.id)}
            title="Отменить загрузку"
            className="rounded-lg p-2 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400"
          >
            <X size={18} />
          </button>
        )}
      </div>
    </article>
  )
}