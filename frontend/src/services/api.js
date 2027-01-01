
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

// Update blood request status (Blood Bank Staff/Admin)
export const updateBloodRequestStatus = async (id, statusData) => {
  return await apiRequest(`/blood-requests/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(statusData),
  });
};

// Register a new blood donation (staff/admin)
export const createBloodDonation = async (donationData) => {
  return await apiRequest("/blood-donations", {
    method: "POST",
    body: JSON.stringify(donationData),
  });
};

// ============================================================
// PHASE 12.6 - DOCTOR BLOOD REQUISITIONS
// ============================================================

// Doctor submits a clinical blood requisition
export const createDoctorBloodRequisition = async (requisitionData) => {
  return await apiRequest("/blood-requests/doctor", {
    method: "POST",
    body: JSON.stringify(requisitionData),
  });
};

// Get requisitions submitted by the logged-in doctor
export const getMyDoctorBloodRequisitions = async (filters = {}) => {
  return await apiRequest(
    `/blood-requests/doctor/my${buildBloodBankQuery(filters)}`
  );
};

// Get an individual requisition submitted by the logged-in doctor
export const getDoctorBloodRequisitionById = async (id) => {
  return await apiRequest(`/blood-requests/doctor/${id}`);
};


// Update donation screening status (staff/admin)
export const updateBloodDonationStatus = async (id, statusData) => {
  return await apiRequest(`/blood-donations/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(statusData),
  });
};

// Accept a screened donation and add it to inventory
export const acceptBloodDonation = async (id) => {
  return await apiRequest(`/blood-donations/${id}/accept`, {
    method: "PATCH",
  });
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
// BLOOD SUPPLY MANAGEMENT
// ============================================================

// Create a blood supply order
export const createBloodSupply = async (supplyData) => {
  return await apiRequest("/blood-supplies", {
    method: "POST",
    body: JSON.stringify(supplyData),
  });
};

// Get blood supply orders
export const getBloodSupplies = async (filters = {}) => {
  return await apiRequest(
    `/blood-supplies${buildBloodBankQuery(filters)}`
  );
};

// Get individual blood supply details
export const getBloodSupplyById = async (id) => {
  return await apiRequest(`/blood-supplies/${id}`);
};

// Dispatch a blood supply order
export const dispatchBloodSupply = async (id, dispatchData) => {
  return await apiRequest(`/blood-supplies/${id}/dispatch`, {
    method: "PATCH",
    body: JSON.stringify(dispatchData),
  });
};

// Cancel a blood supply order
export const cancelBloodSupply = async (id) => {
  return await apiRequest(`/blood-supplies/${id}/cancel`, {
    method: "PATCH",
  });
};

// ============================================================
// BLOOD RECEPTION MANAGEMENT
// ============================================================

// Receive dispatched blood supply
export const receiveBloodSupply = async (id, receptionData) => {
  return await apiRequest(`/blood-receptions/${id}/receive`, {
    method: "POST",
    body: JSON.stringify(receptionData),
  });
};

// ============================================================
// EXTERNAL BLOOD CENTRE MANAGEMENT (ADMIN)
// ============================================================

// Register external blood centre
export const createExternalBloodCentre = async (centreData) => {
  return await apiRequest("/external-blood-centres", {
    method: "POST",
    body: JSON.stringify(centreData),
  });
};

// Get external blood centres
export const getExternalBloodCentres = async (filters = {}) => {
  return await apiRequest(
    `/external-blood-centres${buildBloodBankQuery(filters)}`
  );
};

// Get individual external blood centre
export const getExternalBloodCentreById = async (id) => {
  return await apiRequest(`/external-blood-centres/${id}`);
};

// Update external blood centre
export const updateExternalBloodCentre = async (id, centreData) => {
  return await apiRequest(`/external-blood-centres/${id}`, {
    method: "PATCH",
    body: JSON.stringify(centreData),
  });
};

// Verify or reject external blood centre
export const verifyExternalBloodCentre = async (id, verificationData) => {
  return await apiRequest(`/external-blood-centres/${id}/verification`, {
    method: "PATCH",
    body: JSON.stringify(verificationData),
  });
};

// Activate or deactivate external blood centre
export const updateExternalBloodCentreStatus = async (id, statusData) => {
  return await apiRequest(`/external-blood-centres/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(statusData),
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
