import type { EngineEvent } from '@shared/protocol'

type Artwork = Extract<EngineEvent, { type: 'artwork' }>

/** Main's cover override and replay cache, independent of whether the engine emits an image change. */
export class AlbumArtwork {
  private lookup: (dir: string | null) => string | null
  private dir: string | null = null
  private engineCover: string | null = null
  private folderCover: string | null = null
  event: Artwork | null = null

  constructor(lookup: (dir: string | null) => string | null) {
    this.lookup = lookup
  }

  playlist(dir: string | null): Artwork {
    if (!dir) this.engineCover = null
    if (!dir || dir !== this.dir) this.folderCover = null
    this.dir = dir
    return this.select(this.engineCover ?? this.folderCover)
  }

  artwork(cover: string | null): Artwork {
    // Keep the unmodified engine image: a playlist change may have no subsequent artwork event.
    this.engineCover = cover
    return this.select(cover ?? this.folderCover)
  }

  edited(dir: string, folderCover: string | null): Artwork | null {
    if (dir !== this.dir) return null
    this.folderCover = folderCover
    return this.select(this.engineCover ?? folderCover)
  }

  reset(): Artwork {
    this.dir = null
    this.folderCover = null
    return this.artwork(null)
  }

  private select(fallback: string | null): Artwork {
    this.event = { v: 1, type: 'artwork', cover: this.lookup(this.dir) ?? (this.dir?.startsWith('mixtape:') ? null : fallback) }
    return this.event
  }
}
