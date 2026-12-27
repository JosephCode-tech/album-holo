/* ==========================================================================
   JOSEPH ARTS — Configuración Oficial de GitHub Pages (100% Solo GitHub)
   --------------------------------------------------------------------------
   - Seguidores en https://josephcode-tech.github.io/album-holo/
     Ven automáticamente el álbum en Modo Solo Lectura (sin botones de edición).
   - Creador (Joseph Arts):
     Entra a https://josephcode-tech.github.io/album-holo/?admin=1
     (o haz 5 clics rápidos en tu logotipo JOSEPH ARTS) y pega tu Token de
     GitHub una sola vez para subir, editar y borrar dibujos EN VIVO.
   ========================================================================== */

window.JOSEPH_ARTS_CONFIG = {
  viewerMode: false,
  publishedAt: null,
  settings: {
    albumTitle: 'JOSEPH ARTS',
    albumSubtitle: 'Waifu Collection · Edición Holográfica',
    artistName: 'Joseph Arts',
    theme: 'joseph-navy-gold',
    particlesEnabled: true
  },
  publishedArtworks: null,

  // Sincronización directa con tu repositorio de GitHub (SIN Supabase!)
  github: {
    enabled: true,
    owner: 'JosephCode-tech',
    repo: 'album-holo',
    branch: 'main',
    catalogPath: 'artworks/catalog.json',
    mediaFolder: 'artworks/images'
  }
};
