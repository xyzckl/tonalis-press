import React from "react";
import { createRoot } from "react-dom/client";
import "../styles/tokens.css";
import "../styles/materials.css";
import "../styles/layout.css";
import "../styles/containers.css";
import "../styles/responsive-polish.css";
import "./admin.css";
import "./styles/visual-audit.css";
import "./styles/extensions.css";
import "./styles/workflow.css";
import "./styles/layout-preview.css";
import { App } from "./App";

const rootEl = document.getElementById("admin-root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}
