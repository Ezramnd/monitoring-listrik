import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();

const PORT = Number(process.env.PORT) || 3000;

app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173"
}));

app.use(express.json());

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Star Delta Monitoring API is running",
    timestamp: new Date().toISOString()
  });
});

// Motor monitoring endpoint
app.get("/api/motor/status", (req, res) => {
  res.json({
    motorId: "MOTOR-001",
    status: "OFF",
    contactors: {
      main: false,
      star: false,
      delta: false
    }
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});