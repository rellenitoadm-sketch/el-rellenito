'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Truck, Store, X, Loader2, MapPin, CheckCircle, Navigation, AlertCircle, CalendarDays } from 'lucide-react';
import { useCart, forgetSavedCart } from './CartContext';
import { useCurrency } from './CurrencyContext';
import WholesaleDatePicker from './WholesaleDatePicker';
import PaymentTabs from './PaymentTabs';
import PaymentDetails from './PaymentDetails';
import ProofUpload, { type ProofData } from './ProofUpload';
import { deliveryZones } from '@/lib/zones';
import OrderConfirmation from './OrderConfirmation';
import type { Ticket } from '@/lib/tickets';
import { estimateForZone, globalDeliveryRange, type DeliveryEstimate } from '@/lib/zoneDetection';
import { unitUsd, unitCop, isWholesaleQty, wholesaleThreshold } from '@/lib/rates';
import { fritoUnitCop, hasFrito } from '@/lib/fritos';
import { useHelpContext, HelpButton } from './Onboarding';
import { type PaymentMethodId } from '@/lib/payments';
import { useGeolocationZone } from '@/hooks/useGeolocationZone';
import CurrencySelector from './CurrencySelector';
import { useSessionState, clearSessionState, reviveDate } from '@/hooks/useSessionState';

interface CheckoutProps {
  onClose: () => void;
}

type Step = 'form' | 'success';
type LocMode = 'gps' | 'text';

const retiroZone = deliveryZones.find(z => z.id === 'retiro')!;
const sectorOptions = deliveryZones.filter(z => z.id !== 'retiro' && z.active);
const GLOBAL_RANGE = globalDeliveryRange();

// Lo que el cliente llena se guarda en la pestaña: si sale a la app del banco a
// pagar y el celular recarga la página, al volver lo encuentra igual.
const CO = 'co_';
const CO_KEYS = ['delivery', 'locmode', 'address', 'refs', 'zone', 'date', 'time', 'name', 'phone', 'notes', 'pay', 'proof', 'loc_coords', 'loc_address'].map(k => CO + k);
export const reviveProof = (raw: unknown): ProofData | null => {
  // La vista previa blob: muere al recargar; se usa el link ya subido.
  const p = raw as ProofData | null;
  if (!p || (p.type !== 'reference' && p.type !== 'image')) return null;
  if (p.type === 'image') return p.imageUrl ? { type: 'image', imageUrl: p.imageUrl, imagePreview: p.imageUrl } : null;
  return p.reference ? { type: 'reference', reference: p.reference } : null;
};

function fadeUp(delay: number) {
  return {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: { delay, duration: 0.3 },
  };
}

