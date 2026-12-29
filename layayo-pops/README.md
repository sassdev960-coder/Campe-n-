# LaYayo Pops Industries · Mostrador digital

Aplicación web (frontend estático, sin dependencias ni paso de compilación) para gestionar **proformas, pedidos, ventas, inventario, clientes, finanzas, reportes, usuarios y auditoría** de LaYayo Pops Industries. Se conecta al backend en Supabase mediante las RPC `layayo_estado` y `layayo_operacion` a través de `conexion.js`.

**Sitio publicado:** https://apppasteleriavzla.github.io/layayo-pops/

> El acceso es privado: se entra con una cuenta creada en Supabase Auth y vinculada a un perfil de LaYayo. La aplicación no permite registrar cuentas ni recuperar contraseñas.

## Contenido del repositorio

| Archivo | Rol |
|---|---|
| `index.html` | Única página de la aplicación (login + SPA). |
| `app.css` | Estilos completos: login, shell, componentes, responsive, impresión y accesibilidad. |
| `app.js` | Lógica de la SPA (estado en memoria, rutas hash, formularios, diálogos, impresión, WhatsApp). |
| `conexion.js` | Adaptador `LayayoAPI` (login, logout, `state()`, `operation(uuid, action, payload)`). |
| `favicon.svg` | Isotipo de la marca. |
| `assets/fonts/*.woff2` | Fuentes locales **Bricolage Grotesque** e **Instrument Sans** (sin CDN). |
| `verificar-conexion.html` | Pantalla de diagnóstico de conexión (solo lectura). |

Los archivos SQL del backend, instaladores y documentación interna **no** forman parte de este repositorio público; el backend ya está instalado y verificado en Supabase.

## Identidad visual

Dirección **“etiqueta de fábrica / mostrador de pops”**: tinta oscura, papel claro y los cuatro colores de marca (fresa `#ef3b5b`, mango `#f6a81c`, menta `#0f9f78`, uva `#6347e5`). Tipografías locales Bricolage Grotesque (títulos y cifras) e Instrument Sans (texto).

## Publicar cambios

El sitio se sirve con **GitHub Pages** desde la rama `main` (raíz del repositorio). Para actualizar la versión publicada basta subir cambios de `index.html`, `app.css`, `app.js`, `conexion.js`, `favicon.svg` o `assets/`:

```powershell
git add .
git commit -m "Describe el cambio"
git push origin main
```

GitHub Pages vuelve a publicar automáticamente en `https://apppasteleriavzla.github.io/layayo-pops/`.

Para probar en local:

```powershell
python -m http.server 5500
# luego abre http://localhost:5500/index.html
```

No abras `index.html` con `file://`: el navegador bloquea las llamadas a Supabase y las fuentes locales.

## Acceso y sesión

- Se inicia sesión con **correo y contraseña** de una cuenta de Supabase Auth vinculada a un perfil de LaYayo.
- La aplicación **no registra usuarios, no recupera ni cambia contraseñas y no crea cuentas**; eso se gestiona en Supabase Auth.
- **La sesión vive solo en memoria**: al recargar, cerrar la pestaña o cerrar sesión hay que volver a ingresar. No se guarda nada en `localStorage` ni `sessionStorage`.

## Secciones y rutas (SPA por hash)

