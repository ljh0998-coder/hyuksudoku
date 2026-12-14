/**
 * Modular Face Avatar Renderer.
 * Defaults to the transparent pixel-art character face (`./assets/face.png`)
 * with matching bow-and-head silhouette masks in the top progress bar.
 * Users can also switch back to geometric shapes or upload another photo in Settings.
 */
(function (root) {
  'use strict';

  const DEFAULT_FACE_IMAGE_URL = './assets/face.png';
  const DEFAULT_SILHOUETTE_MASK_URL =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAEvUlEQVR42u2bT6wdUxzHP+fM9L2npSivighJEyFFBEVe/QsWSCwkSohoF410wQYrEYmIhYU/FYnYiIilsGAhgogmbKRLGguUNGjyGukrT3vvnZ/F/E6czJ2ZO9N758494/2SydzkzTtzfr/f9/z+jxERWiYLmJK/C5A09fK4RcaNMj+o8GykQpi4tkxLCDAeM68DW4G+CsTRAJgDPtFn8tbwURIMAhzz5wOXAg8A55U8vx44APwAHPH+XyZ1/qZNkd4fA74ENqm2i66bgP3A/brfeVVcrGtl7/VIRKZ5RXq9ISJHRKQnIomUUyIiJ0XkNxF5VtfZIyLfi8i3IvKdiNyXeYetuqd4SlY+a9EvAxZVw6bCkYmALcDD+vteXcPR08DNwDLwovfepA0jmHVrvpVfAN4BbgfO0edMVbBmnk08e+CEfAzYC3wNHMoY28YFYAos8qvAdcCqGrQdY7wj0ctmkJV42o6BfYqEo6PcbBMIuB4419PM28DmDCJsDc3XMmlAT9d/H3hIj8ygKTdoPWbm1ZfvA27MPDfI8QJNudhIr4Um4wDH9EChdy3woUp/S4Zh2zDTRUjoNyUA4523nWp9LwAuYnbIIXLiAnBW9WpgowYzd3qGqK3gKrvHP4FfJ50L+IbrG2C7Z31NCzDPo74q9TngJd1bfxKhsIN9DHwFXOkFMfGMMO/TMeBkFYTbGknTVg1iltTCRg25snHzDNFg6Hngn5zMsdYRcGd+PfCT+vOkZgQ3bXKB0lFgj3qnsRAwD1wFbAiAebwiyybgA0XsmUV7thXS1u2ajp7WYATX1FE4oSn3U7r3uC4CBDjeculs3KhwnXqCQR0EOJhfCNzTRC1uischAe7SVHoo/S4ygrFK7Qmtx/UDRYHLQyKNXZaydQJbYkT2ArtzipUhUqJeodIRcBC5G7jGK1+HTJa0wjwUu9gCaQlwepMNiRY8wg7gcy9JMlkBOMlsBD4FbuiI9vHK61dkEZBn2NYBtypkJBC/X7VG8HcVGyDASsCub1QrrlIcYDuk+ZnrDK0JYJYFYDoulKGmqi0wgF1lfqhcbr27AJcDHwNnjKqkBOoFFrNKjzOMLgJ3dFDzCfAj8Bbwl9/Cyx6BnhYRuhQDJAr9w8DLyl+hDZjTWLlL0R+kEyYfaZSb6wVcre8gaTV1ddzZmxnT/mvAK3kTZzbD6B/AC/xXTu4CApY9D8Co1phRN7EMnB1wMuQUepy0U32oaMwuLw5Y7QgCDHAWaZeoVycUNoEbQYfan4FdXmAndbrDE5vDazHcPQy8e6rJ0ELgKLCknaGo7giboweBL6qOms2Y2zOk80FPVkFxEQIOkA4YhHYUnAD2k84Y21MVgCUtjoZ6DDZUnVmwJZI8SDpqYgI0iJWRa0taSc8A79WY6Z8l6lW1XXbE1OcgwCZIAjwOvFll/7bi+GtI0R/AJcAt43iBLtQAVv7PVWFblbe1sviaALpNZhwB2MAFJON6gYScdnIgWhdgmyZ0m8tqHHHJZNUS6dcffV1wEJj23ec5K2WlvbggmuoBjwC3BW4D5kg/m/lMs9uhvCYugD6kX15drMKICDcgehT4Hfgl7/shMwNfj7dKcd2RkoCRkKvpfwGcO+mD0ELsMQAAAABJRU5ErkJggg==';

  const SHAPE_STYLES = {
    character: '캐릭터 얼굴',
    circle: '동그라미',
    squircle: '둥근 네모',
    hexagon: '육각형',
  };

  let customImageUrl = null;
  let shapeStyle = 'character';
  let version = 0;

  function setCustomImage(dataUrlOrPath) {
    customImageUrl = dataUrlOrPath || null;
    version++;
  }

  function getCustomImage() {
    return customImageUrl;
  }

  function setShapeStyle(style) {
    if (SHAPE_STYLES[style]) {
      shapeStyle = style;
      version++;
    }
  }

  function getShapeStyle() {
    return shapeStyle;
  }

  function getVersion() {
    return version;
  }

  /**
   * Returns HTML markup for the active face token (placed on board, status bar active, or button).
   * @param {'board'|'indicator'|'button'|'mini'} variant
   */
  function renderFaceMarkup(variant = 'board') {
    if (customImageUrl) {
      return `
        <span class="face-token face-token--photo face-token--${variant}">
          <img src="${customImageUrl}" alt="얼굴" draggable="false" />
        </span>
      `;
    }

    if (shapeStyle === 'character') {
      return `
        <span class="face-token face-token--sprite face-token--${variant}">
          <img src="${DEFAULT_FACE_IMAGE_URL}" alt="얼굴" draggable="false" />
        </span>
      `;
    }

    // Geometric placeholder head shapes (optional fallback in Settings)
    let headShapeSvg = '';
    if (shapeStyle === 'squircle') {
      headShapeSvg = `<rect x="11" y="11" width="42" height="42" rx="14" fill="#FFE0BD" stroke="#5D4234" stroke-width="3.2"/>`;
    } else if (shapeStyle === 'hexagon') {
      headShapeSvg = `<polygon points="32,8 53,20 53,44 32,56 11,44 11,20" stroke-linejoin="round" fill="#FFE0BD" stroke="#5D4234" stroke-width="3.2"/>`;
    } else {
      headShapeSvg = `<circle cx="32" cy="32" r="22" fill="#FFE0BD" stroke="#5D4234" stroke-width="3.2"/>`;
    }

    const wink = variant === 'button';
    const rightEye = wink
      ? `<path d="M37 29.5 Q40.5 26.5 44 29.5" fill="none" stroke="#5D4234" stroke-width="3" stroke-linecap="round"/>`
      : `<circle cx="40.5" cy="29.5" r="2.8" fill="#5D4234"/>`;

    return `
      <span class="face-token face-token--shape face-token--${variant}" aria-hidden="true">
        <svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <circle cx="32" cy="34" r="23" fill="rgba(93, 66, 52, 0.14)"/>
          ${headShapeSvg}
          <path d="M18 20 Q32 11 46 20" fill="none" stroke="#5D4234" stroke-width="3.2" stroke-linecap="round"/>
          <circle cx="19.5" cy="36" r="3.4" fill="#F29DA8" opacity="0.72"/>
          <circle cx="44.5" cy="36" r="3.4" fill="#F29DA8" opacity="0.72"/>
          <circle cx="23.5" cy="29.5" r="2.8" fill="#5D4234"/>
          ${rightEye}
          <path d="M25.5 39 Q32 45 38.5 39" fill="none" stroke="#5D4234" stroke-width="3" stroke-linecap="round"/>
        </svg>
      </span>
    `;
  }

  /**
   * Returns markup for an unplaced region silhouette in the top status bar.
   * When using the default character face, renders the exact bow-and-head silhouette tinted
   * in that region's pastel color.
   */
  function renderSilhouetteMarkup(colorHex) {
    if (!customImageUrl && shapeStyle === 'character') {
      return `
        <span
          class="face-silhouette face-silhouette--mask"
          aria-hidden="true"
          style="background-color: ${colorHex}; -webkit-mask-image: url('${DEFAULT_SILHOUETTE_MASK_URL}'); mask-image: url('${DEFAULT_SILHOUETTE_MASK_URL}');"
        ></span>
      `;
    }

    let shapeEl = `<circle cx="32" cy="32" r="22" fill="${colorHex}"/>`;
    if (shapeStyle === 'squircle') {
      shapeEl = `<rect x="11" y="11" width="42" height="42" rx="14" fill="${colorHex}"/>`;
    } else if (shapeStyle === 'hexagon') {
      shapeEl = `<polygon points="32,8 53,20 53,44 32,56 11,44 11,20" stroke-linejoin="round" fill="${colorHex}"/>`;
    }

    return `
      <span class="face-silhouette" aria-hidden="true">
        <svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          ${shapeEl}
          <circle cx="24" cy="30" r="2.2" fill="rgba(255,255,255,0.45)"/>
          <circle cx="40" cy="30" r="2.2" fill="rgba(255,255,255,0.45)"/>
          <path d="M26 39 Q32 43.5 38 39" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="2.6" stroke-linecap="round"/>
        </svg>
      </span>
    `;
  }

  root.HyukAvatar = {
    DEFAULT_FACE_IMAGE_URL,
    SHAPE_STYLES,
    setCustomImage,
    getCustomImage,
    setShapeStyle,
    getShapeStyle,
    getVersion,
    renderFaceMarkup,
    renderSilhouetteMarkup,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
