'use client';

import { createContext, useContext, useState, useCallback, useEffect, useRef, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, HelpCircle } from 'lucide-react';

/**
 * Onboarding interactivo guiado por pasos. Oscurece la pantalla y resalta
 * (spotlight) secuencialmente cada parte explicada mediante un recorte hecho con
 * box-shadow sobre el rect del elemento (se mide en runtime). El spotlight se
 * mueve con animación de resorte y late suavemente; la tarjeta entra/sale con
 * transición por paso.
 *
 * Tutoriales del cliente (inicio, catálogo, al mayor, carrito y pago): ya NO se
 * abren solos (la gente se quejaba). Cada pantalla registra su tutorial con
 * `useHelpContext` y el botón flotante «¿Necesitas ayuda con tu pedido?» abre el
 * de la pantalla que esté al frente. Los del panel del equipo siguen saliendo
 * solos la primera vez (LocalStorage) con `maybeStart`.
 */
interface Step {
  /** Valor del atributo data-tour del elemento a resaltar. */
  target: string;
  title: string;
  body: string;
}

// Pasos de Pedidos compartidos por el tour de admin y el de equipo (idénticos).
const ORDERS_FILTER_STEPS: Step[] = [
  { target: 'orders-views', title: 'Pedidos: filtros', body: 'Filtra entre pedidos de hoy, al mayor o el historial de 30 días.' },
  { target: 'orders-alerts', title: 'Alertas de pedidos', body: 'Actívalas para oír un sonido y recibir notificación en el celular cuando entre un pedido nuevo.' },
  { target: 'orders-kpis', title: 'Resumen del día', body: 'Cuántos pedidos hay, cuántos están por verificar y el total facturado.' },
];

