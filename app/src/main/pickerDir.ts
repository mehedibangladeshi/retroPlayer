import type { OpenDialogOptions } from 'electron'

interface PickerDirOptions {
  albumDir: string | null | undefined
  lastOpenDir: string | undefined
  lastImageDir?: string
  exists: (dir: string) => boolean
}

export function pickerDir({ albumDir, lastOpenDir, exists }: PickerDirOptions): string | undefined {
  if (albumDir && exists(albumDir)) return albumDir
  return lastOpenDir && exists(lastOpenDir) ? lastOpenDir : undefined
}

// Photo pickers start where the last photo came from, else as pickerDir does.
export function imagePickerDir(options: PickerDirOptions): string | undefined {
  const last = options.lastImageDir
  return last && options.exists(last) ? last : pickerDir(options)
}

export function imagePickOptions(options: PickerDirOptions): OpenDialogOptions {
  return {
    defaultPath: imagePickerDir(options),
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
  }
}
