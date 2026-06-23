// LifeLink Client-Side JavaScript
document.addEventListener('DOMContentLoaded', () => {
  // Initialize global systems
  initToastSystem();
  initEmergencyBanner();
  
  // Initialize page-specific features
  const path = window.location.pathname;
  const page = path.substring(path.lastIndexOf('/') + 1);

  if (page === 'index.html' || page === '' || path === '/') {
    initHomePage();
  } else if (page === 'find-donor.html') {
    initFindDonorPage();
  } else if (page === 'register.html') {
    initRegisterPage();
  } else if (page === 'dashboard.html') {
    initDashboardPage();
  } else if (page === 'contact.html') {
    initContactPage();
  } else if (page === 'testimonials.html') {
    initTestimonialsPage();
  } else if (page === 'admin.html') {
    initAdminPage();
  }
});

/* ==================== TOAST NOTIFICATION SYSTEM ==================== */
let toastContainer;
function initToastSystem() {
  toastContainer = document.createElement('div');
  toastContainer.className = 'toast-container';
  document.body.appendChild(toastContainer);
}

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  let icon = '✓';
  if (type === 'error') icon = '✕';
  if (type === 'info') icon = 'ℹ';
  
  toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
  toastContainer.appendChild(toast);
  
  // Remove toast after 4s
  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('animationend', () => {
      toast.remove();
    });
  }, 4000);
}

/* ==================== EMERGENCY ALERT SYSTEM ==================== */
async function initEmergencyBanner() {
  try {
    const response = await fetch('/api/alerts');
    const alerts = await response.json();
    
    // Remove existing banner if any
    const oldBanner = document.querySelector('.live-alert-container');
    if (oldBanner) oldBanner.remove();
    
    const oldEmergencyBanner = document.querySelector('.emergency-banner');
    if (oldEmergencyBanner) oldEmergencyBanner.remove();

    if (alerts && alerts.length > 0) {
      // Create new dynamic live alert container
      const banner = document.createElement('div');
      banner.className = 'live-alert-container';
      
      let carouselHtml = '<div class="live-alert-carousel">';
      alerts.forEach((alert, index) => {
        carouselHtml += `
          <div class="live-alert-item" style="display: ${index === 0 ? 'flex' : 'none'};">
            <span class="alert-pulse-dot"></span>
            <span>🚨 EMERGENCY (${alert.city}): Patient ${alert.patient_name} needs ${alert.blood_group} blood at ${alert.hospital}. Contact: ${alert.phone}</span>
          </div>
        `;
      });
      carouselHtml += '</div>';
      
      banner.innerHTML = `
        ${carouselHtml}
        <button class="alert-btn-action" id="trigger-emergency-modal">Request Blood</button>
      `;
      
      // Insert at the very top of body
      document.body.insertBefore(banner, document.body.firstChild);
      
      // Update navbar styling to sit under sticky banner
      const navbar = document.querySelector('.navbar');
      if (navbar) {
        navbar.classList.add('navbar-with-alert');
      }

      // Alert carousel rotation (every 5 seconds)
      if (alerts.length > 1) {
        let currentAlertIndex = 0;
        const alertItems = banner.querySelectorAll('.live-alert-item');
        setInterval(() => {
          alertItems[currentAlertIndex].style.display = 'none';
          currentAlertIndex = (currentAlertIndex + 1) % alertItems.length;
          alertItems[currentAlertIndex].style.display = 'flex';
        }, 5000);
      }

      // Attach event listener to the "Request Blood" button in the banner
      document.getElementById('trigger-emergency-modal').addEventListener('click', openEmergencyRequestModal);
    } else {
      // Revert navbar positioning
      const navbar = document.querySelector('.navbar');
      if (navbar) {
        navbar.classList.remove('navbar-with-alert');
      }
    }
  } catch (error) {
    console.error('Error loading emergency alerts:', error);
  }
}

// Global modal builder helper
function openModal(title, formContentHtml, onSubmitCallback) {
  // Remove existing modals
  const oldModal = document.querySelector('.modal-overlay');
  if (oldModal) oldModal.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  
  overlay.innerHTML = `
    <div class="modal-dialog">
      <button class="modal-close" id="modal-close-btn">&times;</button>
      <h3 class="modal-title">${title}</h3>
      <form id="modal-form">
        ${formContentHtml}
      </form>
    </div>
  `;

  document.body.appendChild(overlay);
  
  // Trigger transition
  setTimeout(() => overlay.classList.add('active'), 10);

  // Close triggers
  const close = () => {
    overlay.classList.remove('active');
    overlay.addEventListener('transitionend', () => overlay.remove());
  };
  
  document.getElementById('modal-close-btn').addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  const form = document.getElementById('modal-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());
    
    // Call the custom submit handler
    const success = await onSubmitCallback(data);
    if (success) close();
  });
}

