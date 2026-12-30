# Cantoral — Cancionero católico
Prototipo independiente, estático y sin servidor de datos. No contiene canciones reales ni materiales de terceros. Las dos muestras son texto de prueba para comprobar acordes.
- Buscar por título (sin distinguir tildes), filtrar por tiempo litúrgico y momento, abrir una sola canción.
- Transponer semitonos y bajos de acordes invertidos; modo de lectura y tamaño de letra.
- Editor ChordPro, importación de TXT/CHO/CHOPRO/JSON y exportación de respaldo.
- Repertorio guardado por dispositivo. No sincroniza automáticamente entre equipos. Importar respaldo agrega registros y omite duplicados exactos; nunca vacía el repertorio.
- Tras una primera visita con internet y activación del service worker, la PWA puede abrirse sin internet. El navegador puede eliminar datos locales, por lo que es importante respaldarlos.
## Probar
`python -m http.server 8080` y abrir http://localhost:8080. Usar HTTPS en producción. 
## Formato de importación
Un archivo por canción, por ejemplo:
```
{title: Ejercicio de prueba}
{key: C}
{moment: Entrada}
{season: Adviento, Navidad}
{c: Verso}
[C]Texto de prueba [G/B]para verificar.
```
Si no se indica tono o momento se asigna C / Sin clasificar, que se pueden editar. Los archivos de letras con acordes sin corchetes se importan como texto; deben adaptarse al formato indicado para transponerse.

Una canción puede tener varios tiempos litúrgicos; sin tiempo asignado se muestra en todos. Las canciones previamente guardadas se conservan.

## Repertorio compartido (versión 6)
Cloudflare D1 conserva los cantos compartidos. El Worker valida cada escritura y utiliza una sesión de encargado por cookie segura. Configurar los secretos de producción CANTORAL_EDITOR_CODE y CANTORAL_SESSION_KEY en el alojamiento; jamás incluir sus valores en GitHub. Las lecturas son públicas; las escrituras requieren conexión y clave. Cada dispositivo conserva las canciones descargadas con IndexedDB y sincroniza solo cambios. Los cantos antiguos guardados localmente se conservan; no se publican automáticamente. Un encargado puede publicarlos desde el menú al abrirlos. Solo se deben publicar materiales de los que se tenga autorización.
Pruebas: node test.cjs; node worker/test.mjs (Node 24); node scripts/build.mjs. Migración: drizzle/0000_cantoral.sql.

## Cantos de misa (versión 7)
En el menú, “Cantos de misa” abre la selección activa compartida. El encargado puede elegir un canto publicado de cada uno de los nueve momentos (Entrada, Piedad, Gloria, Aleluya, Ofertorio, Santo, Cordero, Comunión y Salida); Adoración permanece en el repertorio general. No se asignan cantos automáticamente. Los consultantes pueden elegir la pestaña de un momento para abrir la misma hoja de letra y acordes, transponer y ajustar el tamaño de lectura. La última selección sincronizada se guarda en IndexedDB y se consulta sin internet cuando las canciones referidas también estén descargadas. La escritura requiere sesión de encargado y conexión. El servidor valida la versión y que cada canto siga publicado bajo su momento; no altera ni elimina canciones. Aplicar migración incremental `drizzle/0001_mass_plan.sql`. Las pruebas en `worker/test.mjs` cubren lectura pública, autorización, categoría y versión, vaciado y cambios de canciones asociadas.
