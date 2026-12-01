# HANDOFF — El Rellenito (→ nueva sesión)

> **Actualizado 2026-11-09 (tarde).** Las secciones ⭐ más recientes de abajo son lo VIGENTE. El resto es historial.
> **Secretos reales (API keys, contraseñas) NO van aquí** (este repo se sube a GitHub) → están en la memoria local del agente y en el docker-compose del VPS.

---

## ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-12-01 — Pedidos con foto no entraban, carrito se vaciaba, página lenta (DEPLOYADO `4e282ec`)

**Queja del cliente:** problemas con el carrito, la página es lenta, el pedido no se hace, "cuando envían el comprobante no sale".

- **Causa del pedido que no sale:** la foto del comprobante iba como base64 dentro del JSON de `POST /api/orders`. Foto de celular (3–8 MB, +33 % en base64) pasaba el límite de 4,5 MB del body en Vercel → 413 → "Error al registrar el pedido". Si entraba, `sanitizeOrder` la tiraba (solo aceptaba https), así que el panel nunca veía la foto. `WholesalePage` ni siquiera mandaba la foto.
- **Arreglo:** `ProofUpload` comprime en el teléfono (`compressProof` en `lib/proof.ts`: 1400 px, JPEG 0,75) y sube al elegir la foto a **`POST /api/orders/proof`** (bytes crudos, máx 3 MB, 5 por minuto por IP, bucket público **`comprobantes`** creado solo por la ruta, nombre aleatorio de 128 bits). `ProofData.imageUrl` es lo que va en `payment_proof_url`; el servidor solo acepta links de ese bucket (`isProofUrl`). Las dos páginas (detal y mayor) lo mandan.
- **Carrito:** `CartContext` se guarda en **sessionStorage** (`rl_cart_v1`): sobrevive a recargas y a que Android cierre la pestaña al abrir la galería. Si `/api/orders` responde 409 (precios cambiaron) se borra la copia (`forgetSavedCart`), así "recarga la página" sigue dando un carrito limpio.
- **Lentitud:** con `images.unoptimized` (cuota de Vercel agotada) las fotos salían crudas: 14,5 MB el catálogo, hasta 1,1 MB por foto. Se recomprimieron las 66 fotos únicas a 1000 px WebP q75 (`<nombre>-w1000.webp` en `product-images`) y se cambió `products.image_url`. Catálogo en vivo: **2,5 MB**. Originales NO borrados; mapa para volver atrás en `../salida/Fotos recomprimidas - mapa para volver atras (2026-12-01).json`. Las fotos nuevas que suba el admin ya salen a 1600 px WebP (sharp en `/api/admin/upload`).
- **Verificado:** `tsc`, `eslint`, `next build`; subida real a Supabase desde local (201, link 200, archivo de prueba borrado); ruta en vivo responde. **Falta:** pedido de prueba desde un teléfono real con foto de cámara (Android y iPhone/HEIC) y ver la foto en el panel.

---

## ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-11-13 — Créditos por cliente + cobrado por motorizado en Cobros (DEPLOYADO `b3d212f`)

**Queja del cliente (foto del panel en Cobros):** "no ve dónde están los créditos de los clientes y cuánto cobraron los motorizados". Lo buscaban en Pedidos al mayor; "Ventas por motorizado" (11/11) sí estaba en producción pero en Ventas → Resumen y solo para admin.

- **Pestaña nueva "Créditos"** en Pedidos al mayor (`WholesaleCredits.tsx`, equipo y admin): total en créditos, un renglón por cliente con lo que debe (COP y US$), cuántos pedidos y desde cuándo (rojo si pasa de 7 días). Al tocarlo: teléfono, ruta, cada pedido con saldo, quién lo llevó y abonos. Buscador si hay más de 4. Solo lectura; botón a Cobros para marcar el pago.
- **`GET /api/admin/wholesale-orders/credits`**: pedidos `entregado` con saldo, de **cualquier fecha** (Cobros solo arrastra 90 días), agrupados por `client_id` (o nombre si se borró el mayorista). Los pedidos de días pasados sin marcar entregado no cuentan como deuda: salen como aviso (`unmarked`).
- **Cobros → "Cobrado hoy por motorizado"** (`WholesaleCollections.tsx`): lo cobrado hoy agrupado por quien marcó el cobro, separado en pesos/Bs/US$ (el efectivo que entrega cada uno). Visible para equipo también.
- **Tutorial `adminCreditos`** (`Onboarding.tsx`, 3 pasos: `cr-total`, `cr-list`, `wo-tab-cobros`): arranca la primera vez que se abre Créditos, ya con datos cargados. Las pestañas de Pedidos al mayor ahora tienen `data-tour="wo-tab-<id>"`.
- Pestañas de Pedidos al mayor pasan a 4 columnas; en teléfono se ocultan ícono y contador para que quepan.
- **Deployado 2026-11-13** (`b3d212f`, push a main; `/api/admin/wholesale-orders/credits` responde 401 en vivo). **Falta:** que el cliente lo revise con datos reales (no se vio logueado).

---

## ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-11-11 (tarde) — Ventas por motorizado en Ventas → Resumen (FALTA deploy)

**Pedido del cliente:** en Ventas ver cuánto vende cada motorizado (lo que antes buscaban en Métricas; la pestaña vieja nunca lo tuvo).

- **`GET /api/admin/wholesale-orders/by-driver?days=1|7|30`** (solo admin): por `driver_name` de `wholesale_orders` no cancelados con `delivery_date` en el periodo → pedidos, entregados, unidades, vendido COP/USD (incluye los aún no entregados). Cobrado = cobros (`wholesale_payments.collected_on` en el periodo) del que marcó el cobro, `share × total_cop` del pedido. También cuenta pedidos sin motorizado.
- **`VentasPanel.tsx` → `DriversCard`** (solo admin): Hoy / 7 días / 30 días, ranking por vendido en pesos con barra, US$ abajo.
- **No cubre** entregas de detal (`delivery_routes`): esas son entregas, no ventas del motorizado.
- **Falta:** deploy y revisar con datos reales. Verificado solo con `tsc` + `eslint` + `next build`.

---

## ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-11-11 — Ticket impreso cortado a la derecha + montos en pesos (FALTA deploy)

**Foto del cliente:** la Roccia ya imprime, pero se perdía todo lo alineado a la derecha (precio por línea, unidades, total en $ y COP, "11 nov", dirección). Y en pantalla el ticket mostraba solo dólares ("$7.02"), cuando se cobra en pesos.

- **Causa del corte:** el rollo es de 58 mm pero el cabezal imprime ~48 mm. `SLIP_CSS` tenía el ticket a 58 mm. Ahora `.ticket-slip` mide 46 mm, sin padding lateral, y los montos van en su propia línea (precio debajo del producto, TOTAL arriba y monto grande abajo a la derecha).
- **Pesos primero:** `lib/tickets.ts` tiene `fmtLine` (línea en COP si trae `unit_cop`, si no en USD) y `ticketExtraCop`. `TicketSlip`, `TicketCard` (página, PNG de WhatsApp, panel) y `ticketShareText` muestran el total en COP con USD abajo. `fmtUsd` ahora dice `US$` (antes `$`, que se confundía con pesos); esto también cambia los montos en dólares del panel (Tickets, Ventas).
- **Falta:** deploy e imprimir un ticket de prueba en la Roccia. Verificado solo con `tsc` + `eslint` + `next build`.

---

## ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-11-09 (tarde) — Impresora 58mm de ventas (única) + Métodos de pago editables (migraciones 008+009 YA CORRIDAS; falta deploy)

**Pedido del cliente:** nueva y ÚNICA impresora térmica (Roccia RC-5801, 58mm, USB, Windows 11, comandos POS) — NO hay impresora de 80mm/cocina, así que solo existe un botón "Imprimir"; debe poder imprimirse también justo después de hacer el pedido, desde la pantalla de confirmación. Y poder editar los métodos de pago (Pago Móvil nuevo: Provincial, cédula 29.649.099, 0412-339-3602) sin tocar código.

