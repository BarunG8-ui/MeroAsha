
import { Outlet, NavLink, useLocation } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";

function ProtectedLayout() {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();

  const location = useLocation();

  const [expandedMenus, setExpandedMenus] = useState(() => {
    try {
      return JSON.parse(
        sessionStorage.getItem("meroasha_expanded_menus") || "{}"
      );
    } catch {
      return {};
    }
  });

  const toggleMenu = (menuName) => {
    setExpandedMenus((previous) => {
      const updated = {
        ...previous,
        [menuName]: !previous[menuName],
      };

      sessionStorage.setItem(
        "meroasha_expanded_menus",
        JSON.stringify(updated)
      );

      return updated;
    });
  };

  // Normalize role to avoid lowercase/uppercase mismatches.
  const role = String(user?.role || "").toUpperCase();

  // ============================================================
  // PATIENT NAVIGATION
  // ============================================================

  const patientLinks = [
    { label: "Dashboard", path: "/patient/dashboard", icon: "▦" },
    { label: "Appointments", path: "/patient/appointments", icon: "▣" },
    { label: "Queue", path: "/patient/queue", icon: "≡" },
    { label: "Medical Records", path: "/patient/medical-record", icon: "▤" },
    { label: "Laboratory", path: "/patient/lab-portal", icon: "⌁" },
    { label: "Prescriptions", path: "/patient/prescriptions", icon: "□" },
    { label: "Blood Bank", path: "/patient/blood", icon: "◇" },
    { label: "Emergency", path: "/patient/emergency", icon: "!" },
    { label: "Pregnancy Care", path: "/patient/pregnancy", icon: "♡" },
  ];

  // ============================================================
  // DOCTOR NAVIGATION
  // ============================================================

  const doctorLinks = [
    { label: "Dashboard", path: "/doctor/dashboard", icon: "▦" },
    { label: "Doctor Credentials", path: "/doctor/credentials", icon: "♙" },
    { label: "Appointments", path: "/doctor/appointments", icon: "▣" },
    { label: "Patient Queue", path: "/doctor/queue", icon: "≡" },
    { label: "Consultations", path: "/doctor/consultations", icon: "▤" },
    { label: "Patient Records", path: "/doctor/patients", icon: "♙" },
    { label: "Prescriptions", path: "/doctor/prescriptions", icon: "□" },
    { label: "Laboratory Requests", path: "/doctor/lab-requests", icon: "⌁" },
    { label: "Laboratory Reports", path: "/doctor/lab-reports", icon: "▤" },
    { label: "Blood Requisitions", path: "/doctor/blood-requisitions", icon: "🩸" },
  ];

  // ============================================================
  // LABORATORY STAFF NAVIGATION
  // ============================================================

  const labStaffLinks = [
    {
      label: "Laboratory Dashboard",
      path: "/lab/dashboard",
      icon: "▦",
    },
  ];

  // ============================================================
  // BLOOD BANK STAFF NAVIGATION
  // ============================================================

  const bloodBankStaffLinks = [
    {
      label: "Blood Bank Dashboard",
      path: "/blood/dashboard",
      icon: "🩸",
    },
    {
      label: "Blood Requisitions",
      path: "/blood/requisitions",
      icon: "📋",
    },
    {
      label: "Blood Supply Management",
      path: "/blood/supplies",
      icon: "🚚",
    },
    {
      label: "Blood Reception",
      path: "/blood/reception",
      icon: "📥",
    },
    {
      label: "Blood Issues",
      path: "/blood/issues",
      icon: "🩸",
    },
  ];

  // ============================================================
  // NURSE NAVIGATION
  // ============================================================

  const nurseLinks = [
    { label: "Dashboard", path: "/nurse/dashboard", icon: "▦" },
    {
      label: "Patient Medical Records",
      path: "/nurse/patients",
      icon: "▤",
    },
  ];

  // ============================================================
  // PHARMACIST NAVIGATION
  // ============================================================

  const pharmacistLinks = [
    { label: "Pharmacy Dashboard", path: "/pharmacy/dashboard", icon: "▦" },
    { label: "Sales Reports", path: "/pharmacy/reports", icon: "▤" },
    { label: "Pharmacy POS", path: "/pharmacy/pos", icon: "▣" },
    { label: "Pharmacy Inventory", path: "/pharmacy/inventory", icon: "▤" },
    { label: "Suppliers", path: "/pharmacy/suppliers", icon: "▣" },
    { label: "Purchase Management", path: "/pharmacy/purchases", icon: "▤" },
    { label: "Invoice Management", path: "/pharmacy/invoices", icon: "▧" },
  ];

  // ============================================================
  // ADMIN NAVIGATION
  // ============================================================

  const adminLinks = [
    {
      label: "Dashboard",
      path: "/admin/dashboard",
      icon: "▦",
    },
    {
      label: "Users",
      path: "/admin/users",
      icon: "♙",
    },
    {
      label: "Patient Management",
      icon: "♙",
      children: [
        {
          label: "All Patients",
          path: "/admin/patients",
        },
        {
          label: "Patient Records",
          path: "/admin/patients",
        },
      ],
    },
    {
      label: "Doctor Management",
      icon: "♙",
      children: [
        {
          label: "All Doctors",
          path: "/admin/doctors",
        },
        {
          label: "Add Doctor",
          path: "/admin/doctors",
        },
        {
          label: "Doctor Schedules",
          path: "/admin/appointments",
        },
        {
          label: "Credential Verification",
          path: "/admin/doctor-credentials",
        },
      ],
    },
    {
      label: "Nurse Management",
      icon: "♧",
      children: [
        {
          label: "All Nurses",
          path: "/admin/nurses",
        },
        {
          label: "Add Nurse",
          path: "/admin/nurses",
        },
        {
          label: "Nurse Assignments",
          path: "/admin/nurses",
        },
      ],
    },
    {
      label: "Appointment Management",
      path: "/admin/appointments",
      icon: "▣",
    },
    {
      label: "Department Management",
      path: "/admin/departments",
      icon: "▤",
    },
    {
      label: "Laboratory Management",
      icon: "♢",
      children: [
        {
          label: "Laboratory Tests",
          path: "/admin/lab-tests",
        },
      ],
    },
    {
      label: "Pharmacy Management",
      icon: "⚕",
      children: [
        {
          label: "Pharmacy Staff",
          path: "/admin/pharmacy",
        },
        {
          label: "Pharmacy Inventory",
          path: "/admin/pharmacy-inventory",
        },
        {
          label: "Pharmacy POS",
          path: "/pharmacy/pos",
        },
        {
          label: "Supplier Management",
          path: "/pharmacy/suppliers",
        },
        {
          label: "Purchase Orders",
          path: "/pharmacy/purchases",
        },
        {
          label: "Invoice Management",
          path: "/pharmacy/invoices",
        },
        {
          label: "Sales Reports",
          path: "/pharmacy/reports",
        },
      ],
    },
    {
      label: "Blood Management",
      icon: "🩸",
      children: [
        {
          label: "Blood Bank Dashboard",
          path: "/blood/dashboard",
        },
        {
          label: "Blood Inventory",
          path: "/blood/dashboard",
        },
        {
          label: "Blood Donations",
          path: "/blood/dashboard",
        },
        {
          label: "Blood Dashboard",
          path: "/blood/dashboard",
        },
        {
          label: "Blood Requisitions",
          path: "/blood/requisitions",
        },
        {
          label: "Blood Supply Management",
          path: "/blood/supplies",
        },
        {
          label: "Blood Issues",
          path: "/blood/issues",
        },
        {
          label: "Blood Reports",
          path: "/blood/dashboard",
        },
        {
          label: "Blood Bank Staff",
          path: "/admin/blood-bank-staff",
        },
        {
          label: "External Blood Centres",
          path: "/admin/external-blood-centres",
        },
      ],
    },
    {
      label: "Reports",
      path: "/admin/reports",
      icon: "▥",
    },
    {
      label: "Audit Logs",
      path: "/admin/audit-logs",
      icon: "≡",
    },
  ];

  // ============================================================
  // ROLE-BASED NAVIGATION
  // ============================================================

  let navigation = [];

  if (role === "PATIENT") {
    navigation = patientLinks;
  } else if (role === "DOCTOR") {
    navigation = doctorLinks;
  } else if (
    [
      "LAB_STAFF",
      "LAB_ASSISTANT",
      "LAB_TECHNICIAN",
      "PATHOLOGIST",
    ].includes(role)
  ) {
    navigation = labStaffLinks;
  } else if (role === "BLOOD_BANK_STAFF") {
    navigation = bloodBankStaffLinks;
  } else if (role === "NURSE") {
    navigation = nurseLinks;
  } else if (["PHARMACIST", "PHARMACY_RECEPTIONIST"].includes(role)) {
    navigation = pharmacistLinks;
  } else if (role === "ADMIN") {
    navigation = adminLinks;
  }

  // ============================================================
  // PORTAL TITLE
  // ============================================================

  const portalTitle = {
    PATIENT: "Patient Portal",
    DOCTOR: "Doctor Portal",
    NURSE: "Nurse Portal",
    PHARMACIST: "Pharmacy Portal",
    PHARMACY_RECEPTIONIST: "Pharmacy Portal",
    ADMIN: "Administration",
    BLOOD_BANK_STAFF: "Blood Bank Portal",
    LAB_STAFF: "Laboratory Portal",
    LAB_ASSISTANT: "Laboratory Portal",
    LAB_TECHNICIAN: "Laboratory Portal",
    PATHOLOGIST: "Laboratory Portal",
  };

  // ============================================================
  // MAIN LAYOUT
  // ============================================================

  return (
    <div className="app-shell">

      {/* SIDEBAR */}

      <aside className="app-sidebar">

        {/* BRAND */}

        <div className="sidebar-brand">
          <div className="brand-mark">M</div>

          <div>
            <div className="brand-name">MeroAsha</div>
            <div className="brand-subtitle">
              Healthcare System
            </div>
          </div>
        </div>

        {/* NAVIGATION */}

        <div className="sidebar-section-title">
          MAIN MENU
        </div>

        <nav className="sidebar-navigation">
          {navigation.map((item) => {
            if (item.children) {
              const isChildActive = item.children.some(
                (child) => location.pathname === child.path
              );

              const isExpanded =
                expandedMenus[item.label] || isChildActive;

              return (
                <div className="sidebar-menu-group" key={item.label}>
                  <button
                    type="button"
                    className={`sidebar-link sidebar-menu-toggle ${
                      isChildActive ? "active" : ""
                    }`}
                    onClick={() => toggleMenu(item.label)}
                    aria-expanded={isExpanded}
                  >
                    <span className="sidebar-icon">{item.icon}</span>
                    <span className="sidebar-menu-label">{item.label}</span>
                    <span className="sidebar-chevron">
                      {isExpanded ? "⌄" : "›"}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="sidebar-submenu">
                      {item.children.map((child, index) => (
                        <NavLink
                          key={`${child.label}-${index}`}
                          to={child.path}
                          className={({ isActive }) =>
                            `sidebar-link sidebar-submenu-link ${
                              isActive ? "active" : ""
                            }`
                          }
                        >
                          <span>{child.label}</span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path.endsWith("/dashboard")}
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? "active" : ""}`
                }
              >
                <span className="sidebar-icon">{item.icon}</span>
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* SIDEBAR BOTTOM */}

        <div className="sidebar-bottom">

          <NavLink
            to="/notifications"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >
            <span className="sidebar-icon">♢</span>

            <span>Notifications</span>

            {unreadCount > 0 && (
              <span className="notification-count">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </NavLink>

          <button
            type="button"
            className="sidebar-logout"
            onClick={logout}
          >
            <span className="sidebar-icon">↪</span>
            Logout
          </button>

        </div>
      </aside>

      {/* MAIN APPLICATION */}

      <div className="app-main">

        {/* HEADER */}

        <header className="app-header">

          <div className="header-left">
            <div className="header-title">
              MeroAsha
            </div>

            <div className="header-divider">/</div>

            <div className="header-section">
              {portalTitle[role] || "Hospital Portal"}
            </div>
          </div>

          {/* USER DETAILS */}

          <div className="header-right">

            <NavLink
              to="/notifications"
              className="header-notification"
              title="Notifications"
            >
              ♢

              {unreadCount > 0 && (
                <span className="header-notification-badge">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </NavLink>

            <div className="header-user">

              <div className="header-avatar">
                {user?.name?.charAt(0)?.toUpperCase() || "U"}
              </div>

              <div className="header-user-info">

                <div className="header-user-name">
                  {user?.name || "User"}
                </div>

                <div className="header-user-role">
                  {role || "USER"}
                </div>

              </div>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT */}

        <main className="app-content">
          <Outlet />
        </main>

      </div>
    </div>
  );
}

export default ProtectedLayout;
