import db from "../config/db.js";

// Helper to select standardized class object
const classSelectQuery = `
    SELECT
        id,
        name,
        section,
        class_code AS code,
        class_code,
        teacher,
        subjects,
        students,
        status,
        DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
        DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
    FROM classes
`;

// =====================================
// 1. ADD NEW CLASS
// =====================================
export const addClass = async (req, res) => {
    try {
        const {
            name,
            className,
            section,
            classSection,
            code,
            class_code,
            classCode,
            teacher,
            classTeacher,
            subjects,
            classSubjects,
            students,
            classStudents,
            status,
            classStatus
        } = req.body;

        const resolvedName = (name || className || "").trim();
        const resolvedSection = (section || classSection || "A").trim();
        let resolvedCode = (code || class_code || classCode || "").trim();
        const resolvedTeacher = (teacher || classTeacher || "Neha Sharma").trim();
        const resolvedSubjects = parseInt(subjects || classSubjects || 6, 10) || 6;
        const resolvedStudents = parseInt(students || classStudents || 40, 10) || 40;
        const resolvedStatus = (status || classStatus || "Active").trim();

        if (!resolvedName) {
            return res.status(400).json({
                success: false,
                message: "Class name is required"
            });
        }

        // Auto-generate class code if not provided
        if (!resolvedCode) {
            const [lastRows] = await db.query("SELECT MAX(id) AS maxId FROM classes");
            const nextId = (lastRows[0]?.maxId || 0) + 1;
            resolvedCode = `CLS${String(nextId).padStart(3, "0")}`;
        }

        // Check if class code already exists
        const [existing] = await db.query(
            "SELECT id FROM classes WHERE class_code = ?",
            [resolvedCode]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: `Class code '${resolvedCode}' already exists`
            });
        }

        // Insert into database
        const [insertResult] = await db.execute(
            `INSERT INTO classes (name, section, class_code, teacher, subjects, students, status)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                resolvedName,
                resolvedSection,
                resolvedCode,
                resolvedTeacher,
                resolvedSubjects,
                resolvedStudents,
                resolvedStatus
            ]
        );

        const newId = insertResult.insertId;

        // Fetch inserted record
        const [rows] = await db.query(
            `${classSelectQuery} WHERE id = ?`,
            [newId]
        );

        return res.status(201).json({
            success: true,
            message: `Class '${resolvedName}' added successfully`,
            data: rows[0]
        });

    } catch (error) {
        console.error("Error in addClass:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to add class",
            error: error.message
        });
    }
};

// =====================================
// 2. GET ALL CLASSES
// =====================================
export const getAllClasses = async (req, res) => {
    try {
        const { search, className, status, section } = req.query;

        let query = `${classSelectQuery} WHERE 1=1`;
        const params = [];

        if (className && className !== "all") {
            query += " AND name = ?";
            params.push(className);
        }

        if (status && status !== "all") {
            query += " AND status = ?";
            params.push(status);
        }

        if (section && section !== "all") {
            query += " AND section = ?";
            params.push(section);
        }

        if (search && search.trim()) {
            const term = `%${search.trim()}%`;
            query += " AND (name LIKE ? OR class_code LIKE ? OR teacher LIKE ? OR section LIKE ?)";
            params.push(term, term, term, term);
        }

        query += " ORDER BY id ASC";

        const [classes] = await db.query(query, params);

        return res.status(200).json({
            success: true,
            total: classes.length,
            data: classes
        });

    } catch (error) {
        console.error("Error in getAllClasses:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch classes",
            error: error.message
        });
    }
};

// =====================================
// 3. GET CLASS BY ID
// =====================================
export const getClassById = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await db.query(`${classSelectQuery} WHERE id = ?`, [id]);

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Class not found"
            });
        }

        return res.status(200).json({
            success: true,
            data: rows[0]
        });

    } catch (error) {
        console.error("Error in getClassById:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch class details",
            error: error.message
        });
    }
};

// =====================================
// 4. UPDATE CLASS
// =====================================
export const updateClass = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            name,
            className,
            section,
            classSection,
            code,
            class_code,
            classCode,
            teacher,
            classTeacher,
            subjects,
            classSubjects,
            students,
            classStudents,
            status,
            classStatus
        } = req.body;

        const [existing] = await db.query("SELECT * FROM classes WHERE id = ?", [id]);
        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Class not found"
            });
        }

        const current = existing[0];
        const resolvedName = (name || className || current.name).trim();
        const resolvedSection = (section || classSection || current.section).trim();
        const resolvedCode = (code || class_code || classCode || current.class_code).trim();
        const resolvedTeacher = (teacher || classTeacher || current.teacher).trim();
        const resolvedSubjects = parseInt(subjects || classSubjects || current.subjects, 10) || current.subjects;
        const resolvedStudents = parseInt(students || classStudents || current.students, 10) || current.students;
        const resolvedStatus = (status || classStatus || current.status).trim();

        // Check if new code conflicts with another class
        if (resolvedCode !== current.class_code) {
            const [duplicate] = await db.query(
                "SELECT id FROM classes WHERE class_code = ? AND id != ?",
                [resolvedCode, id]
            );
            if (duplicate.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: `Class code '${resolvedCode}' is already in use by another class`
                });
            }
        }

        await db.execute(
            `UPDATE classes SET
                name = ?,
                section = ?,
                class_code = ?,
                teacher = ?,
                subjects = ?,
                students = ?,
                status = ?
             WHERE id = ?`,
            [
                resolvedName,
                resolvedSection,
                resolvedCode,
                resolvedTeacher,
                resolvedSubjects,
                resolvedStudents,
                resolvedStatus,
                id
            ]
        );

        const [updatedRows] = await db.query(`${classSelectQuery} WHERE id = ?`, [id]);

        return res.status(200).json({
            success: true,
            message: `Class '${resolvedName}' updated successfully`,
            data: updatedRows[0]
        });

    } catch (error) {
        console.error("Error in updateClass:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update class",
            error: error.message
        });
    }
};

// =====================================
// 5. DELETE CLASS
// =====================================
export const deleteClass = async (req, res) => {
    try {
        const { id } = req.params;

        const [existing] = await db.query("SELECT * FROM classes WHERE id = ?", [id]);
        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Class not found"
            });
        }

        await db.execute("DELETE FROM classes WHERE id = ?", [id]);

        return res.status(200).json({
            success: true,
            message: `Class '${existing[0].name}' deleted successfully`
        });

    } catch (error) {
        console.error("Error in deleteClass:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete class",
            error: error.message
        });
    }
};

// =====================================
// 6. GET CLASS STATS
// =====================================
export const getClassStats = async (req, res) => {
    try {
        const [stats] = await db.query(`
            SELECT
                COUNT(*) AS totalClasses,
                SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) AS activeClasses,
                SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) AS inactiveClasses,
                COALESCE(SUM(students), 0) AS totalStudents,
                COALESCE(SUM(subjects), 0) AS totalSubjects
            FROM classes
        `);

        return res.status(200).json({
            success: true,
            data: stats[0]
        });

    } catch (error) {
        console.error("Error in getClassStats:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch class statistics",
            error: error.message
        });
    }
};
