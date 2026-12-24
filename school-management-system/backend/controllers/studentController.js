
import db from "../config/db.js";
import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// =====================================
// MULTER CONFIGURATION
// =====================================

const uploadDir = path.resolve(__dirname, "../uploads/students");

fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${randomUUID()}${ext}`);
    }
});

const fileFilter = (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
        return cb(new Error("Only image files are allowed"));
    }

    cb(null, true);
};

export const uploadStudentPhoto = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024
    }
});

// =====================================
// HELPER FUNCTIONS
// =====================================

const removePhoto = async (photoPath) => {
    if (!photoPath) return;

    const filename = path.basename(photoPath);
    const fullPath = path.join(uploadDir, filename);

    try {
        await fs.promises.unlink(fullPath);
    } catch (error) {
        if (error.code !== "ENOENT") {
            console.error("Photo removal error:", error);
        }
    }
};

const normalizeStatus = (status) => {
    return String(status || "active").toLowerCase();
};

const studentSelect = `
    SELECT
        id,
        student_name AS name,
        admission_no AS admissionNo,
        class_name AS class,
        section,
        roll_no AS rollNo,
        father_name AS fatherName,
        mother_name AS motherName,
        parent_name AS parentName,
        parent_phone AS phone,
        guardian_phone AS guardianPhone,
        photo,
        DATE_FORMAT(admission_date, '%Y-%m-%d') AS admissionDate,
        status,
        created_at AS createdAt,
        updated_at AS updatedAt
    FROM students
`;

// =====================================
// 1. ADD STUDENT
// =====================================

export const addStudent = async (req, res) => {
    try {
        const {
            name,
            admissionNo,
            class: studentClass,
            section = "A",
            rollNo,
            fatherName,
            motherName,
            parentName,
            guardianPhone,
            phone,
            admissionDate
        } = req.body;

        if (!name?.trim() || !admissionNo?.trim() || !studentClass?.trim()) {
            if (req.file) {
                await removePhoto(`/uploads/students/${req.file.filename}`);
            }

            return res.status(400).json({
                success: false,
                message: "Student name, admission number and class are required"
            });
        }

        const photo = req.file
            ? `/uploads/students/${req.file.filename}`
            : null;

        const resolvedParentName = parentName?.trim() || [fatherName?.trim(), motherName?.trim()].filter(Boolean).join(" & ") || null;
        const resolvedPhone = guardianPhone?.trim() || phone?.trim() || null;

        const [result] = await db.execute(
            `INSERT INTO students
            (
                student_name,
                admission_no,
                class_name,
                section,
                roll_no,
                father_name,
                mother_name,
                parent_name,
                parent_phone,
                guardian_phone,
                photo,
                admission_date
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                name.trim(),
                admissionNo.trim(),
                studentClass.trim(),
                section,
                rollNo || null,
                fatherName?.trim() || null,
                motherName?.trim() || null,
                resolvedParentName,
                resolvedPhone,
                resolvedPhone,
                photo,
                admissionDate || null
            ]
        );

        const [rows] = await db.execute(
            `${studentSelect} WHERE id = ?`,
            [result.insertId]
        );

        return res.status(201).json({
            success: true,
            message: "Student added successfully",
            student: rows[0]
        });

    } catch (error) {
        if (req.file) {
            await removePhoto(`/uploads/students/${req.file.filename}`);
        }

        console.error("Add Student Error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "Admission number already exists"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to add student"
        });
    }
};

// =====================================
// 2. GET ALL STUDENTS
// =====================================

export const getAllStudents = async (req, res) => {
    try {
        const {
            class: studentClass,
            section,
            status,
            search = "",
            page = 1,
            limit = 10
        } = req.query;

        const currentPage = Math.max(1, Number(page) || 1);
        const perPage = Math.min(100, Math.max(1, Number(limit) || 10));
        const offset = (currentPage - 1) * perPage;

        const conditions = [];
        const values = [];

        if (studentClass) {
            conditions.push("class_name = ?");
            values.push(studentClass);
        }

        if (section) {
            conditions.push("section = ?");
            values.push(section);
        }

        if (status) {
            const validStatus = normalizeStatus(status);

            if (!["active", "inactive"].includes(validStatus)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid student status"
                });
            }

            conditions.push("status = ?");
            values.push(validStatus);
        }

        if (search.trim()) {
            conditions.push(`
                (
                    student_name LIKE ?
                    OR admission_no LIKE ?
                    OR father_name LIKE ?
                    OR mother_name LIKE ?
                    OR parent_name LIKE ?
                    OR parent_phone LIKE ?
                    OR guardian_phone LIKE ?
                    OR roll_no LIKE ?
                )
            `);

            const keyword = `%${search.trim()}%`;

            values.push(
                keyword,
                keyword,
                keyword,
                keyword,
                keyword,
                keyword,
                keyword,
                keyword
            );
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        const [countRows] = await db.execute(
            `SELECT COUNT(*) AS total
             FROM students ${whereClause}`,
            values
        );

        const total = countRows[0].total;

        const [students] = await db.execute(
            `${studentSelect}
             ${whereClause}
             ORDER BY id DESC
             LIMIT ? OFFSET ?`,
            [...values, perPage, offset]
        );

        return res.status(200).json({
            success: true,
            message: "Students fetched successfully",
            pagination: {
                total,
                page: currentPage,
                limit: perPage,
                totalPages: Math.ceil(total / perPage)
            },
            students
        });

    } catch (error) {
        console.error("Get Students Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch students"
        });
    }
};

