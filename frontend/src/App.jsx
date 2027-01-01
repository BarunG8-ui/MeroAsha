
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

// ============================================================
// LAYOUTS AND PROTECTION
// ============================================================

import PublicLayout from "./layouts/PublicLayout";
import ProtectedLayout from "./layouts/ProtectedLayout";
import ProtectedRoute from "./components/ProtectedRoute";

// ============================================================
// PUBLIC PAGES
// ============================================================

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";

import BloodBankPublic from "./pages/blood/BloodBankPublic";

// ============================================================
// PATIENT PAGES
// ============================================================

import PatientDashboard from "./pages/patient/PatientDashboard";
import Appointments from "./pages/patient/Appointments";
import Queue from "./pages/patient/Queue";
import PatientProfile from "./pages/patient/PatientProfile";
import MedicalRecord from "./pages/patient/MedicalRecord";
import PatientLabPortal from "./pages/patient/PatientLabPortal";
import LabReports from "./pages/lab/LabReports";

// ============================================================
// LABORATORY PAGES
// ============================================================

import LabManagement from "./pages/lab/LabManagement";

// ============================================================
// DOCTOR AND NURSE PAGES
// ============================================================

import DoctorDashboard from "./pages/doctor/DoctorDashboard";
import DoctorCredentials from "./pages/doctor/DoctorCredentials";
import NurseDashboard from "./pages/nurse/NurseDashboard";
import PatientRecords from "./pages/nurse/PatientRecords";

import DoctorLabRequests from "./pages/doctor/DoctorLabRequests";
import DoctorLabReports from "./pages/doctor/DoctorLabReports";
import DoctorLabRequestForm from "./pages/doctor/DoctorLabRequestForm";

import Consultation from "./pages/doctor/Consultation";
import DoctorModulePage from "./pages/doctor/DoctorModulePage";
import DoctorBloodRequisitions from "./pages/doctor/DoctorBloodRequisitions";

// ============================================================
// ADMIN PAGES
// ============================================================

import AdminDashboard from "./pages/admin/AdminDashboard";
import UserManagement from "./pages/admin/UserManagement";
import AdminModulePage from "./pages/admin/AdminModulePage";

import DoctorManagement from "./pages/admin/doctor/DoctorManagement";
import DoctorCredentialReview from "./pages/admin/DoctorCredentialReview";
import NurseManagement from "./pages/admin/nurse/NurseManagement";
import PharmacyManagement from "./pages/admin/pharmacy/PharmacyManagement";
import BloodBankStaffManagement from "./pages/admin/BloodBankStaffManagement";
import PatientManagement from "./pages/admin/PatientManagement";
import AppointmentManagement from "./pages/admin/AppointmentManagement";
import AdminLabTests from "./pages/admin/AdminLabTests";
import ExternalBloodCentreManagement from "./pages/admin/ExternalBloodCentreManagement";

// ============================================================
// STAFF PAGES
// ============================================================

import MedicalRecordManagement from "./pages/staff/MedicalRecordManagement";

// ============================================================
// BLOOD BANK STAFF PAGES
// ============================================================

import BloodBankDashboard from "./pages/blood/BloodBankDashboard";
import BloodRequisitionManagement from "./pages/blood/BloodRequisitionManagement";
import BloodIssueHistory from "./pages/blood/BloodIssueHistory";
import BloodSupplyManagement from "./pages/blood/BloodSupplyManagement";
import BloodReceptionManagement from "./pages/blood/BloodReceptionManagement";
import PharmacyDashboard from "./pages/pharmacy/PharmacyDashboard";
import PharmacySalesReport from "./pages/pharmacy/PharmacySalesReport";
import PharmacyLogin from "./pages/pharmacy/PharmacyLogin";
import PharmacyPOS from "./pages/pharmacy/PharmacyPOS";
import PharmacyInventory from "./pages/pharmacy/PharmacyInventory";
import SupplierManagement from "./pages/pharmacy/SupplierManagement";
import PurchaseManagement from "./pages/pharmacy/PurchaseManagement";
import PharmacyInvoiceManagement from "./pages/pharmacy/PharmacyInvoiceManagement";

// ============================================================
// 404 PAGE
// ============================================================

