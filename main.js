const API_BASE = 'https://onestop-pharmacy.vercel.app';

document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('deck-container');
  const menuBtn = document.getElementById('menu-toggle-btn');
  const exploreBtn = document.getElementById('explore-btn');
  const cards = Array.from(document.querySelectorAll('.page-card'));
  let isDeckOpen = false;

  function openDeck() {
    isDeckOpen = true;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (menuBtn) menuBtn.classList.add('is-open');
    if (container) container.classList.add('deck-active');
  }

  function closeDeck() {
    isDeckOpen = false;
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
    if (menuBtn) menuBtn.classList.remove('is-open');
    if (container) container.classList.remove('deck-active');
  }

  function toggleDeck() {
    if (isDeckOpen) closeDeck();
    else openDeck();
  }

  function selectCard(targetCard) {
    if (!targetCard) return;
    cards.forEach(card => card.classList.remove('is-selected'));
    targetCard.classList.add('is-selected');
    closeDeck();
    
    const pageId = targetCard.getAttribute('data-page');
    if (pageId) window.location.hash = pageId;

    // WebKit Iframe Scroll-Freeze Fix
    const iframe = targetCard.querySelector('iframe');
    if (iframe) {
      iframe.style.visibility = 'hidden';
      requestAnimationFrame(() => {
        iframe.style.visibility = 'visible';
        if (iframe.contentWindow) iframe.contentWindow.postMessage({ type: 'WAKE_UP' }, '*');
      });
    }
  }

  window.toggleDeck = toggleDeck;
  window.navigateTo = function (pageName) {
    const targetCard = document.querySelector(`[data-page="${pageName}"]`);
    if (targetCard) selectCard(targetCard);
  };

  if (menuBtn) menuBtn.addEventListener('click', toggleDeck);
  if (exploreBtn) exploreBtn.addEventListener('click', toggleDeck);

  cards.forEach(card => {
    card.addEventListener('click', () => {
      if (isDeckOpen) selectCard(card);
    });
    const tabHeader = card.querySelector('.card-tab-header');
    if (tabHeader) {
      tabHeader.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!isDeckOpen) openDeck();
        else selectCard(card);
      });
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggleDeck();
  });

  window.addEventListener('message', (e) => {
    if (!e.data) return;
    if (e.data.type === 'NAVIGATE') window.navigateTo(e.data.page);
    else if (e.data.type === 'OPEN_STACK') openDeck();
  });

  // Make the logo navigate back to home
  const logoWrap = document.querySelector('.logo-wrap');
  if (logoWrap) {
    logoWrap.addEventListener('click', () => {
      window.navigateTo('home');
    });
  }

  // --- THEME CONTROLLER ---
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const sunIcon = document.getElementById('theme-sun-icon');
  const moonIcon = document.getElementById('theme-moon-icon');

  function setTheme(theme) {
    const isLight = (theme === 'light');
    if (isLight) {
      document.body.classList.add('light-theme');
    } else {
      document.body.classList.remove('light-theme');
    }

    if (sunIcon) sunIcon.style.display = isLight ? 'none' : 'block';
    if (moonIcon) moonIcon.style.display = isLight ? 'block' : 'none';

    document.querySelectorAll('.card-frame').forEach(frame => {
      try {
        if (frame.contentDocument) {
          if (isLight) {
            frame.contentDocument.body.classList.add('light-theme');
            frame.contentDocument.documentElement.classList.add('light-theme');
          } else {
            frame.contentDocument.body.classList.remove('light-theme');
            frame.contentDocument.documentElement.classList.remove('light-theme');
          }
        }
      } catch(err) {} 
      if (frame.contentWindow) {
        frame.contentWindow.postMessage({ type: 'THEME_CHANGE', theme: theme }, '*');
      }
    });

    localStorage.setItem('onestop_theme', theme);
  }

  const savedTheme = localStorage.getItem('onestop_theme') || 'dark';
  setTheme(savedTheme);

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const isCurrentlyLight = document.body.classList.contains('light-theme');
      setTheme(isCurrentlyLight ? 'dark' : 'light');
    });
  }

  const initialHash = window.location.hash.replace('#', '');
  const matchedCard = cards.find(c => c.getAttribute('data-page') === initialHash);
  if (matchedCard) selectCard(matchedCard);
  else {
    const homeCard = document.querySelector('[data-page="home"]');
    if (homeCard) selectCard(homeCard);
  }
});

