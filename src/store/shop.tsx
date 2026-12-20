import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { ProductCard } from "../types";
import { assetUrl } from "../lib/assets";
import { firstAvailableSelection, variantAvailable } from "../lib/variants";

export type CartItem = {
  key: string;
  productId: string;
  slug: string;
  name: string;
  price: number;
  image: string;
  size: string;
  color: string;
  qty: number;
  maxQty?: number;
};

export type WishItem = {
  productId: string;
  slug: string;
  name: string;
  price: number;
  image: string;
};

type ShopContextValue = {
  cart: CartItem[];
  wishlist: WishItem[];
  count: number;
  subtotal: number;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  add: (product: ProductCard, opts?: { size?: string; color?: string; qty?: number; openDrawer?: boolean }) => void;
  remove: (key: string) => void;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
  toggleWish: (product: ProductCard) => void;
  removeWish: (productId: string) => void;
  inWish: (id: string) => boolean;
  notice: string | null;
  notify: (message: string) => void;
};

const ShopContext = createContext<ShopContextValue | null>(null);

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>(() => read("babycon.cart", []));
  const [wishlist, setWishlist] = useState<WishItem[]>(() => read("babycon.wishlist", []));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem("babycon.cart", JSON.stringify(cart));
  }, [cart]);
  useEffect(() => {
    localStorage.setItem("babycon.wishlist", JSON.stringify(wishlist));
  }, [wishlist]);

  const notify = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice((current) => (current === message ? null : current)), 2600);
  }, []);

  const add = useCallback<ShopContextValue["add"]>(
    (product, opts) => {
      const fallback = firstAvailableSelection(product);
      const size = opts?.size ?? fallback.size;
      const color = opts?.color ?? fallback.color;
      const available = variantAvailable(product, size, color);
      if (available <= 0) {
        notify(`${product.name} is out of stock for that colour and size`);
        return;
      }
      const requested = Math.max(1, opts?.qty ?? 1);
      const qty = Math.min(requested, available, 20);
      const key = `${product.id}::${size}::${color}`;
      setCart((current) => {
        const existing = current.find((item) => item.key === key);
        if (existing) {
          return current.map((item) =>
            item.key === key
              ? {
                  ...item,
                  maxQty: available,
                  qty: Math.min(available, 20, item.qty + qty),
                }
              : item,
          );
        }
        return [
          ...current,
          {
            key,
            productId: product.id,
            slug: product.slug,
            name: product.name,
            price: product.price,
            image: product.images[0]?.url ?? assetUrl("/images/banners/hero-1.webp"),
            size,
            color,
            qty,
            maxQty: available,
          },
        ];
      });
      notify(
        qty < requested
          ? `Only ${available} left of ${product.name} — added ${qty}`
          : `${product.name} added to bag`,
      );
      if (opts?.openDrawer !== false) setDrawerOpen(true);
    },
    [notify],
  );

  const remove = useCallback((key: string) => {
    setCart((current) => current.filter((item) => item.key !== key));
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setCart((current) =>
      current.map((item) =>
        item.key === key
          ? {
              ...item,
              qty: Math.max(1, Math.min(item.maxQty ?? 20, 20, qty)),
            }
          : item,
      ),
    );
  }, []);

  const clear = useCallback(() => setCart([]), []);

  const removeWish = useCallback((productId: string) => {
    setWishlist((current) => current.filter((item) => item.productId !== productId));
    notify("Removed from wishlist");
  }, [notify]);

  const toggleWish = useCallback((product: ProductCard) => {
      setWishlist((current) => {
        const exists = current.some((item) => item.productId === product.id);
        if (exists) {
          notify("Removed from wishlist");
          return current.filter((item) => item.productId !== product.id);
        }
        notify("Saved to wishlist");
        return [
          ...current,
          {
            productId: product.id,
            slug: product.slug,
            name: product.name,
            price: product.price,
            image: product.images[0]?.url ?? assetUrl("/images/banners/hero-1.webp"),
          },
        ];
      });
    },
    [notify],
  );

  const value = useMemo<ShopContextValue>(() => {
    const count = cart.reduce((sum, item) => sum + item.qty, 0);
    const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
    return {
      cart,
      wishlist,
      count,
      subtotal,
      drawerOpen,
      setDrawerOpen,
      add,
      remove,
      setQty,
      clear,
      toggleWish,
      removeWish,
      inWish: (id) => wishlist.some((item) => item.productId === id),
      notice,
      notify,
    };
  }, [cart, wishlist, drawerOpen, add, remove, setQty, clear, toggleWish, removeWish, notice, notify]);

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const context = useContext(ShopContext);
  if (!context) throw new Error("useShop must be used inside ShopProvider");
  return context;
}
