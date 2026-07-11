
// NESCAFÉ Atelier - Application Core Logic

// --- Extracted Top-level Systems & Helpers ---
// Promo configuration available to cart/pricing helpers
const PROMO_CODES = {
  NESCAFE15: 0.15,
  GOLDENBLEND: 0.15,
};

function formatCurrency(num) {
  return `$${num.toFixed(2)}`;
}

function getStarsHTML(rating) {
  let starsHTML = "";
  const fullStars = Math.floor(rating);
  const hasHalfStar = rating % 1 >= 0.5;
  for (let i = 1; i <= 5; i++) {
    if (i <= fullStars) {
      starsHTML += `<i data-lucide="star" class="star-full" style="width:16px;height:16px;fill:var(--accent-gold);"></i>`;
    } else if (i === fullStars + 1 && hasHalfStar) {
      starsHTML += `<i data-lucide="star-half" class="star-half" style="width:16px;height:16px;fill:var(--accent-gold);"></i>`;
    } else {
      starsHTML += `<i data-lucide="star" class="star-empty" style="width:16px;height:16px;color:var(--text-muted);"></i>`;
    }
  }
  return starsHTML;
}

// Pure pricing calculator: returns pricing breakdown for rendering
function computeCartPricing(cart, appliedPromo, promoCodes = PROMO_CODES) {
  const subtotal = cart.reduce((sum, item) => sum + (item.product.price * item.quantity), 0);
  let discount = 0;
  if (appliedPromo && promoCodes[appliedPromo]) {
    discount = subtotal * promoCodes[appliedPromo];
  }
  const taxedSubtotal = subtotal - discount;
  const shipping = taxedSubtotal >= 50 ? 0 : 5.0;
  const tax = taxedSubtotal * 0.08;
  const total = taxedSubtotal + shipping + tax;
  return { subtotal, discount, taxedSubtotal, shipping, tax, total };
}

// Pure scoring engine for the quiz — returns array of { product, score }
function scoreProductsForQuiz(products, quizAnswers) {
  return products.map(p => {
    let score = 0;
    // Brew Style Matching
    if (quizAnswers.brew === "instant") {
      if (["Classic", "Gold", "Taster's Choice", "Azera"].includes(p.category)) score += 3;
    } else if (quizAnswers.brew === "pods") {
      if (p.category === "Dolce Gusto") score += 4;
    } else if (quizAnswers.brew === "rtd") {
      if (p.category === "Ready-To-Drink") score += 4;
    }

    // Roast / Strength Matching
    const roast = p.roast ? p.roast.toLowerCase() : "";
    if (quizAnswers.strength === "light") {
      if (roast.includes("light") || p.intensity <= 5) score += 3;
    } else if (quizAnswers.strength === "medium") {
      if (roast === "medium" || (p.intensity >= 6 && p.intensity <= 7)) score += 3;
    } else if (quizAnswers.strength === "dark") {
      if (roast.includes("dark") || p.intensity >= 8) score += 3;
    }

    // Sweetness / Serving Style Matching
    const desc = (p.description || "").toLowerCase() + " " + (p.name || "").toLowerCase();
    const isRTD = p.category === "Ready-To-Drink";
    const is3in1 = p.category === "3-in-1";
    const isSweetMilkyDolce = (p.id || "").includes("cappuccino") || (p.id || "").includes("macchiato");

    if (quizAnswers.serving === "black") {
      if (!is3in1 && !isSweetMilkyDolce && !(isRTD && !(p.id || "").includes("coldbrew"))) score += 3;
    } else if (quizAnswers.serving === "milky") {
      if (isSweetMilkyDolce || is3in1 || (isRTD && (p.id || "").includes("latte")) || (p.id || "").includes("crema") || p.category === "Gold") score += 3;
    } else if (quizAnswers.serving === "sweet") {
      if (is3in1 || isSweetMilkyDolce || (isRTD && ((p.id || "").includes("latte") || (p.id || "").includes("mocha"))) || (p.id || "").includes("hazelnut")) score += 4;
    }

    return { product: p, score };
  });
}

// Floating notification helper (kept top-level so other modules can call it)
function showMiniNotification(msg, isError = false) {
  const oldToast = document.querySelector(".toast-notification");
  if (oldToast) oldToast.remove();
  const toast = document.createElement("div");
  toast.className = "toast-notification glass-panel";
  toast.style.cssText = `
    position: fixed;
    bottom: 30px;
    left: 50%;
    transform: translateX(-50%) translateY(20px);
    padding: 12px 24px;
    border-radius: var(--radius-md);
    color: ${isError ? "var(--danger)" : "var(--text-white)"};
    border-color: ${isError ? "rgba(239, 68, 68, 0.4)" : "rgba(217, 119, 6, 0.4)"};
    background: rgba(10, 10, 12, 0.9);
    box-shadow: 0 10px 25px rgba(0,0,0,0.5);
    z-index: 999;
    font-weight: 600;
    font-family: var(--font-heading);
    opacity: 0;
    transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  `;
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "1";
    toast.style.transform = "translateX(-50%) translateY(0)";
  }, 50);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(-50%) translateY(20px)";
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

