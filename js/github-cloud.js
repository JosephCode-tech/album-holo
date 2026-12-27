/* ==========================================================================
   JOSEPH ARTS — 100% Pure GitHub Cloud Engine (GitHub Pages + GitHub API)
   Zero-stale-cache architecture:
   - Reads catalog.json from GitHub Contents REST API (instant consistency —
     never suffers from raw.githubusercontent.com's 5-minute CDN lag!).
   - Uploads new drawings with unique filenames in 100% original lossless
     quality straight to artworks/images/ in JosephCode-tech/album-holo.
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

  function base64ToUtf8(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  class GitHubCloud {
    constructor() {
      this.token = null;
      this.cachedArtworks = null;
      this.lastCatalogSha = null;
    }

    getConfig() {
      return (global.JOSEPH_ARTS_CONFIG && global.JOSEPH_ARTS_CONFIG.github) || {};
    }

    isLocalEnvironment() {
      const proto = window.location.protocol;
      const host = window.location.hostname;
      return proto === 'file:' || host === 'localhost' || host === '127.0.0.1';
    }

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
        throw new Error('Este Token solo tiene lectura. Activa el permiso "repo" o "Contents: Read and write".');
      }

      this.token = cleanToken;
      localStorage.setItem(TOKEN_KEY, cleanToken);
      return repoData;
    }

    signOut() {
      this.token = null;
      localStorage.removeItem(TOKEN_KEY);
    }

    /**
     * Fetches the live, real-time catalog directly from GitHub Contents REST API
     * (ZERO 5-minute CDN staleness!). Falls back to static Pages JSON if offline/rate-limited.
     */
    async fetchCatalogWithSha() {
      const headers = { Accept: 'application/vnd.github+json' };
      if (this.token) headers.Authorization = `Bearer ${this.token}`;

      const apiUrl = `${this.getApiBase()}/contents/${this.getCatalogPath()}?ref=${this.getBranch()}&t=${Date.now()}`;
      try {
        const res = await fetch(apiUrl, { headers, cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const decoded = base64ToUtf8(data.content);
          const parsed = JSON.parse(decoded);
          if (Array.isArray(parsed)) {
            const sorted = parsed.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            this.cachedArtworks = sorted;
            this.lastCatalogSha = data.sha || null;
            return { artworks: sorted, sha: this.lastCatalogSha };
          }
        }
      } catch (err) {
        console.warn('GitHub API catalog fetch failed, trying static fallback:', err);
      }

      // Static fallback (GitHub Pages deployed catalog.json)
      try {
        const fallbackRes = await fetch(`./${this.getCatalogPath()}?t=${Date.now()}`, { cache: 'no-store' });
        if (fallbackRes.ok) {
          const parsed = await fallbackRes.json();
          if (Array.isArray(parsed)) {
            const sorted = parsed.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            this.cachedArtworks = sorted;
            return { artworks: sorted, sha: this.lastCatalogSha };
          }
        }
      } catch {
        // Ignore
      }

      return { artworks: this.cachedArtworks || [], sha: this.lastCatalogSha };
    }

    async fetchArtworks() {
      const { artworks } = await this.fetchCatalogWithSha();
      return artworks;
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

    async saveCatalog(artworks, commitMessage = 'Actualizar catálogo Joseph Arts', knownSha = null) {
      const sorted = [...artworks].map((a, idx) => ({ ...a, order: idx }));
      const path = this.getCatalogPath();
      const sha = knownSha || this.lastCatalogSha;
      const base64 = utf8ToBase64(JSON.stringify(sorted, null, 2) + '\n');
      const result = await this._putFile(path, base64, commitMessage, sha);
      this.cachedArtworks = sorted;
      this.lastCatalogSha = result?.content?.sha || null;
      return sorted;
    }

    async saveArtwork(artwork) {
      // Always pull real-time catalog & SHA from GitHub API first (never stale CDN!)
      const { artworks: current, sha } = await this.fetchCatalogWithSha();
      const hostedImageUrl = await this.uploadImageIfNeeded(artwork.image);
      const updatedRecord = { ...artwork, image: hostedImageUrl };

      const list = [...current];
      const idx = list.findIndex((a) => a.id === updatedRecord.id);
      if (idx >= 0) {
        list[idx] = updatedRecord;
      } else {
        updatedRecord.order = list.length;
        list.push(updatedRecord);
      }

      await this.saveCatalog(list, `${idx >= 0 ? 'Editar' : 'Añadir'} obra: ${updatedRecord.title}`, sha);
      return updatedRecord;
    }

    async saveAllOrders(artworks) {
      const { sha } = await this.fetchCatalogWithSha();
      await this.saveCatalog(artworks, 'Reordenar páginas del álbum', sha);
    }

    async deleteArtwork(id) {
      const { artworks: current, sha } = await this.fetchCatalogWithSha();
      const filtered = current.filter((a) => a.id !== id);
      await this.saveCatalog(filtered, `Eliminar obra: ${id}`, sha);
      return filtered;
    }
  }

  global.WaifuAlbum = global.WaifuAlbum || {};
  global.WaifuAlbum.Cloud = new GitHubCloud();
})(window);
