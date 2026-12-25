import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { useAuth } from '../lib/auth'

export default function Login() {
  const { signIn, demoMode } = useAuth()
  const problem = new URLSearchParams(window.location.search).get('login')
  const card = useRef(null)
  const orbs = useRef(null)

  useLayoutEffect(() => {
    gsap.fromTo(card.current, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out' })
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    gsap.fromTo('.crest.big', { rotateY: -180, transformPerspective: 600 }, { rotateY: 0, duration: 1.6, ease: 'power3.out' })
    gsap.to(orbs.current.children, { y: 'random(-40,40)', x: 'random(-40,40)', duration: 6, ease: 'sine.inOut', repeat: -1, yoyo: true, stagger: 0.8 })
  }, [])

  return (
    <div className="login">
      <div ref={orbs} className="orbs"><i /><i /><i /></div>
      <div ref={card} className="logincard">
        <div className="crest big">M</div>
        <h1>Middleman Mafia HQ</h1>
        <div className="stripes"><i /><i /></div>
        <p>Admin only</p>
        {demoMode ? (
          <>
            <div className="demo">Demo mode: no login is checked. Set up GitHub login to turn on real sign-in.</div>
            <button className="btn" onClick={signIn}>Enter demo</button>
          </>
        ) : (
          <>
            {problem === 'denied' && <div className="err">That GitHub account isn't allowed in here.</div>}
            {problem === 'failed' && <div className="err">GitHub sign-in didn't finish. Please try again.</div>}
            <button className="btn" onClick={signIn}>Sign in with GitHub</button>
          </>
        )}
      </div>
    </div>
  )
}
