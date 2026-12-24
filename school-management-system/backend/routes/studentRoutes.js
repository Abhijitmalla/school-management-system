
import express from "express";

import {
    addStudent,
    getAllStudents,
    getStudentById,
    updateStudent,
    updateStudentStatus,
    deleteStudent,
    getStudentStats,
    uploadStudentPhoto
} from "../controllers/studentController.js";

import { verifyAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

// Optional auth: verifies admin if token is present, allows request if token omitted (e.g. direct dev/public landing access)
const optionalAuth = (req, res, next) => {
    if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
        const token = req.headers.authorization.split(" ")[1];
        if (token && token !== "null" && token !== "undefined" && token.trim() !== "") {
            return verifyAdmin(req, res, next);
        }
    }
    next();
};

router.use(optionalAuth);

// Student statistics
router.get("/stats", getStudentStats);

// Get all students with filters and pagination
router.get("/", getAllStudents);

// Get student by ID
router.get("/:id", getStudentById);

// Add student
router.post(
    "/",
    uploadStudentPhoto.single("photo"),
    addStudent
);

// Update student
router.put(
    "/:id",
    uploadStudentPhoto.single("photo"),
    updateStudent
);

// Update student status
router.patch("/:id/status", updateStudentStatus);

// Delete student
router.delete("/:id", deleteStudent);

export default router;
