/* ==========================================================================
   WAIFU HOLO GRIMOIRE — Main Application Controller
   Coordinates IndexedDB storage, Virtual Book, 360° 3D Studio, Upload/Edit
   Holographic Card Creator, Gallery Index, Ambient Petals & Backup tools.
   ========================================================================== */

(function (global) {
  'use strict';

  const HOLO_CYCLE = ['prism', 'galaxy', 'sakura-gold', 'cyber', 'secret-etch', 'obsidian', 'procreate-metal'];

  const state = {
    artworks: [],
    settings: {},
    viewerMode: false,
    isPreviewingViewer: false,
    editingId: null,
    draftImage: '',
    draftHolo: 'prism',
    galleryFilter: 'ALL',
    galleryQuery: ''
  };

  /* ---------- Toast Notification Helper ---------- */
  function showToast(message, icon = '✦') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span style="color:var(--accent-gold);font-size:15px;">${icon}</span><span>${global.WaifuAlbum.Holo.escapeHtml(message)}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('fade-out');
      setTimeout(() => el.remove(), 320);
    }, 3200);
  }

  /* ---------- Ambient Floating Sakura Petals & Stardust Canvas ---------- */
  class AmbientParticles {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.enabled = true;
      this.particles = [];
      this.resize();
      window.addEventListener('resize', () => this.resize());
      this._seed();
      this._loop();
    }

    resize() {
      this.w = this.canvas.width = window.innerWidth;
      this.h = this.canvas.height = window.innerHeight;
    }

    _seed() {
      this.particles = [];
      const count = 42;
      for (let i = 0; i < count; i++) {
        this.particles.push(this._makeParticle(true));
      }
    }

    _makeParticle(randomY = false) {
      const isPetal = Math.random() > 0.42;
      return {
        isPetal,
        x: Math.random() * this.w,
        y: randomY ? Math.random() * this.h : -20,
        vx: (Math.random() - 0.35) * 0.65,
        vy: isPetal ? 0.45 + Math.random() * 0.75 : -0.25 - Math.random() * 0.35,
        size: isPetal ? 5 + Math.random() * 6 : 1.5 + Math.random() * 2.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.025,
        alpha: 0.25 + Math.random() * 0.5,
        hue: isPetal ? 330 + Math.random() * 25 : (Math.random() > 0.5 ? 45 : 190)
      };
    }

    _loop() {
      if (this.enabled && !(global.WaifuAlbum.Studio3D && global.WaifuAlbum.Studio3D.isOpen)) {
        this.ctx.clearRect(0, 0, this.w, this.h);
        for (const p of this.particles) {
          p.x += p.vx + Math.sin(p.y * 0.012) * 0.28;
          p.y += p.vy;
          p.rot += p.vrot;

          if (p.y > this.h + 24 || p.y < -28 || p.x > this.w + 30 || p.x < -30) {
            Object.assign(p, this._makeParticle(false));
            if (!p.isPetal) p.y = this.h + 10;
          }

          this.ctx.save();
          this.ctx.translate(p.x, p.y);
          this.ctx.rotate(p.rot);
          this.ctx.globalAlpha = p.alpha;

          if (p.isPetal) {
            // Soft glowing anime sakura petal shape
            const grad = this.ctx.createLinearGradient(-p.size, -p.size, p.size, p.size);
            grad.addColorStop(0, `hsla(${p.hue}, 100%, 88%, 0.95)`);
            grad.addColorStop(1, `hsla(${p.hue}, 95%, 65%, 0.6)`);
            this.ctx.fillStyle = grad;
            this.ctx.beginPath();
            this.ctx.moveTo(0, -p.size);
            this.ctx.bezierCurveTo(p.size * 0.85, -p.size * 0.4, p.size * 0.65, p.size * 0.9, 0, p.size);
            this.ctx.bezierCurveTo(-p.size * 0.65, p.size * 0.9, -p.size * 0.85, -p.size * 0.4, 0, -p.size);
            this.ctx.fill();
          } else {
            // Twinkling gold/cyan stardust spark
            this.ctx.fillStyle = `hsla(${p.hue}, 100%, 80%, 0.9)`;
            this.ctx.shadowColor = `hsla(${p.hue}, 100%, 70%, 0.9)`;
            this.ctx.shadowBlur = 8;
            this.ctx.beginPath();
            this.ctx.arc(0, 0, p.size, 0, Math.PI * 2);
            this.ctx.fill();
          }

          this.ctx.restore();
        }
      }
      requestAnimationFrame(() => this._loop());
    }
  }

  let ambientParticles = null;

  /* ---------- Modal Helpers ---------- */
  function openModal(id) {
    document.getElementById(id)?.classList.add('open');
    global.WaifuAlbum.Sound.playClick();
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-overlay.open').forEach((m) => m.classList.remove('open'));
  }

  /* ---------- Apply Album Settings & Theme ---------- */
  function applySettings() {
    const s = state.settings;
    document.body.setAttribute('data-theme', s.theme || 'joseph-navy-gold');
    const brandName = document.getElementById('hud-brand-name');
    if (brandName) brandName.textContent = s.albumTitle || 'JOSEPH ARTS';
    if (ambientParticles) {
      ambientParticles.enabled = s.particlesEnabled !== false;
    }
  }

  function applyViewerMode() {
    document.body.classList.toggle('is-viewer-mode', state.viewerMode);
    const exitPill = document.getElementById('preview-exit-pill');
    if (exitPill) {
      exitPill.classList.toggle('visible', state.isPreviewingViewer);
    }
  }

  /**
   * Generates a ready-to-publish album-config.js with viewerMode: true
   * and ALL user artworks bundled in 100% original quality (Read-Only for followers).
   */
  async function downloadPublishedConfig() {
    try {
      const artworks = await global.WaifuAlbum.Storage.getAllArtworks();
      const settings = await global.WaifuAlbum.Storage.getSettings();
      const payload = {
        viewerMode: true,
        publishedAt: new Date().toISOString(),
        settings,
        publishedArtworks: artworks
      };
      const fileContent =
        `/* ==========================================================================\n` +
        `   JOSEPH ARTS — Álbum Publicado (Modo Seguidores / Solo Lectura)\n` +
        `   Generado automáticamente el ${new Date().toLocaleString('es-ES')}\n` +
        `   Contiene ${artworks.length} obras en calidad original.\n` +
        `   ========================================================================== */\n\n` +
        `window.JOSEPH_ARTS_CONFIG = ${JSON.stringify(payload, null, 2)};\n`;

      const blob = new Blob([fileContent], { type: 'application/javascript;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'album-config.js';
      a.click();
      URL.revokeObjectURL(url);

      global.WaifuAlbum.Sound.playRarityReveal();
      showToast(`¡album-config.js descargado con ${artworks.length} obras (Solo Lectura)!`, '★');
    } catch (err) {
      showToast('No se pudo generar el archivo de publicación.', '⚠');
    }
  }

  /* ---------- Artwork Upload / Edit Studio ---------- */
  function openEditorModal(artId = null) {
    if (state.viewerMode) return;
    state.editingId = artId;
    const isEdit = Boolean(artId);
    const existing = isEdit ? state.artworks.find((a) => a.id === artId) : null;

    document.getElementById('editor-modal-title').textContent =
      isEdit ? 'Editar Obra Holográfica' : 'Añadir Nuevo Dibujo al Álbum';
    document.getElementById('editor-delete-btn').style.display = isEdit ? 'inline-flex' : 'none';

    const today = new Date().toISOString().slice(0, 10);
    document.getElementById('art-title').value = existing?.title || '';
    document.getElementById('art-subtitle').value = existing?.subtitle || '';
    document.getElementById('art-rarity').value = existing?.rarity || 'SSR';
    document.getElementById('art-frame').value = existing?.frame || 'ur';
    document.getElementById('art-intensity').value = existing?.holoIntensity ?? 1.05;
    document.getElementById('art-intensity-label').textContent = `${Math.round((existing?.holoIntensity ?? 1.05) * 100)}%`;
    document.getElementById('art-date').value = existing?.date || today;
    document.getElementById('art-note').value = existing?.note || '';

    state.draftHolo = existing?.holo || 'prism';
    state.draftImage = existing?.image || '';
    document.getElementById('art-file-input').value = '';

    document.querySelectorAll('#editor-holo-picker .holo-chip').forEach((chip) => {
      chip.classList.toggle('selected', chip.dataset.holo === state.draftHolo);
    });

    updateEditorPreview();
    openModal('editor-modal');
  }

  function updateEditorPreview() {
    const stage = document.getElementById('editor-preview-stage');
    const Holo = global.WaifuAlbum.Holo;

    const previewArt = {
      id: state.editingId || 'preview',
      title: document.getElementById('art-title').value.trim() || 'Tu Nueva Waifu',
      subtitle: document.getElementById('art-subtitle').value.trim() || 'オリジナル作品 // ORIGINAL',
      rarity: document.getElementById('art-rarity').value,
      holo: state.draftHolo,
      frame: document.getElementById('art-frame').value,
      holoIntensity: parseFloat(document.getElementById('art-intensity').value),
      image: state.draftImage || './assets/samples/starlight-siren.jpg'
    };

    const previewIdx = state.editingId
      ? Math.max(0, state.artworks.findIndex((a) => a.id === state.editingId))
      : state.artworks.length;

    stage.innerHTML = `<div class="editor-preview-fit">${Holo.createHoloCardHTML(previewArt, previewIdx)}</div>`;
    const fitBox = stage.querySelector('.editor-preview-fit');
    Holo.fitCardContainerToImage(fitBox, 290, 360);
    const card = stage.querySelector('.holo-card');
    if (card) Holo.attachHoloTilt(card, 18);
  }

  async function handleImageFileSelected(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Por favor selecciona una imagen (PNG, JPG, WEBP o GIF).', '⚠');
      return;
    }
    try {
      const dataUrl = await global.WaifuAlbum.Storage.readImageFile(file);
      state.draftImage = dataUrl;
      const titleInput = document.getElementById('art-title');
      if (!titleInput.value.trim()) {
        // Suggest clean title from filename
        titleInput.value = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      }
      updateEditorPreview();
      global.WaifuAlbum.Sound.playHoloSparkle();
      showToast('¡Dibujo cargado! Mueve el cursor sobre la tarjeta para probar el holograma.', '✦');
    } catch (err) {
      showToast('Error al cargar la imagen.', '⚠');
    }
  }

  async function saveEditorArtwork() {
    const title = document.getElementById('art-title').value.trim();
    if (!state.draftImage) {
      showToast('Primero sube o arrastra tu dibujo en la zona de carga.', '⚠');
      return;
    }
    if (!title) {
      showToast('Escribe un nombre o título para tu dibujo.', '⚠');
      document.getElementById('art-title').focus();
      return;
    }

    const Storage = global.WaifuAlbum.Storage;
    const Book = global.WaifuAlbum.Book;
    const Sound = global.WaifuAlbum.Sound;

    const isEdit = Boolean(state.editingId);
    const existing = isEdit ? state.artworks.find((a) => a.id === state.editingId) : null;

    const record = {
      id: existing ? existing.id : 'art-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      title,
      subtitle: document.getElementById('art-subtitle').value.trim() || '秘蔵コレクション // ORIGINAL',
      rarity: document.getElementById('art-rarity').value,
      holo: state.draftHolo,
      frame: document.getElementById('art-frame').value,
      holoIntensity: parseFloat(document.getElementById('art-intensity').value),
      date: document.getElementById('art-date').value || new Date().toISOString().slice(0, 10),
      note: document.getElementById('art-note').value.trim(),
      favorite: existing ? Boolean(existing.favorite) : false,
      order: existing ? existing.order : state.artworks.length,
      image: state.draftImage
    };

    const saveBtn = document.getElementById('editor-save-btn');
    const prevBtnText = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = Storage.isCloudEnabled() ? '☁ Subiendo en vivo...' : 'Guardando...';

    try {
      await Storage.saveArtwork(record);
      state.artworks = await Storage.getAllArtworks();
      const newIndex = state.artworks.findIndex((a) => a.id === record.id);

      closeModal('editor-modal');
      Book.render(state.artworks, state.settings, Book.currentSheet, state.viewerMode);

      if (!isEdit) {
        Sound.playRarityReveal();
        showToast(
          Storage.isCloudEnabled()
            ? `¡"${record.title}" publicada en vivo para todos tus seguidores!`
            : `¡"${record.title}" añadida en la Página ${newIndex + 1}!`,
          '★'
        );
        setTimeout(() => Book.jumpToArtwork(newIndex), 220);
      } else {
        Sound.playHoloSparkle();
        showToast(`Obra "${record.title}" actualizada.`, '✦');
      }
    } catch (err) {
      showToast(err.message || 'No se pudo guardar la obra.', '⚠');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = prevBtnText;
    }
  }

  async function deleteCurrentEditingArtwork() {
    if (state.viewerMode || !state.editingId) return;
    const target = state.artworks.find((a) => a.id === state.editingId);
    if (!target) return;

    const ok = confirm(`¿Seguro que deseas eliminar "${target.title}" del álbum?`);
    if (!ok) return;

    const delBtn = document.getElementById('editor-delete-btn');
    const prevTxt = delBtn.textContent;
    delBtn.disabled = true;
    delBtn.textContent = 'Eliminando...';

    try {
      const Storage = global.WaifuAlbum.Storage;
      await Storage.deleteArtwork(state.editingId);
      state.artworks = await Storage.getAllArtworks();
      if (!Storage.isCloudEnabled()) {
        state.artworks.forEach((a, i) => (a.order = i));
        await Storage.saveAllArtworks(state.artworks);
      }

      closeModal('editor-modal');
      global.WaifuAlbum.Book.render(state.artworks, state.settings, null, state.viewerMode);
      global.WaifuAlbum.Sound.playClick();
      showToast(`"${target.title}" eliminada del álbum.`, '✕');
    } catch (err) {
      showToast(err.message || 'No se pudo eliminar la obra.', '⚠');
    } finally {
      delBtn.disabled = false;
      delBtn.textContent = prevTxt;
    }
  }

  /* ---------- Gallery Index / Reorder Modal ---------- */
  function renderGalleryGrid() {
    const grid = document.getElementById('gallery-grid');
    const Holo = global.WaifuAlbum.Holo;
    const esc = Holo.escapeHtml;

    const q = state.galleryQuery.toLowerCase();
    const filtered = state.artworks
      .map((art, idx) => ({ art, idx }))
      .filter(({ art }) => {
        if (state.galleryFilter === 'FAV' && !art.favorite) return false;
        if (!['ALL', 'FAV'].includes(state.galleryFilter) && art.rarity !== state.galleryFilter) return false;
        if (q) {
          const hay = `${art.title} ${art.subtitle} ${art.note}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    if (filtered.length === 0) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:42px;color:var(--text-muted);">No se encontraron dibujos con ese filtro.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map(
        ({ art, idx }) => `
        <div class="gallery-item" data-jump-idx="${idx}">
          <img class="gallery-thumb" src="${esc(art.image)}" alt="${esc(art.title)}" loading="lazy" />
          <div class="gallery-meta">
            <div class="gallery-meta-top">
              <span>DIBUJO ${String(idx + 1).padStart(2, '0')} · ${esc(art.rarity)}</span>
              <span>${!state.viewerMode && art.favorite ? '♥' : ''}</span>
            </div>
            <div class="gallery-meta-title">${esc(art.title)}</div>
            <div class="gallery-reorder">
              ${
                state.viewerMode
                  ? `<button class="gallery-mini-btn" data-3d-id="${esc(art.id)}" title="Ver en 360° 3D">✦ Ver 360° 3D</button>`
                  : `<button class="gallery-mini-btn" data-move-idx="${idx}" data-dir="-1" title="Mover antes" ${idx === 0 ? 'disabled' : ''}>←</button>
                     <button class="gallery-mini-btn" data-3d-id="${esc(art.id)}" title="Ver en 360° 3D">360°</button>
                     <button class="gallery-mini-btn" data-edit-id="${esc(art.id)}" title="Editar o eliminar obra">✎</button>
                     <button class="gallery-mini-btn" data-move-idx="${idx}" data-dir="1" title="Mover después" ${idx === state.artworks.length - 1 ? 'disabled' : ''}>→</button>`
              }
            </div>
          </div>
        </div>
      `
      )
      .join('');
  }

  async function moveArtworkOrder(idx, dir) {
    if (state.viewerMode) return;
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= state.artworks.length) return;
    const arr = [...state.artworks];
    const [item] = arr.splice(idx, 1);
    arr.splice(newIdx, 0, item);
    arr.forEach((a, i) => (a.order = i));

    await global.WaifuAlbum.Storage.saveAllArtworks(arr);
    state.artworks = arr;
    global.WaifuAlbum.Book.render(state.artworks, state.settings, global.WaifuAlbum.Book.currentSheet, state.viewerMode);
    renderGalleryGrid();
    global.WaifuAlbum.Sound.playClick();
  }

  /* ---------- Quick In-Book Actions ---------- */
  async function handleToggleFavorite(artId) {
    if (state.viewerMode) return;
    const art = state.artworks.find((a) => a.id === artId);
    if (!art) return;
    art.favorite = !art.favorite;
    await global.WaifuAlbum.Storage.saveArtwork(art);
    global.WaifuAlbum.Sound.playClick();
    global.WaifuAlbum.Book.render(state.artworks, state.settings, global.WaifuAlbum.Book.currentSheet, state.viewerMode);
    showToast(art.favorite ? `"${art.title}" añadida a Favoritas ♥` : `"${art.title}" quitada de Favoritas`, '♥');
  }

  async function handleCycleHolo(artId) {
    if (state.viewerMode) return;
    const art = state.artworks.find((a) => a.id === artId);
    if (!art) return;
    const currIdx = HOLO_CYCLE.indexOf(art.holo || 'prism');
    art.holo = HOLO_CYCLE[(currIdx + 1) % HOLO_CYCLE.length];
    await global.WaifuAlbum.Storage.saveArtwork(art);
    global.WaifuAlbum.Sound.playHoloSparkle();
    global.WaifuAlbum.Book.render(state.artworks, state.settings, global.WaifuAlbum.Book.currentSheet, state.viewerMode);
    showToast(`Holograma: ${global.WaifuAlbum.Holo.HOLO_LABELS[art.holo]}`, '✦');
  }

  function handleInspect3D(artId) {
    const idx = state.artworks.findIndex((a) => a.id === artId);
    if (idx < 0) return;
    global.WaifuAlbum.Studio3D.open(state.artworks[idx], idx, state.settings.artistName || 'Joseph Arts');
  }

  /* ---------- Bind All UI Event Listeners ---------- */
  function bindUI() {
    // Top HUD Actions
    document.getElementById('brand-home-btn').addEventListener('click', () => {
      global.WaifuAlbum.Book.jumpToSheet(0);
    });

    document.getElementById('btn-add-artwork').addEventListener('click', () => openEditorModal(null));

    document.getElementById('btn-open-gallery').addEventListener('click', () => {
      renderGalleryGrid();
      openModal('gallery-modal');
    });

    document.getElementById('btn-open-publish').addEventListener('click', () => {
      if (state.viewerMode) return;
      openModal('publish-modal');
    });

    document.getElementById('btn-download-public-config').addEventListener('click', downloadPublishedConfig);

    document.getElementById('btn-preview-viewer').addEventListener('click', () => {
      closeModal('publish-modal');
      state.viewerMode = true;
      state.isPreviewingViewer = true;
      applyViewerMode();
      global.WaifuAlbum.Book.render(state.artworks, state.settings, global.WaifuAlbum.Book.currentSheet, true);
      showToast('Vista Previa: Así verán tu álbum tus seguidores (Solo Lectura).', '👁');
    });

    document.getElementById('preview-exit-pill').addEventListener('click', () => {
      state.viewerMode = false;
      state.isPreviewingViewer = false;
      applyViewerMode();
      global.WaifuAlbum.Book.render(state.artworks, state.settings, global.WaifuAlbum.Book.currentSheet, false);
      showToast('De vuelta al Modo Creador.', '✎');
    });

    // Sound Controls
    const muteBtn = document.getElementById('btn-mute');
    const volSlider = document.getElementById('sound-volume');
    muteBtn.addEventListener('click', () => {
      const muted = global.WaifuAlbum.Sound.toggleMute();
      muteBtn.classList.toggle('active', !muted);
      muteBtn.innerHTML = muted ? '🔇' : '🔊';
      showToast(muted ? 'Sonido silenciado' : 'Sonido activado', muted ? '🔇' : '🔊');
    });
    volSlider.addEventListener('input', (e) => {
      global.WaifuAlbum.Sound.setVolume(parseFloat(e.target.value));
    });

    // Dock Quick Cover / Last Page
    document.getElementById('dock-cover-btn').addEventListener('click', () => {
      global.WaifuAlbum.Book.jumpToSheet(0);
    });
    document.getElementById('dock-add-btn').addEventListener('click', () => openEditorModal(null));

    // Close Modal Buttons & Backdrop Clicks
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.classList.remove('open');
      });
    });

    // Editor Modal: Drag & Drop + File Input
    const dropzone = document.getElementById('art-dropzone');
    const fileInput = document.getElementById('art-file-input');

    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => handleImageFileSelected(e.target.files[0]));

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      handleImageFileSelected(e.dataTransfer.files[0]);
    });

    // Live Editor Preview Bindings
    ['art-title', 'art-subtitle', 'art-rarity', 'art-frame'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateEditorPreview);
      document.getElementById(id).addEventListener('change', updateEditorPreview);
    });

    document.getElementById('art-intensity').addEventListener('input', (e) => {
      document.getElementById('art-intensity-label').textContent = `${Math.round(parseFloat(e.target.value) * 100)}%`;
      updateEditorPreview();
    });

    document.querySelectorAll('#editor-holo-picker .holo-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#editor-holo-picker .holo-chip').forEach((c) => c.classList.remove('selected'));
        chip.classList.add('selected');
        state.draftHolo = chip.dataset.holo;
        updateEditorPreview();
        global.WaifuAlbum.Sound.playHoloSparkle();
      });
    });

    document.getElementById('editor-save-btn').addEventListener('click', saveEditorArtwork);
    document.getElementById('editor-delete-btn').addEventListener('click', deleteCurrentEditingArtwork);

    // Gallery Search, Filters & Click Delegation
    document.getElementById('gallery-search').addEventListener('input', (e) => {
      state.galleryQuery = e.target.value;
      renderGalleryGrid();
    });

    document.querySelectorAll('#gallery-filters .filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('#gallery-filters .filter-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.galleryFilter = pill.dataset.filter;
        renderGalleryGrid();
      });
    });

    document.getElementById('gallery-grid').addEventListener('click', (e) => {
      const moveBtn = e.target.closest('[data-move-idx]');
      if (moveBtn) {
        e.stopPropagation();
        moveArtworkOrder(Number(moveBtn.dataset.moveIdx), Number(moveBtn.dataset.dir));
        return;
      }

      const btn3d = e.target.closest('[data-3d-id]');
      if (btn3d) {
        e.stopPropagation();
        closeModal('gallery-modal');
        handleInspect3D(btn3d.getAttribute('data-3d-id'));
        return;
      }

      const editBtn = e.target.closest('[data-edit-id]');
      if (editBtn) {
        e.stopPropagation();
        closeModal('gallery-modal');
        openEditorModal(editBtn.getAttribute('data-edit-id'));
        return;
      }

      const item = e.target.closest('[data-jump-idx]');
      if (item) {
        const idx = Number(item.dataset.jumpIdx);
        closeModal('gallery-modal');
        global.WaifuAlbum.Book.jumpToArtwork(idx);
      }
    });

    // Cloud Admin Login Form (100% Pure GitHub Live Mode)
    document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const Cloud = global.WaifuAlbum.Cloud;
      const token = document.getElementById('admin-github-token').value.trim();
      const btn = document.getElementById('btn-admin-submit');
      btn.disabled = true;
      btn.textContent = 'Verificando con GitHub...';

      try {
        await Cloud.signIn(token);
        state.viewerMode = false;
        state.isPreviewingViewer = false;
        state.artworks = await global.WaifuAlbum.Storage.getAllArtworks();
        applyViewerMode();
        updateCloudAdminButtons();
        closeModal('admin-login-modal');
        document.getElementById('admin-github-token').value = '';
        global.WaifuAlbum.Book.render(state.artworks, state.settings, 0, false);
        global.WaifuAlbum.Sound.playRarityReveal();
        showToast('¡Conectado a GitHub! Todo lo que subas aparecerá en vivo.', '★');
      } catch (err) {
        showToast(err.message || 'Token de GitHub inválido.', '⚠');
      } finally {
        btn.disabled = false;
        btn.textContent = '✦ Activar Modo Creador En Vivo';
      }
    });

    document.getElementById('btn-admin-logout').addEventListener('click', async () => {
      const Cloud = global.WaifuAlbum.Cloud;
      Cloud.signOut();
      state.viewerMode = !Cloud.isLocalEnvironment();
      state.isPreviewingViewer = false;
      applyViewerMode();
      updateCloudAdminButtons();
      state.artworks = await global.WaifuAlbum.Storage.getAllArtworks();
      global.WaifuAlbum.Book.render(state.artworks, state.settings, 0, state.viewerMode);
      showToast('Sesión cerrada. Álbum en Modo Seguidores.', '🔒');
    });

    // Secret 5 quick clicks on the Joseph Arts logo opens GitHub Creator Mode
    let logoTapCount = 0;
    let logoTapTimer = null;
    document.getElementById('brand-home-btn').addEventListener('click', () => {
      const cfg = global.JOSEPH_ARTS_CONFIG && global.JOSEPH_ARTS_CONFIG.github;
      if (!cfg || !cfg.enabled) return;
      logoTapCount++;
      clearTimeout(logoTapTimer);
      logoTapTimer = setTimeout(() => (logoTapCount = 0), 1600);
      if (logoTapCount >= 5) {
        logoTapCount = 0;
        if (global.WaifuAlbum.Cloud.isAuthenticated()) {
          state.viewerMode = false;
          applyViewerMode();
          updateCloudAdminButtons();
          global.WaifuAlbum.Book.render(state.artworks, state.settings, global.WaifuAlbum.Book.currentSheet, false);
          showToast('Modo Creador En Vivo activado.', '👑');
        } else {
          openModal('admin-login-modal');
        }
      }
    });

    // Escape closes modals
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !global.WaifuAlbum.Studio3D.isOpen) {
        closeAllModals();
      }
    });
  }

  function updateCloudAdminButtons() {
    const Cloud = global.WaifuAlbum.Cloud;
    const logoutBtn = document.getElementById('btn-admin-logout');
    const publishBtn = document.getElementById('btn-open-publish');
    const adminBadge = document.getElementById('hud-admin-badge');
    const inLiveAdmin = Cloud.isEnabled() && Cloud.isAuthenticated() && !state.viewerMode;

    if (adminBadge) adminBadge.style.display = inLiveAdmin ? 'inline-flex' : 'none';
    if (Cloud.isEnabled()) {
      if (logoutBtn) logoutBtn.style.display = inLiveAdmin ? 'inline-flex' : 'none';
      if (publishBtn) publishBtn.style.display = 'none';
    } else {
      if (logoutBtn) logoutBtn.style.display = 'none';
    }
  }

  /* ---------- Bootstrap ---------- */
  async function bootstrap() {
    const Storage = global.WaifuAlbum.Storage;
    const Book = global.WaifuAlbum.Book;
    const Studio3D = global.WaifuAlbum.Studio3D;
    const Cloud = global.WaifuAlbum.Cloud;

    const params = new URLSearchParams(window.location.search);
    const wantsAdmin = params.get('admin') === '1';

    Cloud.loadSession();

    if (Cloud.isEnabled()) {
      // Public URL (without ?admin=1) ALWAYS shows exact Read-Only Followers view,
      // even on Joseph's own browser! Admin Mode activates ONLY with ?admin=1 (or 5 logo taps).
      state.viewerMode = !(wantsAdmin && Cloud.isAuthenticated());
    } else {
      const configViewer = Boolean(global.JOSEPH_ARTS_CONFIG && global.JOSEPH_ARTS_CONFIG.viewerMode);
      const urlViewer = params.get('modo') === 'seguidores' || params.get('view') === 'public';
      state.viewerMode = configViewer || urlViewer;
    }

    applyViewerMode();
    updateCloudAdminButtons();

    ambientParticles = new AmbientParticles(document.getElementById('ambient-canvas'));

    await Storage.init();
    try {
      state.artworks = await Storage.getAllArtworks();
    } catch (err) {
      state.artworks = [];
      showToast('No se pudieron cargar las obras desde GitHub.', '⚠');
    }
    state.settings =
      (global.JOSEPH_ARTS_CONFIG && global.JOSEPH_ARTS_CONFIG.settings)
        ? global.JOSEPH_ARTS_CONFIG.settings
        : await Storage.getSettings();
    applySettings();

    Book.init({
      onAddArtwork: () => openEditorModal(null),
      onEditArtwork: (id) => openEditorModal(id),
      onInspect3D: (id) => handleInspect3D(id),
      onToggleFav: (id) => handleToggleFavorite(id),
      onCycleHolo: (id) => handleCycleHolo(id),
      onOpenGallery: () => {
        renderGalleryGrid();
        openModal('gallery-modal');
      }
    });

    Studio3D.init({
      onArtworkUpdated: async (updatedArt) => {
        if (state.viewerMode) return;
        await Storage.saveArtwork(updatedArt);
        state.artworks = await Storage.getAllArtworks();
        Book.render(state.artworks, state.settings, Book.currentSheet, state.viewerMode);
      }
    });

    bindUI();
    Book.render(state.artworks, state.settings, 0, state.viewerMode);

    // If Creator opened ?admin=1 while logged out, show GitHub Token Login automatically
    if (wantsAdmin && !Cloud.isAuthenticated()) {
      openModal('admin-login-modal');
    } else if (wantsAdmin && Cloud.isAuthenticated()) {
      showToast('Modo Creador En Vivo activo — puedes subir y editar dibujos.', '👑');
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
