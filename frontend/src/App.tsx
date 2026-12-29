
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Film,
  Image,
  Images,
  Music,
  Search,
  Settings,
  HardDrive,
  Play,
  Folder,
  FolderOpen,
  Download,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  LayoutGrid,
  List,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'

import { metadataApi } from './api/metadata'
import api from './api/client'
import MediaCard from './components/MediaCard'
import DownloadsPage from './pages/DownloadsPage'
import type { MediaFile, MediaType } from './types/media'

type FilterType = 'all' | MediaType
type PageType = 'library' | 'folders'
type SortOption =
  | 'name-asc'
  | 'name-desc'
  | 'date-new'
  | 'date-old'
  | 'size-large'
  | 'size-small'
  | 'duration-long'
  | 'duration-short'

type ViewMode = 'grid' | 'list'

interface FolderGroup {
  sourceRoot: string
  folderPath: string
  files: MediaFile[]
}

const filters: { label: string; value: FilterType }[] = [
  { label: 'Всё', value: 'all' },
  { label: 'Видео', value: 'video' },
  { label: 'Аудио', value: 'audio' },
  { label: 'Фото', value: 'image' },
  { label: 'GIF', value: 'gif' },
]

function getFolderKey(sourceRoot: string, folderPath: string) {
  return `${sourceRoot}::${folderPath}`
}

function getFolderName(group: FolderGroup) {
  if (group.folderPath) {
    return group.folderPath.split('/').pop() || group.folderPath
  }

  return group.sourceRoot
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .pop() || 'Корневая папка'
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`

  const units = ['КБ', 'МБ', 'ГБ', 'ТБ']
  let size = bytes / 1024
  let unitIndex = 0

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024
    unitIndex++
  }

  return `${size.toFixed(1)} ${units[unitIndex]}`
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '—'

  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = Math.floor(seconds % 60)

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
  }

  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`
}