export default function Checkout({ onClose }: CheckoutProps) {
  const { items, totalUsd, clearCart } = useCart();
  // Ayuda a pedido: tutorial del pago mientras el checkout está abierto.
  useHelpContext('checkout');
  const { rates, currency, format } = useCurrency();

  const [step, setStep] = useState<Step>('form');
  const [ticket, setTicket] = useState<Ticket | null>(null);

  const [deliveryType, setDeliveryType] = useSessionState<'delivery' | 'retiro'>(CO + 'delivery', 'delivery', r => (r === 'retiro' ? 'retiro' : 'delivery'));

  // Ubicación: por GPS (estimado automático) o por dirección escrita a mano.
  const {
    coords,
    estimate: gpsEstimate,
    address: resolvedAddress,
    loading: gpsLoading,
    error: gpsError,
    detect: handleGPS,
    reset: resetLocation,
  } = useGeolocationZone(CO + 'loc');

  const [locMode, setLocMode] = useSessionState<LocMode>(CO + 'locmode', 'gps', r => (r === 'text' ? 'text' : 'gps'));
  const [addressText, setAddressText] = useSessionState(CO + 'address', '');
  const [references, setReferences] = useSessionState(CO + 'refs', '');
  const [selectedZoneId, setSelectedZoneId] = useSessionState(CO + 'zone', '');

  // Agenda de entrega/retiro: calendario + franja horaria (igual que Al Mayor,
  // pero con `allowSameDay` para poder pedir el mismo día).
  const [selectedDate, setSelectedDate] = useSessionState<Date | null>(CO + 'date', null, reviveDate);
  const [selectedTime, setSelectedTime] = useSessionState<string | null>(CO + 'time', null);

  const [name, setName] = useSessionState(CO + 'name', '');
  const [phone, setPhone] = useSessionState(CO + 'phone', '');
  const [notes, setNotes] = useSessionState(CO + 'notes', '');
  const [paymentMethod, setPaymentMethod] = useSessionState<PaymentMethodId>(CO + 'pay', 'pago_movil');
  const [proof, setProof] = useSessionState<ProofData | null>(CO + 'proof', null, reviveProof);

  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');

  const isDelivery = deliveryType === 'delivery';

  // Total en COP efectivo (tarifa al mayor por ítem + recargo de fritos). El envío no se suma.
  const totalCop = items.reduce((s, i) => s + (unitCop(i, i.quantity, rates) + fritoUnitCop(i)) * i.quantity, 0);
  // El pedido es al mayor si algún ítem alcanza la cantidad mínima al mayor.
  const isWholesaleOrder = items.some(i => isWholesaleQty(i.quantity, wholesaleThreshold(i)));

  // Estimado de envío (NO se suma al pedido; solo se le muestra al cliente un rango).
  const estimate: DeliveryEstimate | null = !isDelivery
    ? null
    : coords
      ? gpsEstimate
      : selectedZoneId
        ? estimateForZone(selectedZoneId)
        : addressText.trim()
          ? { primaryZone: null, ...GLOBAL_RANGE, outOfCoverage: false }
          : null;

  const fmtCop = (cop: number) => format(cop / rates.cop_per_usd);
  const plainCop = (cop: number) => `$${Math.round(cop).toLocaleString('es-CO')}`;
  const rangeLabel = estimate
    ? estimate.minCop === estimate.maxCop
      ? `~${fmtCop(estimate.minCop)}`
      : `${fmtCop(estimate.minCop)} – ${fmtCop(estimate.maxCop)}`
    : null;
  const globalRangeLabel = `${fmtCop(GLOBAL_RANGE.minCop)} – ${fmtCop(GLOBAL_RANGE.maxCop)}`;

  const needsProof = paymentMethod !== 'efectivo';
  const proofValid = !needsProof || !!proof;

  const validate = () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Ingresa tu nombre';
    if (!phone.trim()) e.phone = 'Ingresa tu WhatsApp';
    if (!selectedDate || !selectedTime) e.schedule = 'Elige el día y la franja horaria';
    if (isDelivery && !coords && !addressText.trim()) e.location = 'Comparte tu ubicación o escribe tu dirección';
    if (needsProof && !proof) e.proof = 'Adjunta el comprobante de pago';
    setErrors(e);
    if (Object.keys(e).length > 0) {
      // Lleva al usuario al primer campo con error (foco + scroll).
      requestAnimationFrame(() => {
        const el = document.querySelector('.field-error, [data-error="true"]') as HTMLElement | null;
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus?.();
        }
      });
    }
    return Object.keys(e).length === 0;
  };

  const handleConfirm = async () => {
    if (!validate()) return;
    setLoading(true);
    setSubmitError('');

    const mapsUrl = coords ? `https://maps.google.com/?q=${coords.lat},${coords.lng}` : '';
    const estimateNote = isDelivery && estimate
      ? `Envío est. ${plainCop(estimate.minCop)}–${plainCop(estimate.maxCop)}`
      : '';
    const deliveryAddress = isDelivery
      ? [
          addressText.trim(),
          references.trim() ? `Ref: ${references.trim()}` : '',
          resolvedAddress,
          estimateNote,
          mapsUrl,
        ].filter(Boolean).join(' · ')
      : null;
    const zoneName = isDelivery ? (estimate?.primaryZone?.name ?? 'Por confirmar') : 'Retiro en tienda';

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: name,
          customer_whatsapp: phone,
          delivery_type: deliveryType,
          delivery_zone: zoneName,
          delivery_cost_cop: 0, // el envío NO se cobra en el pedido; se confirma aparte
          delivery_address: deliveryAddress,
          items: items.map(i => ({
            id: i.id,
            name: i.name,
            qty: i.quantity,
            // Precio efectivo cobrado (detal o mayor según la cantidad).
            price_usd: unitUsd(i, i.quantity),
            price_cop: isWholesaleQty(i.quantity, wholesaleThreshold(i)) ? (i.wholesale_price_cop ?? null) : (i.price_cop ?? null),
            wholesale: isWholesaleQty(i.quantity, wholesaleThreshold(i)),
            fritos: hasFrito(i),
          })),
          total_usd: totalUsd, // solo productos — el envío no se suma
          total_cop: totalCop, // total en COP (lo que vio el cliente si compró en COP)
          is_wholesale: isWholesaleOrder,
          currency_shown: currency,
          payment_method: paymentMethod,
          payment_proof_ref: proof?.type === 'reference' ? proof.reference : null,
          payment_proof_url: proof?.type === 'image' ? proof.imageUrl ?? null : null,
          notes: notes || null,
          status: 'pendiente',
          scheduled_date: selectedDate
            ? `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`
            : null,
          scheduled_time: selectedTime,
        }),
      });

      if (!res.ok) {
        // Si el servidor rechazó el pedido por una razón concreta (precios cambiados, límite de
        // pedidos…), se le dice al cliente en vez de un error genérico.
        const info = res.status < 500 ? await res.json().catch(() => null) as { error?: string } | null : null;
        // Precios o productos cambiaron: que "Recarga la página" traiga un carrito limpio.
        if (res.status === 409) { forgetSavedCart(); clearSessionState('checkout_open', 'cart_open'); }
        setSubmitError(info?.error ?? 'Error al registrar el pedido. Intenta de nuevo.');
        return;
      }

      const data = await res.json() as { ticket?: Ticket | null };
      setTicket(data.ticket ?? null);
      clearCart();
      // Pedido hecho: lo guardado ya no sirve (al recargar, empieza limpio).
      clearSessionState(...CO_KEYS, 'checkout_open', 'cart_open');
      setStep('success');
    } catch {
      setSubmitError('Error de conexión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'success') {
    return (
      <OrderConfirmation ticket={ticket} onClose={onClose}>
        {selectedDate && selectedTime && (
          <p className="mb-2">
            {isDelivery ? 'Entrega' : 'Retiro'} agendado para el{' '}
            <strong style={{ color: 'var(--text-1)' }}>
              {selectedDate.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}
            </strong>{' '}
            ({selectedTime}).
          </p>
        )}
        <p>
          Verificaremos tu pago y te contactaremos por WhatsApp
          {isDelivery ? ' para confirmar el costo del envío y la entrega' : ''}. Guarda tu ticket.
        </p>
      </OrderConfirmation>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
        <h2 className="font-bold text-base uppercase tracking-wide" style={{ color: 'var(--text-1)' }}>Finalizar pedido</h2>
        <div className="flex items-center gap-2">
          <CurrencySelector tourId="checkout-currency" />
          <HelpButton variant="plain" />
          <button onClick={onClose} aria-label="Cerrar" className="p-1" style={{ color: 'var(--text-3)' }}>
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-5 pt-4">

        {/* Delivery type */}
        <motion.div {...fadeUp(0)} data-tour="checkout-delivery">
          <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-2)' }}>Método de entrega</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'delivery' as const, label: 'Domicilio', Icon: Truck },
              { id: 'retiro' as const, label: 'Retiro en tienda', Icon: Store },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setDeliveryType(id)}
                className="flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-semibold transition-all"
                style={deliveryType === id
                  ? { borderColor: 'var(--brand)', background: 'var(--brand-soft)', color: 'var(--brand-deep)' }
                  : { borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--text-2)' }
                }
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
        </motion.div>

        {/* Location (delivery) */}
        {isDelivery && (
          <motion.div {...fadeUp(0.06)} data-tour="checkout-location">
            <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-2)' }}>
              ¿Dónde te llevamos el pedido?
            </p>

            {/* Modo: GPS o dirección escrita */}
            <div className="flex rounded-xl p-1 border gap-1 mb-3" style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}>
              {[
                { id: 'gps' as const, label: 'Mi ubicación', Icon: Navigation },
                { id: 'text' as const, label: 'Escribir dirección', Icon: MapPin },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLocMode(id)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all"
                  style={locMode === id
                    ? { background: 'var(--gradient-button)', color: '#fff' }
                    : { color: 'var(--text-2)' }
                  }
                >
                  <Icon className="w-3.5 h-3.5" /> {label}
                </button>
              ))}
            </div>

            {locMode === 'gps' ? (
              !coords ? (
                <div
                  className="rounded-2xl p-4 border text-center"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <MapPin className="w-7 h-7 mx-auto mb-2" style={{ color: 'var(--brand)' }} />
                  <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text-1)' }}>
                    Estima tu envío con tu ubicación
                  </p>
                  <p className="text-xs mb-3 leading-relaxed" style={{ color: 'var(--text-3)' }}>
                    Detectamos tu sector por GPS para darte un estimado. El monto exacto se confirma por WhatsApp.
                  </p>
                  <button
                    type="button"
                    onClick={handleGPS}
                    disabled={gpsLoading}
                    className="w-full inline-flex items-center justify-center gap-2 text-white font-bold py-3 rounded-xl btn-gradient disabled:opacity-60"
                  >
                    {gpsLoading
                      ? <><Loader2 className="w-4 h-4 animate-spin" /> Detectando…</>
                      : <><Navigation className="w-4 h-4" /> Usar mi ubicación</>
                    }
                  </button>
                  {gpsError && (
                    <p className="text-xs mt-2 flex items-center justify-center gap-1" style={{ color: 'var(--danger)' }}>
                      <AlertCircle className="w-3.5 h-3.5" /> {gpsError}
                    </p>
                  )}
                  {errors.location && !gpsError && (
                    <p className="text-xs mt-2" style={{ color: 'var(--danger)' }}>{errors.location}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => setLocMode('text')}
                    className="text-[11px] mt-3 underline"
                    style={{ color: 'var(--text-2)' }}
                  >
                    o escribe tu dirección
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div
                    className="rounded-2xl p-3.5 border"
                    style={{ background: 'var(--success-soft)', borderColor: 'rgba(22,163,74,0.35)' }}
                  >
                    <div className="flex items-start gap-2">
                      <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'var(--success)' }} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold" style={{ color: '#15803D' }}>
                          Sector aproximado: {estimate?.primaryZone?.name ?? 'Por confirmar'}
                        </p>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
                          Envío estimado: <strong>{rangeLabel ?? 'Según tu sector'}</strong>
                        </p>
                        {resolvedAddress && (
                          <p className="text-[11px] mt-1 line-clamp-2" style={{ color: 'var(--text-3)' }}>
                            📍 {resolvedAddress}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={resetLocation}
                        className="text-[11px] font-semibold flex-shrink-0 underline"
                        style={{ color: 'var(--text-2)' }}
                      >
                        Cambiar
                      </button>
                    </div>
                    <p className="text-[11px] mt-2" style={{ color: 'var(--text-3)' }}>
                      Es un estimado; el monto exacto del envío se confirma por WhatsApp.
                    </p>
                    {estimate?.outOfCoverage && (
                      <p className="text-[11px] mt-1 flex items-center gap-1" style={{ color: 'var(--warning)' }}>
                        <AlertCircle className="w-3.5 h-3.5" />
                        Estás fuera de la cobertura habitual; lo confirmamos por WhatsApp.
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="co-refs" className="text-xs mb-1 block" style={{ color: 'var(--text-2)' }}>
                      Punto de referencia / detalles (opcional)
                    </label>
                    <input
                      id="co-refs"
                      type="text"
                      placeholder="Casa/apto, color, cerca de…"
                      value={references}
                      onChange={e => setReferences(e.target.value)}
                      className="field"
                    />
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-2.5">
                <div>
                  <label htmlFor="co-addr" className="text-xs mb-1 block" style={{ color: 'var(--text-2)' }}>
                    Dirección o sector *
                  </label>
                  <input
                    id="co-addr"
                    type="text"
                    placeholder="Ej. Av. 5 con calle 6, casa #12, Barrio Obrero"
                    value={addressText}
                    onChange={e => setAddressText(e.target.value)}
                    className={`field ${errors.location ? 'field-error' : ''}`}
                  />
                  {errors.location && <p className="text-xs mt-1" style={{ color: 'var(--danger)' }}>{errors.location}</p>}
                </div>
                <div>
                  <label htmlFor="co-refs2" className="text-xs mb-1 block" style={{ color: 'var(--text-2)' }}>
                    Puntos de referencia (opcional)
                  </label>
                  <input
                    id="co-refs2"
                    type="text"
                    placeholder="Cerca de la plaza, portón negro, frente a…"
                    value={references}
                    onChange={e => setReferences(e.target.value)}
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="co-sector" className="text-xs mb-1 block" style={{ color: 'var(--text-2)' }}>
                    ¿Cuál es tu sector? (para estimarte el envío)
                  </label>
                  <select
                    id="co-sector"
                    value={selectedZoneId}
                    onChange={e => setSelectedZoneId(e.target.value)}
                    className="field"
                  >
                    <option value="">No estoy seguro</option>
                    {sectorOptions.map(z => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </select>
                </div>
                <div
                  className="rounded-xl p-3 border flex items-start gap-2"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <Truck className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'var(--brand)' }} />
                  <p className="text-xs" style={{ color: 'var(--text-2)' }}>
                    Envío estimado: <strong>{rangeLabel ?? globalRangeLabel}</strong>
                    <span className="block text-[11px] mt-0.5" style={{ color: 'var(--text-3)' }}>
                      Es un estimado según tu sector; el monto exacto se confirma por WhatsApp.
                    </span>
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* Retiro info */}
        {!isDelivery && (
          <motion.div {...fadeUp(0.06)}
            className="rounded-2xl p-3.5 border flex items-start gap-2"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            <Store className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'var(--brand)' }} />
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-1)' }}>Retiro en tienda · Gratis</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-3)' }}>{retiroZone.neighborhoods}</p>
            </div>
          </motion.div>
        )}

        {/* Agenda: calendario + franja horaria (igual que Al Mayor, con opción de hoy mismo) */}
        <motion.div {...fadeUp(0.09)} data-tour="checkout-schedule" data-error={errors.schedule ? 'true' : undefined}>
          <p className="text-xs font-semibold uppercase tracking-wider mb-1 flex items-center gap-1.5" style={{ color: 'var(--text-2)' }}>
            <CalendarDays className="w-3.5 h-3.5" /> ¿Cuándo lo quieres?
          </p>
          <p className="text-[11px] mb-3" style={{ color: 'var(--text-3)' }}>
            Elige el día y la franja horaria. Puedes agendar para hoy mismo.
          </p>
          <WholesaleDatePicker
            selectedDate={selectedDate}
            selectedTime={selectedTime}
            onDateChange={setSelectedDate}
            onTimeChange={setSelectedTime}
            allowSameDay
          />
          {errors.schedule && <p className="text-xs mt-2" style={{ color: 'var(--danger)' }}>{errors.schedule}</p>}
        </motion.div>

        {/* Customer data */}
        <motion.div {...fadeUp(0.12)} data-tour="checkout-data" className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-2)' }}>Tus datos</p>

          <div>
            <label htmlFor="co-name" className="text-xs mb-1 block" style={{ color: 'var(--text-2)' }}>Nombre completo *</label>
            <input id="co-name" type="text" placeholder="Ej. María Pérez" value={name}
              autoComplete="name"
              onChange={e => setName(e.target.value)}
              className={`field ${errors.name ? 'field-error' : ''}`}
            />
            {errors.name && <p className="text-xs mt-1" style={{ color: 'var(--danger)' }}>{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="co-phone" className="text-xs mb-1 block" style={{ color: 'var(--text-2)' }}>WhatsApp *</label>
            <input id="co-phone" type="tel" placeholder="+58 424 123 4567" value={phone}
              autoComplete="tel" inputMode="tel"
              onChange={e => setPhone(e.target.value)}
              className={`field ${errors.phone ? 'field-error' : ''}`}
            />
            {errors.phone && <p className="text-xs mt-1" style={{ color: 'var(--danger)' }}>{errors.phone}</p>}
          </div>

          <div>
            <label htmlFor="co-notes" className="text-xs mb-1 block" style={{ color: 'var(--text-2)' }}>Notas (opcional)</label>
            <textarea id="co-notes" placeholder="Ej. sin cebolla, tocar el timbre…" value={notes}
              onChange={e => setNotes(e.target.value)} rows={2}
              className="field resize-none"
            />
          </div>
        </motion.div>

        {/* Payment */}
        <motion.div {...fadeUp(0.18)} data-tour="checkout-payment">
          <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-2)' }}>Método de pago</p>
          <PaymentTabs selected={paymentMethod} onSelect={(m) => { setPaymentMethod(m); setProof(null); }} />
          <div className="mt-2"><PaymentDetails methodId={paymentMethod} /></div>
        </motion.div>

        {/* Proof upload */}
        {needsProof && (
          <motion.div {...fadeUp(0.24)} data-error={errors.proof ? 'true' : undefined} tabIndex={errors.proof ? -1 : undefined}>
            <ProofUpload value={proof} onChange={setProof} />
            {errors.proof && <p className="text-xs mt-1" style={{ color: 'var(--danger)' }}>{errors.proof}</p>}
          </motion.div>
        )}

        {/* Order summary */}
        <motion.div {...fadeUp(0.3)} data-tour="checkout-summary"
          className="rounded-xl p-3 border space-y-1.5"
          style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          <p className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-2)' }}>Resumen</p>
          {items.map(item => (
            <div key={item.id} className="flex justify-between text-xs" style={{ color: 'var(--text-2)' }}>
              <span>{item.quantity}× {item.name}{isWholesaleQty(item.quantity, wholesaleThreshold(item)) ? ' (mayor)' : ''}</span>
              <span>{format(unitUsd(item, item.quantity) * item.quantity, unitCop(item, item.quantity, rates) * item.quantity)}</span>
            </div>
          ))}
          <div className="border-t pt-1.5 mt-1.5 space-y-1" style={{ borderColor: 'var(--border)' }}>
            <div className="flex justify-between text-xs" style={{ color: 'var(--text-2)' }}>
              <span>Subtotal</span><span>{format(totalUsd, totalCop)}</span>
            </div>
            {isDelivery && (
              <div className="flex justify-between text-xs" style={{ color: 'var(--text-2)' }}>
                <span>Envío (estimado, aparte)</span>
                <span style={{ color: 'var(--text-3)' }}>{rangeLabel ?? 'Según tu sector'}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold pt-1" style={{ color: 'var(--text-1)' }}>
              <span>TOTAL{isDelivery ? ' (productos)' : ''}</span>
              <span style={{ color: 'var(--brand)' }}>{format(totalUsd, totalCop)}</span>
            </div>
            {isDelivery && (
              <p className="text-[11px] pt-1 leading-relaxed" style={{ color: 'var(--text-3)' }}>
                El envío no está incluido: se coordina y se cobra aparte por WhatsApp.
              </p>
            )}
          </div>
        </motion.div>
      </div>

      {/* CTA */}
      <div className="px-4 pb-5 pt-3 border-t" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        {submitError && (
          <p className="text-xs mb-2 text-center" style={{ color: 'var(--danger)' }}>{submitError}</p>
        )}
        <motion.button
          onClick={handleConfirm}
          disabled={loading || !proofValid}
          whileTap={{ scale: 0.97 }}
          data-tour="checkout-confirm"
          className="w-full flex items-center justify-center gap-2 text-white font-bold py-4 rounded-2xl text-base transition-all disabled:opacity-50 disabled:cursor-not-allowed btn-gradient glow-orange"
        >
          {loading
            ? <><Loader2 className="w-5 h-5 animate-spin" /> Confirmando…</>
            : 'Confirmar pedido'
          }
        </motion.button>
        {needsProof && !proof && !loading && (
          <p className="text-center text-xs mt-2" style={{ color: 'var(--warning)' }}>
            Adjunta el comprobante de pago para activar el botón.
          </p>
        )}
        <p className="text-center text-xs mt-2" style={{ color: 'var(--text-3)' }}>
          Tu pedido quedará registrado. Te contactaremos para confirmar.
        </p>
      </div>
    </div>
  );
}
