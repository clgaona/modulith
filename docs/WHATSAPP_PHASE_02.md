# Fase 02 de WhatsApp Cloud API

## Auditoría inicial

La base local es `38258c0`, con 61 pruebas de referencia. `functions/api/contacto.js` valida el formulario y su consentimiento, usa `lib/leads/d1.js` para escribir en `leads` y registra la versión y huella de privacidad. `public/_routes.json` ya activaba `/api/contacto` con y sin barra final. `wrangler.d1.local.json` configura un D1 ficticio para desarrollo y la migración original crea `lead_storage` y `leads`. Se reutilizan el binding `LEADS_DB`, el patrón de sentencias parametrizadas con `batch()` y la estrategia de pruebas con SQLite en memoria. El código del quiz, su consentimiento, `/api/contacto`, el esquema original y las configuraciones Wrangler existentes quedan fuera de esta integración.

## Rutas y datos

- Webhook público `https://modulith.com.co/api/webhooks/whatsapp`. `GET` devuelve el desafío si el modo y el token coinciden. `POST` verifica el HMAC-SHA256 sobre los bytes originales antes de interpretar JSON, con el límite de 3 MiB. Valida WABA, Phone Number ID y el campo `messages` y procesa las entradas, cambios y mensajes del lote. Los eventos válidamente firmados de otras cuentas o números, los tipos no soportados, los ecos y los remitentes no autorizados reciben `200` sin persistencia ni respuesta. Una notificación elegible no recibe `200` hasta que D1 confirme la persistencia.
- Recuperación `POST https://modulith.com.co/api/internal/whatsapp-outbox`. Requiere modo `test` y un Bearer secreto distinto del token de Meta. Devuelve solo una cifra de trabajos procesados en esa ejecución. No se configura en Meta.
- `0002_whatsapp_outbox.sql` agrega una tabla estricta que funciona como bandeja de entrada y cola de salida. Usa el ID entrante de Meta como clave primaria, restricciones únicas para la correlación y el ID de salida y un índice de trabajo pendiente. Guarda fecha de recepción en milisegundos UTC, ventana, tipo, estado, intentos, código normalizado de error y un identificador del remitente derivado con HMAC. El número se recupera desde la lista autorizada en memoria al enviar. El identificador derivado sigue siendo un dato seudonimizado. La cola no almacena texto, nombres, números completos ni archivos. No modifica `leads` ni crea un consentimiento comercial.
- Los estados de salida firmados actualizan mensajes propios ya vinculados mediante el ID de Graph o el identificador aleatorio enviado como `biz_opaque_callback_data`. La correlación valida también el remitente y la cuenta. Una notificación de estado por sí sola no dispara respuestas. Los estados tardíos no degradan un acuse de entrega o lectura. Si Meta nunca devuelve la correlación de un envío incierto y tampoco se conoce el ID de Graph, la fila permanece ambigua.

## Procesamiento y recuperación

