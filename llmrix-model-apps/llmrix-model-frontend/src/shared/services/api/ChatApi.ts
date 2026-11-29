import { uploadHeaders } from './_base'

const CHAT_BASE = '/api/www/chat'

export interface ChatFilePart {
  type?:     'file'
  fileId:    string
  fileName:  string
  mediaType: string
  size:      number
}

const MAX_CHAT_ATTACHMENT_BYTES = 1024 * 1024

export const CHAT_ATTACHMENT_ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,text/plain,text/markdown,text/csv,application/json'

export function validateChatAttachment(file: File): { ok: true } | { ok: false; reason: string } {
  if (!file.size || file.size > MAX_CHAT_ATTACHMENT_BYTES) {
    return { ok: false, reason: 'Files must be non-empty and no larger than 1 MB.' }
  }
  if (CHAT_ATTACHMENT_ACCEPT.split(',').includes(file.type)) return { ok: true }
  return { ok: false, reason: 'Supported formats are PNG, JPEG, GIF, WebP, TXT, Markdown, CSV, and JSON.' }
}

export async function uploadChatAttachment(file: File): Promise<ChatFilePart> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${CHAT_BASE}/message/attachment`, {
    method:  'POST',
    headers: uploadHeaders(),
    body:    form,
  })
  const json = await res.json().catch(() => ({})) as {
    code?: number
    message?: string
    data?: { fileId: string; fileName: string; mediaType: string; size: number }
  }
  if (!res.ok || (typeof json.code === 'number' && json.code !== 0) || !json.data) {
    throw new Error(json.message || `Upload failed: ${res.status}`)
  }
  return {
    type:      'file',
    fileId:    json.data.fileId,
    fileName:  json.data.fileName,
    mediaType: json.data.mediaType,
    size:      json.data.size,
  }
}
