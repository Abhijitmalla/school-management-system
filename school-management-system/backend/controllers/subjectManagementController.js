import db from "../config/db.js";

// Helper to select standardized subject object
const subjectSelectQuery = `
    SELECT
        id,
        name,
        code,
        class_name,
        class_name AS class,
        section,
        icon,
        teacher,
        status,
        DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
        DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
    FROM subjects
`;

// =====================================
// 1. ADD NEW SUBJECT
// =====================================
export const addSubject = async (req, res) => {
    try {
        const {
            name,
            subjectName,
            code,
            subjectCode,
            className,
            class: reqClass,
            section,
            subjectSection,
            icon,
            subjectIcon,
            teacher,
            subjectTeacher,
            status,
            subjectStatus
        } = req.body;

        const resolvedName = (name || subjectName || "").trim();
        let resolvedCode = (code || subjectCode || "").trim();
        const resolvedClass = (className || reqClass || "Class 1").trim();
        const resolvedSection = (section || subjectSection || "All").trim();
        const resolvedIcon = (icon || subjectIcon || "math").trim();
        const resolvedTeacher = (teacher || subjectTeacher || "Neha Sharma").trim();
        const resolvedStatus = (status || subjectStatus || "Active").trim();

        if (!resolvedName) {
            return res.status(400).json({
                success: false,
                message: "Subject name is required"
            });
        }

        // Auto-generate code if missing
        if (!resolvedCode) {
            const [lastRows] = await db.query("SELECT MAX(id) AS maxId FROM subjects");
            const nextId = (lastRows[0]?.maxId || 0) + 1;
            resolvedCode = `SUB${String(nextId).padStart(3, "0")}`;
        }

        // Check if code exists
        const [existing] = await db.query(
            "SELECT id FROM subjects WHERE code = ?",
            [resolvedCode]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: `Subject code '${resolvedCode}' already exists`
            });
        }

        const [insertResult] = await db.execute(
            `INSERT INTO subjects (name, code, class_name, section, icon, teacher, status)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                resolvedName,
                resolvedCode,
                resolvedClass,
                resolvedSection,
                resolvedIcon,
                resolvedTeacher,
                resolvedStatus
            ]
        );

        const newId = insertResult.insertId;
        const [rows] = await db.query(`${subjectSelectQuery} WHERE id = ?`, [newId]);

        return res.status(201).json({
            success: true,
            message: `Subject '${resolvedName}' added successfully`,
            data: rows[0]
        });

    } catch (error) {
        console.error("Error in addSubject:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to add subject",
            error: error.message
        });
    }
};

// =====================================
// 2. GET ALL SUBJECTS
// =====================================
export const getAllSubjects = async (req, res) => {
    try {
        const { search, className, status, section } = req.query;

        let query = `${subjectSelectQuery} WHERE 1=1`;
        const params = [];

        if (className && className !== "all") {
            query += " AND class_name = ?";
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
            query += " AND (name LIKE ? OR code LIKE ? OR teacher LIKE ? OR class_name LIKE ?)";
            params.push(term, term, term, term);
        }

        query += " ORDER BY id ASC";

        const [subjects] = await db.query(query, params);

        return res.status(200).json({
            success: true,
            total: subjects.length,
            data: subjects
        });

    } catch (error) {
        console.error("Error in getAllSubjects:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch subjects",
            error: error.message
        });
    }
};

// =====================================
// 3. GET SUBJECT BY ID
// =====================================
export const getSubjectById = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await db.query(`${subjectSelectQuery} WHERE id = ?`, [id]);

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: `Subject with ID ${id} not found`
            });
        }

        return res.status(200).json({
            success: true,
            data: rows[0]
        });

    } catch (error) {
        console.error("Error in getSubjectById:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch subject",
            error: error.message
        });
    }
};

// =====================================
// 4. UPDATE SUBJECT
// =====================================
export const updateSubject = async (req, res) => {
    try {
        const { id } = req.params;
        const [existing] = await db.query("SELECT * FROM subjects WHERE id = ?", [id]);

        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: `Subject with ID ${id} not found`
            });
        }

        const current = existing[0];
        const {
            name,
            code,
            className,
            class: reqClass,
            section,
            icon,
            teacher,
            status
        } = req.body;

        const resolvedName = name !== undefined ? name.trim() : current.name;
        const resolvedCode = code !== undefined ? code.trim() : current.code;
        const resolvedClass = (className || reqClass) !== undefined ? (className || reqClass).trim() : current.class_name;
        const resolvedSection = section !== undefined ? section.trim() : current.section;
        const resolvedIcon = icon !== undefined ? icon.trim() : current.icon;
        const resolvedTeacher = teacher !== undefined ? teacher.trim() : current.teacher;
        const resolvedStatus = status !== undefined ? status.trim() : current.status;

        // Check unique code if changed
        if (resolvedCode !== current.code) {
            const [codeConflict] = await db.query(
                "SELECT id FROM subjects WHERE code = ? AND id != ?",
                [resolvedCode, id]
            );
            if (codeConflict.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: `Subject code '${resolvedCode}' is already in use by another subject`
                });
            }
        }

        await db.execute(
            `UPDATE subjects
             SET name = ?, code = ?, class_name = ?, section = ?, icon = ?, teacher = ?, status = ?
             WHERE id = ?`,
            [
                resolvedName,
                resolvedCode,
                resolvedClass,
                resolvedSection,
                resolvedIcon,
                resolvedTeacher,
                resolvedStatus,
                id
            ]
        );

        const [rows] = await db.query(`${subjectSelectQuery} WHERE id = ?`, [id]);

        return res.status(200).json({
            success: true,
            message: `Subject '${resolvedName}' updated successfully`,
            data: rows[0]
        });

    } catch (error) {
        console.error("Error in updateSubject:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update subject",
            error: error.message
        });
    }
};

// =====================================
// 5. DELETE SUBJECT
// =====================================
export const deleteSubject = async (req, res) => {
    try {
        const { id } = req.params;
        const [existing] = await db.query("SELECT * FROM subjects WHERE id = ?", [id]);

        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: `Subject with ID ${id} not found`
            });
        }

        await db.execute("DELETE FROM subjects WHERE id = ?", [id]);

        return res.status(200).json({
            success: true,
            message: `Subject '${existing[0].name}' deleted successfully`,
            deletedId: id
        });

    } catch (error) {
        console.error("Error in deleteSubject:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete subject",
            error: error.message
        });
    }
};

// =====================================
// 6. GET SUBJECT STATS
// =====================================
export const getSubjectStats = async (req, res) => {
    try {
        const [stats] = await db.query(`
            SELECT
                COUNT(*) AS totalSubjects,
                SUM(CASE WHEN LOWER(status) = 'active' THEN 1 ELSE 0 END) AS activeSubjects,
                SUM(CASE WHEN LOWER(status) = 'inactive' THEN 1 ELSE 0 END) AS inactiveSubjects,
                COUNT(DISTINCT class_name) AS totalClassesWithSubjects
            FROM subjects
        `);

        return res.status(200).json({
            success: true,
            data: stats[0]
        });
    } catch (error) {
        console.error("Error in getSubjectStats:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve subject stats",
            error: error.message
        });
    }
};
