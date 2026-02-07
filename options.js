document.getElementById("saveButton").addEventListener("click", function() {
  const token = document.getElementById("tokenInput").value.trim();

  if (token) {
    // Retrieve existing tokens
    chrome.storage.sync.get("employeeTokens", function(data) {
      let tokens = data.employeeTokens || []; // Default to empty array if none exist
      
      // Check if token already exists
      if (tokens.includes(token)) {
        alert("This token is already saved.");
        return;
      }
      
      // Add new token to the array
      tokens.push(token);
      
      // Save updated array
      chrome.storage.sync.set({ employeeTokens: tokens }, function() {
        alert("Token saved successfully!");
        displayTokens(); // Refresh the display
        document.getElementById("tokenInput").value = ""; // Clear input
      });
    });
  } else {
    alert("Please paste a valid token.");
  }
});

// Display all saved tokens
function displayTokens() {
  chrome.storage.sync.get("employeeTokens", function(data) {
    const tokens = data.employeeTokens || [];
    const tokenList = document.getElementById("tokenList");
    tokenList.innerHTML = ""; // Clear existing list
    
    tokens.forEach((token, index) => {
      const li = document.createElement("li");
      li.textContent = token;
      
      // Add delete button
      const deleteBtn = document.createElement("button");
      deleteBtn.textContent = "Delete";
      deleteBtn.style.marginLeft = "10px";
      deleteBtn.addEventListener("click", function() {
        deleteToken(index);
      });
      
      li.appendChild(deleteBtn);
      tokenList.appendChild(li);
    });
  });
}

// Delete a token by index
function deleteToken(index) {
  chrome.storage.sync.get("employeeTokens", function(data) {
    let tokens = data.employeeTokens || [];
    tokens.splice(index, 1); // Remove token at index
    
    chrome.storage.sync.set({ employeeTokens: tokens }, function() {
      alert("Token deleted!");
      displayTokens(); // Refresh display
    });
  });
}

// Load and display tokens when page loads
document.addEventListener("DOMContentLoaded", function() {
  displayTokens();
});