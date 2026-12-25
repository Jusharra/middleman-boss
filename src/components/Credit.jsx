import { useEffect, useState } from 'react'
import { read } from '../lib/callfire'
import { useData } from '../lib/data'
import { Modal } from './ui'

// What the CallFire account has left. Reloads when the page changes something (again) and when the person comes back from CallFire.
export function useWallet(again) {
  const { live } = useData()
  const [wallet, setWallet] = useState(null)
  useEffect(() => {
    if (!live) return
    const load = () => document.visibilityState === 'visible' && read('?wallet=1').then(setWallet).catch(() => {})
    load()
    document.addEventListener('visibilitychange', load)
    return () => document.removeEventListener('visibilitychange', load)
  }, [live, again])
  return wallet
}

// CallFire's API can show credit but not sell it, so buying more happens on CallFire's own billing page.
export default function Credit({ wallet }) {
  const [open, setOpen] = useState(false)
  if (wallet?.credits == null) return null
  return (
    <>
      <span className="credit"><small>CallFire credit left</small><b>{wallet.credits.toLocaleString()}</b></span>
      <button type="button" className="btn ghost" onClick={() => setOpen(true)}>Add credits</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add CallFire credits">
        <p>CallFire only takes payment on its own site, so your card stays with them.</p>
        <ol className="steps">
          <li>Open CallFire and point at the user icon, then click <b>Billing</b>.</li>
          <li>Click <b>Add Credits</b>, choose an amount and confirm.</li>
          <li>Come back to this tab. Your new balance shows up here by itself.</li>
        </ol>
        <p className="tipline">CallFire also has low balance auto-payments, which charge your preferred card when credit runs low.</p>
        <a className="btn" href="https://www.callfire.com/ui/login" target="_blank" rel="noreferrer">Open CallFire</a>
      </Modal>
    </>
  )
}
