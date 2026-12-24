import express from "express";
import {
    addClass,
    getAllClasses,
    getClassById,
    updateClass,
    deleteClass,
    getClassStats
} from "../controllers/classManagementController.js";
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

// Class statistics
router.get("/stats", optionalAuth, getClassStats);

// List all classes
router.get("/", optionalAuth, getAllClasses);

// Get class by ID
router.get("/:id", optionalAuth, getClassById);

// Add new class
router.post("/", optionalAuth, addClass);

// Update class
router.put("/:id", optionalAuth, updateClass);

// Delete class
router.delete("/:id", optionalAuth, deleteClass);

export default router;
