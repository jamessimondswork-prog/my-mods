import type { ClientModule } from 'claude-code'

type Props = { isBusy: boolean; isArmed?: boolean; loadId: number }
type State = { isHover: boolean }

// Claude's warm palette, in one place. Tweak these to restyle the pill.
const CREAM = '#FAF9F5' // off-white text
const PALETTE = {
  idle: { fill: '#B5562F', text: CREAM }, // terracotta, cream text (4.6:1)
  hover: { fill: '#9A4628', text: CREAM }, // deeper clay on hover (6.1:1)
  busy: { fill: '#3D3929', text: '#E3DACC' }, // warm dark neutral while working (8.4:1)
} as const


// The "Prompt Master" pill above the message box's left corner. Tells the hooks module it is alive, so the fallback row hides.
const PromptMasterButton: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  const isHover = surface.state?.isHover ?? false

  // Say "drawn" on every draw, not once: after a plugin reload the hooks
  // module forgets, while this instance lives on.
  surface.post({ action: 'ready' })

  surface.onPointer(ev => {
    if (ev.type === 'enter') surface.setState({ isHover: true })
    else if (ev.type === 'leave') surface.setState({ isHover: false })
    else if (ev.type === 'up' && ev.button === 'left' && !props.isBusy) {
      surface.post({ action: 'rewrite' })
    }
  })

  const label = props.isBusy ? '✻ Polishing…' : props.isArmed ? '✻ On for next message' : '✻ Prompt Master'
  // Same rounded pill; colours come from PALETTE alone.
  const look = props.isBusy ? PALETTE.busy : isHover ? PALETTE.hover : PALETTE.idle
  return Box({
    borderStyle: 'round',
    borderColor: look.fill,
    backgroundColor: look.fill,
    paddingX: 1,
    children: Text({ bold: true, color: look.text, children: label }),
  })
}

export default PromptMasterButton