function App() {
  const location = useLocation()
  const navigate = useNavigate()

  const isDownloadsPage = location.pathname === '/downloads'

  const [media, setMedia] = useState<MediaFile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [filter, setFilter] = useState<FilterType>('all')
  const [search, setSearch] = useState('')

  const [page, setPage] = useState<PageType>('library')
  const [selectedFolderKey, setSelectedFolderKey] = useState<string | null>(null)
  const [selectedMediaId, setSelectedMediaId] = useState<number | null>(null)

  const [sortBy, setSortBy] = useState<SortOption>('date-new')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')

  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadLibrary() {
      try {
        setLoading(true)
        setError(null)

        const response = await api.get<MediaFile[]>('/library/media')

        if (cancelled) return

        const files = response.data

        setMedia(files)
        setLoading(false)

        const videos = files.filter(
          (item) =>
            item.media_type === 'video' &&
            (
              item.duration === null ||
              item.width === null ||
              item.height === null
            ),
        )

        const batchSize = 3

        for (let i = 0; i < videos.length; i += batchSize) {
          if (cancelled) return

          const batch = videos.slice(i, i + batchSize)

          const results = await Promise.allSettled(
            batch.map((video) => metadataApi.getMetadata(video.id)),
          )

          if (cancelled) return

          const metadata = results
            .filter(
              (
                result,
              ): result is PromiseFulfilledResult<
                Awaited<ReturnType<typeof metadataApi.getMetadata>>
              > => result.status === 'fulfilled',
            )
            .map((result) => result.value)

          setMedia((current) =>
            current.map((item) => {
              const updated = metadata.find((meta) => meta.id === item.id)
              return updated ? { ...item, ...updated } : item
            }),
          )
        }
      } catch (err) {
        console.error('Library loading error:', err)

        if (!cancelled) {
          setError('Не удалось загрузить медиатеку')
          setLoading(false)
        }
      }
    }

    loadLibrary()

    return () => {
      cancelled = true
    }
  }, [])

  const folderGroups = useMemo(() => {
    const groups = new Map<string, FolderGroup>()

    for (const item of media) {
      const normalizedPath = item.relative_path.replace(/\\/g, '/')
      const parts = normalizedPath.split('/').filter(Boolean)

      parts.pop()

      const folderPath = parts.join('/')
      const key = getFolderKey(item.source_root, folderPath)

      if (!groups.has(key)) {
        groups.set(key, {
          sourceRoot: item.source_root,
          folderPath,
          files: [],
        })
      }

      groups.get(key)!.files.push(item)
    }

    return Array.from(groups.values()).sort((a, b) =>
      `${a.sourceRoot}/${a.folderPath}`.localeCompare(
        `${b.sourceRoot}/${b.folderPath}`,
      ),
    )
  }, [media])

  const filteredMedia = useMemo(() => {
    const query = search.toLowerCase().trim()

    return media.filter((item) => {
      const matchesType = filter === 'all' || item.media_type === filter
      const matchesSearch = item.filename.toLowerCase().includes(query)

      return matchesType && matchesSearch
    })
  }, [media, filter, search])

  const visibleMedia = useMemo(() => {
    let result = filteredMedia

    if (selectedFolderKey) {
      result = result.filter((item) => {
        const normalizedPath = item.relative_path.replace(/\\/g, '/')
        const parts = normalizedPath.split('/').filter(Boolean)

        parts.pop()

        const folderPath = parts.join('/')

        return getFolderKey(item.source_root, folderPath) === selectedFolderKey
      })
    }

    return [...result].sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return a.filename.localeCompare(b.filename)

        case 'name-desc':
          return b.filename.localeCompare(a.filename)

        case 'date-new':
          return (
            new Date(b.file_modified_at ?? 0).getTime() -
            new Date(a.file_modified_at ?? 0).getTime()
          )

        case 'date-old':
          return (
            new Date(a.file_modified_at ?? 0).getTime() -
            new Date(b.file_modified_at ?? 0).getTime()
          )

        case 'size-large':
          return b.file_size - a.file_size

        case 'size-small':
          return a.file_size - b.file_size

        case 'duration-long':
          return (b.duration ?? 0) - (a.duration ?? 0)

        case 'duration-short':
          return (a.duration ?? 0) - (b.duration ?? 0)

        default:
          return 0
      }
    })
  }, [filteredMedia, selectedFolderKey, sortBy])

  const visibleFolders = useMemo(() => {
    const query = search.toLowerCase().trim()

    if (!query) return folderGroups

    return folderGroups.filter((group) => {
      const folderName = getFolderName(group).toLowerCase()
      const fullPath = `${group.sourceRoot}/${group.folderPath}`.toLowerCase()

      return folderName.includes(query) || fullPath.includes(query)
    })
  }, [folderGroups, search])

  const counts = useMemo(() => ({
    all: media.length,
    video: media.filter((item) => item.media_type === 'video').length,
    audio: media.filter((item) => item.media_type === 'audio').length,
    image: media.filter((item) => item.media_type === 'image').length,
    gif: media.filter((item) => item.media_type === 'gif').length,
  }), [media])

  const selectedFolder = folderGroups.find(
    (group) =>
      getFolderKey(group.sourceRoot, group.folderPath) === selectedFolderKey,
  ) ?? null

  const selectedMedia = media.find(
    (item) => item.id === selectedMediaId,
  ) ?? null

  const selectedIndex = visibleMedia.findIndex(
    (item) => item.id === selectedMediaId,
  )

  function handleMediaClick(item: MediaFile) {
    setSelectedMediaId(item.id)
  }

  function openFolder(group: FolderGroup) {
    navigate('/')
    setSelectedFolderKey(getFolderKey(group.sourceRoot, group.folderPath))
    setPage('library')
    setSearch('')
  }

  function openFolders() {
    navigate('/')
    setPage('folders')
    setSelectedFolderKey(null)
    setSearch('')
  }

  function openLibrary() {
    navigate('/')
    setPage('library')
    setSelectedFolderKey(null)
    setFilter('all')
    setSearch('')
  }

  function closeViewer() {
    setSelectedMediaId(null)
  }

  function showPrevious() {
    if (visibleMedia.length === 0 || selectedIndex < 0) return

    const previousIndex =
      (selectedIndex - 1 + visibleMedia.length) % visibleMedia.length

    setSelectedMediaId(visibleMedia[previousIndex].id)
  }

  function showNext() {
    if (visibleMedia.length === 0 || selectedIndex < 0) return

    const nextIndex = (selectedIndex + 1) % visibleMedia.length

    setSelectedMediaId(visibleMedia[nextIndex].id)
  }

  useEffect(() => {
    if (!selectedMedia) return

    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return
      }

      if (event.key === 'Escape') {
        closeViewer()
        return
      }

      if (
        selectedMedia?.media_type === 'video' &&
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
      ) {
        event.preventDefault()

        const video = videoRef.current
        if (!video) return

        const step = event.key === 'ArrowLeft' ? -5 : 5
        const nextTime = Math.max(0, video.currentTime + step)

        video.currentTime = Number.isFinite(video.duration)
          ? Math.min(nextTime, video.duration)
          : nextTime

        return
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        showPrevious()
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault()
        showNext()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [selectedMedia, selectedIndex, visibleMedia])

  function getMediaUrl(item: MediaFile) {
    if (item.media_type === 'video') {
      return `/api/library/media/${item.id}/stream`
    }

    if (item.media_type === 'audio') {
      return `/api/library/media/${item.id}/audio`
    }

    return `/api/library/media/${item.id}/file`
  }

  function selectFilter(value: FilterType) {
    navigate('/')
    setFilter(value)
    setPage('library')
    setSelectedFolderKey(null)
  }

  function renderMediaItems(items: MediaFile[]) {
    if (viewMode === 'grid') {
      return (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <MediaCard
              key={item.id}
              media={item}
              onClick={handleMediaClick}
            />
          ))}
        </div>
      )
    }

    return (
      <div className="overflow-hidden rounded-xl border border-zinc-800">
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => handleMediaClick(item)}
            className="flex w-full items-center gap-4 border-b border-zinc-800 bg-zinc-900/50 p-3 text-left transition last:border-b-0 hover:bg-zinc-800/80"
          >
            <img
              src={`/api/library/media/${item.id}/thumbnail`}
              alt=""
              className="h-16 w-24 shrink-0 rounded-lg bg-zinc-800 object-cover"
            />

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-zinc-100">
                {item.filename}
              </p>

              <p className="mt-1 truncate text-xs text-zinc-500">
                {item.relative_path}
              </p>

              <div className="mt-2 flex flex-wrap gap-3 text-xs text-zinc-500">
                <span>{formatFileSize(item.file_size)}</span>

                {(item.media_type === 'video' || item.media_type === 'audio') && (
                  <span>{formatDuration(item.duration)}</span>
                )}

                {item.width && item.height && (
                  <span>{item.width} × {item.height}</span>
                )}
              </div>
            </div>

            <span className="shrink-0 rounded-md bg-zinc-800 px-2 py-1 text-[10px] uppercase text-zinc-400">
              {item.media_type}
            </span>
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-[#09090b] text-zinc-100">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-zinc-800 bg-[#0d0d10] p-5 md:flex">
        <div className="mb-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600">
            <Play size={22} fill="white" />
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-tight">LocalTube</h1>
            <p className="text-xs text-zinc-500">Personal media server</p>
          </div>
        </div>

        <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-zinc-600">
          Библиотека
        </p>

        <nav className="space-y-1">
          <button
            onClick={openLibrary}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
              !isDownloadsPage && page === 'library' && !selectedFolderKey
                ? 'bg-violet-600/15 text-violet-400'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <HardDrive size={18} />
            Всё медиа
            <span className="ml-auto text-xs">{counts.all}</span>
          </button>

          <button
            onClick={openFolders}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
              !isDownloadsPage && page === 'folders'
                ? 'bg-violet-600/15 text-violet-400'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Folder size={18} />
            Папки
            <span className="ml-auto text-xs">{folderGroups.length}</span>
          </button>

          <button
            onClick={() => navigate('/downloads')}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
              isDownloadsPage
                ? 'bg-violet-600/15 text-violet-400'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Download size={18} />
            Загрузки
          </button>

          <div className="my-4 border-t border-zinc-800" />

          <button
            onClick={() => selectFilter('video')}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
              !isDownloadsPage && filter === 'video'
                ? 'bg-violet-600/15 text-violet-400'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Film size={18} />
            Видео
            <span className="ml-auto text-xs">{counts.video}</span>
          </button>

          <button
            onClick={() => selectFilter('audio')}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
              !isDownloadsPage && filter === 'audio'
                ? 'bg-violet-600/15 text-violet-400'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Music size={18} />
            Аудио
            <span className="ml-auto text-xs">{counts.audio}</span>
          </button>

          <button
            onClick={() => selectFilter('image')}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
              !isDownloadsPage && filter === 'image'
                ? 'bg-violet-600/15 text-violet-400'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Image size={18} />
            Фото
            <span className="ml-auto text-xs">{counts.image}</span>
          </button>

          <button
            onClick={() => selectFilter('gif')}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
              !isDownloadsPage && filter === 'gif'
                ? 'bg-violet-600/15 text-violet-400'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Images size={18} />
            GIF
            <span className="ml-auto text-xs">{counts.gif}</span>
          </button>
        </nav>

        <div className="mt-auto">
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-500 transition hover:bg-zinc-800 hover:text-white">
            <Settings size={18} />
            Настройки
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 md:ml-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-zinc-800 bg-[#09090b]/90 px-5 backdrop-blur-xl md:px-8">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">
              {isDownloadsPage
                ? 'Загрузки'
                : page === 'folders'
                  ? 'Каталог папок'
                  : selectedFolder
                    ? getFolderName(selectedFolder)
                    : 'Медиатека'}
            </h2>
          </div>

          {!isDownloadsPage && (
            <div className="relative w-full max-w-sm">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={page === 'folders'
                  ? 'Поиск папок...'
                  : 'Поиск по библиотеке...'}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-2 pl-10 pr-4 text-sm outline-none transition placeholder:text-zinc-600 focus:border-violet-500"
              />
            </div>
          )}
        </header>

        <div className="p-5 md:p-8">
          {isDownloadsPage ? (
            <DownloadsPage />
          ) : page === 'folders' ? (
            <>
              <div className="mb-8">
                <p className="text-sm text-zinc-500">Твоя коллекция</p>
                <h2 className="mt-1 text-3xl font-bold tracking-tight">
                  Каталог папок
                </h2>
                <p className="mt-2 text-sm text-zinc-500">
                  {folderGroups.length} папок · {counts.all} файлов
                </p>
              </div>

              {loading && (
                <div className="py-20 text-center text-zinc-500">
                  Загружаем папки...
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-5 text-sm text-red-400">
                  {error}
                </div>
              )}

              {!loading && !error && visibleFolders.length === 0 && (
                <div className="py-20 text-center">
                  <Folder size={40} className="mx-auto mb-4 text-zinc-700" />
                  <h3 className="font-medium text-zinc-300">
                    Папки не найдены
                  </h3>
                </div>
              )}

              {!loading && !error && visibleFolders.length > 0 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {visibleFolders.map((group) => (
                    <button
                      key={getFolderKey(group.sourceRoot, group.folderPath)}
                      onClick={() => openFolder(group)}
                      className="group flex min-w-0 items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 text-left transition hover:-translate-y-1 hover:border-violet-500/60 hover:bg-zinc-800"
                    >
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-600/15 text-violet-400 transition group-hover:bg-violet-600 group-hover:text-white">
                        <FolderOpen size={25} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-semibold text-zinc-100">
                          {getFolderName(group)}
                        </h3>

                        <p className="mt-1 truncate text-xs text-zinc-500">
                          {group.sourceRoot}
                          {group.folderPath && `/${group.folderPath}`}
                        </p>

                        <p className="mt-2 text-xs text-zinc-400">
                          {group.files.length} файлов
                        </p>
                      </div>

                      <ChevronRight
                        size={18}
                        className="shrink-0 text-zinc-600 transition group-hover:translate-x-1 group-hover:text-violet-400"
                      />
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              {selectedFolder && (
                <div className="mb-6">
                  <button
                    onClick={openFolders}
                    className="mb-5 flex items-center gap-2 text-sm text-zinc-400 transition hover:text-white"
                  >
                    <ArrowLeft size={17} />
                    Назад к папкам
                  </button>

                  <p className="truncate text-sm text-zinc-500">
                    {selectedFolder.sourceRoot}
                    {selectedFolder.folderPath && `/${selectedFolder.folderPath}`}
                  </p>
                </div>
              )}

              <div className="mb-8">
                <p className="text-sm text-zinc-500">
                  {selectedFolder ? 'Содержимое папки' : 'Твоя коллекция'}
                </p>

                <h2 className="mt-1 text-3xl font-bold tracking-tight">
                  {selectedFolder
                    ? getFolderName(selectedFolder)
                    : 'Исследуй медиа'}
                </h2>

                <p className="mt-2 text-sm text-zinc-500">
                  {visibleMedia.length} файлов
                </p>
              </div>

              <div className="mb-6 flex flex-wrap gap-2">
                {filters.map((item) => (
                  <button
                    key={item.value}
                    onClick={() => setFilter(item.value)}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                      filter === item.value
                        ? 'bg-violet-600 text-white'
                        : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-zinc-500">
                  Найдено{' '}
                  <span className="font-semibold text-zinc-200">
                    {visibleMedia.length}
                  </span>
                  {' '}из {media.length} файлов
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sortBy}
                    onChange={(event) =>
                      setSortBy(event.target.value as SortOption)
                    }
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-300 outline-none focus:border-violet-500"
                  >
                    <option value="date-new">Сначала новые</option>
                    <option value="date-old">Сначала старые</option>
                    <option value="name-asc">Имя: А–Я</option>
                    <option value="name-desc">Имя: Я–А</option>
                    <option value="size-large">Сначала большие</option>
                    <option value="size-small">Сначала маленькие</option>
                    <option value="duration-long">Длинные видео</option>
                    <option value="duration-short">Короткие видео</option>
                  </select>

                  <div className="flex rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                    <button
                      onClick={() => setViewMode('grid')}
                      title="Сетка"
                      className={`rounded-md p-2 transition ${
                        viewMode === 'grid'
                          ? 'bg-violet-600 text-white'
                          : 'text-zinc-500 hover:text-white'
                      }`}
                    >
                      <LayoutGrid size={17} />
                    </button>

                    <button
                      onClick={() => setViewMode('list')}
                      title="Список"
                      className={`rounded-md p-2 transition ${
                        viewMode === 'list'
                          ? 'bg-violet-600 text-white'
                          : 'text-zinc-500 hover:text-white'
                      }`}
                    >
                      <List size={17} />
                    </button>
                  </div>
                </div>
              </div>

              {loading && (
                <div className="py-20 text-center text-zinc-500">
                  Загружаем медиатеку...
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-5 text-sm text-red-400">
                  {error}
                </div>
              )}

              {!loading && !error && visibleMedia.length === 0 && (
                <div className="py-20 text-center">
                  <Images size={40} className="mx-auto mb-4 text-zinc-700" />
                  <h3 className="font-medium text-zinc-300">
                    Ничего не найдено
                  </h3>
                  <p className="mt-2 text-sm text-zinc-500">
                    Попробуй изменить фильтр или поисковый запрос.
                  </p>
                </div>
              )}

              {!loading && !error && visibleMedia.length > 0 && (
                <div className="space-y-10">
                  {selectedFolder ? (
                    renderMediaItems(visibleMedia)
                  ) : (
                    folderGroups.map((group) => {
                      const groupFiles = visibleMedia.filter((item) =>
                        group.files.some((file) => file.id === item.id),
                      )

                      if (groupFiles.length === 0) return null

                      return (
                        <section
                          key={getFolderKey(group.sourceRoot, group.folderPath)}
                        >
                          <div className="mb-4 flex items-center justify-between border-b border-zinc-800 pb-3">
                            <div className="min-w-0">
                              <h3 className="flex items-center gap-2 text-lg font-semibold">
                                <Folder
                                  size={19}
                                  className="shrink-0 text-violet-400"
                                />
                                <span className="truncate">
                                  {getFolderName(group)}
                                </span>
                              </h3>

                              <p className="mt-1 truncate text-xs text-zinc-500">
                                {group.sourceRoot}
                                {group.folderPath && `/${group.folderPath}`}
                              </p>
                            </div>

                            <span className="ml-3 shrink-0 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs text-zinc-400">
                              {groupFiles.length} файлов
                            </span>
                          </div>

                          {renderMediaItems(groupFiles)}
                        </section>
                      )
                    })
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {selectedMedia && !isDownloadsPage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-3 backdrop-blur-sm sm:p-6"
          onClick={closeViewer}
        >
          <div
            className="relative flex max-h-full w-full max-w-6xl flex-col"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-medium text-white sm:text-base">
                  {selectedMedia.filename}
                </h2>

                <p className="mt-1 text-xs text-zinc-500">
                  {selectedIndex >= 0
                    ? `${selectedIndex + 1} из ${visibleMedia.length}`
                    : 'Медиа'}
                </p>
              </div>

              <button
                onClick={closeViewer}
                className="shrink-0 rounded-lg bg-zinc-800 p-2 text-zinc-300 transition hover:bg-zinc-700 hover:text-white"
                title="Закрыть"
              >
                <X size={22} />
              </button>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-black">
              {selectedMedia.media_type === 'video' ? (
                <video
                  ref={videoRef}
                  key={selectedMedia.id}
                  src={getMediaUrl(selectedMedia)}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[75vh] w-full object-contain"
                >
                  Твой браузер не поддерживает воспроизведение видео.
                </video>
              ) : selectedMedia.media_type === 'audio' ? (
                <div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-900 p-8">
                  <Music size={64} className="mx-auto mb-6 text-violet-400" />

                  <h3 className="mb-6 text-center font-medium text-white">
                    {selectedMedia.filename}
                  </h3>

                  <audio
                    key={selectedMedia.id}
                    src={getMediaUrl(selectedMedia)}
                    controls
                    autoPlay
                    className="w-full"
                  >
                    Твой браузер не поддерживает воспроизведение аудио.
                  </audio>
                </div>
              ) : (
                <img
                  key={selectedMedia.id}
                  src={getMediaUrl(selectedMedia)}
                  alt={selectedMedia.filename}
                  className="max-h-[80vh] max-w-full object-contain"
                />
              )}

              {visibleMedia.length > 1 && (
                <>
                  <button
                    onClick={showPrevious}
                    className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-violet-600"
                    title="Предыдущий файл"
                  >
                    <ChevronLeft size={26} />
                  </button>

                  <button
                    onClick={showNext}
                    className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-violet-600"
                    title="Следующий файл"
                  >
                    <ChevronRight size={26} />
                  </button>
                </>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
              <span className="truncate">
                {selectedMedia.relative_path}
              </span>

              <span className="ml-3 shrink-0 uppercase">
                {selectedMedia.media_type}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
