# Cómo Publicar Tu Álbum de Joseph Arts en GitHub Pages (100% Gratis y En Vivo)

Con **GitHub Pages + Supabase (gratis)** subes el álbum **una sola vez** y a partir de ahí **nunca vuelves a tocar archivos**: subes tus nuevos dibujos desde tu celular o PC con tu contraseña y aparecen al instante a todos tus seguidores.

---

## Paso 1 — Configurar tu Nube Gratis en Supabase (2 minutos)
1. Entra a [https://supabase.com](https://supabase.com) y crea una cuenta gratis → **New Project** (nómbralo `joseph-arts-album`).
2. En el menú izquierdo entra a **SQL Editor** → **New query**, pega todo el contenido del archivo `supabase-setup.sql` de esta carpeta y presiona **Run**.
3. En el menú izquierdo entra a **Authentication → Users → Add user → Create new user** y crea tu usuario privado (tu correo + contraseña secreta). *(Importante: en Authentication → Providers → Email desactiva "Confirm email" o marca Auto Confirm User para entrar al instante).*
4. En **Project Settings → API**, copia tus 2 datos:
   - **Project URL** (`https://xxxxx.supabase.co`)
   - **anon public key** (`eyJhbGci...`)
5. Abre `js/album-config.js` y pégalos cambiando `enabled: true`:
   ```js
   cloud: {
     enabled: true,
     supabaseUrl: 'https://TU-PROYECTO.supabase.co',
     supabaseAnonKey: 'TU-LLAVE-ANON-PUBLIC',
     bucket: 'artworks'
   }
   ```

---

## Paso 2 — Subirlo a GitHub Pages (1 minuto)
Tu repositorio Git **ya está inicializado y con el commit listo** en esta carpeta.

1. Entra a [https://github.com/new](https://github.com/new) y crea un repositorio público llamado `joseph-arts-album` (sin marcar README).
2. En PowerShell dentro de `waifu-holo-album`, ejecuta las 2 líneas que te da GitHub:
   ```powershell
   git add .
   git commit -m "Configurar Supabase Joseph Arts"
   git remote add origin https://github.com/TU-USUARIO/joseph-arts-album.git
   git push -u origin main
   ```
3. En GitHub entra a **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.

---

## Paso 3 — ¡Listo para usar para siempre!
- **Enlace para tus seguidores (Solo Lectura):**
  `https://TU-USUARIO.github.io/joseph-arts-album/`
  *(No ven ningún botón de subir, editar ni borrar).*
- **Tu acceso secreto de Creador (PC o Celular):**
  `https://TU-USUARIO.github.io/joseph-arts-album/?admin=1`
  *(O haz 5 clics rápidos sobre tu logotipo **JOSEPH ARTS** arriba a la izquierda).*
  Inicia sesión con tu correo y contraseña de Supabase, sube tus nuevos dibujos en calidad original y quedarán publicados al instante.