document.addEventListener("DOMContentLoaded", () => {
  // Check if products database loaded
  const products = window.NESCAFE_PRODUCTS || [];

  // --- STATE MANAGEMENT ---
  let cart = [];
  let appliedPromo = null;
  

  // Quiz State
  let quizAnswers = {
    brew: null,
    strength: null,
    serving: null
  };
  let quizCurrentStep = 1;

  // Checkout State
  let checkoutCurrentStep = 1;

  // --- UI ELEMENT SELECTORS ---
  // Header
  const header = document.getElementById("header");
  const cartBtn = document.getElementById("cart-btn");
  const cartBadge = document.getElementById("cart-badge");

  // Catalog
  const productGrid = document.getElementById("product-grid");
  const searchInput = document.getElementById("search-input");
  const sortSelect = document.getElementById("sort-select");
  const categoryFilters = document.getElementById("category-filters");

  // Cart Drawer
  const cartBackdrop = document.getElementById("cart-backdrop");
  const closeCartBtn = document.getElementById("close-cart-btn");
  const cartItemsContainer = document.getElementById("cart-items-container");
  const checkoutBtn = document.getElementById("checkout-btn");
  
  // Cart Summary Pricing
  const cartSubtotal = document.getElementById("cart-subtotal");
  const cartDiscount = document.getElementById("cart-discount");
  const discountRow = document.getElementById("discount-row");
  const cartShipping = document.getElementById("cart-shipping");
  const cartTax = document.getElementById("cart-tax");
  const cartTotal = document.getElementById("cart-total");

  // Promo Code
  const promoInput = document.getElementById("promo-input");
  const applyPromoBtn = document.getElementById("apply-promo-btn");
  const promoInputGroup = document.getElementById("promo-input-group");
  const promoBadge = document.getElementById("promo-badge");
  const promoCodeName = document.getElementById("promo-code-name");
  const removePromoBtn = document.getElementById("remove-promo-btn");

  // Product Detail Modal
  const productDetailModal = document.getElementById("product-detail-modal");
  const closeDetailModalBtn = document.getElementById("close-detail-modal-btn");
  const productDetailContent = document.getElementById("product-detail-content");

  // Quiz Modal
  const quizModal = document.getElementById("quiz-modal");
  const closeQuizBtn = document.getElementById("close-quiz-btn");
  const quizNavLink = document.getElementById("quiz-nav-link");
  const heroQuizBtn = document.getElementById("hero-quiz-btn");
  const footerQuizLink = document.getElementById("footer-quiz-link");
  const quizSteps = document.querySelectorAll(".quiz-step");
  const quizProgressBar = document.getElementById("quiz-progress");
  const quizResult = document.getElementById("quiz-result");
  const quizResultGrid = document.getElementById("quiz-result-grid");
  const restartQuizBtn = document.getElementById("restart-quiz-btn");
  const viewMatchesBtn = document.getElementById("view-matches-btn");

  // Checkout Wizard Modal
  const checkoutModal = document.getElementById("checkout-modal");
  const closeCheckoutBtn = document.getElementById("close-checkout-btn");
  const checkoutProgress = document.getElementById("checkout-progress");
  const checkoutStepIndicators = document.querySelectorAll(".checkout-step-indicator");
  const checkoutStepContents = document.querySelectorAll(".checkout-step-content");
  const checkoutBackBtn = document.getElementById("checkout-back-btn");
  const checkoutNextBtn = document.getElementById("checkout-next-btn");
  
  // Checkout Forms
  const shippingForm = document.getElementById("shipping-form");
  const paymentForm = document.getElementById("payment-form");
  
  // Credit Card Graphic Inputs & Elements
  const creditCardView = document.getElementById("credit-card-view");
  const cardNumView = document.getElementById("card-num-view");
  const cardHolderView = document.getElementById("card-holder-view");
  const cardExpView = document.getElementById("card-exp-view");
  const cardCvvView = document.getElementById("card-cvv-view");
  
  const payNameInput = document.getElementById("pay-name");
  const payNumInput = document.getElementById("pay-num");
  const payExpInput = document.getElementById("pay-exp");
  const payCvvInput = document.getElementById("pay-cvv");

  // Checkout Success/Confirmation Elements
  const successOrderId = document.getElementById("success-order-id");
  const receiptItemsRows = document.getElementById("receipt-items-rows");
  const receiptTotalPaid = document.getElementById("receipt-total-paid");
  const receiptDate = document.getElementById("receipt-date");

  // Reviews Slider
  const reviewSlides = document.querySelectorAll(".review-slide");
  const prevReviewBtn = document.getElementById("prev-review-btn");
  const nextReviewBtn = document.getElementById("next-review-btn");
  let reviewCurrentIndex = 0;
  let reviewTimer = null;

  // Global Event Initializer
  function init() {
    renderCatalog();
    setupCatalogListeners();
    setupCartListeners();
    setupDetailModalListeners();
    setupQuizListeners();
    setupCheckoutListeners();
    setupReviewsSlider();
    setupScrollEffects();
    
    // Initialize Lucide Icons
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  

  // --- STICKY HEADER & ACTIVE SCROLL ---
  function setupScrollEffects() {
    window.addEventListener("scroll", () => {
      if (window.scrollY > 50) {
        header.classList.add("scrolled");
      } else {
        header.classList.remove("scrolled");
      }
      
      // Update Active Navigation Item
      const scrollPosition = window.scrollY + 100;
      const sections = ["hero", "catalog", "reviews"];
      
      sections.forEach(secId => {
        const el = document.getElementById(secId);
        if (el) {
          const top = el.offsetTop;
          const height = el.offsetHeight;
          if (scrollPosition >= top && scrollPosition < top + height) {
            document.querySelectorAll("nav ul a").forEach(link => {
              link.classList.remove("active");
              if (link.getAttribute("href") === `#${secId}`) {
                link.classList.add("active");
              }
            });
          }
        }
      });
    });
  }

  // --- CATALOG RENDER & FILTER ---
  let activeCategory = "all";
  let searchQuery = "";
  let activeSort = "featured";

  function renderCatalog() {
    productGrid.innerHTML = "";
    
    // Filter Products
    let filtered = products.filter(p => {
      const matchCategory = activeCategory === "all" || p.category === activeCategory;
      
      const query = searchQuery.toLowerCase();
      const matchSearch = p.name.toLowerCase().includes(query) || 
                          p.description.toLowerCase().includes(query) ||
                          p.category.toLowerCase().includes(query) ||
                          p.tastingNotes.some(t => t.toLowerCase().includes(query));
      
      return matchCategory && matchSearch;
    });

    // Sort Products
    if (activeSort === "price-asc") {
      filtered.sort((a, b) => a.price - b.price);
    } else if (activeSort === "price-desc") {
      filtered.sort((a, b) => b.price - a.price);
    } else if (activeSort === "intensity-desc") {
      filtered.sort((a, b) => b.intensity - a.intensity);
    } else if (activeSort === "rating-desc") {
      filtered.sort((a, b) => b.rating - a.rating);
    } // "featured" retains default array ordering

    if (filtered.length === 0) {
      productGrid.innerHTML = `
        <div style="grid-column: 1/-1; text-align: center; padding: 60px 0; color: var(--text-secondary);">
          <i data-lucide="coffee-off" style="width: 48px; height: 48px; color: var(--text-muted); margin-bottom: 16px;"></i>
          <h3>No matching coffee blends found</h3>
          <p style="margin-top: 8px;">Try adjusting your filters or search keywords.</p>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    filtered.forEach(p => {
      const card = document.createElement("div");
      card.className = "product-card glass-panel glass-card-hover";
      card.innerHTML = `
        <div class="product-image-container">
          <span class="product-badge">${p.category}</span>
          ${p.intensity ? `<span class="product-intensity">Intensity: ${p.intensity}</span>` : ""}
          <img src="${p.image}" alt="${p.name}">
        </div>
        <div class="product-info">
          <h3 class="product-title" data-product-id="${p.id}">${p.name}</h3>
          <p class="product-description">${p.description}</p>
          <div class="product-rating">
            <div class="stars">${getStarsHTML(p.rating)}</div>
            <span class="rating-value">${p.rating}</span>
            <span class="rating-count">(${p.reviewsCount})</span>
          </div>
          <div class="product-footer">
            <span class="product-price">${formatCurrency(p.price)}</span>
            <button class="add-to-cart-btn" data-product-id="${p.id}" aria-label="Add ${p.name} to Cart">
              <i data-lucide="plus"></i>
            </button>
          </div>
        </div>
      `;
      productGrid.appendChild(card);
    });

    if (window.lucide) window.lucide.createIcons();
  }

  function setupCatalogListeners() {
    // Category Pills Filter
    categoryFilters.addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-btn");
      if (!btn) return;
      
      document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      activeCategory = btn.dataset.category;
      renderCatalog();
    });

    // Search bar input
    searchInput.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      renderCatalog();
    });

    // Sorting selection dropdown
    sortSelect.addEventListener("change", (e) => {
      activeSort = e.target.value;
      renderCatalog();
    });

    // Add to Cart buttons & Title Details trigger
    productGrid.addEventListener("click", (e) => {
      const cartBtn = e.target.closest(".add-to-cart-btn");
      if (cartBtn) {
        const prodId = cartBtn.dataset.productId;
        addToCart(prodId, 1);
        showMiniNotification("Added to your cart — nice pick!");
        return;
      }

      const titleBtn = e.target.closest(".product-title");
      if (titleBtn) {
        const prodId = titleBtn.dataset.productId;
        openProductDetail(prodId);
      }
    });
  }

  // --- SHOPPING CART STATE & RENDER ---
  function setupCartListeners() {
    cartBtn.addEventListener("click", () => openCartDrawer());
    closeCartBtn.addEventListener("click", () => closeCartDrawer());
    cartBackdrop.addEventListener("click", (e) => {
      if (e.target === cartBackdrop) closeCartDrawer();
    });

    // Cart action listeners (quantity changes, remove)
    cartItemsContainer.addEventListener("click", (e) => {
      const qtyBtn = e.target.closest(".cart-item-qty-btn");
      if (qtyBtn) {
        const prodId = qtyBtn.dataset.productId;
        const change = parseInt(qtyBtn.dataset.change);
        updateCartItemQty(prodId, change);
        return;
      }

      const removeBtn = e.target.closest(".cart-item-remove");
      if (removeBtn) {
        const prodId = removeBtn.dataset.productId;
        removeCartItem(prodId);
      }
    });

    // Promo Code listener
    applyPromoBtn.addEventListener("click", () => {
      const enteredCode = promoInput.value.trim().toUpperCase();
      if (PROMO_CODES[enteredCode]) {
        appliedPromo = enteredCode;
        promoInput.value = "";
        renderCart();
        showMiniNotification("Promo applied — you saved a little!");
      } else {
        showMiniNotification("That promo code isn't valid. Please try again.", true);
      }
    });

    removePromoBtn.addEventListener("click", () => {
      appliedPromo = null;
      renderCart();
    });

    // Checkout wizard launcher button
    checkoutBtn.addEventListener("click", () => {
      if (cart.length === 0) {
        showMiniNotification("Your cart is empty — add something delicious!", true);
        return;
      }
      closeCartDrawer();
      openCheckoutModal();
    });
  }

  function openCartDrawer() {
    cartBackdrop.classList.add("active");
    document.body.style.overflow = "hidden"; // Disable background scrolling
  }

  function closeCartDrawer() {
    cartBackdrop.classList.remove("active");
    document.body.style.overflow = "";
  }

  function addToCart(productId, qty = 1) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    const existing = cart.find(item => item.product.id === productId);
    if (existing) {
      existing.quantity += qty;
    } else {
      cart.push({ product, quantity: qty });
    }

    renderCart();
  }

  function updateCartItemQty(productId, change) {
    const item = cart.find(item => item.product.id === productId);
    if (!item) return;

    item.quantity += change;
    if (item.quantity <= 0) {
      removeCartItem(productId);
    } else {
      renderCart();
    }
  }

  function removeCartItem(productId) {
    cart = cart.filter(item => item.product.id !== productId);
    renderCart();
  }

  function renderCart() {
    // 1. Badge update
    const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    cartBadge.textContent = totalCount;
    cartBadge.style.display = totalCount > 0 ? "flex" : "none";

    // 2. Clear & Redraw Cart container
    cartItemsContainer.innerHTML = "";
    if (cart.length === 0) {
      cartItemsContainer.innerHTML = `
        <div class="cart-empty">
          <i data-lucide="shopping-bag" style="width: 64px; height: 64px;"></i>
          <h3>Your cart is empty</h3>
          <p>Explore our premium NESCAFÉ catalog and add some aromatic blends to get started!</p>
          <button class="btn btn-secondary" onclick="document.getElementById('close-cart-btn').click();" style="margin-top: 12px;">Browse Blends</button>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      
      // Zero out prices
      cartSubtotal.textContent = "$0.00";
      discountRow.style.display = "none";
      cartShipping.textContent = "$0.00";
      cartTax.textContent = "$0.00";
      cartTotal.textContent = "$0.00";
      return;
    }

    cart.forEach(item => {
      const itemEl = document.createElement("div");
      itemEl.className = "cart-item";
      itemEl.innerHTML = `
        <div class="cart-item-image">
          <img src="${item.product.image}" alt="${item.product.name}">
        </div>
        <div class="cart-item-info">
          <h4 class="cart-item-title">${item.product.name}</h4>
          <span class="cart-item-price">${formatCurrency(item.product.price)}</span>
        </div>
        <div class="cart-item-controls">
          <button class="cart-item-qty-btn" data-product-id="${item.product.id}" data-change="-1">-</button>
          <span class="cart-item-qty">${item.quantity}</span>
          <button class="cart-item-qty-btn" data-product-id="${item.product.id}" data-change="1">+</button>
        </div>
        <button class="cart-item-remove" data-product-id="${item.product.id}" aria-label="Remove Item">
          <i data-lucide="trash-2" style="width: 18px; height: 18px;"></i>
        </button>
      `;
      cartItemsContainer.appendChild(itemEl);
    });

    if (window.lucide) window.lucide.createIcons();

    // 3. Pricing Logic (delegated to computeCartPricing)
    const pricing = computeCartPricing(cart, appliedPromo, PROMO_CODES);
    if (pricing.discount && pricing.discount > 0) {
      discountRow.style.display = "flex";
      cartDiscount.textContent = `-${formatCurrency(pricing.discount)}`;
      promoInputGroup.style.display = "none";
      promoBadge.style.display = "flex";
      promoCodeName.textContent = appliedPromo;
    } else {
      discountRow.style.display = "none";
      promoInputGroup.style.display = "flex";
      promoBadge.style.display = "none";
    }

    cartSubtotal.textContent = formatCurrency(pricing.subtotal);
    cartShipping.textContent = pricing.shipping === 0 ? "FREE" : formatCurrency(pricing.shipping);
    cartTax.textContent = formatCurrency(pricing.tax);
    cartTotal.textContent = formatCurrency(pricing.total);
  }

  // --- PRODUCT DETAIL MODAL ---
  function setupDetailModalListeners() {
    closeDetailModalBtn.addEventListener("click", () => closeDetailModal());
    productDetailModal.addEventListener("click", (e) => {
      if (e.target === productDetailModal) closeDetailModal();
    });
  }

  function openProductDetail(productId) {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    productDetailContent.innerHTML = `
      <div class="product-detail-left">
        <img src="${product.image}" alt="${product.name}">
      </div>
      <div class="product-detail-right">
        <div class="detail-badge-group">
          <span class="detail-badge">${product.category}</span>
          ${product.roast ? `<span class="detail-badge">Roast: ${product.roast}</span>` : ""}
          ${product.intensity ? `<span class="detail-badge detail-badge-intensity">Intensity: ${product.intensity}/10</span>` : ""}
        </div>
        <h2 class="detail-title">${product.name}</h2>
        <div class="detail-price-rating">
          <span class="detail-price">${formatCurrency(product.price)}</span>
          <div class="product-rating" style="margin-bottom: 0;">
            <div class="stars">${getStarsHTML(product.rating)}</div>
            <span class="rating-value">${product.rating}</span>
            <span class="rating-count">(${product.reviewsCount} reviews)</span>
          </div>
        </div>
        <p class="detail-description">${product.details || product.description}</p>
        
        <div class="tasting-notes-section">
          <h4>Tasting Notes</h4>
          <div class="tasting-pills">
            ${product.tastingNotes.map(note => `<span class="tasting-pill">${note}</span>`).join("")}
          </div>
        </div>

        <div class="prep-section">
          <h4>Best Prepared For</h4>
          <p style="font-size: 0.9rem; color: var(--text-secondary);">
            ${product.category === "Dolce Gusto" 
              ? "Compatible with Dolce Gusto capsule brewers. Insert capsule and set bar gauge to level 5 for espresso or follow milk/coffee sequence instructions." 
              : product.category === "Ready-To-Drink"
              ? "Served straight from the chilled container. Pour over crushed ice or drink straight from the can. Shake gently before opening."
              : "Scoop 1-2 teaspoons per mug, add off-boil water, and pour fresh milk or custom creamers. Stir gently and enjoy hot or iced."
            }
          </p>
        </div>

        <div class="detail-actions">
          <div class="quantity-selector">
            <button class="quantity-btn" id="modal-qty-minus">-</button>
            <span class="quantity-val" id="modal-qty-val">1</span>
            <button class="quantity-btn" id="modal-qty-plus">+</button>
          </div>
          <button class="btn btn-primary" id="modal-add-btn" style="flex-grow: 1;">
            <i data-lucide="shopping-cart"></i> Add to Cart
          </button>
        </div>
      </div>
    `;

    if (window.lucide) window.lucide.createIcons();

    // Attach local selector listeners inside modal
    let quantity = 1;
    const qtyVal = document.getElementById("modal-qty-val");
    const qtyMinus = document.getElementById("modal-qty-minus");
    const qtyPlus = document.getElementById("modal-qty-plus");
    const addBtn = document.getElementById("modal-add-btn");

    qtyMinus.addEventListener("click", () => {
      if (quantity > 1) {
        quantity--;
        qtyVal.textContent = quantity;
      }
    });

    qtyPlus.addEventListener("click", () => {
      quantity++;
      qtyVal.textContent = quantity;
    });

    addBtn.addEventListener("click", () => {
      addToCart(product.id, quantity);
      closeDetailModal();
      showMiniNotification(`Added ${quantity} x ${product.name} to your cart.`);
    });

    productDetailModal.classList.add("active");
    document.body.style.overflow = "hidden";
  }

  function closeDetailModal() {
    productDetailModal.classList.remove("active");
    document.body.style.overflow = "";
  }

  // --- REVIEWS / TESTIMONIAL SLIDER ---
  function setupReviewsSlider() {
    function showSlide(index) {
      reviewSlides.forEach((slide, i) => {
        slide.classList.remove("active");
        if (i === index) slide.classList.add("active");
      });
    }

    function nextSlide() {
      reviewCurrentIndex = (reviewCurrentIndex + 1) % reviewSlides.length;
      showSlide(reviewCurrentIndex);
    }

    function prevSlide() {
      reviewCurrentIndex = (reviewCurrentIndex - 1 + reviewSlides.length) % reviewSlides.length;
      showSlide(reviewCurrentIndex);
    }

    nextReviewBtn.addEventListener("click", () => {
      clearInterval(reviewTimer);
      nextSlide();
      startAutoReviewSlide();
    });

    prevReviewBtn.addEventListener("click", () => {
      clearInterval(reviewTimer);
      prevSlide();
      startAutoReviewSlide();
    });

    function startAutoReviewSlide() {
      reviewTimer = setInterval(nextSlide, 6000);
    }

    startAutoReviewSlide();
  }

  // --- COFFEE MATCHMAKER QUIZ ---
  function setupQuizListeners() {
    const launchQuiz = () => {
      quizCurrentStep = 1;
      quizAnswers = { brew: null, strength: null, serving: null };
      showQuizStep(1);
      quizModal.classList.add("active");
      document.body.style.overflow = "hidden";
    };

    quizNavLink.addEventListener("click", (e) => {
      e.preventDefault();
      launchQuiz();
    });
    heroQuizBtn.addEventListener("click", launchQuiz);
    footerQuizLink.addEventListener("click", (e) => {
      e.preventDefault();
      launchQuiz();
    });

    closeQuizBtn.addEventListener("click", () => closeQuizModal());
    quizModal.addEventListener("click", (e) => {
      if (e.target === quizModal) closeQuizModal();
    });

    // Options Cards Listeners
    quizSteps.forEach(stepEl => {
      stepEl.addEventListener("click", (e) => {
        const optionCard = e.target.closest(".quiz-option-card");
        if (!optionCard) return;

        // Clean active classes
        stepEl.querySelectorAll(".quiz-option-card").forEach(c => c.classList.remove("selected"));
        optionCard.classList.add("selected");

        const step = parseInt(stepEl.dataset.step);
        const answer = optionCard.dataset.answer;

        if (step === 1) {
          quizAnswers.brew = answer;
          setTimeout(() => {
            quizCurrentStep = 2;
            showQuizStep(2);
          }, 350);
        } else if (step === 2) {
          quizAnswers.strength = answer;
          setTimeout(() => {
            quizCurrentStep = 3;
            showQuizStep(3);
          }, 350);
        } else if (step === 3) {
          quizAnswers.serving = answer;
          setTimeout(() => {
            calculateQuizRecommendation();
          }, 350);
        }
      });
    });

    restartQuizBtn.addEventListener("click", () => {
      quizCurrentStep = 1;
      quizAnswers = { brew: null, strength: null, serving: null };
      // reset cards selection classes
      document.querySelectorAll(".quiz-option-card").forEach(c => c.classList.remove("selected"));
      showQuizStep(1);
    });

    viewMatchesBtn.addEventListener("click", () => {
      closeQuizModal();
      // Scroll smoothly to shop
      document.getElementById("catalog").scrollIntoView({ behavior: "smooth" });
    });
  }

  function closeQuizModal() {
    quizModal.classList.remove("active");
    document.body.style.overflow = "";
  }

  function showQuizStep(step) {
    quizSteps.forEach(stepEl => stepEl.classList.remove("active"));
    quizResult.classList.remove("active");

    const activeStepEl = document.querySelector(`.quiz-step[data-step="${step}"]`);
    if (activeStepEl) activeStepEl.classList.add("active");

    // Progress bar calculate
    const progressPercent = ((step - 1) / 3) * 100;
    quizProgressBar.style.width = `${progressPercent}%`;
  }

  function calculateQuizRecommendation() {
    quizSteps.forEach(stepEl => stepEl.classList.remove("active"));
    quizProgressBar.style.width = "100%";
    quizResult.classList.add("active");

    // Scoring Engine (delegated to scoreProductsForQuiz)
    let scoredProducts = scoreProductsForQuiz(products, quizAnswers);

    // Sort by highest score
    scoredProducts.sort((a, b) => b.score - a.score);

    // Take top 3 recommendations
    const recommendations = scoredProducts.slice(0, 3).map(sp => sp.product);

    // Draw result grid
    quizResultGrid.innerHTML = "";
    recommendations.forEach(p => {
      const card = document.createElement("div");
      card.className = "result-card glass-panel";
      card.innerHTML = `
        <img src="${p.image}" alt="${p.name}">
        <h4>${p.name}</h4>
        <div style="font-size:0.8rem; color:var(--accent-gold-hover); font-weight:600; margin-bottom:12px;">
          ${p.roast ? `${p.roast} Roast` : ""} ${p.intensity ? `• Intensity ${p.intensity}` : ""}
        </div>
        <button class="btn btn-primary quiz-add-cart-btn" data-product-id="${p.id}" style="padding: 8px 16px; font-size: 0.85rem; width:100%;">
          Add to Cart - ${formatCurrency(p.price)}
        </button>
      `;
      quizResultGrid.appendChild(card);
    });

    // Attach cart listener inside recommendations
    quizResultGrid.addEventListener("click", (e) => {
      const btn = e.target.closest(".quiz-add-cart-btn");
      if (btn) {
        addToCart(btn.dataset.productId, 1);
        showMiniNotification("Added to your cart — nice pick!");
        btn.textContent = "Added ✓";
        btn.style.background = "var(--success)";
        btn.style.boxShadow = "none";
        btn.disabled = true;
      }
    });

    if (window.lucide) window.lucide.createIcons();
  }

  // --- CHECKOUT WIZARD WORKFLOW ---
  function setupCheckoutListeners() {
    closeCheckoutBtn.addEventListener("click", () => closeCheckoutModal());
    checkoutModal.addEventListener("click", (e) => {
      if (e.target === checkoutModal && checkoutCurrentStep !== 3) {
        closeCheckoutModal();
      }
    });

    checkoutBackBtn.addEventListener("click", () => navigateCheckout(-1));
    checkoutNextBtn.addEventListener("click", () => navigateCheckout(1));

    // Dynamic Credit Card Input listeners
    payNameInput.addEventListener("input", (e) => {
      const value = e.target.value.toUpperCase();
      cardHolderView.textContent = value || "CARDHOLDER NAME";
    });

    payNumInput.addEventListener("input", (e) => {
      // Format 1111 2222 3333 4444
      let value = e.target.value.replace(/\s+/g, "").replace(/[^0-9]/gi, "");
      let formatted = "";
      for (let i = 0; i < value.length; i++) {
        if (i > 0 && i % 4 === 0) formatted += " ";
        formatted += value[i];
      }
      e.target.value = formatted;
      cardNumView.textContent = formatted || "•••• •••• •••• ••••";
    });

    payExpInput.addEventListener("input", (e) => {
      // Format MM/YY
      let value = e.target.value.replace(/\D/g, "");
      if (value.length > 2) {
        value = value.substring(0, 2) + "/" + value.substring(2, 4);
      }
      e.target.value = value;
      cardExpView.textContent = value || "MM/YY";
    });

    payCvvInput.addEventListener("input", (e) => {
      let value = e.target.value.replace(/\D/g, "");
      e.target.value = value;
      cardCvvView.textContent = value || "•••";
    });

    // Flip card when CVV is focused
    payCvvInput.addEventListener("focus", () => {
      creditCardView.classList.add("flipped");
    });
    payCvvInput.addEventListener("blur", () => {
      creditCardView.classList.remove("flipped");
    });
  }

  function openCheckoutModal() {
    checkoutCurrentStep = 1;
    updateCheckoutStepView();
    
    // Clear forms
    shippingForm.reset();
    paymentForm.reset();
    
    // Reset visual card front/back displays
    cardHolderView.textContent = "CARDHOLDER NAME";
    cardNumView.textContent = "•••• •••• •••• ••••";
    cardExpView.textContent = "MM/YY";
    cardCvvView.textContent = "•••";
    creditCardView.classList.remove("flipped");

    checkoutModal.classList.add("active");
    document.body.style.overflow = "hidden";
  }

  function closeCheckoutModal() {
    checkoutModal.classList.remove("active");
    document.body.style.overflow = "";
  }

  function navigateCheckout(direction) {
    if (direction === 1) {
      // Going forward
      if (checkoutCurrentStep === 1) {
        // Validate Shipping form
        if (!shippingForm.checkValidity()) {
          shippingForm.reportValidity();
          return;
        }
        checkoutCurrentStep = 2;
        updateCheckoutStepView();
      } else if (checkoutCurrentStep === 2) {
        // Validate Payment Form
        if (!paymentForm.checkValidity()) {
          paymentForm.reportValidity();
          return;
        }
        processPaymentSubmit();
      }
    } else {
      // Going backward
      if (checkoutCurrentStep === 2) {
        checkoutCurrentStep = 1;
        updateCheckoutStepView();
      }
    }
  }

  function updateCheckoutStepView() {
    // 1. Hide/Show Content Step Panels
    checkoutStepContents.forEach(content => {
      content.classList.remove("active");
      if (parseInt(content.dataset.checkoutStepContent) === checkoutCurrentStep) {
        content.classList.add("active");
      }
    });

    // 2. Setup Progress indicators active/completed states
    checkoutStepIndicators.forEach(ind => {
      const idx = parseInt(ind.dataset.checkoutStep);
      ind.classList.remove("active", "completed");
      if (idx === checkoutCurrentStep) {
        ind.classList.add("active");
      } else if (idx < checkoutCurrentStep) {
        ind.classList.add("completed");
      }
    });

    // Progress line percent
    const linePercent = ((checkoutCurrentStep - 1) / 2) * 100;
    checkoutProgress.style.width = `${linePercent}%`;

    // 3. Configure Footer Buttons labels
    if (checkoutCurrentStep === 1) {
      checkoutBackBtn.style.visibility = "hidden";
      checkoutNextBtn.textContent = "Continue to Payment";
      checkoutNextBtn.disabled = false;
    } else if (checkoutCurrentStep === 2) {
      checkoutBackBtn.style.visibility = "visible";
      checkoutNextBtn.textContent = `Pay ${cartTotal.textContent}`;
      checkoutNextBtn.disabled = false;
    } else if (checkoutCurrentStep === 3) {
      checkoutBackBtn.style.visibility = "hidden";
      checkoutNextBtn.textContent = "Close Store";
      checkoutNextBtn.disabled = false;
    }
  }

  function processPaymentSubmit() {
    checkoutNextBtn.disabled = true;
    checkoutBackBtn.style.visibility = "hidden";
    checkoutNextBtn.innerHTML = `<span class="spinner" style="border: 2px solid rgba(255,255,255,0.3); border-radius:50%; border-top:2px solid #fff; width:18px; height:18px; display:inline-block; animation: spin 1s linear infinite; margin-right:8px;"></span>Processing...`;

    // Insert loading spinner style rule if not already present
    if (!document.getElementById("spinner-keyframe-style")) {
      const style = document.createElement("style");
      style.id = "spinner-keyframe-style";
      style.innerHTML = "@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }";
      document.head.appendChild(style);
    }

    setTimeout(() => {
      // Render success screen details
      const randomOrderId = "#NS-" + Math.floor(10000 + Math.random() * 90000);
      successOrderId.textContent = randomOrderId;

      const dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
      receiptDate.textContent = dateStr;

      // Populate Receipt Rows
      receiptItemsRows.innerHTML = "";
      cart.forEach(item => {
        const row = document.createElement("div");
        row.className = "receipt-item-row";
        row.innerHTML = `
          <span>${item.product.name} (x${item.quantity})</span>
          <span>${formatCurrency(item.product.price * item.quantity)}</span>
        `;
        receiptItemsRows.appendChild(row);
      });

      // Display promo discount if applied
      if (appliedPromo) {
        const subtotal = cart.reduce((sum, item) => sum + (item.product.price * item.quantity), 0);
        const discount = subtotal * PROMO_CODES[appliedPromo];
        const discountRow = document.createElement("div");
        discountRow.className = "receipt-item-row";
        discountRow.style.color = "var(--success)";
        discountRow.innerHTML = `
          <span>Promo Code: ${appliedPromo}</span>
          <span>-${formatCurrency(discount)}</span>
        `;
        receiptItemsRows.appendChild(discountRow);
      }

      receiptTotalPaid.textContent = cartTotal.textContent;

      // Transition to final success step
      checkoutCurrentStep = 3;
      updateCheckoutStepView();
      
      // Override final button click to simply close modal
      checkoutNextBtn.innerHTML = "Finish & Continue Shopping";
      checkoutNextBtn.removeEventListener("click", () => navigateCheckout(1));
      
      const finishClick = () => {
        // Reset cart completely
        cart = [];
        appliedPromo = null;
        renderCart();
        closeCheckoutModal();
        // Restore standard listener
        checkoutNextBtn.removeEventListener("click", finishClick);
        checkoutNextBtn.addEventListener("click", () => navigateCheckout(1));
      };
      
      checkoutNextBtn.addEventListener("click", finishClick);
    }, 1800);
  }

  

  // Run the initializer
  init();
});
