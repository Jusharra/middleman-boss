import { SOCIALS } from '../lib/social'

// The links to a brand's own social pages. An empty one is simply not shown on the site.
export default function SocialLinks({ value, onChange }) {
  return <>
    <h4>Social media links</h4>
    <p className="muted">Shown in the footer of every page and on Contact. Add each one after you make the page. Empty ones stay off the site.</p>
    {SOCIALS.map(({ key, name, example }) => <label key={key}>{name}<input inputMode="url" maxLength={300} placeholder={example} value={value[key] || ''} onChange={(event) => onChange(key, event.target.value)} /></label>)}
  </>
}
