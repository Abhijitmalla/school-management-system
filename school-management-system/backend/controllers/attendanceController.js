
import db from "../config/db.js";

// ========================================
// 1. GET STUDENTS WITH ATTENDANCE
// ========================================

export const getAttendanceStudents = async (req, res) => {
    try {
        const rawClass = req.query.className || req.query.class || "";
        const rawSection = req.query.section || "";
        const rawDate = req.query.date;

        const date = (rawDate && rawDate.trim()) ? rawDate.trim() : new Date().toISOString().split("T")[0];
        const cleanSection = (!rawSection || rawSection.toLowerCase() === "all") ? "" : rawSection.trim();
        const cleanClass = (rawClass || "").trim();
        const classNum = cleanClass.replace(/[^0-9]/g, "");

        const [students] = await db.execute(
            `
            SELECT
                s.id,
                s.student_name AS name,
                s.admission_no AS admissionNo,
                s.class_name AS class,
                s.section,
                s.roll_no AS rollNo,
                s.photo,

                a.id AS attendanceId,
                a.status AS attendanceStatus

            FROM students s

            LEFT JOIN attendance a
                ON a.student_id = s.id
                AND a.attendance_date = ?

            WHERE (? = '' OR s.class_name = ? OR LOWER(s.class_name) = LOWER(?) OR s.class_name = ? OR REPLACE(LOWER(s.class_name), 'class ', '') = ?)
            AND (? = '' OR s.section = ?)
            AND LOWER(s.status) = 'active'

            ORDER BY
                CAST(s.roll_no AS UNSIGNED) ASC,
                s.student_name ASC
            `,
            [
                date,
                cleanClass,
                cleanClass,
                cleanClass,
                classNum,
                classNum,
                cleanSection,
                cleanSection
            ]
        );

        return res.status(200).json({
            success: true,
            count: students.length,
            students
        });

    } catch (error) {
        console.error("Get Attendance Students:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to load attendance students"
        });
    }
};


// ========================================
// 2. MARK ATTENDANCE IN BULK
// ========================================

