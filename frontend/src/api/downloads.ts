import api from './client'
import type {
  DownloadAnalysis,
  DownloadCreate,
  DownloadResponse,
} from '../types/download'

export const downloadsApi = {
  async analyze(url: string): Promise<DownloadAnalysis> {
    const response = await api.post<DownloadAnalysis>(
      '/downloads/analyze',
      { url },
    )

    return response.data
  },

  async create(data: DownloadCreate): Promise<DownloadResponse> {
    const response = await api.post<DownloadResponse>(
      '/downloads',
      data,
    )

    return response.data
  },

  async getAll(): Promise<DownloadResponse[]> {
    const response = await api.get<DownloadResponse[]>('/downloads')

    return response.data
  },

  async getById(id: number): Promise<DownloadResponse> {
    const response = await api.get<DownloadResponse>(
      `/downloads/${id}`,
    )

    return response.data
  },

  async cancel(id: number): Promise<void> {
    await api.delete(`/downloads/${id}`)
  },
}