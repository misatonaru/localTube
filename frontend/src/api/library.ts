import api from './client'
import type { MediaFile, MediaType } from '../types/media'

export const libraryApi = {
  async getMedia(mediaType?: MediaType): Promise<MediaFile[]> {
    const response = await api.get<MediaFile[]>('/library/media', {
      params: mediaType
        ? { media_type: mediaType }
        : undefined,
    })

    return response.data
  },

  getThumbnailUrl(id: number): string {
    return `/api/library/media/${id}/thumbnail`
  },

  getStreamUrl(id: number): string {
    return `/api/library/media/${id}/stream`
  },
}