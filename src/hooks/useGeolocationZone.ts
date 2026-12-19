'use client';

import { useCallback, useMemo, useState } from 'react';
import { useSessionState } from './useSessionState';
import {
  detectZoneFromCoords,
  estimateFromCoords,
  reverseGeocode,
  type CoordZoneResult,
  type DeliveryEstimate,
} from '@/lib/zoneDetection';

export interface GeolocationZone {
  coords: { lat: number; lng: number } | null;
  zone: CoordZoneResult | null;
  /** Estimado de envío por rango (no vinculante) para el sector detectado. */
  estimate: DeliveryEstimate | null;
  address: string;
  loading: boolean;
  error: string;
  detect: () => void;
  reset: () => void;
}

/**
 * Captura la ubicación del navegador y resuelve el sector de entrega real por
 * coordenadas. El sector/estimado salen de inmediato (cálculo local); la
 * dirección legible (reverse-geocoding) llega de forma asíncrona porque es solo
 * referencia.
 *
 * Usado por el checkout al detal y por la página Al Mayor.
 *
 * `persistKey`: guarda la ubicación en la pestaña para que no se pierda si el
 * celular recarga la página mientras el cliente paga en la app del banco.
 */
export function useGeolocationZone(persistKey?: string): GeolocationZone {
  const [coords, setCoords] = useSessionState<{ lat: number; lng: number } | null>(
    persistKey ? `${persistKey}_coords` : null,
    null,
    raw => {
      const c = raw as { lat?: unknown; lng?: unknown } | null;
      return c && typeof c.lat === 'number' && typeof c.lng === 'number' ? { lat: c.lat, lng: c.lng } : null;
    },
  );
  const [address, setAddress] = useSessionState(persistKey ? `${persistKey}_address` : null, '');
  // Sector y estimado salen de las coordenadas (cálculo local), también al restaurarlas.
  const zone = useMemo<CoordZoneResult | null>(() => (coords ? detectZoneFromCoords(coords.lat, coords.lng) : null), [coords]);
  const estimate = useMemo<DeliveryEstimate | null>(() => (coords ? estimateFromCoords(coords.lat, coords.lng) : null), [coords]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const detect = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Tu dispositivo no permite compartir ubicación.');
      return;
    }
    setLoading(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude, longitude } = pos.coords;
        setCoords({ lat: latitude, lng: longitude });
        setLoading(false); // sector/estimado ya listos; la dirección es opcional
        reverseGeocode(latitude, longitude)
          .then(setAddress)
          .catch(() => { /* dirección es solo referencia */ });
      },
      err => {
        setError(
          err.code === 1
            ? 'Permiso de ubicación denegado.'
            : 'No pudimos obtener tu ubicación. Intenta de nuevo.'
        );
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [setCoords, setAddress]);

  const reset = useCallback(() => {
    setCoords(null);
    setAddress('');
    setError('');
  }, [setCoords, setAddress]);

  return { coords, zone, estimate, address, loading, error, detect, reset };
}
