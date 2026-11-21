import "dotenv/config";
import mysql from "mysql2/promise";

export const pool = mysql.createPool({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME ?? "monitoring_listrik",

  waitForConnections: true,
  connectionLimit: Number(
    process.env.DB_CONNECTION_LIMIT ?? 10
  ),
  queueLimit: 0,

  timezone: "+07:00",
  dateStrings: true,
});

pool.on("connection", (connection) => {

  connection.query(
    "SET time_zone = '+07:00'"
  );

});

export async function testDatabaseConnection() {
  const connection = await pool.getConnection();

  try {
    const [rows] = await connection.query(
      "SELECT DATABASE() AS database_name"
    );

    console.log("[MySQL] Connected successfully");
    console.log("[MySQL] Database:", rows);
  } finally {
    connection.release();
  }
}