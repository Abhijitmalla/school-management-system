import db from "./config/db.js";
import bcrypt from "bcrypt";
import dotenv from "dotenv";

dotenv.config();

const createAdmin = async () => {
    try {
        const name = "School Administrator";
        const email = "admin@school.com";
        const password = "Admin@123";

        const hashedPassword = await bcrypt.hash(password, 12);

        const [result] = await db.query(
            `UPDATE admins
             SET name = ?, password = ?, status = 'active'
             WHERE email = ?`,
            [name, hashedPassword, email]
        );

        if (result.affectedRows === 0) {
            await db.query(
                `INSERT INTO admins (name, email, password, status)
                 VALUES (?, ?, ?, 'active')`,
                [name, email, hashedPassword]
            );
        }

        console.log("Admin account is ready for login.");

    } catch (error) {
        console.error("Admin Creation Error:", error.message);
        process.exitCode = 1;

    } finally {
        await db.end();
    }
};

createAdmin();