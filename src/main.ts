import './style.css'
import { renderAdditionPanel } from './ui/panels/addition'
import { renderBeaverPanel } from './ui/panels/beaver'
import { renderMacPanel } from './ui/panels/maccheck'
import { renderOffKeyPanel } from './ui/panels/offkey'
import { renderDelayedCheckPanel } from './ui/panels/delayedCheck'
import { renderRushingPanel } from './ui/panels/rushing'
import { renderPreprocessingPanel } from './ui/panels/preprocessing'
import { renderVariancePanel } from './ui/panels/variance'
import { mountSpdzForgeChallenge } from './student-challenge'

function mount(id: string, render: (el: HTMLElement) => void): void {
  const el = document.getElementById(id)
  if (!el) throw new Error(`missing mount point #${id}`)
  render(el)
}

mount('panel-add', renderAdditionPanel)
mount('panel-beaver', renderBeaverPanel)
mount('panel-mac', renderMacPanel)
mount('panel-offkey', renderOffKeyPanel)
mount('panel-delayed', renderDelayedCheckPanel)
mount('panel-rush', renderRushingPanel)
mount('panel-pre', renderPreprocessingPanel)
mount('panel-var', renderVariancePanel)

const challenge = document.getElementById('challenge')
if (!challenge) throw new Error('missing mount point #challenge')
mountSpdzForgeChallenge(challenge)

// Earlier Challenge links in the Crypto Lab catalog used these two names.
const openOldLinks = (): void => {
  if (location.hash !== '#student-adversary' && location.hash !== '#attack-challenge') return
  history.replaceState(null, '', `${location.pathname}${location.search}#challenge`)
  challenge.scrollIntoView({ block: 'start' })
}
openOldLinks()
window.addEventListener('hashchange', openOldLinks)
