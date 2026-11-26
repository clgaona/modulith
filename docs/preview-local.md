# Preview local manual

Actualizada: 2026-10-29.

La vista previa ya no se inicia con Windows ni se reinicia en segundo plano.
Se retiraron la tarea programada y los scripts de arranque y supervision.

## Iniciar cuando se necesite

Desde `C:\Users\CRISTIAN\Desktop\Modulith`:

```sh
npm run build
npm run preview -- --port 4317
```

Abrir http://127.0.0.1:4317/ o el enlace guardado con `/index.html` y su anchor.
La terminal debe permanecer abierta mientras se utiliza la preview. Para
detenerla, usar `Ctrl+C`; no se volvera a iniciar por si sola.

El servidor sirve exclusivamente `dist/` del repositorio oficial mediante Astro.
Tras editar el sitio, ejecutar otra vez `npm run build` para actualizar ese build.
No se usan archivos de `creative-sprint`.

Si no hay un servidor iniciado manualmente, es normal que el enlace local no
responda. El sitio publicado en Cloudflare no depende de esta vista previa.