export const markBulkAttendance = async (req, res) => {
    let connection;

    try {
        const rawClass = req.body.className || req.body.class || "";
        const rawSection = req.body.section || "";
        const rawDate = req.body.date;
        const attendance = req.body.attendance;

        const date = (rawDate && rawDate.trim()) ? rawDate.trim() : new Date().toISOString().split("T")[0];
        const cleanClass = (rawClass || "").trim();
        const cleanSection = (!rawSection || rawSection.toLowerCase() === "all") ? null : rawSection.trim();
        const classNum = cleanClass.replace(/[^0-9]/g, "");

        if (
            !cleanClass ||
            !Array.isArray(attendance) ||
            attendance.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Class and attendance records are required"
            });
        }

        const studentIds = attendance.map(
            item => Number(item.studentId || item.id)
        );

        if (
            studentIds.some(
                id => !Number.isSafeInteger(id) || id <= 0
            ) ||
            new Set(studentIds).size !== studentIds.length
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid or duplicate student IDs"
            });
        }

        const invalidStatus = attendance.some(
            item => !["present", "absent"].includes(
                String(item.status).toLowerCase()
            )
        );

        if (invalidStatus) {
            return res.status(400).json({
                success: false,
                message: "Status must be present or absent"
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        // Verify students belong to selected class/section (flexible class matching)
        const placeholders = studentIds.map(() => "?").join(",");

        const [students] = await connection.execute(
            `
            SELECT id
            FROM students
            WHERE id IN (${placeholders})
            AND (? = '' OR class_name = ? OR LOWER(class_name) = LOWER(?) OR class_name = ? OR REPLACE(LOWER(class_name), 'class ', '') = ?)
            AND (? = '' OR section = ?)
            AND LOWER(status) = 'active'
            `,
            [
                ...studentIds,
                cleanClass,
                cleanClass,
                cleanClass,
                classNum,
                classNum,
                cleanSection || "",
                cleanSection || ""
            ]
        );

        if (students.length !== studentIds.length) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "Some students do not belong to the selected class or section"
            });
        }

        const values = attendance.map(item => [
            Number(item.studentId || item.id),
            date,
            cleanClass,
            cleanSection,
            String(item.status).toLowerCase(),
            req.admin?.id || 1
        ]);

        await connection.query(
            `
            INSERT INTO attendance
            (
                student_id,
                attendance_date,
                class_name,
                section,
                status,
                marked_by
            )
            VALUES ?
            ON DUPLICATE KEY UPDATE
                class_name = VALUES(class_name),
                section = VALUES(section),
                status = VALUES(status),
                marked_by = VALUES(marked_by)
            `,
            [values]
        );

        await connection.commit();

        return res.status(200).json({
            success: true,
            message: "Attendance saved successfully",
            savedCount: attendance.length
        });

    } catch (error) {

        if (connection) {
            await connection.rollback();
        }

        console.error("Bulk Attendance Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to save attendance"
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// ========================================
// 3. GET ATTENDANCE SUMMARY
// ========================================

export const getAttendanceSummary = async (req, res) => {
    try {
        const rawDate = req.query.date;
        const rawClass = req.query.className || req.query.class || "";
        const rawSection = req.query.section || "";

        const date = (rawDate && rawDate.trim()) ? rawDate.trim() : new Date().toISOString().split("T")[0];
        const cleanSection = (!rawSection || rawSection.toLowerCase() === "all") ? "" : rawSection.trim();
        const cleanClass = (rawClass || "").trim();
        const classNum = cleanClass.replace(/[^0-9]/g, "");

        const [rows] = await db.execute(
            `
            SELECT
                COUNT(s.id) AS totalStudents,

                COUNT(a.id) AS markedStudents,

                SUM(
                    CASE WHEN a.status = 'present'
                    THEN 1 ELSE 0 END
                ) AS present,

                SUM(
                    CASE WHEN a.status = 'absent'
                    THEN 1 ELSE 0 END
                ) AS absent,

                SUM(
                    CASE WHEN a.id IS NULL
                    THEN 1 ELSE 0 END
                ) AS unmarked

            FROM students s

            LEFT JOIN attendance a
                ON a.student_id = s.id
                AND a.attendance_date = ?

            WHERE LOWER(s.status) = 'active'
            AND (? = '' OR s.class_name = ? OR LOWER(s.class_name) = LOWER(?) OR s.class_name = ? OR REPLACE(LOWER(s.class_name), 'class ', '') = ?)
            AND (? = '' OR s.section = ?)
            `,
            [
                date,
                cleanClass,
                cleanClass,
                cleanClass,
                classNum,
                classNum,
                cleanSection,
                cleanSection
            ]
        );

        const stats = rows[0] || {};

        const total = Number(stats.totalStudents) || 0;
        const present = Number(stats.present) || 0;
        const absent = Number(stats.absent) || 0;
        const marked = Number(stats.markedStudents) || 0;
        const unmarked = Number(stats.unmarked) || 0;

        stats.totalStudents = total;
        stats.present = present;
        stats.absent = absent;
        stats.markedStudents = marked;
        stats.unmarked = unmarked;
        stats.attendancePercentage = total
            ? Number(((present / total) * 100).toFixed(2))
            : 0;

        return res.status(200).json({
            success: true,
            stats
        });

    } catch (error) {
        console.error("Attendance Summary Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch attendance summary"
        });
    }
};


// ========================================
// 4. GET ATTENDANCE HISTORY
// ========================================

export const getAttendanceHistory = async (req, res) => {
    try {
        const {
            date,
            fromDate,
            toDate,
            className,
            class: reqClass,
            section,
            search,
            page = 1,
            limit = 10
        } = req.query;

        const conditions = [];
        const values = [];

        if (date && date.trim()) {
            conditions.push("a.attendance_date = ?");
            values.push(date.trim());
        }

        if (fromDate && fromDate.trim()) {
            conditions.push("a.attendance_date >= ?");
            values.push(fromDate.trim());
        }

        if (toDate && toDate.trim()) {
            conditions.push("a.attendance_date <= ?");
            values.push(toDate.trim());
        }

        const rawClass = (className || reqClass || "").trim();
        if (rawClass && rawClass.toLowerCase() !== "all") {
            const classNum = rawClass.replace(/[^0-9]/g, "");
            conditions.push("(a.class_name = ? OR LOWER(a.class_name) = LOWER(?) OR a.class_name = ? OR REPLACE(LOWER(a.class_name), 'class ', '') = ?)");
            values.push(rawClass, rawClass, classNum, classNum);
        }

        const rawSection = (section || "").trim();
        if (rawSection && rawSection.toLowerCase() !== "all") {
            conditions.push("a.section = ?");
            values.push(rawSection);
        }

        if (search?.trim()) {
            conditions.push(`
                (
                    s.student_name LIKE ?
                    OR s.admission_no LIKE ?
                    OR s.roll_no LIKE ?
                )
            `);

            const keyword = `%${search.trim()}%`;

            values.push(keyword, keyword, keyword);
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        const currentPage = Math.max(1, Number(page) || 1);
        const perPage = Math.min(100, Math.max(1, Number(limit) || 10));
        const offset = (currentPage - 1) * perPage;

        const [countRows] = await db.execute(
            `
            SELECT COUNT(*) AS total
            FROM attendance a
            JOIN students s ON s.id = a.student_id
            ${whereClause}
            `,
            values
        );

        const [records] = await db.execute(
            `
            SELECT
                a.id,
                a.student_id AS studentId,
                s.student_name AS name,
                s.admission_no AS admissionNo,
                s.roll_no AS rollNo,
                s.photo,
                a.class_name AS class,
                a.section,
                a.status,
                DATE_FORMAT(
                    a.attendance_date,
                    '%Y-%m-%d'
                ) AS date,
                a.created_at AS createdAt

            FROM attendance a

            JOIN students s
                ON s.id = a.student_id

            ${whereClause}

            ORDER BY a.attendance_date DESC, s.student_name ASC

            LIMIT ? OFFSET ?
            `,
            [...values, perPage, offset]
        );

        const total = Number(countRows[0]?.total || 0);

        return res.status(200).json({
            success: true,
            pagination: {
                total,
                page: currentPage,
                limit: perPage,
                totalPages: Math.ceil(total / perPage) || 1
            },
            records
        });

    } catch (error) {
        console.error("Attendance History Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch attendance history"
        });
    }
};


// ========================================
// 5. GET INDIVIDUAL STUDENT ATTENDANCE
// ========================================

export const getStudentAttendanceHistory = async (req, res) => {
    try {
        const { studentId } = req.params;
        const { fromDate, toDate } = req.query;

        const conditions = ["student_id = ?"];
        const values = [studentId];

        if (fromDate) {
            conditions.push("attendance_date >= ?");
            values.push(fromDate);
        }

        if (toDate) {
            conditions.push("attendance_date <= ?");
            values.push(toDate);
        }

        const whereClause = conditions.join(" AND ");

        const [records] = await db.execute(
            `
            SELECT
                id,
                student_id AS studentId,
                class_name AS class,
                section,
                status,
                DATE_FORMAT(
                    attendance_date,
                    '%Y-%m-%d'
                ) AS date

            FROM attendance

            WHERE ${whereClause}

            ORDER BY attendance_date DESC
            `,
            values
        );

        const [summary] = await db.execute(
            `
            SELECT
                COUNT(*) AS totalDays,

                SUM(
                    CASE WHEN status = 'present'
                    THEN 1 ELSE 0 END
                ) AS presentDays,

                SUM(
                    CASE WHEN status = 'absent'
                    THEN 1 ELSE 0 END
                ) AS absentDays

            FROM attendance

            WHERE ${whereClause}
            `,
            values
        );

        const stats = summary[0];

        const total = Number(stats.totalDays) || 0;
        const present = Number(stats.presentDays) || 0;

        stats.percentage = total
            ? Number(((present / total) * 100).toFixed(2))
            : 0;

        return res.status(200).json({
            success: true,
            stats,
            records
        });

    } catch (error) {
        console.error("Student Attendance History:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch student attendance history"
        });
    }
};
