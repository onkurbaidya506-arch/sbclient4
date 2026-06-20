import express from "express";
import path from "path";
import Database from "better-sqlite3";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Initialize SQLite database (support custom storage directory, e.g., Render Persistent Disk)
  const dbPath = process.env.DATABASE_PATH || "database.db";
  const db = new Database(dbPath);
  
  // Create tables if they do not exist
  db.prepare(`
    CREATE TABLE IF NOT EXISTS system_state (
      id TEXT PRIMARY KEY,
      data TEXT,
      updated_at TEXT
    )
  `).run();

  app.use(express.json({ limit: "50mb" }));

  // API Routes
  app.get("/api/state", (req, res) => {
    try {
      const row = db.prepare("SELECT data FROM system_state WHERE id = ?").get("mapState") as { data: string } | undefined;
      if (row) {
        res.json(JSON.parse(row.data));
      } else {
        res.status(404).json({ error: "No state saved yet" });
      }
    } catch (err: any) {
      console.error("Error reading state:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/state", (req, res) => {
    try {
      const dataStr = JSON.stringify(req.body);
      db.prepare(`
        INSERT INTO system_state (id, data, updated_at)
        VALUES ('mapState', ?, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
      `).run(dataStr, new Date().toISOString());
      res.json({ success: true, message: "Saved state successfully" });
    } catch (err: any) {
      console.error("Error saving state:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Vite integration middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
