/* ==========================================================================
   JOSEPH ARTS — 100% Pure GitHub Cloud Engine (GitHub Pages + GitHub API)
   Zero external databases (no Supabase needed!):
   - Public Followers: Instant Read-Only album loaded from artworks/catalog.json
   - Creator (Joseph Arts): Secure GitHub Token stored ONLY in your browser.
     Uploading/editing/deleting commits directly to JosephCode-tech/album-holo
     in 100% original lossless image quality!
   ========================================================================== */

(function (global) {
  'use strict';

  const TOKEN_KEY = 'joseph_arts_github_token';

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  class GitHubCloud {
    constructor() {
      this.token = null;
      this.cachedArtworks = null;
    }

    getConfig() {
      return (global.JOSEPH_ARTS_CONFIG && global.JOSEPH_ARTS_CONFIG.github) || {};
    }

    isLocalEnvironment() {
      const proto = window.location.protocol;
      const host = window.location.hostname;
      return proto === 'file:' || host === 'localhost' || host === '127.0.0.1';
    }

    /**
     * Cloud mode is automatically active on GitHub Pages / public HTTPS domains,
     * OR locally if Joseph explicitly signed in with his GitHub Token.
     */
    isEnabled() {
      const c = this.getConfig();
      if (!c.enabled || !c.owner || !c.repo) return false;
      if (!this.isLocalEnvironment()) return true;
      return this.isAuthenticated();
    }

    getApiBase() {
      const c = this.getConfig();
      return `https://api.github.com/repos/${c.owner}/${c.repo}`;
    }

    getRawBase() {
      const c = this.getConfig();
      return `https://raw.githubusercontent.com/${c.owner}/${c.repo}/${c.branch || 'main'}`;
    }

    getCatalogPath() {
      return this.getConfig().catalogPath || 'artworks/catalog.json';
    }

    getMediaFolder() {
      return this.getConfig().mediaFolder || 'artworks/images';
    }

    getBranch() {
      return this.getConfig().branch || 'main';
    }

    loadSession() {
      try {
        const saved = localStorage.getItem(TOKEN_KEY);
        this.token = saved ? saved.trim() : null;
      } catch {
        this.token = null;
      }
      return this.token;
    }

    isAuthenticated() {
      if (!this.token) this.loadSession();
      return Boolean(this.token);
    }

    async signIn(tokenInput) {
      const cleanToken = String(tokenInput || '').trim();
      if (!cleanToken) throw new Error('Ingresa tu Token de GitHub.');

      const res = await fetch(this.getApiBase(), {
        headers: {
          Authorization: `Bearer ${cleanToken}`,
          Accept: 'application/vnd.github+json'
        }
      });

      if (!res.ok) {
        throw new Error('Token inválido o sin acceso al repositorio.');
      }

      const repoData = await res.json();
      if (repoData.permissions && repoData.permissions.push === false) {
        throw new Error('Este Token solo tiene lectura. Activa el permiso "Contents: Read and write".');
      }

      this.token = cleanToken;
      localStorage.setItem(TOKEN_KEY, cleanToken);
      return repoData;
    }

    signOut() {
      this.token = null;
      localStorage.removeItem(TOKEN_KEY);
    }

    async fetchArtworks() {
      // 1. Try fresh raw.githubusercontent.com first (instant updates without waiting for Pages rebuild!)
      const rawUrl = `${this.getRawBase()}/${this.getCatalogPath()}?t=${Date.now()}`;
      try {
        const res = await fetch(rawUrl, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            this.cachedArtworks = data.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            return this.cachedArtworks;
          }
        }
      } catch {
        // Fallback to local relative catalog.json below
      }

      // 2. Fallback to GitHub Pages static catalog.json
      const fallbackRes = await fetch(`./${this.getCatalogPath()}?t=${Date.now()}`, { cache: 'no-store' });
      if (fallbackRes.ok) {
        const data = await fallbackRes.json();
        if (Array.isArray(data)) {
          this.cachedArtworks = data.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          return this.cachedArtworks;
        }
      }

      return [];
    }

    async _getFileSha(path) {
      const headers = { Accept: 'application/vnd.github+json' };
      if (this.token) headers.Authorization = `Bearer ${this.token}`;

      const res = await fetch(`${this.getApiBase()}/contents/${path}?ref=${this.getBranch()}&t=${Date.now()}`, {
        headers,
        cache: 'no-store'
      });
      if (res.status === 404) return null;
      if (!res.ok) return null;
      const data = await res.json();
      return data.sha || null;
    }

    async _putFile(path, base64Content, message, existingSha = null) {
      if (!this.isAuthenticated()) {
        throw new Error('Debes iniciar sesión como Creador con tu Token de GitHub.');
      }

      const body = {
        message,
        content: base64Content,
        branch: this.getBranch()
      };
      if (existingSha) body.sha = existingSha;

      const res = await fetch(`${this.getApiBase()}/contents/${path}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Error de GitHub (${res.status}). Verifica permisos del Token.`);
      }

      return res.json();
    }

    async uploadImageIfNeeded(imageValue) {
      // Keep already hosted URLs or repo relative asset paths as-is
      if (!imageValue || !imageValue.startsWith('data:image/')) {
        return imageValue;
      }

      const match = imageValue.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        throw new Error('Formato de imagen no reconocido.');
      }

      const mime = match[1].toLowerCase();
      const rawBase64 = match[2];
      const extMap = {
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif'
      };
      const ext = extMap[mime] || 'png';
      const fileName = `joseph-arts-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
      const path = `${this.getMediaFolder()}/${fileName}`;

      await this._putFile(path, rawBase64, `Subir obra: ${fileName}`);
      return `${this.getRawBase()}/${path}`;
    }

    async saveCatalog(artworks, commitMessage = 'Actualizar catálogo Joseph Arts') {
      const sorted = [...artworks].map((a, idx) => ({ ...a, order: idx }));
      const path = this.getCatalogPath();
      const sha = await this._getFileSha(path);
      const base64 = utf8ToBase64(JSON.stringify(sorted, null, 2) + '\n');
      await this._putFile(path, base64, commitMessage, sha);
      this.cachedArtworks = sorted;
      return sorted;
    }

    async saveArtwork(artwork) {
      const current = this.cachedArtworks ? [...this.cachedArtworks] : await this.fetchArtworks();
      const hostedImageUrl = await this.uploadImageIfNeeded(artwork.image);
      const updatedRecord = { ...artwork, image: hostedImageUrl };

      const idx = current.findIndex((a) => a.id === updatedRecord.id);
      if (idx >= 0) {
        current[idx] = updatedRecord;
      } else {
        updatedRecord.order = current.length;
        current.push(updatedRecord);
      }

      await this.saveCatalog(current, `${idx >= 0 ? 'Editar' : 'Añadir'} obra: ${updatedRecord.title}`);
      return updatedRecord;
    }

    async saveAllOrders(artworks) {
      await this.saveCatalog(artworks, 'Reordenar páginas del álbum');
    }

    async deleteArtwork(id) {
      const current = this.cachedArtworks ? [...this.cachedArtworks] : await this.fetchArtworks();
      const filtered = current.filter((a) => a.id !== id);
      await this.saveCatalog(filtered, `Eliminar obra: ${id}`);
    }
  }

  global.WaifuAlbum = global.WaifuAlbum || {};
  global.WaifuAlbum.Cloud = new GitHubCloud();
})(window);
