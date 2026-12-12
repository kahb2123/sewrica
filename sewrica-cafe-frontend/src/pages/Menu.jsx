import React, { useState, useEffect } from 'react';
import { 
  FaClock, FaStar, FaStarHalfAlt, FaRegStar, 
  FaLeaf, FaSearch, FaFilter, FaShoppingCart,
  FaTimes, FaPlus, FaMinus, FaHamburger, 
  FaBreadSlice, FaPepperHot, FaUtensils, FaCoffee,
  FaGlassWhiskey, FaCheck, FaRegClock, FaExclamationTriangle,
  FaTruck, FaStore, FaCheckCircle, FaArrowRight
} from 'react-icons/fa';
import { GiMeat, GiBowlOfRice, GiChickenLeg } from 'react-icons/gi';
import { MdLocalPizza } from 'react-icons/md';
import { IoFastFoodOutline } from 'react-icons/io5';
import { RiTakeawayLine, RiRestaurantLine } from 'react-icons/ri';
import { LuClock as Clock, LuFlame as Flame } from 'react-icons/lu';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { menuService, UPLOADS_URL } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import { useLanguage } from '../context/useLanguage';
import { useCartCount } from '../hooks/useCartCount';
import './Menu.css';

const readCartQuantities = () => {
  try {
    const cart = JSON.parse(localStorage.getItem('cart')) || [];
    return cart.reduce((quantities, cartItem) => {
      if (cartItem && cartItem.id) {
        quantities[cartItem.id] = cartItem.quantity || 0;
      }
      return quantities;
    }, {});
  } catch {
    return {};
  }
};

