import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { setCustomAccent } from "./design/accent-engine";
import { App } from "./App";

// Apply default EmberDark brand accent immediately before first paint.
setCustomAccent(document.documentElement, "#FF6B35", "dark");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
