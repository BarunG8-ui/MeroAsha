
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback
} from "react";

const API_BASE_URL = "http://localhost:5001/api";

const AuthContext = createContext(null);

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  const [token, setToken] = useState(() =>
    localStorage.getItem("meroasha_token")
  );

  const [loading, setLoading] = useState(true);

  // =========================================
  // FETCH CURRENT LOGGED-IN USER
  // =========================================

  const fetchCurrentUser = useCallback(async (authToken) => {
    if (!authToken) {
      setUser(null);
      return null;
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/me`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${authToken}`,
            "Content-Type": "application/json"
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Authentication failed"
        );
      }

      if (!data.user) {
        throw new Error("User information not received");
      }

      setUser(data.user);

      return data.user;

    } catch (error) {
      console.error(
        "Failed to fetch current user:",
        error
      );

      localStorage.removeItem("meroasha_token");

      setToken(null);
      setUser(null);

      return null;
    }
  }, []);

  // =========================================
  // REFRESH CURRENT USER
  // =========================================

  const refreshCurrentUser = useCallback(async () => {
    const currentToken =
      localStorage.getItem("meroasha_token");

    if (!currentToken) {
      setUser(null);
      setToken(null);
      return null;
    }

    setToken(currentToken);

    return await fetchCurrentUser(currentToken);
  }, [fetchCurrentUser]);

  // =========================================
  // INITIALIZE AUTHENTICATION
  // =========================================

  useEffect(() => {
    let active = true;

    const initializeAuth = async () => {
      try {
        const storedToken =
          localStorage.getItem("meroasha_token");

        if (storedToken) {
          await fetchCurrentUser(storedToken);
        } else {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    initializeAuth();

    return () => {
      active = false;
    };
  }, [fetchCurrentUser]);

  // =========================================
  // LOGIN
  // =========================================

  const login = async (email, password) => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/login`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            email,
            password
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Login failed"
        );
      }

      if (!data.token) {
        throw new Error("Authentication token not received");
      }

      localStorage.setItem(
        "meroasha_token",
        data.token
      );

      setToken(data.token);

      let loggedInUser = data.user || null;

      if (!loggedInUser) {
        loggedInUser = await fetchCurrentUser(data.token);
      } else {
        setUser(loggedInUser);
      }

      if (!loggedInUser) {
        throw new Error(
          "Unable to load logged-in user information"
        );
      }

      return data;

    } catch (error) {
      console.error("Login error:", error);
      throw error;
    }
  };

  // =========================================
  // LOGOUT
  // =========================================

  const logout = () => {
    localStorage.removeItem("meroasha_token");

    setToken(null);
    setUser(null);
  };

  // =========================================
  // CONTEXT PROVIDER
  // =========================================

  const value = {
    user,
    token,
    loading,

    login,
    logout,

    refreshCurrentUser,

    isAuthenticated: !!user
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// =========================================
// CUSTOM AUTH HOOK
// =========================================

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
};

export default AuthProvider;
