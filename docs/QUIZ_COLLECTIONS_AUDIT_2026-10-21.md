# Colecciones y quiz - primera entrega frontend

## Auditoria previa a los cambios

Repositorio: `C:\Users\CRISTIAN\Desktop\Modulith`. Rama: `main`. Base: `bdcb3eb`.
Habia cambios locales de la reparacion de la preview en README, documentacion y scripts de arranque. Se conservan y no pertenecen al commit de esta entrega.

La seccion 7 procede de `src/approved/home.html`, insertada sin transformaciones en Astro. `public/quiz-domain.js` contiene las reglas puras; `public/quiz.js`, las interacciones; `public/quiz.css`, el sistema visual local. El manifiesto registra hashes de esos archivos.

Preguntas anteriores, en orden:

1. Intencion: disenar y construir, continuar con un diseno, buscar lote o explorar.
2. Estado del lote: propio, compra, busqueda o sin iniciar busqueda.
3. Ciudad/municipio y departamento, con ubicacion por definir.
4. Diseno disponible: ninguno, referencias, inicial o avanzado.
5. Plazo: pronto, 3-6 meses, 6-12 meses o mas adelante.
6. Programa: pisos, habitaciones agrupadas y banda de area; no distinguia estudio ni banos.
7. Estilo: cinco opciones con referencias visuales locales.
8. Materiales: cinco referencias visuales; hasta dos selecciones, con opcion indecisa exclusiva.

Reglas anteriores: ocho pasos fijos; seleccion simple salvo materiales; respuestas solo en memoria; volver conserva respuestas; ubicacion de contacto confirma la declarada en el quiz. Resultado condicionado por lote, diseno, estilo y programa. Tres entregables pendientes, sin imagen personalizada ni presupuesto. Seis campos obligatorios en contacto y consentimiento desmarcado. Transporte inerte incluso si se alteran flags: sin red, almacenamiento ni confirmacion exitosa.

Se reutilizan: motor puro y adaptador UMD existentes, ocho pasos, miniaturas, multiseleccion, campos de ubicacion, navegacion, progreso, contenedor del resultado, validacion de contacto, politica y consentimiento. No hay plantas validadas de las colecciones en el repositorio; las imagenes existentes no acreditan esos programas.

## Adaptacion acordada

- Entrada con cuatro opciones de igual jerarquia; sin categoria preseleccionada. Los anchors generales `#empieza` y `#tu-proyecto` llegan a esta eleccion.
- Se conserva intencion, lote, ubicacion y diseno existente.
- Plazo pasa al formulario final, opcional. Topografia ocupa su lugar y queda identificada como declaracion no verificada.
- Programa es un paso adaptativo: configuracion y, solo cuando procede, niveles. A tu medida permite cantidades independientes y campos por definir, sin heredar una coleccion.
- Estilo y materiales conservan las referencias y reglas anteriores.
- Las cuatro rutas tienen ocho pasos reales tras elegir categoria; Esencial no pregunta niveles. Cambiar categoria conserva el contexto y reinicia solo el programa incompatible.
- El resultado conserva su lenguaje visual y representa cuatro entregables pendientes: render, esquema espacial, inversion preliminar y ruta. Todos parten de la misma ficha v2.
- No se habilitan captura, generacion, almacenamiento ni envio. Tampoco se modifica la politica ni se considera aprobada mediante flags.

## Areas y precios

La convencion `habitable-covered-v1` excluye decks, terrazas abiertas, parqueaderos y una segunda superficie por vacios de doble altura. Las cantidades de componentes especiales y su inclusion economica quedan sin definir si no se han solicitado o acordado. La terraza de Signature pertenece al programa, pero su superficie, cubierta e inclusion economica siguen por definir.

Los rangos publicos por coleccion son supuestos comerciales orientativos pendientes de validacion, no calculos ni presupuestos del visitante. La referencia unitaria interna se mantiene solo en `src/server/estimation-reference.ts`, sin importaciones desde el cliente ni inclusion en `dist/`. No hay factores ni motor de costos.

## Activos pendientes

Esencial, Contemporanea y Signature requieren cada una una vista 3D dollhouse / isometric cutaway amoblada, con cubierta retirada, correspondiente a un programa validado. Hasta contar con ellas, los espacios visuales indican explicitamente que la vista 3D esta pendiente; no muestran una planta inventada. A tu medida usa la imagen editorial conceptual existente `process-design-v2.webp`, sin atribuirle un programa definitivo.

