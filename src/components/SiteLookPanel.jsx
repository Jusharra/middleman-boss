import { useState } from 'react'
import { Check } from 'lucide-react'
import { hqRequest } from '../lib/draftSync'
import { useWebsiteDrive } from './WebsiteDrive'
import { webPhoto } from '../lib/siteEditor'

// The site's own colors. Changing one changes it everywhere the site uses it.
export function SiteColors({ colors, changes, setColor }) {
  if (!colors.length) return <p className="muted">HQ could not find this site's colors in its files.</p>
  return <>
    <p className="muted">Each change shows in the preview right away and covers the whole site.</p>
    {colors.map(({ hex, name, count }) => <div className="builder-color" key={hex}>
      <input type="color" aria-label={`Color ${name || hex}`} value={changes[hex] || hex} onChange={(event) => setColor(hex, event.target.value)} />
      <span><b>{name || hex}</b><small className="muted">{name ? `${hex}, ` : ''}used in {count} {count === 1 ? 'place' : 'places'}</small></span>
      {changes[hex] && <button type="button" className="builder-jump" onClick={() => setColor(hex, hex)}>Put back</button>}
    </div>)}
    <p className="muted">Check that words are still easy to read on the new color. The layout itself can't be swapped on a site that is already built.</p>
  </>
}

export function SitePhotos({ images, photos, shown, setPhoto, picked, empty }) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState({})
  const drive = useWebsiteDrive()
  const fromDrive = (image) => drive.choose(`photo-${image.id}`, image.alt || 'Photo', async (data) => { const blob = await (await fetch(data)).blob(); keep(image, new File([blob], 'Photo from Drive', { type: blob.type })) })
  const choose = (image, event) => { const [file] = event.target.files; event.target.value = ''; if (file) keep(image, file) }
  async function keep(image, file) {
    setBusy(image.id)
    setError({})
    try {
      const data = await webPhoto(file, image.mime)
      const { ref } = await hqRequest('/api/site-drafts', { action: 'photo', data })
      setPhoto(image, { ref, name: file.name }, data)
    } catch (failure) { setError({ [image.id]: failure.message }) } finally { setBusy('') }
  }
  if (!images.length) return <p className="muted">{empty}</p>
  return images.map((image) => <div className={`builder-photo${picked === image.id ? ' on' : ''}`} id={`photo-${image.id}`} key={image.id}>
    <img src={shown[image.id] || image.src} alt={image.alt} loading="lazy" />
    <div><b>{image.alt || 'Photo'}</b>
      {photos[image.id] && <span className="builder-success"><Check size={12} /> {photos[image.id].name}</span>}
      <label className="btn ghost">{busy === image.id ? 'Saving…' : 'Replace photo'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={!!busy} onChange={(event) => choose(image, event)} /></label>
      {drive && <button type="button" className="btn ghost" disabled={!drive.enabled || !!busy} onClick={() => fromDrive(image)}>Choose from Drive</button>}
      {photos[image.id] && <button type="button" className="builder-jump" onClick={() => setPhoto(image, null)}>Put back</button>}
      {error[image.id] && <small className="err" role="alert">{error[image.id]}</small>}
    </div>
  </div>)
}
