
const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5001/api"
).replace(/\/+$/, "");

// ============================================================
// BACKEND HEALTH CHECK
// ============================================================

export const checkBackendHealth = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/health`);

    if (!response.ok) {
      throw new Error("Backend request failed");
    }

    return await response.json();
  } catch (error) {
    console.error("Backend connection error:", error);
    throw error;
  }
};

// ============================================================
// COMMON API REQUEST
// ============================================================

export const apiRequest = async (endpoint, options = {}) => {
  const token = localStorage.getItem("meroasha_token");

  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  let data;

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      data.message || "Something went wrong."
    );
  }

  return data;
};

// ============================================================
// MULTIPART FILE UPLOAD
// ============================================================

export const apiUpload = async (endpoint, formData, options = {}) => {
  const token = localStorage.getItem("meroasha_token");

  const headers = {
    ...(options.headers || {}),
  };

  // Never set Content-Type here.
  // fetch automatically sets multipart/form-data with its boundary.

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    method: options.method || "POST",
    body: formData,
    headers,
  });

  let data;

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(data.message || "File upload failed.");
  }

  return data;
};

// Build query string for Blood Bank APIs
const buildBloodBankQuery = (filters = {}) => {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  });

  const query = params.toString();
  return query ? `?${query}` : "";
};

// ============================================================
// PHASE 11 - PUBLIC BLOOD BANK
// ============================================================

// Get public blood availability
export const getPublicBloodAvailability = async () => {
  return await apiRequest("/blood-public/availability");
};

// ============================================================
// PHASE 11 - BLOOD INVENTORY
// ============================================================

// Get available blood inventory
export const getAvailableBloodInventory = async (filters = {}) => {
  return await apiRequest(
    `/blood-inventory/available${buildBloodBankQuery(filters)}`
  );
};

// ============================================================
// PHASE 11 - BLOOD DONATIONS
// ============================================================

// Get blood donations
export const getBloodDonations = async (filters = {}) => {
  return await apiRequest(
    `/blood-donations${buildBloodBankQuery(filters)}`
  );
};

// ============================================================
// PHASE 11 - BLOOD REQUESTS
// ============================================================

// Get all blood requests (staff/admin)
export const getBloodRequests = async (filters = {}) => {
  return await apiRequest(
    `/blood-requests${buildBloodBankQuery(filters)}`
  );
};

// Get logged-in patient's blood requests
export const getMyBloodRequests = async (filters = {}) => {
  return await apiRequest(
    `/blood-requests/my${buildBloodBankQuery(filters)}`
  );
};

// Create a blood request
export const createBloodRequest = async (requestData) => {
  return await apiRequest("/blood-requests", {
    method: "POST",
    body: JSON.stringify(requestData),
  });
};

// ============================================================
// PHASE 11 - BLOOD ISSUES
// ============================================================

// Get all blood issues (staff/admin)
export const getBloodIssues = async (filters = {}) => {
  return await apiRequest(
    `/blood-issues${buildBloodBankQuery(filters)}`
  );
};

// Get logged-in patient's blood issues
export const getMyBloodIssues = async (filters = {}) => {
  return await apiRequest(
    `/blood-issues/my${buildBloodBankQuery(filters)}`
  );
};

// Get blood issue details
export const getBloodIssueById = async (id) => {
  return await apiRequest(`/blood-issues/${id}`);
};

// Issue blood (staff/admin)
export const issueBlood = async (issueData) => {
  return await apiRequest("/blood-issues", {
    method: "POST",
    body: JSON.stringify(issueData),
  });
};

// ============================================================
// PHASE 15 - ADMIN HOSPITAL REPORTS
// ============================================================

export const getHospitalReports = async (filters = {}) => {
  const params = new URLSearchParams();

  if (filters.from) {
    params.set("from", filters.from);
  }

  if (filters.to) {
    params.set("to", filters.to);
  }

  const query = params.toString();

  return await apiRequest(
    `/admin/reports${query ? `?${query}` : ""}`
  );
};
