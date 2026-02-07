let employeeData = null;
let lastIncognitoStatus = null;

chrome.runtime.onInstalled.addListener(() => {
  // Check incognito access every 15 seconds
  chrome.alarms.create("incognitoCheck", {
    periodInMinutes: 0.25
  });

  // Fetch employee data every 10 seconds
  chrome.alarms.create("employeeFetch", {
    periodInMinutes: 0.167
  });

  fetchEmployee();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "incognitoCheck") {
    checkIncognitoStatus();
  } else if (alarm.name === "employeeFetch") {
    fetchEmployee();
  }
});

// Listen for purchase messages from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'PURCHASE_DETECTED' || message.type === 'PURCHASE_COMPLETED') {
    handlePurchaseDetected(message.data);
  } else if (message.type === 'CART_DETECTED') {
    handleCartDetected(message.data);
  } else if (message.type === 'CHECKOUT_DETECTED') {
    handleCheckoutDetected(message.data);
  } else if (message.type === 'PURCHASE_EMAIL_DETECTED') {
    handlePurchaseDetected(message.data);
  } else if (message.type === 'OAUTH_COMPLETED') {
    handleOAuthCompleted(message.data);
  }
  return true;
});

function checkIncognitoStatus() {
  chrome.extension.isAllowedIncognitoAccess((allowed) => {
    chrome.storage.local.get("incognitoStatus", (data) => {
      const storedStatus = data.incognitoStatus;
      if (storedStatus !== allowed) {
        handleIncognitoStatusChange(allowed);
      }
    });
  });
}

async function handleIncognitoStatusChange(newStatus) {
  console.log("Incognito status changed to:", newStatus);
  chrome.storage.local.set({ incognitoStatus: newStatus });
  
  if (employeeData) {
    try {
      await updateEmployeeIncognitoStatus(newStatus);
      if (!newStatus) {
        await createAdminAlert(employeeData.id, "Employee disabled incognito mode");
      }
    } catch (error) {
      console.error("Error updating incognito status:", error);
    }
  }
  
  lastIncognitoStatus = newStatus;
}

async function fetchEmployee() {
  try {
    const data = await chrome.storage.sync.get("employeeTokens");
    
    if (!data.employeeTokens || data.employeeTokens.length === 0) {
      return;
    }
    
    const token = data.employeeTokens[0];
    
    const response = await request(
      '/api/employee/detail',
      'GET',
      token
    );
    
    if (response.employee) {
      employeeData = response.employee;
      
      chrome.extension.isAllowedIncognitoAccess((allowed) => {
        if (employeeData.currentIncognitoStatus !== allowed) {
          handleIncognitoStatusChange(allowed);
        }
      });
      
      console.log("Employee data fetched:", employeeData);
    }
  } catch (error) {
    console.error("Error fetching employee:", error);
  }
}

async function updateEmployeeIncognitoStatus(status) {
  try {
    const data = await chrome.storage.sync.get("employeeTokens");
    
    if (!data.employeeTokens || data.employeeTokens.length === 0) {
      return;
    }
    
    const token = data.employeeTokens[0];
    
    await request(
      '/api/employee/incognito-status',
      'PUT',
      token,
      { incognitoStatus: status }
    );
    
    console.log("Employee incognito status updated:", status);
  } catch (error) {
    console.error("Error updating employee incognito status:", error);
  }
}

async function handleCartDetected(cartData) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📦 BACKGROUND: Cart page detected');
  console.log('Cart Data:', cartData);
  
  try {
    const data = await chrome.storage.sync.get("employeeTokens");
    
    if (!data.employeeTokens || data.employeeTokens.length === 0) {
      console.error("❌ No tokens found - cannot log cart event");
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      return;
    }
    
    const token = data.employeeTokens[0];
    console.log('✓ Token found:', token.substring(0, 20) + '...');
    
    console.log('🔒 Checking website security...');
    const securityData = await checkWebsiteSecurity(cartData.website, token);
    console.log('Security check result:', securityData);
    
    console.log('💾 Saving cart event to database...');
    const saveResult = await savePurchase(cartData, token, securityData, 'CART');
    console.log('✓ Cart event saved successfully:', saveResult);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
  } catch (error) {
    console.error('❌ Error handling cart event:', error);
    console.error('Error stack:', error.stack);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  }
}

async function handleCheckoutDetected(checkoutData) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('💳 BACKGROUND: Checkout page detected');
  console.log('Checkout Data:', checkoutData);
  
  try {
    const data = await chrome.storage.sync.get("employeeTokens");
    
    if (!data.employeeTokens || data.employeeTokens.length === 0) {
      console.error("❌ No tokens found - cannot log checkout event");
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      return;
    }
    
    const token = data.employeeTokens[0];
    console.log('✓ Token found:', token.substring(0, 20) + '...');
    
    console.log('🔒 Checking website security...');
    const securityData = await checkWebsiteSecurity(checkoutData.website, token);
    console.log('Security check result:', securityData);
    
    console.log('💾 Saving checkout event to database...');
    const saveResult = await savePurchase(checkoutData, token, securityData, 'CHECKOUT');
    console.log('✓ Checkout event saved successfully:', saveResult);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
  } catch (error) {
    console.error('❌ Error handling checkout event:', error);
    console.error('Error stack:', error.stack);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  }
}

