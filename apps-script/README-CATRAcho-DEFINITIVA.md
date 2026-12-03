# Catracho Definitiva — especificación técnica de Apps Script

Este documento define el contrato antes de desplegar el nuevo Apps Script. No modifica la aplicación pública ni reemplaza la conexión anterior.

## Fuente de datos

- Spreadsheet ID: 1AK4gk7DtcOoifKl3FOTXdtxJ91MwRZn2hNvDzlmWclo
- Hoja: Básicos (GID 729440644)
- Hoja: Destacados (GID 928484997)
- Fila de encabezados: 4
- Primera fila de registros: 5

## Responsabilidades del Apps Script

1. Leer ambas hojas y entregar a Catracho Móvil únicamente registros publicables.
2. Recibir nuevas solicitudes de Básicos y Destacados.
3. Validar campos, formato de WhatsApp, departamento/municipio y límites de descripción.
4. Detectar WhatsApp duplicado en ambas hojas antes de insertar.
5. Aprobar automáticamente los registros Básicos que superen validaciones; dejar en revisión los incompletos, duplicados o dudosos.
6. En Destacados, guardar solicitudes pendientes de revisión/pago. No publicar hasta que el pago sea confirmado por el administrador.
7. Permitir operaciones administrativas autenticadas: corregir datos, aprobar/rechazar, confirmar pago, registrar renovación y suspender/reactivar publicación.
8. Calcular inicio y vencimiento al confirmar pago o renovación.
9. Generar avisos de vencimiento (30, 15 y 7 días antes, y vencido) sin desactivar automáticamente el negocio.
10. Evitar avisos repetidos y envíos duplicados mediante identificadores de operación y registro de avisos.
11. Mantener registro de errores y responder a la aplicación con resultados JSON consistentes.

## Reglas comerciales

- Básicos: WhatsApp, nombre, departamento, municipio y categoría obligatorios. Dirección, descripción (máximo 100 caracteres) y logotipo opcionales.
- Destacados: WhatsApp, nombre, departamento, municipio y categoría obligatorios. Dirección, logotipo, banner, Google Maps y sitio web opcionales. Descripción amplia, horario, cobertura y membresía seleccionada.
- Precios: mensual L 300; semestral L 1,500; anual L 2,500.
- Pago manual: el administrador contacta al cliente y confirma el depósito/transferencia desde Catracho Definitiva. No se integra pasarela de pago.
- Vencimiento: solo alerta administrativa. No despublicar ni suspender automáticamente por vencimiento.
- Moderación: validaciones automáticas conservadoras. Un detector de palabras no puede garantizar que comprenda todo contexto; los casos ambiguos deben quedar pendientes, no rechazarse automáticamente.
- Cambios de información: las solicitudes de actualización deben verificar la identidad del negocio y pasar por reglas de validación; cambios sensibles pueden quedar pendientes.

## Columnas administrativas

Los encabezados comerciales existentes no se renombrarán ni moverán. Antes de desplegar el código se añadirán, a la derecha de los campos comerciales, columnas técnicas explícitas para ID, estado de publicación, estado de revisión, estado de pago, fechas de registro/inicio/vencimiento, y control de notificaciones. El script debe localizar columnas por nombre normalizado, nunca por posición fija.

## Seguridad y despliegue

- Las operaciones públicas de registro y lectura no deben exponer funciones administrativas.
- Las operaciones administrativas requieren credencial secreta almacenada en Script Properties, nunca escrita en el HTML público ni en el repositorio.
- No incluir números de cuenta bancaria, contraseñas, tokens ni secretos en el código versionado.
- Configurar un disparador temporal diario para revisar vencimientos.
- Implementar bloqueo de concurrencia (LockService), validación de payload, límites de tamaño y claves de idempotencia.
- No cambiar el endpoint activo de Catracho Móvil hasta completar pruebas de lectura, registro, duplicados, moderación, pago, vencimientos y recuperación ante errores.

## Contrato de lectura actual que debe conservarse durante la migración

La aplicación actual consume JSONP con:
- success: boolean
- gratuitos: array
- destacados: array
- error: string opcional

Los objetos deben incluir, como mínimo, nombre del negocio, departamento, municipio/localidad, categoría, descripción, logotipo, WhatsApp, dirección, horario y enlace de Google Maps cuando existan. La nueva integración deberá adaptar departamento y municipio sin perderlos: la app actual requiere ambos para filtrar correctamente por departamento y localidad.

## Estado

Especificación inicial. El código ejecutable y la migración quedan pendientes de implementación y pruebas; este archivo por sí solo no despliega ni conecta Apps Script.
