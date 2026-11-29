import { SPINE_ASPECT } from '@shared/rack'
import { spineTextStyle } from '@shared/spineStyle'
import { backgroundPosition, type EditForm } from './editForm'
import { cassetteFiles } from './cassetteDesign'
import { previewColors } from './previewColors'
import SpineTitle from './SpineTitle'
import './RackView.css'
import './EditPreview.css'

export type EditPreviewProps = Pick<EditForm,
  'spineOffset' | 'spineMode' | 'spineColor' | 'ink' | 'text' | 'spineStyle' | 'design'
> & {
  /** Resolved cover source and effective title come from the dialog's form state. */
  cover: string | null
}

const COVER = 104
const SPINE_HEIGHT = 176
const SPINE_WIDTH = SPINE_HEIGHT * SPINE_ASPECT
const STRIP_WIDTH = COVER * SPINE_ASPECT
const urls = import.meta.glob<string>('@assets/png/cassette-*.png', { query: '?url', import: 'default', eager: true })
const urlFor = (file: string): string | undefined => Object.entries(urls).find(([path]) => path.endsWith(`/${file}`))?.[1]

/** Read-only composition: every visible choice is derived from the current form props. */
export function EditPreview(props: EditPreviewProps) {
  const { cover, spineOffset, spineMode, text, spineStyle, design } = props
  const { bg, ink } = previewColors(props, !!cover)
  const spineBg = spineMode === 'solid' || !cover
    ? bg
    : `url("${cover}") ${backgroundPosition(spineOffset)} / auto 100% no-repeat`
  const files = cassetteFiles(design)

  return (
    <aside className="ep-preview" aria-label="Live album preview">
      <div className="ep-heading"><b>Preview</b><small>Live</small></div>
      <div className="ep-shelf">
        <figure className="ep-figure">
          <div
            className="ep-cover"
            role="img"
            aria-label={cover ? 'Cover with spine strip' : 'No album cover'}
            style={{ background: cover ? `url("${cover}") center / cover` : '#c9c9c4' }}
          >
            {!cover && <span className="ep-no-cover"><SpineTitle text={text} /></span>}
            <div className="ep-strip" style={{ width: STRIP_WIDTH, left: spineOffset * (COVER - STRIP_WIDTH) }} />
          </div>
          <figcaption>Cover</figcaption>
        </figure>
        <figure className="ep-figure ep-spine-figure rk">
          <div
            className="ep-spine rk-spine"
            role="img"
            aria-label="Spine preview"
            style={{ width: SPINE_WIDTH, height: SPINE_HEIGHT, ['--sw' as string]: `${SPINE_WIDTH}px`, background: spineBg, color: ink }}
          >
            <span className="ep-spine-text rk-spine-text" style={spineTextStyle(spineStyle, ink)}><SpineTitle text={text} /></span>
          </div>
          <figcaption>Spine</figcaption>
        </figure>
      </div>
      <figure className="ep-figure">
        <div className="ep-cassette" role="img" aria-label={`${design.replaceAll('-', ' ')} cassette`}>
          {[files.base, files.mid, files.reel].map((file) => (
            <img key={file} src={urlFor(file.replace('png/', ''))} alt="" draggable={false} />
          ))}
        </div>
        <figcaption>Cassette · <span className="ep-design-name">{design.replaceAll('-', ' ')}</span></figcaption>
      </figure>
    </aside>
  )
}