- **Impresión 58 mm (única, sin opción de ancho):** `TicketSlip.tsx` → `SLIP_CSS` fijo a 58mm (letra escalada para ese ancho). Un solo botón **"Imprimir"** en todas partes: en el modal de ticket del panel (`TicketSheet.tsx`, Pedidos/Pedidos mayoristas/Tickets) y en la pantalla de confirmación tras hacer un pedido (`OrderConfirmation.tsx` → `TicketActions`, ya existía). Abre `/t/[code]?print=1` e imprime solo. La impresora se usa como impresora de Windows normal (su driver ya la expone en el diálogo de impresión del navegador) — no se habla ESC/POS directo desde el navegador, no hace falta.
- **Métodos de pago editables:** tabla `payment_methods` (migración `009_payment_methods.sql`, **YA CORRIDA** por el usuario) — reemplaza el array fijo de `lib/payments.ts` (que queda solo de respaldo si la tabla no responde, igual que `products.ts`). `lib/paymentMethods.ts` (list/create/update/delete, mismo patrón que `lib/categories.ts`). Público: `GET /api/payment-methods`. Admin — **solo admin**, son cuentas bancarias: `GET/POST/PATCH/DELETE /api/admin/payment-methods`. `PaymentMethodsContext.tsx` nuevo (mismo patrón que `CategoriesContext`), provider en `layout.tsx`; `PaymentTabs.tsx`/`PaymentDetails.tsx` ya no importan el array fijo, usan el contexto.
- **Panel nuevo:** Ventas → **Pagos** (pestaña nueva, solo admin) en `VentasPanel.tsx` → `PagosPanel.tsx`: editar nombre/ícono/datos (banco, teléfono, cuenta…)/nota/visible, agregar o eliminar un método. Tutorial nuevo `adminPagos` en `Onboarding.tsx`.
- **Pago Móvil YA actualizado** en el seed de la migración 009 y en el fallback estático de `payments.ts`: Provincial, V-29.649.099, 0412-339-3602 (antes tenía otra cédula, mismo teléfono).
- **Migración 008 (`wholesale_client_masa_prices.sql`, precio de masas por mayorista) también YA CORRIDA** en esta misma sesión del usuario.
- **Falta:** deploy, probar imprimiendo de verdad en la Roccia RC-5801 (confirmar que Windows la tiene instalada como impresora normal — si pide driver, instalar el que trae el fabricante antes de imprimir desde el navegador). Verificado solo con `tsc --noEmit` + `next build` + `eslint` (todos limpios) — sin revisión visual en navegador ni impresión real.

---

## ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-11-09 — Precio de Masas editable por mayorista (PENDIENTE: migración 008 + deploy)

**Pedido del cliente:** los domiciliarios llevan precios distintos de Masas según el mayorista (lo negocian por teléfono); hace falta poder editarlo a mano al registrar el pedido, elegir el mayorista o registrarlo si no existe, y que el precio quede guardado para ese mayorista la próxima vez.

- **Migración `supabase/migrations/008_wholesale_client_masa_prices.sql`** (correr en SQL Editor): `wholesale_clients.masa_prices jsonb` = `{ "<product_id>": { usd, cop } }`.
- **`lib/wholesaleOrders.server.ts`** (`priceItems`): sigue ignorando el precio que manda el navegador para TODO, salvo productos categoría `MASAS` — ahí, si la línea trae `unit_cop`/`unit_usd`, se respeta (con validación y derivación de la moneda que falte vía tasa). Nueva función `saveMasaOverrides` guarda lo usado en `wholesale_clients.masa_prices` (merge, no pisa otras masas). Se llama desde el `POST` y el `PATCH action=edit` de `/api/admin/wholesale-orders`.
- **`/api/admin/wholesale-clients`**: el equipo ya puede crear mayoristas (antes solo admin) — sin `notes` (eso sigue siendo del admin). `PATCH` nuevo: el equipo solo puede tocar `masa_prices`; el resto de la ficha sigue admin-only. `GET` para equipo ahora incluye `masa_prices` (antes se le ocultaba junto con `notes`).
- **`WholesaleOrderForm.tsx`**: al agregar una Masa, si el mayorista ya tiene precio guardado se usa de entrada; si no, sale el de catálogo. Cada línea de Masa muestra dos inputs (COP/US$) en vez de precio fijo — el domiciliario lo edita ahí mismo. Si el mayorista no está en la cartera, botón "Registrar mayorista nuevo" (nombre/teléfono/dirección) sin salir del formulario.
- **Falta:** aplicar 008 en Supabase, probar en el teléfono de un domiciliario real (PIN real), deploy. Verificado solo con `tsc --noEmit` + `next build` (ambos exit 0) y `eslint` limpio — sin revisión visual en navegador.

---

## ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-10-12 — Tickets, rutas nuevas, inventario (PENDIENTE: migraciones 006 + 007 y deploy)

**Pedido del cliente:** ticket/factura por pedido (detal y mayor) para reenviar al cliente por WhatsApp y llevar registro de ventas; poder crear rutas/días nuevos al registrar un mayorista; el editor de productos como sistema de inventario; tutorial al día.

- **Tickets** (`supabase/migrations/007_tickets.sql`, correr en SQL Editor): tabla `tickets` con copia congelada del pedido y `code` aleatorio de 8 caracteres. Se crean en `POST /api/orders` y `POST /api/admin/wholesale-orders` (si falla, el pedido igual se guarda; `ensureTicket` lo crea después, también para pedidos viejos). Público: `/t/[code]` (noindex) y `/t/[code]/image` (PNG con `next/og`, fuentes de Google Fonts en `lib/ticketFonts.ts`). `components/TicketCard.tsx` lo comparten página, imagen y panel: todo `display:flex`, colores hex y un texto por nodo (restricciones de satori). Panel: pestaña **Tickets** (`TicketsPanel`) + botón "Ticket" en `OrdersPanel` y `WholesaleOrdersPanel` (`TicketSheet`: compartir imagen con `navigator.share`, o `wa.me` con el link). Quien tenga el link ve nombre, productos y dirección (sin teléfono).
- **Rutas nuevas**: sin migración (`route`/`area` ya eran texto libre). `lib/wholesaleRoutes.ts`: `routeLabel` devuelve el texto propio si no es una de las 3 fijas; `buildCustomRoute(días, zona)`; `routeOptions(clientes)`. El form de mayoristas tiene "＋ Nueva ruta o día…".
- **Inventario**: `ProductsPanel` ahora es vista de inventario (KPIs, existencia de hoy con barra y estado por producto, filtros Stock bajo/Agotados). `ProductEditor` en pestañas Info · Precios · Inventario · Sabores; `StockAdjust` registra producción/merma/ajuste en `/api/admin/inventory/movimientos`. Si 006 no está aplicada la lista funciona sin existencias; `low_stock_threshold` solo se envía si cambió.
- **Tutorial**: `adminInventario` (reemplaza `adminProductos`), `adminTickets`, `adminMayoristasRutas`, `productEditor2` (reemplaza `productEditor`). `VERSION` sigue en v3.
- Se borró código muerto de `lib/whatsapp.ts` (`buildWhatsAppMessage`, `openWhatsApp`).
- **Falta:** aplicar 006 y 007 en Supabase (006 sigue sin commit), probar el flujo con pedidos reales en el panel, deploy con Vercel CLI. No se probó el panel logueado (PIN real).

---

## ⭐⭐⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-09-17 — Pedidos mayoristas por teléfono (pestaña "Pedidos mayoristas")

**Pedido del cliente:** los domiciliarios reciben pedidos de mayoristas por llamada. Necesitan registrarlos en el panel de equipo (mayorista + productos a precio al mayor + unidades, sin pagos), que cualquiera escoja qué pedidos lleva y se vea quién lleva cada uno, ver los del día para entregar, y a las 8pm hacer el cierre: pagó todo / abonó y queda saldo / no pagó. Los saldos pasan a días siguientes.

**Decisiones:** el domiciliario escoge los pedidos (no se agrupan por ruta del cliente); la moneda se elige en cada pago (COP/Bs/USD); el "Precio: X" de las notas del mayorista NO afecta el pedido; solo el admin crea mayoristas (el equipo los lee sin `notes`).

**Datos — migración `supabase/migrations/005_wholesale_orders.sql`** (se corre en el SQL Editor; el MCP de Supabase no tiene permiso sobre este proyecto):
- `wholesale_orders`: copia del mayorista (sobrevive si lo borran: FK `on delete set null`), `items` jsonb con precio de catálogo, `total_usd` + `total_cop`, `status` registrado/entregado/cancelado ("en ruta" = tiene `driver_name`), `paid_share` 0..1 denormalizado.
- `wholesale_payments`: una fila por marca del cierre, con `share` = fracción del pedido cubierta. **COP se mide contra `total_cop` y USD/Bs contra `total_usd`** (son listas de precio distintas): pagar exacto en pesos salda sin residuos. Tolerancia 100 COP.
- No se reutilizó `orders`: su `status` es verificación de pago web y el alta dispara push/webhook/CRM.

**Código:** `lib/wholesaleOrders.ts` (puro: `caracasDate`, precios, fracciones), `lib/wholesaleOrders.server.ts` (recalcula precios desde catálogo, ignora los del navegador), `lib/wholesaleRoutes.ts` (ROUTES sacado del panel de mayoristas), rutas `api/admin/wholesale-orders/**` (equipo o admin), `components/admin/WholesaleOrdersPanel.tsx` + `WholesaleOrderForm.tsx` + `WholesaleCollections.tsx`.

**Gotchas:**
- Fechas con `caracasDate()` (Intl, America/Caracas). `toISOString()` da fecha UTC y a las 8pm de Caracas ya es mañana — justo la hora del cierre.
- Asignar es un UPDATE condicional (`status='registrado'` y `driver_name is null`, o `= from_driver_name`): dos domiciliarios no pueden quedarse el mismo pedido.
- Tras insertar un pago se re-suman las fracciones; si pasan de 1 (dos cobros a la vez) se borra el nuevo y responde 409.
- Tasa Bs del cobro: editable, validada ±20% de la guardada (a las 8pm el BCV ya puede tener la de mañana).
- Equipo solo deshace marcas del mismo día; admin, cualquiera.

