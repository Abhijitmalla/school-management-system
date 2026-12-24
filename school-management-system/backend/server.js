import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, ".env") });

import db from "./config/db.js";
import adminRoutes from "./routes/loginRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import teacherRoutes from "./routes/teacherRoutes.js";
import classRoutes from "./routes/classManagementRoutes.js";
import subjectRoutes from "./routes/subjectManagementRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";

const app = express();

app.use(cors());

app.use(express.json());

app.use(express.urlencoded({
    extended: true
}));

app.use(
    "/uploads/students",
    express.static(path.resolve(__dirname, "uploads", "students"))
);

app.use(
    "/uploads/teachers",
    express.static(path.resolve(__dirname, "uploads", "teachers"))
);

// Serve project frontend files statically
app.use(express.static(path.resolve(__dirname, "..")));

// API ROUTES
app.use("/api/school-admin", adminRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/teachers", teacherRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/subjects", subjectRoutes);

app.use("/api/attendance", attendanceRoutes);


// HOME ROUTE
app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "School Management System API Running"
    });
});

// DATABASE AND SERVER
const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await db.query("SELECT 1");

        console.log("Database Connected Successfully!");

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Database Connection Failed:", error);
        process.exit(1);
    }
};

startServer();