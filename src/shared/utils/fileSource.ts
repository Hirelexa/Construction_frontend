import { authedFetch } from '../auth/authedFetch'
import { downloadBlob } from './download'

/** A file the server lets the browser fetch directly from storage, for a minute or two. */
export type RemoteFile = {
  /** Shows the file in the page (an image, or a PDF frame). */
  url: string
  /** Saves the file under its own name. */
  downloadUrl: string
  contentType: string
  fileName: string
}

/**
 * A file's bytes held in the page (streamed through the API, as sensitive files always are), or a
 * short-lived direct link to it in storage (brochures, drawings, site layouts, marketing assets).
 */
export type FileSource = Blob | RemoteFile

// Told apart by its `url`, not by `instanceof Blob`: a Blob made in another window or by the
// platform's fetch is not an instance of this window's Blob.
export const isRemote = (file: FileSource): file is RemoteFile =>
  typeof (file as Partial<RemoteFile>).url === 'string'

type ApiFileLink = {
  url: string | null
  download_url: string | null
  content_type: string
  file_name: string
}

/**
 * The file for a preview or a download. The server decides how it travels: for a file that is not
 * sensitive it answers `linkPath` with a direct link, so the bytes skip our API. For a sensitive
 * file, storage without links (development), or a server that does not know the link route, the
 * answer has no link and the file is streamed through the API with `stream`, as before. A failure
 * that applies either way (still being virus-checked, no permission) shows up there too.
 */
export async function openFile(linkPath: string, stream: () => Promise<Blob>): Promise<FileSource> {
  try {
    const link = await authedFetch<ApiFileLink>(linkPath)
    if (link.url && link.download_url) {
      return {
        url: link.url,
        downloadUrl: link.download_url,
        contentType: link.content_type,
        fileName: link.file_name,
      }
    }
  } catch {
    // fall through: streaming reports the real reason if the file cannot be opened
  }
  return stream()
}

/** Save the file: a held file by the browser's download, a linked one by following its link. */
export function saveFile(fileName: string, file: FileSource): void {
  if (!isRemote(file)) return downloadBlob(fileName, file)
  const link = document.createElement('a')
  link.href = file.downloadUrl
  link.download = fileName
  link.rel = 'noopener'
  link.click()
}
