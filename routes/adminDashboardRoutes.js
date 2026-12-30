const express = require("express");
const institutionConfig = require("../config/institutionConfig");
const {
  getDayOfWeekFromDateStr,
  getTeacherCategory,
  isWeeklyOffDay,
} = require("../utils/attendanceConfig");
const { getOffDayForDate } = require("../utils/offDayHelpers");
const { hasCheckedInOnRecord } = require("../utils/teacherAttendanceService");

const {
  extractStudentProfile,
  bnToEnDigits,
} = require("../utils/studentFinanceLedger");

const MAKTAB_COURSE_ORDER = [
  "আফটার স্কুল মাকতাব",
  "আফটার স্কুল হিফজ",
  "ফরজে আইন বিভাগ",
  "মাস্তুরাত বিভাগ",
  "এস.এস.সি পরীক্ষা পরবর্তী কোর্স",
  "এইচ.এস.সি পরীক্ষা পরবর্তী কোর্স",
  "রমযান মাসের বিশেষ কোর্স",
  "ভ্যাকেশন কোর্স",
];

const EN_TO_BN = {
  0: "০",
  1: "১",
  2: "২",
  3: "৩",
  4: "৪",
  5: "৫",
  6: "৬",
  7: "৭",
  8: "৮",
  9: "৯",
};

const BENGALI_MONTHS = {
  "01": "জানুয়ারি",
  "02": "ফেব্রুয়ারি",
  "03": "মার্চ",
  "04": "এপ্রিল",
  "05": "মে",
  "06": "জুন",
  "07": "জুলাই",
  "08": "আগস্ট",
  "09": "সেপ্টেম্বর",
  "10": "অক্টোবর",
  "11": "নভেম্বর",
  "12": "ডিসেম্বর",
};

function toBengaliDigits(val) {
  if (val === null || val === undefined) return "";
  return String(val).replace(/[0-9]/g, (d) => EN_TO_BN[d] ?? d);
}

