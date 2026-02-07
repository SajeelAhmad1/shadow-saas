// Show alert notification
function showAlert(message, type = 'success') {
  const alert = document.createElement('div');
  alert.className = `alert alert-${type}`;
  alert.textContent = message;
  document.body.appendChild(alert);

  setTimeout(() => {
    alert.style.animation = 'slideOut 0.3s ease-out';
    setTimeout(() => {
      document.body.removeChild(alert);
    }, 300);
  }, 3000);
}

// Save button event listener
document.getElementById("saveButton").addEventListener("click", function() {
  const token = document.getElementById("tokenInput").value.trim();

  if (!token) {
    showAlert("Please paste a valid token.", 'warning');
    return;
  }

  // Retrieve existing tokens
  chrome.storage.sync.get("employeeTokens", function(data) {
    let tokens = data.employeeTokens || [];
    
    // Check if token already exists
    if (tokens.length > 0 && tokens[0] === token) {
      showAlert("This token is already saved.", 'warning');
      return;
    }
    
    // Replace existing token with new one (keep only one token)
    tokens = [token];
    
    // Save updated array
    chrome.storage.sync.set({ employeeTokens: tokens }, function() {
      if (data.employeeTokens && data.employeeTokens.length > 0) {
        showAlert("✓ Token replaced successfully!", 'success');
      } else {
        showAlert("✓ Token saved successfully!", 'success');
      }
      displayTokens();
      document.getElementById("tokenInput").value = "";
    });
  });
});

// Display all saved tokens
function displayTokens() {
  chrome.storage.sync.get("employeeTokens", function(data) {
    const tokens = data.employeeTokens || [];
    const tokenList = document.getElementById("tokenList");
    const tokenCount = document.getElementById("tokenCount");
    
    tokenList.innerHTML = "";
    tokenCount.textContent = tokens.length;
    
    if (tokens.length === 0) {
      tokenList.innerHTML = `
        <div class="empty-state">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
          </svg>
          <p>No token configured yet.<br>Add your token above to get started.</p>
        </div>
      `;
      return;
    }
    
    tokens.forEach((token, index) => {
      const li = document.createElement("li");
      
      const tokenText = document.createElement("span");
      tokenText.className = "token-text";
      tokenText.textContent = token;
      
      const deleteBtn = document.createElement("button");
      deleteBtn.className = "btn btn-delete";
      deleteBtn.innerHTML = "🗑️ Remove";
      deleteBtn.addEventListener("click", function() {
        deleteToken(index);
      });
      
      li.appendChild(tokenText);
      li.appendChild(deleteBtn);
      tokenList.appendChild(li);
    });
  });
}

// Delete a token by index
function deleteToken(index) {
  if (!confirm("Are you sure you want to delete this token? This will remove your access.")) {
    return;
  }

  chrome.storage.sync.get("employeeTokens", function(data) {
    let tokens = data.employeeTokens || [];
    tokens.splice(index, 1);
    
    chrome.storage.sync.set({ employeeTokens: tokens }, function() {
      showAlert("Token removed successfully!", 'success');
      displayTokens();
    });
  });
}

// Handle Enter key press in input
document.getElementById("tokenInput").addEventListener("keypress", function(e) {
  if (e.key === "Enter") {
    document.getElementById("saveButton").click();
  }
});

// Load and display tokens when page loads
document.addEventListener("DOMContentLoaded", function() {
  displayTokens();
  
  // Focus on input field
  document.getElementById("tokenInput").focus();
});