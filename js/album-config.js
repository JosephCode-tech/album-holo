/* ==========================================================================
   JOSEPH ARTS — Configuración de Publicación (GitHub Pages + Supabase)
   --------------------------------------------------------------------------
   1) MODO LOCAL (por defecto en tu PC):
      cloud.enabled = false, viewerMode = false
      Funciona offline en tu computadora guardando tus dibujos en IndexedDB.

   2) MODO EN VIVO EN GITHUB PAGES + SUPABASE (Recomendado):
      Cambia cloud.enabled = true y pega tu supabaseUrl + supabaseAnonKey.
      - Tus seguidores entran al link normal y SOLO ven el álbum (Solo Lectura).
      - Tú entras con ?admin=1 (o haciendo 5 clics en tu logo JOSEPH ARTS)
        para iniciar sesión y subir/editar dibujos EN VIVO sin tocar archivos.
   ========================================================================== */

window.JOSEPH_ARTS_CONFIG = {
  viewerMode: false,
  publishedAt: null,
  settings: null,
  publishedArtworks: null,

  // Configuración para publicación en vivo (GitHub Pages + Supabase gratis)
  cloud: {
    enabled: false,
    supabaseUrl: '',      // Ejemplo: 'https://xxxxxxxxxxxx.supabase.co'
    supabaseAnonKey: '',  // Tu llave pública 'anon public' de Supabase
    bucket: 'artworks'
  }
};
