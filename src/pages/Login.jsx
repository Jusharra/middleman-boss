import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useAuth, demoMode } from '../lib/auth'

export default function Login() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const card = useRef(null)
  const orbs = useRef(null)

  useLayoutEffect(() => {
    gsap.fromTo(card.current, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out' })
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    gsap.fromTo('.crest.big', { rotateY: -180, transformPerspective: 600 }, { rotateY: 0, duration: 1.6, ease: 'power3.out' })
    gsap.to(orbs.current.children, { y: 'random(-40,40)', x: 'random(-40,40)', duration: 6, ease: 'sine.inOut', repeat: -1, yoyo: true, stagger: 0.8 })
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    const { error } = await signIn(email, pw)
    if (error) setErr(error)
  }

  return (
    <div className="login">
      <div ref={orbs} className="orbs"><i /><i /><i /></div>
      <form ref={card} className="logincard" onSubmit={submit}>
        <div className="crest big">M</div>
        <h1>Middleman Mafia HQ</h1>
        <div className="stripes"><i /><i /></div>
        <p>Admin only</p>
        {demoMode ? (
          <>
            <div className="demo">Demo mode: no login is checked. Add Supabase keys to turn on real sign-in.</div>
            <button className="btn" type="submit">Enter demo</button>
          </>
        ) : (
          <>
            <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <input type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} required />
            {err && <div className="err">{err}</div>}
            <button className="btn" type="submit">Sign in</button>
          </>
        )}
      </form>
    </div>
  )
}
