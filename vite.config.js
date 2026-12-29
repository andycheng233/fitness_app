import { defineConfig } from "vite";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom"],
          supabase: ["@supabase/supabase-js"],
        },
      },
    },
  },
  plugins: [
    {
      name: "offline-build",
      apply: "build",
      closeBundle() {
        const files = readdirSync("dist", {
          recursive: true,
          withFileTypes: true,
        })
          .filter((f) => f.isFile() && f.name !== "sw.js")
          .map(
            (f) => f.parentPath.slice(4).replaceAll("\\", "/") + "/" + f.name,
          )
          .filter((path) => !path.startsWith("/food-v1/packages/"))
          .sort();
        const source = readFileSync("sw.template.js", "utf8");
        const version = createHash("sha256").update(source);
        for (const file of files)
          version.update(file).update(readFileSync("dist" + file));
        writeFileSync(
          "dist/sw.js",
          source
            .replace("__VERSION__", version.digest("hex").slice(0, 16))
            .replace("__FILES__", JSON.stringify(files.map((f) => "." + f))),
        );
      },
    },
  ],
});
