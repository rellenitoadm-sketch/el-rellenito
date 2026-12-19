'use client';

import { createContext, useContext, useState, useCallback, useRef, useEffect, type ReactNode } from 'react';
import type { Product, ProductCategory } from '@/lib/products';
import { unitUsd } from '@/lib/rates';
import { fritoUnitUsd } from '@/lib/fritos';
import { useSessionState } from '@/hooks/useSessionState';

export interface CartItem {
  id: string;
  name: string;
  price_usd: number;
  /** Precio al detal en COP fijado por el cliente (null = derivar de USD × tasa). */
  price_cop?: number | null;
  /** Precio al mayor en USD (= detal si no hay descuento al mayor). */
  wholesale_price_usd: number;
  /** Precio al mayor en COP fijado por el cliente (null = derivar de USD × tasa). */
  wholesale_price_cop?: number | null;
  /** Umbral mayorista propio del producto (null = usar el default global). */
  limite_unidades_mayor?: number | null;
  /** El producto admite servicio de fritos (recargo por bandeja). */
  cobra_frito?: boolean | null;
  /** El cliente eligió fritos para esta línea. */
  fritos?: boolean;
  /** Sabor elegido (si el producto se vende por sabores). */
  flavorId?: string | null;
  flavorName?: string | null;
  quantity: number;
  image_url: string | null;
  category: ProductCategory;
}

export interface LastAdded {
  id: string;
  name: string;
  key: number;
}

/** Sabor elegido en el modal, con su precio propio (override del producto). */
export interface PickedFlavor {
  id: string;
  name: string;
  price_usd?: number | null;
  price_cop?: number | null;
  wholesale_price_usd?: number | null;
  wholesale_price_cop?: number | null;
}

interface CartContextValue {
  items: CartItem[];
  isOpen: boolean;
  addItem: (product: Product, opts?: { fritos?: boolean; flavor?: PickedFlavor; quantity?: number }) => void;
  removeItem: (id: string) => void;
  updateQty: (id: string, qty: number) => void;
  setItemFritos: (id: string, fritos: boolean) => void;
  clearCart: () => void;
  openCart: () => void;
  closeCart: () => void;
  totalUsd: number;
  itemCount: number;
  lastAdded: LastAdded | null;
}

const CartContext = createContext<CartContextValue | null>(null);

/**
 * El carrito se guarda en sessionStorage: sobrevive a una recarga y a que Android
 * cierre la pestaña al abrir la galería/cámara para el comprobante (antes el
 * cliente volvía y el carrito estaba vacío). No se usa localStorage para no
 * arrastrar precios viejos de un día a otro.
 */
const CART_KEY = 'rl_cart_v1';

/** Olvida la copia guardada (p. ej. si el servidor dice que los precios cambiaron): al recargar, carrito limpio. */
export function forgetSavedCart() {
  try { sessionStorage.removeItem(CART_KEY); } catch { /* modo privado / sin storage */ }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  // Abierto/cerrado se guarda: al volver de la app del banco el carrito sigue abierto.
  const [isOpen, setIsOpen] = useSessionState('cart_open', false, raw => raw === true);
  const [lastAdded, setLastAdded] = useState<LastAdded | null>(null);
  const addCountRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoredRef = useRef(false);

  // Restaurar después del primer render (evita diferencias de hidratación).
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CART_KEY);
      const saved = raw ? JSON.parse(raw) as unknown : null;
      if (Array.isArray(saved)) {
        const valid = saved.filter((i): i is CartItem =>
          !!i && typeof i.id === 'string' && typeof i.name === 'string' &&
          typeof i.price_usd === 'number' && Number.isInteger(i.quantity) && i.quantity > 0);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- restauración única desde storage
        if (valid.length) setItems(prev => (prev.length ? prev : valid));
      }
    } catch { /* storage no disponible o dañado: carrito vacío */ }
    restoredRef.current = true;
  }, []);

  // Guardar en cada cambio (después de restaurar, para no pisarlo con []).
  useEffect(() => {
    if (!restoredRef.current) return;
    try {
      if (items.length) sessionStorage.setItem(CART_KEY, JSON.stringify(items));
      else sessionStorage.removeItem(CART_KEY);
    } catch { /* lleno o sin permiso: se sigue sin guardar */ }
  }, [items]);

  const addItem = useCallback((product: Product, opts?: { fritos?: boolean; flavor?: PickedFlavor; quantity?: number }) => {
    const qty = Math.max(1, Math.round(opts?.quantity ?? 1));
    const flavor = opts?.flavor;
    // Cada (producto + sabor) es una línea propia del carrito.
    const lineId = flavor ? `${product.id}::${flavor.id}` : product.id;
    const displayName = flavor ? `${product.name} · ${flavor.name}` : product.name;
    // El sabor puede traer su propio precio; si viene null/ausente, usa el del producto.
    const priceUsd = flavor?.price_usd ?? product.price_usd;
    const priceCop = flavor?.price_cop ?? product.price_cop ?? null;
    const wholesaleUsd = flavor?.wholesale_price_usd ?? product.wholesale_price_usd;
    const wholesaleCop = flavor?.wholesale_price_cop ?? product.wholesale_price_cop ?? null;
    setItems(prev => {
      const existing = prev.find(i => i.id === lineId);
      if (existing) {
        return prev.map(i =>
          i.id === lineId
            ? { ...i, quantity: i.quantity + qty, ...(opts?.fritos !== undefined ? { fritos: opts.fritos } : {}) }
            : i
        );
      }
      return [
        ...prev,
        {
          id: lineId,
          name: displayName,
          price_usd: priceUsd,
          price_cop: priceCop,
          wholesale_price_usd: wholesaleUsd,
          wholesale_price_cop: wholesaleCop,
          limite_unidades_mayor: product.limite_unidades_mayor ?? null,
          cobra_frito: product.cobra_frito ?? null,
          fritos: opts?.fritos ?? false,
          flavorId: opts?.flavor?.id ?? null,
          flavorName: opts?.flavor?.name ?? null,
          quantity: qty,
          image_url: product.image_url,
          category: product.category,
        },
      ];
    });
    addCountRef.current += 1;
    setLastAdded({ id: lineId, name: displayName, key: addCountRef.current });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setLastAdded(null), 1500);
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems(prev => prev.filter(i => i.id !== id));
  }, []);

  const updateQty = useCallback((id: string, qty: number) => {
    if (qty <= 0) {
      setItems(prev => prev.filter(i => i.id !== id));
    } else {
      setItems(prev =>
        prev.map(i => (i.id === id ? { ...i, quantity: qty } : i))
      );
    }
  }, []);

  const setItemFritos = useCallback((id: string, fritos: boolean) => {
    setItems(prev => prev.map(i => (i.id === id ? { ...i, fritos } : i)));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);
  const openCart = useCallback(() => setIsOpen(true), [setIsOpen]);
  const closeCart = useCallback(() => setIsOpen(false), [setIsOpen]);

  // Total efectivo: tarifa al mayor por ítem según su umbral + recargo de fritos.
  const totalUsd = items.reduce((sum, i) => sum + (unitUsd(i, i.quantity) + fritoUnitUsd(i)) * i.quantity, 0);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{ items, isOpen, addItem, removeItem, updateQty, setItemFritos, clearCart, openCart, closeCart, totalUsd, itemCount, lastAdded }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be inside CartProvider');
  return ctx;
}
