import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { storage } from "./storage.js";
import App from "./App.jsx";
import "./index.css";

// Expose storage on window so the App component uses our adapter
window.storage = storage;

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