function openEmergencyRequestModal() {
  const formHtml = `
    <div class="form-group" style="margin-bottom: 1rem;">
      <label style="display:block; font-weight:600; margin-bottom:0.25rem;">Patient Name *</label>
      <input type="text" name="patient_name" required placeholder="Enter patient's name" style="width:100%; padding:0.6rem; border:1px solid var(--gray); border-radius:var(--radius); font-family:var(--font);">
    </div>
    <div class="form-group" style="margin-bottom: 1rem;">
      <label style="display:block; font-weight:600; margin-bottom:0.25rem;">Required Blood Group *</label>
      <select name="blood_group" required style="width:100%; padding:0.6rem; border:1px solid var(--gray); border-radius:var(--radius); font-family:var(--font);">
        <option value="">Select blood group</option>
        <option>A+</option><option>A-</option>
        <option>B+</option><option>B-</option>
        <option>AB+</option><option>AB-</option>
        <option>O+</option><option>O-</option>
      </select>
    </div>
    <div class="form-group" style="margin-bottom: 1rem;">
      <label style="display:block; font-weight:600; margin-bottom:0.25rem;">Hospital Name *</label>
      <input type="text" name="hospital" required placeholder="E.g., Apollo Hospital" style="width:100%; padding:0.6rem; border:1px solid var(--gray); border-radius:var(--radius); font-family:var(--font);">
    </div>
    <div class="form-group" style="margin-bottom: 1rem;">
      <label style="display:block; font-weight:600; margin-bottom:0.25rem;">City *</label>
      <select name="city" required style="width:100%; padding:0.6rem; border:1px solid var(--gray); border-radius:var(--radius); font-family:var(--font);">
        <option value="">Select city</option>
        <option>Mumbai</option><option>Delhi</option>
        <option>Bangalore</option><option>Chennai</option>
        <option>Hyderabad</option><option>Kolkata</option>
        <option>Pune</option><option>Ahmedabad</option>
      </select>
    </div>
    <div class="form-group" style="margin-bottom: 1rem;">
      <label style="display:block; font-weight:600; margin-bottom:0.25rem;">Contact Phone *</label>
      <input type="tel" name="phone" required placeholder="Enter mobile number" style="width:100%; padding:0.6rem; border:1px solid var(--gray); border-radius:var(--radius); font-family:var(--font);">
    </div>
    <div class="form-group" style="margin-bottom: 1.5rem;">
      <label style="display:block; font-weight:600; margin-bottom:0.25rem;">Required Blood Units</label>
      <input type="number" name="required_units" min="1" max="10" value="1" style="width:100%; padding:0.6rem; border:1px solid var(--gray); border-radius:var(--radius); font-family:var(--font);">
    </div>
    <button type="submit" class="btn btn-primary" style="width:100%;">Broadcast Alert</button>
  `;

  openModal('Request Emergency Blood', formHtml, async (data) => {
    try {
      const response = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const resData = await response.json();
      if (resData.success) {
        showToast('Emergency request successfully broadcasted to the network!', 'success');
        // Refresh banner
        initEmergencyBanner();
        
        // Refresh dashboard if we are on dashboard page
        const path = window.location.pathname;
        if (path.includes('dashboard.html')) {
          loadDashboardData();
        }
        return true;
      } else {
        showToast(resData.error || 'Failed to submit emergency alert', 'error');
        return false;
      }
    } catch (e) {
      console.error(e);
      showToast('Connection error', 'error');
      return false;
    }
  });
}

/* ==================== HOME PAGE (index.html) ==================== */
async function initHomePage() {
  try {
    const response = await fetch('/api/stats');
    const stats = await response.json();
    
    // Bind stats values dynamically into HTML if they exist
    // Home statistics bar structure: Donors, Cities, Blood Groups, Lives Saved
    const statElements = document.querySelectorAll('.stat-item h3');
    if (statElements.length >= 4) {
      statElements[0].textContent = `${stats.totalDonors}+`;
      statElements[1].textContent = stats.citiesCovered;
      statElements[2].textContent = '8'; // Standard 8 blood groups
      statElements[3].textContent = `${stats.requestsFulfilled}+`;
    }
  } catch (error) {
    console.error('Error updating home page stats:', error);
  }
}

/* ==================== FIND DONOR PAGE (find-donor.html) ==================== */
let allDonors = [];
function initFindDonorPage() {
  // Get filter select elements
  const filters = document.querySelectorAll('.filter-bar select');
  if (filters.length < 3) return;
  
  const bloodFilter = filters[0];
  const cityFilter = filters[1];
  const availabilityFilter = filters[2];

  // Set IDs for easy access
  bloodFilter.id = 'filter-blood';
  cityFilter.id = 'filter-city';
  availabilityFilter.id = 'filter-availability';

  // Attach change listeners
  const handleFilterChange = () => {
    fetchDonors(bloodFilter.value, cityFilter.value, availabilityFilter.value);
  };
  
  bloodFilter.addEventListener('change', handleFilterChange);
  cityFilter.addEventListener('change', handleFilterChange);
  availabilityFilter.addEventListener('change', handleFilterChange);

  // Initial fetch
  fetchDonors();
}

