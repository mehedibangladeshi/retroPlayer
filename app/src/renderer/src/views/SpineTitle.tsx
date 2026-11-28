import { createElement, type ReactNode } from 'react'
import { parseTitleMarkup } from '@shared/titleMarkup'
import { titleElementSpec, type TitleElementSpec } from './spineTitleRender'

function renderSpec(spec: TitleElementSpec, index: number): ReactNode {
  if (typeof spec === 'string') return spec
  return createElement(spec.type, { key: index, style: spec.props.style }, ...spec.children.map(renderSpec))
}

export default function SpineTitle({ text }: { text: string }) {
  return <>{titleElementSpec(parseTitleMarkup(text)).map(renderSpec)}</>
}
