import express from "express";
import {
    addTeacher,
    getAllTeachers,
    getTeacherById,
    updateTeacher,
    updateTeacherStatus,
    deleteTeacher,
    getTeacherStats,
    uploadTeacherFiles
} from "../controllers/teacherController.js";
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

// Stats route (accessible to authenticated admin or public)
router.get("/stats", getTeacherStats);

// List teachers
router.get("/", getAllTeachers);

// Get teacher by ID
router.get("/:id", getTeacherById);

// Add teacher with photo and document uploads
router.post(
    "/",
    uploadTeacherFiles.fields([
        { name: "photo", maxCount: 1 },
        { name: "document", maxCount: 1 }
    ]),
    addTeacher
);

// Update teacher with photo and document uploads
router.put(
    "/:id",
    uploadTeacherFiles.fields([
        { name: "photo", maxCount: 1 },
        { name: "document", maxCount: 1 }
    ]),
    updateTeacher
);

// Update status
router.patch("/:id/status", updateTeacherStatus);

// Delete teacher
router.delete("/:id", deleteTeacher);

export default router;
