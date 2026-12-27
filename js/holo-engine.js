/* ==========================================================================
   WAIFU HOLO GRIMOIRE — Interactive Holographic Card Physics Engine
   Computes cursor-reactive 3D tilt, refraction angles, specular glare,
   and reusable holographic card DOM builders.
   ========================================================================== */

(function (global) {
  'use strict';

  const RARITY_STARS = {
    MYTHIC: '✦ ✦ ✦ ✦ ✦ ✦',
    LGR: '★ ★ ★ ★ ★ ★',
    UR: '★ ★ ★ ★ ★',
    SSR: '★ ★ ★ ★',
    SP: '✧ ✧ ✧ ✧ ✧'
  };

  const HOLO_LABELS = {
    prism: 'Arcoíris TCG',
    galaxy: 'Galaxia Estelar',
    'sakura-gold': 'Oro Sakura',
    cyber: 'Cyber Plasma',
    'secret-etch': 'Grabado UR',
    obsidian: 'Cristal Místico',
    'procreate-metal': 'Metálico 3D (Procreate)'
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatSerial(index) {
    return '#' + String(index + 1).padStart(3, '0');
  }

  /**
   * Computes fitted width & height matching the exact canvas aspect ratio
   * inside a bounding box (maxW x maxH) so artwork is never awkwardly cropped.
   */
  function computeFittedBox(naturalW, naturalH, maxW, maxH) {
    if (!naturalW || !naturalH || !maxW || !maxH) {
      return { width: Math.min(maxW || 260, 260), height: Math.min(maxH || 350, 350) };
    }
    const ratio = Math.max(0.42, Math.min(2.3, naturalW / naturalH));
    let width = maxW;
    let height = width / ratio;
    if (height > maxH) {
      height = maxH;
      width = height * ratio;
    }
    return { width: Math.round(width), height: Math.round(height), ratio };
  }

  /**
   * Dynamically sizes a card wrapper element to match the drawing's natural canvas ratio
   */
  function fitCardContainerToImage(wrapperEl, maxW, maxH) {
    if (!wrapperEl) return;
    const img = wrapperEl.querySelector('.holo-art');
    if (!img) return;

    const applySize = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const box = computeFittedBox(img.naturalWidth, img.naturalHeight, maxW, maxH);
      wrapperEl.style.width = `${box.width}px`;
      wrapperEl.style.height = `${box.height}px`;
    };

    if (img.complete && img.naturalWidth > 0) {
      applySize();
    } else {
      img.addEventListener('load', applySize, { once: true });
    }
  }

  /**
   * Builds the HTML for a holographic collectible card
   */
  function createHoloCardHTML(artwork, index = 0, extraClass = '') {
    const rarity = artwork.rarity || 'UR';
    const holo = artwork.holo || 'prism';
    const frame = artwork.frame || 'ur';
    const intensity = artwork.holoIntensity ?? 1;
    const stars = RARITY_STARS[rarity] || '★ ★ ★ ★ ★';
    const serial = formatSerial(index);

    return `
      <div class="holo-card is-resting ${extraClass}"
           data-holo="${escapeHtml(holo)}"
           data-frame="${escapeHtml(frame)}"
           data-art-id="${escapeHtml(artwork.id || '')}"
           style="--holo-intensity: ${Number(intensity).toFixed(2)};">
        <img class="holo-art" src="${escapeHtml(artwork.image)}" alt="${escapeHtml(artwork.title)}" draggable="false" />
        <div class="holo-layer holo-foil"></div>
        <div class="holo-layer holo-sparkle"></div>
        <div class="holo-layer holo-glare"></div>
        <div class="holo-frame"></div>
        <div class="card-overlay-top">
          <span class="rarity-tag rarity-${escapeHtml(rarity)}">${escapeHtml(rarity)}</span>
          <span class="card-serial-pill">${serial}</span>
        </div>
        <div class="card-overlay-bottom">
          <span class="card-overlay-jp">${escapeHtml(artwork.subtitle || '秘蔵コレクション')}</span>
          <span class="card-overlay-title">${escapeHtml(artwork.title || 'Sin Título')}</span>
          <div class="card-overlay-meta-row">
            <span class="card-overlay-stars">${stars}</span>
            <span class="card-brand-stamp">
              <img src="./assets/brand/joseph-arts-shark-transparent.png" alt="Joseph Arts" draggable="false" />
              JOSEPH ARTS
            </span>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Attaches smooth 60fps cursor-tracking 3D tilt + holographic diffraction
   * to any .holo-card element inside the book or preview modal.
   */
  function attachHoloTilt(cardEl, maxTilt = 16) {
    if (!cardEl || cardEl.dataset.holoBound === '1') return;
    cardEl.dataset.holoBound = '1';

    const updateFromPointer = (clientX, clientY) => {
      const rect = cardEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

      const dx = x - 0.5;
      const dy = y - 0.5;
      const hyp = Math.min(1, Math.hypot(dx * 2, dy * 2));

      const rotY = dx * maxTilt * 2;
      const rotX = -dy * maxTilt * 2;
      const angle = Math.atan2(dy, dx) * (180 / Math.PI) + 125;

      cardEl.classList.remove('is-resting');
      cardEl.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      cardEl.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      cardEl.style.setProperty('--pos-x', `${(100 - x * 100).toFixed(1)}%`);
      cardEl.style.setProperty('--pos-y', `${(100 - y * 100).toFixed(1)}%`);
      cardEl.style.setProperty('--rx', `${rotX.toFixed(2)}deg`);
      cardEl.style.setProperty('--ry', `${rotY.toFixed(2)}deg`);
      cardEl.style.setProperty('--angle', `${angle.toFixed(1)}deg`);
      cardEl.style.setProperty('--hyp', Math.max(0.45, hyp).toFixed(3));
    };

    const resetTilt = () => {
      cardEl.classList.add('is-resting');
      cardEl.style.setProperty('--rx', '0deg');
      cardEl.style.setProperty('--ry', '0deg');
      cardEl.style.setProperty('--mx', '50%');
      cardEl.style.setProperty('--my', '50%');
      cardEl.style.setProperty('--pos-x', '50%');
      cardEl.style.setProperty('--pos-y', '50%');
      cardEl.style.setProperty('--angle', '125deg');
      cardEl.style.setProperty('--hyp', '0.35');
    };

    let touchStartX = 0;
    let touchStartY = 0;
    let didTouchGlide = false;

    cardEl.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return; // Handled smoothly by touch events below
      updateFromPointer(e.clientX, e.clientY);
    });

    cardEl.addEventListener('pointerleave', resetTilt);
    cardEl.addEventListener('pointercancel', resetTilt);

    // Mobile & Tablet Finger-Glide 3D Tilt + Holographic/Metallic Light Sweep!
    cardEl.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        touchStartX = t.clientX;
        touchStartY = t.clientY;
        didTouchGlide = false;
        cardEl.dataset.justTilted = '0';
        updateFromPointer(t.clientX, t.clientY);
      },
      { passive: true }
    );

    cardEl.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        const dist = Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY);
        if (dist > 8) {
          didTouchGlide = true;
          cardEl.dataset.justTilted = '1';
        }
        e.preventDefault();
        updateFromPointer(t.clientX, t.clientY);
      },
      { passive: false }
    );

    const endTouch = () => {
      resetTilt();
      if (didTouchGlide) {
        cardEl.dataset.justTilted = '1';
        setTimeout(() => {
          cardEl.dataset.justTilted = '0';
        }, 260);
      }
    };

    cardEl.addEventListener('touchend', endTouch, { passive: true });
    cardEl.addEventListener('touchcancel', endTouch, { passive: true });
  }

  function bindAllHoloCards(root = document) {
    const cards = root.querySelectorAll('.holo-card:not(.studio3d-card)');
    cards.forEach((card) => attachHoloTilt(card, 16));
  }

  global.WaifuAlbum = global.WaifuAlbum || {};
  global.WaifuAlbum.Holo = {
    RARITY_STARS,
    HOLO_LABELS,
    escapeHtml,
    formatSerial,
    computeFittedBox,
    fitCardContainerToImage,
    createHoloCardHTML,
    attachHoloTilt,
    bindAllHoloCards
  };
})(window);
