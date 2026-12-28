import { createRoot } from "react-dom/client";
import "@fontsource/barlow-condensed/latin-700-italic.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
import { read } from "./model";
import App from "./App";
const root = createRoot(document.getElementById("root")!);
read()
  .then((data) => root.render(<App initial={data} />))
  .catch(() =>
    root.render(
      <main>
        Storage unavailable. Open Tempo in a normal browser window with site
        data enabled and try again.
      </main>,
    ),
  );
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.error);