**Ajustes 2026-09-18 (tras probarlo en la calle):**
- **Fecha libre:** el pedido se registra para hoy o cualquier día planeado (calendario nativo, hasta `MAX_AHEAD_DAYS`=120). El servidor rechaza fechas pasadas. En "Del día" se toca la fecha para saltar a otro día y hay atajos de los próximos días (`upcoming`).
- **Iniciar ruta desde la lista:** la pestaña usa `useRouteTracking()` (el proveedor global del layout). Ruta libre, sin `order_id` (ese campo es de la tabla `orders` del web). Mientras la lista está abierta se oculta la píldora flotante con `setScreenOpen(true)`.
- **`debts` pasó a llamarse `carryover`:** arrastra los pedidos viejos **sin entregar** (antes desaparecían de la vista) y los **saldados hoy** (si no, el cobro se caía de la caja del día y no se podía deshacer). Se limita a `CARRYOVER_DAYS`=90.
- **Cobros = cierre de hoy siempre** (al entrar, la fecha vuelve a hoy).
- **Borrador del pedido** guardado en el teléfono (`rl_wo_draft`): sobrevive a cambiar de pestaña o a que el sistema cierre la app durante la llamada.
- Aviso al registrar dos pedidos del mismo mayorista el mismo día (409 `duplicate`, se confirma con `allow_duplicate`).
- Entregar un pedido sin asignar lo pone a nombre de quien entrega.
- `paid_share` que se muestra sale siempre de las filas de pago, no de la columna.
- Búsqueda de mayoristas y productos sin acentos.
- PIN del panel: se escribe con el teclado del portátil (dígitos, Backspace, Esc y pegar).

**Fase 2 (no hecho):** resumen de carga por producto, tour guiado de la pestaña, cierre de día bloqueado, marcar en el mapa los mayoristas de la ruta.

---

## ⭐⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-07-21 — Favicon: el logo de El Rellenito en vez del de Vercel (DEPLOYADO)

**Queja del cliente:** en la pestaña del navegador salía el logo de Vercel, no el de El Rellenito.

**Causa raíz:** `src/app/favicon.ico` era **el favicon default de create-next-app** (25.931 bytes, mismo timestamp que `next.svg`/`vercel.svg` del scaffold). En App Router los archivos de convención se sirven en `/favicon.ico`, que es lo primero que pide el navegador — tapaba el `icon-192.png` del metadata. **Gotcha del intento 1:** borrar el `favicon.ico` NO basta — deja `/favicon.ico` en **404**, y ante ese 404 el navegador **se queda con el favicon que ya tenía cacheado** (el de Vercel). Segundo gotcha: definir `metadata.icons` a mano **pisa la convención**, así que un `src/app/icon.png` nuevo nunca llegaba al HTML.

**Fix (COMMITEADO+PUSHEADO `f7088c0`, verificado en vivo):**
- **`src/app/favicon.ico` regenerado** desde `public/icon-192.png`: ICO multi-tamaño real (16/32/48, PNG-in-ICO), 5.705 bytes. Sin ImageMagick en la máquina → se hizo con `sips` para redimensionar + un script Node que arma el contenedor ICO a mano (`ICONDIR` + `ICONDIRENTRY` + los PNG concatenados).
- **`src/app/layout.tsx`:** `metadata.icons.icon` pasa a array (`/favicon.ico` + `/icon-192.png`) y se añade `shortcut: '/favicon.ico'` → el HTML ya emite los links al `.ico`.
- **Limpieza:** borrados de `public/` los SVG de scaffold sin ninguna referencia en el código (`vercel.svg`, `next.svg`, `file.svg`, `globe.svg`, `window.svg`).

**Verificado en prod:** `https://elrellenito.com/favicon.ico` → 200, 5.705 bytes, `image/vnd.microsoft.icon` (mismos bytes que el local); el HTML emite `<link rel="icon" href="/favicon.ico?favicon.02_qwjz5g3n53.ico">` — ese query lo pone Next solo y **rompe la caché del navegador** (no hace falta hard-reload).

**Ojo al verificar:** el icono de la **PWA ya instalada** viene de `manifest.json` (siempre apuntó bien a `icon-192.png`) pero queda **congelado en la instalación** → hay que desinstalar/reinstalar para verlo cambiar. Y al probar en local, matar el `next start` viejo antes de rebuildear: si el puerto 3000 sigue ocupado, `npm start` falla con `EADDRINUSE` y sigues mirando el build anterior (pasó en esta sesión y dio un falso negativo).

---

## ⭐⭐⭐⭐⭐⭐⭐ ESTADO 2026-07-10 — Sección Productos fluida (arreglo lag/crash móvil)

**Queja del cliente:** en admin/equipo la sección Productos iba lentísima, se laggeaba, se crasheaba y al cambiar un producto lo "mandaba a Home". Con **100 productos** en catálogo.

**Causa raíz (medida):** `ProductRow`/`ProductEditor` usaban `next/image` con **`unoptimized`** → el móvil bajaba y decodificaba 100 imágenes de ~1600px (fotos de storage) para miniaturas de 48px. Prueba real: una imagen pasó de **129.914 → 1.499 bytes** al optimizar (~87×); 100 productos ≈ 12.7 MB → 150 KB. Eso saturaba la RAM del navegador → tab se cae y recarga a Home. Agravantes: sin `error.tsx` (un render que lanza tumba todo el segmento) y el chequeo de sesión del dashboard hacía `router.replace('/')` ante CUALQUIER fallo de `/api/admin/me` (una hiccup de red móvil = expulsado a Home).

**Fix (COMMITEADO+PUSHEADO, `tsc`+`next build` exit 0, optimización verificada en runtime):**
- **Imágenes optimizadas:** se quitó `unoptimized` (salvo para data: URLs del modo mock) y se añadió `sizes` → Next sirve miniaturas de 48/80px desde el host de Supabase (ya estaba en `remotePatterns`). Es el arreglo principal de lag/crash.
- **`ProductRow` con `React.memo` + callback `onEdit` estable** (`useCallback`) → editar/guardar un producto ya no re-renderiza las otras 99 filas.
- **Formateo numérico blindado** (`num()` coacciona a número finito) en precios y barra de tasa → ningún valor null/string puede tumbar la lista con `.toFixed`/`.toLocaleString`.
- **`src/app/admin/error.tsx` nuevo:** error boundary del segmento admin → si algo lanza, muestra "Reintentar" EN EL SITIO, sin ir a Home ni perder sesión.
- **Chequeo de sesión robusto** (`dashboard/page.tsx`): reintenta 4× con backoff; SOLO expulsa a Home si el server responde 401/403; si agota reintentos muestra "Reintentar" (no expulsa). Fin del "se sale solo".

Archivos: `components/admin/ProductsPanel.tsx`, `components/admin/ProductEditor.tsx`, `app/admin/dashboard/page.tsx`, `app/admin/error.tsx` (nuevo). Solo la sección Productos + guardas del dashboard; sin tocar datos ni otras pestañas.

---

## ⭐⭐⭐⭐⭐⭐ ESTADO 2026-07-10 — Tasa BCV casi en tiempo real (COMMITEADO+PUSHEADO)

**Queja del cliente:** la tasa BCV de la app iba horas atrás de lo que publica bcv.org.ve (la app la guardaba una vez al día y solo la refrescaba el cron de Vercel de las 19:30 VET, que en plan Hobby ni siquiera tiene hora garantizada; el BCV publica ~3-5pm).

