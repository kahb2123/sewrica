import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStripe, useElements, CardElement } from '@stripe/react-stripe-js';
import { 
  FaShoppingCart, FaTrash, FaPlus, FaMinus, 
  FaArrowLeft, FaArrowRight, FaCreditCard, 
  FaMoneyBill, FaMobile, FaCheckCircle,
  FaMapMarkerAlt, FaPhone, FaUser, FaEnvelope,
  FaClock, FaUtensils, FaRegSmile, FaTruck,
  FaStore, FaRegClock
} from 'react-icons/fa';
import { MdDeliveryDining, MdRestaurantMenu } from 'react-icons/md';
import { RiTakeawayLine } from 'react-icons/ri';
import { toast } from 'react-toastify';
import { orderService, resolveMediaUrl } from '../services/api';
import { stripeConfigured } from '../services/stripe';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/useLanguage';
import { useCartCount } from '../hooks/useCartCount';
import './Cart.css';

const Cart = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const { cartCount: _cartCount, cartTotal: _cartTotal, cartItems: _hookCartItems, refreshCart: _refreshCart } = useCartCount();
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);
  const placingOrderRef = useRef(false);
  
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [customerInfo, setCustomerInfo] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: 'Addis Ababa',
    area: 'Megenagna',
    building: 'Metebaber Building',
    floor: '2nd Floor',
    additionalInfo: '',
    tableNumber: '',
    deliveryMethod: location.state?.deliveryMethod || 'delivery',
    paymentMethod: 'cash',
    deliveryTime: 'asap'
  });

  const [formErrors, setFormErrors] = useState({});
  const [paymentError, setPaymentError] = useState('');

  // ========== IMAGE FIX: Helper function to get correct image URL ==========
  const getImageUrl = (imagePath) => {
    if (!imagePath) {
      return 'https://via.placeholder.com/100x100?text=No+Image';
    }

    return resolveMediaUrl(imagePath) || 'https://via.placeholder.com/100x100?text=No+Image';
  };

  const getCategoryEmoji = (category) => {
    const emojis = {
      'burgers': '🍔',
      'sandwiches': '🥪',
      'pizza': '🍕',
      'wraps': '🌯',
      'traditional': '🍛',
      'fastfood': '🍟',
      'beverages': '☕',
      'desserts': '🍰',
      'fetira': '🥙'
    };
    return emojis[category] || '🍽️';
  };

  useEffect(() => {
    loadCartItems();
  }, []);

  useEffect(() => {
    const syncCartItems = () => {
      try {
        setCartItems(JSON.parse(localStorage.getItem('cart')) || []);
      } catch (error) {
        console.error('Error syncing cart:', error);
        setCartItems([]);
      }
    };

    window.addEventListener('cartUpdated', syncCartItems);
    return () => window.removeEventListener('cartUpdated', syncCartItems);
  }, []);

  useEffect(() => {
    const syncDeliveryMethod = (event) => {
      setCustomerInfo((previous) => ({ ...previous, deliveryMethod: event.detail }));
    };

    window.addEventListener('deliveryMethodUpdated', syncDeliveryMethod);
    return () => window.removeEventListener('deliveryMethodUpdated', syncDeliveryMethod);
  }, []);

  useEffect(() => {
    if (cartItems.length > 0) {
      console.log('Cart items with images:', cartItems.map(item => ({
        name: item.name,
        image: item.image,
        category: item.category,
        fullUrl: getImageUrl(item.image)
      })));
    }
  }, [cartItems]);

  useEffect(() => {
    if (user) {
      setCustomerInfo(prev => ({
        ...prev,
        name: user.name || prev.name,
        email: user.email || prev.email,
        phone: user.phone || prev.phone
      }));
    }
  }, [user]);

  const loadCartItems = () => {
    setLoading(true);
    try {
      const cart = JSON.parse(localStorage.getItem('cart')) || [];
      setCartItems(cart);
    } catch (error) {
      console.error('Error loading cart:', error);
      setCartItems([]);
    } finally {
      setLoading(false);
    }
  };

  const updateQuantity = (itemId, newQuantity) => {
    if (newQuantity < 1) return;
    
    const updatedCart = cartItems.map(item =>
      item.id === itemId ? { ...item, quantity: newQuantity } : item
    );
    
    setCartItems(updatedCart);
    localStorage.setItem('cart', JSON.stringify(updatedCart));
    window.dispatchEvent(new Event('cartUpdated'));
  };

  const removeItem = (itemId) => {
    const updatedCart = cartItems.filter(item => item.id !== itemId);
    setCartItems(updatedCart);
    localStorage.setItem('cart', JSON.stringify(updatedCart));
    window.dispatchEvent(new Event('cartUpdated'));
  };

  const clearCart = () => {
    if (window.confirm(t('Are you sure you want to clear your cart?'))) {
      setCartItems([]);
      localStorage.removeItem('cart');
      window.dispatchEvent(new Event('cartUpdated'));
    }
  };

  const calculateSubtotal = () => {
    return cartItems.reduce((total, item) => total + (item.price * item.quantity), 0);
  };

  const calculateTotal = () => {
    return calculateSubtotal();
  };

  const getItemCount = () => {
    return cartItems.reduce((count, item) => count + item.quantity, 0);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setCustomerInfo({
      ...customerInfo,
      [name]: value
    });
    if (name === 'deliveryMethod') {
      setFormErrors({});
      window.dispatchEvent(new CustomEvent('deliveryMethodUpdated', { detail: value }));
    }
    
    if (formErrors[name]) {
      setFormErrors({
        ...formErrors,
        [name]: null
      });
    }
  };

  const validateForm = () => {
    const errors = {};

    if (customerInfo.deliveryMethod === 'dine-in' && !customerInfo.tableNumber.trim()) {
      errors.tableNumber = t('Table number is required');
    }

    if (customerInfo.deliveryMethod === 'delivery' && !customerInfo.phone.trim()) {
      errors.phone = t('Phone number is required for delivery');
    } else if (customerInfo.phone.trim() && !/^\+?[0-9]{10,15}$/.test(customerInfo.phone.replace(/\s/g, ''))) {
      errors.phone = t('Invalid phone number');
    }

    if (customerInfo.deliveryMethod === 'delivery' && !customerInfo.building.trim()) {
      errors.building = t('Building is required for delivery');
    }
    
    // Validate card payment
    if (customerInfo.paymentMethod === 'card') {
      if (!stripeConfigured) {
        errors.card = t('Card payments are currently unavailable. Please choose another payment method.');
      } else if (!stripe || !elements) {
        errors.card = t('Payment system not initialized. Please refresh the page.');
      } else {
        const cardElement = elements.getElement(CardElement);
        if (!cardElement) {
          errors.card = t('Please enter your card details');
        }
      }
    }
    
    return errors;
  };

  // Handle card payment with Stripe
  const handleCardPayment = async (orderId) => {
    if (!stripe || !elements) {
      throw new Error('Payment system not initialized');
    }

    try {
      const paymentResponse = await orderService.createPaymentIntent(orderId);
      
      if (!paymentResponse.clientSecret) {
        throw new Error('Failed to initialize payment');
      }

      const cardElement = elements.getElement(CardElement);
      
      if (!cardElement) {
        throw new Error('Card information is required');
      }

      const billingDetails = {
        name: customerInfo.name,
        email: customerInfo.email,
        phone: customerInfo.phone,
        address: {
          line1: customerInfo.address || customerInfo.area,
          city: customerInfo.city,
          country: 'ET',
        }
      };

      const { error, paymentIntent } = await stripe.confirmCardPayment(
        paymentResponse.clientSecret,
        {
          payment_method: {
            card: cardElement,
            billing_details: billingDetails
          }
        }
      );

      if (error) {
        throw new Error(error.message);
      }

      if (paymentIntent.status === 'succeeded') {
        await orderService.confirmOrderPayment(orderId, paymentIntent.id);
        navigate(`/order-confirmation/${orderId}`);
        return paymentIntent;
      } else {
        throw new Error('Payment was not successful');
      }
    } catch (error) {
      console.error('Card payment error:', error);
      throw error;
    }
  };

  const handleTeleBirrPayment = (order) => {
    localStorage.removeItem('cart');
    window.dispatchEvent(new Event('cartUpdated'));
    navigate(`/order-confirmation/${order._id}`);
  };

  const handleBankPayment = (order) => {
    localStorage.removeItem('cart');
    window.dispatchEvent(new Event('cartUpdated'));
    navigate(`/order-confirmation/${order._id}`);
  };

  const handleCashPayment = (order) => {
    localStorage.removeItem('cart');
    window.dispatchEvent(new Event('cartUpdated'));
    navigate(`/order-confirmation/${order._id}`);
  };

  const placeOrder = async () => {
    if (placingOrderRef.current) return;

    const errors = validateForm();
    
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      toast.error(t('Please fill in all required information'));
      // Scroll to first error
      const firstError = Object.keys(errors)[0];
      const errorElement = document.querySelector(`[name="${firstError}"]`);
      if (errorElement) {
        errorElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        errorElement.focus();
      }
      return;
    }

    try {
      placingOrderRef.current = true;
      setProcessing(true);
      setPaymentError('');

      const orderData = {
        items: cartItems.map(item => ({
          menuItem: item.id,
          quantity: item.quantity
        })),
        customerInfo: {
          name: customerInfo.name,
          email: customerInfo.email,
          phone: customerInfo.phone,
          address: customerInfo.address,
          city: customerInfo.city,
          area: customerInfo.area,
          building: customerInfo.building,
          floor: customerInfo.floor,
          additionalInfo: customerInfo.additionalInfo,
          tableNumber: customerInfo.tableNumber
        },
        paymentMethod: customerInfo.paymentMethod,
        deliveryMethod: customerInfo.deliveryMethod,
        deliveryTime: customerInfo.deliveryTime,
        specialInstructions: customerInfo.additionalInfo || ''
      };

      console.log('Creating order with data:', orderData);

      const response = await orderService.createOrder(orderData);
      console.log('Order created:', response);
      
      const order = response.order;
      if (response.orderAccessToken) {
        localStorage.setItem(`guestOrderAccess:${order._id}`, response.orderAccessToken);
      }

      switch (customerInfo.paymentMethod) {
        case 'card':
          try {
            await handleCardPayment(order._id);
          } catch (error) {
            setPaymentError(error.message);
            throw error;
          }
          break;
          
        case 'cash':
          handleCashPayment(order);
          break;
          
        case 'tele_birr':
          handleTeleBirrPayment(order);
          break;
          
        case 'bank':
          handleBankPayment(order);
          break;
          
        default:
          toast.error('Invalid payment method');
      }

    } catch (error) {
      console.error('Order placement error:', error);
      toast.error(error.message || error.response?.data?.message || t('Failed to place order. Please try again.'));
    } finally {
      placingOrderRef.current = false;
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="cart-page loading">
        <div className="loader"></div>
        <p>{t('Loading your cart...')}</p>
      </div>
    );
  }

  return (
    <div className="cart-page">
      <div className="container">
        {/* Header */}
        <div className="cart-header">
          <h1 className="cart-title">
            <FaShoppingCart /> {t('Checkout')}
          </h1>
          {!user && (
            <div className="guest-banner">
              <strong>{t('Checkout as guest:')}</strong> {t('No account required. We\'ll use your contact details to confirm and track your order.')}
              <button type="button" className="secondary" onClick={() => navigate('/login?returnTo=/cart&mode=signup')}>
                {t('Create account instead')}
              </button>
            </div>
          )}
        </div>

        {cartItems.length === 0 ? (
          // Empty Cart
          <div className="empty-cart">
            <FaShoppingCart className="empty-cart-icon" />
            <h2>{t('Your cart is empty')}</h2>
            <p>{t("Looks like you haven't added any items to your cart yet.")}</p>
            <div className="empty-cart-actions">
              <Link to="/menu" className="btn-primary">
                <MdRestaurantMenu /> {t('Browse Menu')}
              </Link>
              <Link to="/home" className="btn-secondary">
                <FaArrowLeft /> {t('Go Home')}
              </Link>
            </div>
            <div className="popular-suggestions">
              <h3>{t('Popular Items')}</h3>
              <div className="suggestion-items">
                <div className="suggestion-item" onClick={() => navigate('/menu')}>
                  <FaUtensils /> Sewrica Burger
                </div>
                <div className="suggestion-item" onClick={() => navigate('/menu')}>
                  <FaUtensils /> Beyaynet
                </div>
                <div className="suggestion-item" onClick={() => navigate('/menu')}>
                  <FaUtensils /> Sewrica Pizza
                </div>
              </div>
            </div>
          </div>
        ) : (
          // One-Page Checkout Layout
          <div className="checkout-layout">
            {/* Left Side - Cart Items & Order Summary */}
            <div className="checkout-main">
              <div className="cart-section">
                <h2 className="section-title">
                  <FaShoppingCart /> {t('Your Order')} ({getItemCount()})
                </h2>
                
                <div className="cart-items-list">
                  {cartItems.map(item => (
                    <div key={item.id} className="cart-item">
                      <div className="cart-item-image">
                        {item.image ? (
                          <img 
                            src={getImageUrl(item.image)} 
                            alt={language === 'am' ? item.nameAm || item.name : item.name}
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.style.display = 'none';
                              const parent = e.target.parentNode;
                              const emojiSpan = document.createElement('span');
                              emojiSpan.style.fontSize = '40px';
                              emojiSpan.textContent = getCategoryEmoji(item.category);
                              parent.appendChild(emojiSpan);
                            }}
                          />
                        ) : (
                          <div className="no-image">
                            <span style={{ fontSize: '40px' }}>{getCategoryEmoji(item.category)}</span>
                          </div>
                        )}
                      </div>
                      
                      <div className="cart-item-details">
                        <div className="cart-item-header">
                          <h3 className="cart-item-name">
                            {language === 'am' ? item.nameAm || item.name : item.name}
                          </h3>
                          {language !== 'am' && item.nameAm && (
                            <p className="cart-item-name-am">{item.nameAm}</p>
                          )}
                        </div>
                        
                        <div className="cart-item-meta">
                          <span className="cart-item-price">ETB {item.price}</span>
                          <div className="quantity-control">
                            <button 
                              className="quantity-btn"
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              aria-label={t('Decrease quantity')}
                            >
                              <FaMinus />
                            </button>
                            <span className="quantity-value">{item.quantity}</span>
                            <button 
                              className="quantity-btn"
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                              aria-label={t('Increase quantity')}
                            >
                              <FaPlus />
                            </button>
                          </div>
                        </div>
                      </div>
                      
                      <div className="cart-item-actions">
                        <div className="cart-item-total">
                          <strong>ETB {(item.price * item.quantity).toFixed(2)}</strong>
                        </div>
                        <button 
                          className="remove-btn"
                          onClick={() => removeItem(item.id)}
                          aria-label={t('Remove item')}
                        >
                          <FaTrash />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="cart-actions">
                  <button onClick={clearCart} className="clear-cart-btn">
                    <FaTrash /> {t('Clear Cart')}
                  </button>
                  <Link to="/menu" className="continue-shopping">
                    <FaArrowLeft /> {t('Continue Shopping')}
                  </Link>
                </div>
              </div>

              {/* Order Summary */}
              <div className="order-summary-section">
                <h2 className="section-title">
                  <FaRegClock /> {t('Order Summary')}
                </h2>
                <div className="summary-details">
                  <div className="summary-row">
                    <span>{t('Subtotal')} ({getItemCount()} {t('items')})</span>
                    <span>ETB {calculateSubtotal().toFixed(2)}</span>
                  </div>
                  <div className="summary-row">
                    <span>{customerInfo.deliveryMethod === 'pickup' ? t('Pickup') : t('Delivery Fee')}</span>
                    <span className="free-delivery">{t('FREE')}</span>
                  </div>
                  <div className="summary-row total">
                    <span>{t('Total')}</span>
                    <span>ETB {calculateTotal().toFixed(2)}</span>
                  </div>
                </div>
                
                <div className="delivery-note">
                  <FaRegClock className="note-icon" />
                  <p>
                    {customerInfo.deliveryMethod === 'pickup'
                      ? `${t('Pickup Location')}: ${t('Megenagna, Metebaber Building, 2nd Floor')}`
                      : t('Free delivery • Estimated time: 30-45 minutes')}
                  </p>
                </div>
              </div>
            </div>

            {/* Right Side - Checkout Form & Payment */}
            <div className="checkout-sidebar">
              <div className="checkout-form-card">
                {/* Delivery Method */}
                <div className="form-section">
                  <h3 className="form-section-title">
                    <FaTruck /> {t('Order Type')}
                  </h3>
                  <div className="delivery-method-options">
                    <label className={`method-option ${customerInfo.deliveryMethod === 'delivery' ? 'selected' : ''}`}>
                      <input
                        type="radio"
                        name="deliveryMethod"
                        value="delivery"
                        checked={customerInfo.deliveryMethod === 'delivery'}
                        onChange={handleInputChange}
                      />
                      <div className="method-option-content">
                        <MdDeliveryDining className="method-icon" />
                        <div className="method-info">
                          <strong>{t('Free Delivery')}</strong>
                          <small>{t('Delivered to your door')}</small>
                        </div>
                      </div>
                    </label>
                    
                    <label className={`method-option ${customerInfo.deliveryMethod === 'pickup' ? 'selected' : ''}`}>
                      <input
                        type="radio"
                        name="deliveryMethod"
                        value="pickup"
                        checked={customerInfo.deliveryMethod === 'pickup'}
                        onChange={handleInputChange}
                      />
                      <div className="method-option-content">
                        <RiTakeawayLine className="method-icon" />
                        <div className="method-info">
                          <strong>{t('Pickup')}</strong>
                          <small>{t('Collect from restaurant')}</small>
                        </div>
                      </div>
                    </label>
                    
                    <label className={`method-option ${customerInfo.deliveryMethod === 'dine-in' ? 'selected' : ''}`}>
                      <input
                        type="radio"
                        name="deliveryMethod"
                        value="dine-in"
                        checked={customerInfo.deliveryMethod === 'dine-in'}
                        onChange={handleInputChange}
                      />
                      <div className="method-option-content">
                        <FaUtensils className="method-icon" />
                        <div className="method-info">
                          <strong>{t('Dine-in')}</strong>
                          <small>{t('Eat at our restaurant')}</small>
                        </div>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Contact Information */}
                <div className="form-section">
                  <h3 className="form-section-title">
                    <FaUser /> {t('Contact Information')}
                  </h3>
                  
                  {customerInfo.deliveryMethod !== 'dine-in' && (
                    <div className="form-group">
                      <label>
                        <FaUser /> {t('Full Name')}
                      </label>
                      <input
                        type="text"
                        name="name"
                        value={customerInfo.name}
                        onChange={handleInputChange}
                        className={formErrors.name ? 'error' : ''}
                        placeholder={t('Enter your full name')}
                      />
                      {formErrors.name && <span className="error-message">{formErrors.name}</span>}
                    </div>
                  )}

                  {customerInfo.deliveryMethod === 'dine-in' && (
                    <div className="form-group">
                      <label>
                        <FaUtensils /> {t('Table Number *')}
                      </label>
                      <input
                        type="text"
                        name="tableNumber"
                        value={customerInfo.tableNumber}
                        onChange={handleInputChange}
                        className={formErrors.tableNumber ? 'error' : ''}
                        placeholder={t('Enter your table number')}
                        required
                      />
                      {formErrors.tableNumber && <span className="error-message">{formErrors.tableNumber}</span>}
                    </div>
                  )}

                  <div className="form-row">
                    <div className="form-group">
                      <label>
                        <FaPhone /> {t(customerInfo.deliveryMethod === 'delivery' ? 'Phone Number *' : 'Phone Number')}
                      </label>
                      <input
                        type="tel"
                        name="phone"
                        value={customerInfo.phone}
                        onChange={handleInputChange}
                        className={formErrors.phone ? 'error' : ''}
                        placeholder="+251 911 234 567"
                        required={customerInfo.deliveryMethod === 'delivery'}
                      />
                      {formErrors.phone && <span className="error-message">{formErrors.phone}</span>}
                    </div>
                    
                    <div className="form-group">
                      <label>
                        <FaEnvelope /> {t('Email Address')}
                      </label>
                      <input
                        type="email"
                        name="email"
                        value={customerInfo.email}
                        onChange={handleInputChange}
                        className={formErrors.email ? 'error' : ''}
                        placeholder="your@email.com"
                      />
                      {formErrors.email && <span className="error-message">{formErrors.email}</span>}
                    </div>
                  </div>
                </div>

                {/* Delivery Address - Conditional */}
                {customerInfo.deliveryMethod === 'delivery' && (
                  <div className="form-section">
                    <h3 className="form-section-title">
                      <FaMapMarkerAlt /> {t('Delivery Address')}
                    </h3>
                    
                    <div className="form-row">
                      <div className="form-group">
                        <label>{t('Area')}</label>
                        <input
                          type="text"
                          name="area"
                          value={customerInfo.area}
                          onChange={handleInputChange}
                          placeholder={t('e.g., Megenagna')}
                        />
                      </div>
                      <div className="form-group">
                        <label>{t('Building *')}</label>
                        <input
                          type="text"
                          name="building"
                          value={customerInfo.building}
                          onChange={handleInputChange}
                          className={formErrors.building ? 'error' : ''}
                          placeholder={t('Building name')}
                          required
                        />
                        {formErrors.building && <span className="error-message">{formErrors.building}</span>}
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label>{t('Floor/Office')}</label>
                        <input
                          type="text"
                          name="floor"
                          value={customerInfo.floor}
                          onChange={handleInputChange}
                          placeholder={t('e.g., 2nd Floor')}
                        />
                      </div>
                      <div className="form-group">
                        <label>{t('City')}</label>
                        <input
                          type="text"
                          name="city"
                          value={customerInfo.city}
                          onChange={handleInputChange}
                          placeholder={t('Addis Ababa')}
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label>{t('Additional Information')}</label>
                      <textarea
                        name="additionalInfo"
                        value={customerInfo.additionalInfo}
                        onChange={handleInputChange}
                        placeholder={t('Landmarks, gate number, special instructions...')}
                        rows="3"
                      ></textarea>
                    </div>
                  </div>
                )}

                {/* Pickup Info */}
                {customerInfo.deliveryMethod === 'pickup' && (
                  <div className="form-section pickup-info">
                    <h3 className="form-section-title">
                      <FaStore /> {t('Pickup Location')}
                    </h3>
                    <p><FaMapMarkerAlt /> {t('Megenagna, Metebaber Building, 2nd Floor')}</p>
                    <p>{t('Please bring your ID when picking up your order.')}</p>
                  </div>
                )}

                {/* Payment Method */}
                <div className="form-section">
                  <h3 className="form-section-title">
                    <FaCreditCard /> {t('Payment Method')}
                  </h3>
                  
                  <div className="payment-options">
                    <label className={`payment-option ${customerInfo.paymentMethod === 'cash' ? 'selected' : ''}`}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="cash"
                        checked={customerInfo.paymentMethod === 'cash'}
                        onChange={handleInputChange}
                      />
                      <FaMoneyBill className="payment-icon" />
                      <div className="payment-info">
                        <strong>{t('Cash on Delivery')}</strong>
                        <small>{t('Pay when you receive your order')}</small>
                      </div>
                    </label>

                    <label className={`payment-option ${customerInfo.paymentMethod === 'card' ? 'selected' : ''}`}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="card"
                        checked={customerInfo.paymentMethod === 'card'}
                        onChange={handleInputChange}
                      />
                      <FaCreditCard className="payment-icon" />
                      <div className="payment-info">
                        <strong>{t('Credit / Debit Card')}</strong>
                        <small>{t('Pay securely with Stripe')}</small>
                      </div>
                    </label>

                    <label className={`payment-option ${customerInfo.paymentMethod === 'tele_birr' ? 'selected' : ''}`}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="tele_birr"
                        checked={customerInfo.paymentMethod === 'tele_birr'}
                        onChange={handleInputChange}
                      />
                      <FaMobile className="payment-icon" />
                      <div className="payment-info">
                        <strong>{t('Tele Birr')}</strong>
                        <small>{t('Pay using Tele Birr mobile money')}</small>
                      </div>
                    </label>

                    <label className={`payment-option ${customerInfo.paymentMethod === 'bank' ? 'selected' : ''}`}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="bank"
                        checked={customerInfo.paymentMethod === 'bank'}
                        onChange={handleInputChange}
                      />
                      <FaCreditCard className="payment-icon" />
                      <div className="payment-info">
                        <strong>{t('Bank Transfer')}</strong>
                        <small>{t('Transfer to our business account')}</small>
                      </div>
                    </label>
                  </div>

                  {/* Card Payment Section */}
                  {customerInfo.paymentMethod === 'card' && (
                    <div className="card-payment-section">
                      <h4>{t('Card Details')}</h4>
                      <div className="card-element-container">
                        <CardElement 
                          options={{
                            style: {
                              base: {
                                fontSize: '16px',
                                color: '#424770',
                                '::placeholder': {
                                  color: '#aab7c4',
                                },
                              },
                              invalid: {
                                color: '#9e2146',
                              },
                            },
                          }}
                        />
                      </div>
                      
                      <div className="test-card-hint">
                        <p>{t('Test Card: 4242 4242 4242 4242 | Any future date | Any CVC')}</p>
                      </div>

                      {paymentError && (
                        <div className="payment-error-message">
                          <p>{paymentError}</p>
                        </div>
                      )}

                      {formErrors.card && (
                        <div className="payment-error-message">
                          <p>{formErrors.card}</p>
                        </div>
                      )}

                      <p className="secure-note">
                        🔒 {t('Your payment information is secure and encrypted by Stripe')}
                      </p>
                    </div>
                  )}

                  {/* Tele Birr Instructions */}
                  {customerInfo.paymentMethod === 'tele_birr' && (
                    <div className="payment-instructions">
                      <h4>{t('Tele Birr Payment Instructions:')}</h4>
                      <ol>
                        <li>{t('Dial *127# on your mobile')}</li>
                        <li>{t('Select "Payment"')}</li>
                        <li>{t('Enter business number:')} <strong>+251911234567</strong></li>
                        <li>{t('Enter amount:')} <strong>ETB {calculateTotal().toFixed(2)}</strong></li>
                        <li>{t('Enter your PIN to confirm')}</li>
                        <li>{t("You'll receive a confirmation SMS")}</li>
                      </ol>
                      <p className="note">{t("After payment, we'll confirm your order via SMS")}</p>
                    </div>
                  )}

                  {/* Bank Transfer Instructions */}
                  {customerInfo.paymentMethod === 'bank' && (
                    <div className="payment-instructions">
                      <h4>{t('Bank Transfer Details:')}</h4>
                      <p><strong>{t('Bank:')}</strong> Commercial Bank of Ethiopia</p>
                      <p><strong>{t('Account Name:')}</strong> SEWRICA Cafe</p>
                      <p><strong>{t('Account Number:')}</strong> 1000123456789</p>
                      <p><strong>{t('Amount:')}</strong> ETB {calculateTotal().toFixed(2)}</p>
                      <p className="note">{t('Please include your order number as reference')}</p>
                    </div>
                  )}
                </div>

                {/* Place Order Button */}
                <div className="place-order-section">
                  <button 
                    onClick={placeOrder} 
                    className={`place-order-btn ${processing ? 'processing' : ''}`}
                    disabled={processing || (customerInfo.paymentMethod === 'card' && !stripe)}
                  >
                    {processing ? (
                      <>
                        <span className="spinner"></span>
                        {t('Processing...')}
                      </>
                    ) : (
                      <>
                        {t('Place Order')} <FaRegSmile />
                        <span className="order-total">ETB {calculateTotal().toFixed(2)}</span>
                      </>
                    )}
                  </button>
                  
                  <p className="secure-checkout-note">
                    <FaCheckCircle /> {t(customerInfo.deliveryMethod === 'pickup'
                      ? 'Secure checkout • Pickup at restaurant • Easy returns'
                      : 'Secure checkout • Free delivery • Easy returns')}
                  </p>
                </div>
              </div>

              {/* Order Review Sidebar (collapsible on mobile) */}
              <div className="order-review-card">
                <div className="order-review-header">
                  <h3>{t('Order Review')}</h3>
                </div>
                <div className="review-items">
                  {cartItems.map(item => (
                    <div key={item.id} className="review-item">
                      <div className="review-item-info">
                        <span className="review-item-name">
                          {language === 'am' ? item.nameAm || item.name : item.name} x{item.quantity}
                        </span>
                        <span className="review-item-price">
                          ETB {(item.price * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="review-totals">
                  <div className="review-total-row">
                    <span>{t('Subtotal')}</span>
                    <span>ETB {calculateSubtotal().toFixed(2)}</span>
                  </div>
                  <div className="review-total-row">
                    <span>{customerInfo.deliveryMethod === 'pickup' ? t('Pickup') : t('Delivery')}</span>
                    <span className="free-delivery">{t('FREE')}</span>
                  </div>
                  <div className="review-total-row grand-total">
                    <span>{t('Total')}</span>
                    <span>ETB {calculateTotal().toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Cart;