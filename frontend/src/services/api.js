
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
export const getAvailableBloodInventory = async () => {
  return await apiRequest("/blood-inventory/available");
};

// ============================================================
// PHASE 11 - BLOOD DONATIONS
// ============================================================

// Get blood donations
export const getBloodDonations = async () => {
  return await apiRequest("/blood-donations");
};

// ============================================================
// PHASE 11 - BLOOD REQUESTS
// ============================================================

// Get logged-in patient's blood requests
export const getMyBloodRequests = async () => {
  return await apiRequest("/blood-requests/my");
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

// Blood issue APIs will be added after inspecting
// the existing bloodIssue.routes.js and controller.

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