function adminDashboardRoutes(collections, authHelpers, database) {
  const router = express.Router();

  /**
   * GET /api/admin/dashboard-summary
   * Migrated from Next.js API route into Express with native MongoDB aggregations.
   */
  router.get("/api/admin/dashboard-summary", async (req, res) => {
    try {
      const db = database;
      const now = new Date();
      const todayStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: institutionConfig.campus.timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);

      const currentMonthKey = todayStr.slice(0, 7);
      const [yearPart, monthPart] = currentMonthKey.split("-");
      const currentMonthLabel = `${BENGALI_MONTHS[monthPart] || monthPart} ${toBengaliDigits(yearPart)}`;

      const strictClassOrder = institutionConfig.academics.strictClassOrder;

      const [
        activeApprovedCount,
        pendingStudentsCount,
        pendingAdmissionsCount,
        classDistributionAgg,
        teachersList,
        teacherUsersList,
        staffCount,
        teacherAttToday,
        staffAttToday,
        todayInstOffDay,
        recentAttendanceList,
        todayIncomesAgg,
        todayExpensesAgg,
        monthIncomesAgg,
        monthExpensesAgg,
        last6MonthsIncome,
        last6MonthsExpense,
        recentIncomes,
        recentExpenses,
        examsList,
        totalMarksCount,
        noticesList,
        activeStudentsForSurvey,
        currentMonthStudentIncomes,
      ] = await Promise.all([
        // 1. Students
        db
          .collection("students")
          .countDocuments({ status: "Approved", activity: "active" }),
        db
          .collection("students")
          .countDocuments({ status: { $regex: /pending|unapproved/i } }),
        db
          .collection("admissions")
          .countDocuments({ status: { $regex: /pending/i } }),
        // Native MongoDB aggregation for Maktab department / legacy class distribution
        db
          .collection("students")
          .aggregate([
            { $match: { status: "Approved", activity: "active" } },
            {
              $project: {
                resolvedClass: {
                  $trim: {
                    input: {
                      $cond: [
                        {
                          $gt: [
                            { $size: { $ifNull: ["$interestedDepartments", []] } },
                            0,
                          ],
                        },
                        { $arrayElemAt: ["$interestedDepartments", 0] },
                        {
                          $cond: [
                            { $eq: ["$divisionPreHifz.active", true] },
                            { $ifNull: ["$divisionPreHifz.class", "কায়দা/আমপারা"] },
                            {
                              $cond: [
                                { $eq: ["$divisionHifz.active", true] },
                                { $ifNull: ["$divisionHifz.class", "হিফজ"] },
                                {
                                  $cond: [
                                    { $eq: ["$divisionAcademy.active", true] },
                                    { $ifNull: ["$divisionAcademy.class", "একাডেমিক"] },
                                    {
                                      $ifNull: [
                                        "$department",
                                        {
                                          $ifNull: [
                                            "$officeUse.recommendedClass",
                                            { $ifNull: ["$className", "অন্যান্য"] },
                                          ],
                                        },
                                      ],
                                    },
                                  ],
                                },
                              ],
                            },
                          ],
                        },
                      ],
                    },
                  },
                },
              },
            },
            {
              $group: {
                _id: "$resolvedClass",
                count: { $sum: 1 },
              },
            },
          ])
          .toArray(),

        // 2. Teachers & Staff
        db.collection("teachers").find({}, { projection: { email: 1, designation: 1 } }).toArray(),
        db
          .collection("user")
          .find(
            {
              $or: [
                { role: { $regex: /(teacher|residential|hifz|admin)/i } },
                { permissions: "teacher" },
              ],
            },
            { projection: { email: 1, designation: 1, role: 1 } },
          )
          .toArray()
          .catch(() => []),
        db.collection("staff").countDocuments({}),
        db.collection("teacherattendance").find({ date: todayStr }).toArray(),
        db.collection("staffattendance").find({ date: todayStr }).toArray(),
        getOffDayForDate(db.collection("attendance_off_days"), todayStr),
        db
          .collection("teacherattendance")
          .find({
            $or: [
              { checkInTime: { $ne: null } },
              { "shifts.shift1.checkInTime": { $ne: null } },
              { "shifts.shift2.checkInTime": { $ne: null } },
              { "shifts.shift3.checkInTime": { $ne: null } },
            ],
          })
          .sort({ date: -1, _id: -1 })
          .limit(15)
          .toArray(),

        // 3. Finance (Today)
        db
          .collection("finance_incomes")
          .aggregate([
            { $match: { date: todayStr } },
            { $group: { _id: null, total: { $sum: "$totalIncome" } } },
          ])
          .toArray(),
        db
          .collection("finance_expenses")
          .aggregate([
            { $match: { date: todayStr } },
            { $group: { _id: null, total: { $sum: "$totalExpense" } } },
          ])
          .toArray(),

        // Finance (Current Month)
        db
          .collection("finance_incomes")
          .aggregate([
            {
              $match: {
                $or: [
                  { month: currentMonthKey },
                  { date: { $regex: `^${currentMonthKey}` } },
                ],
              },
            },
            { $group: { _id: null, total: { $sum: "$totalIncome" } } },
          ])
          .toArray(),
        db
          .collection("finance_expenses")
          .aggregate([
            {
              $match: {
                $or: [
                  { month: currentMonthKey },
                  { date: { $regex: `^${currentMonthKey}` } },
                ],
              },
            },
            { $group: { _id: null, total: { $sum: "$totalExpense" } } },
          ])
          .toArray(),

        // Finance (Last 6 Months)
        db
          .collection("finance_incomes")
          .aggregate([
            { $group: { _id: "$month", total: { $sum: "$totalIncome" } } },
            { $sort: { _id: -1 } },
            { $limit: 6 },
          ])
          .toArray(),
        db
          .collection("finance_expenses")
          .aggregate([
            { $group: { _id: "$month", total: { $sum: "$totalExpense" } } },
            { $sort: { _id: -1 } },
            { $limit: 6 },
          ])
          .toArray(),

        // Recent Vouchers
        db
          .collection("finance_incomes")
          .find({})
          .sort({ date: -1, _id: -1 })
          .limit(5)
          .toArray(),
        db
          .collection("finance_expenses")
          .find({})
          .sort({ date: -1, _id: -1 })
          .limit(5)
          .toArray(),

        // 4. Academics & Notices
        db.collection("exams").find({}).limit(5).toArray(),
        db.collection("marks").countDocuments({}),
        db
          .collection("notices")
          .find({})
          .sort({ date: -1, _id: -1 })
          .limit(5)
          .toArray()
          .catch(() => []),
        // 5. Monthly Fee / Due Survey Data (Active Students + Current Month Student Incomes)
        db
          .collection("students")
          .find(
            { status: "Approved", activity: "active" },
            {
              projection: {
                studentId: 1,
                admissionNo: 1,
                interestedDepartments: 1,
                department: 1,
                yearLevel: 1,
                divisionAcademy: 1,
                divisionPreHifz: 1,
                divisionHifz: 1,
                officeUse: 1,
              },
            },
          )
          .toArray()
          .catch(() => []),
        db
          .collection("finance_incomes")
          .find(
            {
              status: { $ne: "rejected" },
              $or: [
                { paidMonths: currentMonthKey },
                { month: currentMonthKey },
                { date: { $regex: `^${currentMonthKey}` } },
              ],
            },
            {
              projection: {
                studentId: 1,
                admissionNo: 1,
                payerName: 1,
                payerType: 1,
                paidMonths: 1,
                month: 1,
                items: 1,
                totalIncome: 1,
              },
            },
          )
          .toArray()
          .catch(() => []),
      ]);

      // Class distribution ordered canonically
      const classCountMap = {};
      classDistributionAgg.forEach((row) => {
        const key = String(row._id || "অন্যান্য").trim() || "অন্যান্য";
        classCountMap[key] = (classCountMap[key] || 0) + row.count;
      });

      const classDistribution = [];
      const processedClasses = new Set();

      strictClassOrder.forEach((cls) => {
        if (classCountMap[cls]) {
          classDistribution.push({
            className: cls,
            count: classCountMap[cls],
            percentage:
              activeApprovedCount > 0
                ? Math.round((classCountMap[cls] / activeApprovedCount) * 100)
                : 0,
          });
          processedClasses.add(cls);
        }
      });

      Object.keys(classCountMap).forEach((cls) => {
        if (!processedClasses.has(cls)) {
          classDistribution.push({
            className: cls,
            count: classCountMap[cls],
            percentage:
              activeApprovedCount > 0
                ? Math.round((classCountMap[cls] / activeApprovedCount) * 100)
                : 0,
          });
        }
      });

      // Attendance metrics (unified teacher catalog + actual check-ins only + off-day aware)
      const unifiedTeacherEmails = new Map();
      for (const t of teachersList) {
        const em = String(t.email || "").trim().toLowerCase();
        const cat = getTeacherCategory(t.designation || "");
        unifiedTeacherEmails.set(em || String(t._id), cat);
      }
      for (const u of teacherUsersList) {
        const em = String(u.email || "").trim().toLowerCase();
        if (em && !unifiedTeacherEmails.has(em)) {
          unifiedTeacherEmails.set(em, getTeacherCategory(u.designation || u.role || ""));
        }
      }
      const teachersCount = unifiedTeacherEmails.size;
      const totalStaffFaculty = teachersCount + staffCount;

      const checkedInTeachersMap = new Map();
      for (const t of teacherAttToday) {
        if (!hasCheckedInOnRecord(t)) continue;
        const key = String(t.teacherEmail || t._id || "").trim().toLowerCase();
        if (!checkedInTeachersMap.has(key)) {
          checkedInTeachersMap.set(key, t);
        }
      }
      const checkedInTeachersToday = Array.from(checkedInTeachersMap.values());

      const checkedInStaffMap = new Map();
      for (const s of staffAttToday) {
        if (!s?.checkInTime) continue;
        const key = String(s.staffEmail || s.staffId || s._id || "").trim().toLowerCase();
        if (!checkedInStaffMap.has(key)) {
          checkedInStaffMap.set(key, s);
        }
      }
      const checkedInStaffToday = Array.from(checkedInStaffMap.values());

      const todayPresentCount =
        checkedInTeachersToday.length + checkedInStaffToday.length;
      let todayLateCount = 0;
      checkedInTeachersToday.forEach((t) => {
        const shiftVals = t.shifts
          ? Object.values(t.shifts).filter((s) => Boolean(s?.checkInTime))
          : [];
        const isLate =
          shiftVals.length > 0
            ? shiftVals.some((s) => s.checkInStatus === "Late")
            : t.checkInStatus === "Late";
        if (isLate) todayLateCount++;
      });
      checkedInStaffToday.forEach((s) => {
        if (s.checkInStatus === "Late") todayLateCount++;
      });

      // Compute expected working faculty today (excluding institutional off-day & Friday weekly off)
      let expectedFacultyToday = 0;
      if (!todayInstOffDay) {
        const isFri = getDayOfWeekFromDateStr(todayStr) === 5;
        for (const cat of unifiedTeacherEmails.values()) {
          if (!isWeeklyOffDay(cat, todayStr)) expectedFacultyToday++;
        }
        if (!isFri) expectedFacultyToday += staffCount;
      }

      const todayAbsentCount = todayInstOffDay
        ? 0
        : Math.max(0, expectedFacultyToday - todayPresentCount);
      const denominator = expectedFacultyToday > 0 ? expectedFacultyToday : totalStaffFaculty;
      const attendancePercentage =
        denominator > 0
          ? Math.min(100, Math.round((todayPresentCount / denominator) * 100))
          : 0;

      // Finance calculations
      const todayIncome = todayIncomesAgg[0]?.total || 0;
      const todayExpense = todayExpensesAgg[0]?.total || 0;
      const todayNet = todayIncome - todayExpense;

      const monthIncome = monthIncomesAgg[0]?.total || 0;
      const monthExpense = monthExpensesAgg[0]?.total || 0;
      const monthNet = monthIncome - monthExpense;

      const monthsSet = new Set();
      last6MonthsIncome.forEach((item) => item._id && monthsSet.add(item._id));
      last6MonthsExpense.forEach((item) => item._id && monthsSet.add(item._id));

      const sortedMonths = Array.from(monthsSet).sort().slice(-6);
      const monthlyComparison = sortedMonths.map((m) => {
        const incObj = last6MonthsIncome.find((i) => i._id === m);
        const expObj = last6MonthsExpense.find((e) => e._id === m);
        const inc = incObj?.total || 0;
        const exp = expObj?.total || 0;
        const [y, mm] = String(m).split("-");
        const label = `${BENGALI_MONTHS[mm] || mm} ${toBengaliDigits((y || "").slice(2))}`;

        return {
          monthKey: m,
          monthLabel: label,
          income: inc,
          expense: exp,
          net: inc - exp,
        };
      });

      // Merged recent transactions
      const mergedTransactions = [
        ...recentIncomes.map((inc) => ({
          id: inc.receiptNo || String(inc._id),
          type: "income",
          title: inc.payerName || inc.studentName || "সাধারণ আয়",
          category: inc.fundNameBn || inc.fundName || "জেনারেল ফান্ড",
          amount: inc.totalIncome || 0,
          date: inc.date || todayStr,
          createdAt: inc.createdAt || inc.date,
          description: inc.description || "",
        })),
        ...recentExpenses.map((exp) => ({
          id: exp.voucherNo || String(exp._id),
          type: "expense",
          title: exp.receiverName || "প্রতিষ্ঠান ব্যয়",
          category: exp.fundNameBn || exp.fundName || "জেনারেল ফান্ড",
          amount: exp.totalExpense || 0,
          date: exp.date || todayStr,
          createdAt: exp.createdAt || exp.date,
          description: exp.description || "",
        })),
      ]
        .sort(
          (a, b) =>
            new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date)
        )
        .slice(0, 7);

      // Monthly Fee & Due Survey (Paid vs Unpaid overall & per course for current month)
      const normalizeSid = (val) =>
        bnToEnDigits(String(val || "").trim()).replace(/^0+/, "") ||
        bnToEnDigits(String(val || "").trim());

      const paidStudentIdSet = new Set();
      for (const tx of currentMonthStudentIncomes || []) {
        let sid = String(tx.studentId || tx.admissionNo || "").trim();
        if (!sid && tx.payerName && tx.payerName.includes(" / ")) {
          sid = String(tx.payerName.split(" / ").pop() || "").trim();
        }
        if (!sid) continue;
        const hasMonthlyOrTuition =
          (Array.isArray(tx.paidMonths) &&
            tx.paidMonths.includes(currentMonthKey)) ||
          (Array.isArray(tx.items) &&
            tx.items.some((it) =>
              /টিউশন|বেতন|মাসিক|অগ্রিম|tuition|monthly|fee/i.test(
                String(it?.head || ""),
              ),
            )) ||
          Number(tx.totalIncome || 0) > 0;
        if (hasMonthlyOrTuition) {
          paidStudentIdSet.add(normalizeSid(sid));
        }
      }

      const courseSurveyMap = {};
      let surveyPaidCount = 0;
      let surveyUnpaidCount = 0;
      let surveyEstimatedDueAmount = 0;

      for (const stu of activeStudentsForSurvey || []) {
        const prof = extractStudentProfile(stu);
        const courseName =
          (Array.isArray(prof.interestedDepartments) &&
            prof.interestedDepartments[0]) ||
          prof.department ||
          "আফটার স্কুল মাকতাব";
        const sidNorm = normalizeSid(prof.studentId || prof.admissionNo);
        const admNorm = normalizeSid(prof.admissionNo || prof.studentId);
        const isPaid =
          (sidNorm && paidStudentIdSet.has(sidNorm)) ||
          (admNorm && paidStudentIdSet.has(admNorm));

        if (!courseSurveyMap[courseName]) {
          courseSurveyMap[courseName] = {
            courseName,
            total: 0,
            paidCount: 0,
            unpaidCount: 0,
          };
        }
        courseSurveyMap[courseName].total += 1;
        if (isPaid) {
          courseSurveyMap[courseName].paidCount += 1;
          surveyPaidCount += 1;
        } else {
          courseSurveyMap[courseName].unpaidCount += 1;
          surveyUnpaidCount += 1;
          surveyEstimatedDueAmount += Number(prof.officeMonthlyFee || 0);
        }
      }

      const orderedSurveyCourses = [];
      const seenCourses = new Set();
      for (const c of MAKTAB_COURSE_ORDER) {
        if (courseSurveyMap[c]) {
          const entry = courseSurveyMap[c];
          orderedSurveyCourses.push({
            ...entry,
            paidPercentage:
              entry.total > 0
                ? Math.round((entry.paidCount / entry.total) * 100)
                : 0,
          });
          seenCourses.add(c);
        }
      }
      for (const [c, entry] of Object.entries(courseSurveyMap)) {
        if (!seenCourses.has(c)) {
          orderedSurveyCourses.push({
            ...entry,
            paidPercentage:
              entry.total > 0
                ? Math.round((entry.paidCount / entry.total) * 100)
                : 0,
          });
        }
      }

      const surveyTotalStudents = surveyPaidCount + surveyUnpaidCount;
      const monthlyFeeSurvey = {
        monthKey: currentMonthKey,
        monthLabel: currentMonthLabel,
        totalStudents: surveyTotalStudents,
        paidCount: surveyPaidCount,
        unpaidCount: surveyUnpaidCount,
        collectionRate:
          surveyTotalStudents > 0
            ? Math.round((surveyPaidCount / surveyTotalStudents) * 100)
            : 0,
        estimatedDueAmount: Math.round(surveyEstimatedDueAmount),
        courseBreakdown: orderedSurveyCourses,
      };

      res.status(200).json({
        success: true,
        data: {
          meta: {
            todayStr,
            currentMonthKey,
            currentMonthLabel,
            academicYear: institutionConfig.academics.currentSessionBn,
          },
          students: {
            totalActiveApproved: activeApprovedCount,
            pendingTotal: pendingStudentsCount + pendingAdmissionsCount,
            pendingStudents: pendingStudentsCount,
            pendingAdmissions: pendingAdmissionsCount,
            classDistribution,
          },
          staffFaculty: {
            totalTeachers: teachersCount,
            totalStaff: staffCount,
            total: totalStaffFaculty,
            attendance: {
              date: todayStr,
              present: todayPresentCount,
              late: todayLateCount,
              absent: todayAbsentCount,
              ratio: `${todayPresentCount}/${totalStaffFaculty}`,
              percentage: attendancePercentage,
            },
            todayRecords:
              checkedInTeachersToday.length > 0
                ? checkedInTeachersToday.slice(0, 15)
                : recentAttendanceList.slice(0, 15),
            isUsingRecentAttendanceFallback:
              checkedInTeachersToday.length === 0 && recentAttendanceList.length > 0,
          },
          finance: {
            today: {
              income: todayIncome,
              expense: todayExpense,
              net: todayNet,
            },
            month: {
              monthLabel: currentMonthLabel,
              income: monthIncome,
              expense: monthExpense,
              net: monthNet,
            },
            monthlyComparison,
            monthlyFeeSurvey,
            recentTransactions: mergedTransactions,
            duesTotal: surveyEstimatedDueAmount,
          },
          academics: {
            activeExam:
              examsList[0]?.name || institutionConfig.academics.defaultExamNameBn,
            examsCount: examsList.length,
            totalMarksPublished: totalMarksCount,
            upcomingRoutineStatus: "রুটিন ও আসন বিন্যাস সক্রিয়",
          },
          notices: noticesList,
        },
      });
    } catch (error) {
      console.error("Express Admin Dashboard Summary Error:", error);
      res.status(500).json({
        success: false,
        message: "ড্যাশবোর্ড সামারি প্রস্তুত করতে সার্ভারে সমস্যা হয়েছে।",
        error: error.message,
      });
    }
  });

  return router;
}

module.exports = adminDashboardRoutes;
