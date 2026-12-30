const express = require("express");
const institutionConfig = require("../config/institutionConfig");

function attendanceRoutes(collections, helpers) {
  const router = express.Router();
  const { studentAttendanceCollection } = collections;
  const { sanitizeYear } = helpers;

  /**
   * ১. শ্রেণিভিত্তিক দৈনিক হাজিরা সেভ অথবা আপডেট করা (POST/PUT)
   * Endpoint: POST /api/students-attendance
   */
  router.post("/api/students-attendance", async (req, res) => {
    try {
      const {
        date,
        className,
        department,
        batch,
        sessionYear,
        division,
        records = [],
        recordedBy,
      } = req.body;

      const cleanDepartment = String(department || "").trim();
      const cleanBatch = String(batch || "").trim();
      const resolvedClassName =
        String(className || "").trim() ||
        (cleanDepartment && cleanBatch
          ? `${cleanDepartment} — ${cleanBatch}`
          : cleanDepartment);

      if (!date || !resolvedClassName) {
        return res.status(400).json({
          success: false,
          message: "তারিখ এবং বিভাগ/ব্যাচ নির্বাচন করা আবশ্যক।",
        });
      }

      const cleanSessionYear = sanitizeYear(
        sessionYear,
        institutionConfig.academics.currentSessionBn,
      );

      // পরিসংখ্যান গণনা
      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;

      const sanitizedRecords = records.map((r) => {
        const status = (r.status || "present").toLowerCase();
        if (status === "present") presentCount++;
        else if (status === "absent") absentCount++;
        else if (status === "late") lateCount++;

        return {
          studentId: r.studentId || "",
          admissionNo: r.admissionNo || r.studentId || "",
          studentName: r.studentName || "",
          roll: r.roll || "",
          status: status, // "present" | "absent" | "late"
          remarks: r.remarks || "",
          updatedAt: new Date(),
        };
      });

      const filter = cleanDepartment
        ? {
            date,
            department: cleanDepartment,
            batch: cleanBatch,
            sessionYear: cleanSessionYear,
          }
        : {
            date,
            className: resolvedClassName,
            sessionYear: cleanSessionYear,
          };

      const updateDoc = {
        $set: {
          date,
          className: resolvedClassName,
          department: cleanDepartment || division || resolvedClassName,
          batch: cleanBatch,
          sessionYear: cleanSessionYear,
          division: cleanDepartment || division || "আফটার স্কুল মাকতাব",
          records: sanitizedRecords,
          totalStudents: sanitizedRecords.length,
          presentCount,
          absentCount,
          lateCount,
          attendanceRate:
            sanitizedRecords.length > 0
              ? Math.round(
                  ((presentCount + lateCount) / sanitizedRecords.length) *
                    100,
                )
              : 0,
          recordedBy: recordedBy || "admin",
          updatedAt: new Date(),
        },
        $setOnInsert: {
          createdAt: new Date(),
        },
      };

      await studentAttendanceCollection.updateOne(
        filter,
        updateDoc,
        { upsert: true },
      );

      res.status(200).json({
        success: true,
        message: "হাজিরা সফলভাবে সংরক্ষিত ও আপডেট হয়েছে!",
        data: {
          date,
          className: resolvedClassName,
          department: cleanDepartment || resolvedClassName,
          batch: cleanBatch,
          presentCount,
          absentCount,
          lateCount,
          totalStudents: sanitizedRecords.length,
        },
      });
    } catch (error) {
      console.error("Save Student Attendance Error:", error);
      res.status(500).json({
        success: false,
        message: "হাজিরা সংরক্ষণ করতে ব্যর্থ হয়েছে।",
        error: error.message,
      });
    }
  });

  /**
   * ২. নির্দিষ্ট তারিখ ও শ্রেণির হাজিরা রেকর্ড লোড করা (GET)
   * Endpoint: GET /api/students-attendance
   */
  router.get("/api/students-attendance", async (req, res) => {
    try {
      const { date, class: className, department, batch, sessionYear } = req.query;

      const cleanDept = String(department || "").trim();
      const cleanBatch = String(batch || "").trim();
      const resolvedClass =
        String(className || "").trim() ||
        (cleanDept && cleanBatch ? `${cleanDept} — ${cleanBatch}` : cleanDept);

      if (!date || !resolvedClass) {
        return res.status(400).json({
          success: false,
          message: "তারিখ এবং বিভাগ/ব্যাচ প্যারামিটার প্রয়োজন।",
        });
      }

      const cleanSessionYear = sanitizeYear(
        sessionYear,
        institutionConfig.academics.currentSessionBn,
      );

      const query = cleanDept
        ? {
            date,
            sessionYear: { $regex: new RegExp(`^${cleanSessionYear}`) },
            $or: [
              { department: cleanDept, batch: cleanBatch },
              { className: resolvedClass },
            ],
          }
        : {
            date,
            className: resolvedClass,
            sessionYear: { $regex: new RegExp(`^${cleanSessionYear}`) },
          };

      const attendance = await studentAttendanceCollection.findOne(query);

      res.status(200).json({
        success: true,
        data: attendance || null,
      });
    } catch (error) {
      console.error("Fetch Student Attendance Error:", error);
      res.status(500).json({
        success: false,
        message: "হাজিরা তথ্য লোড করতে ব্যর্থ হয়েছে।",
        error: error.message,
      });
    }
  });

  /**
   * ৩. বিভাগ/ব্যাচভিত্তিক সামগ্রিক উপস্থিতি রিপোর্ট ও পরিসংখ্যান (GET Report)
   * Endpoint: GET /api/students-attendance/report
   */
  router.get("/api/students-attendance/report", async (req, res) => {
    try {
      const {
        class: className,
        department,
        batch,
        sessionYear,
        startDate,
        endDate,
      } = req.query;

      const filter = {};
      if (department && department !== "all") {
        filter.department = String(department).trim();
        if (batch && batch !== "all") {
          filter.batch = String(batch).trim();
        }
      } else if (className && className !== "all") {
        filter.className = className;
      }

      if (sessionYear && sessionYear !== "all") {
        const cleanSessionYear = sanitizeYear(sessionYear);
        filter.sessionYear = { $regex: new RegExp(`^${cleanSessionYear}`) };
      }

      if (startDate && endDate) {
        filter.date = { $gte: startDate, $lte: endDate };
      } else if (startDate) {
        filter.date = { $gte: startDate };
      }

      const history = await studentAttendanceCollection
        .find(filter)
        .sort({ date: -1 })
        .limit(100)
        .toArray();

      let totalSessions = history.length;
      let sumPresent = 0;
      let sumAbsent = 0;
      let sumLate = 0;
      let sumTotalEnrolled = 0;

      history.forEach((h) => {
        sumPresent += h.presentCount || 0;
        sumAbsent += h.absentCount || 0;
        sumLate += h.lateCount || 0;
        sumTotalEnrolled += h.totalStudents || 0;
      });

      const overallRate =
        sumTotalEnrolled > 0
          ? Math.round(((sumPresent + sumLate) / sumTotalEnrolled) * 100)
          : 0;

      res.status(200).json({
        success: true,
        metrics: {
          totalSessions,
          sumPresent,
          sumAbsent,
          sumLate,
          sumTotalEnrolled,
          overallRate,
        },
        history,
      });
    } catch (error) {
      console.error("Attendance Report API Error:", error);
      res.status(500).json({
        success: false,
        message: "হাজিরা রিপোর্ট লোড করতে ব্যর্থ হয়েছে।",
        error: error.message,
      });
    }
  });

  return router;
}

module.exports = attendanceRoutes;