## Limites

La ficha no sustituye un levantamiento topografico ni verifica la ubicacion, el terreno o la viabilidad del programa. No se conocen todavia las areas exactas de cada alternativa, los alcances de componentes exteriores ni presupuestos validados. Ninguna de estas ausencias se completa con cifras inventadas.

## Validacion de esta entrega

- `npm run check`: cero errores, advertencias o hints. Incluye el contrato tipado y las fichas sinteticas de `tests/quiz-contract-types.ts`.
- `npm run build`: diez rutas estaticas. Solo persiste la advertencia anterior de la coleccion de guias vacia.
- `npm test`: 31 pruebas. Se preservan los tests anteriores adaptando exclusivamente las expectativas del quiz que cambiaron; se agregan pruebas para cuatro rutas, diez configuraciones de coleccion, programa personalizado, banos, areas, topografia, precios y entregables pendientes.
- Hash de todo el HTML fuera de seccion 7 sin cambios. Politica, consentimiento, imagenes y assets de las demas secciones conservados.
- Pruebas de navegador integrado a 1440 px y 390 px: cuatro opciones de igual ancho/jerarquia, una columna movil, cuatro recorridos completos, volver y conservar respuestas, cambio de coleccion y programa personalizado sin valores heredados.
- En Esencial se alternaron las dos configuraciones y se verifico que no apareciera la pregunta de niveles. En Contemporanea se probaron cuatro habitaciones/un nivel; en Signature, cuatro habitaciones + estudio/dos niveles, terraza, entretenimiento y doble altura.
- En A tu medida se probaron tres niveles, cuatro habitaciones, estudio, dos banos privados, dos sociales, dos parqueaderos, 165.5 m2 habitables, terraza y deck. Cinco banos privados para cuatro habitaciones bloquean el avance. La vuelta desde estilo conserva todos los campos.
- Materiales sigue en una columna y rechaza una tercera seleccion. Contacto valida seis campos obligatorios; el plazo puede quedar vacio o incorporarse a la ficha. Se probaron solo datos sinteticos, con resultado `disabled` y sin confirmaciones falsas.
- Los cuatro slots del resultado apuntan a la misma categoria y version de ficha, sin imagenes personalizadas ni cifra de presupuesto calculada. El barrido de `dist/` no encuentra la referencia de costo unitaria ni el modulo interno.
- Capturas locales: `artifacts/collections/desktop.png`, `mobile.png`, `result-desktop.png`, `result-mobile.png`, `custom-program-mobile.png` y `contact-mobile.png`.

La automatizacion opcional `scripts/verify-preview.mjs` queda adaptada al nuevo recorrido. La comprobacion de interfaz de esta entrega se realizo mediante el navegador integrado.

## Archivos de la entrega

- `public/quiz-domain.js`: colecciones, ocho pasos adaptativos, derivacion de programa y ficha v2, validaciones y sintesis.
- `public/quiz.js`: seleccion de coleccion, programa adaptativo, navegacion, resultado y contacto opcional de plazo.
- `public/quiz.css`: cuatro opciones equivalentes y campos de programa, solo dentro de seccion 7.
- `public/quiz-config.js`: nueva version de formulario, con flags de captura/generacion desactivados.
- `src/approved/home.html`: unicamente el fragmento de seccion 7.
- `src/approved/manifest.json`: revision y hashes de los cuatro recursos de quiz y del cuerpo HTML.
- `src/approved/quiz-contract.d.ts`: contrato tipado v2 y fronteras de integracion futuras.
- `src/server/estimation-reference.ts`: referencia de costo interna no importada en el sitio.
- `tests/approved-home.test.mjs`: expectativas adaptadas de la regresion existente.
- `tests/quiz-collections.test.mjs`: validacion de colecciones, programas, aislamiento y entregables.
- `tests/quiz-contract-types.ts`: fichas sinteticas tipadas.
- `scripts/verify-preview.mjs`: recorrido de navegador actualizado para uso posterior.
- `docs/QUIZ_COLLECTIONS_AUDIT_2026-10-21.md`: auditoria, decisiones, pruebas y pendientes de esta entrega.

No se incluyen en este commit los seis archivos de arranque/documentacion de la preview que ya estaban modificados antes de comenzar.
