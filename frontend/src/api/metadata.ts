import api from './client'

export interface MediaMetadata {
  id: number
  duration: number | null
  width: number | null
  height: number | null
  fps?: string | null
  video_codec?: string | null
}

export const metadataApi = {
  async getMetadata(id: number): Promise<MediaMetadata> {
    const response = await api.get<MediaMetadata>(
      `/library/media/${id}/metadata`,
    )

    return response.data
  },
}