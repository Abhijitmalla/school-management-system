import express from "express";
import jwt from "jsonwebtoken";

import {
    getAttendanceStudents,
    markBulkAttendance,
    getAttendanceSummary,
    getAttendanceHistory,
    getStudentAttendanceHistory
} from "../controllers/attendanceController.js";

const router = express.Router();

// Optional auth: verifies admin if token is present, allows request if token omitted (e.g. direct dev/public landing access)
const optionalAuth = (req, res, next) => {
    if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
        const token = req.headers.authorization.split(" ")[1];
        if (token && token !== "null" && token !== "undefined" && token.trim() !== "") {
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                req.admin = decoded;
            } catch (err) {
                // Ignore invalid or expired token so dev/landing pages don't block
            }
        }
    }
    next();
};

router.use(optionalAuth);

// Get students for attendance marking
router.get("/students", getAttendanceStudents);

// Get attendance summary
router.get("/summary", getAttendanceSummary);

// Get attendance history
router.get("/history", getAttendanceHistory);

// Get individual student attendance history
router.get("/student/:studentId", getStudentAttendanceHistory);

// Save attendance in bulk
router.post("/bulk", markBulkAttendance);

export default router;
