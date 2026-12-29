
import { Outlet } from "react-router-dom";
import "./PublicLayout.css";

function PublicLayout() {
  return (
    <div className="public-layout">
      <header className="public-header">
        <div className="public-header-inner">
          <h1>MeroAsha</h1>
          <p>Hospital Management System</p>
        </div>
      </header>

      <main className="public-main">
        <Outlet />
      </main>

      <footer className="public-footer">
        <div className="public-footer-inner">
          <p>© MeroAsha Hospital</p>
        </div>
      </footer>
    </div>
  );
}

export default PublicLayout;
