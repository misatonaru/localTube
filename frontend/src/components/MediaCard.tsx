import { Film, Image as ImageIcon, Play } from 'lucide-react'
import type { MediaFile } from '../types/media'
import { libraryApi } from '../api/library'

interface MediaCardProps {
  media: MediaFile
  onClick: (media: MediaFile) => void
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return ''

  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }

  return `${minutes}:${String(secs).padStart(2, '0')}`
}

function formatResolution(media: MediaFile): string {
  if (!media.width || !media.height) return ''

  return `${media.width}×${media.height}`
}

export default function MediaCard({ media, onClick }: MediaCardProps) {
  const isVideo = media.media_type === 'video'

  return (
    <button
      onClick={() => onClick(media)}
      className="group min-w-0 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/70 text-left transition hover:-translate-y-1 hover:border-zinc-600 hover:bg-zinc-800"
    >
      <div className="relative aspect-video overflow-hidden bg-zinc-800">
        <img
          src={libraryApi.getThumbnailUrl(media.id)}
          alt={media.filename}
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />

        <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/30">
          <div className="flex h-12 w-12 scale-75 items-center justify-center rounded-full bg-white/90 text-black opacity-0 transition group-hover:scale-100 group-hover:opacity-100">
            {isVideo ? <Play size={22} fill="currentColor" /> : <ImageIcon size={22} />}
          </div>
        </div>

        {isVideo && media.duration !== null && (
          <span className="absolute bottom-2 right-2 rounded bg-black/80 px-2 py-1 text-xs font-medium text-white">
            {formatDuration(media.duration)}
          </span>
        )}

        <span className="absolute left-2 top-2 rounded bg-black/70 p-1.5 text-white">
          {isVideo ? <Film size={14} /> : <ImageIcon size={14} />}
        </span>
      </div>

      <div className="p-3">
        <h3 className="truncate text-sm font-medium text-zinc-100">
          {media.filename}
        </h3>

        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
          <span className="truncate">{media.relative_path}</span>
          <span className="shrink-0">{formatResolution(media)}</span>
        </div>
      </div>
    </button>
  )
}