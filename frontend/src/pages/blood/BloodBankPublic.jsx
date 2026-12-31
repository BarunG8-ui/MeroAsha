
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { io } from "socket.io-client";
import { getPublicBloodAvailability } from "../../services/api";
import "./BloodBankPublic.css";

const GROUPS = [
  "A+", "A-", "B+", "B-",
  "AB+", "AB-", "O+", "O-",
];

const COMPONENTS = [
  ["RED_CELLS", "Red blood cells"],
  ["WHOLE_BLOOD", "Whole blood"],
  ["PLASMA", "Plasma"],
  ["PLATELETS", "Platelets"],
  ["CRYOPRECIPITATE", "Cryoprecipitate"],
];

const SOCKET_URL = "http://localhost:5001/blood-public";

export default function BloodBankPublic() {
  const [availability, setAvailability] = useState([]);
  const [disclaimer, setDisclaimer] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [group, setGroup] = useState("ALL");
  const [component, setComponent] = useState("ALL");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);

  const loadAvailability = useCallback(async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);

      const response = await getPublicBloodAvailability();

      if (!response.success) {
        throw new Error(
          response.message || "Unable to load blood availability."
        );
      }

      setAvailability(
        Array.isArray(response.data) ? response.data : []
      );
      setDisclaimer(response.disclaimer || "");
      setUpdatedAt(new Date());
      setError("");
    } catch (err) {
      console.error("Blood availability error:", err);
      setError(err.message || "Unable to load blood availability.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // Initial inventory fetch
    loadAvailability();

    // Connect to the public Blood Bank Socket.IO namespace
    const bloodSocket = io(SOCKET_URL, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    bloodSocket.on("connect", () => {
      console.log("Public Blood Bank socket connected:", bloodSocket.id);
      setSocketConnected(true);

      // Refresh inventory after connecting or reconnecting
      loadAvailability();
    });

    bloodSocket.on("disconnect", (reason) => {
      console.log("Public Blood Bank socket disconnected:", reason);
      setSocketConnected(false);
    });

    bloodSocket.on("connect_error", (err) => {
      console.error("Blood Bank socket connection error:", err.message);
      setSocketConnected(false);
    });

    bloodSocket.on("blood:inventory_updated", () => {
      console.log("Blood inventory changed. Refreshing...");
      loadAvailability();
    });

    return () => {
      bloodSocket.disconnect();
    };
  }, [loadAvailability]);

  const filtered = useMemo(() => {
    return availability.filter((item) => {
      const matchesGroup =
        group === "ALL" || item.bloodGroup === group;

      const matchesComponent =
        component === "ALL" ||
        item.componentType === component;

      return matchesGroup && matchesComponent;
    });
  }, [availability, group, component]);

  const totalUnits = filtered.reduce(
    (sum, item) => sum + Number(item.unitsAvailable || 0),
    0
  );

  const availableGroups = new Set(
    filtered
      .filter((item) => item.unitsAvailable > 0)
      .map((item) => item.bloodGroup)
  ).size;

  const getComponentName = (value) =>
    COMPONENTS.find(([code]) => code === value)?.[1] || value;

  return (
    <div className="bb-public">
      <section className="bb-hero">
        <div className="bb-hero-copy">
          <span className="bb-eyebrow">MEROASHA • BLOOD BANK</span>

          <h1>
            Every drop can make
            <br />
            <em>a difference.</em>
          </h1>

          <p>
            Find blood availability, request blood for a patient,
            or take the first step toward becoming a donor.
          </p>

          <div className="bb-actions">
            <Link className="bb-btn bb-btn-primary" to="/register">
              Become a donor
            </Link>

            <Link className="bb-btn bb-btn-light" to="/login">
              Request blood
            </Link>
          </div>

          <small>
            Blood requests and donor registrations require a MeroAsha
            account and appropriate verification.
          </small>
        </div>

        <div className="bb-hero-art" aria-hidden="true">
          <div className="bb-drop">♥</div>
          <div className="bb-art-note">
            <strong>Give blood.</strong>
            <span>Share hope.</span>
          </div>
        </div>
      </section>

      <section className="bb-section">
        <div className="bb-section-heading">
          <div>
            <span className="bb-eyebrow">LIVE INVENTORY</span>
            <h2>Check blood availability</h2>
            <p>
              Blood stock currently recorded in the MeroAsha Blood Bank inventory.
            </p>
          </div>

          <button
            className="bb-refresh"
            onClick={() => loadAvailability(true)}
            disabled={loading || refreshing}
          >
            {refreshing ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>

        <div className="bb-summary">
          <div>
            <span>Visible blood groups</span>
            <strong>{loading ? "—" : `${availableGroups}/8`}</strong>
          </div>

          <div>
            <span>Listed available units</span>
            <strong>{loading ? "—" : totalUnits}</strong>
          </div>

          <div>
            <span>Live connection</span>
            <strong>{socketConnected ? "Connected" : "Reconnecting..."}</strong>
          </div>
        </div>

        <div className="bb-filters">
          <label>
            Blood group
            <select value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="ALL">All groups</option>
              {GROUPS.map((bloodGroup) => (
                <option value={bloodGroup} key={bloodGroup}>
                  {bloodGroup}
                </option>
              ))}
            </select>
          </label>

          <label>
            Blood component
            <select
              value={component}
              onChange={(e) => setComponent(e.target.value)}
            >
              <option value="ALL">All components</option>
              {COMPONENTS.map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading && (
          <p className="bb-message">
            Loading current blood availability...
          </p>
        )}

        {!loading && error && (
          <div className="bb-error" role="alert">
            {error}
            <button onClick={() => loadAvailability(true)}>
              Try again
            </button>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <p className="bb-message">
            No matching stock records are currently available.
            Contact the hospital Blood Bank for urgent clinical needs.
          </p>
        )}

        <div className="bb-stock-grid">
          {filtered.map((item, index) => (
            <article
              className="bb-stock-card"
              key={`${item.bloodGroup}-${item.componentType}-${index}`}
            >
              <div className="bb-group">{item.bloodGroup}</div>

              <div>
                <strong>{item.unitsAvailable}</strong>
                <span> units</span>
              </div>

              <small>{getComponentName(item.componentType)}</small>

              <span
                className={`bb-status ${
                  item.status === "LOW_STOCK" ? "bb-low" : ""
                }`}
              >
                {item.status === "LOW_STOCK"
                  ? "Limited stock"
                  : "Available"}
              </span>

              {item.storageLocation && (
                <small>Location: {item.storageLocation}</small>
              )}
            </article>
          ))}
        </div>

        <p className="bb-disclaimer">
          {disclaimer ||
            "Availability is informational. It does not confirm reservation, compatibility or suitability for transfusion. Final verification and cross-matching must be completed by qualified blood-bank professionals."}
        </p>

        {updatedAt && (
          <p className="bb-updated">
            Last refreshed: {updatedAt.toLocaleString()}
          </p>
        )}
      </section>

      <section className="bb-pathways">
        <article>
          <span className="bb-path-icon">♥</span>
          <h3>I want to donate</h3>
          <p>
            Register your interest. Blood Bank staff will guide you
            through eligibility assessment, screening and donation scheduling.
          </p>
          <Link to="/register">Create an account →</Link>
        </article>

        <article>
          <span className="bb-path-icon">＋</span>
          <h3>I need blood</h3>
          <p>
            Sign in to submit a request for yourself or a patient.
            Your request will be routed to authorized Blood Bank staff.
          </p>
          <Link to="/login">Sign in to request →</Link>
        </article>

        <article>
          <span className="bb-path-icon">✚</span>
          <h3>Medical professional</h3>
          <p>
            Doctors and hospital staff should contact the Blood Bank
            team to coordinate a clinical requisition.
          </p>
          <Link to="/login">Hospital staff login →</Link>
        </article>
      </section>
    </div>
  );
}