function NotFound() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        background: "#f5f7fb",
        color: "#172033",
        padding: "20px",
        textAlign: "center",
      }}
    >
      <h1
        style={{
          margin: 0,
          fontSize: 64,
          fontWeight: 800,
        }}
      >
        404
      </h1>

      <h2>Page not found</h2>

      <p style={{ color: "#64748b" }}>
        The page you are looking for does not exist.
      </p>

      <a
        href="/"
        style={{
          marginTop: 15,
          padding: "12px 22px",
          background: "#dc2626",
          color: "#fff",
          textDecoration: "none",
          borderRadius: 8,
          fontWeight: 700,
        }}
      >
        Return to Home
      </a>
    </div>
  );
}

// ============================================================
// MAIN APPLICATION
// ============================================================

function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* ==================================================
            PUBLIC ROUTES
        ================================================== */}

        <Route element={<PublicLayout />}>

          <Route
            path="/"
            element={<Home />}
          />

          <Route
            path="/login"
            element={<Login />}
          />

          <Route
            path="/register"
            element={<Register />}
          />

          {/* Public Blood Bank Portal */}

          <Route
            path="/blood-bank"
            element={<BloodBankPublic />}
          />

        </Route>

        {/* Separate pharmacy staff login */}
        <Route
          path="/pharmacy/login"
          element={<PharmacyLogin />}
        />

        {/* ==================================================
            GENERAL PROTECTED ROUTES
        ================================================== */}

        <Route element={<ProtectedRoute />}>
          <Route element={<ProtectedLayout />}>

            <Route
              path="/dashboard"
              element={<Dashboard />}
            />

          </Route>
        </Route>

        {/* ==================================================
            PATIENT ROUTES
        ================================================== */}

        <Route
          element={
            <ProtectedRoute
              allowedRoles={["PATIENT"]}
            />
          }
        >
          <Route element={<ProtectedLayout />}>

            <Route
              path="/patient/dashboard"
              element={<PatientDashboard />}
            />

            <Route
              path="/patient/appointments"
              element={<Appointments />}
            />

            <Route
              path="/patient/queue"
              element={<Queue />}
            />

            <Route
              path="/patient/profile"
              element={<PatientProfile />}
            />

            <Route
              path="/patient/medical-record"
              element={<MedicalRecord />}
            />

            <Route
              path="/patient/lab-reports"
              element={<LabReports />}
            />

            <Route
              path="/patient/lab-portal"
              element={<PatientLabPortal />}
            />

          </Route>
        </Route>

        {/* ==================================================
            LABORATORY STAFF ROUTES
        ================================================== */}

        <Route
          element={
            <ProtectedRoute
              allowedRoles={[
                "LAB_STAFF",
                "LAB_ASSISTANT",
                "LAB_TECHNICIAN",
                "PATHOLOGIST",
                "ADMIN",
              ]}
            />
          }
        >
          <Route element={<ProtectedLayout />}>

            <Route
              path="/lab/dashboard"
              element={<LabManagement />}
            />

          </Route>
        </Route>

        {/* ==================================================
            BLOOD BANK STAFF ROUTES
        ================================================== */}

        <Route
          element={
            <ProtectedRoute
              allowedRoles={[
                "BLOOD_BANK_STAFF",
                "ADMIN",
              ]}
            />
          }
        >
          <Route element={<ProtectedLayout />}>

            {/* Blood Bank dashboard */}

            <Route
              path="/blood/dashboard"
              element={<BloodBankDashboard />}
            />

            <Route
              path="/blood/requisitions"
              element={<BloodRequisitionManagement />}
            />

            <Route
              path="/blood/supplies"
              element={<BloodSupplyManagement />}
            />

            <Route
              path="/blood/reception"
              element={<BloodReceptionManagement />}
            />

            <Route
              path="/blood/issues"
              element={<BloodIssueHistory />}
            />

            {/* Short URL redirect */}

            <Route
              path="/blood"
              element={
                <Navigate
                  to="/blood/dashboard"
                  replace
                />
              }
            />

          </Route>
        </Route>

        {/* ==================================================
            DOCTOR ROUTES
        ================================================== */}

        <Route
          element={
            <ProtectedRoute
              allowedRoles={["DOCTOR"]}
            />
          }
        >
          <Route element={<ProtectedLayout />}>

            <Route
              path="/doctor/dashboard"
              element={<DoctorDashboard />}
            />

            <Route
              path="/doctor/credentials"
              element={<DoctorCredentials />}
            />

            <Route
              path="/doctor/appointments"
              element={<DoctorModulePage />}
            />

            <Route
              path="/doctor/queue"
              element={<DoctorModulePage />}
            />

            <Route
              path="/doctor/consultations"
              element={<DoctorModulePage />}
            />

            <Route
              path="/doctor/patients"
              element={<DoctorModulePage />}
            />

            <Route
              path="/doctor/prescriptions"
              element={<DoctorModulePage />}
            />

            <Route
              path="/doctor/consultation/:appointmentId"
              element={<Consultation />}
            />

            <Route
              path="/doctor/patient/:patientId/medical-record"
              element={<MedicalRecordManagement />}
            />

            <Route
              path="/doctor/lab-requests/new"
              element={<DoctorLabRequestForm />}
            />

            <Route
              path="/doctor/lab-requests"
              element={<DoctorLabRequests />}
            />

            <Route
              path="/doctor/lab-reports"
              element={<DoctorLabReports />}
            />

            <Route
              path="/doctor/blood-requisitions"
              element={<DoctorBloodRequisitions />}
            />

          </Route>
        </Route>

        {/* ==================================================
            PHARMACIST ROUTES
        ================================================== */}

        <Route
          element={
            <ProtectedRoute
              allowedRoles={[
                "PHARMACY_RECEPTIONIST",
                "PHARMACIST",
                "ADMIN",
              ]}
              loginPath="/pharmacy/login"
              unauthorizedPath="/pharmacy/login"
            />
          }
        >
          <Route element={<ProtectedLayout />}>
            <Route
              path="/pharmacy"
              element={<Navigate to="/pharmacy/dashboard" replace />}
            />

            <Route
              path="/pharmacy/dashboard"
              element={<PharmacyDashboard />}
            />

            <Route
              path="/pharmacy/reports"
              element={<PharmacySalesReport />}
            />

            <Route
              path="/pharmacy/pos"
              element={<PharmacyPOS />}
            />

            <Route
              path="/pharmacy/inventory"
              element={<PharmacyInventory />}
            />

            <Route
              path="/pharmacy/suppliers"
              element={<SupplierManagement />}
            />

            <Route
              path="/pharmacy/purchases"
              element={<PurchaseManagement />}
            />

            <Route
              path="/pharmacy/invoices"
              element={<PharmacyInvoiceManagement />}
            />


          </Route>
        </Route>

        {/* ==================================================
            ADMIN ROUTES
        ================================================== */}

        <Route
          element={
            <ProtectedRoute
              allowedRoles={["ADMIN"]}
            />
          }
        >
          <Route element={<ProtectedLayout />}>

            <Route
              path="/admin"
              element={
                <Navigate
                  to="/admin/dashboard"
                  replace
                />
              }
            />

            <Route
              path="/admin/dashboard"
              element={<AdminDashboard />}
            />

            <Route
              path="/admin/users"
              element={<UserManagement />}
            />

            <Route
              path="/admin/doctors"
              element={<DoctorManagement />}
            />

            <Route
              path="/admin/doctor-credentials"
              element={<DoctorCredentialReview />}
            />

            <Route
              path="/admin/nurses"
              element={<NurseManagement />}
            />

            <Route
              path="/admin/pharmacy"
              element={<PharmacyManagement />}
            />

            <Route
              path="/admin/blood-bank-staff"
              element={<BloodBankStaffManagement />}
            />

            <Route
              path="/admin/patients"
              element={<PatientManagement />}
            />

            <Route
              path="/admin/appointments"
              element={<AppointmentManagement />}
            />

            <Route
              path="/admin/lab-tests"
              element={<AdminLabTests />}
            />

            <Route
              path="/admin/external-blood-centres"
              element={<ExternalBloodCentreManagement />}
            />

            <Route
              path="/admin/pharmacy-inventory"
              element={<PharmacyInventory />}
            />

            <Route
              path="/admin/departments"
              element={<AdminModulePage />}
            />

            <Route
              path="/admin/reports"
              element={<AdminModulePage />}
            />

            <Route
              path="/admin/audit-logs"
              element={<AdminModulePage />}
            />

            <Route
              path="/admin/patient/:patientId/medical-record"
              element={<MedicalRecordManagement />}
            />

          </Route>
        </Route>

        {/* ==================================================
            NURSE ROUTES
        ================================================== */}

        <Route
          element={
            <ProtectedRoute
              allowedRoles={["NURSE"]}
            />
          }
        >
          <Route element={<ProtectedLayout />}>

            <Route
              path="/nurse/dashboard"
              element={<NurseDashboard />}
            />

            <Route
              path="/nurse/patients"
              element={<PatientRecords />}
            />

          </Route>
        </Route>

        {/* ==================================================
            404 FALLBACK
        ================================================== */}

        <Route
          path="*"
          element={<NotFound />}
        />

      </Routes>
    </BrowserRouter>
  );
}

export default App;
