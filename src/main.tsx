import { createRoot } from "react-dom/client";
import "@fontsource/barlow-condensed/latin-700-italic.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
import { Root } from "./cloud";
createRoot(document.getElementById("root")!).render(<Root />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.error);