async function handlePurchaseDetected(purchaseData) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('✅ BACKGROUND: Purchase completed');
  console.log('Purchase Data:', purchaseData);
  
  try {
    const data = await chrome.storage.sync.get("employeeTokens");
    
    if (!data.employeeTokens || data.employeeTokens.length === 0) {
      console.error("❌ No tokens found - cannot log purchase");
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      return;
    }
    
    const token = data.employeeTokens[0];
    console.log('✓ Token found:', token.substring(0, 20) + '...');
    
    console.log('🔒 Checking website security...');
    const securityData = await checkWebsiteSecurity(purchaseData.website, token);
    console.log('Security check result:', securityData);
    
    console.log('💾 Saving purchase to database...');
    const saveResult = await savePurchase(purchaseData, token, securityData, 'PURCHASE');
    console.log('✓ Purchase saved successfully:', saveResult);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
  } catch (error) {
    console.error('❌ Error handling purchase:', error);
    console.error('Error stack:', error.stack);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  }
}

async function handleOAuthCompleted(oauthData) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🔐 BACKGROUND: OAuth completed');
  console.log('OAuth Data:', oauthData);
  
  try {
    const data = await chrome.storage.sync.get("employeeTokens");
    
    if (!data.employeeTokens || data.employeeTokens.length === 0) {
      console.error("❌ No tokens found - cannot log OAuth event");
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      return;
    }
    
    const token = data.employeeTokens[0];
    console.log('✓ Token found:', token.substring(0, 20) + '...');
    
    // Save OAuth event to database
    console.log('💾 Saving OAuth event to database...');
    const saveResult = await request(
      '/api/purchases',
      'POST',
      token,
      {
        itemName: `${oauthData.provider} OAuth Login`,
        amount: 0,
        website: oauthData.website,
        websiteUrl: oauthData.url
      }
    );
    console.log('✓ OAuth event saved successfully:', saveResult);
    
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
  } catch (error) {
    console.error('❌ Error handling OAuth event:', error);
    console.error('Error stack:', error.stack);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  }
}

async function checkWebsiteSecurity(websiteUrl, token) {
  try {
    const response = await request(
      '/api/security-score',
      'POST',
      token,
      { url: websiteUrl }
    );
    
    return response;
  } catch (error) {
    console.error('Error checking website security:', error);
    return null;
  }
}

async function savePurchase(purchaseData, token, securityData, eventType = 'PURCHASE') {
  try {
    console.log(`💾 Saving ${eventType} to database...`);
    console.log('Data being sent:', {
      itemName: purchaseData.itemName,
      amount: parsePriceToFloat(purchaseData.price),
      website: purchaseData.website,
      websiteUrl: purchaseData.url
    });
    
    const response = await request(
      '/api/purchases',
      'POST',
      token,
      {
        itemName: purchaseData.itemName,
        amount: parsePriceToFloat(purchaseData.price),
        website: purchaseData.website,
        websiteUrl: purchaseData.url
      }
    );
    
    console.log(`✓ ${eventType} saved to database successfully:`, response);
    return response;
    
  } catch (error) {
    console.error(`❌ Error saving ${eventType} to database:`, error);
    console.error('Error details:', {
      message: error.message,
      stack: error.stack
    });
    throw error;
  }
}

function parsePriceToFloat(priceString) {
  if (!priceString) return 0;
  const cleaned = priceString.replace(/[$€£¥₹,\s]/g, '');
  const match = cleaned.match(/(\d+\.?\d*)/);
  return match ? parseFloat(match[1]) : 0;
}

async function request(path, method = 'GET', token, body) {
  const headers = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const options = {
    method,
    headers,
  };

  if (body !== undefined && method !== 'GET') {
    options.body = JSON.stringify(body);
  }

  const url = "http://localhost:3000" + path;
  
  console.log(`🌐 Making ${method} request to:`, url);
  console.log('Request body:', body);

  try {
    const response = await fetch(url, options);

    console.log('Response status:', response.status, response.statusText);

    const contentType = response.headers.get('content-type');
    const data = contentType?.includes('application/json')
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      console.error('❌ Request failed:', {
        status: response.status,
        statusText: response.statusText,
        data: data
      });
      throw new Error(
        data?.message || `HTTP ${response.status} ${response.statusText}`
      );
    }

    console.log('✓ Request successful, response:', data);
    return data;
  } catch (error) {
    console.error('❌ Request error:', error);
    throw error;
  }
}

console.log('Background script loaded');