| Ruta | Sección | Qué incluye | Quién la ve |
|---|---|---|---|
| `#/inicio` | Inicio | Saludo, ventas de hoy, últimos 7 días, KPIs (utilidad del mes, por cobrar, stock bajo, valor de inventario), accesos rápidos, últimos documentos, stock bajo y pendientes por cerrar. | Todos |
| `#/proformas` | Proformas | Listado con búsqueda y filtros por estado; nueva proforma con selector de productos (búsqueda, ± cantidad, stock disponible), cliente (incluido alta rápida), notas; detalle con Imprimir, WhatsApp, Anular, Convertir en pedido y Confirmar venta. | `quotes` o admin |
| `#/pedidos` | Pedidos | Igual que proformas; el detalle permite Confirmar venta y anular. Los pedidos no reservan stock. | `orders` o admin |
| `#/ventas` | Ventas | Listado con filtros (confirmadas, crédito con saldo, anuladas) y totales; nueva venta directa (Efectivo / Transferencia / Crédito) con aviso de sobrestock antes de guardar; detalle con costo/ganancia (según permisos), abonos, Registrar abono y Anular venta. | `sales`, `allSales`, `reports`, `finance`, `cancelSales`, `profit` o admin |
| `#/inventario` | Inventario | Catálogo (precio, costo, stock, estado, editar), pestaña de movimientos (kardex) con filtros, Registrar compra (costo promedio ponderado con vista previa), Ajustar stock con motivo obligatorio y creación/edición de productos. | `products`, `stock`, `purchases`, `adjust`, `editProducts` o admin |
| `#/clientes` | Clientes | Búsqueda por nombre, NIT o teléfono; alta y edición; enlace directo a WhatsApp; el cliente general está protegido. | `customers`, `quotes`, `orders`, `sales`, `finance` o admin |
| `#/finanzas` | Finanzas | KPIs (utilidad/utilidad del mes, cobrado acumulado, por cobrar, gastos del mes), cuentas por cobrar con abonos, abonos recientes, gastos del negocio y registro de gastos. | `finance` o admin |
| `#/reportes` | Reportes | Periodos de 7 / 30 / 90 días o todo: KPIs, tendencia de ventas, productos más vendidos, métodos de pago, ranking de vendedores y gastos por categoría (algunos paneles dependen de permisos). | `reports`, `finance`, `profit`, `allSales`, `cancelSales`, `sales` o admin |
| `#/usuarios` | Usuarios | Tarjetas de perfiles. Edición de permisos (16 permisos agrupados) y estado activo solo para vendedores vinculados; los administradores se muestran en solo lectura. No crea cuentas ni toca contraseñas. | Solo admin |
| `#/auditoria` | Auditoría | Registro de acciones con búsqueda y contador. | `audit` o admin |

- Cualquier hash desconocido redirige a `#/inicio`.
- Si un perfil entra a una ruta no permitida se muestra la pantalla **“Acceso restringido”**.
- La barra lateral muestra badges de proformas/pedidos pendientes y de stock bajo.

## Permisos y filtrado por el servidor

`can(perm)` devuelve verdadero si el perfil es `admin` o si `perm` está en `me.permissions`. Además del menú, se ocultan botones, columnas, tarjetas y acciones que el perfil no puede usar. Los **16 permisos válidos** son:

| Grupo | Permisos |
|---|---|
| Ventas | `products` (ver catálogo), `stock` (ver stock y movimientos), `quotes` (proformas), `orders` (pedidos), `sales` (registrar ventas), `allSales` (ventas de todo el equipo), `cancelSales` (anular ventas) |
| Catálogo y clientes | `customers`, `editProducts`, `purchases` (registrar compras), `adjust` (ajustar inventario) |
| Finanzas y control | `cost` (ver costos), `profit` (ver ganancias), `finance` (caja, gastos y abonos), `reports` (reportes), `audit` (auditoría) |

- **El servidor filtra los datos y los campos.** Si `cost`, `profit`, `stock`, `expenses`, `payments`, `purchases`, `movements` o `audit` no vienen en la respuesta, la interfaz simplemente no muestra esa información; nunca asume 0 ni inventa valores.
- Un vendedor sin `allSales` solo recibe sus propios documentos, ventas, movimientos, compras y auditoría.
- `profit` puede revelar el costo si se conoce el precio de venta: para ocultar costos y ganancias hay que desactivar **ambos** permisos.
- Editar productos con stock: presentación y costo quedan bloqueados en el formulario (el servidor también lo valida); el costo con stock se actualiza con una compra. Un producto nuevo exige `editProducts` y `cost`.
- Si un producto no expone `cost`, el campo no se envía al guardar.

## Acciones RPC utilizadas

Todas las escrituras pasan por `api.operation(uuid, action, payload)`. Los importes viajan como texto decimal con punto (p. ej. `"30.00"`); el servidor los convierte a centavos.