**Fix (código listo, `tsc` + `next build` exit 0, probado en runtime local):**
- **Nueva fuente primaria = bcv.org.ve DIRECTO** (`src/lib/rates.server.ts`, módulo nuevo): scraping de la portada (div `id="dolar"` → `<strong>`, formato coma decimal). Muestra el último valor PUBLICADO, igual que la página del banco (su "fecha valor" puede ser el día hábil siguiente — es lo que el cliente pidió igualar). **Gotcha:** el cert TLS del BCV tiene la cadena incompleta → `node:https` con `rejectUnauthorized: false` solo ahí (por eso va en `rates.server.ts`, que usa node:https y NO puede importarse desde cliente; `rates.ts` quedó solo con tipos y helpers puros). Respaldos: dolarapi → pydolarve, ahora con `cache: 'no-store'` + timeout 8s (antes tenían caché de 1h que hasta al botón "Recargar tasa" le servía valores viejos).
- **`/api/rates`:** frescura por edad Y por ventana de publicación (`freshWindowMs`): dentro de L-V 15:00–21:00 Caracas la guardada vence a los 10 min; fuera, 6 h (el valor no puede cambiar de noche/finde → ni visitantes ni bcv.org.ve pagan refrescos inútiles). Si TODAS las fuentes fallan, sirve la guardada SIN pisarle el `updated_at` (antes persistía el fallback interno como si fuera fresco — bug corregido). `?refresh=1` ahora sí es 100% en vivo. **Horario del BCV investigado (jul-2026, snapshots archive.org + Finanzas Digital):** publica L-V sin hora oficial, nunca antes de ~16:00 VET, casi siempre 16:27–19:35 VET (viernes tarda más; visto un ~20:12); el valor publicado rige el día hábil siguiente y se mantiene findes/feriados.
- **`/api/cron/refresh-rate`:** misma lógica compartida (`refreshRates(stored)`); si nada responde devuelve 502 y NO toca la BD. El cron de Vercel (23:30 UTC L-V) queda de red de seguridad.
- **PWA (`CurrencyContext.tsx`):** re-consulta `/api/rates` cada 10 min y al volver a primer plano (antes solo al cargar → una PWA abierta nunca veía la tasa nueva).
- **n8n — YA ACTIVO EN PROD:** flujo `Rellenito — Tasa BCV cada 10 min` (id `UtI0egBSC58Hrs8J`, proyecto personal, publicado). Trigger cada 10 min → **IF "¿Ventana BCV? (hora Caracas)"** → `GET https://elrellenito.com/api/rates?refresh=1` SOLO en: L-V 15:00–20:59 VET (cada 10 min), L-V 21–23h (1×/hora, minuto<10) y diario 8:00–8:09 (chequeo + refresco COP) ≈ 40 llamadas/día (el usuario pidió no cargar 24/7). La hora se evalúa con `$now.setZone('America/Caracas')` en el IF → inmune a la zona horaria de la instancia n8n. Verificado: su primer tick (versión 24/7) actualizó la tasa de prod.

**Resultado:** app ≤10 min detrás de la página del BCV en la ventana de publicación (antes: 2-5+ horas). Commit+push hechos el 2026-07-10 con autor `rellenito.adm@gmail.com` (exigencia del Hobby de Vercel) → auto-deploy.

---

## ⭐⭐⭐⭐⭐ ESTADO 2026-06-29 — Automatización WhatsApp (WAHA + n8n + Gemini) operativa salvo enlace + arreglos

### Automatización WhatsApp (n8n) — lista, falta SOLO re-vincular el número
- **Migrado de ManyChat → WAHA.** WAHA (gateway de WhatsApp) corre en OTRO servidor: `http://2.24.205.142:3000` (Hostinger, docker-compose), engine **NOWEB**, tier CORE. Sesión `default` = "Pasapalos El Rellenito" (`584247207067`). API key en `WAHA_API_KEY` del compose; dashboard admin (user/clave) también en el compose. **El dashboard sale en ROJO pero es cosmético** → verificar estado SIEMPRE con `GET /api/sessions` + header `X-Api-Key` (no con el dashboard).
- **Persistencia:** se agregó `WHATSAPP_RESTART_ALL_SESSIONS=True` al compose (+ volumen `./.sessions`) para que la sesión reviva sola tras reinicios (antes se cerraba). Verificado: aguantó un redeploy.
- **Webhook entrante** WAHA→n8n ya viene en el compose (`WHATSAPP_HOOK_URL=…/webhook/rellenito-agent`, `WHATSAPP_HOOK_EVENTS=message`). No tocar.
- **n8n:** instancia VPS `n8n.srv1774789.hstgr.cloud` (proyecto personal). 3 flujos (IDs en memoria `rellenito-n8n-flujos-creados`). Envío en todos por `POST {WAHA}/api/sendText` con header `X-Api-Key` **hardcodeado** en el nodo (warning esperado).
  - **Agente Principal** (`0nZIobVp93bRCm9S`) **ACTIVO**: webhook → Normalizar (lee `body.payload.from/body`) → filtro **Solo Chat Directo** (solo `@c.us`; corta grupos `@g.us` y estados) → Buscar Cliente (Supabase `customers`, whatsapp=phone) → Menú+Tasas (de elrellenito.com) → **Agente IA = Gemini 2.5 Flash + Memoria Postgres** (por chatId, tabla `rellenito_chat_memory`) → **Clasificar (switch 3 vías)**: RESPONDER→Limpiar→Enviar WhatsApp; ESCALAR `[ESCALAR]`→Avisar al Dueño 🔴URGENTE (NO responde al cliente); IGNORAR `[IGNORAR]`→No responder (NoOp). El prompt responde solo consultas del negocio, escala urgencias, ignora lo ajeno.
  - **Nuevo Pedido** (`eTtYU6wSPWyMclkR`) **ACTIVO**: la app dispara order.created → refresca cliente en Supabase + avisa al dueño por WhatsApp.
  - **Reactivación** (`s4OXSTYRpbJASma4`) **APAGADO a propósito** (riesgo de baneo: mandar a quien no escribió, en NOWEB = WhatsApp no-oficial).
- **Gemini en vez de OpenAI** (OpenAI está restringido en Venezuela). Key gratis de aistudio.google.com/apikey (el formato nuevo `AQ.` funciona). Credencial n8n "Google Gemini(PaLM) Api".
- **Credenciales n8n YA puestas** por el usuario: Supabase, Gemini, y **Postgres** para la memoria (Supabase session pooler `aws-1-us-west-2.pooler.supabase.com:5432`, user `postgres.cbmkqumcsgieivffiody`).

### ⛔ PENDIENTE WhatsApp — MAÑANA (requiere el celular)
La sesión NOWEB **recibe ESTADOS pero NO los mensajes directos** (enlace de dispositivo degradado: el número es **WhatsApp Business activo en un teléfono** y WAHA es dispositivo vinculado). **Hay que re-vincular:** logout + escanear QR **o** meter código de emparejamiento (`POST /api/{session}/auth/request-code` con el número) desde *WhatsApp Business → Dispositivos vinculados*. Sin esto el bot no recibe nada útil. Diagnóstico confirmado vía ejecuciones n8n (todas eran `status@broadcast`, 15-30ms, cortadas por el filtro). Tras re-vincular: probar mensaje normal / urgente / ajeno y revisar en ejecuciones que cada uno tome su vía; afinar prompt si hace falta.

### 🚀 PENDIENTE INSTAGRAM — PARA YA (siguiente tarea)
Falta automatizar **Instagram DMs** (WAHA es SOLO WhatsApp). Caminos: **Instagram Graph API** (cuenta IG Profesional + Página de Facebook vinculada + app Meta con permiso `instagram_manage_messages` + webhook a n8n y respuesta vía Graph API) = el oficial; o reusar el mismo **Agente IA** de n8n con un trigger/salida de IG. Sin diseñar aún — arrancar aquí en la próxima sesión.

### Otros de esta sesión
- **Dominio `elrellenito.com` se cayó por SUSPENSIÓN WHOIS de Namecheap** (no se verificó el email de contacto del dominio; los NS pasaron a `failed-whois-verification.namecheap.com` y el A a parking). Se arregló **verificando el email en Namecheap** → volvió a apuntar a Vercel (HTTP 200). Lección: si el sitio cae pero **Supabase está sano** y el código no cambió, revisar **DNS/WHOIS** (la PWA cacheada engaña: el cascarón carga, el backend no). Detalle en memoria `rellenito-dominio-namecheap-whois`.
- **Admin "Incompletos" mejorado + DEPLOYADO** (commit `1103629` en `main`, en vivo): `getMissingFields` en `components/admin/ProductsPanel.tsx` ahora marca **foto** (image_url) y **categoría** faltantes, además de descripción y precios (USD/COP detal/mayor); se quitó "unidades". `tsc` + `next build` exit 0. (El conteo de incompletos subirá porque faltan muchas fotos — es lo esperado.)

---

## ⭐⭐⭐⭐ ESTADO 2026-06-25 (tarde) — Reparto solo-staff + tutoriales nuevos DEPLOYADO ✅

Commit `03a47e7` en `main`, **en vivo** (push hecho; elrellenito.com → 200). `tsc` + `next build` exit 0. Solo código del panel admin (sin tocar datos).

- **"Reparto" ya NO es visible para el admin** (`app/admin/dashboard/page.tsx`): nuevo flag `staffOnly` en `TabDef`; el filtro de pestañas oculta `staffOnly` cuando `role==='admin'`. El admin supervisa el reparto desde **"Rutas"** (solo monitoreo); el equipo conserva "Reparto" para iniciar/rastrear. Guard extra en el render: `tab==='reparto' && role!=='admin'`.
- **Tutoriales en las 3 pestañas que faltaban** (`components/Onboarding.tsx`): tours nuevos `adminReparto` (equipo), `adminMayoristas` y `adminRutas` (admin). Se disparan una vez al abrir cada pestaña desde el 2.º `useEffect` del dashboard (mismo patrón que `adminMetricas`/`adminCrm`). Anclas `data-tour` añadidas: `RepartoPanel` (`reparto-start`/`reparto-pending`), `WholesaleClientsPanel` (`mayoristas-stats`/`-search`/`-add`), `RoutesPanel` (`rutas-map`/`-live`/`-history`/`-drivers`). Texto del paso "Secciones" en `admin`/`adminStaff` corregido (el de equipo ahora dice "Pedidos, Productos y Reparto").
- **Para re-ver los tours:** se muestran una sola vez (LocalStorage `rl_tour_*_v2`); limpiar esas claves para volver a verlos.

