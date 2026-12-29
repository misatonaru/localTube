import { useCallback, useEffect, useState } from 'react'

import { downloadsApi } from '../api/downloads'
import type { DownloadResponse } from '../types/download'

export function useDownloads() {
  const [downloads, setDownloads] = useState<DownloadResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const data = await downloadsApi.getAll()

      setDownloads(data)
      setError(null)
    } catch (err) {
      console.error('Downloads loading error:', err)
      setError('Не удалось загрузить очередь')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()

    const interval = window.setInterval(() => {
      void refresh()
    }, 1000)

    return () => {
      window.clearInterval(interval)
    }
  }, [refresh])

  const addDownload = useCallback(
    async (
      data: Parameters<typeof downloadsApi.create>[0],
    ) => {
      const download = await downloadsApi.create(data)

      setDownloads((current) => [
        download,
        ...current.filter((item) => item.id !== download.id),
      ])

      return download
    },
    [],
  )

  const cancelDownload = useCallback(async (id: number) => {
    await downloadsApi.cancel(id)
    await refresh()
  }, [refresh])

  return {
    downloads,
    loading,
    error,
    refresh,
    addDownload,
    cancelDownload,
  }
}