1. La inserción de los IDs entrantes usa `ON CONFLICT DO NOTHING`. Una sola transacción D1 confirma el lote antes del `200`. Un fallo de escritura devuelve `503` y permite que Meta reintente. Meta documenta reintentos de hasta siete días para WhatsApp. Una reclamación atómica con `UPDATE … RETURNING` reserva cada trabajo para un único procesador.
2. El webhook inicia hasta tres trabajos en `waitUntil()` tras persistir. Es un intento de ejecución rápida. Si se interrumpe o hay más trabajos, otro webhook con texto elegible o el operador autenticado puede drenar la cola. En esta prueba no hay programador ni reintentos autónomos en ausencia de actividad. `waitUntil()` tiene un límite y no garantiza ejecución ni entrega.
3. `pending` significa que el trabajo puede reclamarse llegado `next_attempt_at`, si su remitente sigue autorizado y aún quedan más de seis segundos de ventana. La ventana se mide desde el evento firmado, hasta 24 horas. El cliente espera hasta seis segundos, evita redirecciones y usa exclusivamente texto de servicio, con contexto del mensaje original.
4. Un `429` o un rechazo 4xx con un código conocido de límite habilita reintento. Se espera como mínimo 30 y luego 60 segundos, respetando un `Retry-After` mayor. Hay máximo tres intentos y se deja expirar el trabajo si no queda ventana. Los rechazos definitivos quedan en `failed`. `accepted` significa que Graph devolvió un ID o que llegó un estado firmado asociado. La entrega real se refleja por separado en `delivery_status`.
5. Un timeout, desconexión, respuesta exitosa sin recibo válido o error de servidor se registra como `ambiguous`. Un `sending` interrumpido pasa a `ambiguous` a los 60 segundos al drenar. Nunca se reclama automáticamente de nuevo. Revisa el estado firmado o la recepción en el dispositivo autorizado. Si sigue incierto, conserva el diagnóstico durante la ventana de prueba y prueba con un mensaje nuevo. No conviertas manualmente una fila ambigua en `pending`. El caso en que se interrumpe justo antes de enviar también se trata como ambiguo, porque el sistema no puede demostrar que Graph no recibió la solicitud. La deduplicación previene un segundo envío automático del mismo mensaje. No garantiza entrega exactamente una vez.
6. Para una operación sin intervención hará falta un consumidor programado o Cloudflare Queues, con la misma reserva en D1 y una política de reconciliación. El drenaje manual es suficiente para el alcance supervisado. Rotar `META_APP_SECRET` invalida la búsqueda del remitente para los trabajos pendientes encolados bajo el secreto anterior. Deshabilita la prueba antes de rotarlo, revisa los pendientes y comienza con mensajes nuevos.

