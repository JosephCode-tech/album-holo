/* ==========================================================================
   WAIFU HOLO GRIMOIRE — 360° 3D Collectible Card Inspection Studio Engine
   Full 360° X/Y free orbit with inertia, solid 3D card slab, ornate card back,
   angle-coupled holographic foil refraction, zoom (0.5x–4.5x) & pan.
   ========================================================================== */

(function (global) {
  'use strict';

  class Studio3DEngine {
    constructor() {
      this.overlay = null;
      this.viewport = null;
      this.zoomPanEl = null;
      this.rigEl = null;
      this.frontContainer = null;
      this.backEl = null;

      this.isOpen = false;
      this.currentArtwork = null;
      this.currentIndex = 0;
      this.onArtworkUpdated = null;

      // 3D State
      this.rotX = 0;
      this.rotY = 0;
      this.targetRotX = 0;
      this.targetRotY = 0;
      this.velX = 0;
      this.velY = 0;

      // Zoom & Pan State
      this.zoom = 1;
      this.targetZoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.targetPanX = 0;
      this.targetPanY = 0;

      // Modes
      this.autoSpin = false;
      this.panMode = false;
      this.isDragging = false;
      this.dragMode = 'orbit'; // 'orbit' | 'pan'
      this.lastX = 0;
      this.lastY = 0;

      // Pinch zoom tracking
      this.pointers = new Map();
      this.lastPinchDist = null;

      this.rafId = null;
    }

    init({ onArtworkUpdated }) {
      this.onArtworkUpdated = onArtworkUpdated;
      this.overlay = document.getElementById('studio3d-overlay');
      this.viewport = document.getElementById('studio3d-viewport');
      this.zoomPanEl = document.getElementById('card3d-zoom-pan');
      this.rigEl = document.getElementById('card3d-rig');
      this.frontContainer = document.getElementById('card3d-face-front');
      this.backEl = document.getElementById('card3d-face-back');

      this._bindEvents();
    }

    open(artwork, index = 0, artistName = 'Joseph Arts') {
      if (!artwork) return;
      this.currentArtwork = artwork;
      this.currentIndex = index;
      this.isOpen = true;

      const Holo = global.WaifuAlbum.Holo;
      const Sound = global.WaifuAlbum.Sound;

      // Header Info
      document.getElementById('studio3d-title').textContent = artwork.title || 'Sin Título';
      document.getElementById('studio3d-subtitle').textContent =
        `${artwork.subtitle || 'Colección Oficial Joseph Arts'} · ${Holo.formatSerial(index)}`;

      const rarityBadge = document.getElementById('studio3d-rarity');
      rarityBadge.className = `rarity-tag rarity-${artwork.rarity || 'UR'}`;
      rarityBadge.textContent = artwork.rarity || 'UR';

      // Render Front Collectible Card
      this._frontCardEl = null;
      this._lastAppliedZoom = 0;
      this._lastDispY = null;
      this._lastDispX = null;
      this._lastDispZoom = null;
      this.frontContainer.innerHTML = Holo.createHoloCardHTML(artwork, index, 'studio3d-card');

      // Dynamically adapt 3D card slab dimensions to the exact shape of the drawing's canvas!
      this.baseCardW = 350;
      this.baseCardH = 490;
      const artImg = this.frontContainer.querySelector('.holo-art');
      const apply3DCardShape = () => {
        if (!artImg || !artImg.naturalWidth || !artImg.naturalHeight) return;
        const maxW = Math.min(620, window.innerWidth * 0.78);
        const maxH = Math.min(520, window.innerHeight * 0.62);
        const box = Holo.computeFittedBox(artImg.naturalWidth, artImg.naturalHeight, maxW, maxH);
        this.baseCardW = box.width;
        this.baseCardH = box.height;
        this.rigEl.style.setProperty('--card-w', `${(this.baseCardW * this.zoom).toFixed(1)}px`);
        this.rigEl.style.setProperty('--card-h', `${(this.baseCardH * this.zoom).toFixed(1)}px`);
      };
      if (artImg) {
        if (artImg.complete && artImg.naturalWidth > 0) apply3DCardShape();
        else artImg.addEventListener('load', apply3DCardShape, { once: true });
      }

      // Sync Live Controls
      document.getElementById('studio3d-holo-select').value = artwork.holo || 'prism';
      const intensity = artwork.holoIntensity ?? 1;
      document.getElementById('studio3d-intensity').value = intensity;
      document.getElementById('studio3d-intensity-val').textContent = `${Math.round(intensity * 100)}%`;

      // Reset camera with dramatic entrance spin
      this.rotX = 12;
      this.rotY = -36;
      this.targetRotX = 4;
      this.targetRotY = 0;
      this.velX = 0;
      this.velY = 0;
      this.zoom = 0.88;
      this.targetZoom = 1.05;
      this.panX = 0;
      this.panY = 0;
      this.targetPanX = 0;
      this.targetPanY = 0;
      this.autoSpin = false;
      this.panMode = false;
      this._syncModeButtons();

      this.overlay.classList.add('open');
      Sound.playHoloSparkle();

      if (!this.rafId) {
        this._animate();
      }
    }

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.autoSpin = false;
      this.overlay.classList.remove('open');
      global.WaifuAlbum.Sound.playClick();
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    _bindEvents() {
      // Close button
      document.getElementById('studio3d-close').addEventListener('click', () => this.close());

      // Auto-Spin 360° Turntable
      document.getElementById('studio3d-autospin').addEventListener('click', () => {
        this.autoSpin = !this.autoSpin;
        this._syncModeButtons();
        global.WaifuAlbum.Sound.playClick();
      });

      // Flip 180° (Front <-> Back)
      document.getElementById('studio3d-flip').addEventListener('click', () => {
        this.autoSpin = false;
        this.velY = 0;
        const normalized = ((this.targetRotY % 360) + 360) % 360;
        if (normalized > 90 && normalized < 270) {
          this.targetRotY = Math.round(this.targetRotY / 360) * 360;
        } else {
          this.targetRotY = Math.round(this.targetRotY / 360) * 360 + 180;
        }
        this._syncModeButtons();
        global.WaifuAlbum.Sound.playPageFlip(true);
      });

      // Toggle Pan Mode
      document.getElementById('studio3d-pan-toggle').addEventListener('click', () => {
        this.panMode = !this.panMode;
        this._syncModeButtons();
        global.WaifuAlbum.Sound.playClick();
      });

      // Reset View
      document.getElementById('studio3d-reset').addEventListener('click', () => {
        this.autoSpin = false;
        this.panMode = false;
        this.targetRotX = 0;
        this.targetRotY = 0;
        this.velX = 0;
        this.velY = 0;
        this.targetZoom = 1.05;
        this.targetPanX = 0;
        this.targetPanY = 0;
        this._syncModeButtons();
        global.WaifuAlbum.Sound.playClick();
      });

      // Zoom Buttons & Slider
      const zoomSlider = document.getElementById('studio3d-zoom-slider');
      document.getElementById('studio3d-zoom-in').addEventListener('click', () => {
        this.setZoom(this.targetZoom + 0.35);
      });
      document.getElementById('studio3d-zoom-out').addEventListener('click', () => {
        this.setZoom(this.targetZoom - 0.35);
      });
      zoomSlider.addEventListener('input', (e) => {
        this.setZoom(parseFloat(e.target.value));
      });

      // Live Holo Style Switcher
      document.getElementById('studio3d-holo-select').addEventListener('change', (e) => {
        if (!this.currentArtwork) return;
        const holo = e.target.value;
        this.currentArtwork.holo = holo;
        const card = this.frontContainer.querySelector('.holo-card');
        if (card) card.setAttribute('data-holo', holo);
        global.WaifuAlbum.Sound.playHoloSparkle();
        if (this.onArtworkUpdated) this.onArtworkUpdated(this.currentArtwork);
      });

      // Live Holo Intensity Slider
      document.getElementById('studio3d-intensity').addEventListener('input', (e) => {
        if (!this.currentArtwork) return;
        const val = parseFloat(e.target.value);
        this.currentArtwork.holoIntensity = val;
        document.getElementById('studio3d-intensity-val').textContent = `${Math.round(val * 100)}%`;
        const card = this.frontContainer.querySelector('.holo-card');
        if (card) card.style.setProperty('--holo-intensity', val.toFixed(2));
        if (this.onArtworkUpdated) this.onArtworkUpdated(this.currentArtwork);
      });

      // Studio Lighting Environment Swatches
      document.querySelectorAll('.light-dot').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.light-dot').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.overlay.setAttribute('data-light', btn.dataset.light);
          global.WaifuAlbum.Sound.playClick();
        });
      });

      // Mouse Wheel Zoom
      this.viewport.addEventListener(
        'wheel',
        (e) => {
          if (!this.isOpen) return;
          e.preventDefault();
          const delta = -Math.sign(e.deltaY) * 0.22;
          this.setZoom(this.targetZoom + delta);
        },
        { passive: false }
      );

      // Disable right-click menu on 3D canvas so Right-Click Drag can Pan!
      this.viewport.addEventListener('contextmenu', (e) => e.preventDefault());

      // Pointer Drag for 360° Free Orbit + Pan + Pinch Zoom
      this.viewport.addEventListener('pointerdown', (e) => {
        if (!this.isOpen) return;
        this.viewport.setPointerCapture(e.pointerId);
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (this.pointers.size === 1) {
          this.isDragging = true;
          this.autoSpin = false;
          this._syncModeButtons();
          this.dragMode = (this.panMode || e.button === 2 || e.shiftKey) ? 'pan' : 'orbit';
          this.lastX = e.clientX;
          this.lastY = e.clientY;
          this.velX = 0;
          this.velY = 0;
        }
      });

      this.viewport.addEventListener('pointermove', (e) => {
        if (!this.isOpen) return;
        if (this.pointers.has(e.pointerId)) {
          this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        // Two-finger pinch zoom on touch screens
        if (this.pointers.size === 2) {
          const pts = Array.from(this.pointers.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (this.lastPinchDist !== null) {
            const diff = (dist - this.lastPinchDist) * 0.008;
            this.setZoom(this.targetZoom + diff);
          }
          this.lastPinchDist = dist;
          return;
        }

        if (!this.isDragging) return;

        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;

        if (this.dragMode === 'pan') {
          this.targetPanX += dx;
          this.targetPanY += dy;
        } else {
          // Full 360° free orbit on both X & Y axes!
          const sensitivity = 0.55;
          this.targetRotY += dx * sensitivity;
          this.targetRotX -= dy * sensitivity;
          this.velY = dx * 0.28;
          this.velX = -dy * 0.28;
        }
      });

      const endPointer = (e) => {
        this.pointers.delete(e.pointerId);
        if (this.pointers.size < 2) this.lastPinchDist = null;
        if (this.pointers.size === 0) this.isDragging = false;
      };

      this.viewport.addEventListener('pointerup', endPointer);
      this.viewport.addEventListener('pointercancel', endPointer);

      // Double-click to zoom in/reset quickly
      this.viewport.addEventListener('dblclick', () => {
        if (this.targetZoom > 1.8) {
          this.setZoom(1.05);
          this.targetPanX = 0;
          this.targetPanY = 0;
        } else {
          this.setZoom(2.4);
        }
      });

      // ESC key closes studio
      window.addEventListener('keydown', (e) => {
        if (!this.isOpen) return;
        if (e.key === 'Escape') this.close();
        if (e.key === '+' || e.key === '=') this.setZoom(this.targetZoom + 0.3);
        if (e.key === '-') this.setZoom(this.targetZoom - 0.3);
      });
    }

    setZoom(val) {
      this.targetZoom = Math.max(0.5, Math.min(4.5, val));
      const slider = document.getElementById('studio3d-zoom-slider');
      if (slider) slider.value = this.targetZoom.toFixed(2);
    }

    _syncModeButtons() {
      const autoBtn = document.getElementById('studio3d-autospin');
      const panBtn = document.getElementById('studio3d-pan-toggle');
      if (autoBtn) autoBtn.classList.toggle('active', this.autoSpin);
      if (panBtn) panBtn.classList.toggle('active', this.panMode);
      if (this.viewport) this.viewport.classList.toggle('pan-mode', this.panMode);
    }

    _animate() {
      if (!this.isOpen) return;

      // Auto-Spin 360° cinematic showcase
      if (this.autoSpin && !this.isDragging) {
        this.targetRotY += 0.65;
        this.targetRotX = Math.sin(this.targetRotY * 0.025) * 14;
      } else if (!this.isDragging) {
        // Gentle inertia momentum decay
        this.targetRotY += this.velY;
        this.targetRotX += this.velX;
        this.velY *= 0.92;
        this.velX *= 0.92;
        if (Math.abs(this.velY) < 0.02) this.velY = 0;
        if (Math.abs(this.velX) < 0.02) this.velX = 0;
      }

      // Smooth spring interpolation
      const lerp = 0.16;
      this.rotX += (this.targetRotX - this.rotX) * lerp;
      this.rotY += (this.targetRotY - this.rotY) * lerp;
      this.zoom += (this.targetZoom - this.zoom) * 0.18;
      this.panX += (this.targetPanX - this.panX) * 0.18;
      this.panY += (this.targetPanY - this.panY) * 0.18;

      // CRITICAL 60FPS MOBILE OPTIMIZATION:
      // Only resize layout box when zoom ACTUALLY changes — ZERO reflows during 360° spinning!
      if (this.baseCardW && this.baseCardH && Math.abs(this.zoom - (this._lastAppliedZoom || 0)) > 0.004) {
        this._lastAppliedZoom = this.zoom;
        this.rigEl.style.setProperty('--card-w', `${(this.baseCardW * this.zoom).toFixed(1)}px`);
        this.rigEl.style.setProperty('--card-h', `${(this.baseCardH * this.zoom).toFixed(1)}px`);
      }

      // Apply pure GPU 3D transforms
      this.zoomPanEl.style.transform =
        `translate3d(${this.panX.toFixed(1)}px, ${this.panY.toFixed(1)}px, 0)`;
      this.rigEl.style.transform =
        `rotateX(${this.rotX.toFixed(2)}deg) rotateY(${this.rotY.toFixed(2)}deg)`;

      // Map real 3D viewing angle directly into Holographic / Procreate Metallic shader uniforms!
      const radY = (this.rotY * Math.PI) / 180;
      const radX = (this.rotX * Math.PI) / 180;
      const mx = 50 + Math.sin(radY) * 48;
      const my = 50 - Math.sin(radX) * 48;
      const posX = ((this.rotY * 1.8) % 100 + 100) % 100;
      const posY = ((this.rotX * 1.8) % 100 + 100) % 100;
      const angle = 125 + this.rotY * 0.85 + this.rotX * 0.6;
      const hyp = Math.min(1, 0.38 + Math.abs(Math.sin(radY)) * 0.55 + Math.abs(Math.sin(radX)) * 0.35);

      const frontCard = this._frontCardEl || this.frontContainer.querySelector('.holo-card');
      this._frontCardEl = frontCard;
      if (frontCard) {
        frontCard.style.setProperty('--mx', `${mx.toFixed(1)}%`);
        frontCard.style.setProperty('--my', `${my.toFixed(1)}%`);
        frontCard.style.setProperty('--pos-x', `${posX.toFixed(1)}%`);
        frontCard.style.setProperty('--pos-y', `${posY.toFixed(1)}%`);
        frontCard.style.setProperty('--angle', `${angle.toFixed(1)}deg`);
        frontCard.style.setProperty('--hyp', hyp.toFixed(3));
      }

      if (this.backEl) {
        this.backEl.style.setProperty('--pos-x', `${posX.toFixed(1)}%`);
        this.backEl.style.setProperty('--pos-y', `${posY.toFixed(1)}%`);
        this.backEl.style.setProperty('--angle', `${angle.toFixed(1)}deg`);
      }

      // Live Telemetry HUD (only touch DOM when rounded values change)
      const dispY = Math.round(((this.rotY % 360) + 360) % 360);
      const dispX = Math.round(((this.rotX % 360) + 360) % 360);
      const dispZoom = Math.round(this.zoom * 100);
      if (dispY !== this._lastDispY || dispX !== this._lastDispX) {
        this._lastDispY = dispY;
        this._lastDispX = dispX;
        document.getElementById('studio3d-angle-readout').textContent = `360° · Y:${dispY}° X:${dispX}°`;
      }
      if (dispZoom !== this._lastDispZoom) {
        this._lastDispZoom = dispZoom;
        document.getElementById('studio3d-zoom-readout').textContent = `${dispZoom}%`;
      }

      this.rafId = requestAnimationFrame(() => this._animate());
    }
  }

  global.WaifuAlbum = global.WaifuAlbum || {};
  global.WaifuAlbum.Studio3D = new Studio3DEngine();
})(window);