---

## ⭐⭐⭐ ESTADO 2026-06-25 — Rastreo de reparto embebido + mapa GPS DEPLOYADO ✅

Commit `64bde48` en `main`, **en vivo**. `tsc` + `next build` exit 0. Solo código (sin tocar datos).

- **Rastreo DENTRO del panel** (arregla "se elimina la sección"): antes el panel navegaba a `/ruta` (página aparte) y al terminar dejaba al domiciliario fuera del dashboard. Ahora el rastreo se monta inline en el panel de Reparto vía el componente compartido **`RouteTracker.tsx`** (extraído de la lógica de la pantalla de ruta). `RepartoPanel` cambia `<a href>` por estado (`tracking`) → no sale de la app; al finalizar vuelve a la lista. La pantalla `/ruta` se conserva solo para el acceso directo por PIN (deep-link desde un pedido) y también usa `RouteTracker`.
- **Mapa GPS al destino** (#1): la vista de rastreo muestra un mapa en vivo (posición actual verde + destino rojo + línea punteada + "X al destino"). `RouteMap` ganó prop `follow` (sigue la posición y encuadra posición+destino).
- **Domiciliario recordado** (#4): se guarda en `localStorage` (`rl_route_driver`); la próxima vez aparece "Eres: {nombre}" con opción "Cambiar" — no vuelve a poner datos.
- **Segundo plano con app cerrada (#2) — LÍMITE DE WEB, NO HECHO:** en PWA el GPS se pausa al cerrar/segundo plano (iOS lo bloquea del todo). Se hizo lo factible (Wake Lock + reanudar al volver + aviso "mantén abierta"). El rastreo real con app cerrada exige **app nativa (Capacitor)** — proyecto aparte, pendiente si el cliente lo quiere.

---

## ⭐⭐ ESTADO 2026-06-24 (tarde) — Sabores con precio + reorg de rutas DEPLOYADO ✅

Commit `c1fc178` en `main`, **en vivo en elrellenito.com**. Migración `004` aplicada en prod + catálogo consolidado en Supabase. `tsc` + `next build` exit 0.

### Sabores (rediseño completo — el modelo viejo de "sabores globales sin precio" se reemplazó)
- **Cada sabor tiene su PROPIO precio** (detal y mayor). Columnas nuevas en `product_flavors`: `price_usd/price_cop/wholesale_price_usd/wholesale_price_cop` (NULL = usar precio del producto base). Migración `004_product_flavors_pricing.sql`.
- **Sabores por-producto** (no globales): el endpoint `PUT /api/admin/product-flavors` recibe `{product_id, flavors:[{name, price_usd, price_cop, wholesale_price_usd, wholesale_price_cop}]}`, crea una fila `flavors` por nombre + su `product_flavors` con precio, y borra los huérfanos. El trigger `sync_product_has_flavors` mantiene `products.has_flavors`.
- **Admin:** la gestión de sabores vive DENTRO del editor del producto (`ProductFlavorsEditor.tsx`, embebido en `ProductEditor`). **Se eliminó la pestaña global "Sabores" y `FlavorsPanel.tsx`.**
- **Cliente:** `ProductModal` es genérico — muestra precio por sabor, total en el botón, "Desde X" en cabecera; reporta cada sabor vía `onAdd(sabor+cantidad)`. Sirve al carrito detal **y** al mayor (`WholesalePage` pasa `wholesale:true` y usa el precio de mayor del sabor). `CartContext.addItem` usa el precio del sabor como precio de línea. Tarjetas (`ProductCard` + cards de `WholesalePage`): "Desde X" + "Elegir sabores" abre el modal.
- **Catálogo consolidado en vivo** (migración `consolidate_tequenos_pastelon_flavors`): Tequeños 14→6 tarjetas (Super 3 sab, Tradicional 2, Escolar 2, Doble 2, Normal 4, + Mini Combo sin sabores) y Pastelón 3→1 (Pizza/Arroz Carne/Arroz Pollo). Se borraron 9 productos hermanos (pedidos históricos guardan ítems como texto, sin FK → intactos). Se reutilizó el producto "…Queso/Pizza" como base (conserva id e imagen). Precios tomados de la BD EN VIVO (respetando ediciones del cliente: Doble Surtido mayor 8.40/19.500, Escolar ByQ mayor 6.20/14.500).

### Rutas (flujo coherente por rol)
- **Staff registra, admin monitorea.** Nueva pestaña **"Reparto"** (`RepartoPanel.tsx`, visible a staff y admin): inicia ruta libre (`/ruta`) o entrega de un pedido confirmado. El admin "Rutas" (`RoutesPanel`) quedó **solo monitoreo** (mapa + en vivo + historial) + roster de domiciliarios; se le quitó el botón de iniciar/rastrear ruta.
- **Sin tope de 2 domiciliarios:** se eliminó el `DRIVERS` hardcodeado de `lib/routes.ts`; el roster (ilimitado, tabla `drivers`) alimenta la pantalla del domiciliario.

### Pendiente / notas
- `site/src/lib/products.ts` (fallback estático) quedó con el catálogo VIEJO (16 productos sin consolidar). Es solo fallback si Supabase cae; los productos sin `has_flavors` se mostrarían normales (no rompen). Actualizarlo es opcional/cosmético.
- Revisión visual en navegador la hace el usuario en elrellenito.com (modal de sabores en detal y mayor, tarjetas "Desde", pestaña Reparto del equipo, Rutas solo-monitoreo del admin).
- Sabores de Empanadas/Pan de Perro NO se consolidaron (son tamaño, no sabor) — decisión confirmada con el usuario.

---

## ⭐ ESTADO 2026-06-24 — Plan de 8 requerimientos COMMITEADO + DEPLOYADO ✅

### Resumen
Se ejecutó el plan completo de `prompt.md` (Escritorio del usuario): auditoría + **8 requerimientos**. Todo verificado con `tsc --noEmit` (exit 0), `next build` (exit 0) y **smoke test runtime en verde** (todos los endpoints nuevos, con limpieza de datos de prueba). **COMMITEADO y DEPLOYADO el 2026-06-24:** commit `2b95ff5` en `main` (38 archivos, +3693/−340), push hecho → auto-deploy de Vercel **EN VIVO en elrellenito.com** (verificado: `/`=200, `/ruta`=200, `/api/admin/drivers`=401). Migraciones de Supabase ya estaban aplicadas en prod (proyecto `cbmkqumcsgieivffiody`). **Working tree limpio.**

### Hecho esta sesión (8 features)
1. **#8 Bebidas "Combínalo con"** — `components/Upsell.tsx`: sin tope de 6; orden de upsell por patrón de nombre (Coca-Cola→Zero→Postobón→Malta→Jugos→Merengadas→otras).
2. **#2 Home** — `components/Header.tsx` (prop nuevo `fullHeight`: hero 92svh + tagline "Pasapalos y Panadería Artesanal" + chevron de scroll) y `components/Home.tsx` (info+Footer con `whileInView`, respeta `prefers-reduced-motion`).
3. **#6 iOS install** — `components/InstallPrompt.tsx`: modal de 4 pasos (Compartir→deslizar→Agregar a inicio→Confirmar); oculto en navegadores in-app (Instagram/FB).
4. **#1 Imágenes** — `api/admin/upload/route.ts`: comprime con **sharp** a WebP (cap 1600px, q80, autorrotación EXIF); GIF intacto. `sharp` agregado a `package.json`. (`next/image` ya optimizaba al SERVIR; esto era la subida.)
5. **#4 Historial completo** — `api/admin/orders/route.ts` (params `range=all`, `q`, `limit`/`offset`) + `OrdersPanel.tsx` (Historial 30d/90d/**Todo** + buscador + "Cargar más" + fecha/hora `created_at`). Índices: `orders(created_at desc)`, `orders(customer_whatsapp)`, GIN trgm `customer_name`.
6. **#5 Claridad** — `OrdersPanel.tsx` (N° + fecha/hora + estado arriba, badges AL MAYOR/moneda) y `CrmPanel.tsx` (badge "TOP", última compra, rótulo "gastado").
7. **#7 Sabores dinámicos** — tablas `flavors` + `product_flavors` + `products.has_flavors` + **trigger** `sync_product_has_flavors`. APIs: `api/admin/flavors`(+`[id]`), `api/admin/product-flavors` (GET/PUT), público `api/products/[id]/flavors`. UI: `ProductModal.tsx` (steppers por sabor, opción `allowFlavors`), `CartContext.tsx` (línea por sabor, id `producto::sabor`, `quantity`), `ProductCard.tsx` ("Elegir sabores" → modal), `admin/FlavorsPanel.tsx` + pestaña "Sabores". **Solo flujo al detal** (mayor pendiente).
8. **#3 Rutas avanzadas** — tabla `drivers`; `delivery_routes` += `order_id/driver_id/dest_lat/dest_lng`. APIs `api/admin/drivers`(+`[id]`); `api/route/start` ligado a pedido/destino/domiciliario; GET en `api/admin/orders/[id]`. UI: `OrdersPanel` botón "Iniciar ruta de entrega" (`/ruta?order=ID`); `/ruta` (modo pedido: carga cliente+destino, marca `en_camino`, elige domiciliario registrado); `RoutesPanel` (gestión de domiciliarios + "Rastrear ruta libre" + destino en mapa); `RouteMap` (marcador de destino rojo).

### Base previa (sesión anterior, también sin commitear)
Fix de precio (umbral mayorista 9 productos 1→10; **ya vivo en DB**), cartera "Clientes al Mayor" (`wholesale_clients`, 43 importados, `WholesaleClientsPanel`, pestaña Mayoristas) y rutas base. Detalle en la memoria `rellenito-rutas-cartera-features`.

### Pestañas del panel admin ahora
Pedidos · Productos · **Sabores** · Métricas · Clientes · **Mayoristas** · **Rutas**  (todas salvo Pedidos/Productos son adminOnly). Admin PIN `150101`.

### PENDIENTE (próxima sesión)
1. ✅ **Smoke test runtime de los endpoints nuevos — HECHO 2026-06-24, todo verde.** Corrido contra el build de producción (`npm run start`, 3000) con login PIN 150101. Probados (con limpieza total, sin datos residuales): login+me (admin), flavors GET/POST/DELETE, product-flavors PUT + **trigger `has_flavors`** (pasa a True al asignar y vuelve a False al limpiar), `/api/products/[id]/flavors` público, drivers GET/POST/DELETE, orders `range=all` + `orders/[id]` (detalle), wholesale-clients (43), y ciclo de ruta `start`(con destino)→`ping`(distancia haversine OK ~248m)→`end`→`DELETE`. **Gotcha del entorno:** en `npm run start` NODE_ENV=production → la cookie `staff_session` va con flag `Secure` y NO viaja sobre http://localhost; para smoke por consola hay que capturar el token del `Set-Cookie` del login y mandarlo a mano como header `Cookie`. **Gotcha PowerShell:** `$pid` es variable de solo-lectura (PID del proceso) → no usarla como nombre de variable.
2. **Revisión visual en navegador**: Home, modal de sabores, instalación iOS, Historial/badges, pestañas Sabores y Rutas, `/ruta?order=ID`.
3. ✅ **Commit + deploy — HECHO 2026-06-24.** Commit `2b95ff5` en `main` (autor `rellenito.adm@gmail.com`), push hecho → Vercel deployó a **elrellenito.com** (verificado en vivo). Para la próxima entrega: mismo flujo, push a `main` = auto-deploy prod; el MCP de Vercel está en otro scope (no ve el proyecto) → confirmar deploy sondeando el sitio en vivo (p.ej. una ruta nueva que pase de 404 a 401/200).
4. **Datos del cliente a confirmar**: teléfono de **Zenaida** (dañado en el .md) y **Yanilka** (faltante) en la cartera; qué bebidas vende realmente (no hay Coca Zero ni Postobón en el catálogo; #8 las mapea por patrón con fallback).
5. **Diferido / opcional**: lote de optimización de imágenes ya subidas; "ruta sugerida" turn-by-turn (OpenRouteService/Mapbox free, $0 a este volumen); sabores en página Al Mayor; tracking en 2º plano real = app nativa (Capacitor). El plan completo (formato auditoría) está en el chat de esta sesión.

### Gotchas confirmados esta sesión
- `next build` necesita **red** para bajar fuentes de Google (Inter/Playfair); en sandbox falla → correr con red. `tsc --noEmit` NO la necesita y atrapa casi todo.
- **Bug recurrente:** NO usar `await` dentro del callback de `setState` (`setX(curr => [...curr, await res.json()])`) → extraer el `await` a una variable antes. (Rompió `tsc` 2 veces.)
- Leaflet: import dinámico dentro de `useEffect`; anotar con `typeof import('leaflet')` (no `['default']`).
- Migraciones aplicadas en prod esta sesión: `orders_history_indexes`, `create_flavors`, `sync_has_flavors_trigger`, `drivers_and_route_links`.

> **Aparte (pausado):** la automatización WhatsApp/n8n quedó en pausa a mitad (conector **WAHA** desplegado en el VPS Hostinger vía Administrador de Docker; faltaba enlazar el número por QR y reescribir los flujos n8n para WAHA). No es parte de este lote web. Ver memorias `rellenito-n8n-flujos-creados` y `rellenito-sin-whatsapp-agente-n8n`.

---

## ⭐ ESTADO 2026-06-18 — Ampliación Fase 1+2 + lote UI HECHOS (sin commitear) · 6 pendientes nuevos

### Hecho esta sesión (todo verificado con `next build` exit 0; NO verificado a fondo en navegador salvo el Home)
**Fase 1 — datos/lógica:**
- `products.limite_unidades_mayor` (int NOT NULL default 10) = umbral mayorista POR PRODUCTO. Helpers en `lib/rates.ts`: `wholesaleThreshold(p)`, `isWholesaleQty(qty, limit)`; threaded en `unitUsd/unitCop/cartTotals`, `CartItem`, `Cart.tsx`, `Checkout.tsx`. Editable en `admin/ProductEditor.tsx` ("Mínimo de unidades para precio al mayor") + whitelist en API.
- Categoría `PIZZERIA` + 6 pizzas; 6 combos de evento `combo-evento-1..6` (precio fijo). USD derivado de COP (~3500), editable en admin.

**Fase 2 — IA/UX:**
- 3 vistas en `app/page.tsx`: `home|detal|mayor` (default `home`). `Home.tsx` informativo: hero con 2 CTAs SÓLIDAS "Pedidos al Detal" / "Pedidos al Mayor" + descripción + Footer. SIN tarjetas, SIN video, SIN conteo de reseñas.
- **Acceso admin = 5 toques en el LOGO GRANDE del hero** (`Header.tsx`); el logo pequeño del `TopBar` ahora va a Inicio.
- Modal de producto `ProductModal.tsx` (detal + mayor con precio correcto; toggle de fritos).
- Recargo de fritos: columna `products.cobra_frito` (default Tequeños+Pasapalos; exentos `tequeno-mini-combo` y `cafetin-pastelitos`). `lib/fritos.ts` → `FRITO_SURCHARGE {usd:0.8, cop:2000}`. Toggle en modal + por línea en carrito; suma en totales/checkout; flag `fritos` en order items; toggle "Cobra servicio de fritos" en admin.
- Al Mayor (`WholesalePage.tsx`) con paridad: **buscador + selector de moneda + toggle lista/cuadrícula** (reusa `FilterRow`) + vista grid + estado vacío.
- Onboarding `Onboarding.tsx`: tours `home, catalog, mayor, cart, checkout, admin` (LocalStorage `rl_tour_{id}_v2`, una vez c/u). Con motion (spotlight resorte + anillo que late + tarjeta por paso). Triggers: `page.tsx` (home/catalog), `WholesalePage` (mayor), `Cart` (cart), `Checkout` (checkout), `admin/dashboard` (admin). Anclas `data-tour=...`.
- Gravix: headings de categoría a solo texto; placeholders sin foto = inicial del nombre; sin emoji al crear categoría.

**Migraciones Supabase YA APLICADAS** (proyecto `cbmkqumcsgieivffiody`): `limite_unidades_mayor`, `cobra_frito`, categoría PIZZERIA + 12 productos. `database.types.ts` regenerado a mano (incluye tabla `categories`).

### GIT — IMPORTANTE
- Commit `35dd713` (main) tiene Fase 1+2 **PERO con un bug de tipos `cobra_frito` que ROMPE `next build`**.
- El **working tree tiene el FIX + TODO el lote UI, sin commitear** → la nueva sesión debe **commitear el working tree** (incluye el fix y `HANDOFF.md`).
- Autor configurado: `rellenito.adm@gmail.com` (requerido para deploy Vercel Hobby — ver memoria). Repo `site/` = `github.com/rellenitoadm-sketch/el-rellenito`; push a `main` → auto-deploy Vercel (elrellenito.com). **NO se ha hecho push.**

### CÓMO CORRER / PREVIEW (clave en esta máquina)
- El **dev server (`next dev` Turbopack) es INESTABLE aquí**: se reinicia por umbral de memoria + disco D: lento → la pestaña del navegador queda en `chrome-error`. El preview MCP (`preview_start`) NO es fiable.
- **Usar BUILD DE PRODUCCIÓN para preview:** `& "C:\Program Files\nodejs\npm.cmd" run build` y luego `... run start` (en background) → **http://localhost:3000 estable** (next start, sin recompilaciones). Verificar con `node -e "fetch('http://localhost:3000/').then(r=>r.text()).then(...)"`.
- **`next build` es MÁS ESTRICTO que `tsc --noEmit`** (atrapó el bug `cobra_frito`). SIEMPRE validar con `next build`, no solo tsc.
- **Gotcha de tipos:** columnas NOT NULL de Supabase (`cobra_frito`, `limite_unidades_mayor`) NO tiparlas `| null` en el tipo `Product` (rompe el `.update(patch)` tipado de supabase-js en `next build`).
- Antes de tocar código: `site/AGENTS.md` advierte que este Next 16 tiene breaking changes (leer `node_modules/next/dist/docs/` si se tocan rutas/SSR).

### PENDIENTES NUEVOS (2026-06-18) — ✅ TODOS HECHOS (parte 2, sin commitear; `next build` exit 0)
Verificado con `tsc --noEmit` + `next build` (ambos exit 0) y smoke test del build de producción (Home/Admin → 200, ancla `home-menu` presente en el HTML). NO probado a fondo en navegador (tours son gated por localStorage `rl_tour_*_v2` + animaciones).
1. ✅ **Tours de carrito/checkout completos, detal Y mayor.** `Onboarding.tsx`: tour `cart` ampliado (incluye explicación de fritos), tour `checkout` (detal) ampliado a 6 pasos (entrega, ubicación, datos, pago, resumen, confirmar) con anclas nuevas en `Checkout.tsx` (`checkout-delivery/location/data/summary`). Nuevo tour `wcheckout` para el checkout mayorista inline con anclas `wco-summary/date/data/payment/confirm` en `WholesalePage.tsx`; se dispara al abrir el checkout (`checkoutOpen`).
2. ✅ **Menú hamburguesa en Home y Al Mayor.** `NavMenu` ahora acepta `onCategory`/`onInfo`/`variant`/`triggerTour`. `Header` tiene slot `topLeft` (Home mete el menú ahí, anclaje `home-menu`). `WholesalePage` lo monta en su cabecera (anclaje `wmayor-menu`). `page.tsx` resuelve navegación cruzada: `goToDetalCategory` (categoría → abre detal y hace scroll) y `goToInfoSection` (info del footer; desde mayor vuelve a home).
3. ✅ **CookieBanner + InstallPrompt persisten.** Causa: compartían `z-90` con el overlay del tour y no había coordinación. Fix: `Onboarding` expone `activeTour`; ambos banners se ocultan SOLO mientras hay un tour activo y reaparecen al terminar (no se descartan). Overlay del tour subido a `z-100`; banners a `z-88`. Ya estaban montados en todas las vistas (`page.tsx` fuera del switch de vista).
4. ✅ **Tours admin por sección + panel STAFF.** `Onboarding`: tours `admin` (overview admin, presenta 4 secciones + recorre Pedidos), `adminStaff` (overview equipo, solo Pedidos/Productos), `adminProductos`, `adminMetricas`, `adminCrm`. Anclas añadidas en los 4 paneles (`orders-*`, `products-*`, `metrics-*`, `crm-*`). El dashboard arranca `admin` o `adminStaff` según rol y dispara el tour de sección al abrir cada pestaña (métricas/crm nunca para staff: las pestañas están ocultas).
5. ✅ **Toggle de fritos mejorado + aclaración.** `ProductModal`: "Pídelo ya frito · Te lo entregamos recién frito, listo para comer" con icono `Flame`. `Cart`: "Pedirlo frito" con icono + `aria-label`/`title` que aclaran "listo para comer". El tour `cart` explica que fritos = recibirlo YA FRITO.
6. ⛔ **Mínimo de unidades al mayor — REVERTIDO a pedido del usuario (2026-06-19).** Se había hecho (qty inicial = umbral, no bajar de ahí, pista "Mínimo N und.") pero el usuario pidió quitar la obligación de pedir el mínimo al mayor. El carrito mayorista volvió a su comportamiento original (empieza en 1, baja libremente). El campo `limite_unidades_mayor` SIGUE existiendo con su uso original: a partir de cuántas unidades aplica el precio al mayor (no es compra mínima).

### AJUSTES 2026-06-19 (pedidos del usuario; sin commitear hasta build verde)
- **Botón permanente "Instalar app" en el menú hamburguesa.** Nuevo contexto `components/PwaInstall.tsx` (`PwaInstallProvider` en `layout.tsx`, hook `usePwaInstall`) que captura UNA vez `beforeinstallprompt` y registra el SW. `NavMenu` muestra fila "Instalar app" (salvo standalone): Android lanza el prompt; iOS/otros muestran instrucciones inline. `InstallPrompt` (el banner) refactorizado para consumir el mismo contexto (ya no registra el SW él).
- **Tutorial de Productos también para STAFF.** Antes el tour `adminProductos` se marcaba visto por el admin y el equipo ya no lo veía (misma clave localStorage). Nuevo tour `adminStaffProductos` (clave propia); el dashboard dispara según rol (`role==='admin' ? adminProductos : adminStaffProductos`).
- **Tutorial dentro del editor de producto (nuevo/editar).** Nuevo tour `productEditor` con anclas `pe-image/name/category/price/type/fritos/flags/save` en `ProductEditor.tsx`; se dispara al abrir el editor (una vez).

### ⭐ DIRECCIÓN ESTRATÉGICA 2026-06-19 — dejar WhatsApp, la app como único canal
**Decisión del usuario:** dejar de usar WhatsApp como medio para manejar pedidos. **La página/app pasa a ser el ÚNICO canal** de gestión de pedidos (registro, seguimiento, confirmación de envío, cambios, incidencias). La automatización que viene **se hará en n8n**: un **agente** que responda PQRS, FAQs, problemas en pedidos y cambios, y que **escale a un humano cuando sea necesario**.

- **Hecho ahora:** se quitaron del **tutorial** (tours en `Onboarding.tsx`) todas las menciones de "te contactaremos por WhatsApp"/coordinar por WhatsApp → ahora dicen que el seguimiento es "en la app"/"aquí mismo"; los campos pasan a "número de contacto"; en admin, "contacto del cliente" en vez de "WhatsApp del cliente".
- **PENDIENTE (migración fuera de WhatsApp, NO hecho aún — es trabajo futuro):** todavía quedan referencias a WhatsApp en la app real fuera del tutorial:
  - Pantallas de éxito: `Checkout.tsx` ("te contactaremos ... por WhatsApp") y `WholesalePage.tsx` ("Te contactaremos por WhatsApp").
  - Copys de envío "se confirma por WhatsApp" en `Checkout.tsx`.
  - Enlaces `wa.me` en `Header.tsx`, `NavMenu.tsx` (Contacto), `Footer.tsx`, y botones de contacto en `OrdersPanel.tsx`/`CrmPanel.tsx` (admin).
  - El formulario sigue pidiendo "WhatsApp" como campo de contacto.
  Reemplazar por seguimiento/avisos in-app (estado del pedido en la app, notificaciones push ya existentes vía `StaffAlerts`/`web-push`) + el agente n8n. Definir con el usuario el flujo in-app antes de tocar esto.
- **Agente n8n (futuro):** responder PQRS/FAQs/incidencias/cambios de pedido y escalar a humano. Se conecta a los datos de pedidos (Supabase) y a la app como canal. Aún por diseñar.

### Issue conocido (de la revisión de código)
- Los **items del pedido NO incluyen el recargo de fritos en su `price_usd`/`price_cop` por línea** (los TOTALES sí). Si el admin/WhatsApp reconstruye desde líneas, no cuadra. Fix: meter el recargo en el precio de línea o añadir campo `frito_*`. Pendiente.

### Pendientes de datos del cliente
- USD exactos de pizzas/combos · precio de cada opción del Combo 2 · (pastelitos exento está a 7.000, no 8.000) · valor USD del recargo de fritos (hoy 0.8).

---

> Fecha: 2026-06-14 · Estado: feature **"bloqueo por moneda" SIN commitear** (typecheck verde, verificado en vivo). Build base: commit `221b72e`.

Lee esto primero para no re-explorar. Para el detalle histórico (PWA, alertas admin, a11y) ver `git show 221b72e`.

---

## 0. Rutas + cómo correr (Windows)
- **Código real:** `D:\Claude\claude-webkit\site` — Next.js **16.2.6** (Turbopack) + Supabase + Tailwind v4 + framer-motion. Mobile-first (`.app-shell` max 480px). `site/` es su **propio repo git** (local, sin remoto), ignorado por el repo padre.
- **Catálogo REAL:** `site/src/lib/products.ts` → **99 productos**, 9 categorías (Tequeños, Pasapalos, Masas, Cafetín, Panadería, Salsas, Bebidas, Postres, Combos). ⚠️ `site-src-prep/` es una carpeta vieja de 86 productos — **ignorar/no usar**.
- **Correr:** preview MCP `preview_start` name **`rellenito`** (puerto 3000). Ya existe `.claude/launch.json`. Next compila en el 1er request (~10-20s) → poll a `http://localhost:3000` antes de screenshot.
- **Windows gotchas:** ExecutionPolicy bloquea `.ps1` → llamar binarios directo (`& "C:\Program Files\nodejs\npm.cmd"`, `npx.cmd`, `node.exe`). **El tool Bash no devuelve output en este entorno → usar PowerShell.** Grep/ripgrep se cuelga con el dev server corriendo → usar Read directo.
- **Build:** `npm.cmd run build`. **Typecheck:** `.\node_modules\.bin\tsc.cmd --noEmit -p tsconfig.json` (desde `site/`, con Push-Location).
- **Admin:** PIN `150101`. Entrar: **5 taps en el logo del TopBar** → pinpad. O `POST /api/admin/login {pin:"150101"}` → `/admin/dashboard`.

---

## 1. EN CURSO (sin commitear) — Bloqueo por moneda
**Regla:** un producto sin precio nativo en la moneda activa queda **bloqueado, NO se convierte**. COP necesita `price_cop`; USD y Bs dependen de `price_usd` (Bs se deriva del USD). Hoy solo afecta a los **6 postres** (solo USD) → bloqueados en COP.

- **Helper (fuente única):** `site/src/lib/rates.ts` → `isPricedIn(p, currency)`, `cartTotals(items, currency, rates)`, `CURRENCY_NAME`.
- **Archivos tocados (6):** `lib/rates.ts`, `components/ProductCard.tsx`, `Cart.tsx`, `CartButton.tsx`, `Upsell.tsx`, `WholesalePage.tsx`.
- **UX:** tarjeta bloqueada = candado + "No disponible en {moneda}" + sin botón Agregar. Carrito = ítem marcado, excluido del total, checkout deshabilitado + banner "Quitar no disponibles". Igual en mayorista.
- **Verificado:** `tsc` verde. En vivo (preview MCP eval): en COP los 6 postres bloqueados; en USD aparecen con su precio real. Carrito/mayorista por lógica (mismo helper) — el dropdown de moneda no se deja manejar bien en preview headless.
- **Detalle menor:** el atenuado `opacity:0.55` lo pisa la animación de framer (cosmético; el bloqueo se comunica con candado+label+botón). Si se quiere atenuar de verdad, pasar opacity por el `animate` de framer.
- **Decisión del usuario:** NO tocar precios. Solo bloquear monedas. Productos con mayor=detal o solo-COP: dejarlos.

**Pendiente inmediato:** preguntar al usuario si commitea estos 6 archivos.

---

## 1b. EN CURSO (sin commitear) — Fixes panel admin + tasas (14-jun-2026)
Pedidos del usuario, todos verificados (`tsc` verde + preview MCP en vivo):
1. **Dirección manual al mayor** (`WholesalePage.tsx`): el checkout mayorista solo tenía GPS. Ahora hay campo de texto "Dirección de entrega" siempre visible; el GPS quedó opcional debajo. `delivery_type='delivery'` si hay dirección escrita o GPS.
2. **Tasa BCV/COP siempre visible + recarga manual** (`admin/ProductsPanel.tsx`): barra fija arriba del buscador con `1 USD = Bs X · COP Y` + hora + botón recargar. El botón llama `/api/rates?refresh=1`.
3. **Fuentes de tasa CORREGIDAS** (`lib/rates.ts`, `api/rates/route.ts`): el BCV salía mal (582 vs oficial 587). **`ve.dolarapi.com/v1/dolares/oficial` campo `promedio` = BCV oficial EXACTO** → ahora va de PRIMERA fuente (pydolarve quedó de respaldo, iba atrasado/caído). COP ya no está hardcodeado a 4200 → se consulta en vivo (`open.er-api.com` → `rates.COP`, fallback `currency-api`); hoy ~3503. Nuevo `fetchCopRate()`; `getExchangeRates()` trae ambos en paralelo. `/api/rates?refresh=1` ignora el caché del día. Fallbacks internos: Bs 587.41, COP 3500. **COP solo es informativo** (no afecta precios de productos: los sin `price_cop` quedan bloqueados en COP, no se convierten).
4. **Bug label COP en editor** (`admin/ProductEditor.tsx`): el "COP" pisaba el input → padding-left 2.75rem→3.25rem + `pointer-events-none z-10` en el span (detal y mayor).
5. **Cuadrícula por defecto** (`page.tsx`): `viewMode` inicial `'list'`→`'grid'`.
6. **Categoría "Incompletos"** (`admin/ProductsPanel.tsx`): chip amarillo `⚠️ Incompletos (N)` que filtra productos a los que les falta unidades/descripción/precio USD-COP detal-mayor (helper `getMissingFields`). NO mueve el producto de su categoría real; muestra etiquetas "Sin {campo}". Hoy 6 incompletos.

**Pendiente inmediato:** decidir commit de TODO lo de §1 + §1b (mismo repo `site/`).

---

## 1c. DEPLOY + NOTIFICACIONES (commiteado, 15-jun-2026)
**Repo:** `https://github.com/rellenitoadm-sketch/el-rellenito` (privado). `site/` es ese repo. Push a `main` → auto-deploy en Vercel (proyecto `el-rellenito`, dominio **elrellenito.com** vía Namecheap: A `@`→216.198.79.1, CNAME `www`→cname.vercel-dns-0.com). ⚠️ El MCP de Vercel está en otra cuenta/scope (no ve el proyecto).

**Notificaciones push (nuevo):** `web-push` + VAPID. Tabla Supabase `push_subscriptions` (RLS, solo service_role). Flujo:
- `lib/push.ts` (envío), `api/admin/push` (suscribir/desuscribir), `POST /api/orders` envía push con conteo de pendientes.
- `public/sw.js` → handlers `push`/`notificationclick` + `setAppBadge`.
- `components/StaffAlerts.tsx` (montado en `layout.tsx`): provider global; solo se activa si `/api/admin/me` OK; suena el "ding" en cualquier pantalla (incl. catálogo), pinta badge, suscribe push. `OrdersPanel` delega en él (su campana dispara `rl-enable-alerts`/`rl-disable-alerts`; estado en localStorage `rl_admin_alerts`).
- ⚠️ **Vercel necesita 3 env vars** para que el push funcione en prod: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (están en `.env.local`). La PUBLIC es build-time → tras agregarlas hay que **Redeploy**.

**Otros fixes (mismo commit):** imagen footer (`/logo.png` 404 → `/logo-circle.png`); iconos PWA regenerados al 80% (`scripts/gen-icons.mjs` con sharp); 5 taps en logo no re-piden PIN si hay sesión (`StaffUnlock` verifica `/api/admin/me`).

## 2. Pendientes
- [ ] **Fotos de los 99 productos** → se suben por el **panel admin** (bucket Supabase `product-images`, vía `/api/admin/upload`). NO nombrar archivos por id. Excel guía ya generado: `D:\Claude\claude-webkit\El-Rellenito-productos-fotos.xlsx` (99 productos, best-sellers marcados, columna "¿Foto lista?").
- [ ] **Emojis → iconos SVG** en headings de categoría (`categoryEmoji` en `products.ts`; usado en ProductList, WholesalePage, ProductsPanel, MetricsPanel). Elegir set Lucide para las 9 categorías. Único ítem de auditoría a11y sin hacer.
- [ ] **MemPalace** / **claude-mem** (instalación bloqueada para el agente, requiere acción del usuario).

---

## 3. Análisis de precios (HECHO — no re-derivar)
El usuario pidió analizar precios; se encontraron estas incoherencias (decidió **no** corregirlas por ahora, solo el bloqueo por moneda):
- `combo-torta-1kg` 15.00 USD < `torta-1kg` 17.19 USD (combo más barato en USD, pero más caro en COP 57k vs 40k) → typo probable.
- `biscocho-1kg` 6.81 USD ≈ `biscocho-medio-kg` 6.45 USD (el kilo casi igual al medio) → typo probable.
- 14 productos con descuento al mayor en una moneda y no en la otra.
- Dos "tasas" COP/USD implícitas: ~2.300 (general) vs ~3.600 (Cafetín + algunas bebidas).
- 6 postres sin `price_cop` (intencional → quedan bloqueados en COP, ver §1).
- Scripts reusables: `site-src-prep/analiza_precios.py` y `export_productos.py` (parsean `products.ts`; requieren `openpyxl`).

---

## 4. Datos clave del sistema
- Productos cargan de `/api/products` (Supabase) con **fallback estático** `products.ts` (`ProductsContext`). Edits del admin se reflejan vía API.
- Monedas: COP (default), USD, Bs. `CurrencyContext` + `rates.ts`. Tasa BCV en vivo vía `/api/rates` (BCV=`ve.dolarapi.com/oficial`.promedio; COP=`open.er-api.com`.rates.COP; cron `api/cron/refresh-rate`); fallback interno Bs 587.41, COP 3500. Ver §1b.
- Trigger mayorista: cantidad ≥ 10 del mismo producto conmuta a `wholesale_*`.

---

## 5. Cómo retomar
1. `preview_start` name `rellenito` → poll `http://localhost:3000`.
2. Antes de cerrar cualquier cambio UI: `tsc --noEmit` verde + verificar por preview MCP (eval/screenshot).
3. Decidir con el usuario el commit de la feature de moneda (§1).
