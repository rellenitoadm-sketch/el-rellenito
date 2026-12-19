'use client';

import { useState, useLayoutEffect, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';

/**
 * Estado que sobrevive a que el celular recargue la página.
 *
 * Caso real: el cliente está en el carrito o en el pago, sale a la app del banco
 * a pagar y, al volver, Android/iOS recargan la pestaña. Sin esto volvía al
 * inicio con el carrito cerrado y el formulario vacío. Con esto vuelve a la
 * misma pantalla, con lo que había llenado.
 *
 * Se guarda en sessionStorage (solo esta pestaña, se borra al cerrarla), igual
 * que el carrito. Se restaura en useLayoutEffect, antes de pintar, para que no
 * se vea el salto. `key` null = no se guarda (estado normal).
 */
const PREFIX = 'rl_ui_';

export function useSessionState<T>(
  key: string | null,
  initial: T,
  revive?: (raw: unknown) => T | undefined,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(initial);
  const skipFirstSave = useRef(true);

  useLayoutEffect(() => {
    if (!key) return;
    try {
      const raw = sessionStorage.getItem(PREFIX + key);
      if (raw !== null) {
        const parsed = JSON.parse(raw) as unknown;
        const v = revive ? revive(parsed) : (parsed as T);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- restauración única desde storage
        if (v !== undefined) setValue(v);
      }
    } catch { /* storage no disponible o dañado: se sigue con el valor inicial */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- revive no cambia el valor guardado
  }, [key]);

  useEffect(() => {
    if (!key) return;
    // El primer render trae el valor inicial: no pisar lo guardado antes de restaurarlo.
    if (skipFirstSave.current) { skipFirstSave.current = false; return; }
    try { sessionStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* lleno o sin permiso */ }
  }, [key, value]);

  return [value, setValue];
}

/** Borra estados guardados (p. ej. al confirmar el pedido, para empezar limpio). */
export function clearSessionState(...keys: string[]) {
  for (const k of keys) {
    try { sessionStorage.removeItem(PREFIX + k); } catch { /* ignore */ }
  }
}

/** Para fechas guardadas como texto ISO. */
export const reviveDate = (raw: unknown): Date | null =>
  typeof raw === 'string' && !Number.isNaN(Date.parse(raw)) ? new Date(raw) : null;
