import type { OpenDialogOptions } from 'electron'

interface PickerDirOptions {
  albumDir: string | null | undefined
  lastOpenDir: string | undefined
  exists: (dir: string) => boolean
}

export function pickerDir({ albumDir, lastOpenDir, exists }: PickerDirOptions): string | undefined {
  if (albumDir && exists(albumDir)) return albumDir
  return lastOpenDir && exists(lastOpenDir) ? lastOpenDir : undefined
}

export function imagePickOptions(options: PickerDirOptions): OpenDialogOptions {
  return {
    defaultPath: pickerDir(options),
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
  }
}