// --- CART CONTROLLER ---
document.addEventListener('DOMContentLoaded', () => {
  let cart = JSON.parse(localStorage.getItem('onestop_cart')) || [];
  const cartBadge = document.getElementById('cart-badge');
  const cartWidget = document.getElementById('cart-widget');
  const cartDrawer = document.getElementById('cart-drawer');
  const closeCartBtn = document.getElementById('close-cart-btn');
  const cartItemsContainer = document.getElementById('cart-items-container');
  const cartTotalPrice = document.getElementById('cart-total-price');

  const checkoutZoneSelect = document.getElementById('checkout-zone');
  const checkoutBtn = document.getElementById('checkout-btn');
  const checkoutModal = document.getElementById('checkout-modal');
  const closeCheckoutModal = document.getElementById('close-checkout-modal');

  // Step 2: Hide delivery details form until user clicks "Place Order"
  const checkoutFormWrapper =
    document.getElementById('checkout-form-step') ||
    document.getElementById('checkout-name')?.closest('form') ||
    document.getElementById('checkout-name')?.parentElement?.parentElement;

  let isCheckoutFormVisible = false;

  function resetCheckoutStep() {
    isCheckoutFormVisible = false;
    if (checkoutFormWrapper) checkoutFormWrapper.style.display = 'none';
    if (checkoutBtn) checkoutBtn.textContent = 'Place Order';
  }

  resetCheckoutStep();

  function renderCart() {
    if (!cartItemsContainer) return;
    
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    const subtotalValue = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const selectedOption = checkoutZoneSelect?.options[checkoutZoneSelect.selectedIndex];
    const deliveryFee = totalItems > 0 ? Number(selectedOption?.getAttribute('data-fee') || 0) : 0;
    const totalValue = subtotalValue + deliveryFee;
    
    if (totalItems > 0) {
      cartBadge.textContent = totalItems;
      cartBadge.style.display = 'flex';
    } else {
      cartBadge.style.display = 'none';
    }

    cartItemsContainer.innerHTML = '';
    if (cart.length === 0) {
      cartItemsContainer.innerHTML = '<p style="text-align: center; margin-top: 2rem; opacity: 0.6; font-size: 0.85rem;">Your bag is currently empty.</p>';
      resetCheckoutStep();
    } else {
      cart.forEach((item, index) => {
        const row = document.createElement('div');
        row.className = 'cart-item-row';
        
        const formattedPrice = (item.price * item.quantity).toLocaleString('en-NG', {
          minimumFractionDigits: 2, 
          maximumFractionDigits: 2
        });

        const rxBadge = item.is_prescription_only
          ? '<span style="display:inline-block;margin-left:6px;font-size:0.62rem;font-weight:800;padding:1px 6px;border-radius:999px;background:#FEF3C7;color:#92400E;">RX</span>'
          : '';

        row.innerHTML = `
          <div class="cart-item-info">
            <h5>${item.name}${rxBadge}</h5>
            <p>₦${formattedPrice}</p>
          </div>
          <div style="display: flex; align-items: center;">
            <div style="display: flex; align-items: center; gap: 0.5rem; background: rgba(216, 180, 226, 0.3); border-radius: 999px; padding: 2px 8px;">
              <button class="qty-btn minus-btn" data-index="${index}" style="background: none; border: none; color: inherit; font-weight: bold; cursor: pointer; font-size: 1rem; padding: 0 4px;">&minus;</button>
              <span style="font-weight: 800; font-family: monospace; font-size: 0.9rem; min-width: 1.2rem; text-align: center;">${item.quantity}</span>
              <button class="qty-btn plus-btn" data-index="${index}" style="background: none; border: none; color: inherit; font-weight: bold; cursor: pointer; font-size: 1rem; padding: 0 4px;">&plus;</button>
            </div>
            <button class="remove-item-btn" data-index="${index}" title="Remove Item" style="margin-left: 0.75rem; background: none; border: none; color: #888; font-size: 1.2rem; cursor: pointer;">&times;</button>
          </div>
        `;
        cartItemsContainer.appendChild(row);
      });

      document.querySelectorAll('.minus-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const idx = e.target.getAttribute('data-index');
          if (cart[idx].quantity > 1) {
            cart[idx].quantity -= 1;
          } else {
            cart.splice(idx, 1);
          }
          localStorage.setItem('onestop_cart', JSON.stringify(cart));
          renderCart();
        });
      });

      document.querySelectorAll('.plus-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const idx = e.target.getAttribute('data-index');
          cart[idx].quantity += 1;
          localStorage.setItem('onestop_cart', JSON.stringify(cart));
          renderCart();
        });
      });

      document.querySelectorAll('.remove-item-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const idx = e.target.getAttribute('data-index');
          cart.splice(idx, 1);
          localStorage.setItem('onestop_cart', JSON.stringify(cart));
          renderCart();
        });
      });
    }
    
    if (cartTotalPrice) {
      cartTotalPrice.textContent = `₦${totalValue.toLocaleString('en-NG', {
        minimumFractionDigits: 2, 
        maximumFractionDigits: 2
      })}`;
    }
  }

  renderCart();
  if (checkoutZoneSelect) checkoutZoneSelect.addEventListener('change', renderCart);

  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ADD_TO_CART') {
      const incomingItem = e.data.item;
      const existingItem = cart.find(i => i.id === incomingItem.id || i.name === incomingItem.name);
      if (existingItem) existingItem.quantity += 1;
      else cart.push({ ...incomingItem, quantity: 1 });
      
      localStorage.setItem('onestop_cart', JSON.stringify(cart));
      cartBadge.classList.add('pop');
      setTimeout(() => cartBadge.classList.remove('pop'), 200);
      renderCart();
    }
  });

  if (cartWidget) cartWidget.addEventListener('click', () => cartDrawer.classList.add('is-open'));
  if (closeCartBtn) {
    closeCartBtn.addEventListener('click', () => {
      cartDrawer.classList.remove('is-open');
      resetCheckoutStep();
    });
  }

  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', async () => {
      if (cart.length === 0) return;

      // Step 1: First click reveals the delivery details form
      if (!isCheckoutFormVisible && checkoutFormWrapper) {
        checkoutFormWrapper.style.display = 'block';
        checkoutFormWrapper.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        isCheckoutFormVisible = true;
        checkoutBtn.textContent = 'Confirm & Submit Order';
        return;
      }

      // Step 2: Second click validates and submits the order
      const customerName = document.getElementById('checkout-name')?.value.trim();
      const customerPhone = document.getElementById('checkout-phone')?.value.trim();
      const deliveryZone = checkoutZoneSelect?.value || 'Zone A — Ewet Housing / Shelter Afrique / Oron Rd';
      const deliveryAddress = document.getElementById('checkout-address')?.value.trim();

      if (!customerName || !customerPhone) {
        alert('Please enter your name and phone number so our Uyo dispatch team can reach you.');
        return;
      }

      checkoutBtn.disabled = true;
      checkoutBtn.textContent = 'Submitting Order...';

      try {
        const res = await fetch(`${API_BASE}/api/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName,
            customerPhone,
            deliveryZone,
            deliveryAddress,
            items: cart
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Checkout failed');

        const titleEl = document.getElementById('checkout-modal-title');
        const descEl = document.getElementById('checkout-modal-desc');
        const iconEl = document.getElementById('checkout-modal-icon');

        if (data.requiresRxReview) {
          if (iconEl) iconEl.style.background = '#F59E0B';
          if (titleEl) titleEl.textContent = `Order ${data.orderNumber} — Pharmacist Review`;
          if (descEl) descEl.textContent = 'Your bag includes a prescription medication. Our Uyo pharmacist is reviewing your order and will contact you on WhatsApp/phone before dispatch.';
        } else {
          if (iconEl) iconEl.style.background = '#22C55E';
          if (titleEl) titleEl.textContent = `Order ${data.orderNumber} Confirmed!`;
          if (descEl) descEl.textContent = `Total: ₦${Number(data.totalNgn).toLocaleString('en-NG')}. Your items are being packed by our Uyo pharmacy team for dispatch.`;
        }

        cart = [];
        localStorage.setItem('onestop_cart', JSON.stringify(cart));
        renderCart();
        cartDrawer.classList.remove('is-open');
        checkoutModal.classList.add('show');
        resetCheckoutStep();
      } catch (err) {
        alert(err.message || 'Could not submit order. Please ensure the backend server is running.');
      } finally {
        checkoutBtn.disabled = false;
        checkoutBtn.textContent = isCheckoutFormVisible ? 'Confirm & Submit Order' : 'Place Order';
      }
    });
  }

  if (closeCheckoutModal) {
    closeCheckoutModal.addEventListener('click', () => checkoutModal.classList.remove('show'));
  }
});

// --- MOBILE SEARCH PANEL LOGIC ---
document.addEventListener('DOMContentLoaded', () => {
  const mobileSearchToggle = document.getElementById('mobile-search-toggle');
  const mobileSearchPanel = document.getElementById('mobile-search-panel');
  const mobileSearchInput = document.getElementById('mobileSearchInput');

  if (mobileSearchToggle && mobileSearchPanel) {
    mobileSearchToggle.addEventListener('click', () => {
      mobileSearchPanel.classList.toggle('is-open');
      if (mobileSearchPanel.classList.contains('is-open')) {
        mobileSearchInput.focus();
      }
    });
  }

  if (mobileSearchInput) {
    mobileSearchInput.addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase();
      const iframes = document.querySelectorAll('.card-frame');
      iframes.forEach(iframe => {
        if (iframe.contentWindow) {
          iframe.contentWindow.postMessage({ type: 'SEARCH', query: query }, '*');
        }
      });
    });
  }
});

// ==========================================
// GLOBAL SEARCH OVERLAY LOGIC (HYDRATED FROM SUPABASE)
// ==========================================
const searchIndex = [
  { type: 'product', id: "hydrating-barrier-cream", category: "Skincare", name: "Hydrating Barrier Cream", desc: "Moisturizes and calms dry, sensitive skin.", price: 4600, is_prescription_only: false },
  { type: 'product', id: "daily-vitamin-c-zinc", category: "Immunity", name: "Daily Vitamin C & Zinc", desc: "High absorption everyday immunity support.", price: 18000, is_prescription_only: false },
  { type: 'product', id: "night-sleep-support", category: "Sleep & Rest", name: "Night Sleep Support", desc: "Natural herbal formula for peaceful sleep.", price: 22000, is_prescription_only: false },
  { type: 'product', id: "omega-3-fish-oil", category: "Heart Health", name: "Omega-3 Fish Oil", desc: "Triple strength EPA/DHA for brain and heart.", price: 28200, is_prescription_only: false },
  { type: 'product', id: "digestive-enzymes", category: "Gut Health", name: "Digestive Enzymes", desc: "Breaks down complex foods to ease bloating.", price: 26000, is_prescription_only: false },
  { type: 'page', id: "consult-pharmacist", category: "Service", name: "Talk to a Pharmacist", desc: "Free medication advice and clinical consults.", target: "consultation" },
  { type: 'page', id: "upload-prescription", category: "Service", name: "Upload a Prescription", desc: "Send photos or documents for easy refills.", target: "dispensary" }
];

fetch(`${API_BASE}/api/catalog`)
  .then(r => r.ok ? r.json() : null)
  .then(data => {
    if (!data || !Array.isArray(data.products)) return;
    const liveProducts = data.products.map(p => ({
      type: 'product',
      id: p.id,
      slug: p.slug,
      category: p.category,
      name: p.name,
      desc: `${p.description || ''} (${p.stock_status})`,
      price: Number(p.price_ngn),
      is_prescription_only: Boolean(p.is_prescription_only)
    }));
    const serviceEntries = searchIndex.filter(i => i.type === 'page');
    searchIndex.splice(0, searchIndex.length, ...liveProducts, ...serviceEntries);
  })
  .catch(() => {});

const desktopSearchInput = document.getElementById('searchInput');
const mobileSearchInput = document.getElementById('mobileSearchInput');
const searchOverlay = document.getElementById('search-overlay');
const searchResultsContainer = document.getElementById('search-results-container');
const closeSearchBtn = document.getElementById('close-search-btn');

function closeSearchUI() {
  if (searchOverlay) searchOverlay.style.display = 'none';
  
  if (desktopSearchInput) {
    desktopSearchInput.value = '';
    desktopSearchInput.blur();
    const desktopWrap = desktopSearchInput.closest('.header-search-wrap');
    const desktopBox = desktopSearchInput.closest('.header-search-box');
    if (desktopWrap) desktopWrap.classList.remove('active', 'show', 'open', 'is-open');
    if (desktopBox) desktopBox.classList.remove('active', 'show', 'open', 'is-open');
  }
  
  if (mobileSearchInput) {
    mobileSearchInput.value = '';
    mobileSearchInput.blur();
  }
  
  const mobilePanel = document.getElementById('mobile-search-panel');
  if (mobilePanel) {
    mobilePanel.classList.remove('show', 'active', 'open', 'is-open'); 
    mobilePanel.style.display = ''; 
  }
}

function handleLiveSearch(query) {
  const q = query.toLowerCase().trim();
  
  if (q.length === 0) {
    searchOverlay.style.display = 'none';
    return;
  }

  const results = searchIndex.filter(item => 
    item.name.toLowerCase().includes(q) || 
    item.category.toLowerCase().includes(q) ||
    item.desc.toLowerCase().includes(q)
  );

  if (results.length > 0) {
    searchResultsContainer.innerHTML = results.map(item => {
      if (item.type === 'product') {
        const safeName = item.name.replace(/'/g, "\\'");
        return `
          <div class="search-result-item" style="cursor: pointer;" onclick="navFromSearch('apothecary', '${safeName}')">
            <div class="search-result-info">
              <span style="font-size: 0.65rem; font-weight: 700; color: #777; text-transform: uppercase;">${item.category}</span>
              <h4 style="color: inherit; margin: 0.2rem 0;">${item.name}</h4>
              <p style="margin: 0; font-size: 0.8rem; color: #666;">${item.desc}</p>
            </div>
            <div class="search-result-action">
              <span style="font-weight: 800; font-size: 1rem;">₦${item.price.toLocaleString('en-NG', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
              <button class="btn-pill btn-primary" style="padding: 0.4rem 0.9rem; font-size: 0.7rem; border-radius: 999px;" 
                      onclick="event.stopPropagation(); addFromSearch('${item.id}', '${safeName}', ${item.price}, ${Boolean(item.is_prescription_only)}, this)">
                ADD
              </button>
            </div>
          </div>
        `;
      } else {
        return `
          <div class="search-result-item" style="cursor: pointer;" onclick="navFromSearch('${item.target}')">
            <div class="search-result-info">
              <span style="font-size: 0.65rem; font-weight: 700; color: #777; text-transform: uppercase;">${item.category}</span>
              <h4 style="color: inherit; margin: 0.2rem 0;">${item.name}</h4>
              <p style="margin: 0; font-size: 0.8rem; color: #666;">${item.desc}</p>
            </div>
            <div class="search-result-action">
              <button class="btn-pill" style="padding: 0.4rem 0.9rem; font-size: 0.7rem; border-radius: 999px; background: transparent; border: 1.5px solid #1D0A35; color: #1D0A35; font-weight: 700;">
                OPEN &rarr;
              </button>
            </div>
          </div>
        `;
      }
    }).join('');
  } else {
    searchResultsContainer.innerHTML = `
      <div style="padding: 1.5rem; text-align: center; color: #666; font-size: 0.88rem;">
        <p style="margin-bottom: 0.75rem;">"${query}" is not listed in our online catalog yet.</p>
        <button class="btn-pill btn-primary" style="padding: 0.45rem 1rem; font-size: 0.75rem;" onclick="navFromSearch('dispensary')">
          Upload Prescription / Request from Uyo Desk &rarr;
        </button>
      </div>`;
  }
  
  searchOverlay.style.display = 'flex';
}

window.addFromSearch = function(id, name, price, isPrescriptionOnly, btnEl) {
  btnEl.innerText = '✓ ADDED';
  btnEl.style.background = '#22C55E';
  btnEl.style.color = '#FFF';
  btnEl.style.border = 'none';

  window.postMessage({
    type: 'ADD_TO_CART',
    item: { id, name, price, is_prescription_only: isPrescriptionOnly }
  }, '*');
  setTimeout(() => closeSearchUI(), 800);
};

window.navFromSearch = function(targetPage, itemName = null) {
  if (window.navigateTo) window.navigateTo(targetPage);

  if (itemName) {
    const targetCard = document.querySelector(`.page-card[data-page="${targetPage}"]`);
    const iframe = targetCard ? targetCard.querySelector('.card-frame') : null;
    setTimeout(() => {
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage({ type: 'SCROLL_TO_ITEM', itemName: itemName }, '*');
      }
    }, 300);
  }
  
  closeSearchUI();
};

if (desktopSearchInput) desktopSearchInput.addEventListener('input', (e) => handleLiveSearch(e.target.value));
if (mobileSearchInput) mobileSearchInput.addEventListener('input', (e) => handleLiveSearch(e.target.value));
if (closeSearchBtn) closeSearchBtn.addEventListener('click', closeSearchUI);

document.addEventListener('click', (e) => {
  if (!e.target.closest('#search-overlay') && 
      !e.target.closest('.header-search-wrap') && 
      !e.target.closest('.mobile-search-panel') && 
      !e.target.closest('#mobile-search-toggle')) {
    closeSearchUI();
  }
});

window.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'CLOSE_SEARCH') {
    closeSearchUI();
  }
});

// --- APPLE WALLET STACK SCROLL LOGIC ---
const deckStage = document.querySelector('.deck-stage');
let isDragging = false;
let startY = 0;
let currentYOffset = 0;
let savedYOffset = 0;

function applyStackOffset(offset) {
  currentYOffset = Math.max(-360, Math.min(0, offset));
  document.querySelectorAll('.deck-stage.deck-active .page-card').forEach(card => {
    card.style.marginTop = `${currentYOffset}px`;
  });
}

if (deckStage) {
  // Touch drag (mobile)
  deckStage.addEventListener('touchstart', (e) => {
    if (!deckStage.classList.contains('deck-active')) return;
    isDragging = true;
    startY = e.touches[0].clientY;
  }, { passive: true });

  deckStage.addEventListener('touchmove', (e) => {
    if (!deckStage.classList.contains('deck-active') || !isDragging) return;
    e.preventDefault();
    const distance = e.touches[0].clientY - startY;
    applyStackOffset(savedYOffset + distance);
  }, { passive: false });

  deckStage.addEventListener('touchend', () => {
    if (!isDragging) return;
    isDragging = false;
    savedYOffset = currentYOffset;
  });

  // Mouse wheel / trackpad (desktop)
  deckStage.addEventListener('wheel', (e) => {
    if (!deckStage.classList.contains('deck-active')) return;
    e.preventDefault();
    savedYOffset = currentYOffset - e.deltaY * 0.6;
    applyStackOffset(savedYOffset);
  }, { passive: false });

  const menuToggleBtn = document.querySelector('.btn-icon-toggle');
  if (menuToggleBtn) {
    menuToggleBtn.addEventListener('click', () => {
      if (!deckStage.classList.contains('deck-active')) {
        savedYOffset = 0;
        currentYOffset = 0;
        document.querySelectorAll('.page-card').forEach(card => {
          card.style.marginTop = '0px';
        });
      }
    });
  }
}

// ==========================================
// MINIMAL 3-BUTTON DOCK & UNIFIED REMEDY POP-UP
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  const quickDock = document.getElementById('quick-dock');
  const dockMainTrigger = document.getElementById('dock-main-trigger');
  const remedyDockBtn = document.getElementById('remedy-dock-btn');
  const remedyPopup = document.getElementById('remedy-popup');
  const remedyMinimizeBtn = document.getElementById('remedy-minimize-btn');
  const remedyForm = document.getElementById('remedy-form');
  const remedyInput = document.getElementById('remedy-input');
  const remedyMessages = document.getElementById('remedy-messages');
  const remedyChips = document.querySelectorAll('.remedy-chip');
  const shopBadge = document.getElementById('remedy-shop-badge');
  const modeSubtitle = document.getElementById('remedy-mode-subtitle');

  // Remembers if Remedy was open when the dock X button minimized/collapsed everything
  let wasRemedyOpenBeforeCollapse = false;

  // Auto-detect Uyo branch hours (8:00 AM - 9:00 PM)
  function updatePharmacyStatus() {
    if (!shopBadge) return;
    const hour = new Date().getHours();
    const isOpen = hour >= 8 && hour < 21;
    shopBadge.textContent = isOpen ? 'SHOP OPEN' : 'SHOP CLOSED';
    shopBadge.classList.toggle('is-open-hours', isOpen);
    if (modeSubtitle) {
      modeSubtitle.textContent = isOpen
        ? 'Live Inventory & Pharmacist Desk'
        : 'After-Hours Care & Morning Reservation';
    }
  }
  updatePharmacyStatus();

  function setRemedyOpen(shouldOpen) {
    if (!remedyPopup) return;
    remedyPopup.classList.toggle('is-open', shouldOpen);
    remedyPopup.setAttribute('aria-hidden', String(!shouldOpen));
    if (remedyDockBtn) remedyDockBtn.classList.toggle('is-active', shouldOpen);
    if (shouldOpen) {
      if (remedyMessages) remedyMessages.scrollTop = remedyMessages.scrollHeight;
      if (remedyInput) setTimeout(() => remedyInput.focus(), 150);
    }
  }

  function toggleRemedyPopup(forceState) {
    if (!remedyPopup) return;
    const shouldOpen = typeof forceState === 'boolean'
      ? forceState
      : !remedyPopup.classList.contains('is-open');
    setRemedyOpen(shouldOpen);
    if (!shouldOpen) {
      wasRemedyOpenBeforeCollapse = false;
    }
  }

  if (dockMainTrigger && quickDock) {
    dockMainTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isCurrentlyExpanded = quickDock.classList.contains('is-expanded');

      if (isCurrentlyExpanded) {
        // Clicking X: minimize Remedy if open, save state, and collapse dock
        const isRemedyOpen = remedyPopup?.classList.contains('is-open') || false;
        wasRemedyOpenBeforeCollapse = isRemedyOpen;
        if (isRemedyOpen) {
          setRemedyOpen(false);
        }
        quickDock.classList.remove('is-expanded');
      } else {
        // Re-opening dock: restore Remedy if it was open before X was clicked
        quickDock.classList.add('is-expanded');
        if (wasRemedyOpenBeforeCollapse) {
          setRemedyOpen(true);
          wasRemedyOpenBeforeCollapse = false;
        }
      }
    });
  }

  // Clicking the Remedy spark icon inside the expanded dock toggles it directly
  if (remedyDockBtn) {
    remedyDockBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleRemedyPopup();
    });
  }

  // Clicking the "-" minimize button in the Remedy header minimizes Remedy while keeping dock expanded
  if (remedyMinimizeBtn) {
    remedyMinimizeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      wasRemedyOpenBeforeCollapse = false;
      setRemedyOpen(false);
    });
  }

  // Clicking outside minimizes & collapses while preserving state for next reopen
  document.addEventListener('click', (e) => {
    if (quickDock && !e.target.closest('#quick-dock') && !e.target.closest('#remedy-popup')) {
      const isRemedyOpen = remedyPopup?.classList.contains('is-open') || false;
      if (isRemedyOpen) {
        wasRemedyOpenBeforeCollapse = true;
        setRemedyOpen(false);
      }
      quickDock.classList.remove('is-expanded');
    }
  });

  async function sendRemedyMessage(text) {
    if (!text || !remedyMessages) return;

    const userBubble = document.createElement('div');
    userBubble.className = 'remedy-msg user';
    userBubble.textContent = text;
    remedyMessages.appendChild(userBubble);
    remedyMessages.scrollTop = remedyMessages.scrollHeight;

    const botBubble = document.createElement('div');
    botBubble.className = 'remedy-msg bot';
    botBubble.innerHTML = '<span class="remedy-msg-label">REMEDY ASSISTANT</span>Checking One Stop Pharmacy...';
    remedyMessages.appendChild(botBubble);
    remedyMessages.scrollTop = remedyMessages.scrollHeight;

    try {
      const res = await fetch(`${API_BASE}/api/remedy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      if (res.ok) {
        const data = await res.json();
        botBubble.innerHTML = `<span class="remedy-msg-label">REMEDY ASSISTANT</span>${data.reply || data.message}`;
        remedyMessages.scrollTop = remedyMessages.scrollHeight;
        return;
      }
    } catch (_) {
      // Fallback when static site runs standalone
    }

    const lower = text.toLowerCase();
    setTimeout(() => {
      if (lower.includes('amoxil') || lower.includes('amoxicillin') || lower.includes('stock')) {
        botBubble.innerHTML = '<span class="remedy-msg-label">INVENTORY &bull; UYO</span><strong>Amoxicillin 500mg</strong> is carried at our Uyo dispensary (prescription required). You can upload your prescription or reserve it for pickup in the <strong>Prescriptions</strong> tab.';
      } else if (lower.includes('headache') || lower.includes('migraine') || lower.includes('fever') || lower.includes('remedy')) {
        botBubble.innerHTML = '<span class="remedy-msg-label">HOME CARE GUIDANCE</span>Rest in a cool, dim room, hydrate steadily with water, and apply a cool compress to your forehead. Avoid taking multiple pain relievers together—tap the phone icon in the dock to speak with our on-call pharmacist.';
      } else if (lower.includes('branch') || lower.includes('location') || lower.includes('uyo') || lower.includes('where')) {
        botBubble.innerHTML = '<span class="remedy-msg-label">UYO BRANCHES</span>Our primary dispensary serves Uyo with same-day doorstep delivery and counter pickup (8:00 AM – 9:00 PM).';
      } else {
        botBubble.innerHTML = '<span class="remedy-msg-label">REMEDY ASSISTANT</span>I can help check medication stock, queue a prescription refill, or connect you directly to our Uyo pharmacist desk.';
      }
      remedyMessages.scrollTop = remedyMessages.scrollHeight;
    }, 350);
  }

  remedyChips.forEach(chip => {
    chip.addEventListener('click', () => {
      const prompt = chip.getAttribute('data-prompt');
      if (prompt) sendRemedyMessage(prompt);
    });
  });

  if (remedyForm && remedyInput) {
    remedyForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = remedyInput.value.trim();
      if (!text) return;
      remedyInput.value = '';
      sendRemedyMessage(text);
    });
  }
});