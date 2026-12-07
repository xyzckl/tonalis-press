import React from "react";
import { createRoot } from "react-dom/client";
import "../styles/tokens.css";
import "../styles/layout.css";
import "../styles/containers.css";
import "./admin.css";
import { App } from "./App";

const rootEl = document.getElementById("admin-root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
