import { useState } from 'react'
import { foodMeta } from '../utils/diet.js'
import { usePhotoVersion } from '../utils/photoStore.js'

/**
 * A food photo with a clean emoji tile as the fallback. The image is skipped
 * entirely when a food has no reliable photo, so nothing wrong is ever shown.
 */
export default function FoodImage({ food, size = 'md', className = '' }) {
  usePhotoVersion()
  const meta = foodMeta(food)
  // Remember which picture failed rather than a plain flag, so a replaced or
  // restored photo gets a fresh chance to load on the next render.
  const [failedSrc, setFailedSrc] = useState('')
  const showPhoto = Boolean(meta.image) && failedSrc !== meta.image

  return (
    <span className={`food-img food-img--${size}${className ? ` ${className}` : ''}`}>
      {showPhoto ? (
        <img
          src={meta.image}
          alt={food?.name ? `${food.name} — food photo` : 'Food photo'}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(meta.image)}
        />
      ) : (
        <span className="food-img__placeholder" aria-hidden="true">
          <span className="food-img__emoji">{meta.emoji}</span>
          {(size === 'lg' || size === 'xl') && <span className="food-img__hint">📷 Add photo</span>}
        </span>
      )}
    </span>
  )
}
