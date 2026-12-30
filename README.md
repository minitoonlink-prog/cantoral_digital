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