const STEPS: Record<TourId, Step[]> = {
  home: [
    { target: 'home-detal', title: 'Compra Al Detal', body: 'Pide por unidad para tu casa: tequeños, pan, postres y más.' },
    { target: 'home-mayor', title: 'Pedidos Al Mayor', body: 'Para eventos y volumen, con precios especiales y combos.' },
    { target: 'home-menu', title: 'Menú', body: 'Aquí abres el menú: inicio, categorías, pedidos al mayor, contacto e información.' },
    { target: 'home-intro', title: 'Quiénes somos', body: 'Recetas propias hechas en La Concordia. Desliza para ver horarios y contacto.' },
  ],
  catalog: [
    { target: 'mayor', title: 'Al Detal y Al Mayor', body: 'Cambia entre compra por unidad y pedidos al mayor cuando quieras.' },
    { target: 'categories', title: 'Categorías', body: 'Salta directo a tequeños, pasapalos, panadería y más.' },
    { target: 'currency', title: 'Moneda', body: 'Ve los precios en pesos, dólares o bolívares.' },
    { target: 'view', title: 'Lista o cuadrícula', body: 'Cambia cómo se ven los productos.' },
    { target: 'menu', title: 'Menú', body: 'Inicio, categorías, contacto e información.' },
    { target: 'info', title: 'El Rellenito', body: 'Horario y estado del negocio siempre a la vista.' },
  ],
  mayor: [
    { target: 'wmayor-categories', title: 'Categorías al mayor', body: 'Navega las categorías disponibles para pedidos por volumen.' },
    { target: 'search', title: 'Buscador', body: 'Encuentra rápido cualquier producto por su nombre.' },
    { target: 'currency', title: 'Moneda', body: 'Mismos precios en pesos, dólares o bolívares.' },
    { target: 'view', title: 'Lista o cuadrícula', body: 'Elige cómo prefieres ver los productos.' },
    { target: 'wmayor-menu', title: 'Menú', body: 'Abre el menú para ir a inicio, categorías, contacto o información.' },
    { target: 'wmayor-back', title: 'Volver', body: 'Regresa al inicio cuando quieras desde aquí.' },
  ],
  cart: [
    { target: 'cart-items', title: 'Tus productos', body: 'Revisa lo que llevas. Usa los botones – y + para ajustar la cantidad o la papelera para quitar un producto.' },
    { target: 'cart-items', title: 'Servicio de fritos', body: 'En los productos que lo permiten verás el interruptor “Fritos”: actívalo para recibirlos YA FRITOS, listos para comer. Suma un pequeño recargo por bandeja.' },
    { target: 'cart-currency', title: 'Cambia la moneda', body: 'Antes de pagar, elige en qué moneda quieres ver los precios: pesos, dólares o bolívares. El carrito y el subtotal se actualizan al instante.' },
    { target: 'cart-subtotal', title: 'Subtotal', body: 'El total de tu pedido en la moneda elegida. El envío se calcula aparte al finalizar.' },
    { target: 'cart-checkout', title: 'Finalizar', body: 'Continúa para elegir entrega, datos, cómo pagar y confirmar.' },
  ],
  checkout: [
    { target: 'checkout-currency', title: 'Moneda al pagar', body: 'También puedes cambiarla aquí mismo antes de confirmar, por si aún no decides en cuál pagar.' },
    { target: 'checkout-delivery', title: 'Cómo lo recibes', body: 'Elige entre entrega a domicilio o retiro en la tienda.' },
    { target: 'checkout-location', title: '¿Dónde te lo llevamos?', body: 'Comparte tu ubicación por GPS o escribe tu dirección. El costo del envío se confirma en la app antes de la entrega.' },
    { target: 'checkout-data', title: 'Tus datos', body: 'Tu nombre y número de contacto para identificar tu pedido y la entrega.' },
    { target: 'checkout-payment', title: 'Método de pago', body: 'Elige pago móvil, transferencia, efectivo u otra opción y verás los datos para pagar.' },
    { target: 'checkout-summary', title: 'Resumen', body: 'Revisa los productos, el subtotal y el total antes de confirmar.' },
    { target: 'checkout-confirm', title: 'Confirmar pedido', body: 'Confirma. Tu pedido queda registrado y le das seguimiento aquí mismo, en la app.' },
  ],
  wcheckout: [
    { target: 'wco-summary', title: 'Tu pedido al mayor', body: 'Revisa los productos y ajusta las cantidades antes de continuar.' },
    { target: 'wco-date', title: 'Agenda la entrega', body: 'Elige la fecha y hora. Los pedidos al mayor se agendan con mínimo 24 horas de anticipación.' },
    { target: 'wco-data', title: 'Tus datos y dirección', body: 'Tu nombre, número de contacto y la dirección de entrega. Puedes precisar la ubicación con GPS (opcional).' },
    { target: 'wco-payment', title: 'Anticipo y pago', body: 'Elige cuánto adelantar (mínimo 50%) y el método de pago. Sube el comprobante para continuar.' },
    { target: 'wco-confirm', title: 'Confirmar y pagar anticipo', body: 'Confirma tu pedido al mayor. Le das seguimiento a tu pedido desde la app.' },
  ],
  admin: [
    { target: 'admin-title', title: 'Panel El Rellenito', body: 'Desde aquí gestionas todo el negocio. Te muestro lo principal.' },
    { target: 'admin-tabs', title: 'Secciones', body: 'Cada pestaña gestiona una parte del negocio: pedidos, inventario, ventas, clientes, mayoristas y rutas. Toca cada una; te guío dentro al abrirla.' },
    ...ORDERS_FILTER_STEPS,
    { target: 'orders-list', title: 'Gestionar un pedido', body: 'En cada pedido apruebas el pago, lo marcas en camino o entregado y abres el mapa o el contacto del cliente. El botón “Ticket” abre su factura para mandarla por WhatsApp.' },
    { target: 'admin-logout', title: 'Cerrar sesión', body: 'Sal del panel de forma segura cuando termines.' },
  ],
  adminStaff: [
    { target: 'admin-title', title: 'Panel del equipo', body: 'Bienvenido. Aquí atiendes los pedidos y mantienes los productos al día.' },
    { target: 'admin-tabs', title: 'Tus secciones', body: 'Como equipo ves Pedidos, Productos (inventario), Reparto, Pedidos mayoristas y Tickets. (Clientes y demás son del administrador.)' },
    ...ORDERS_FILTER_STEPS,
    { target: 'orders-list', title: 'Gestionar un pedido', body: 'En cada pedido verificas el pago, lo marcas en camino o entregado y contactas al cliente desde su ficha. El botón “Ticket” abre su factura para mandarla por WhatsApp.' },
    { target: 'admin-logout', title: 'Cerrar sesión', body: 'Sal del panel de forma segura cuando termines tu turno.' },
  ],
  adminInventario: [
    { target: 'products-kpis', title: 'Resumen del inventario', body: 'Cuántos productos tienes, cuáles tienen el stock bajo o están agotados, y el valor de lo que hay hoy en existencia.' },
    { target: 'products-rate', title: 'Tasa del día', body: 'La tasa BCV (Bs y COP) del día. Recárgala con el botón cuando lo necesites.' },
    { target: 'products-toolbar', title: 'Buscar y categorías', body: 'Busca un producto por nombre o entra a gestionar tus categorías.' },
    { target: 'products-cats', title: 'Filtros', body: 'Filtra por categoría, o por “Stock bajo”, “Agotados” e “Incompletos” para ver de una vez lo que necesita atención.' },
    { target: 'product-stock', title: 'Existencia de hoy', body: 'A la derecha de cada producto ves cuántas unidades quedan hoy. Tócalo para anotar la producción que salió del horno, una merma o corregir el conteo.' },
    { target: 'products-add', title: 'Crear y editar', body: 'Crea un producto nuevo con +. Toca uno existente para editar su foto, precios, inventario y sabores.' },
  ],
  adminTickets: [
    { target: 'tk-stats', title: 'Lo vendido', body: 'Total en dólares y número de tickets de hoy, de los últimos 7 días y de los últimos 30.' },
    { target: 'tk-search', title: 'Buscar un ticket', body: 'Encuéntralo por el nombre del cliente, su teléfono o el número del ticket.' },
    { target: 'tk-filters', title: 'Filtrar', body: 'Elige el periodo y si quieres ver solo ventas al detal o al mayor.' },
    { target: 'tk-list', title: 'Abrir, imprimir y reenviar', body: 'Toca un ticket para verlo. Ahí puedes imprimirlo en la impresora de ventas o mandarlo por WhatsApp al cliente. Cada pedido nuevo crea su ticket solo.' },
  ],
  adminPagos: [
    { target: 'pagos-intro', title: 'Métodos de pago', body: 'Lo que ve el cliente al pagar en el carrito, al detal y al mayor: Pago Móvil, Zelle, transferencias, etc.' },
    { target: 'pagos-list', title: 'Editar un método', body: 'Toca el lápiz para cambiar el banco, teléfono, cuenta o cédula. Se actualiza al instante en todos los carritos. Desactívalo si quieres ocultarlo sin borrarlo.' },
    { target: 'pagos-add', title: 'Agregar método nuevo', body: 'Crea uno nuevo (otro banco, otra cuenta) con sus propios datos.' },
  ],
  adminCreditos: [
    { target: 'cr-total', title: 'Total en créditos', body: 'Lo que te deben todos los clientes juntos: pedidos ya entregados que no se han pagado completo, de cualquier fecha.' },
    { target: 'cr-list', title: 'Cuánto debe cada cliente', body: 'Ordenados del que más debe. Ves cuántos pedidos tiene y desde cuándo debe; sale en rojo si pasa de 7 días. Tócalo para ver cada pedido con su saldo, quién lo llevó y los abonos.' },
    { target: 'wo-tab-cobros', title: 'Marcar un pago', body: 'Los pagos se anotan en Cobros: busca el pedido y toca Pagó todo, Abonó o No pagó. El crédito del cliente baja solo.' },
  ],
  adminMayoristasRutas: [
    { target: 'mayoristas-route', title: 'Ruta o día de entrega', body: 'Elige una ruta de la lista, o toca “＋ Nueva ruta o día…” para crear una: marca los días y escribe la ubicación. Queda guardada para los demás clientes.' },
  ],
  adminReparto: [
    { target: 'reparto-start', title: 'Iniciar una ruta', body: 'Abre el rastreo con GPS aquí mismo, sin salir del panel. Mantén la pantalla abierta mientras repartes.' },
    { target: 'reparto-pending', title: 'Pedidos por entregar', body: 'Los pedidos a domicilio ya confirmados aparecen aquí. Toca “Entregar” para iniciar la ruta hacia ese cliente.' },
  ],
  routeStart: [
    { target: 'route-driver', title: '¿Quién reparte?', body: 'Elige tu nombre de la lista o escríbelo. Lo recordamos: no te lo volverá a pedir.' },
    { target: 'route-start', title: 'Iniciar ruta', body: 'Al tocar aquí se activa tu GPS y empieza a registrarse el recorrido en el mapa.' },
  ],
  routeLive: [
    { target: 'route-map', title: 'Tu posición en vivo', body: 'El mapa muestra dónde estás y, si hay destino, la ruta hacia allá.' },
    { target: 'route-stats', title: 'Tiempo y recorrido', body: 'Cuánto llevas rodando, la distancia recorrida y los puntos GPS registrados.' },
    { target: 'route-actions', title: 'Detener o finalizar', body: 'Detener pausa el rastreo y lo retomas al volver. Finalizar cierra la ruta y queda en el historial.' },
    { target: 'route-delete', title: 'Eliminar ruta', body: 'Borra el recorrido por completo. Si era la entrega de un pedido, vuelve a “por entregar”. No se puede deshacer.' },
  ],
  adminCrm: [
    { target: 'crm-stats', title: 'Tus clientes', body: 'Cuántos clientes tienes y el valor total que han comprado.' },
    { target: 'crm-search', title: 'Buscar cliente', body: 'Encuentra un cliente por su nombre o número de teléfono.' },
    { target: 'crm-list', title: 'Ficha del cliente', body: 'De cada cliente ves cuánto ha gastado, sus pedidos y su contacto directo.' },
  ],
  adminMayoristas: [
    { target: 'mayoristas-stats', title: 'Tu cartera al mayor', body: 'Cuántos clientes al mayor tienes y cómo se reparten entre tus rutas de entrega.' },
    { target: 'mayoristas-search', title: 'Buscar cliente', body: 'Encuentra a un cliente por su nombre, teléfono o dirección.' },
    { target: 'mayoristas-add', title: 'Agregar cliente', body: 'Registra un cliente nuevo con su ruta de entrega (puedes crear rutas y días nuevos). Abajo se agrupan por ruta para organizar tus repartos.' },
  ],
  adminRutas: [
    { target: 'rutas-map', title: 'Mapa en vivo', body: 'Mira en el mapa dónde están tus domiciliarios en tiempo real.' },
    { target: 'rutas-live', title: 'En ruta ahora', body: 'Los domiciliarios activos aparecen aquí mientras reparten. Este panel es solo de monitoreo: ellos inician sus rutas desde su propio panel.' },
    { target: 'rutas-history', title: 'Recorridos anteriores', body: 'Revisa rutas pasadas con su duración y distancia. Toca una para verla dibujada en el mapa.' },
    { target: 'rutas-drivers', title: 'Domiciliarios', body: 'Registra a tu equipo de reparto y actívalos o desactívalos cuando lo necesites.' },
  ],
  productEditor2: [
    { target: 'pe-tabs', title: 'Cuatro secciones', body: 'Info (foto, nombre, categoría), Precios (detal, mayor y fritos), Inventario (disponible, aviso de stock bajo y existencia de hoy) y Sabores. Cambia entre ellas sin perder lo que escribiste.' },
    { target: 'pe-image', title: 'Foto del producto', body: 'Sube una foto: es la que se ve en el catálogo. Puedes quitarla o cambiarla cuando quieras.' },
    { target: 'pe-name', title: 'Nombre y presentación', body: 'El nombre del producto y, debajo, las unidades o presentación (ej. “25 unidades · 1 kg”).' },
    { target: 'pe-category', title: 'Categoría', body: 'Elige su categoría. Con el botón + creas una categoría nueva sin salir de aquí.' },
    { target: 'pe-save', title: 'Guardar', body: 'Guarda los cambios o crea el producto. Aparece al instante en el catálogo.' },
  ],
};

