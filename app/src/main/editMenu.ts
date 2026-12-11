import type { MenuItemConstructorOptions } from 'electron'

/** Return null so non-editable targets retain their window's own context menu. */
export function editMenu(params?: {
  isEditable: boolean
  editFlags: { canCut: boolean; canCopy: boolean; canPaste: boolean; canSelectAll: boolean }
}, target?: { cut(): void; copy(): void; paste(): void; selectAll(): void }): MenuItemConstructorOptions[] | null {
  if (!params?.isEditable) return null
  const { canCut, canCopy, canPaste, canSelectAll } = params.editFlags
  // With a target the item acts on that window's contents, not on whichever window the OS says has focus.
  const item = (role: 'cut' | 'copy' | 'paste' | 'selectAll', enabled: boolean): MenuItemConstructorOptions =>
    target ? { role, enabled, click: () => target[role]() } : { role, enabled }
  return [item('cut', canCut), item('copy', canCopy), item('paste', canPaste), item('selectAll', canSelectAll)]
}