async function fetchDonors(blood = '', city = '', availability = '') {
  try {
    const grid = document.querySelector('.section .grid-3');
    if (!grid) return;

    grid.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding: 2rem; color: var(--text-muted);">Searching verified donor network...</div>';
    
    let url = `/api/donors?blood_group=${encodeURIComponent(blood)}&city=${encodeURIComponent(city)}`;
    if (availability !== '') {
      url += `&availability=${encodeURIComponent(availability)}`;
    }

    const response = await fetch(url);
    const donors = await response.json();
    
    if (donors.length === 0) {
      grid.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding: 3rem; color: var(--text-muted);"><span style="font-size:2rem; display:block; margin-bottom:1rem;">🔍</span>No donors found matching criteria. Try adjusting filters or select another city.</div>';
      return;
    }

    grid.innerHTML = '';
    donors.forEach(donor => {
      // Get initials
      const initials = donor.fullname.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
      
      const card = document.createElement('div');
      card.className = 'card donor-card';
      
      // Date formatting
      let lastDonatedStr = 'Never';
      if (donor.last_donation_date) {
        const date = new Date(donor.last_donation_date);
        lastDonatedStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }

      const availBadge = donor.availability === 1 
        ? '<span class="badge-green" style="margin-left: 0.5rem; font-size:0.7rem; padding:0.15rem 0.35rem;">Available</span>'
        : '<span class="badge-yellow" style="margin-left: 0.5rem; font-size:0.7rem; padding:0.15rem 0.35rem;">Busy</span>';

      card.innerHTML = `
        <div class="avatar">${initials}</div>
        <h3>${donor.fullname} ${availBadge}</h3>
        <span class="badge badge-red">${donor.blood_group}</span>
        <p>${donor.city}</p>
        <p class="donor-meta">Last donated: ${lastDonatedStr}</p>
        <button class="btn btn-primary contact-donor-btn" data-id="${donor.id}" data-name="${donor.fullname}">Contact</button>
      `;

      grid.appendChild(card);
    });

    // Attach click handlers to contact buttons
    grid.querySelectorAll('.contact-donor-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = btn.getAttribute('data-id');
        const name = btn.getAttribute('data-name');
        openContactDonorModal(id, name);
      });
    });

  } catch (error) {
    console.error('Error fetching donors:', error);
    showToast('Failed to load donor database', 'error');
  }
}

