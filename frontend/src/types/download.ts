export type DownloadType = 'video' | 'audio'

export type DownloadStatus =
  | 'pending'
  | 'analyzing'
  | 'downloading'
  | 'completed'
  | 'failed'
  | 'cancelled'

export type VideoQuality = '360' | '480' | '720' | '1080' | '1440' | '2160'

export interface DownloadCreate {
  url: string
  download_type: DownloadType
  quality?: VideoQuality | null
}

export interface DownloadResponse {
  id: number
  url: string
  title: string | null
  download_type: DownloadType
  quality: VideoQuality | null
  status: DownloadStatus
  progress: number
  downloaded_bytes: number
  total_bytes: number | null
  speed: number | null
  eta: number | null
  file_path: string | null
  error: string | null
  created_at: string
  started_at: string | null
  completed_at: string | null
}

export interface DownloadAnalysis {
  title: string
  thumbnail: string | null
  duration: number | null
  qualities: number[]
}