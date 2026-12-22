// src/context/SocketContext.jsx
import React, { createContext, useContext, useEffect, useState } from 'react';
import io from 'socket.io-client';
import { useAuth } from './AuthContext';
import { toast } from 'react-toastify';

const SocketContext = createContext();
const API_URL = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
const getSocketUrl = () => {
  if (import.meta.env.PROD) {
    return 'https://sewrica.com';
  }

  if (import.meta.env.VITE_SOCKET_URL
    && !import.meta.env.VITE_SOCKET_URL.includes('intuitive-youth-production-d56f17f0')) {
    return import.meta.env.VITE_SOCKET_URL;
  }

  if (API_URL && !API_URL.includes('intuitive-youth-production-d56f17f0')) {
    return API_URL.replace(/\/api$/, '');
  }

  return import.meta.env.PROD
    ? 'https://sewrica-production.up.railway.app'
    : 'http://localhost:5000';
};
const SOCKET_URL = getSocketUrl();
const SOCKET_PATH = import.meta.env.VITE_SOCKET_PATH || '/api/socket.io';

// The provider and its consumer hook intentionally share this context module.
// eslint-disable-next-line react-refresh/only-export-components
export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    console.log('🔌 Attempting to connect to socket at:', SOCKET_URL);

    // Check if backend is reachable first (optional, can remove if causing issues)
    fetch(`${SOCKET_URL}/api/health`)
      .then(res => res.json())
      .then(data => {
        console.log('✅ Backend health check passed:', data);
      })
      .catch(err => {
        console.warn('⚠️ Backend health check failed:', err.message);
      });

    const newSocket = io(SOCKET_URL, {
      withCredentials: true,
      path: SOCKET_PATH,
      transports: import.meta.env.PROD ? ['polling'] : ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      forceNew: true
    });

    newSocket.on('connect', () => {
      console.log('🔌 Socket connected:', newSocket.id);
      setConnected(true);
      setReconnecting(false);

      if (user && user._id) {
        const userRole = user.role?.toLowerCase();
        console.log('Registering user with role:', userRole);
        
        if (userRole === 'admin') {
          newSocket.emit('register-admin', user._id);
          console.log('👑 Admin registered');
        } else if (userRole === 'cook' || userRole === 'chef') {
          newSocket.emit('register-chef', user._id);
          console.log('👨‍🍳 Chef registered');
        } else if (userRole === 'delivery') {
          newSocket.emit('register-delivery', user._id);
          console.log('🚚 Delivery registered');
        } else if (userRole === 'waiter') {
          newSocket.emit('register-waiter', user._id);
          console.log('🧑‍🍽️ Waiter registered');
        } else if (userRole === 'cashier') {
          newSocket.emit('register-cashier', user._id);
          console.log('💰 Cashier registered');
        } else if (userRole === 'customer') {
          newSocket.emit('register-customer', user._id);
          console.log('👤 Customer registered');
        }
      }
    });

    newSocket.on('disconnect', (reason) => {
      console.log('🔌 Socket disconnected:', reason);
      setConnected(false);
      
      if (reason === 'io server disconnect') {
        newSocket.connect();
      }
    });

    newSocket.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);
      setConnected(false);
    });

    newSocket.on('reconnecting', (attemptNumber) => {
      console.log(`🔄 Reconnection attempt ${attemptNumber}`);
      setReconnecting(true);
      setConnected(false);
    });

    newSocket.on('reconnect', (attemptNumber) => {
      console.log(`✅ Socket reconnected after ${attemptNumber} attempts`);
      setConnected(true);
      setReconnecting(false);
    });

    newSocket.on('reconnect_failed', () => {
      console.error('❌ Failed to reconnect after all attempts');
      setReconnecting(false);
      toast.error('Connection lost. Please refresh the page.');
    });