function openContactDonorModal(donorId, donorName) {
  const formHtml = `
    <p style="margin-bottom:1rem; font-size:0.95rem; color:var(--text-muted)">Send an urgent blood request notification directly to <strong>${donorName}</strong>.</p>
    <div class="form-group" style="margin-bottom: 1rem;">
      <label style="display:block; font-weight:600; margin-bottom:0.25rem;">Your Name *</label>
      <input type="text" name="requester_name" required placeholder="Enter your full name" style="width:100%; padding:0.6rem; border:1px solid var(--gray); border-radius:var(--radius); font-family:var(--font);">
    </div>
    <div class="form-group" style="margin-bottom: 1rem;">
      <label style="display:block; font-weight:600; margin-bottom:0.25rem;">Your Phone *</label>
      <input type="tel" name="requester_phone" required placeholder="E.g., +91 98765 43210" style="width:100%; padding:0.6rem; border:1px solid var(--gray); border-radius:var(--radius); font-family:var(--font);">
    </div>
    <div class="form-group" style="margin-bottom: 1.5rem;">
      <label style="display:block; font-weight:600; margin-bottom:0.25rem;">Message *</label>
      <textarea name="message" required placeholder="Write a short message detailing your emergency requirement..." style="width:100%; min-height:100px; padding:0.6rem; border:1px solid var(--gray); border-radius:var(--radius); font-family:var(--font); resize:vertical;"></textarea>
    </div>
    <button type="submit" class="btn btn-primary" style="width:100%;">Send Request</button>
  `;

  openModal(`Contact ${donorName}`, formHtml, async (data) => {
    try {
      const response = await fetch(`/api/donors/${donorId}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const res = await response.json();
      if (res.success) {
        showToast(`Your message has been sent to ${donorName}. They will get back to you immediately.`, 'success');
        return true;
      } else {
        showToast(res.error || 'Failed to send message', 'error');
        return false;
      }
    } catch (e) {
      console.error(e);
      showToast('Connection error', 'error');
      return false;
    }
  });
}

/* ==================== REGISTER PAGE (register.html) ==================== */
function initRegisterPage() {
  const form = document.querySelector('.form-card');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    // Parse availability checkbox
    data.availability = form.querySelector('input[name="availability"]').checked ? 1 : 0;

    try {
      const response = await fetch('/api/donors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });

      const res = await response.json();
      if (res.success) {
        showToast('Thank you! You have registered successfully as a blood donor.', 'success');
        
        // Redirect after delay
        setTimeout(() => {
          window.location.href = 'dashboard.html';
        }, 1500);
      } else {
        showToast(res.error || 'Registration failed', 'error');
      }
    } catch (error) {
      console.error(error);
      showToast('Server connection error. Please try again.', 'error');
    }
  });
}

/* ==================== CONTACT PAGE (contact.html) ==================== */
function initContactPage() {
  const form = document.querySelector('section form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });

      const res = await response.json();
      if (res.success) {
        showToast('Your message has been submitted. Our team will contact you shortly.', 'success');
        form.reset();
      } else {
        showToast(res.error || 'Submission failed', 'error');
      }
    } catch (error) {
      console.error(error);
      showToast('Server error', 'error');
    }
  });
}

/* ==================== DASHBOARD PAGE (dashboard.html) ==================== */
async function initDashboardPage() {
  const container = document.querySelector('.section .container');
  if (!container) return;

  // Insert tabs menu at the top
  const tabsDiv = document.createElement('div');
  tabsDiv.className = 'db-tabs';
  tabsDiv.innerHTML = `
    <button class="db-tab-btn active" data-tab="tab-overview">Overview</button>
    <button class="db-tab-btn" data-tab="tab-donors">Donor Directory</button>
    <button class="db-tab-btn" data-tab="tab-alerts">Emergency Alerts</button>
    <button class="db-tab-btn" data-tab="tab-messages">Requests & Messages</button>
  `;
  container.insertBefore(tabsDiv, container.firstChild);

  // Wrap existing dashboard components in tab-overview container
  const statsGrid = document.querySelector('.grid-4');
  const chartCard = document.querySelector('.chart').parentElement;
  const recentTableCard = document.querySelector('table').parentElement.parentElement;
  const cityHeader = document.querySelector('.section-title.mt-2');
  const cityGrid = cityHeader.nextElementSibling;

  const tabOverview = document.createElement('div');
  tabOverview.id = 'tab-overview';
  tabOverview.className = 'db-tab-content active';

  statsGrid.parentNode.insertBefore(tabOverview, statsGrid);
  tabOverview.appendChild(statsGrid);
  tabOverview.appendChild(chartCard);
  tabOverview.appendChild(recentTableCard);
  tabOverview.appendChild(cityHeader);
  tabOverview.appendChild(cityGrid);

  // Create other tab container divs
  const tabDonors = document.createElement('div');
  tabDonors.id = 'tab-donors';
  tabDonors.className = 'db-tab-content';
  tabDonors.innerHTML = `
    <div class="card">
      <div class="tab-toolbar">
        <div class="table-search-bar" style="margin: 0; width: 100%; max-width: 320px;">
          <input type="text" id="search-db-donors" placeholder="Search donors by name, blood, city...">
        </div>
        <a href="/api/export/donors" class="export-btn">📥 Export Donors CSV</a>
      </div>
      <div class="table-wrap">
        <table id="admin-donors-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Blood</th>
              <th>City</th>
              <th>Phone</th>
              <th>Email</th>
              <th>Availability</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr><td colspan="7" style="text-align:center;">Loading directory data...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
  container.appendChild(tabDonors);

  const tabAlerts = document.createElement('div');
  tabAlerts.id = 'tab-alerts';
  tabAlerts.className = 'db-tab-content';
  tabAlerts.innerHTML = `
    <div class="card">
      <div class="tab-toolbar">
        <div class="table-search-bar" style="margin: 0; width: 100%; max-width: 320px;">
          <input type="text" id="search-db-alerts" placeholder="Search alerts by name, hospital...">
        </div>
        <div style="display:flex; gap:0.5rem; align-items:center;">
          <button class="btn btn-primary" id="db-request-alert-btn" style="padding:0.4rem 1rem; font-size:0.8rem;">Create Alert</button>
          <a href="/api/export/alerts" class="export-btn">📥 Export CSV</a>
        </div>
      </div>
      <div class="table-wrap">
        <table id="admin-alerts-table">
          <thead>
            <tr>
              <th>Patient</th>
              <th>Blood</th>
              <th>Hospital & City</th>
              <th>Contact Phone</th>
              <th>Units</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr><td colspan="7" style="text-align:center;">Loading emergency records...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
  container.appendChild(tabAlerts);

  // Hook create emergency button inside dashboard
  tabAlerts.querySelector('#db-request-alert-btn').addEventListener('click', openEmergencyRequestModal);

  const tabMessages = document.createElement('div');
  tabMessages.id = 'tab-messages';
  tabMessages.className = 'db-tab-content';
  tabMessages.innerHTML = `
    <div class="card" style="margin-bottom:2rem;">
      <div class="tab-toolbar">
        <h3 style="margin:0;">Donor Contact Requests</h3>
        <div class="table-search-bar" style="margin: 0; width: 100%; max-width: 280px;">
          <input type="text" id="search-db-requests" placeholder="Filter requests...">
        </div>
      </div>
      <div class="table-wrap">
        <table id="admin-requests-table">
          <thead>
            <tr>
              <th>Donor</th>
              <th>Requester Name</th>
              <th>Requester Phone</th>
              <th>Message Sent</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            <tr><td colspan="5" style="text-align:center;">Loading request history...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <div class="card">
      <div class="tab-toolbar">
        <h3 style="margin:0;">Contact Form Messages</h3>
        <div class="table-search-bar" style="margin: 0; width: 100%; max-width: 280px;">
          <input type="text" id="search-db-messages" placeholder="Filter inbox messages...">
        </div>
        <a href="/api/export/messages" class="export-btn">📥 Export CSV</a>
      </div>
      <div class="table-wrap">
        <table id="admin-messages-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Subject</th>
              <th>Message Body</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            <tr><td colspan="5" style="text-align:center;">Loading message inbox...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
  container.appendChild(tabMessages);

  // Tab switching logic
  const tabBtns = tabsDiv.querySelectorAll('.db-tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.db-tab-content').forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      const tabId = btn.getAttribute('data-tab');
      document.getElementById(tabId).classList.add('active');
    });
  });

  // Setup client-side filtering
  initTableSearch('search-db-donors', 'admin-donors-table');
  initTableSearch('search-db-alerts', 'admin-alerts-table');
  initTableSearch('search-db-requests', 'admin-requests-table');
  initTableSearch('search-db-messages', 'admin-messages-table');

  // Initial load
  loadDashboardData();

  // Auto-refresh stats every 30 seconds
  setInterval(loadDashboardData, 30000);
}

