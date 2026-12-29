export type MediaType = 'video' | 'audio' | 'image' | 'gif'

export interface MediaFile {
  id: number
  path: string
  source_root: string
  relative_path: string
  filename: string
  extension: string
  media_type: MediaType
  mime_type: string
  file_size: number
  duration: number | null
  width: number | null
  height: number | null
  thumbnail_path: string | null
  is_available: boolean
  file_modified_at: string | null
  created_at: string
  updated_at: string
}