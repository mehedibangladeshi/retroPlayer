// J-Flap text scale. Edit and View pages share it, so every text and button size derives from one step.
// Body px per step; the View page used 24 before, and the default is one step larger. One global step, saved in settings.json.
export const FLAP_TEXT_SIZES = [24, 28, 32, 36, 40] as const
export const FLAP_TEXT_DEFAULT = 1

export function parseFlapTextSize(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) return FLAP_TEXT_DEFAULT
  return Math.min(Math.max(v, 0), FLAP_TEXT_SIZES.length - 1)
}

export const stepFlapTextSize = (step: number, dir: 1 | -1): number => parseFlapTextSize(step + dir)

/** Design-px sizes for a step. Same values drive the View page and the Edit page. */
export function flapTextSizes(step: number) {
  const body = FLAP_TEXT_SIZES[parseFlapTextSize(step)]
  const r = Math.round
  return {
    body, bodyOnly: r(body * 1.125), title: r(body * 50 / 24), titleOnly: body * 3,
    label: r(body * .6), button: r(body * .6), buttonHeight: r(body * 1.6), buttonPad: r(body * .8)
  }
}