// eslint-disable-next-line react-hooks/set-state-in-effect
    setSocket(newSocket);

    return () => {
      if (newSocket) {
        newSocket.disconnect();
      }
    };
  }, [user]);

  const registerOrder = (orderId) => {
    if (socket && connected) {
      socket.emit('register-order', orderId);
      console.log(`📦 Registered for order updates: ${orderId}`);
    }
  };

  const onOrderStatusUpdate = (callback) => {
    if (socket) {
      socket.on('order-status-updated', (data) => {
        console.log('📢 Order status update received:', data);
        
        const statusMessages = {
          confirmed: '✅ Your order has been accepted!',
          cancelled: '❌ Your order has been cancelled',
          ready: '🍽️ Your order is ready!',
          delivered: '🚚 Your order has been delivered!',
          preparing: '👨‍🍳 Your order is being prepared!',
          'out-for-delivery': '🛵 Your order is out for delivery!'
        };
        
        const message = statusMessages[data.status] || `Order status: ${data.status}`;
        
        if (data.status === 'confirmed' || data.status === 'ready' || data.status === 'delivered') {
          toast.success(message);
        } else if (data.status === 'cancelled') {
          toast.error(message);
        } else {
          toast.info(message);
        }
        
        callback(data);
      });
    }
  };

  const onNewOrder = (callback) => {
    if (socket) {
      const handleNewOrder = (data) => {
        console.log('📢 New order received:', data);
        callback(data);
      };
      socket.on('new-order', handleNewOrder);
      return () => socket.off('new-order', handleNewOrder);
    }
    return undefined;
  };

  const onOrderAssigned = (callback) => {
    if (socket) {
      const handleOrderAssigned = (data) => {
        console.log('📢 Order assigned:', data);
        toast.info(`New task: Order #${data.orderNumber} assigned to you`);
        callback(data);
      };
      socket.on('order-assigned', handleOrderAssigned);
      return () => socket.off('order-assigned', handleOrderAssigned);
    }
    return undefined;
  };

  const onStaffTaskAssigned = (callback) => {
    if (socket) {
      const handleStaffTaskAssigned = (data) => callback(data);
      socket.on('staff-task-assigned', handleStaffTaskAssigned);
      return () => socket.off('staff-task-assigned', handleStaffTaskAssigned);
    }
    return undefined;
  };

  const onChefAccepted = (callback) => {
    if (socket) {
      socket.on('chef-accepted', (data) => {
        console.log('👨‍🍳 Chef accepted order:', data);
        toast.success(`Chef ${data.chefName} accepted order #${data.orderNumber}`);
        callback(data);
      });
    }
  };

  const onOrderReady = (callback) => {
    if (socket) {
      const handleOrderReady = (data) => {
        console.log('✅ Order ready:', data);
        toast.success(`Order #${data.orderNumber} is ready for delivery`);
        callback(data);
      };
      socket.on('order-ready', handleOrderReady);
      return () => socket.off('order-ready', handleOrderReady);
    }
    return undefined;
  };

  const onDeliveryAccepted = (callback) => {
    if (socket) {
      socket.on('delivery-accepted', (data) => {
        console.log('🚚 Delivery accepted:', data);
        toast.success(`${data.deliveryName} accepted delivery for order #${data.orderNumber}`);
        callback(data);
      });
    }
  };

  const onOrderDelivered = (callback) => {
    if (socket) {
      socket.on('order-delivered', (data) => {
        console.log('🎉 Order delivered:', data);
        toast.success(`Order #${data.orderNumber} has been delivered`);
        callback(data);
      });
    }
  };

  const onPaymentCompleted = (callback) => {
    if (socket) {
      socket.on('payment-completed', (data) => {
        console.log('💰 Payment completed:', data);
        toast.success(`Payment received for order #${data.orderNumber}`);
        callback(data);
      });
    }
  };

  const removeListeners = () => {
    if (socket) {
      socket.off('order-status-updated');
      socket.off('new-order');
      socket.off('order-assigned');
      socket.off('chef-accepted');
      socket.off('order-ready');
      socket.off('delivery-accepted');
      socket.off('order-delivered');
      socket.off('payment-completed');
    }
  };

  const value = {
    socket,
    connected,
    reconnecting,
    registerOrder,
    onOrderStatusUpdate,
    onNewOrder,
    onOrderAssigned,
    onStaffTaskAssigned,
    onChefAccepted,
    onOrderReady,
    onDeliveryAccepted,
    onOrderDelivered,
    onPaymentCompleted,
    removeListeners
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};