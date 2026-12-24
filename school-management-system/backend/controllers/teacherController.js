import db from "../config/db.js";
import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// =====================================
// MULTER CONFIGURATION FOR TEACHERS
// =====================================

const photosDir = path.resolve(__dirname, "../uploads/teachers/photos");
const docsDir = path.resolve(__dirname, "../uploads/teachers/documents");

fs.mkdirSync(photosDir, { recursive: true });
fs.mkdirSync(docsDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (file.fieldname === "document") {
            cb(null, docsDir);
        } else {
            cb(null, photosDir);
        }
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${randomUUID()}${ext}`);
    }
});

const fileFilter = (req, file, cb) => {
    if (file.fieldname === "document") {
        const ext = path.extname(file.originalname).toLowerCase();
        if (file.mimetype === "application/pdf" || ext === ".pdf") {
            cb(null, true);
        } else {
            cb(new Error("Document must be a PDF file"), false);
        }
    } else if (file.fieldname === "photo") {
        const allowed = /jpeg|jpg|png|webp|gif/;
        const ext = path.extname(file.originalname).toLowerCase();
        const valid = allowed.test(ext) && allowed.test(file.mimetype);
        if (valid) {
            cb(null, true);
        } else {
            cb(new Error("Photo must be an image (jpeg, jpg, png, webp, gif)"), false);
        }
    } else {
        cb(null, true);
    }
};

export const uploadTeacherFiles = multer({
    storage,
    limits: { fileSize: 15 * 1024 * 1024 },
    fileFilter
});

const removeFile = async (filePath) => {
    if (!filePath) return;
    try {
        const relative = filePath.replace(/^\//, "");
        const absolute = path.resolve(__dirname, "..", relative);
        if (fs.existsSync(absolute)) {
            await fs.promises.unlink(absolute);
        }
    } catch (err) {
        console.error("File deletion error:", err.message);
    }
};

const teacherSelect = `
    SELECT
        id,
        teacher_code AS teacherCode,
        name,
        gender,
        department,
        subject,
        qualification,
        father_name AS fatherName,
        mother_name AS motherName,
        email,
        phone,
        document,
        photo,
        experience,
        status,
        DATE_FORMAT(joining_date, '%Y-%m-%d') AS joiningDate,
        created_at AS createdAt,
        updated_at AS updatedAt
    FROM teachers
`;

// =====================================
// ADD TEACHER
// =====================================
export const addTeacher = async (req, res) => {
    try {
        const {
            name,
            gender = "Female",
            department,
            subject,
            qualification,
            fatherName,
            motherName,
            email,
            phone,
            experience,
            status = "Active",
            joiningDate,
            teacherCode
        } = req.body;

        if (!name?.trim() || !department?.trim() || !subject?.trim()) {
            if (req.files) {
                if (req.files.photo?.[0]) await removeFile(`/uploads/teachers/photos/${req.files.photo[0].filename}`);
                if (req.files.document?.[0]) await removeFile(`/uploads/teachers/documents/${req.files.document[0].filename}`);
            }
            return res.status(400).json({
                success: false,
                message: "Teacher name, department, and subject are required"
            });
        }

        const generatedCode = teacherCode?.trim() || `T${Date.now().toString().slice(-5)}`;
        const photoPath = req.files?.photo?.[0] ? `/uploads/teachers/photos/${req.files.photo[0].filename}` : null;
        const docPath = req.files?.document?.[0] ? `/uploads/teachers/documents/${req.files.document[0].filename}` : null;

        const [result] = await db.execute(
            `INSERT INTO teachers
            (
                teacher_code,
                name,
                gender,
                department,
                subject,
                qualification,
                father_name,
                mother_name,
                email,
                phone,
                document,
                photo,
                experience,
                status,
                joining_date
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                generatedCode,
                name.trim(),
                gender || "Female",
                department.trim(),
                subject.trim(),
                qualification?.trim() || null,
                fatherName?.trim() || null,
                motherName?.trim() || null,
                email?.trim() || null,
                phone?.trim() || null,
                docPath,
                photoPath,
                experience?.trim() || null,
                status || "Active",
                joiningDate || null
            ]
        );

        const [newTeacher] = await db.query(
            `${teacherSelect} WHERE id = ?`,
            [result.insertId]
        );

        res.status(201).json({
            success: true,
            message: "Teacher added successfully",
            teacher: newTeacher[0]
        });
    } catch (error) {
        if (req.files) {
            if (req.files.photo?.[0]) await removeFile(`/uploads/teachers/photos/${req.files.photo[0].filename}`);
            if (req.files.document?.[0]) await removeFile(`/uploads/teachers/documents/${req.files.document[0].filename}`);
        }
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// =====================================
// GET ALL TEACHERS
// =====================================
export const getAllTeachers = async (req, res) => {
    try {
        const {
            department,
            status,
            search,
            page = 1,
            limit = 10,
            sortBy = "id",
            order = "DESC"
        } = req.query;

        const conditions = [];
        const values = [];

        if (department) {
            conditions.push("department = ?");
            values.push(department);
        }

        if (status) {
            conditions.push("status = ?");
            values.push(status);
        }

        if (search?.trim()) {
            const keyword = `%${search.trim()}%`;
            conditions.push(`
                (
                    name LIKE ?
                    OR teacher_code LIKE ?
                    OR subject LIKE ?
                    OR department LIKE ?
                    OR email LIKE ?
                    OR phone LIKE ?
                    OR qualification LIKE ?
                    OR father_name LIKE ?
                    OR mother_name LIKE ?
                )
            `);
            for (let i = 0; i < 9; i++) {
                values.push(keyword);
            }
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
        const [countResult] = await db.query(
            `SELECT COUNT(*) AS total FROM teachers ${whereClause}`,
            values
        );
        const total = countResult[0].total;

        const allowedSort = ["id", "name", "department", "subject", "status", "created_at"];
        const sortField = allowedSort.includes(sortBy) ? sortBy : "id";
        const sortOrder = order.toUpperCase() === "ASC" ? "ASC" : "DESC";

        const parsedLimit = Math.max(1, parseInt(limit, 10) || 10);
        const parsedPage = Math.max(1, parseInt(page, 10) || 1);
        const offset = (parsedPage - 1) * parsedLimit;

        const querySql = `
            ${teacherSelect}
            ${whereClause}
            ORDER BY ${sortField} ${sortOrder}
            LIMIT ? OFFSET ?
        `;

        const [teachers] = await db.query(querySql, [...values, parsedLimit, offset]);

        res.status(200).json({
            success: true,
            count: teachers.length,
            total,
            page: parsedPage,
            pages: Math.ceil(total / parsedLimit) || 1,
            teachers
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// =====================================
// GET TEACHER BY ID
// =====================================
export const getTeacherById = async (req, res) => {
    try {
        const [rows] = await db.query(
            `${teacherSelect} WHERE (id = ? OR teacher_code = ?)`,
            [req.params.id, req.params.id]
        );
        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Teacher not found"
            });
        }
        res.status(200).json({
            success: true,
            teacher: rows[0]
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// =====================================
// UPDATE TEACHER
// =====================================
export const updateTeacher = async (req, res) => {
    try {
        const [existing] = await db.query(
            "SELECT id, photo, document FROM teachers WHERE (id = ? OR teacher_code = ?)",
            [req.params.id, req.params.id]
        );
        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Teacher not found"
            });
        }

        const teacherId = existing[0].id;

        const {
            name,
            gender,
            department,
            subject,
            qualification,
            fatherName,
            motherName,
            email,
            phone,
            experience,
            status,
            joiningDate
        } = req.body;

        const fields = [];
        const values = [];

        const updateMap = {
            name: ["name", name],
            gender: ["gender", gender],
            department: ["department", department],
            subject: ["subject", subject],
            qualification: ["qualification", qualification],
            fatherName: ["father_name", fatherName],
            motherName: ["mother_name", motherName],
            email: ["email", email],
            phone: ["phone", phone],
            experience: ["experience", experience],
            status: ["status", status],
            joiningDate: ["joining_date", joiningDate ? joiningDate : null]
        };

        for (const [key, [col, val]] of Object.entries(updateMap)) {
            if (val !== undefined) {
                fields.push(`${col} = ?`);
                values.push(val);
            }
        }

        if (req.files?.photo?.[0]) {
            fields.push("photo = ?");
            values.push(`/uploads/teachers/photos/${req.files.photo[0].filename}`);
            if (existing[0].photo) {
                await removeFile(existing[0].photo);
            }
        }

        if (req.files?.document?.[0]) {
            fields.push("document = ?");
            values.push(`/uploads/teachers/documents/${req.files.document[0].filename}`);
            if (existing[0].document) {
                await removeFile(existing[0].document);
            }
        }

        if (fields.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No fields provided to update"
            });
        }

        values.push(teacherId);

        await db.execute(
            `UPDATE teachers SET ${fields.join(", ")} WHERE id = ?`,
            values
        );

        const [updated] = await db.query(
            `${teacherSelect} WHERE id = ?`,
            [teacherId]
        );

        res.status(200).json({
            success: true,
            message: "Teacher updated successfully",
            teacher: updated[0]
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// =====================================
// UPDATE TEACHER STATUS
// =====================================
export const updateTeacherStatus = async (req, res) => {
    try {
        const { status } = req.body;
        const allowed = ["Active", "On Leave", "Inactive"];
        if (!allowed.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid status value"
            });
        }

        const [existing] = await db.query(
            "SELECT id FROM teachers WHERE (id = ? OR teacher_code = ?)",
            [req.params.id, req.params.id]
        );

        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Teacher not found"
            });
        }

        const teacherId = existing[0].id;

        await db.execute(
            "UPDATE teachers SET status = ? WHERE id = ?",
            [status, teacherId]
        );

        const [teacher] = await db.query(
            `${teacherSelect} WHERE id = ?`,
            [teacherId]
        );

        res.status(200).json({
            success: true,
            message: "Status updated successfully",
            teacher: teacher[0]
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// =====================================
// DELETE TEACHER
// =====================================
export const deleteTeacher = async (req, res) => {
    try {
        const [existing] = await db.query(
            "SELECT id, photo, document FROM teachers WHERE (id = ? OR teacher_code = ?)",
            [req.params.id, req.params.id]
        );

        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Teacher not found"
            });
        }

        const teacherId = existing[0].id;

        if (existing[0].photo) await removeFile(existing[0].photo);
        if (existing[0].document) await removeFile(existing[0].document);

        await db.execute("DELETE FROM teachers WHERE id = ?", [teacherId]);

        res.status(200).json({
            success: true,
            message: "Teacher deleted successfully"
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// =====================================
// TEACHER STATS
// =====================================
export const getTeacherStats = async (req, res) => {
    try {
        const [totalResult] = await db.query("SELECT COUNT(*) AS total FROM teachers");
        const [genderResult] = await db.query(
            "SELECT gender, COUNT(*) AS count FROM teachers GROUP BY gender"
        );
        const [statusResult] = await db.query(
            "SELECT status, COUNT(*) AS count FROM teachers GROUP BY status"
        );

        res.status(200).json({
            success: true,
            stats: {
                total: totalResult[0].total,
                gender: genderResult,
                status: statusResult
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