| Acción | Payload | Dónde se usa |
|---|---|---|
| `makeQuote` | `{customerId, lines:[{productId, qty}], notes}` | Nueva proforma |
| `makeOrder` | `{customerId, lines:[{productId, qty}], notes}` | Nuevo pedido |
| `convertOrder` | `{sourceId}` | Convertir proforma pendiente en pedido |
| `sale` | `{customerId, lines:[{productId, qty}], method, notes}` o `{sourceId, method, notes}` | Venta directa o desde proforma/pedido (`Efectivo` / `Transferencia` / `Crédito`) |
| `cancelSale` | `{id}` | Anular venta sin abonos (restaura stock y recalcula costo promedio) |
| `cancelDoc` | `{id}` | Anular proforma o pedido pendiente |
| `purchase` | `{productId, qty, cost:"30.00", supplier}` | Registrar compra |
| `adjust` | `{productId, stock, reason}` | Ajustar stock con motivo |
| `saveProduct` | `{id?, sku, name, category, units, price, cost, minStock, active}` | Crear / editar producto |
| `saveCustomer` | `{id?, name, phone, nit, address}` | Crear / editar cliente |
| `expense` | `{description, amount:"20.00", category}` | Registrar gasto |
| `collect` | `{saleId, amount:"20.00"}` | Registrar abono a venta a crédito |
| `saveUser` | `{id, name, permissions, active}` | Editar permisos/estado de un vendedor (solo admin) |

- Tras cada escritura exitosa se refresca el estado completo con `layayo_estado` antes de cerrar el diálogo y mostrar el resultado, y se vuelve a dibujar la vista.
- Las validaciones del formulario (campos obligatorios, importes, cantidades, motivo de ajuste, saldo máximo de un abono, stock insuficiente antes de vender) dan feedback inmediato, pero **la verdad la decide el servidor**; sus errores se muestran en el formulario o en un toast.
- Anular una venta con abonos es rechazado por el servidor (`Venta con abonos: requiere conciliación previa.`); la app lo avisa antes y muestra el error.

## Idempotencia y sincronización

- **Idempotencia por formulario**: cada diálogo de escritura genera un UUID de solicitud y guarda `{requestId, action, payload serializado}`. Si se vuelve a pulsar Guardar con los mismos datos (por ejemplo tras un corte de red), se reutiliza el **mismo UUID** y el servidor devuelve el resultado ya confirmado sin duplicar la operación. Si los datos cambian, se genera un UUID nuevo. Tras una respuesta exitosa se olvida.
- Mientras una operación está en curso, los botones de guardado se bloquean (`is-busy`) y las escrituras se serializan con `exclusive`.
- **Auto-refresh**: cada 45 s se consulta `layayo_estado` en segundo plano. Se omite si la pestaña está oculta, hay una operación en curso, hay un diálogo abierto o el foco está en un campo de la vista. Al volver a la pestaña, si los datos tienen más de 2 minutos, se refrescan.
- La barra superior muestra el estado de sincronización y un botón de refresco manual.

## Impresión y WhatsApp

- **Imprimir** (proformas, pedidos y ventas): se construye una hoja independiente en `#print-root` (`.print-sheet`) con marca, tipo y número, estado, cliente, vendedor, fecha, líneas, totales, notas y pie (“Documento interno de control; no constituye factura fiscal”). `@media print` oculta el resto de la aplicación y llama a `window.print()`; desde el navegador se puede guardar como PDF.
- **WhatsApp**: abre `https://wa.me/<número>?text=<mensaje>` con el resumen del documento. Si el teléfono tiene 8 dígitos se antepone `591`; si el cliente no tiene teléfono se abre `wa.me` sin destinatario para elegir el contacto.

## Diseño responsive y accesibilidad