type TourId =
  | 'home' | 'catalog' | 'mayor' | 'cart' | 'checkout' | 'wcheckout'
  | 'admin' | 'adminStaff' | 'adminInventario' | 'adminTickets' | 'adminReparto'
  | 'adminCrm' | 'adminPagos' | 'adminCreditos' | 'adminMayoristas' | 'adminMayoristasRutas' | 'adminRutas'
  | 'routeStart' | 'routeLive'
  | 'productEditor2';

const KEY_PREFIX = 'rl_tour_';
const VERSION = 'v3';

/**
 * Clave de "visto" en LocalStorage. El `scope` opcional permite que un mismo tour
 * se muestre una vez por contexto — p. ej. el tour de Productos por rol, para que
 * el equipo lo vea aunque el administrador ya haya visto el suyo en el dispositivo.
 */
const seenKey = (which: TourId, scope?: string) =>
  `${KEY_PREFIX}${which}${scope ? `_${scope}` : ''}_${VERSION}`;

interface ActiveTour {
  which: TourId;
  scope?: string;
}

interface OnboardingContextValue {
  maybeStart: (which: TourId, scope?: string) => void;
  /** Tutorial en curso (o null). Lo usan banners/overlays para no estorbar. */
  activeTour: TourId | null;
  /** Registra el tutorial de la pantalla visible; devuelve la función para quitarlo. */
  pushHelp: (which: TourId) => () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ActiveTour | null>(null);

