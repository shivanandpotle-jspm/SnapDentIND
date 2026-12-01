import { createContext, useContext, useState, useEffect } from 'react';
import { getProfile, logoutUser } from '../api/auth.js';
import { setAuthToken } from '../api/client.js';
import { addToCart, getCart } from '../api/cart.js';
import { updateStore } from '../store.js';

const AuthContext = createContext(null);

const clearAllAppStorage = () => {
  try {
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('snapdent_')) {
        localStorage.removeItem(key);
      }
    });
  } catch (e) {}
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Attempt session restore exclusively via HttpOnly cookie + /auth/me
    getProfile()
      .then((data) => {
        if (data?.user) {
          setUser(data.user);
        }
      })
      .catch(() => {
        setAuthToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const syncGuestCartToAccount = async () => {
    try {
      const savedGuestCart = JSON.parse(localStorage.getItem('snapdent_cart') || '[]');
      if (Array.isArray(savedGuestCart) && savedGuestCart.length > 0) {
        for (const item of savedGuestCart) {
          if (item?.id) {
            await addToCart(item.id, item.qty || 1, item.variant || '', item.note || '').catch(() => {});
          }
        }
      }
      const serverCart = await getCart().catch(() => null);
      if (serverCart?.cart) {
        updateStore('cart', serverCart.cart);
      }
    } catch (e) {}
  };

  const login = async (token, userData) => {
    // Store token only in JS memory (backend also sets HttpOnly cookie); never persist JWT/admin flag to localStorage
    setAuthToken(token);
    setUser(userData);
    if (userData?.role === 'customer') {
      await syncGuestCartToAccount();
    }
  };

  const logout = () => {
    logoutUser().catch(() => {});
    setAuthToken(null);
    clearAllAppStorage();
    updateStore('cart', []);
    updateStore('appliedDiscount', null);
    setUser(null);
  };

  const isAuthenticated = !!user;
  const isAdmin = user?.role === 'admin';
  const isSuperAdmin = user?.role === 'admin' && user?.adminRole === 'super_admin';
  const isVendor = user?.role === 'vendor';

  const defaultVendorPerms = ['product:create', 'product:view', 'product:update'];

  const hasPermission = (perm) => {
    if (!user) return false;
    if (isSuperAdmin) return true;
    if (user.role === 'admin') {
      const perms = Array.isArray(user.permissions) ? user.permissions : [];
      return perms.includes(perm);
    }
    const perms = user.permissions?.length > 0 ? user.permissions : (user.role === 'vendor' ? defaultVendorPerms : []);
    return perms.includes(perm);
  };

  const hasAnyPermission = (...perms) => {
    if (!perms || perms.length === 0) return true;
    return perms.some((p) => hasPermission(p));
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isAuthenticated, isAdmin, isSuperAdmin, isVendor, hasPermission, hasAnyPermission, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