- **Login** en dos paneles (póster oscuro + formulario claro); en móvil se oculta el póster y aparece la marca compacta.
- **Shell**: barra lateral oscura fija de 264 px con borde de cuatro colores en escritorio; en pantallas ≤ 1080 px se convierte en un drawer con scrim, botón de menú, cierre al navegar, tocar fuera o pulsar Escape. La barra superior es sticky.
- Puntos de quiebre principales: 1240 px (rejillas del inicio y KPIs), 1080 px (drawer), 960 px (rejillas de una columna), 820/620 px (tablas con etiquetas, formularios y modales a una columna).
- Diálogos nativos `<dialog>`, foco inicial y devolución de foco, `aria-*`, `skip-link`, `:focus-visible`, `prefers-reduced-motion`, toasts con `role="status"`.
- En móvil las tablas anchas se desplazan dentro de su contenedor sin desbordar la página y los modales ocupan el ancho del viewport.

## Seguridad y límites conocidos

- En `conexion.js` solo hay **URL + clave anon pública**; la autorización real la hace el JWT del usuario y el servidor (Row Level Security + RPC). **Nunca** se usa `service_role`, PAT ni contraseñas en el frontend.
- No hay datos ficticios locales, ni modo offline, ni fallback a almacenamiento local. Si Supabase no responde, se muestra el error y se conserva en memoria lo último cargado.
- No hay facturación fiscal, vencimientos/lotes, venta unitaria, proveedores como catálogo, multi-sucursal ni contabilidad fiscal.
- El estado completo se descarga en cada sincronización (adecuado para un negocio pequeño; sin paginación del lado del servidor).
- La venta concurrente del último paquete la resuelve el servidor (bloqueo de escritura): una sesión confirma y la otra recibe “Stock insuficiente”.

## Pruebas realizadas (QA)

QA automatizado con **Chrome headless + CDP** sobre una copia temporal de la página con un mock fiel al contrato del backend (sin tocar datos de producción). Resultado de la última ejecución: **39 pasos OK, 0 fallos, 0 excepciones JavaScript y 0 errores de consola**, cubriendo login, las 10 rutas, documentos (proforma → pedido → venta → abonos → anulación), inventario (compra, ajuste, productos), clientes, finanzas, usuarios, auditoría, vistas y permisos del vendedor, y móvil (390×844) sin desbordes.

Pruebas reales recomendadas con las cuentas reales:

1. Entrar con el administrador y el vendedor.
2. **Doble venta del último paquete**: abrir dos sesiones, poner el mismo producto con stock 1 en ambas y confirmar a la vez; una debe confirmar y la otra recibir “Stock insuficiente”.
3. **Corte de red durante una venta**: desconectar, pulsar guardar, reconectar y reintentar; no debe duplicarse la venta (mismo UUID).
4. Revisar con el vendedor que no aparezcan costos ni ganancias en inicio, ventas, inventario, reportes ni detalles.

## Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| “No se pudo conectar con el servidor…” | Sin internet, proyecto Supabase pausado o `conexion.js` con URL/clave incorrecta | Revisa tu conexión y abre `verificar-conexion.html`; valida URL y anon key en `conexion.js`. |
| “Esta cuenta no tiene un perfil activo en LaYayo” | Usuario de Auth sin perfil o perfil inactivo | Pide al administrador que lo vincule o reactive el perfil. |
| “Correo o contraseña incorrectos” | Credenciales erróneas | Verifica los datos; la app no recupera contraseñas. Cámbiala en Supabase Auth. |
| Al recargar se pierde la sesión | Comportamiento intencional | Vuelve a iniciar sesión. |
| Se ve “básico” o sin fuentes | Se abrió con `file://` o falta `assets/` | Sirve por HTTP/HTTPS y conserva la carpeta `assets/fonts`. |
| No se abre la impresión o WhatsApp | Ventanas emergentes bloqueadas | Permite ventanas emergentes para el sitio. |
| “Identificador de solicitud reutilizado con otros datos” | Se cambió el formulario tras un intento fallido | Cierra el diálogo y vuelve a abrir la operación. |
| “Stock insuficiente: …” | Otra sesión vendió antes o el stock cambió | Refresca (o espera el auto-refresh) y ajusta cantidades. |
| “Venta con abonos: requiere conciliación previa” | La venta tiene abonos registrados | No se puede anular desde la app; requiere conciliación previa. |
| “No tienes permiso para esta operación” | Perfil sin el permiso requerido | Pide al administrador que ajuste tus permisos en Usuarios. |