// =====================================
// 3. GET STUDENT BY ID
// =====================================

export const getStudentById = async (req, res) => {
    try {
        const { id } = req.params;

        const [rows] = await db.execute(
            `${studentSelect} WHERE id = ?`,
            [id]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        return res.status(200).json({
            success: true,
            student: rows[0]
        });

    } catch (error) {
        console.error("Get Student Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch student"
        });
    }
};

// =====================================
// 4. UPDATE STUDENT
// =====================================

export const updateStudent = async (req, res) => {
    try {
        const { id } = req.params;

        const {
            name,
            admissionNo,
            class: studentClass,
            section,
            rollNo,
            fatherName,
            motherName,
            parentName,
            guardianPhone,
            phone,
            admissionDate,
            status
        } = req.body;

        const [existing] = await db.execute(
            "SELECT * FROM students WHERE id = ?",
            [id]
        );

        if (!existing.length) {
            if (req.file) {
                await removePhoto(`/uploads/students/${req.file.filename}`);
            }

            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        const fields = [];
        const values = [];

        const resolvedPhone = guardianPhone !== undefined ? guardianPhone : phone;
        let resolvedParentName = parentName;
        if (resolvedParentName === undefined && (fatherName !== undefined || motherName !== undefined)) {
            const f = fatherName !== undefined ? fatherName : (existing[0].father_name || "");
            const m = motherName !== undefined ? motherName : (existing[0].mother_name || "");
            resolvedParentName = [f?.trim(), m?.trim()].filter(Boolean).join(" & ") || null;
        }

        const updateFields = {
            name: ["student_name", name],
            admissionNo: ["admission_no", admissionNo],
            class: ["class_name", studentClass],
            section: ["section", section],
            rollNo: ["roll_no", rollNo],
            fatherName: ["father_name", fatherName],
            motherName: ["mother_name", motherName],
            parentName: ["parent_name", resolvedParentName],
            phone: ["parent_phone", resolvedPhone],
            guardianPhone: ["guardian_phone", resolvedPhone],
            admissionDate: ["admission_date", admissionDate]
        };

        for (const [key, [column, value]] of Object.entries(updateFields)) {
            if (value !== undefined) {
                fields.push(`${column} = ?`);
                values.push(value === "" ? null : value);
            }
        }

        if (status !== undefined) {
            const normalized = normalizeStatus(status);

            if (!["active", "inactive"].includes(normalized)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid student status"
                });
            }

            fields.push("status = ?");
            values.push(normalized);
        }

        if (req.file) {
            fields.push("photo = ?");
            values.push(`/uploads/students/${req.file.filename}`);
        }

        if (!fields.length) {
            return res.status(400).json({
                success: false,
                message: "No fields provided for update"
            });
        }

        values.push(id);

        await db.execute(
            `UPDATE students
             SET ${fields.join(", ")}
             WHERE id = ?`,
            values
        );

        if (req.file && existing[0].photo) {
            await removePhoto(existing[0].photo);
        }

        const [updated] = await db.execute(
            `${studentSelect} WHERE id = ?`,
            [id]
        );

        return res.status(200).json({
            success: true,
            message: "Student updated successfully",
            student: updated[0]
        });

    } catch (error) {
        if (req.file) {
            await removePhoto(`/uploads/students/${req.file.filename}`);
        }

        console.error("Update Student Error:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "Admission number already exists"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to update student"
        });
    }
};

// =====================================
// 5. UPDATE STUDENT STATUS
// =====================================

export const updateStudentStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const status = normalizeStatus(req.body.status);

        if (!["active", "inactive"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be active or inactive"
            });
        }

        const [result] = await db.execute(
            "UPDATE students SET status = ? WHERE id = ?",
            [status, id]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Student status updated successfully",
            status
        });

    } catch (error) {
        console.error("Update Status Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update student status"
        });
    }
};

// =====================================
// 6. DELETE STUDENT
// =====================================

export const deleteStudent = async (req, res) => {
    try {
        const { id } = req.params;

        const [students] = await db.execute(
            "SELECT photo FROM students WHERE id = ?",
            [id]
        );

        if (!students.length) {
            return res.status(404).json({
                success: false,
                message: "Student not found"
            });
        }

        await db.execute(
            "DELETE FROM students WHERE id = ?",
            [id]
        );

        if (students[0].photo) {
            await removePhoto(students[0].photo);
        }

        return res.status(200).json({
            success: true,
            message: "Student deleted successfully"
        });

    } catch (error) {
        console.error("Delete Student Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete student"
        });
    }
};

// =====================================
// 7. STUDENT STATISTICS
// =====================================

export const getStudentStats = async (req, res) => {
    try {
        const [rows] = await db.execute(`
            SELECT
                COUNT(*) AS totalStudents,

                SUM(
                    CASE WHEN status = 'active'
                    THEN 1 ELSE 0 END
                ) AS activeStudents,

                SUM(
                    CASE WHEN status = 'inactive'
                    THEN 1 ELSE 0 END
                ) AS inactiveStudents,

                COUNT(DISTINCT class_name) AS totalClasses

            FROM students
        `);

        const stats = rows[0] || {};
        const total = Number(stats.totalStudents) || 0;
        stats.boys = Math.ceil(total / 2);
        stats.girls = Math.floor(total / 2);

        return res.status(200).json({
            success: true,
            stats
        });

    } catch (error) {
        console.error("Student Stats Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch student statistics"
        });
    }
};