const Menu = () => {
  const { language, t } = useLanguage();
  const { cartCount, cartTotal } = useCartCount();
  const [menuItems, setMenuItems] = useState([]);
  const [filteredItems, setFilteredItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState(
    () => new URLSearchParams(window.location.search).get('category') || 'all'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [cartQuantities, setCartQuantities] = useState({});
  const [showFilters, setShowFilters] = useState(false);
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState({
    vegetarian: false,
    spicy: false,
    signature: false,
    availableOnly: true,
    minPrice: '',
    maxPrice: ''
  });
  const [imageErrors, setImageErrors] = useState({});
  const [apiError, setApiError] = useState(false);
  const menuPagination = usePagination(
    filteredItems,
    10,
    `${activeCategory}|${searchTerm}|${JSON.stringify(filters)}`
  );
  const displayedCategories = [...new Set([...categories, 'soft-drinks', 'hot-drinks'])];
  // Unique categories actually present in the loaded items, in dropdown order.
  const menuCategories = [...new Set(menuItems.map(item => item.category).filter(Boolean))];
  const pillCategories = [...new Set([
    ...displayedCategories.filter(category => menuCategories.includes(category)),
    ...menuCategories.filter(category => !displayedCategories.includes(category))
  ])];
  const getLocalizedItemName = (item) => (
    language === 'am' ? item.nameAm || item.name : item.name
  );
  const getLocalizedPrepTime = (prepTime) => (
    language === 'am' ? prepTime.replace(/\bmin\b/gi, t('minutes')) : prepTime
  );
  const isBeverageItem = (item) => {
    const category = (item.category || '').toLowerCase();
    if (/beverage|drink|bottled|water|soda|juice|cola/.test(category)) {
      return true;
    }
    const name = (item.name || '').toLowerCase();
    return /bottled water|water bottle|bottled drink|soft drink|\bsoda\b|\bcola\b/.test(name);
  };
  const syncCartQuantities = () => setCartQuantities(readCartQuantities());

  useEffect(() => {
    fetchMenuItems();
    fetchCategories();
  }, []);

  // Reset image errors when filters change
  useEffect(() => {
    setImageErrors({});
  }, [activeCategory, searchTerm, filters]);

  // Keep per-item cart quantities in sync for the card steppers
  useEffect(() => {
    setCartQuantities(readCartQuantities());
    const handleCartUpdated = () => setCartQuantities(readCartQuantities());
    window.addEventListener('cartUpdated', handleCartUpdated);
    return () => window.removeEventListener('cartUpdated', handleCartUpdated);
  }, []);

  const fetchMenuItems = async () => {
    setLoading(true);
    setApiError(false);
    
    try {
      console.log('Fetching menu items...');
      // Pass any active filters to the API
      const response = await menuService.getAllItems({ ...filters, includeUnavailable: true });
      console.log('API Response:', response);
      
      // Handle the response structure from your API
      let items = [];
      
      // Your API returns { success: true, count: 6, data: [...] }
      if (response && response.success && response.data) {
        items = response.data;
        console.log('Items from API:', items);
      } else if (Array.isArray(response)) {
        items = response;
      } else if (response && response.data) {
        items = Array.isArray(response.data) ? response.data : 
               (response.data.data ? response.data.data : []);
      }

      if (items && items.length > 0) {
        // Process the items with proper defaults
        const processedItems = items.map(item => ({
          ...item,
          _id: item._id || item.id,
          name: item.name || 'Unknown Item',
          // Make Amharic fields optional
          nameAm: item.nameAm || '',
          description: item.description || 'No description available',
          fullDescription: item.fullDescription || item.description || 'No detailed description available',
          price: item.price || 0,
          category: item.category || 'other',
          image: item.image || null,
          rating: item.rating || 4.0,
          spiceLevel: item.spiceLevel || 'Mild',
          prepTime: item.prepTime || '15-20 min',
          isVegetarian: item.isVegetarian || false,
          isSpicy: item.isSpicy || false,
          isSignature: item.isSignature || false,
          isAvailable: item.isAvailable !== undefined ? item.isAvailable : true,
          // Handle ingredients (might be stored as comma-separated string or array)
          ingredients: item.ingredients ? (
            Array.isArray(item.ingredients) ? item.ingredients : 
            (typeof item.ingredients === 'string' ? item.ingredients.split(',').map(i => i.trim()) : ['Ingredients not specified'])
          ) : ['Ingredients information coming soon'],
          available: item.isAvailable !== undefined ? item.isAvailable : true
        }));

        setMenuItems(processedItems);
        setFilteredItems(processedItems);
        
        toast.success(`${processedItems.length} ${t('menu items loaded')}`);
      } else {
        console.log('No items found in API response');
        setMenuItems([]);
        setFilteredItems([]);
        toast.info(t('No menu items available'));
      }
    } catch (error) {
      console.error('Error fetching menu:', error);
      setApiError(true);
      toast.error(t('Failed to load menu'));
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await menuService.getAllCategories();
      if (response && response.data) {
        setCategories(Array.isArray(response.data) ? response.data : []);
      } else if (Array.isArray(response)) {
        setCategories(response);
      }
    } catch (error) {
      console.error('Error fetching categories:', error);
      // Extract categories from menu items if API fails
      if (menuItems.length > 0) {
        const uniqueCategories = [...new Set(menuItems.map(item => item.category))];
        setCategories(uniqueCategories.filter(Boolean));
      }
    }
  };

  useEffect(() => {
    if (menuItems.length > 0) {
      filterItems();
    }
  }, [activeCategory, searchTerm, filters, menuItems]);

  const filterItems = () => {
    let filtered = [...menuItems];

    // Filter by category
    if (activeCategory !== 'all') {
      filtered = filtered.filter(item => item.category === activeCategory);
    }

    // Filter by search term
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(item => 
        item.name.toLowerCase().includes(term) ||
        (item.nameAm && item.nameAm.toLowerCase().includes(term)) ||
        (item.description && item.description.toLowerCase().includes(term))
      );
    }

    // Filter by vegetarian
    if (filters.vegetarian) {
      filtered = filtered.filter(item => item.isVegetarian);
    }

    // Filter by spicy
    if (filters.spicy) {
      filtered = filtered.filter(item => item.isSpicy);
    }

    // Filter by signature
    if (filters.signature) {
      filtered = filtered.filter(item => item.isSignature);
    }

    if (filters.availableOnly) {
      filtered = filtered.filter(item => item.isAvailable);
    }

    // Filter by price range
    if (filters.minPrice) {
      filtered = filtered.filter(item => item.price >= Number(filters.minPrice));
    }
    if (filters.maxPrice) {
      filtered = filtered.filter(item => item.price <= Number(filters.maxPrice));
    }

    // With "All" selected and no search, show signature/prepared dishes first
    // and bottled water/beverages last (stable sort keeps menu order within each group).
    if (activeCategory === 'all' && !searchTerm.trim()) {
      const priorityTier = (item) => (isBeverageItem(item) ? 2 : (item.isSignature ? 0 : 1));
      filtered.sort((a, b) => priorityTier(a) - priorityTier(b));
    }

    setFilteredItems(filtered);
  };

  // UPDATED: Image URL helper function for Cloudinary + local fallback
  const getImageUrl = (image) => {
    if (!image) return null;
    
    console.log('Original image path:', image);
    
    // If it's already a full URL (Cloudinary or other)
    if (image.startsWith('http')) {
      console.log('Using full URL:', image);
      return image;
    }
    
    // If it's default-food.jpg, return null to show fallback
    if (image === 'default-food.jpg') {
      console.log('Default image, using fallback');
      return null;
    }
    
    // Check if it's a Cloudinary URL without protocol (rare case)
    if (image.includes('res.cloudinary.com')) {
      const fullUrl = `https:${image}`;
      console.log('Converted to HTTPS URL:', fullUrl);
      return fullUrl;
    }
    
    // For backward compatibility - local uploads
    // This is only for existing local images
    const localUrl = `${UPLOADS_URL}/${image}`;
    console.log('Using local URL:', localUrl);
    return localUrl;
  };

  const handleItemClick = (item) => {
    setSelectedItem(item);
    setQuantity(1);
    setSpecialInstructions('');
    setShowModal(true);
    document.body.style.overflow = 'hidden';
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedItem(null);
    setQuantity(1);
    setSpecialInstructions('');
    document.body.style.overflow = 'unset';
  };

  const addToCart = (item) => {
    try {
      const cart = JSON.parse(localStorage.getItem('cart')) || [];
      
      const existingItemIndex = cart.findIndex(i => i.id === item._id);
      const notes = specialInstructions.trim();
      
      if (existingItemIndex >= 0) {
        cart[existingItemIndex].quantity += quantity;
        if (notes) {
          cart[existingItemIndex].specialInstructions = notes;
        }
        toast.info(`${t('Updated cart quantity for')} ${getLocalizedItemName(item)}`);
      } else {
        cart.push({
          id: item._id,
          name: item.name,
          nameAm: item.nameAm,
          price: item.price,
          image: item.image,
          quantity: quantity,
          category: item.category,
          ...(notes ? { specialInstructions: notes } : {})
        });
        toast.success(`${getLocalizedItemName(item)} ${t('added to cart')}`);
      }
      
      localStorage.setItem('cart', JSON.stringify(cart));
      syncCartQuantities();
      window.dispatchEvent(new Event('cartUpdated'));
      closeModal();
      
    } catch (error) {
      console.error('Error adding to cart:', error);
      toast.error(t('Failed to add item to cart'));
    }
  };

  const quickAddToCart = (item, e) => {
    e.stopPropagation();
    
    try {
      const cart = JSON.parse(localStorage.getItem('cart')) || [];
      
      const existingItemIndex = cart.findIndex(i => i.id === item._id);
      
      if (existingItemIndex >= 0) {
        cart[existingItemIndex].quantity += 1;
        toast.info(`${t('Updated cart quantity for')} ${getLocalizedItemName(item)}`);
      } else {
        cart.push({
          id: item._id,
          name: item.name,
          nameAm: item.nameAm,
          price: item.price,
          image: item.image,
          quantity: 1,
          category: item.category
        });
        toast.success(`${getLocalizedItemName(item)} ${t('added to cart')}`);
      }
      
      localStorage.setItem('cart', JSON.stringify(cart));
      syncCartQuantities();
      window.dispatchEvent(new Event('cartUpdated'));
      
    } catch (error) {
      console.error('Error adding to cart:', error);
      toast.error(t('Failed to add item to cart'));
    }
  };

  const updateCartItemQuantity = (item, nextQuantity) => {
    try {
      const cart = JSON.parse(localStorage.getItem('cart')) || [];
      const existingItemIndex = cart.findIndex(i => i.id === item._id);

      if (nextQuantity <= 0) {
        if (existingItemIndex >= 0) {
          cart.splice(existingItemIndex, 1);
        }
      } else if (existingItemIndex >= 0) {
        cart[existingItemIndex].quantity = nextQuantity;
      } else {
        cart.push({
          id: item._id,
          name: item.name,
          nameAm: item.nameAm,
          price: item.price,
          image: item.image,
          quantity: nextQuantity,
          category: item.category
        });
      }

      localStorage.setItem('cart', JSON.stringify(cart));
      syncCartQuantities();
      window.dispatchEvent(new Event('cartUpdated'));
    } catch (error) {
      console.error('Error updating cart quantity:', error);
      toast.error(t('Failed to update cart'));
    }
  };

  const renderStars = (rating) => {
    const stars = [];
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 >= 0.5;

    for (let i = 0; i < fullStars; i++) {
      stars.push(<FaStar key={`full-${i}`} className="star-filled" />);
    }
    if (hasHalfStar) {
      stars.push(<FaStarHalfAlt key="half" className="star-half" />);
    }
    for (let i = stars.length; i < 5; i++) {
      stars.push(<FaRegStar key={`empty-${i}`} className="star-empty" />);
    }
    return stars;
  };

  const getCategoryIcon = (category) => {
    switch(category?.toLowerCase()) {
      case 'burgers': return <FaHamburger />;
      case 'sandwiches': return <FaBreadSlice />;
      case 'fastfood': return <IoFastFoodOutline />;
      case 'pizza': return <MdLocalPizza />;
      case 'wraps': return <RiTakeawayLine />;
      case 'appetizers': return <GiMeat />;
      case 'beverages': return <FaCoffee />;
      case 'hot-drinks': return <FaCoffee />;
      case 'soft-drinks': return <FaGlassWhiskey />;
      case 'traditional': return <GiBowlOfRice />;
      case 'fetira': return <GiBowlOfRice />;
      default: return <RiRestaurantLine />;
    }
  };

  const getCategoryLabel = (category) => {
    const labels = {
      all: 'All Menu Items',
      'soft-drinks': 'Soft Drinks',
      'hot-drinks': 'Hot Drinks'
    };
    const label = labels[category] || category.charAt(0).toUpperCase() + category.slice(1);
    return t(label);
  };

  const getSpiceLevelLabel = (level) => {
    switch (level?.toLowerCase()) {
      case 'medium':
        return 'Medium';
      case 'spicy':
      case 'hot':
      case 'extra-spicy':
      case 'extra hot':
        return 'Spicy';
      case 'mild':
      default:
        return 'Mild';
    }
  };

  const handleImageError = (itemId) => {
    console.log(`Image failed to load for item: ${itemId}`);
    setImageErrors(prev => ({
      ...prev,
      [itemId]: true
    }));
  };

  const handleImageLoad = (itemId) => {
    console.log(`Image loaded successfully for item: ${itemId}`);
  };

  if (loading) {
    return <LoadingSpinner message={t('Loading our delicious menu...')} />;
  }

  if (apiError) {
    return (
      <div className="menu-page">
        <div className="container">
          <div className="error-state">
            <FaExclamationTriangle className="error-icon" />
            <h2>{t('Unable to load menu')}</h2>
            <p>{t('Please check your connection and try again')}</p>
            <button onClick={fetchMenuItems} className="retry-btn">
              {t('Retry')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="menu-page">
      {/* Compact Hero Section */}
      <section className="menu-hero">
        <div className="container">
          <div className="hero-content">
            <div className="hero-text">
              <h1 className="menu-hero-title">{t('Discover Our Menu')}</h1>
              <p className="menu-hero-subtitle">
                {t('Explore our delicious selection of Ethiopian and international dishes')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Categories & Controls Section - Search stacked below categories */}
      <section className="menu-controls">
        <div className="container">
          <div className="controls-wrapper">
            <div className="category-select-wrapper">
              <select
                className="category-select"
                aria-label={t('Filter by category')}
                value={activeCategory}
                onChange={(event) => setActiveCategory(event.target.value)}
              >
                <option value="all">{t('All Items')}</option>
                {displayedCategories.map(category => (
                  <option key={category} value={category}>
                    {getCategoryLabel(category)}
                  </option>
                ))}
              </select>
            </div>

            {/* Search Box - Stacked below categories on all devices */}
            <div className="search-box-wrapper">
              <div className="search-box">
                <FaSearch className="search-icon" />
                <input
                  type="text"
                  placeholder={t('Search menu items...')}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input"
                />
              </div>
            </div>

            {/* Filters Toggle */}
            <div className="filters-toggle-wrapper">
              <button 
                className={`filter-toggle ${showFilters ? 'active' : ''}`}
                onClick={() => setShowFilters(!showFilters)}
              >
                <FaFilter /> {t('Filters')}
              </button>
            </div>
          </div>

          {showFilters && (
            <div className="filter-panel">
              <h4 className="filter-title">{t('Filter Options')}</h4>
              
              <div className="filter-row">
                <label className="filter-checkbox">
                  <input
                    type="checkbox"
                    checked={filters.vegetarian}
                    onChange={(e) => setFilters({...filters, vegetarian: e.target.checked})}
                  />
                  <FaLeaf className="filter-icon" /> {t('Vegetarian')}
                </label>
                
                <label className="filter-checkbox">
                  <input
                    type="checkbox"
                    checked={filters.spicy}
                    onChange={(e) => setFilters({...filters, spicy: e.target.checked})}
                  />
                  <FaPepperHot className="filter-icon" /> {t('Spicy')}
                </label>
                
                <label className="filter-checkbox">
                  <input
                    type="checkbox"
                    checked={filters.signature}
                    onChange={(e) => setFilters({...filters, signature: e.target.checked})}
                  />
                  <FaStar className="filter-icon" /> {t('Signature')}
                </label>
                <label className="filter-checkbox">
                  <input
                    type="checkbox"
                    checked={filters.availableOnly}
                    onChange={(e) => setFilters({...filters, availableOnly: e.target.checked})}
                  />
                  <FaCheck className="filter-icon" /> {t('Available only')}
                </label>
              </div>
              
              <div className="filter-row price-range">
                <div className="price-inputs">
                  <input
                    type="number"
                    placeholder={t('Min Price (ETB)')}
                    value={filters.minPrice}
                    onChange={(e) => setFilters({...filters, minPrice: e.target.value})}
                  />
                  <span>{t('to')}</span>
                  <input
                    type="number"
                    placeholder={t('Max Price (ETB)')}
                    value={filters.maxPrice}
                    onChange={(e) => setFilters({...filters, maxPrice: e.target.value})}
                  />
                </div>
              </div>
              
              <button 
                className="clear-filters"
                onClick={() => {
                  setFilters({
                    vegetarian: false,
                    spicy: false,
                    signature: false,
                    availableOnly: true,
                    minPrice: '',
                    maxPrice: ''
                  });
                  setSearchTerm('');
                }}
              >
                {t('Clear Filters')}
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="menu-items-section">
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">
              {getCategoryLabel(activeCategory)}
            </h2>
            <p className="section-description">
              {filteredItems.length} {t('items available')}
            </p>
          </div>

          {menuItems.length > 0 && (
            <div className="menu-category-pills" role="group" aria-label={t('Filter by category')}>
              <button
                type="button"
                className={`menu-category-pill${activeCategory === 'all' ? ' active' : ''}`}
                aria-pressed={activeCategory === 'all'}
                onClick={() => setActiveCategory('all')}
              >
                {t('All')}
              </button>
              {pillCategories.map(category => (
                <button
                  key={category}
                  type="button"
                  className={`menu-category-pill${activeCategory === category ? ' active' : ''}`}
                  aria-pressed={activeCategory === category}
                  onClick={() => setActiveCategory(category)}
                >
                  {getCategoryLabel(category)}
                </button>
              ))}
            </div>
          )}

          {filteredItems.length === 0 ? (
            <div className="no-items">
              <FaUtensils className="no-items-icon" />
              <h3>{t('No items found')}</h3>
              <p>{t('Try adjusting your filters or search term')}</p>
            </div>
          ) : (
            <div className="menu-grid">
              {menuPagination.pageItems.map(item => (
                <div key={item._id} className="menu-card" onClick={() => handleItemClick(item)}>
                  <div className="menu-card-image">
                    {!imageErrors[item._id] && item.image ? (
                      <img 
                        src={getImageUrl(item.image)}
                        alt={getLocalizedItemName(item)}
                        onError={() => handleImageError(item._id)}
                        onLoad={() => handleImageLoad(item._id)}
                      />
                    ) : (
                      <div className="image-fallback">
                        {getCategoryIcon(item.category)}
                      </div>
                    )}
                    {item.isSignature && (
                      <div className="signature-badge">{t('Signature')}</div>
                    )}
                    {!item.isAvailable && (
                      <div className="unavailable-overlay">
                        <span>{t('Unavailable')}</span>
                      </div>
                    )}
                  </div>
                  <div className="menu-card-content">
                    <div className="menu-card-header">
                      <h3 className="menu-card-title" title={getLocalizedItemName(item)}>
                        {getLocalizedItemName(item)}
                      </h3>
                      {language !== 'am' && item.nameAm && (
                        <span className="menu-card-title-am" title={item.nameAm}>
                          {item.nameAm}
                        </span>
                      )}
                      <div className="menu-card-rating">
                        {renderStars(item.rating)}
                        <span className="rating-value">{item.rating}</span>
                      </div>
                    </div>
                    
                    <p className="menu-card-description" title={item.description}>
                      {item.description}
                    </p>
                    
                    <div className="menu-card-meta">
                      {!isBeverageItem(item) && (
                        <span className="prep-time">
                          <FaRegClock /> {getLocalizedPrepTime(item.prepTime)}
                        </span>
                      )}
                      {item.isVegetarian && (
                        <span className="veg-icon" title={t('Vegetarian')}>
                          <FaLeaf />
                        </span>
                      )}
                      {item.isSpicy && (
                        <span className="spicy-icon" title={t('Spicy')}>
                          <FaPepperHot />
                        </span>
                      )}
                    </div>
                    
                    <div className="menu-card-footer">
                      <span className="menu-card-price">ETB {item.price}</span>
                      {cartQuantities[item._id] ? (
                        <div
                          className="card-quantity-stepper"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="card-qty-btn"
                            aria-label={t('Decrease quantity')}
                            onClick={() => updateCartItemQuantity(item, cartQuantities[item._id] - 1)}
                            disabled={!item.isAvailable}
                          >
                            <FaMinus />
                          </button>
                          <span className="card-qty-value">{cartQuantities[item._id]}</span>
                          <button
                            type="button"
                            className="card-qty-btn"
                            aria-label={t('Increase quantity')}
                            onClick={() => updateCartItemQuantity(item, cartQuantities[item._id] + 1)}
                            disabled={!item.isAvailable}
                          >
                            <FaPlus />
                          </button>
                        </div>
                      ) : (
                        <button 
                          className="quick-add-btn"
                          onClick={(e) => quickAddToCart(item, e)}
                          disabled={!item.isAvailable}
                        >
                          <FaShoppingCart /> {t('Add')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Pagination
            currentPage={menuPagination.currentPage}
            pageSize={menuPagination.pageSize}
            totalItems={menuPagination.totalItems}
            onPageChange={menuPagination.setPage}
          />
        </div>
      </section>

      {/* Floating Cart Bar - Mobile */}
      {cartCount > 0 && (
        <div className="floating-cart-bar">
          <div className="floating-cart-content">
            <div className="floating-cart-info">
              <FaShoppingCart className="floating-cart-icon" />
              <span>
                {cartCount} {cartCount === 1 ? t('item') : t('items')} | ETB {cartTotal.toFixed(2)}
              </span>
            </div>
            <Link to="/cart" className="floating-cart-btn">
              {t('View Cart')} <FaArrowRight />
            </Link>
          </div>
        </div>
      )}

      {/* Item Details Modal */}
      {showModal && selectedItem && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={closeModal}>
              <FaTimes />
            </button>
            
            <div className="modal-grid">
              {/* Left Side - Image */}
              <div className="modal-image-section">
                {!imageErrors[`modal-${selectedItem._id}`] && selectedItem.image ? (
                  <img 
                    src={getImageUrl(selectedItem.image)}
                    alt={getLocalizedItemName(selectedItem)}
                    className="modal-image"
                    onError={() => {
                      console.log('Modal image failed to load:', selectedItem.image);
                      handleImageError(`modal-${selectedItem._id}`);
                    }}
                    onLoad={() => console.log('Modal image loaded successfully:', selectedItem.image)}
                  />
                ) : (
                  <div className="modal-image-fallback">
                    {getCategoryIcon(selectedItem.category)}
                  </div>
                )}
                {selectedItem.isSignature && (
                  <div className="modal-signature-badge">{t('Signature Dish')}</div>
                )}
              </div>
              
              {/* Right Side - Details */}
              <div className="modal-details-section">
                <div className="modal-details-container">
                  <h2 className="modal-title">{getLocalizedItemName(selectedItem)}</h2>
                  {language !== 'am' && selectedItem.nameAm && (
                    <p className="modal-title-am">{selectedItem.nameAm}</p>
                  )}
                  
                  <div className="modal-rating">
                    <div className="modal-stars">
                      {renderStars(selectedItem.rating)}
                    </div>
                    <span className="modal-rating-value">{selectedItem.rating} / 5</span>
                  </div>
                  
                  <p className="modal-description">
                    {selectedItem.fullDescription || selectedItem.description}
                  </p>
                  
                  {/* Info Cards */}
                  <div className="modal-info-cards">
                    <div className="info-card">
                      <span className="info-card-label">{t('Price')}</span>
                      <span className="info-card-value price">ETB {selectedItem.price}</span>
                    </div>
                    
                    <div className="info-card">
                      <span className="info-card-label">{t('Prep Time')}</span>
                      <span className="info-card-value">
                        <Clock className="info-icon" aria-hidden="true" /> {selectedItem.prepTime}
                      </span>
                    </div>
                    
                    <div className="info-card">
                      <span className="info-card-label">{t('Spice Level')}</span>
                      <span className="info-card-value spice">
                        <Flame className="info-icon" aria-hidden="true" /> {t(getSpiceLevelLabel(selectedItem.spiceLevel))}
                      </span>
                    </div>
                  </div>
                  
                  {/* Ingredients */}
                  {selectedItem.ingredients && selectedItem.ingredients.length > 0 && (
                    <div className="modal-ingredients">
                      <h4 className="ingredients-title">{t('Ingredients')}</h4>
                      <div className="ingredients-grid">
                        {selectedItem.ingredients.map((ingredient, index) => (
                          <div key={index} className="ingredient-item">
                            <FaCheck className="ingredient-check" />
                            <span>{ingredient}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {/* Special instructions */}
                  <div className="modal-special-instructions">
                    <input
                      id="dish-special-instructions"
                      type="text"
                      value={specialInstructions}
                      onChange={(e) => setSpecialInstructions(e.target.value)}
                      placeholder={t('Special instructions (e.g., no onions, extra sauce)...')}
                      aria-label={t('Special instructions')}
                      maxLength={200}
                    />
                  </div>
                  
                  {/* Add to Cart Section */}
                  <div className="modal-cart-section">
                    <div className="quantity-control">
                      <button 
                        className="quantity-control-btn"
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      >
                        <FaMinus />
                      </button>
                      <span className="quantity-display">{quantity}</span>
                      <button 
                        className="quantity-control-btn"
                        onClick={() => setQuantity(quantity + 1)}
                      >
                        <FaPlus />
                      </button>
                    </div>
                    
                    <button 
                      className="modal-add-to-cart-btn"
                      onClick={() => addToCart(selectedItem)}
                      disabled={!selectedItem.isAvailable}
                    >
                      <FaShoppingCart className="btn-icon" />
                      <span className="btn-text">{`${t('Add to Cart')} · ETB ${(selectedItem.price * quantity).toLocaleString(undefined, { maximumFractionDigits: 2 })}`}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Menu;