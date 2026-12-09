import { useState, useEffect } from 'react';

const getInitialCartData = () => {
  try {
    const cart = localStorage.getItem('cart');
    if (cart) {
      const parsedCart = JSON.parse(cart);
      if (Array.isArray(parsedCart)) {
        const count = parsedCart.reduce((total, item) => total + (item?.quantity || 1), 0);
        const total = parsedCart.reduce((sum, item) => sum + (item?.price || 0) * (item?.quantity || 1), 0);
        return { count, items: parsedCart, total };
      }
    }
  } catch (error) {
    console.error('Error reading cart:', error);
  }
  return { count: 0, items: [], total: 0 };
};

export const useCartCount = () => {
  const initialData = getInitialCartData();
  const [cartCount, setCartCount] = useState(initialData.count);
  const [cartItems, setCartItems] = useState(initialData.items);
  const [cartTotal, setCartTotal] = useState(initialData.total);

  const updateCartData = () => {
    const data = getInitialCartData();
    setCartCount(data.count);
    setCartItems(data.items);
    setCartTotal(data.total);
  };

  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'cart') {
        updateCartData();
      }
    };

    const handleCartUpdate = () => {
      updateCartData();
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('cartUpdated', handleCartUpdate);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('cartUpdated', handleCartUpdate);
    };
  }, []);

  return { cartCount, cartItems, cartTotal, refreshCart: updateCartData };
};
