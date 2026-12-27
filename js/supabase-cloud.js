/* ==========================================================================
   JOSEPH ARTS — Live Cloud Sync Engine (Supabase + GitHub Pages)
   Zero-dependency REST & Storage client:
   - Followers (public): Read-Only instant live gallery from Supabase.
   - Creator (Joseph Arts): Secure Email/Password Auth to upload original
     high-res drawings live from PC or phone with ZERO manual re-uploading.
   ========================================================================== */

(function (global) {
  'use strict';

  const SESSION_KEY = 'joseph_arts_supabase_session';

  class SupabaseCloud {
    constructor() {
      this.session = null;
    }

    getConfig() {
      return (global.JOSEPH_ARTS_CONFIG && global.JOSEPH_ARTS_CONFIG.cloud) || {};
    }

    isEnabled() {
      const c = this.getConfig();
      return Boolean(c.enabled && c.supabaseUrl && c.supabaseAnonKey);
    }

    getBaseUrl() {
      return String(this.getConfig().supabaseUrl || '').replace(/\/+$/, '');
    }

    getAnonKey() {
      return String(this.getConfig().supabaseAnonKey || '').trim();
    }

    getBucket() {
      return this.getConfig().bucket || 'artworks';
    }

    loadSession() {
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.access_token) return null;
        this.session = parsed;
        return parsed;
      } catch {
        return null;
      }
    }

    saveSession(session) {
      this.session = session;
      if (session) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    }

    isAuthenticated() {
      if (!this.session) this.loadSession();
      return Boolean(this.session && this.session.access_token);
    }

    async ensureValidToken() {
      if (!this.session) this.loadSession();
      if (!this.session) return null;

      const nowSec = Math.floor(Date.now() / 1000);
      if (this.session.expires_at && this.session.expires_at - 60 > nowSec) {
        return this.session.access_token;
      }

      // Refresh expired token automatically
      if (this.session.refresh_token) {
        try {
          const res = await fetch(`${this.getBaseUrl()}/auth/v1/token?grant_type=refresh_token`, {
            method: 'POST',
            headers: {
              apikey: this.getAnonKey(),
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ refresh_token: this.session.refresh_token })
          });
          if (res.ok) {
            const data = await res.json();
            const updated = {
              access_token: data.access_token,
              refresh_token: data.refresh_token,
              expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
              user: data.user
            };
            this.saveSession(updated);
            return updated.access_token;
          }
        } catch (err) {
          console.warn('Token refresh failed:', err);
        }
      }

      this.saveSession(null);
      return null;
    }

    async signIn(email, password) {
      const res = await fetch(`${this.getBaseUrl()}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: this.getAnonKey(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error_description || data.msg || 'Correo o contraseña incorrectos.');
      }

      const session = {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
        user: data.user
      };
      this.saveSession(session);
      return session;
    }

    signOut() {
      this.saveSession(null);
    }

    async fetchArtworks() {
      const res = await fetch(`${this.getBaseUrl()}/rest/v1/artworks?select=*&order=sort_order.asc`, {
        headers: {
          apikey: this.getAnonKey(),
          Authorization: `Bearer ${this.getAnonKey()}`
        }
      });
      if (!res.ok) {
        throw new Error('No se pudieron cargar las obras desde Supabase.');
      }
      const rows = await res.json();
      return rows.map((r) => ({
        id: r.id,
        title: r.title,
        subtitle: r.subtitle || '',
        rarity: r.rarity || 'SSR',
        holo: r.holo || 'prism',
        frame: r.frame || 'ur',
        holoIntensity: Number(r.holo_intensity ?? 1.05),
        note: r.note || '',
        date: r.art_date || '',
        favorite: Boolean(r.favorite),
        order: Number(r.sort_order ?? 0),
        image: r.image_url
      }));
    }

    async uploadImageIfNeeded(imageValue) {
      // Already a hosted http(s) URL? Keep as-is!
      if (!imageValue || /^https?:\/\//i.test(imageValue)) {
        return imageValue;
      }

      const token = await this.ensureValidToken();
      if (!token) throw new Error('Sesión de creador expirada. Inicia sesión nuevamente.');

      // Convert Data URL to untouched original Blob
      const blobRes = await fetch(imageValue);
      const blob = await blobRes.blob();
      const mime = blob.type || 'image/png';
      const extMap = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
      const ext = extMap[mime] || 'png';
      const filePath = `joseph-arts-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const bucket = this.getBucket();

      const uploadRes = await fetch(`${this.getBaseUrl()}/storage/v1/object/${bucket}/${filePath}`, {
        method: 'POST',
        headers: {
          apikey: this.getAnonKey(),
          Authorization: `Bearer ${token}`,
          'Content-Type': mime,
          'x-upsert': 'true'
        },
        body: blob
      });

      if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        throw new Error('Error subiendo imagen a la nube: ' + errText);
      }

      return `${this.getBaseUrl()}/storage/v1/object/public/${bucket}/${filePath}`;
    }

    async saveArtwork(art) {
      const token = await this.ensureValidToken();
      if (!token) throw new Error('Debes iniciar sesión como Creador para guardar.');

      const publicImageUrl = await this.uploadImageIfNeeded(art.image);
      const payload = {
        id: art.id,
        title: art.title,
        subtitle: art.subtitle || '',
        rarity: art.rarity || 'SSR',
        holo: art.holo || 'prism',
        frame: art.frame || 'ur',
        holo_intensity: Number(art.holoIntensity ?? 1.05),
        note: art.note || '',
        art_date: art.date || '',
        favorite: Boolean(art.favorite),
        sort_order: Number(art.order ?? 0),
        image_url: publicImageUrl
      };

      const res = await fetch(`${this.getBaseUrl()}/rest/v1/artworks`, {
        method: 'POST',
        headers: {
          apikey: this.getAnonKey(),
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=representation'
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error('Error guardando obra en Supabase: ' + errText);
      }

      return { ...art, image: publicImageUrl };
    }

    async saveAllOrders(artworks) {
      for (let i = 0; i < artworks.length; i++) {
        await this.saveArtwork({ ...artworks[i], order: i });
      }
    }

    async deleteArtwork(id) {
      const token = await this.ensureValidToken();
      if (!token) throw new Error('Debes iniciar sesión como Creador para eliminar.');

      const res = await fetch(`${this.getBaseUrl()}/rest/v1/artworks?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          apikey: this.getAnonKey(),
          Authorization: `Bearer ${token}`
        }
      });

      if (!res.ok) {
        throw new Error('No se pudo eliminar la obra en Supabase.');
      }
    }
  }

  global.WaifuAlbum = global.WaifuAlbum || {};
  global.WaifuAlbum.Cloud = new SupabaseCloud();
})(window);
