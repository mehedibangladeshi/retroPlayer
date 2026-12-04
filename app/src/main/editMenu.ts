import type { MenuItemConstructorOptions } from 'electron'

/** Return null so non-editable targets retain their window's own context menu. */
export function editMenu(params?: {
  isEditable: boolean
  editFlags: { canCut: boolean; canCopy: boolean; canPaste: boolean; canSelectAll: boolean }
}): MenuItemConstructorOptions[] | null {
  if (!params?.isEditable) return null
  const { canCut, canCopy, canPaste, canSelectAll } = params.editFlags
  return [
    { role: 'cut', enabled: canCut },
    { role: 'copy', enabled: canCopy },
    { role: 'paste', enabled: canPaste },
    { role: 'selectAll', enabled: canSelectAll }
  ]
}
