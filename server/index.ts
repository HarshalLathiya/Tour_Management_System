import { pathToFileURL } from "url";
import "./database/db"; // loads the environment before anything reads it
import cors from "cors";
import express from "express";
import { errorHandler } from "./middleware/errorHandler";
import { apiLimiter } from "./middleware/rateLimiter";
import announcementRoutes from "./routes/announcements";
import attendanceRoutes from "./routes/attendance";
import auditLogRoutes from "./routes/auditLogs";
import authRoutes from "./routes/auth";
import budgetRoutes from "./routes/budgets";
import dashboardRoutes from "./routes/dashboard";
import expenseRoutes from "./routes/expenses";
import incidentRoutes from "./routes/incidents";
import itineraryRoutes from "./routes/itineraries";
import locationRoutes from "./routes/locations";
import notificationRoutes from "./routes/notifications";
import safetyRoutes from "./routes/safety";
import tourRoutes from "./routes/tours";
import userRoutes from "./routes/users";
import { startEscalationTimer } from "./services/escalation.service";
import { assertTokenConfig } from "./services/token.service";

assertTokenConfig();

const app = express();
app.disable("x-powered-by");
// Set to the number of proxies in front of the API, so rate limits see real client addresses
app.set("trust proxy", Number(process.env.TRUST_PROXY) || 0);

app.use((_req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
  next();
});
app.use(cors({ origin: process.env.FRONTEND_URL || "http://localhost:3000" }));
app.use(express.json({ limit: "200kb" }));
app.use("/api", apiLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/tours", tourRoutes);
app.use("/api/locations", locationRoutes);
app.use("/api/itineraries", itineraryRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/safety", safetyRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/audit-logs", auditLogRoutes);
app.use("/api/notifications", notificationRoutes);

app.use((_req, res) => {
  res.status(404).json({ success: false, error: "Not found" });
});
app.use(errorHandler);

export default app;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 3001;
  app.listen(port, () => console.warn(`Server running on port ${port}`));
  startEscalationTimer();
}
