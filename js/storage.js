/* ==========================================================================
   WAIFU HOLO GRIMOIRE — Persistent IndexedDB Art Collection Storage
   Supports unlimited high-resolution user drawings, metadata, favorites,
   reordering, album cover customization, and full JSON Export / Import.
   ========================================================================== */

(function (global) {
  'use strict';

  const DB_NAME = 'WaifuHoloGrimoireDB';
  const DB_VERSION = 1;
  const STORE_ARTWORKS = 'artworks';
  const STORE_META = 'meta';

  const DEFAULT_SETTINGS = {
    albumTitle: 'JOSEPH ARTS',
    albumSubtitle: 'Waifu Collection · Edición Holográfica',
    artistName: 'Joseph Arts',
    theme: 'joseph-navy-gold',
    particlesEnabled: true
  };

  const REMOVED_SAMPLE_IDS = new Set([
    'sample-sakura-empress',
    'sample-cyber-valkyrie',
    'sample-crimson-sorceress'
  ]);

  const SAMPLE_ARTWORKS = [
    {
      id: 'sample-starlight-siren',
      title: 'Starlight Siren · Aurelia',
      subtitle: '星海の歌姫 // CELESTIAL LGR',
      rarity: 'LGR',
      holo: 'galaxy',
      frame: 'crystal',
      holoIntensity: 1.15,
      note: 'Prueba los efectos holográficos y el nuevo efecto Metálico 3D estilo Procreate.',
      date: '2026-12-22',
      favorite: true,
      order: 0,
      image: './assets/samples/starlight-siren.jpg'
    }
  ];

  class AlbumStorage {
    constructor() {
      this.db = null;
      this.useFallback = false;
    }

    async init() {
      if (!window.indexedDB) {
        this.useFallback = true;
      } else {
        try {
          this.db = await new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (e) => {
              const db = e.target.result;
              if (!db.objectStoreNames.contains(STORE_ARTWORKS)) {
                db.createObjectStore(STORE_ARTWORKS, { keyPath: 'id' });
              }
              if (!db.objectStoreNames.contains(STORE_META)) {
                db.createObjectStore(STORE_META, { keyPath: 'key' });
              }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
        } catch (err) {
          console.warn('IndexedDB unavailable, falling back to localStorage:', err);
          this.useFallback = true;
        }
      }

      // In Cloud Mode (GitHub Pages) or Published Bundle Mode, artworks live online —
      // never try to write local seed samples to GitHub API!
      if (this.isCloudEnabled() || this.isPublishedBundle()) {
        return;
      }

      // Seed initial sample only on very first local launch
      const initialized = await this.getMeta('initialized');
      if (!initialized) {
        for (const art of SAMPLE_ARTWORKS) {
          await this.saveArtwork(art);
        }
        await this.saveMeta('settings', DEFAULT_SETTINGS);
        await this.saveMeta('initialized', true);
        await this.saveMeta('brandMigratedJosephArts', true);
        await this.saveMeta('removedFirst3SamplesV1', true);
      } else {
        // Seamless one-time upgrade from generic defaults to Joseph Arts branding
        const migrated = await this.getMeta('brandMigratedJosephArts');
        if (!migrated) {
          const current = (await this.getMeta('settings')) || {};
          const upgraded = {
            ...DEFAULT_SETTINGS,
            ...current,
            albumTitle: (!current.albumTitle || current.albumTitle === 'WAIFU GRIMOIRE') ? DEFAULT_SETTINGS.albumTitle : current.albumTitle,
            albumSubtitle: (!current.albumSubtitle || current.albumSubtitle === 'Edición Coleccionista Holográfica') ? DEFAULT_SETTINGS.albumSubtitle : current.albumSubtitle,
            artistName: (!current.artistName || current.artistName === 'Mi Estudio de Arte') ? DEFAULT_SETTINGS.artistName : current.artistName,
            theme: (!current.theme || current.theme === 'midnight-sakura') ? DEFAULT_SETTINGS.theme : current.theme
          };
          await this.saveMeta('settings', upgraded);
          await this.saveMeta('brandMigratedJosephArts', true);
        }

        // One-time removal of the first 3 preloaded sample artworks while keeping ALL user drawings
        const cleaned3 = await this.getMeta('removedFirst3SamplesV1');
        if (!cleaned3) {
          const all = await this.getAllArtworks();
          const kept = all.filter((a) => !REMOVED_SAMPLE_IDS.has(a.id));
          kept.forEach((a, idx) => (a.order = idx));
          await this.saveAllArtworks(kept);
          await this.saveMeta('removedFirst3SamplesV1', true);
        }
      }
    }

    isCloudEnabled() {
      return Boolean(global.WaifuAlbum && global.WaifuAlbum.Cloud && global.WaifuAlbum.Cloud.isEnabled());
    }

    isPublishedBundle() {
      const cfg = global.JOSEPH_ARTS_CONFIG;
      return Boolean(cfg && cfg.viewerMode && Array.isArray(cfg.publishedArtworks));
    }

    async getAllArtworks() {
      if (this.isCloudEnabled()) {
        return global.WaifuAlbum.Cloud.fetchArtworks();
      }
      if (this.isPublishedBundle()) {
        return [...global.JOSEPH_ARTS_CONFIG.publishedArtworks].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      }
      let list = [];
      if (this.useFallback) {
        try {
          list = JSON.parse(localStorage.getItem('waifu_artworks') || '[]');
        } catch {
          list = [];
        }
      } else {
        list = await new Promise((resolve, reject) => {
          const tx = this.db.transaction(STORE_ARTWORKS, 'readonly');
          const req = tx.objectStore(STORE_ARTWORKS).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
      }
      return list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }

    async saveArtwork(artwork) {
      if (this.isCloudEnabled()) {
        return global.WaifuAlbum.Cloud.saveArtwork(artwork);
      }
      if (this.isPublishedBundle()) return artwork;
      if (this.useFallback) {
        const list = await this.getAllArtworks();
        const idx = list.findIndex((a) => a.id === artwork.id);
        if (idx >= 0) list[idx] = artwork;
        else list.push(artwork);
        localStorage.setItem('waifu_artworks', JSON.stringify(list));
        return artwork;
      }

      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(STORE_ARTWORKS, 'readwrite');
        tx.objectStore(STORE_ARTWORKS).put(artwork);
        tx.oncomplete = () => resolve(artwork);
        tx.onerror = () => reject(tx.error);
      });
    }

    async saveAllArtworks(artworks) {
      if (this.isCloudEnabled()) {
        return global.WaifuAlbum.Cloud.saveAllOrders(artworks);
      }
      if (this.isPublishedBundle()) return;
      if (this.useFallback) {
        localStorage.setItem('waifu_artworks', JSON.stringify(artworks));
        return;
      }
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(STORE_ARTWORKS, 'readwrite');
        const store = tx.objectStore(STORE_ARTWORKS);
        store.clear();
        artworks.forEach((art, index) => {
          store.put({ ...art, order: index });
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    async deleteArtwork(id) {
      if (this.isCloudEnabled()) {
        return global.WaifuAlbum.Cloud.deleteArtwork(id);
      }
      if (this.isPublishedBundle()) return;
      if (this.useFallback) {
        const list = (await this.getAllArtworks()).filter((a) => a.id !== id);
        localStorage.setItem('waifu_artworks', JSON.stringify(list));
        return;
      }
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(STORE_ARTWORKS, 'readwrite');
        tx.objectStore(STORE_ARTWORKS).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    async getMeta(key) {
      if (this.useFallback) {
        try {
          const val = localStorage.getItem('waifu_meta_' + key);
          return val ? JSON.parse(val) : null;
        } catch {
          return null;
        }
      }
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(STORE_META, 'readonly');
        const req = tx.objectStore(STORE_META).get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => reject(req.error);
      });
    }

    async saveMeta(key, value) {
      if (this.useFallback) {
        localStorage.setItem('waifu_meta_' + key, JSON.stringify(value));
        return;
      }
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(STORE_META, 'readwrite');
        tx.objectStore(STORE_META).put({ key, value });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    async getSettings() {
      const saved = await this.getMeta('settings');
      return { ...DEFAULT_SETTINGS, ...(saved || {}) };
    }

    async saveSettings(settings) {
      await this.saveMeta('settings', { ...DEFAULT_SETTINGS, ...settings });
    }

    async exportBackup() {
      const artworks = await this.getAllArtworks();
      const settings = await this.getSettings();
      return {
        format: 'waifu-holo-grimoire-v1',
        exportedAt: new Date().toISOString(),
        settings,
        artworks
      };
    }

    async importBackup(data) {
      if (!data || !Array.isArray(data.artworks)) {
        throw new Error('Archivo de respaldo inválido.');
      }
      if (data.settings) {
        await this.saveSettings(data.settings);
      }
      await this.saveAllArtworks(data.artworks);
      await this.saveMeta('initialized', true);
    }

    /**
     * Reads a user-selected image File into a crisp Data URL (preserves GIFs & PNGs)
     */
    readImageFile(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.readAsDataURL(file);
      });
    }
  }

  global.WaifuAlbum = global.WaifuAlbum || {};
  global.WaifuAlbum.Storage = new AlbumStorage();
  global.WaifuAlbum.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
})(window);
