let RECORD_ALL_EVENTS = false;

let hasLoggedPurchase = false;
let hasLoggedOAuth = false;
let detectedEmails = new Set();
let purchaseCompleted = false;
let hasLoggedCart = false;
let hasLoggedCheckout = false;

// Event tracking flags
let cartDetected = false;
let checkoutDetected = false;
let purchaseDetected = false;

// Storage for event data
let storedCartData = null;
let storedCheckoutData = null;
let storedPurchaseData = null;

// Retry logic for detection
async function detectWithRetry(detectionFunction, maxRetries = 10, delay = 5000) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    console.log(`🔄 Attempt ${attempt}/${maxRetries} to detect details...`);
    
    const details = detectionFunction();
    
    // Check if we got meaningful data (price is the key indicator)
    if (details.price && details.price !== '0') {
      console.log(`✓ Successfully detected on attempt ${attempt}`);
      return details;
    }
    
    if (attempt < maxRetries) {
      console.log(`⏳ Price not found, waiting ${delay}ms before retry...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  console.log('⚠️ Max retries reached, returning partial data');
  return detectionFunction();
}

// Function to validate and send data if all events are detected
function validateAndSendData() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🔍 VALIDATION CHECK:');
  console.log('  Cart Detected:', cartDetected);
  console.log('  Checkout Detected:', checkoutDetected);
  console.log('  Purchase Detected:', purchaseDetected);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  // Check if all three events have been detected
  if (cartDetected && checkoutDetected && purchaseDetected) {
    RECORD_ALL_EVENTS = true;
    console.log('✅ ALL EVENTS DETECTED! Setting RECORD_ALL_EVENTS = true');
    console.log('📤 Sending all event data to backend...');
    
    // Send all three events to backend
    if (storedCartData) {
      chrome.runtime.sendMessage({
        type: 'CART_DETECTED',
        data: storedCartData
      });
      console.log('✓ Cart data sent to backend');
    }
    
    if (storedCheckoutData) {
      chrome.runtime.sendMessage({
        type: 'CHECKOUT_DETECTED',
        data: storedCheckoutData
      });
      console.log('✓ Checkout data sent to backend');
    }
    
    if (storedPurchaseData) {
      chrome.runtime.sendMessage({
        type: 'PURCHASE_COMPLETED',
        data: storedPurchaseData
      });
      console.log('✓ Purchase data sent to backend');
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ ALL EVENT DATA SENT SUCCESSFULLY');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
  } else if (purchaseDetected && !RECORD_ALL_EVENTS) {
    // If we only have purchase data and not all events, send only purchase
    console.log('⚠️ Not all events detected. Sending only PURCHASE data...');
    
    if (storedPurchaseData) {
      chrome.runtime.sendMessage({
        type: 'PURCHASE_COMPLETED',
        data: storedPurchaseData
      });
      console.log('✓ Purchase data sent to backend');
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  }
}

// Function to check if current page is a purchase confirmation/success page
function isPurchaseConfirmationPage() {
  const currentUrl = window.location.href.toLowerCase();
  const pageText = document.body.innerText.toLowerCase();
  
  const confirmationUrlKeywords = [
    'success',
    'confirmation',
    'thank-you',
    'thankyou',
    'order-complete',
    'order-success',
    'purchase-complete',
    'receipt',
    'order-received',
    'payment-success',
    'confirmed'
  ];
  
  const isConfirmationUrl = confirmationUrlKeywords.some(keyword => 
    currentUrl.includes(keyword)
  );
  
  const confirmationPageKeywords = [
    'thank you for your purchase',
    'thank you for your order',
    'order confirmed',
    'purchase confirmed',
    'payment successful',
    'order complete',
    'purchase complete',
    'your order has been placed',
    'order number',
    'order #',
    'order#',
    'confirmation number',
    'order id:',
    'transaction id',
    'payment received',
    'successfully purchased',
    'order received',
    'purchase successful'
  ];
  
  const hasConfirmationContent = confirmationPageKeywords.some(keyword => 
    pageText.includes(keyword)
  );
  
  const hasOrderNumber = /order\s*#?\s*:?\s*[a-z0-9]{5,}/i.test(pageText) ||
                         /confirmation\s*#?\s*:?\s*[a-z0-9]{5,}/i.test(pageText) ||
                         /transaction\s*#?\s*:?\s*[a-z0-9]{5,}/i.test(pageText);
  
  return (isConfirmationUrl || hasConfirmationContent) && hasOrderNumber;
}

// Function to check if we're on a checkout page (NOT confirmation)
function isCheckoutPage() {
  const currentUrl = window.location.href.toLowerCase();
  const pageText = document.body.innerText.toLowerCase();
  const pageTitle = document.title.toLowerCase();
  
  if (isPurchaseConfirmationPage()) {
    return false;
  }
  
  const checkoutUrlKeywords = [
    '/checkout',
    '/payment',
    '/billing',
    '/pay',
    'checkout.php',
    'checkout.html',
    'checkout.aspx',
    'onestepcheckout',
    'one-step-checkout',
    'step-checkout',
    'secure-checkout',
    'express-checkout',
    '/order/review',
    '/order/payment'
  ];
  
  const isCheckoutUrl = checkoutUrlKeywords.some(keyword => 
    currentUrl.includes(keyword)
  );
  
  const checkoutSelectors = [
    '.checkout',
    '#checkout',
    '[class*="checkout-page"]',
    '[class*="payment-page"]',
    '[class*="billing-page"]',
    '[id*="checkout"]',
    '[data-checkout]',
    '.checkout-container',
    '.payment-form',
    '.billing-form',
    '[role="checkout"]',
    'form[action*="checkout"]',
    'form[action*="payment"]'
  ];
  
  let hasCheckoutElement = false;
  for (const selector of checkoutSelectors) {
    if (document.querySelector(selector)) {
      hasCheckoutElement = true;
      break;
    }
  }
  
  const checkoutTitleKeywords = [
    'checkout',
    'payment',
    'billing',
    'review order',
    'place order'
  ];
  
  const hasCheckoutTitle = checkoutTitleKeywords.some(keyword => 
    pageTitle.includes(keyword)
  );
  
  const checkoutPageKeywords = [
    'place order',
    'place your order',
    'complete purchase',
    'complete order',
    'confirm payment',
    'payment information',
    'payment method',
    'billing information',
    'billing address',
    'shipping address',
    'delivery address',
    'credit card',
    'debit card',
    'card number',
    'cvv',
    'expiry date',
    'payment details',
    'order summary',
    'review order',
    'review your order',
    'finalize order',
    'complete checkout',
    'secure checkout',
    'pay now',
    'buy now',
    'submit order',
    'confirm order'
  ];
  
  const hasCheckoutContent = checkoutPageKeywords.some(keyword => 
    pageText.includes(keyword)
  );
  
  const formFieldSelectors = [
    'input[name*="card"]',
    'input[name*="billing"]',
    'input[name*="payment"]',
    'input[type="tel"]',
    'input[autocomplete="cc-number"]',
    'input[autocomplete="cc-exp"]',
    'input[autocomplete="cc-csc"]',
    'select[name*="month"]',
    'select[name*="year"]',
    'input[name*="cvv"]',
    'input[name*="cvc"]'
  ];
  
  let hasPaymentFields = false;
  for (const selector of formFieldSelectors) {
    if (document.querySelector(selector)) {
      hasPaymentFields = true;
      break;
    }
  }
  
  const orderButtonSelectors = [
    'button[type="submit"]',
    'input[type="submit"]',
    '.place-order',
    '.complete-order',
    '[class*="place-order"]',
    '[class*="submit-order"]',
    '[id*="place-order"]'
  ];
  
  let hasOrderButton = false;
  for (const selector of orderButtonSelectors) {
    const elements = document.querySelectorAll(selector);
    for (const el of elements) {
      const text = el.textContent.toLowerCase() || el.value?.toLowerCase() || '';
      if (text.includes('place order') || 
          text.includes('complete') || 
          text.includes('pay now') ||
          text.includes('submit order') ||
          text.includes('confirm order') ||
          text.includes('buy now')) {
        hasOrderButton = true;
        break;
      }
    }
    if (hasOrderButton) break;
  }
  
  return isCheckoutUrl || hasCheckoutElement || hasCheckoutTitle || 
         (hasCheckoutContent && (hasPaymentFields || hasOrderButton));
}

// Function to check if we're on a cart page
function isCartPage() {
  const currentUrl = window.location.href.toLowerCase();
  const pageText = document.body.innerText.toLowerCase();
  const pageTitle = document.title.toLowerCase();
  
  if (isPurchaseConfirmationPage()) {
    return false;
  }
  
  const cartUrlKeywords = [
    '/cart',
    '/basket',
    '/bag',
    '/shopping-cart',
    '/shoppingcart',
    '/shopping_cart',
    'cart.php',
    'cart.html',
    'cart.aspx',
    'viewcart',
    'view-cart',
    'mycart',
    'my-cart'
  ];
  
  const isCartUrl = cartUrlKeywords.some(keyword => 
    currentUrl.includes(keyword)
  );
  
  const cartSelectors = [
    '.cart',
    '#cart',
    '[class*="shopping-cart"]',
    '[class*="shoppingcart"]',
    '[id*="shopping-cart"]',
    '[class*="cart-page"]',
    '[class*="basket"]',
    '[data-cart]',
    '.cart-container',
    '.shopping-basket',
    '[role="cart"]'
  ];
  
  let hasCartElement = false;
  for (const selector of cartSelectors) {
    if (document.querySelector(selector)) {
      hasCartElement = true;
      break;
    }
  }
  
  const cartTitleKeywords = [
    'cart',
    'basket',
    'shopping bag',
    'your bag'
  ];
  
  const hasCartTitle = cartTitleKeywords.some(keyword => 
    pageTitle.includes(keyword)
  );
  
  const cartPageKeywords = [
    'shopping cart',
    'your cart',
    'cart total',
    'items in cart',
    'item in cart',
    'proceed to checkout',
    'continue to checkout',
    'go to checkout',
    'checkout now',
    'shopping bag',
    'your bag',
    'cart summary',
    'cart subtotal',
    'empty cart',
    'cart is empty',
    'remove from cart',
    'update cart',
    'continue shopping',
    'view cart',
    'shopping basket',
    'basket total'
  ];
  
  const hasCartContent = cartPageKeywords.some(keyword => 
    pageText.includes(keyword)
  );
  
  const checkoutButtonSelectors = [
    'button[type="submit"]',
    'a.checkout',
    '.checkout-button',
    '[class*="checkout"]',
    'input[type="submit"]'
  ];
  
  let hasCheckoutButton = false;
  for (const selector of checkoutButtonSelectors) {
    const elements = document.querySelectorAll(selector);
    for (const el of elements) {
      const text = el.textContent.toLowerCase();
      if (text.includes('checkout') || text.includes('proceed') || text.includes('continue')) {
        hasCheckoutButton = true;
        break;
      }
    }
    if (hasCheckoutButton) break;
  }
  
  return isCartUrl || hasCartElement || hasCartTitle || (hasCartContent && hasCheckoutButton);
}

// Function to detect price from page
function detectPrice() {
  const pageText = document.body.innerText;
  
  const totalPriceSelectors = [
    '.grand-total',
    '.order-total',
    '.total-amount',
    '.final-total',
    '.total-price',
    '.amount-total',
    '.payment-due__price',
    '.payment-summary__total',
    '[data-test="total"]',
    '[data-testid="total"]',
    '[data-testid="grand-total"]',
    '#order-total',
    '#grand-total',
    '.cart-total',
    '.checkout-total',
    '.confirmation-total',
    '.order-summary-total',
    '[class*="total"][class*="price"]',
    '[class*="grand"][class*="total"]',
    '.final-price',
    '.final-amount',
    '.payment-amount',
    '.payment-total',
    '.charged-amount',
    '[itemprop="totalPrice"]',
    '[itemprop="total"]',
    '.basket-total',
    '.subtotal',
    '[data-cart-total]',
    '#cart-total',
    '#basket-total'
  ];
  
  for (const selector of totalPriceSelectors) {
    const element = document.querySelector(selector);
    if (element) {
      const priceText = element.textContent.trim();
      if (priceText.match(/[\$€£¥₹]\s*\d+/)) {
        const price = priceText.match(/[\$€£¥₹]\s*\d+(?:,\d{3})*(?:\.\d{2})?/)[0];
        console.log(`✓ Found price using selector: ${selector}`);
        return price;
      }
    }
  }
  
  const textPatterns = [
    /(?:grand\s*)?total[\s:]*[\$€£¥₹]\s*(\d+(?:,\d{3})*(?:\.\d{2})?)/i,
    /(?:order\s*)?total[\s:]*[\$€£¥₹]\s*(\d+(?:,\d{3})*(?:\.\d{2})?)/i,
    /(?:cart\s*)?total[\s:]*[\$€£¥₹]\s*(\d+(?:,\d{3})*(?:\.\d{2})?)/i,
    /(?:payment\s*)?total[\s:]*[\$€£¥₹]\s*(\d+(?:,\d{3})*(?:\.\d{2})?)/i,
    /subtotal[\s:]*[\$€£¥₹]\s*(\d+(?:,\d{3})*(?:\.\d{2})?)/i,
    /[\$€£¥₹]\s*(\d+(?:,\d{3})*(?:\.\d{2})?)\s*(?:grand\s*)?total/i,
    /(?:you\s*)?paid[\s:]*[\$€£¥₹]\s*(\d+(?:,\d{3})*(?:\.\d{2})?)/i,
    /charged[\s:]*[\$€£¥₹]\s*(\d+(?:,\d{3})*(?:\.\d{2})?)/i
  ];
  
  for (const pattern of textPatterns) {
    const match = pageText.match(pattern);
    if (match) {
      const fullMatch = match[0];
      const priceMatch = fullMatch.match(/[\$€£¥₹]\s*\d+(?:,\d{3})*(?:\.\d{2})?/);
      if (priceMatch) {
        console.log(`✓ Found price using text pattern`);
        return priceMatch[0];
      }
    }
  }
  
  const allPrices = [];
  const allElements = document.querySelectorAll('*');
  
  for (const element of allElements) {
    const text = element.textContent;
    if (text.length > 100) continue;
    
    const priceMatches = text.match(/[\$€£¥₹]\s*\d+(?:,\d{3})*(?:\.\d{2})?/g);
    
    if (priceMatches) {
      for (const priceText of priceMatches) {
        const numericValue = parseFloat(priceText.replace(/[\$€£¥₹,\s]/g, ''));
        const elementText = element.textContent.toLowerCase();
        const parentText = element.parentElement?.textContent.toLowerCase() || '';
        
        const isTotalRelated = 
          elementText.includes('total') ||
          elementText.includes('grand') ||
          elementText.includes('paid') ||
          elementText.includes('charged') ||
          parentText.includes('total') ||
          parentText.includes('grand');
        
        allPrices.push({
          price: priceText,
          value: numericValue,
          isTotalRelated: isTotalRelated
        });
      }
    }
  }
  
  if (allPrices.length > 0) {
    allPrices.sort((a, b) => {
      if (a.isTotalRelated && !b.isTotalRelated) return -1;
      if (!a.isTotalRelated && b.isTotalRelated) return 1;
      return b.value - a.value;
    });
    
    console.log(`✓ Found price by analyzing all prices (${allPrices.length} found)`);
    return allPrices[0].price;
  }
  
  return null;
}

// Function to detect product name
function detectProductName() {
  const productSelectors = [
    '.order-item',
    '.purchased-item',
    '.product-name',
    '.item-name',
    '[data-product-name]',
    '.confirmation-item',
    '.order-summary-item',
    '[itemprop="name"]',
    '.plan-name',
    '.subscription-plan'
  ];
  
  for (const selector of productSelectors) {
    const element = document.querySelector(selector);
    if (element) {
      return element.textContent.trim();
    }
  }
  
  const metaProductName = document.querySelector('meta[property="og:title"]');
  if (metaProductName) {
    return metaProductName.getAttribute('content');
  }
  
  const title = document.title;
  if (title && !title.toLowerCase().includes('cart') && !title.toLowerCase().includes('basket')) {
    return title.split(/[-|]/)[0].trim();
  }
  
  return null;
}

// Function to detect order number
function detectOrderNumber() {
  const pageText = document.body.innerText;
  
  const orderNumberPatterns = [
    /order\s*#?\s*:?\s*([a-z0-9-]{5,})/i,
    /confirmation\s*#?\s*:?\s*([a-z0-9-]{5,})/i,
    /transaction\s*#?\s*:?\s*([a-z0-9-]{5,})/i,
    /order\s*number\s*:?\s*([a-z0-9-]{5,})/i,
    /order\s*id\s*:?\s*([a-z0-9-]{5,})/i
  ];
  
  for (const pattern of orderNumberPatterns) {
    const match = pageText.match(pattern);
    if (match) {
      return match[1].trim();
    }
  }
  
  return null;
}

// Function to detect purchase details
function detectPurchaseDetails() {
  const purchaseInfo = {
    productName: detectProductName(),
    price: detectPrice(),
    orderNumber: detectOrderNumber()
  };
  
  console.log('Detection summary:', purchaseInfo);
  return purchaseInfo;
}

// Function to check if we're on Gmail
function isGmail() {
  return window.location.hostname.includes('mail.google.com');
}

// Function to check if we're on Outlook
function isOutlook() {
  return window.location.hostname.includes('outlook.live.com') || 
         window.location.hostname.includes('outlook.office.com') ||
         window.location.hostname.includes('outlook.office365.com');
}

// Function to extract website URLs from email body
function extractWebsiteFromEmail() {
  const emailBody = document.body.innerText;
  
  // Extract all URLs from the email
  const urlPattern = /https?:\/\/([a-zA-Z0-9-_.]+\.[a-zA-Z]{2,})/g;
  const matches = emailBody.match(urlPattern);
  
  if (!matches || matches.length === 0) return null;
  
  // Extract domains from URLs
  const domains = matches.map(url => {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname;
    } catch (e) {
      return null;
    }
  }).filter(domain => domain !== null);
  
  // Filter out common tracking/image domains
  const excludedDomains = [
    'google.com',
    'googleapis.com', 
    'gstatic.com',
    'googleusercontent.com',
    'outlook.com',
    'office.com',
    'microsoft.com',
    'live.com'
  ];
  
  const filteredDomains = domains.filter(domain => {
    return !excludedDomains.some(excluded => domain.includes(excluded));
  });
  
  // Return the first non-excluded domain as the likely merchant website
  return filteredDomains.length > 0 ? filteredDomains[0] : null;
}

// Function to detect and log cart page
async function detectCartPage() {
  if (hasLoggedCart) return;
  if (isGmail() || isOutlook()) return;
  
  if (isCartPage()) {
    console.log('🛒 Cart page detected! Starting detection with retries...');

    const cartDetails = await detectWithRetry(detectPurchaseDetails, 10, 5000);
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🛒 CART PAGE DETECTED');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Website:', window.location.hostname);
    console.log('Cart URL:', window.location.href);
    
    if (cartDetails.productName) {
      console.log('Product/Service:', cartDetails.productName);
    }
    if (cartDetails.price) {
      console.log('Cart Total:', cartDetails.price);
    } else {
      console.log('⚠️ Cart Total: NOT FOUND');
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    hasLoggedCart = true;
    
    if (cartDetails.price && cartDetails.price !== '0') {
      cartDetected = true;
      storedCartData = {
        itemName: cartDetails.productName || 'Items in cart',
        price: cartDetails.price,
        website: window.location.hostname,
        url: window.location.href,
        timestamp: new Date().toISOString()
      };
      console.log('✓ Cart data stored');
      
      // Check if we should send data now
      validateAndSendData();
    }
  }
}

// Function to detect and log checkout page
async function detectCheckoutPageEvent() {
  if (hasLoggedCheckout) return;
  if (isGmail() || isOutlook()) return;
  
  if (isCheckoutPage()) {
    console.log('💳 Checkout page detected! Starting detection with retries...');

    const checkoutDetails = await detectWithRetry(detectPurchaseDetails, 10, 5000);
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('💳 CHECKOUT PAGE DETECTED');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Website:', window.location.hostname);
    console.log('Checkout URL:', window.location.href);
    
    if (checkoutDetails.productName) {
      console.log('Product/Service:', checkoutDetails.productName);
    }
    if (checkoutDetails.price) {
      console.log('Total Amount:', checkoutDetails.price);
    } else {
      console.log('⚠️ Total Amount: NOT FOUND');
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    hasLoggedCheckout = true;
    
    if (checkoutDetails.price && checkoutDetails.price !== '0') {
      checkoutDetected = true;
      storedCheckoutData = {
        itemName: checkoutDetails.productName || 'Checkout items',
        price: checkoutDetails.price,
        website: window.location.hostname,
        url: window.location.href,
        timestamp: new Date().toISOString()
      };
      console.log('✓ Checkout data stored');
      
      // Check if we should send data now
      validateAndSendData();
    }
  }
}

// Function to detect completed purchases
async function detectCompletedPurchase() {
  if (isGmail() || isOutlook()) {
    return;
  }
  
  if (purchaseCompleted) return;
  
  if (!isPurchaseConfirmationPage()) {
    return;
  }
  
  console.log('✅ Purchase confirmation page detected! Starting detection with retries...');

  const purchaseDetails = await detectWithRetry(detectPurchaseDetails, 10, 5000);
  
  const hasMinimumInfo = purchaseDetails.orderNumber || 
                         (purchaseDetails.productName && purchaseDetails.price);
  
  if (hasMinimumInfo) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ PURCHASE COMPLETED & CONFIRMED');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Website:', window.location.hostname);
    console.log('Confirmation URL:', window.location.href);
    
    if (purchaseDetails.orderNumber) {
      console.log('Order Number:', purchaseDetails.orderNumber);
    }
    if (purchaseDetails.productName) {
      console.log('Product/Service:', purchaseDetails.productName);
    }
    if (purchaseDetails.price) {
      console.log('Total Amount:', purchaseDetails.price);
    } else {
      console.log('⚠️ Total Amount: NOT FOUND');
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    purchaseCompleted = true;
    hasLoggedPurchase = true;
    
    if (purchaseDetails.price && purchaseDetails.price !== '0') {
      purchaseDetected = true;
      storedPurchaseData = {
        itemName: purchaseDetails.productName || 'Unknown Item',
        price: purchaseDetails.price,
        orderNumber: purchaseDetails.orderNumber || '',
        website: window.location.hostname,
        url: window.location.href,
        timestamp: new Date().toISOString()
      };
      console.log('✓ Purchase data stored');
      
      // Check if we should send data now
      validateAndSendData();
    }
  }
}

// Function to detect Google OAuth flow
// Remove the wasOnOAuthScreen variable - we'll use storage instead

async function detectGoogleOAuth() {
  const currentUrl = window.location.href;
  
  // Check if currently on Google OAuth screen
  if (currentUrl.includes('accounts.google.com') && 
      (currentUrl.includes('signin') || currentUrl.includes('oauth') || currentUrl.includes('challenge'))) {
    
    if (!hasLoggedOAuth) {
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('🔐 GOOGLE OAUTH SCREEN DETECTED');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      
      if (document.referrer && !document.referrer.includes('accounts.google.com')) {
        const referrerUrl = new URL(document.referrer);
        console.log('🌐 User is signing in to:', referrerUrl.hostname);
        
        // Store the referring website in chrome.storage
        chrome.storage.local.set({ 
          oauthInProgress: true,
          oauthReferrer: referrerUrl.hostname,
          oauthTimestamp: Date.now()
        });
      }
      
      console.log('Current OAuth URL:', currentUrl);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    }
    return;
  }
  
  // Check if user just completed OAuth flow
  chrome.storage.local.get(['oauthInProgress', 'oauthReferrer', 'oauthTimestamp'], (data) => {
    if (data.oauthInProgress && !hasLoggedOAuth) {
      // Check if OAuth was started recently (within last 5 minutes)
      const timeSinceOAuth = Date.now() - (data.oauthTimestamp || 0);
      const fiveMinutes = 5 * 60 * 1000;
      
      if (timeSinceOAuth < fiveMinutes) {
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('✅ USER COMPLETED GOOGLE OAUTH');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('🌐 User logged into:', window.location.hostname);
        console.log('  Original website:', data.oauthReferrer);
        console.log('  Current website:', window.location.hostname);
        console.log('  URL:', window.location.href);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        hasLoggedOAuth = true;
        
        // Clear the OAuth state
        chrome.storage.local.remove(['oauthInProgress', 'oauthReferrer', 'oauthTimestamp']);
        
        // Disable cart/checkout/purchase detection after OAuth
        hasLoggedCart = true;
        hasLoggedCheckout = true;
        purchaseCompleted = true;
        
        // Send OAuth completion data to backend
        chrome.runtime.sendMessage({
          type: 'OAUTH_COMPLETED',
          data: {
            provider: 'Google',
            website: window.location.hostname,
            url: window.location.href,
            timestamp: new Date().toISOString()
          }
        });
        console.log('✓ OAuth completion data sent to backend');
      } else {
        // OAuth session expired, clear it
        chrome.storage.local.remove(['oauthInProgress', 'oauthReferrer', 'oauthTimestamp']);
      }
    }
  });
}

// Function to detect purchase confirmation emails in Gmail
async function detectGmailPurchaseEmails() {
  let subject = null;
  let sender = null;
  
  const pageTitle = document.title;
  if (pageTitle && !pageTitle.includes('Gmail')) {
    const parts = pageTitle.split(' - ');
    if (parts.length >= 2) {
      subject = parts[0].trim();
    }
  }
  
  if (!subject) {
    const subjectElement = document.querySelector('h2.hP');
    if (subjectElement) {
      subject = subjectElement.textContent.trim();
    }
  }
  
  if (!subject) return;
  
  const senderElement = document.querySelector('span.go[email]');
  if (senderElement) {
    sender = senderElement.getAttribute('email');
  }
  
  const purchaseConfirmationKeywords = [
    'thank you for purchasing',
    'thank you for your purchase',
    'purchase confirmation',
    'order confirmation',
    'payment received',
    'thank you for your order',
    'order receipt',
    'payment confirmation',
    'subscription confirmation',
    'your order has been',
    'order #',
    'receipt for your'
  ];
  
  const subjectLower = subject.toLowerCase();
  const isPurchaseEmail = purchaseConfirmationKeywords.some(keyword => 
    subjectLower.includes(keyword)
  );
  
  if (isPurchaseEmail && !detectedEmails.has(subject)) {
    detectedEmails.add(subject);
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📧 PURCHASE CONFIRMATION EMAIL (Gmail)');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Subject:', subject);
    console.log('From:', sender || 'Unknown');
    
    // Wait for email content to load
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Try to extract purchase details from email body
    const purchaseDetails = detectPurchaseDetails();
    
    const websiteDomain = window.location.hostname;
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 EMAIL DETAILS:');
    if (purchaseDetails.productName) {
      console.log('  Product/Service:', purchaseDetails.productName);
    }
    if (purchaseDetails.price) {
      console.log('  Price:', purchaseDetails.price);
    }
    if (purchaseDetails.orderNumber) {
      console.log('  Order Number:', purchaseDetails.orderNumber);
    }
    if (websiteDomain) {
      console.log('  Website Domain:', websiteDomain);
    }
    
    // Convert price string to float (remove currency symbols and commas)
    let amountFloat = 0;
    if (purchaseDetails.price) {
      const priceString = purchaseDetails.price.replace(/[\$€£¥₹,\s]/g, '');
      amountFloat = parseFloat(priceString) || 0;
    }
    
    // Prepare data to send (matching database schema)
    const emailData = {
      // Purchase data
      itemName: purchaseDetails.productName || subject,
      amount: amountFloat,
      website: websiteDomain || 'Unknown',
      
      // Website security data
      websiteUrl: websiteDomain || '',
    };
    
    chrome.runtime.sendMessage({
      type: 'PURCHASE_EMAIL_DETECTED',
      data: emailData
    });
    
    console.log('✓ Email data sent to backend');
    
  }
}

// Function to detect purchase confirmation emails in Outlook
async function detectOutlookPurchaseEmails() {
  let subject = null;
  let sender = null;
  
  const pageTitle = document.title;
  if (pageTitle && !pageTitle.includes('Outlook')) {
    subject = pageTitle.split(' - ')[0].trim();
  }
  
  if (!subject) {
    const subjectSelectors = [
      '[aria-label*="Subject"]',
      'div[role="heading"]',
      '.allowTextSelection[role="heading"]'
    ];
    
    for (const selector of subjectSelectors) {
      const element = document.querySelector(selector);
      if (element && element.textContent.trim()) {
        const text = element.textContent.trim();
        if (text.length > 5 && text.length < 200) {
          subject = text;
          break;
        }
      }
    }
  }
  
  if (!subject) return;
  
  const purchaseConfirmationKeywords = [
    'thank you for purchasing',
    'thank you for your purchase',
    'purchase confirmation',
    'order confirmation',
    'payment received',
    'thank you for your order',
    'order receipt',
    'payment confirmation',
    'subscription confirmation',
    'your order has been',
    'order #',
    'receipt for your'
  ];
  
  const subjectLower = subject.toLowerCase();
  const isPurchaseEmail = purchaseConfirmationKeywords.some(keyword => 
    subjectLower.includes(keyword)
  );
  
  if (isPurchaseEmail && !detectedEmails.has(subject)) {
    detectedEmails.add(subject);
    
    const senderSelectors = [
      'button[title*="@"]',
      'span[title*="@"]',
      '[data-convid]'
    ];
    
    for (const selector of senderSelectors) {
      const element = document.querySelector(selector);
      if (element) {
        sender = element.getAttribute('title') || element.textContent.trim();
        if (sender && sender.includes('@')) break;
      }
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📧 PURCHASE CONFIRMATION EMAIL (Outlook)');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Subject:', subject);
    console.log('From:', sender || 'Unknown');
    
    // Wait for email content to load
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Try to extract purchase details from email body
    const purchaseDetails = detectPurchaseDetails();
    
    const websiteDomain = window.location.hostname;
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 EMAIL DETAILS:');
    if (purchaseDetails.productName) {
      console.log('  Product/Service:', purchaseDetails.productName);
    }
    if (purchaseDetails.price) {
      console.log('  Price:', purchaseDetails.price);
    }
    if (purchaseDetails.orderNumber) {
      console.log('  Order Number:', purchaseDetails.orderNumber);
    }
    if (websiteDomain) {
      console.log('  Website Domain:', websiteDomain);
    }
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    // Convert price string to float (remove currency symbols and commas)
    let amountFloat = 0;
    if (purchaseDetails.price) {
      const priceString = purchaseDetails.price.replace(/[\$€£¥₹,\s]/g, '');
      amountFloat = parseFloat(priceString) || 0;
    }
    
    // Prepare data to send (matching database schema)
    const emailData = {
      // Purchase data
      itemName: purchaseDetails.productName || subject,
      amount: amountFloat,
      website: websiteDomain || 'Unknown',
      
      // Website security data
      websiteUrl: websiteDomain || '',
    };
    
    chrome.runtime.sendMessage({
      type: 'PURCHASE_EMAIL_DETECTED',
      data: emailData
    });
    
    console.log('✓ Email data sent to backend');
    
  }
}

// Function to monitor emails
function monitorEmails() {
  if (isGmail()) {
    detectGmailPurchaseEmails();
  } else if (isOutlook()) {
    detectOutlookPurchaseEmails();
  }
}

// Initialize on page load
async function initialize() {
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Debug: Check what page types are detected
  const isCart = isCartPage();
  const isCheckout = isCheckoutPage();
  const isConfirmation = isPurchaseConfirmationPage();
  
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🔍 PAGE TYPE DETECTION:');
  console.log('  Is Cart Page:', isCart);
  console.log('  Is Checkout Page:', isCheckout);
  console.log('  Is Confirmation Page:', isConfirmation);
  console.log('  Current URL:', window.location.href);
  console.log('  RECORD_ALL_EVENTS:', RECORD_ALL_EVENTS);
  if (isCart && isCheckout) {
    console.log('ℹ️ NOTE: Page detected as BOTH cart and checkout');
    console.log('  → Both events will be logged (this is expected for combined pages)');
  }
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  // Check checkout FIRST (higher priority), then cart
  await detectCheckoutPageEvent();
  await detectCartPage();
  
  detectCompletedPurchase();
  detectGoogleOAuth();
  monitorEmails();
}

// Run when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initialize);
} else {
  initialize();
}

// Watch for dynamic content changes
let timeoutId;
const observer = new MutationObserver(() => {
  clearTimeout(timeoutId);
  timeoutId = setTimeout(async () => {
    // Check checkout FIRST (higher priority), then cart
    await detectCheckoutPageEvent();
    await detectCartPage();
    
    detectCompletedPurchase();
    monitorEmails();
  }, 2000);
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});

// Listen for URL changes (for SPAs)
let lastUrl = location.href;
new MutationObserver(() => {
  const currentUrl = location.href;
  if (currentUrl !== lastUrl) {
    lastUrl = currentUrl;
    purchaseCompleted = false;
    hasLoggedCart = false;
    hasLoggedCheckout = false;
    setTimeout(async () => {
      // Check checkout FIRST (higher priority), then cart
      await detectCheckoutPageEvent();
      await detectCartPage();
      detectCompletedPurchase();
    }, 2000);
  }
}).observe(document, { subtree: true, childList: true });

console.log('🔍 Purchase Detection Extension active');
console.log('📊 RECORD_ALL_EVENTS:', RECORD_ALL_EVENTS);