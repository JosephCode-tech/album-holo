/* ==========================================================================
   JOSEPH ARTS — 3D Responsive Single-Page Virtual Book Engine
   Displays ONE full-size adaptive drawing per page on Desktop, Tablet, and
   Mobile with 3D page-turn animations, realistic paper audio, swipe nav,
   and automatic Read-Only Followers Mode support.
   ========================================================================== */

(function (global) {
  'use strict';

  class BookEngine {
    constructor() {
      this.sceneEl = null;
      this.wrapperEl = null;
      this.sheetsContainer = null;
      this.sheets = [];
      this.totalSheets = 0;
      this.currentSheet = 0; // 0 = Portada, 1 = Artista SFW/NSFW, 2..N+1 = Dibujos, last = Contraportada
      this.artworks = [];
      this.settings = {};
      this.viewerMode = false;
      this.callbacks = {};

      // Touch / pointer swipe tracking
      this.swipeStartX = null;
      this.swipeStartY = null;
    }

    init(callbacks = {}) {
      this.callbacks = callbacks;
      this.sceneEl = document.getElementById('book-scene');
      this.wrapperEl = document.getElementById('book-wrapper');
      this.sheetsContainer = document.getElementById('book-sheets');
      if (this.sceneEl) {
        this.sceneEl.classList.add('mode-single');
      }
      this._bindGlobalNav();
    }

    /**
     * Rebuilds the responsive single-page 3D virtual book (1 drawing per page).
     */
    render(artworks, settings, keepSheet = null, viewerMode = false) {
      this.artworks = artworks || [];
      this.settings = settings || {};
      this.viewerMode = Boolean(viewerMode);

      const Holo = global.WaifuAlbum.Holo;
      const esc = Holo.escapeHtml;

      // Build sequential single-page list: 1 drawing per page!
      const pages = [
        { type: 'cover-front' },
        { type: 'prologue' },
        ...this.artworks.map((art, index) => ({ type: 'art', art, index }))
      ];

      // Only show the "+ Añadir Nuevo Dibujo" expansion page in Creator Mode
      if (!this.viewerMode) {
        pages.push({ type: 'add' });
      }

      pages.push({ type: 'cover-back' });

      this.totalSheets = pages.length;
      const maxSheet = Math.max(0, this.totalSheets - 1);

      if (keepSheet !== null) {
        this.currentSheet = Math.max(0, Math.min(maxSheet, keepSheet));
      } else {
        this.currentSheet = Math.max(0, Math.min(maxSheet, this.currentSheet));
      }

      // Dynamic gilded page-stack thickness based on collection size
      const stackWidth = Math.min(18, Math.max(7, 6 + this.artworks.length * 0.9));
      const rightStack = document.getElementById('book-stack-right');
      if (rightStack) rightStack.style.width = `${stackWidth}px`;

      // Render 3D single-page leaves
      this.sheetsContainer.innerHTML = '';
      this.sheets = [];

      pages.forEach((slot, sheetIdx) => {
        const sheetEl = document.createElement('div');
        sheetEl.className = 'book-sheet';
        sheetEl.dataset.sheet = sheetIdx;

        const frontFace = document.createElement('div');
        const extraCoverClass =
          slot.type === 'cover-front'
            ? ' cover-front'
            : slot.type === 'cover-back'
              ? ' cover-back'
              : '';
        frontFace.className = 'sheet-face sheet-front' + extraCoverClass;
        frontFace.innerHTML = this._renderFaceHTML(slot, sheetIdx, pages.length, esc);

        sheetEl.appendChild(frontFace);
        this.sheetsContainer.appendChild(sheetEl);
        this.sheets.push(sheetEl);
      });

      this._applyInstantState();
      this._bindSheetInteractions();
      Holo.bindAllHoloCards(this.sheetsContainer);
      this.fitAllCards();
      this._updateHUD();
    }

    /**
     * Dynamically adapts every card inside the virtual book to its drawing's
     * natural canvas aspect ratio (portrait, square, or landscape) without cropping.
     */
    fitAllCards() {
      const Holo = global.WaifuAlbum.Holo;
      if (!this.sheetsContainer) return;
      const holders = this.sheetsContainer.querySelectorAll('.page-card-holder');
      holders.forEach((holder) => {
        const aspectEl = holder.querySelector('.page-card-aspect');
        if (!aspectEl) return;
        const rect = holder.getBoundingClientRect();
        const maxW = Math.max(180, (rect.width || 420) - 16);
        const maxH = Math.max(200, (rect.height || 440) - 18);
        Holo.fitCardContainerToImage(aspectEl, maxW, maxH);
      });
    }

    _renderFaceHTML(slot, sheetIdx, totalPages, esc) {
      const Holo = global.WaifuAlbum.Holo;
      const s = this.settings;
      const hasPrev = sheetIdx > 0;
      const hasNext = sheetIdx < totalPages - 1;

      const cornersHTML = `
        ${hasPrev ? '<div class="page-corner-turn-left" data-action="prev-page" title="← Página anterior"></div>' : ''}
        ${hasNext ? '<div class="page-corner-turn" data-action="next-page" title="Siguiente página →"></div>' : ''}
      `;

      if (slot.type === 'cover-front') {
        const isCustomTitle = s.albumTitle && s.albumTitle.toUpperCase() !== 'JOSEPH ARTS';
        return `
          <div class="cover-foil-shimmer"></div>
          <div class="cover-ornament-frame"></div>
          <div class="cover-content" data-action="open-book">
            <span class="cover-edition-pill">秘蔵コレクション · EDICIÓN OFICIAL</span>
            <div class="cover-brand-stage">
              <div class="cover-brand-ring"></div>
              <img class="cover-brand-logo" src="./assets/brand/joseph-arts-gold-transparent.png" alt="Joseph Arts Logo" draggable="false" />
            </div>
            <div class="cover-title-block">
              ${isCustomTitle ? `<h1 class="cover-title">${esc(s.albumTitle)}</h1>` : ''}
              <p class="cover-subtitle">${esc(s.albumSubtitle || 'Waifu Collection · Edición Holográfica')}</p>
            </div>
            <div class="cover-artist-plate">
              <span class="cover-artist-label">Ilustraciones Originales</span>
              <span class="cover-artist-name">${esc(s.artistName || 'Joseph Arts')}</span>
            </div>
          </div>
        `;
      }

      if (slot.type === 'cover-back') {
        return `
          <div class="cover-foil-shimmer"></div>
          <div class="cover-ornament-frame"></div>
          <div class="cover-content">
            <span class="cover-edition-pill">終章 · FIN DEL TOMO</span>
            <img class="cover-back-logo" src="./assets/brand/joseph-arts-gold-transparent.png" alt="Joseph Arts" draggable="false" />
            <div class="cover-title-block">
              <p class="cover-subtitle">© ${esc(s.artistName || 'Joseph Arts')} · Colección Oficial</p>
            </div>
            <button type="button" class="btn btn-gold" data-action="jump-cover">Volver a la Portada</button>
          </div>
          ${cornersHTML}
        `;
      }

      if (slot.type === 'prologue') {
        return `
          <div class="page-inner">
            <div class="page-header">
              <div class="page-header-left">
                <span class="page-num-badge">ARTISTA SFW / NSFW</span>
                <span class="page-jp-label">序章 // JOSEPH ARTS</span>
              </div>
            </div>
            <div class="prologue-body">
              <div class="prologue-brand-crest">
                <img src="./assets/brand/joseph-arts-shark-transparent.png" alt="Joseph Arts Crest" draggable="false" />
              </div>
              <h2 class="prologue-heading">${esc(s.artistName || 'Joseph Arts')}</h2>
              <div class="card3d-back-divider"></div>
              <p class="prologue-desc">
                Todos los dibujos de este álbum son <strong>100% originales y totalmente dibujados por mí (${esc(s.artistName || 'Joseph Arts')})</strong>. Mueve el cursor sobre cada carta para activar el efecto holográfico o metálico 3D, o haz clic para abrirla en el <strong>Estudio 360° 3D</strong> y hacer zoom a cada detalle.
              </p>
            </div>
            <div class="page-artwork-footer" style="border-top:none;">
              <p class="page-note" style="min-height:auto; opacity:0.75;">
                Desliza, usa las esquinas inferiores o las flechas ← → para pasar de página.
              </p>
            </div>
          </div>
          ${cornersHTML}
        `;
      }

      if (slot.type === 'add') {
        return `
          <div class="page-inner">
            <div class="page-header">
              <div class="page-header-left">
                <span class="page-num-badge">PÁG. ${String(this.artworks.length + 1).padStart(2, '0')}</span>
                <span class="page-jp-label">新規ページ // EXPANSIÓN</span>
              </div>
            </div>
            <div class="add-page-slot" data-action="add-artwork">
              <div class="add-plus-orb">+</div>
              <h3>Añadir Nuevo Dibujo</h3>
              <p>Sube tu nueva ilustración y el álbum creará automáticamente una nueva página holográfica coleccionable.</p>
              <span class="btn btn-gold" style="pointer-events:none;">Subir Ilustración</span>
            </div>
          </div>
          ${cornersHTML}
        `;
      }

      // Standard Single-Artwork Collectible Page
      const art = slot.art;
      const idx = slot.index;
      const pageNum = String(idx + 1).padStart(2, '0');
      const holoLabel = Holo.HOLO_LABELS[art.holo] || 'Holográfico';

      return `
        <div class="page-inner">
          <div class="page-header">
            <div class="page-header-left">
              <span class="page-num-badge">第 ${pageNum} 頁</span>
              <span class="page-jp-label">${esc(holoLabel)}</span>
            </div>
            ${
              !this.viewerMode
                ? `<button class="page-fav-btn ${art.favorite ? 'is-fav' : ''}"
                           data-action="toggle-fav"
                           data-art-id="${esc(art.id)}"
                           title="Marcar como favorita">
                     ${art.favorite ? '♥' : '♡'}
                   </button>`
                : ''
            }
          </div>

          <div class="page-card-holder">
            <div class="page-card-aspect" data-action="inspect-3d" data-art-id="${esc(art.id)}" title="Clic para abrir en 360° 3D + Zoom">
              ${Holo.createHoloCardHTML(art, idx)}
            </div>
          </div>

          <div class="page-artwork-footer">
            <p class="page-note">${esc(art.note || 'Ilustración original por Joseph Arts.')}</p>
            <div class="page-action-row">
              <button class="page-chip-btn chip-3d" data-action="inspect-3d" data-art-id="${esc(art.id)}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
                </svg>
                360° 3D / Zoom
              </button>
            </div>
          </div>
        </div>
        ${cornersHTML}
      `;
    }

    _applyInstantState() {
      this.sheets.forEach((sheet, i) => {
        const isFlipped = i < this.currentSheet;
        const isActive = i === this.currentSheet;
        sheet.classList.toggle('flipped', isFlipped);
        sheet.classList.remove('turning', 'under-sheet');
        // ONLY the single active sheet is visible at rest — 0% chance of mobile Z-fighting!
        sheet.style.visibility = isActive ? 'visible' : 'hidden';
        sheet.style.zIndex = isActive ? this.totalSheets + 10 : this.totalSheets - i;
      });
      this._updateBookPosition();
    }

    _updateBookPosition() {
      const maxSheet = Math.max(0, this.totalSheets - 1);
      this.wrapperEl.classList.remove('state-closed-front', 'state-open', 'state-closed-back');
      if (this.currentSheet === 0) {
        this.wrapperEl.classList.add('state-closed-front');
      } else if (this.currentSheet >= maxSheet) {
        this.wrapperEl.classList.add('state-closed-back');
      } else {
        this.wrapperEl.classList.add('state-open');
      }

      // Strictly isolate pointer events so ONLY the single active page receives clicks/hovers!
      this.sheets.forEach((sheet, i) => {
        sheet.classList.remove('is-visible-left');
        sheet.classList.toggle('is-visible-right', i === this.currentSheet);
        if (i === this.currentSheet) {
          sheet.style.visibility = 'visible';
        }
      });
    }

    nextPage() {
      const maxSheet = Math.max(0, this.totalSheets - 1);
      if (this.currentSheet >= maxSheet) return false;

      const sheetIdx = this.currentSheet;
      const sheet = this.sheets[sheetIdx];
      const nextSheet = this.sheets[sheetIdx + 1];
      if (!sheet) return false;

      const Sound = global.WaifuAlbum.Sound;
      if (sheetIdx === 0) {
        Sound.playHardcover(true);
      } else {
        Sound.playPageFlip(true);
      }

      // Physically separate the underneath target page by -12px in Z during the flip!
      if (nextSheet) {
        nextSheet.classList.add('under-sheet');
        nextSheet.style.visibility = 'visible';
      }

      sheet.classList.remove('under-sheet');
      sheet.style.visibility = 'visible';
      sheet.style.zIndex = this.totalSheets + 25 + sheetIdx;
      sheet.classList.add('turning');
      sheet.classList.add('flipped');

      this.currentSheet++;
      this._updateBookPosition();
      this._updateHUD();

      setTimeout(() => {
        sheet.classList.remove('turning');
        if (nextSheet) nextSheet.classList.remove('under-sheet');
        this._settleZIndices();
      }, 680);

      return true;
    }

    prevPage() {
      if (this.currentSheet <= 0) return false;

      const prevVisibleSheet = this.sheets[this.currentSheet];
      this.currentSheet--;
      const sheetIdx = this.currentSheet;
      const sheet = this.sheets[sheetIdx];
      if (!sheet) return false;

      const Sound = global.WaifuAlbum.Sound;
      if (sheetIdx === 0) {
        Sound.playHardcover(false);
      } else {
        Sound.playPageFlip(false);
      }

      if (prevVisibleSheet) {
        prevVisibleSheet.classList.add('under-sheet');
        prevVisibleSheet.style.visibility = 'visible';
      }

      sheet.classList.remove('under-sheet');
      sheet.style.visibility = 'visible';
      sheet.style.zIndex = this.totalSheets + 25 + (this.totalSheets - sheetIdx);
      sheet.classList.add('turning');
      sheet.classList.remove('flipped');

      this._updateBookPosition();
      this._updateHUD();

      setTimeout(() => {
        sheet.classList.remove('turning');
        if (prevVisibleSheet) prevVisibleSheet.classList.remove('under-sheet');
        this._settleZIndices();
      }, 680);

      return true;
    }

    /**
     * Smooth cascading page-flip jump to any page index
     */
    jumpToSheet(targetSheet) {
      const maxSheet = Math.max(0, this.totalSheets - 1);
      const clamped = Math.max(0, Math.min(maxSheet, targetSheet));
      if (clamped === this.currentSheet) return;

      if (this._jumpTimer) {
        clearTimeout(this._jumpTimer);
        this._jumpTimer = null;
      }

      const step = () => {
        if (this.currentSheet < clamped) {
          this.nextPage();
          if (this.currentSheet < clamped) this._jumpTimer = setTimeout(step, 105);
        } else if (this.currentSheet > clamped) {
          this.prevPage();
          if (this.currentSheet > clamped) this._jumpTimer = setTimeout(step, 105);
        }
      };
      step();
    }

    jumpToArtwork(artIndex) {
      // Index 0 = Portada, 1 = Artista SFW/NSFW, 2 = artworks[0], ...
      this.jumpToSheet(artIndex + 2);
    }

    _settleZIndices() {
      this.sheets.forEach((s, i) => {
        const isTurning = s.classList.contains('turning');
        const isActive = i === this.currentSheet;
        if (!isTurning) {
          s.classList.remove('under-sheet');
          s.style.zIndex = isActive ? this.totalSheets + 10 : this.totalSheets - i;
          s.style.visibility = isActive ? 'visible' : 'hidden';
        }
      });
    }

    _updateHUD() {
      const indicator = document.getElementById('page-indicator-text');
      const prevBtn = document.getElementById('btn-prev-page');
      const nextBtn = document.getElementById('btn-next-page');
      const dockPrev = document.getElementById('dock-prev-page');
      const dockNext = document.getElementById('dock-next-page');
      const maxSheet = Math.max(0, this.totalSheets - 1);

      if (indicator) {
        if (this.currentSheet === 0) {
          indicator.innerHTML = `<strong>Portada</strong> · ${this.artworks.length} obras`;
        } else if (this.currentSheet === 1) {
          indicator.innerHTML = `<strong>Artista</strong> · ${this.artworks.length} obras`;
        } else if (this.currentSheet >= maxSheet) {
          indicator.innerHTML = `<strong>Contraportada</strong>`;
        } else {
          const artIdx = this.currentSheet - 2;
          if (artIdx < this.artworks.length) {
            indicator.innerHTML = `<strong>Dibujo ${artIdx + 1}</strong> / ${this.artworks.length}`;
          } else {
            indicator.innerHTML = `<strong>Añadir Dibujo</strong>`;
          }
        }
      }

      const atStart = this.currentSheet <= 0;
      const atEnd = this.currentSheet >= maxSheet;
      if (prevBtn) prevBtn.disabled = atStart;
      if (nextBtn) nextBtn.disabled = atEnd;
      if (dockPrev) dockPrev.disabled = atStart;
      if (dockNext) dockNext.disabled = atEnd;
    }

    _bindSheetInteractions() {
      // Direct listener on Back Cover 'Volver a la Portada' button for 100% reliability
      this.sheetsContainer.querySelectorAll('[data-action="jump-cover"]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          this.jumpToSheet(0);
        });
      });

      this.sheetsContainer.onclick = (e) => {
        const trigger = e.target.closest('[data-action]');
        if (!trigger) return;

        const action = trigger.dataset.action;
        const artId = trigger.dataset.artId;

        if (action === 'open-book' || action === 'next-page') {
          this.nextPage();
        } else if (action === 'prev-page') {
          this.prevPage();
        } else if (action === 'jump-cover') {
          this.jumpToSheet(0);
        } else if (action === 'add-artwork' && !this.viewerMode && this.callbacks.onAddArtwork) {
          this.callbacks.onAddArtwork();
        } else if (action === 'inspect-3d' && this.callbacks.onInspect3D) {
          const cardEl = trigger.querySelector('.holo-card') || trigger.closest('.holo-card');
          if (cardEl && cardEl.dataset.justTilted === '1') return;
          this.callbacks.onInspect3D(artId);
        } else if (action === 'toggle-fav' && !this.viewerMode && this.callbacks.onToggleFav) {
          this.callbacks.onToggleFav(artId);
        } else if (action === 'open-gallery' && this.callbacks.onOpenGallery) {
          this.callbacks.onOpenGallery();
        }
      };
    }

    _bindGlobalNav() {
      const prevIds = ['btn-prev-page', 'dock-prev-page'];
      const nextIds = ['btn-next-page', 'dock-next-page'];
      prevIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', () => this.prevPage());
      });
      nextIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', () => this.nextPage());
      });

      // Keyboard Arrows
      window.addEventListener('keydown', (e) => {
        const activeTag = document.activeElement?.tagName;
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag)) return;
        if (document.querySelector('.modal-overlay.open')) return;
        if (global.WaifuAlbum.Studio3D?.isOpen) return;

        if (e.key === 'ArrowRight' || e.key === 'PageDown') {
          e.preventDefault();
          this.nextPage();
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          this.prevPage();
        } else if (e.key === 'Home') {
          e.preventDefault();
          this.jumpToSheet(0);
        }
      });

      // Horizontal Swipe Gesture on book margins/header/footer (leaves card surface free for finger-tilt!)
      const scene = document.getElementById('book-scene');
      if (scene) {
        scene.addEventListener('pointerdown', (e) => {
          if (e.target.closest('.holo-card')) {
            this.swipeStartX = null;
            return;
          }
          this.swipeStartX = e.clientX;
          this.swipeStartY = e.clientY;
        });

        scene.addEventListener('pointerup', (e) => {
          if (this.swipeStartX === null) return;
          const dx = e.clientX - this.swipeStartX;
          const dy = e.clientY - this.swipeStartY;
          this.swipeStartX = null;
          this.swipeStartY = null;

          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            if (dx < 0) this.nextPage();
            else this.prevPage();
          }
        });
      }

      window.addEventListener('resize', () => this.fitAllCards());
    }
  }

  global.WaifuAlbum = global.WaifuAlbum || {};
  global.WaifuAlbum.Book = new BookEngine();
})(window);
