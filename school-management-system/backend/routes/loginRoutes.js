import express from "express";

import {
    adminLogin,
    getAdminProfile
} from "../controllers/loginController.js";

import { verifyAdmin } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.post("/login", adminLogin);

router.get("/profile", verifyAdmin, getAdminProfile);

export default router;