import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FaMinus, FaPlus, FaShoppingCart, FaTimes, FaTrash } from 'react-icons/fa';
import { useCartCount } from '../hooks/useCartCount';
import { cartService, resolveMediaUrl } from '../services/api';
import { useLanguage } from '../context/useLanguage';
import './CartDrawer.css';

const CartDrawer = () => {
  const { cartCount, cartItems, cartTotal } = useCartCount();
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState(location.state?.deliveryMethod || 'delivery');
  const isMenuPage =
    location.pathname === '/'
    || location.pathname === '/menu';

  useEffect(() => {
    const openDrawer = () => setIsOpen(true);
    window.addEventListener('openCartDrawer', openDrawer);
    return () => window.removeEventListener('openCartDrawer', openDrawer);
  }, []);

  useEffect(() => {
    const syncDeliveryMethod = (event) => setDeliveryMethod(event.detail);
    window.addEventListener('deliveryMethodUpdated', syncDeliveryMethod);
    return () => window.removeEventListener('deliveryMethodUpdated', syncDeliveryMethod);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  const updateQuantity = (itemId, quantity) => {
    cartService.updateQuantity(itemId, quantity);
  };

  const updateDeliveryMethod = (method) => {
    setDeliveryMethod(method);
    window.dispatchEvent(new CustomEvent('deliveryMethodUpdated', { detail: method }));
  };

  const openCheckout = () => {
    setIsOpen(false);
    navigate('/cart', { state: { deliveryMethod } });
  };

  return (
    <>
      {isMenuPage && cartCount > 0 && (
        <button
          type="button"
          className="floating-cart-bar"
          onClick={() => setIsOpen(true)}
          aria-label={`${t('Checkout Now')}: ${cartCount} ${t('items')}, ETB ${cartTotal.toFixed(2)}`}
        >
          <span className="floating-cart-summary">
            <FaShoppingCart />
            <span>{cartCount} {t('items')}</span>
            <strong>ETB {cartTotal.toFixed(2)}</strong>
          </span>
          <span className="floating-cart-cta">{t('Checkout Now')}</span>
        </button>
      )}

      <div
        className={`cart-drawer-backdrop ${isOpen ? 'is-open' : ''}`}
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
      />
      <aside
        className={`cart-drawer ${isOpen ? 'is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={t('Your Cart')}
        aria-hidden={!isOpen}
        inert={!isOpen}
      >
        <div className="cart-drawer-header">
          <div>
            <span className="cart-drawer-eyebrow">{t('SEWRICA CAFE & RESTAURANT')}</span>
            <h2>{t('Your Cart')} <span>({cartCount})</span></h2>
          </div>
          <button type="button" className="cart-drawer-close" onClick={() => setIsOpen(false)} aria-label={t('Close cart')}>
            <FaTimes />
          </button>
        </div>

        <div className="cart-drawer-items">
          {cartItems.length === 0 ? (
            <div className="cart-drawer-empty">
              <FaShoppingCart />
              <p>{t('Your cart is empty')}</p>
            </div>
          ) : cartItems.map((item) => (
            <article className="cart-drawer-item" key={item.id}>
              {item.image ? (
                <img src={resolveMediaUrl(item.image)} alt="" className="cart-drawer-item-image" />
              ) : (
                <div className="cart-drawer-item-image cart-drawer-item-placeholder"><FaShoppingCart /></div>
              )}
              <div className="cart-drawer-item-details">
                <h3>{item.name}</h3>
                <span>ETB {(item.price * item.quantity).toFixed(2)}</span>
                <div className="cart-drawer-quantity">
                  <button type="button" onClick={() => updateQuantity(item.id, item.quantity - 1)} aria-label={`${t('Decrease quantity')} ${item.name}`}>
                    {item.quantity === 1 ? <FaTrash /> : <FaMinus />}
                  </button>
                  <span>{item.quantity}</span>
                  <button type="button" onClick={() => updateQuantity(item.id, item.quantity + 1)} aria-label={`${t('Increase quantity')} ${item.name}`}>
                    <FaPlus />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="cart-drawer-footer">
          <div className="cart-drawer-fulfillment">
            <span>{t('Order Type')}</span>
            <div className="cart-drawer-toggle" role="group" aria-label={t('Order Type')}>
              <button
                type="button"
                className={deliveryMethod === 'delivery' ? 'selected' : ''}
                aria-pressed={deliveryMethod === 'delivery'}
                onClick={() => updateDeliveryMethod('delivery')}
              >
                {t('Delivery')}
              </button>
              <button
                type="button"
                className={deliveryMethod === 'pickup' ? 'selected' : ''}
                aria-pressed={deliveryMethod === 'pickup'}
                onClick={() => updateDeliveryMethod('pickup')}
              >
                {t('Pickup')}
              </button>
            </div>
          </div>
          <div className="cart-drawer-price-row">
            <span>{t('Subtotal')}</span><span>ETB {cartTotal.toFixed(2)}</span>
          </div>
          <div className="cart-drawer-price-row">
            <span>{deliveryMethod === 'pickup' ? t('Pickup') : t('Delivery Fee')}</span>
            <span>{t('FREE')}</span>
          </div>
          <div className="cart-drawer-total">
            <strong>{t('Total')}</strong><strong>ETB {cartTotal.toFixed(2)}</strong>
          </div>
          <button
            type="button"
            className="cart-drawer-checkout"
            onClick={openCheckout}
            disabled={cartCount === 0}
          >
            {t('Checkout')}
          </button>
          <p className="cart-drawer-guest-note">{t('No account needed to place your order')}</p>
        </div>
      </aside>
    </>
  );
};

export default CartDrawer;
