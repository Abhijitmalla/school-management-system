import express from "express";
import {
    addSubject,
    getAllSubjects,
    getSubjectById,
    updateSubject,
    deleteSubject,
    getSubjectStats
} from "../controllers/subjectManagementController.js";
import { verifyAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

// Optional auth: verifies admin if token is present, allows request if token omitted (e.g. direct dev access)
const optionalAuth = (req, res, next) => {
    if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
        const token = req.headers.authorization.split(" ")[1];
        if (token && token !== "null" && token !== "undefined" && token.trim() !== "") {
            return verifyAdmin(req, res, next);
        }
    }
    next();
};

// Subject statistics
router.get("/stats", optionalAuth, getSubjectStats);

// List all subjects
router.get("/", optionalAuth, getAllSubjects);

// Get subject by ID
router.get("/:id", optionalAuth, getSubjectById);

// Add new subject
router.post("/", optionalAuth, addSubject);

// Update subject
router.put("/:id", optionalAuth, updateSubject);

// Delete subject
router.delete("/:id", optionalAuth, deleteSubject);

export default router;