async function loadDashboardData() {
  try {
    // 1. Fetch dashboard stats
    const statsResponse = await fetch('/api/stats');
    const stats = await statsResponse.json();

    // Bind metrics cards
    const metricCards = document.querySelectorAll('.dashboard-stat h3');
    if (metricCards.length >= 4) {
      metricCards[0].textContent = stats.totalDonors;
      metricCards[1].textContent = stats.requestsFulfilled;
      metricCards[2].textContent = stats.citiesCovered;
      metricCards[3].textContent = stats.activeDonors;
    }

    // Bind Blood Group Chart dynamically
    const maxVal = Math.max(...Object.values(stats.bloodGroupStats), 1);
    const chart = document.querySelector('.chart');
    if (chart) {
      chart.innerHTML = '';
      Object.entries(stats.bloodGroupStats).forEach(([blood, count]) => {
        const pct = (count / maxVal) * 80 + 10;
        const barDiv = document.createElement('div');
        barDiv.className = 'chart-bar';
        barDiv.innerHTML = `
          <div class="bar" style="height: 0%;"></div>
          <span class="chart-label">${blood}</span>
          <span class="chart-value">${count}</span>
        `;
        chart.appendChild(barDiv);
        
        setTimeout(() => {
          const bar = barDiv.querySelector('.bar');
          if (bar) bar.style.height = `${pct}%`;
        }, 100);
      });
    }

    // Bind Recent registrations table (Overview)
    const recentTbody = document.querySelector('table tbody');
    if (recentTbody) {
      recentTbody.innerHTML = '';
      stats.recentDonors.forEach(donor => {
        const date = new Date(donor.registered_at);
        const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${donor.fullname}</td>
          <td><span class="badge badge-red">${donor.blood_group}</span></td>
          <td>${donor.city}</td>
          <td>${dateStr}</td>
        `;
        recentTbody.appendChild(tr);
      });
    }

    // Bind City-wise Counts
    const cityGrid = document.querySelector('.grid-4:last-of-type');
    if (cityGrid) {
      cityGrid.innerHTML = '';
      const defaultCities = ['Mumbai', 'Delhi', 'Bangalore', 'Chennai', 'Hyderabad', 'Kolkata', 'Pune', 'Ahmedabad'];
      defaultCities.forEach(city => {
        const count = stats.cityStats[city] || 0;
        const card = document.createElement('div');
        card.className = 'card text-center';
        card.innerHTML = `
          <h3>${city}</h3>
          <p class="city-count">${count}</p>
        `;
        cityGrid.appendChild(card);
      });
    }

    // 2. Fetch admin list details
    const adminResponse = await fetch('/api/admin/data');
    const adminData = await adminResponse.json();

    // Bind Donor Directory Tab Table
    const donorsTableBody = document.querySelector('#admin-donors-table tbody');
    if (donorsTableBody) {
      donorsTableBody.innerHTML = '';
      if (adminData.donors.length === 0) {
        donorsTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No registered donors yet.</td></tr>';
      } else {
        adminData.donors.forEach(donor => {
          const availBadge = donor.availability === 1 
            ? '<span class="badge-green">Available</span>'
            : '<span class="badge-yellow">Unavailable</span>';

          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><strong>${donor.fullname}</strong></td>
            <td><span class="badge badge-red">${donor.blood_group}</span></td>
            <td>${donor.city}</td>
            <td>${donor.phone}</td>
            <td>${donor.email}</td>
            <td>${availBadge}</td>
            <td>
              <button class="action-btn-outline toggle-avail-btn" data-id="${donor.id}" style="margin-right:0.25rem;">Toggle</button>
              <button class="action-btn-danger delete-donor-btn" data-id="${donor.id}">Delete</button>
            </td>
          `;
          donorsTableBody.appendChild(tr);
        });

        // Add action button listeners
        donorsTableBody.querySelectorAll('.toggle-avail-btn').forEach(btn => {
          btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-id');
            const res = await fetch(`/api/donors/${id}/toggle-availability`, { method: 'POST' });
            const data = await res.json();
            if (data.success) {
              showToast('Donor status updated.', 'info');
              loadDashboardData();
            }
          });
        });

        donorsTableBody.querySelectorAll('.delete-donor-btn').forEach(btn => {
          btn.addEventListener('click', async () => {
            if (confirm('Are you sure you want to delete this donor?')) {
              const id = btn.getAttribute('data-id');
              const res = await fetch(`/api/donors/${id}`, { method: 'DELETE' });
              const data = await res.json();
              if (data.success) {
                showToast('Donor deleted successfully.', 'success');
                loadDashboardData();
              }
            }
          });
        });
      }
    }

    // Bind Alerts Table
    const alertsTableBody = document.querySelector('#admin-alerts-table tbody');
    if (alertsTableBody) {
      alertsTableBody.innerHTML = '';
      if (adminData.alerts.length === 0) {
        alertsTableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No active emergency alerts.</td></tr>';
      } else {
        adminData.alerts.forEach(alert => {
          const actionBtn = alert.status === 'Active'
            ? `<button class="action-btn-outline resolve-alert-btn" data-id="${alert.id}">Mark Resolved</button>`
            : '<span class="badge-green">Resolved</span>';

          const statusBadge = alert.status === 'Active'
            ? '<span class="badge-yellow">Active</span>'
            : '<span class="badge-green">Resolved</span>';

          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><strong>${alert.patient_name}</strong></td>
            <td><span class="badge badge-red">${alert.blood_group}</span></td>
            <td>${alert.hospital}, ${alert.city}</td>
            <td>${alert.phone}</td>
            <td>${alert.required_units} Units</td>
            <td>${statusBadge}</td>
            <td>${actionBtn}</td>
          `;
          alertsTableBody.appendChild(tr);
        });

        alertsTableBody.querySelectorAll('.resolve-alert-btn').forEach(btn => {
          btn.addEventListener('click', async () => {
            const id = btn.getAttribute('data-id');
            const res = await fetch(`/api/alerts/${id}/resolve`, { method: 'POST' });
            const data = await res.json();
            if (data.success) {
              showToast('Emergency request resolved successfully.', 'success');
              initEmergencyBanner();
              loadDashboardData();
            }
          });
        });
      }
    }

    // Bind Messages & Requests Table
    const requestsTableBody = document.querySelector('#admin-requests-table tbody');
    if (requestsTableBody) {
      requestsTableBody.innerHTML = '';
      if (adminData.requests.length === 0) {
        requestsTableBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No donor contact requests recorded yet.</td></tr>';
      } else {
        adminData.requests.forEach(req => {
          const date = new Date(req.created_at);
          const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><strong>${req.donor_name}</strong> <span style="font-size:0.85rem; color:var(--text-muted)">(${req.donor_blood})</span></td>
            <td>${req.requester_name}</td>
            <td>${req.requester_phone}</td>
            <td><span style="font-size:0.9rem; font-style:italic;">"${req.message}"</span></td>
            <td>${dateStr}</td>
          `;
          requestsTableBody.appendChild(tr);
        });
      }
    }

    const messagesTableBody = document.querySelector('#admin-messages-table tbody');
    if (messagesTableBody) {
      messagesTableBody.innerHTML = '';
      if (adminData.messages.length === 0) {
        messagesTableBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No messages received in the inbox.</td></tr>';
      } else {
        adminData.messages.forEach(msg => {
          const date = new Date(msg.created_at);
          const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><strong>${msg.name}</strong></td>
            <td>${msg.email}</td>
            <td>${msg.subject}</td>
            <td><span style="font-size:0.9rem; font-style:italic;">"${msg.message}"</span></td>
            <td>${dateStr}</td>
          `;
          messagesTableBody.appendChild(tr);
        });
      }
    }

  } catch (error) {
    console.error('Error loading dashboard statistics:', error);
    showToast('Failed to connect to database server', 'error');
  }
}

/* ==================== TESTIMONIALS PAGE (testimonials.html) ==================== */
function initTestimonialsPage() {
  const ratingInput = document.getElementById('t-rating');
  const starBtns = document.querySelectorAll('#star-input .star-btn');
  const form = document.getElementById('testimonial-form');

  // Star Rating Interaction
  starBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const val = parseInt(btn.getAttribute('data-val'));
      ratingInput.value = val;
      
      // Update visual stars
      starBtns.forEach(s => {
        const starVal = parseInt(s.getAttribute('data-val'));
        if (starVal <= val) {
          s.classList.add('active');
        } else {
          s.classList.remove('active');
        }
      });
    });
  });

  // Trigger initial visual stars (5 stars default)
  if (starBtns.length > 0) {
    starBtns[4].click();
  }

  // Load testimonies list
  loadTestimonials();

  // Form submission
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('t-submit-btn');
      if (submitBtn) submitBtn.disabled = true;

      const formData = new FormData(form);
      const data = Object.fromEntries(formData.entries());

      try {
        const res = await fetch('/api/testimonials', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
        const result = await res.json();
        
        if (result.success) {
          showToast('Thank you! Your story has been submitted and is live!', 'success');
          form.reset();
          // Reset stars to 5
          if (starBtns.length > 0) starBtns[4].click();
          loadTestimonials();
        } else {
          showToast(result.error || 'Failed to submit story', 'error');
        }
      } catch (err) {
        console.error(err);
        showToast('Connection error', 'error');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
}

async function loadTestimonials() {
  const loader = document.getElementById('testimonial-loader');
  const grid = document.getElementById('testimonials-grid');
  if (!grid) return;

  try {
    const res = await fetch('/api/testimonials');
    const list = await res.json();

    if (loader) loader.style.display = 'none';
    grid.style.display = 'grid';
    grid.innerHTML = '';

    if (list.length === 0) {
      grid.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding:3rem; color:var(--text-muted);">Be the first to share your story! Submit the form below.</div>';
      return;
    }

    list.forEach(t => {
      const initials = t.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
      const starStr = '★'.repeat(t.rating) + '☆'.repeat(5 - t.rating);
      
      const bloodBadge = t.blood_group 
        ? `<span class="badge badge-red" style="margin-left:auto; font-size:0.75rem;">${t.blood_group}</span>`
        : '';

      const card = document.createElement('div');
      card.className = 'card testimonial-card';
      card.innerHTML = `
        <div class="t-header">
          <div class="t-avatar">${initials}</div>
          <div>
            <h4>${t.name}</h4>
            <div class="testimonial-city">${t.city}</div>
          </div>
          ${bloodBadge}
        </div>
        <div class="stars">${starStr}</div>
        <blockquote>"${t.message}"</blockquote>
      `;
      grid.appendChild(card);
    });

  } catch (err) {
    console.error('Error loading testimonials:', err);
    if (loader) loader.innerHTML = '⚠️ Failed to connect to server.';
  }
}

/* ==================== ADMIN PANEL (admin.html) ==================== */
function initAdminPage() {
  const gate = document.getElementById('admin-login-gate');
  const form = document.getElementById('admin-login-form');
  const passcode = document.getElementById('admin-passcode');

  if (!gate) return;

  // Login Gate Auth
  if (sessionStorage.getItem('admin_logged_in') === 'true') {
    gate.style.display = 'none';
    loadAdminPageData();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (passcode.value === 'admin123') {
      sessionStorage.setItem('admin_logged_in', 'true');
      gate.style.display = 'none';
      showToast('Admin verification successful.', 'success');
      loadAdminPageData();
    } else {
      showToast('Incorrect passcode. Access denied.', 'error');
      passcode.value = '';
    }
  });

  // Admin tab switching
  const tabs = document.querySelectorAll('#admin-tabs .db-tab-btn');
  tabs.forEach(btn => {
    btn.addEventListener('click', () => {
      tabs.forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.db-tab-content').forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      const target = btn.getAttribute('data-tab');
      document.getElementById(target).classList.add('active');
    });
  });

  // Bind admin table search filters
  initTableSearch('search-donors', 'table-donors');
  initTableSearch('search-alerts', 'table-alerts');
  initTableSearch('search-requests', 'table-requests');
  initTableSearch('search-messages', 'table-messages');
  initTableSearch('search-testimonials', 'table-testimonials');

  // Real-time clock in status bar
  const clock = document.getElementById('status-time');
  if (clock) {
    setInterval(() => {
      clock.textContent = new Date().toLocaleTimeString();
    }, 1000);
  }
}

// Global log out helper
window.logoutAdmin = function() {
  sessionStorage.removeItem('admin_logged_in');
  window.location.reload();
};

async function loadAdminPageData() {
  try {
    const res = await fetch('/api/admin/data');
    const data = await res.json();

    // 1. Update stats counter numbers
    document.getElementById('stat-donors').textContent = data.donors.length;
    document.getElementById('stat-alerts').textContent = data.alerts.filter(a => a.status === 'Active').length;
    document.getElementById('stat-messages').textContent = data.messages.length;
    document.getElementById('stat-testimonials').textContent = data.testimonials.filter(t => t.approved === 1).length;

    // 2. Update badge counts on tabs
    document.getElementById('badge-donors').textContent = data.donors.length;
    document.getElementById('badge-alerts').textContent = data.alerts.length;
    document.getElementById('badge-requests').textContent = data.requests.length;
    document.getElementById('badge-messages').textContent = data.messages.length;
    document.getElementById('badge-testimonials').textContent = data.testimonials.length;

    // 3. Render Donors Table
    const donorsBody = document.querySelector('#table-donors tbody');
    donorsBody.innerHTML = '';
    if (data.donors.length === 0) {
      donorsBody.innerHTML = '<tr><td colspan="9" style="text-align:center;">No registered donors.</td></tr>';
    } else {
      data.donors.forEach(d => {
        const dateStr = d.last_donation_date ? new Date(d.last_donation_date).toLocaleDateString() : 'Never';
        const availText = d.availability === 1 ? '<span class="badge-green">Available</span>' : '<span class="badge-yellow">Busy</span>';
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${d.fullname}</strong></td>
          <td>${d.age}</td>
          <td><span class="badge badge-red">${d.blood_group}</span></td>
          <td>${d.city}</td>
          <td>${d.phone}</td>
          <td>${d.email}</td>
          <td>${dateStr}</td>
          <td>${availText}</td>
          <td>
            <button class="action-btn-outline toggle-avail-admin" data-id="${d.id}">Toggle</button>
            <button class="action-btn-danger delete-donor-admin" data-id="${d.id}">Delete</button>
          </td>
        `;
        donorsBody.appendChild(tr);
      });

      // Bind actions
      donorsBody.querySelectorAll('.toggle-avail-admin').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const res = await fetch(`/api/donors/${id}/toggle-availability`, { method: 'POST' });
          const r = await res.json();
          if (r.success) {
            showToast('Donor status toggled.', 'info');
            loadAdminPageData();
          }
        });
      });

      donorsBody.querySelectorAll('.delete-donor-admin').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (confirm('Delete donor from database? This cannot be undone.')) {
            const id = btn.getAttribute('data-id');
            const res = await fetch(`/api/donors/${id}`, { method: 'DELETE' });
            const r = await res.json();
            if (r.success) {
              showToast('Donor deleted successfully.', 'success');
              loadAdminPageData();
            }
          }
        });
      });
    }

    // 4. Render Alerts Table
    const alertsBody = document.querySelector('#table-alerts tbody');
    alertsBody.innerHTML = '';
    if (data.alerts.length === 0) {
      alertsBody.innerHTML = '<tr><td colspan="8" style="text-align:center;">No emergency alerts recorded.</td></tr>';
    } else {
      data.alerts.forEach(a => {
        const isAct = a.status === 'Active';
        const statusClass = isAct ? 'badge-yellow' : 'badge-green';
        const actionButton = isAct 
          ? `<button class="action-btn-outline resolve-alert-admin" data-id="${a.id}">Resolve</button>` 
          : '<span class="badge-green" style="font-size:0.75rem;">Resolved</span>';

        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${a.patient_name}</strong></td>
          <td><span class="badge badge-red">${a.blood_group}</span></td>
          <td>${a.hospital}</td>
          <td>${a.city}</td>
          <td>${a.phone}</td>
          <td>${a.required_units} Units</td>
          <td><span class="${statusClass}">${a.status}</span></td>
          <td>${actionButton}</td>
        `;
        alertsBody.appendChild(tr);
      });

      alertsBody.querySelectorAll('.resolve-alert-admin').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const res = await fetch(`/api/alerts/${id}/resolve`, { method: 'POST' });
          const r = await res.json();
          if (r.success) {
            showToast('Emergency request resolved.', 'success');
            initEmergencyBanner();
            loadAdminPageData();
          }
        });
      });
    }

    // 5. Render Requests Table
    const reqBody = document.querySelector('#table-requests tbody');
    reqBody.innerHTML = '';
    if (data.requests.length === 0) {
      reqBody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No contact requests recorded.</td></tr>';
    } else {
      data.requests.forEach(r => {
        const dateStr = new Date(r.created_at).toLocaleString();
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${r.donor_name}</strong> <span style="font-size:0.8rem; color:var(--text-muted);">(${r.donor_blood})</span></td>
          <td><span class="badge badge-red">${r.donor_blood}</span></td>
          <td>${r.requester_name}</td>
          <td>${r.requester_phone}</td>
          <td><span style="font-style:italic;">"${r.message}"</span></td>
          <td>${dateStr}</td>
        `;
        reqBody.appendChild(tr);
      });
    }

    // 6. Render Messages Table
    const msgBody = document.querySelector('#table-messages tbody');
    msgBody.innerHTML = '';
    if (data.messages.length === 0) {
      msgBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No inbox messages.</td></tr>';
    } else {
      data.messages.forEach(m => {
        const dateStr = new Date(m.created_at).toLocaleString();
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${m.name}</strong></td>
          <td>${m.email}</td>
          <td>${m.subject}</td>
          <td><span style="font-size:0.9rem;">"${m.message}"</span></td>
          <td>${dateStr}</td>
        `;
        msgBody.appendChild(tr);
      });
    }

    // 7. Render Testimonials Table
    const testBody = document.querySelector('#table-testimonials tbody');
    testBody.innerHTML = '';
    if (data.testimonials.length === 0) {
      testBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No testimonials submitted.</td></tr>';
    } else {
      data.testimonials.forEach(t => {
        const isAppr = t.approved === 1;
        const appText = isAppr ? '<span class="badge-green">Approved</span>' : '<span class="badge-yellow">Pending Approval</span>';
        const appBtn = isAppr ? 'Disapprove' : 'Approve';
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${t.name}</strong></td>
          <td>${t.city}</td>
          <td><span class="badge badge-red">${t.blood_group || 'None'}</span></td>
          <td><span style="font-size:0.9rem; font-style:italic;">"${t.message}"</span></td>
          <td>${'★'.repeat(t.rating)}</td>
          <td>${appText}</td>
          <td>
            <button class="action-btn-outline toggle-app-testimonial" data-id="${t.id}">${appBtn}</button>
            <button class="action-btn-danger delete-testimonial-admin" data-id="${t.id}">Delete</button>
          </td>
        `;
        testBody.appendChild(tr);
      });

      testBody.querySelectorAll('.toggle-app-testimonial').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const res = await fetch(`/api/testimonials/${id}/toggle-approval`, { method: 'POST' });
          const r = await res.json();
          if (r.success) {
            showToast('Testimonial approval status updated.', 'info');
            loadAdminPageData();
          }
        });
      });

      testBody.querySelectorAll('.delete-testimonial-admin').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (confirm('Delete this testimonial from database?')) {
            const id = btn.getAttribute('data-id');
            const res = await fetch(`/api/testimonials/${id}`, { method: 'DELETE' });
            const r = await res.json();
            if (r.success) {
              showToast('Testimonial deleted.', 'success');
              loadAdminPageData();
            }
          }
        });
      });
    }

  } catch (err) {
    console.error(err);
    showToast('Failed to load admin lists.', 'error');
  }
}

/* ==================== SEARCH HELPER ==================== */
function initTableSearch(inputId, tableId) {
  const input = document.getElementById(inputId);
  const table = document.getElementById(tableId);
  if (!input || !table) return;

  input.addEventListener('input', () => {
    const filter = input.value.toLowerCase().trim();
    const rows = table.querySelectorAll('tbody tr');
    
    rows.forEach(row => {
      // Don't filter placeholder "no records found" row
      const firstCell = row.querySelector('td');
      if (firstCell && firstCell.getAttribute('colspan')) return;

      const cells = Array.from(row.querySelectorAll('td'));
      const text = cells.map(c => c.textContent.toLowerCase()).join(' ');
      
      if (text.includes(filter)) {
        row.style.display = '';
      } else {
        row.style.display = 'none';
      }
    });
  });
}

