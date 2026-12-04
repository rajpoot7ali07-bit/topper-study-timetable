import { useEffect, useRef, useState } from 'react'
import { MAX_FOOD_PHOTO_CHARS, foodMeta, foodPhoto } from '../utils/diet.js'

/** Formats a phone gallery can hand over, keyed by file extension. */
const IMAGE_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  avif: 'image/avif',
  heic: 'image/heic',
  heif: 'image/heif',
}
/** HEIC/HEIF needs a decoder of its own; no Android browser ships one. */
const HEIF_TYPES = ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence']
const MAX_FILE_BYTES = 8 * 1024 * 1024
const READ_ERROR = 'That file could not be read. Try another picture.'

/**
 * A draft is either a picture to show or a removal — never both, so a removal
 * can never leave an older picture behind.
 */
const photoDraft = (photo, hidden) => (photo ? { photo, hidden: false } : { photo: '', hidden })

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error(READ_ERROR))
    reader.onerror = () => reject(new Error(READ_ERROR))
    reader.readAsDataURL(file)
  })
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () =>
      reject(new Error('That picture could not be opened on this device. Try another photo.'))
    image.src = source
  })
}

/** The picture type, trusting the picker's MIME type and falling back to the file name. */
function pictureType(file) {
  const declared = String(file.type || '').toLowerCase()
  if (declared && declared !== 'application/octet-stream') return declared
  const extension = String(file.name || '').split('.').pop().toLowerCase()
  return IMAGE_TYPES[extension] || ''
}

/**
 * Chrome cannot decode HEIC/HEIF, so the picture is converted first with a
 * decoder bundled on first use. It all runs in the page; nothing is uploaded.
 */
async function decodeHeif(file) {
  const { default: heic2any } = await import('heic2any')
  const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 })
  const blob = Array.isArray(converted) ? converted[0] : converted
  const url = URL.createObjectURL(blob)
  try {
    return await loadImage(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function decodeImage(file, type) {
  try {
    return await loadImage(await readAsDataUrl(file))
  } catch (nativeError) {
    // A browser that can open the picture itself never downloads the decoder.
    if (!HEIF_TYPES.includes(type)) throw nativeError
    try {
      return await decodeHeif(file)
    } catch (convertError) {
      throw new Error('That HEIC photo could not be opened. Try another picture.')
    }
  }
}

/**
 * Reads a picture from the device and re-encodes it small enough to live with
 * the diet data in local storage. The original file is never modified, and the
 * crop is left to the existing 4:3 card style.
 */
async function preparePhoto(file) {
  const type = pictureType(file)
  if (!type.startsWith('image/') || type === 'image/svg+xml') {
    throw new Error('That file is not a supported picture. Choose a JPG, PNG, WEBP, HEIC or AVIF photo.')
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('That picture is larger than 8 MB. Choose a smaller photo.')
  }
  const image = await decodeImage(file, type)
  const longest = Math.max(image.naturalWidth, image.naturalHeight)
  if (!longest) throw new Error('That picture has no readable image data. Try another one.')

  let scale = Math.min(1, 1200 / longest)
  let quality = 0.86
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser could not process the picture. Try another one.')
    // A white ground keeps a transparent PNG from turning black in JPEG.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, width, height)
    const output = canvas.toDataURL('image/jpeg', quality)
    if (output.length <= MAX_FOOD_PHOTO_CHARS) return output
    quality = Math.max(0.5, quality - 0.11)
    if (quality <= 0.5) scale = Math.max(0.25, scale * 0.82)
  }
  throw new Error('That picture is too detailed to store. Try a smaller or simpler photo.')
}

/**
 * Change, upload, preview, save, cancel or remove one food photo. Nothing is
 * written until Save, so Cancel always leaves the saved picture untouched.
 */
export default function FoodPhotoEditor({ food, onSave, onCancel }) {
  const meta = foodMeta(food)
  // The user's own saved picture; there are no stock photos to fall back to.
  const savedPhoto = foodPhoto(food)
  const savedHidden = !savedPhoto
  const [draft, setDraft] = useState(() => photoDraft(savedPhoto, savedHidden))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    const handler = (event) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onCancel])

  const preview = draft.hidden ? '' : draft.photo
  const changed = draft.photo !== savedPhoto
  const hint = !preview
    ? savedPhoto
      ? 'The picture will be removed when you save — the card shows its placeholder.'
      : 'No picture yet — choose one from your gallery.'
    : changed
      ? 'Your new picture, shown before saving. Nothing is saved until you press Save changes.'
      : 'Your saved picture for this food.'

  const chooseFile = async (event) => {
    const file = event.target.files?.[0]
    // Clear the input so choosing the same file again still fires a change.
    event.target.value = ''
    if (!file) return
    setError('')
    setBusy(true)
    try {
      const photo = await preparePhoto(file)
      setDraft(photoDraft(photo, false))
    } catch (uploadError) {
      setError(uploadError?.message || 'That picture could not be uploaded. Try another one.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="food-modal food-photo-editor" role="dialog" aria-modal="true" aria-labelledby="food-photo-title">
      <button type="button" className="food-modal__veil" aria-label="Cancel photo changes" onClick={onCancel} />
      <article className="food-modal__panel food-photo-editor__panel">
        <button type="button" className="btn btn-icon food-modal__close" aria-label="Cancel photo changes" onClick={onCancel}>
          ✕
        </button>
        <p className="eyebrow">Food photo</p>
        <h3 id="food-photo-title">{food.name}</h3>
        <p className="form-note">
          Choose a picture from your gallery, remove it, or keep the current one. Nothing changes until
          you press Save changes.
        </p>

        <div className="food-photo-editor__preview" aria-live="polite">
          {preview ? (
            <img src={preview} alt={`Preview of the ${food.name} picture`} />
          ) : (
            <span className="food-img__emoji" aria-hidden="true">
              {meta.emoji}
            </span>
          )}
        </div>
        <p className="form-note food-photo-editor__hint">
          {hint}
        </p>

        {error && (
          <p className="food-photo-editor__error" role="alert">
            {error}
          </p>
        )}

        {/* A real file input: Android opens the gallery, desktop opens a file picker. */}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={chooseFile}
          tabIndex={-1}
          aria-hidden="true"
        />

        <div className="food-photo-editor__actions">
          <button
            type="button"
            className={`btn${changed ? '' : ' btn-primary'}`}
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            {busy ? 'Reading picture…' : '📷 Choose from gallery'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setError('')
              setDraft(photoDraft('', true))
            }}
            disabled={!draft.photo}
          >
            Remove image
          </button>
          <button
            type="button"
            className={`btn${changed ? ' btn-primary' : ''}`}
            onClick={async () => {
              setError('')
              setBusy(true)
              const result = await onSave({ photo: draft.photo })
              // Only a confirmed write closes the editor; anything else stays here.
              if (!result?.ok) {
                setBusy(false)
                setError(
                  result?.error ||
                    'The picture could not be saved — this device’s storage is full or blocked. Free some space or remove another photo, then try again.'
                )
              }
            }}
            disabled={!changed || busy}
          >
            {busy && changed ? 'Saving…' : 'Save changes'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        </div>
        <p className="form-note">
          JPG, PNG, WEBP, HEIC or AVIF · up to 8 MB · saved in this browser’s photo storage, kept
          after a refresh, and included in the full backup (Tasks → Backup).
        </p>
      </article>
    </div>
  )
}
