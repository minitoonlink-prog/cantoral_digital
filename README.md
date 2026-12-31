# Cantoral Litúrgico — Cloudflare autónomo
Aplicación PWA responsive y offline, con repertorio compartido, letras/acordes, transposición, filtros, lectura y cantos de misa. Este proyecto contiene código y ejemplos sintéticos exclusivamente. El navegador se comunica con su propio Worker por la ruta relativa `/api/`; el Worker usa exclusivamente la propia base Cloudflare D1 mediante el binding `DB`. No hay proxy ni servicios externos.

## Preparación local
Con Node.js 24 o superior y npm:
```sh
npm test
npm run build
npm install
cp wrangler.toml.example wrangler.toml
```
El build produce `dist/server/index.js`, un Worker ESM autocontenido (API y archivos visuales). `npm test` simula D1 con SQLite nativo y prueba las reglas de importación; no toca ninguna base real. El test visual opcional `node test-reader.cjs` requiere Playwright y Chromium instalados.

## Crear y desplegar un entorno separado
Desde la cuenta Cloudflare propietaria, sin cambiar proyectos anteriores:
```sh
npx wrangler login
npx wrangler d1 create cantoral-liturgico
```
Editar el archivo privado `wrangler.toml` con el nombre único del Worker y el UUID real de la base recién creada (copiar del resultado anterior). Mantener binding `DB`. La configuración de ejemplo no contiene IDs reales.

Para comprobar la migración local primero:
```sh
npx wrangler d1 migrations apply DB --local
npx wrangler dev
```
En desarrollo, puede crearse un archivo privado `.dev.vars` con las claves de prueba para editar localmente. En producción no desplegar esas claves.

### Repertorio y misa existentes (importación opcional)
Antes de publicar, congelar temporalmente las escrituras en el origen y crear un **snapshot autorizado** de los cantos activos publicados, más la selección actual. Las canciones se suministran en un JSON privado con estructura:
```json
{
  "songs": [
    {
      "id": "00000000-0000-4000-8000-000000000001",
      "title": "Ejercicio sintético",
      "moment": "Entrada",
      "key": "C",
      "body": "[C]Texto de prueba",
      "seasons": ["Adviento"],
      "version": 2
    }
  ],
  "plan": {
    "version": 1,
    "slots": {"Entrada": "00000000-0000-4000-8000-000000000001"}
  }
}
```
Si hay canciones retiradas, conservarlas en el respaldo original, pero excluirlas del snapshot de cantos activos de esta nueva instalación. Los dispositivos usan una nueva URL y nueva copia IndexedDB; no se reutiliza el cursor de cambios antiguo. Se preservan UUID, versión, letra, acordes, tiempos, momento y selección. No hay registro de actividad histórico en la nueva base.
```sh
node scripts/import-snapshot.mjs /ruta/privada/snapshot.json drizzle/0002_import_snapshot.sql
npx wrangler d1 migrations apply DB --local
npx wrangler d1 migrations apply DB --remote
```
El importador valida todo el snapshot antes de generar SQL, nunca se conecta a una base y no sobrescribe archivos existentes. La migración es única, con guardia que rechaza una BD con cualquier canto, cambio o selección previa; Wrangler revierte la migración si falla. La nueva base se debe mantener sin acceso público hasta completar el proceso. Verificar recuentos:
```sh
npx wrangler d1 execute DB --remote --command "SELECT COUNT(*) AS publicados FROM songs WHERE deleted=0; SELECT COUNT(*) AS cambios FROM song_changes; SELECT version,(SELECT COUNT(*) FROM json_each(slots)) AS momentos FROM mass_plan;"
```
La publicación inicial genera un cambio por canto. Si no hay selección original, no debe aparecer fila en mass_plan. Guardar snapshot/SQL fuera del proyecto o bajo acceso privado; no subirlos a repositorios. Eliminar la copia de trabajo SQL después de confirmar importación y respaldo, manteniendo la numeración de futuras migraciones por encima de 0002.

### Secretos y publicación
Configurar dos secretos diferentes por la CLI (no en código, comandos de línea con valores, capturas ni GitHub):
```sh
npx wrangler secret put CANTORAL_SESSION_KEY
npx wrangler secret put CANTORAL_EDITOR_CODE
npx wrangler deploy
```
Usar una clave de sesión aleatoria de al menos 32 bytes y una clave de encargado fuerte, larga y aleatoria. Conservar las dos en un sitio privado. Si los comandos de secretos requieren que exista el Worker, crear/desplegar primero sin secretos (edición bloqueada); completar secretos antes de anunciar el enlace. Cambiar la clave de sesión invalida sesiones anteriores. El código de encargado no es una cuenta individual: las escrituras quedan protegidas por cookie segura de 24 h, origen y versión del registro. La lectura es pública por diseño. Utilizar solo material autorizado para publicar. Considerar protección anti-intentos de contraseña adicional si se utiliza un código corto; no usar PIN numérico.

### Cantos de misa (versión 9)
El encargado puede seleccionar cantos publicados de Entrada, Comunión, Salida y Adoración de forma intercambiable en las tres casillas Entrada, Comunión y Salida, sin modificar su categoría original. No se muestran los cantos fijos (Piedad, Gloria, Aleluya, Ofertorio, Santo y Cordero) en esas casillas. Los otros seis momentos mantienen el filtro por su propia categoría. Cada pestaña indica el momento seleccionado, incluso cuando se utiliza el mismo canto en más de un momento.

## Validación tras publicar
Abrir la URL workers.dev de la cuenta o el dominio configurado. Comprobar lectura de `/api/session` (editor=false), `/api/songs?since=0`, `/api/mass`, menú y vista en móvil. Confirmar inicio de encargado y transposición; cerrar sesión. Cargar la PWA y comprobar modo sin conexión tras sincronizar. La antigua instalación no se modifica ni redirige; compartir el nuevo enlace solo tras aceptación y verificación.

### Filtros de tiempo liturgico
Sin tiempo asignado, el canto se considera Tiempo Ordinario para visualizacion y filtrado. Los tiempos especiales muestran solo los cantos marcados expresamente. No cambia la base de datos.