  const maybeStart = useCallback((which: TourId, scope?: string) => {
    if (typeof window === 'undefined') return;
    setActive(prev => {
      if (prev) return prev; // no interrumpir un tutorial en curso
      try { if (localStorage.getItem(seenKey(which, scope))) return prev; } catch { return prev; }
      return { which, scope };
    });
  }, []);

  // Pila de pantallas con ayuda disponible: manda la última que se abrió
  // (ej. el pago queda encima del carrito, y el carrito encima del catálogo).
  const [helpStack, setHelpStack] = useState<{ id: number; which: TourId }[]>([]);
  const helpSeq = useRef(0);
  const pushHelp = useCallback((which: TourId) => {
    const id = ++helpSeq.current;
    setHelpStack(s => [...s, { id, which }]);
    return () => setHelpStack(s => s.filter(x => x.id !== id));
  }, []);
  const helpFor = helpStack.length ? helpStack[helpStack.length - 1].which : null;
  const onSheet = helpFor === 'cart' || helpFor === 'checkout' || helpFor === 'wcheckout';

  const finish = useCallback((t: ActiveTour) => {
    try { localStorage.setItem(seenKey(t.which, t.scope), '1'); } catch { /* ignore */ }
    setActive(null);
  }, []);

  return (
    <OnboardingContext.Provider value={{ maybeStart, activeTour: active?.which ?? null, pushHelp }}>
      {children}
      <AnimatePresence>
        {helpFor && !active && (
          // En catálogo: dentro de la columna de la app (480 px), abajo a la derecha,
          // por encima del botón del carrito. En carrito y pago (hojas de 92vh):
          // centrado en la franja oscura de arriba, para no tapar subtotal ni botones.
          <motion.div
            key={`help-btn-${onSheet ? 'top' : 'bottom'}`}
            initial={{ opacity: 0, y: onSheet ? -12 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: onSheet ? -12 : 12 }}
            className="fixed left-0 right-0 z-[60] pointer-events-none"
            style={onSheet
              ? { top: 'max(env(safe-area-inset-top, 0px), calc(4vh - 17px))' }
              : { bottom: 'calc(env(safe-area-inset-bottom, 0px) + 92px)' }}
          >
            <div className={`mx-auto max-w-[480px] px-3 flex ${onSheet ? 'justify-center' : 'justify-end'}`}>
              <motion.button
                onClick={() => setActive({ which: helpFor })}
                whileTap={{ scale: 0.95 }}
                className="pointer-events-auto flex items-center gap-1.5 rounded-full px-3 py-2 text-[12.5px] font-semibold shadow-lg"
                style={{ background: 'var(--surface)', color: 'var(--text-1)', border: '1px solid var(--border)' }}
              >
                <HelpCircle className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                ¿Necesitas ayuda con tu pedido?
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {active && <Tour key={`${active.which}_${active.scope ?? ''}`} steps={STEPS[active.which]} onClose={() => finish(active)} />}
      </AnimatePresence>
    </OnboardingContext.Provider>
  );
}

export function useOnboarding() {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding must be inside OnboardingProvider');
  return ctx;
}

/** Deja disponible el tutorial `which` en el botón de ayuda mientras la pantalla esté abierta. */
export function useHelpContext(which: TourId | null) {
  const { pushHelp } = useOnboarding();
  useEffect(() => {
    if (!which) return;
    return pushHelp(which);
  }, [which, pushHelp]);
}

const PAD = 8; // margen del recorte alrededor del elemento

function Tour({ steps, onClose }: { steps: Step[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[i];
  const isLast = i === steps.length - 1;

  // Mide (y sigue) el elemento objetivo del paso actual.
  useEffect(() => {
    const find = () => document.querySelector(`[data-tour="${step.target}"]`) as HTMLElement | null;
    const el = find();
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const measure = () => {
      const t = find();
      setRect(t ? t.getBoundingClientRect() : null);
    };
    measure();
    const id = window.setInterval(measure, 80);
    const stop = window.setTimeout(() => window.clearInterval(id), 1000);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(stop);
      window.removeEventListener('resize', measure);
    };
  }, [step.target]);

  // Escape salta el tutorial.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const next = () => { if (isLast) onClose(); else setI(n => n + 1); };

  const cardAtTop = rect ? rect.top + rect.height / 2 > window.innerHeight / 2 : false;
  const box = rect
    ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }
    : null;
  const spring = { type: 'spring' as const, stiffness: 260, damping: 28 };

  return (
    <motion.div
      className="fixed inset-0 z-[100]"
      role="dialog"
      aria-modal="true"
      aria-label="Tutorial"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {/* Capa que bloquea la interacción con el fondo (UI congelada). */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      {box ? (
        <>
          {/* Spotlight: recorte con box-shadow gigante, animado al moverse. */}
          <motion.div
            className="absolute pointer-events-none"
            initial={false}
            animate={box}
            transition={spring}
            style={{ borderRadius: 14, boxShadow: '0 0 0 9999px rgba(0,0,0,0.72)' }}
          />
          {/* Anillo que late alrededor del elemento resaltado. */}
          <motion.div
            className="absolute pointer-events-none"
            initial={false}
            animate={box}
            transition={spring}
            style={{ borderRadius: 14 }}
          >
            <motion.span
              className="absolute inset-0"
              style={{ borderRadius: 14, boxShadow: '0 0 0 2px var(--brand)' }}
              animate={{ scale: [1, 1.05, 1], opacity: [0.85, 0.25, 0.85] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            />
          </motion.div>
        </>
      ) : (
        <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.72)' }} />
      )}

      {/* Tarjeta de texto + controles */}
      <motion.div
        className="absolute left-4 right-4 z-[92]"
        style={cardAtTop ? { top: 'calc(env(safe-area-inset-top, 0px) + 16px)' } : { bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}
        initial={{ opacity: 0, y: cardAtTop ? -16 : 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
      >
        <div className="mx-auto w-full max-w-[420px] rounded-2xl p-4" style={{ background: 'var(--surface)', boxShadow: 'var(--sh-3, 0 10px 40px rgba(0,0,0,0.35))' }}>
          <div className="flex items-start justify-between gap-3">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--brand-deep)' }}>
              Paso {i + 1} de {steps.length}
            </p>
            <button onClick={onClose} aria-label="Saltar tutorial" className="p-1 -mt-1 -mr-1 flex-shrink-0" style={{ color: 'var(--text-3)' }}>
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative overflow-hidden mt-1" style={{ minHeight: 70 }}>
            <AnimatePresence mode="wait">
              <motion.div
                key={i}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                <h3 className="text-[16px] font-bold leading-tight" style={{ color: 'var(--text-1)' }}>{step.title}</h3>
                <p className="text-[13.5px] mt-1.5 leading-relaxed" style={{ color: 'var(--text-2)' }}>{step.body}</p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex items-center justify-between mt-4">
            <button onClick={onClose} className="text-[13px] font-medium" style={{ color: 'var(--text-3)' }}>
              Saltar
            </button>
            <div className="flex items-center gap-1.5">
              {steps.map((_, idx) => (
                <motion.span
                  key={idx}
                  className="h-1.5 rounded-full"
                  animate={{ width: idx === i ? 18 : 6, backgroundColor: idx === i ? 'var(--brand)' : 'var(--border)' }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              ))}
            </div>
            <motion.button
              onClick={next}
              whileTap={{ scale: 0.95 }}
              className="btn btn-primary"
              style={{ minHeight: 40, padding: '8px 18px', fontSize: 14 }}
            >
              {isLast ? 'Listo' : 'Siguiente'}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