Referencias oficiales [webhooks de WhatsApp](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview), [estructura de `messages`](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages), [firma de Meta](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/), [ventana de servicio](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages), [códigos de Graph](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes), [transacciones D1](https://developers.cloudflare.com/d1/sql-api/sql-statements/#transactions) y [`waitUntil()`](https://developers.cloudflare.com/workers/runtime-apis/context/#waituntil).

## Variables de Cloudflare Pages

Configura solo **Production** para la prueba futura, en **Workers & Pages → Modulith → Settings → Variables and Secrets**. Preview conserva el modo deshabilitado. Conserva las variables y bindings del quiz. Usa secretos con valores distintos entre ellos y revisa que la observabilidad del proyecto no capture headers, cuerpos ni el query del `GET` que transporta el token de verificación. Los logs de esta implementación solo emiten códigos fijos.

| Variable | Tipo | Valor o propósito |
| --- | --- | --- |
| `META_APP_SECRET` | Secreto | App Secret de Modulith Business Agent. |
| `WHATSAPP_VERIFY_TOKEN` | Secreto | Cadena generada para el desafío de Meta, mínimo 16 caracteres ASCII visibles. |
| `WHATSAPP_ACCESS_TOKEN` | Secreto | Token de producción de Meta con `whatsapp_business_messaging` y acceso al número. |
| `WHATSAPP_OUTBOX_TOKEN` | Secreto | Token independiente para recuperar pendientes, mínimo 16 caracteres ASCII visibles. |
| `WHATSAPP_TEST_ALLOWED_NUMBERS` | Secreto | Números personales de prueba con autorización confirmada, en formato internacional con dígitos y `+` opcional, separados por comas. Máximo diez. En esta fase configura solo el del propietario. |
| `WHATSAPP_BUSINESS_NUMBER` | Texto | `+573128408821`. Excluido de la lista de prueba. |
| `WHATSAPP_PHONE_NUMBER_ID` | Texto | `1383876184820118`. |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Texto | `1560214089271466`. |
| `META_GRAPH_API_VERSION` | Texto | `v26.0` recomendada, configurable y listada por Meta como soportada. |
| `WHATSAPP_MODE` | Texto | `disabled` por defecto. `test` solo durante la prueba controlada. |

`LEADS_DB` sigue siendo el binding privado existente. `.env.example` solo contiene valores ficticios. Referencias [versiones de Graph](https://developers.facebook.com/docs/graph-api/changelog/versions/), [bindings y secretos de Pages](https://developers.cloudflare.com/pages/functions/bindings/) y [configuración del build de Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/).

## Migración a ejecutar después de la aprobación

Desde la raíz y con el Wrangler autenticado en la cuenta de Cloudflare de Modulith, confirma el nombre y UUID reales contra el dashboard. El archivo `wrangler.d1.local.json` contiene un identificador ficticio y queda fuera de estos comandos. Usa siempre el nombre explícito `modulith-leads-prod`.

```powershell
npx wrangler whoami
npx wrangler d1 info modulith-leads-prod
npx wrangler d1 execute modulith-leads-prod --remote --command "SELECT name FROM sqlite_schema WHERE type='table' AND name IN ('leads','lead_storage','whatsapp_outbox') ORDER BY name"
npx wrangler d1 migrations list modulith-leads-prod --remote
```

Si `0001_lead_capture.sql` figura aplicada y la única migración pendiente es `0002_whatsapp_outbox.sql`, ejecuta:

```powershell
npx wrangler d1 migrations apply modulith-leads-prod --remote
```

Si la base ya tiene `leads` y `lead_storage` pero Wrangler lista `0001` como pendiente, la base puede haberse provisionado por fuera del historial de Wrangler. Si `whatsapp_outbox` aún no existe, aplica únicamente el archivo nuevo y registra la aplicación en la bitácora operativa. Deja pendiente la conciliación del historial de migraciones antes de futuros `migrations apply`. Si `whatsapp_outbox` ya existe, confirma estructura e historial antes de repetir la migración.

```powershell
npx wrangler d1 execute modulith-leads-prod --remote --file .\migrations\0002_whatsapp_outbox.sql
```

Verifica la tabla y el índice agregados con una consulta de solo lectura:

```powershell
npx wrangler d1 execute modulith-leads-prod --remote --command "SELECT type, name FROM sqlite_schema WHERE name IN ('leads','lead_storage','whatsapp_outbox','whatsapp_due','whatsapp_received_at') ORDER BY type,name"
```

Referencias [migraciones](https://developers.cloudflare.com/d1/reference/migrations/) y [ejecución desde Wrangler](https://developers.cloudflare.com/d1/get-started/).

## Despliegue y configuración futura de Meta

1. Registra el ID y SHA del despliegue de producción actual y el estado de `/api/contacto` (`200`, `ready`, versión `1.2`). Conserva la huella de privacidad vigente y comprueba el punto de reversión. Aplica solo la migración nueva antes de habilitar el webhook.
2. Con aprobación explícita, publica los cambios Git para que Pages despliegue con `WHATSAPP_MODE=disabled`. Verifica `/api/contacto` y privacidad 1.2, y comprueba que la nueva ruta devuelve `503 disabled`. No envíes un formulario ficticio. Configura después el modo `test`, con la lista privada limitada al propietario, y haz un nuevo despliegue de la misma revisión para materializar las variables. Revisa otra vez `/api/contacto` y privacidad.
3. En Meta for Developers, abre **Modulith Business Agent** (`1652899339669621`) y entra a **WhatsApp → Webhooks → Configuration**. Introduce el callback `https://modulith.com.co/api/webhooks/whatsapp` y el mismo `WHATSAPP_VERIFY_TOKEN` configurado en Pages. Pulsa **Verify and save**. Suscribe únicamente **`messages`** bajo **WhatsApp Business Account**. Comprueba que la app está vinculada y suscrita al WABA `1560214089271466` en WhatsApp Manager. Si necesitas confirmarlo por API, desde Graph API Explorer con esa aplicación y un token de gestión del WABA consulta `GET /1560214089271466/subscribed_apps` y busca el App ID. Si no aparece, usa la suscripción de la cuenta en WhatsApp Manager o `POST /1560214089271466/subscribed_apps` con `whatsapp_business_management`, después de verificar el callback y sin pegar el token en la URL. Comprueba el vínculo mediante `GET`. Mantén los campos de Instagram fuera de esta fase.
4. Usa el botón **Test** del campo `messages` para comprobar la recepción técnica. El ejemplo de Meta puede contener IDs o remitentes ficticios, así que su éxito no implica una respuesta de WhatsApp. Verifica las capacidades en el modo actual de la app. Confirma permisos y visibilidad del número comercial si el dashboard indica que ese evento requiere Live.

Referencias [configurar y suscribir `messages`](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/set-up-whatsapp-echo-bot), [consultar las apps suscritas al WABA](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/subscribed_apps/) y [suscribir la app al WABA en la colección oficial de Meta](https://www.postman.com/meta/whatsapp-business-platform/request/c1ai24q/subscribe-to-your-waba).

## Prueba real supervisada y cierre

1. Desde el WhatsApp personal autorizado envía un solo texto identificable al `+57 312 840 8821`. Confirma que llega una sola respuesta automática y que responde al mensaje original. Si se repite el evento de Meta, debe mantenerse una fila. En pruebas de otros remitentes consentidos sin alta en la lista o de medios, espera ausencia de respuesta y de fila.
2. En D1 Console ejecuta una consulta sin datos identificativos y verifica que la nueva fila aparece una sola vez, con envío aceptado y estado de entrega cuando esté disponible:

```sql
SELECT datetime(received_at / 1000, 'unixepoch') AS received_utc,
       CASE WHEN status = 'pending' THEN datetime(next_attempt_at / 1000, 'unixepoch') END AS next_attempt_utc,
       status, delivery_status, attempts, reply_id IS NOT NULL AS graph_id_recorded, error_code
FROM whatsapp_outbox ORDER BY received_at DESC LIMIT 10;
```

3. Si queda `pending`, espera hasta la hora indicada por `next_attempt_at`. Para drenar sin depender de un nuevo mensaje, ejecuta el POST del operador desde PowerShell. El token se introduce de forma oculta y se mantiene solo en el proceso local:

```powershell
$waOperatorSecret = Read-Host 'Token privado del operador de WhatsApp' -AsSecureString
$waOperatorHeader = 'Bearer ' + [System.Net.NetworkCredential]::new('', $waOperatorSecret).Password
try {
    Invoke-RestMethod -Method Post -Uri 'https://modulith.com.co/api/internal/whatsapp-outbox' -Headers @{ Authorization = $waOperatorHeader }
} finally {
    Remove-Variable waOperatorSecret, waOperatorHeader
}
```

4. Al terminar, desuscribe el campo `messages` de la prueba y redespliega con `WHATSAPP_MODE=disabled`. Comprueba `503` en webhook y recuperación, y `200 ready` con 1.2 en `/api/contacto`. Conserva el registro mínimo mientras haya un diagnóstico abierto o puedan llegar reintentos de esa prueba. Una vez cerrada la prueba y pasado el periodo de redelivery, revisa el conteo y elimina solo las filas de la cuenta y ventana aprobadas. Los valores de fecha abajo son límites ilustrativos. Usa los milisegundos UTC reales de la ventana acordada. Una eliminación no se reaplica por sí sola tras una restauración de D1. Registra la limpieza conforme al procedimiento de privacidad y al plazo de las copias del proveedor.

```sql
SELECT count(*) FROM whatsapp_outbox
WHERE waba_id = '1560214089271466' AND phone_number_id = '1383876184820118'
  AND received_at >= 1796112000000 AND received_at < 1796198400000;

DELETE FROM whatsapp_outbox
WHERE waba_id = '1560214089271466' AND phone_number_id = '1383876184820118'
  AND received_at >= 1796112000000 AND received_at < 1796198400000;
```

## Rollback

Desuscribe `messages` para detener eventos nuevos. Configura `WHATSAPP_MODE=disabled` y despliega esa configuración, o usa **Deployments → Rollback to this deployment** sobre la revisión estable registrada. Verifica el estado efectivo de ambas rutas y de `/api/contacto`, junto con la huella pública de privacidad. Una ejecución en curso puede terminar con la configuración que ya recibió. La tabla nueva puede quedar inactiva durante la reversión. No ejecutes `DROP TABLE`, no reviertas `0001` y no restaures la base completa para revertir el webhook.

Referencia [rollback de Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/rollbacks/).
