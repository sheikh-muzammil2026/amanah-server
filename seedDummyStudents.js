const path = require("node:path");
const dns = require("node:dns");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const { MongoClient, ServerApiVersion } = require("mongodb");
const institutionConfig = require("./config/institutionConfig");

try {
  dns.setDefaultResultOrder("ipv4first");
} catch (_) {}

const SEED_BATCH = "maktab_dummy_v1";

const YEAR_LEVELS = [
  "১ম বর্ষ",
  "২য় বর্ষ",
  "৩য় বর্ষ",
  "৪র্থ বর্ষ",
  "৫ম বর্ষ",
];

const COURSES_CONFIG = [
  {
    code: "01",
    name: "আফটার স্কুল মাকতাব",
    batchKey: "afterSchoolMaktab",
    batches: ["সকাল", "দুপুর", "বিকাল", "সন্ধ্যা", "সকাল"],
    admissionFee: "1500",
    monthlyFee: "1000",
    genderMode: "mixed",
    schoolType: "school",
  },
  {
    code: "02",
    name: "আফটার স্কুল হিফজ",
    batchKey: "afterSchoolHifz",
    batches: [
      "মর্নিং শিফট: ৩ ঘণ্টা",
      "ডে শিফট: ৩ ঘণ্টা",
      "মর্নিং শিফট: ৩ ঘণ্টা",
      "ডে শিফট: ৩ ঘণ্টা",
      "মর্নিং শিফট: ৩ ঘণ্টা",
    ],
    admissionFee: "2000",
    monthlyFee: "1500",
    genderMode: "mixed",
    schoolType: "school",
  },
  {
    code: "03",
    name: "ফরজে আইন বিভাগ",
    batchKey: "farzeAin",
    batches: ["বাদ ফজর", "বাদ মাগরিব", "বাদ ইশা", "বাদ ফজর", "বাদ মাগরিব"],
    admissionFee: "1000",
    monthlyFee: "800",
    genderMode: "mixed",
    schoolType: "adult_college",
  },
  {
    code: "04",
    name: "মাস্তুরাত বিভাগ",
    batchKey: "masturat",
    batches: ["সকাল", "দুপুর", "বিকাল", "সন্ধ্যা", "দুপুর"],
    admissionFee: "1000",
    monthlyFee: "800",
    genderMode: "female",
    schoolType: "female_mixed",
  },
  {
    code: "05",
    name: "এস.এস.সি পরীক্ষা পরবর্তী কোর্স",
    batchKey: "afterSchoolMaktab",
    batches: ["সকাল", "বিকাল", "সন্ধ্যা", "সকাল", "বিকাল"],
    admissionFee: "1200",
    monthlyFee: "900",
    genderMode: "mixed",
    schoolType: "ssc",
  },
  {
    code: "06",
    name: "এইচ.এস.সি পরীক্ষা পরবর্তী কোর্স",
    batchKey: "afterSchoolMaktab",
    batches: ["সকাল", "বিকাল", "সন্ধ্যা", "বিকাল", "সন্ধ্যা"],
    admissionFee: "1200",
    monthlyFee: "900",
    genderMode: "mixed",
    schoolType: "hsc",
  },
  {
    code: "07",
    name: "রমযান মাসের বিশেষ কোর্স",
    batchKey: "afterSchoolMaktab",
    batches: ["সকাল", "দুপুর", "বিকাল", "সকাল", "দুপুর"],
    admissionFee: "800",
    monthlyFee: "600",
    genderMode: "mixed",
    schoolType: "school",
  },
  {
    code: "08",
    name: "ভ্যাকেশন কোর্স",
    batchKey: "afterSchoolMaktab",
    batches: ["সকাল", "দুপুর", "বিকাল", "সন্ধ্যা", "বিকাল"],
    admissionFee: "1000",
    monthlyFee: "700",
    genderMode: "mixed",
    schoolType: "school",
  },
];

const MALE_NAMES = [
  { bn: "আব্দুল্লাহ আল মামুন", en: "Abdullah Al Mamun" },
  { bn: "মোঃ তানভীর আহমেদ", en: "Md. Tanvir Ahmed" },
  { bn: "মুহাম্মদ সাঈদ হাসান", en: "Muhammad Saeed Hasan" },
  { bn: "আহমাদুল্লাহ ফারুকী", en: "Ahmadullah Faruqi" },
  { bn: "মোঃ মাহফুজুর রহমান", en: "Md. Mahfuzur Rahman" },
  { bn: "সালমান শাহরিয়ার", en: "Salman Shahriar" },
  { bn: "মোঃ ইয়াসিন আরাফাত", en: "Md. Yasin Arafat" },
  { bn: "মুহাম্মদ জুবায়ের হোসেন", en: "Muhammad Zubayer Hossain" },
  { bn: "মোঃ নাঈমুল ইসলাম", en: "Md. Naimul Islam" },
  { bn: "আব্দুর রহমান সাকিব", en: "Abdur Rahman Sakib" },
  { bn: "মোঃ আরিফুল ইসলাম", en: "Md. Ariful Islam" },
  { bn: "হামজা বিন তারেক", en: "Hamza Bin Tarek" },
  { bn: "মোঃ সিয়াম মাহমুদ", en: "Md. Siam Mahmud" },
  { bn: "মুহাম্মদ আনাস বিল্লাহ", en: "Muhammad Anas Billah" },
  { bn: "মোঃ রাকিবুল হাসান", en: "Md. Rakibul Hasan" },
  { bn: "আব্দুল আজিজ নোমান", en: "Abdul Aziz Noman" },
  { bn: "মোঃ ফাহিম মুনতাসির", en: "Md. Fahim Muntasir" },
  { bn: "মুহাম্মদ ওমর ফারুক", en: "Muhammad Omar Faruk" },
  { bn: "মোঃ শাফিউল আলম", en: "Md. Shafiul Alam" },
  { bn: "তারিকুল ইসলাম রাব্বি", en: "Tarikul Islam Rabbi" },
  { bn: "মোঃ আশরাফুল হক", en: "Md. Ashraful Haque" },
  { bn: "মুহাম্মদ তালহা জুবায়ের", en: "Muhammad Talha Zubayer" },
];

const FEMALE_NAMES = [
  { bn: "ফাতিমা তুজ জোহরা", en: "Fatima Tuz Zohra" },
  { bn: "আয়েশা সিদ্দিকা", en: "Ayesha Siddika" },
  { bn: "মারিয়াম বিনতে করিম", en: "Mariam Binte Karim" },
  { bn: "খাদিজা আক্তার মিম", en: "Khadija Akter Mim" },
  { bn: "সুমাইয়া ইসলাম তাসনিম", en: "Sumaiya Islam Tasnim" },
  { bn: "জান্নাতুল ফেরদৌস", en: "Jannatul Ferdous" },
  { bn: "হাফসা বিনতে রফিক", en: "Hafsa Binte Rafiq" },
  { bn: "নুসরাত জাহান নিশাত", en: "Nusrat Jahan Nishat" },
  { bn: "উম্মে হাবিবা সাদিয়া", en: "Umme Habiba Sadia" },
  { bn: "তাসফিয়া তাবাসসুম", en: "Tasfia Tabassum" },
  { bn: "মালিহা মেহজাবিন", en: "Maliha Mehjabin" },
  { bn: "রুকাইয়া জান্নাত", en: "Rukaiya Jannat" },
  { bn: "আফিয়া আঞ্জুম", en: "Afia Anjum" },
  { bn: "সাদিয়া আফরিন", en: "Sadia Afrin" },
  { bn: "জয়নব আক্তার", en: "Zaynab Akter" },
  { bn: "তানজিলা খাতুন", en: "Tanjila Khatun" },
  { bn: "মাইশা মনসুর", en: "Maisha Monsur" },
  { bn: "আসমাউল হুসনা", en: "Asmaul Husna" },
];

const FATHER_NAMES = [
  "মোঃ রফিকুল ইসলাম",
  "মোঃ কামরুল হাসান",
  "মাওলানা আব্দুল করিম",
  "মোঃ নজরুল ইসলাম",
  "মোঃ শফিকুল আলম",
  "হাজী মোঃ আবুল কালাম",
  "মোঃ মিজানুর রহমান",
  "মোঃ সাইফুল ইসলাম",
  "মোঃ হাবিবুর রহমান",
  "মোঃ জহিরুল ইসলাম",
  "মোঃ আনোয়ার হোসেন",
  "মোঃ দেলোয়ার হোসেন",
];

const PROFESSIONS = [
  "ব্যবসা",
  "শিক্ষকতা",
  "সরকারি চাকরিজীবী",
  "বেসরকারি চাকরিজীবী",
  "কৃষি ও ব্যবসা",
  "ইমামতি",
  "ফার্মেসি ব্যবসা",
];

const LOCAL_AREAS = [
  { area: "কালীবাড়ি রোড", village: "ঈশ্বরগঞ্জ সদর", road: "কালীবাড়ি রোড" },
  { area: "ঈশ্বরগঞ্জ বাজার", village: "চরণিখলা", road: "স্টেশন রোড" },
  { area: "হাসপাতাল রোড", village: "দত্তপাড়া", road: "হাসপাতাল রোড" },
  { area: "কলেজ রোড", village: "সোহagi", road: "কলেজ রোড" },
  { area: "উপজেলা মোড়", village: "উচাখিলা", road: "ময়মনসিংহ রোড" },
  { area: "আঠারবাড়ি রোড", village: "জাটিয়া", road: "আঠারবাড়ি রোড" },
  { area: "মসজিদ মার্কেট", village: "বড়হিত", road: "মসজিদ রোড" },
  { area: "বাসস্ট্যান্ড এলাকা", village: "তারুন্দিয়া", road: "হাইওয়ে লিংক রোড" },
];

const SCHOOLS = {
  school: [
    { name: "ঈশ্বরগঞ্জ মডেল সরকারি প্রাথমিক বিদ্যালয়", cls: "৫ম শ্রেণি" },
    { name: "বিশেশ্বরী পাইলট উচ্চ বিদ্যালয়", cls: "৭ম শ্রেণি" },
    { name: "ঈশ্বরগঞ্জ গার্লস স্কুল অ্যান্ড কলেজ", cls: "৬ষ্ঠ শ্রেণি" },
    { name: "আইডিয়াল কিন্ডারগার্টেন, ঈশ্বরগঞ্জ", cls: "৩য় শ্রেণি" },
    { name: "চরণিখলা উচ্চ বিদ্যালয়", cls: "৮ম শ্রেণি" },
  ],
  ssc: [
    { name: "বিশেশ্বরী পাইলট উচ্চ বিদ্যালয়", cls: "এস.এস.সি পরীক্ষার্থী" },
    { name: "ঈশ্বরগঞ্জ গার্লস স্কুল অ্যান্ড কলেজ", cls: "এস.এস.সি পরীক্ষার্থী" },
  ],
  hsc: [
    { name: "ঈশ্বরগঞ্জ সরকারি কলেজ", cls: "এইচ.এস.সি পরীক্ষার্থী" },
    { name: "আনন্দ মোহন কলেজ, ময়মনসিংহ", cls: "অনার্স ১ম বর্ষ" },
  ],
  adult_college: [
    { name: "ঈশ্বরগঞ্জ সরকারি কলেজ", cls: "ডিগ্রি / অনার্স" },
    { name: "স্থানীয় পেশাজীবী / ব্যবসায়ী", cls: "প্রযোজ্য নয়" },
  ],
  female_mixed: [
    { name: "ঈশ্বরগঞ্জ গার্লস স্কুল অ্যান্ড কলেজ", cls: "একাদশ শ্রেণি" },
    { name: "গৃহিণী / শিক্ষার্থী", cls: "প্রযোজ্য নয়" },
  ],
};

const ACADEMIC_CONDITIONS = [
  "কায়দা প্রাথমিক পর্যায়",
  "কায়দা সম্পন্ন, আমপারা চলমান",
  "নাজেরা পাঠ্যরত, তাজভীদ অনুশীলন",
  "নাজেরা সম্পন্ন, নির্বাচিত সূরা মুখস্থ",
  "তাজভীদসহ কুরআন তিলাওয়াত ও হিফজ আগ্রহী",
];

function getDhakaNowMeta() {
  const now = new Date();
  const dhakaDateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: institutionConfig.campus?.timezone || "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const currentMonthKey = dhakaDateStr.slice(0, 7);
  const [yr, mo] = currentMonthKey.split("-");
  const firstOfMonthIso = `${yr}-${mo}-01`;
  const firstOfMonthDate = new Date(`${yr}-${mo}-01T06:00:00.000Z`);
  return {
    now,
    todayStr: dhakaDateStr,
    currentMonthKey,
    firstOfMonthIso,
    firstOfMonthDate,
  };
}

function buildDummyDataset() {
  const { now, todayStr, currentMonthKey, firstOfMonthIso, firstOfMonthDate } =
    getDhakaNowMeta();
  const sessionBn = institutionConfig.academics?.currentSessionBn || "২০২৬";
  const defaultFund =
    (institutionConfig.finance?.funds || []).find((f) => f.isDefault) ||
    institutionConfig.finance?.funds?.[0] || {
      fundKey: "general_fund",
      nameSuffix: "",
      nameBn: "জেনারেল ব্যাংক হিসাব-১৫",
      accountNumber: institutionConfig.finance?.defaultAccountNumber || "19071310000015",
    };

  const students = [];
  const admissions = [];
  const incomes = [];

  let maleIdx = 0;
  let femaleIdx = 0;
  let receiptSeq = 1;

  COURSES_CONFIG.forEach((course, cIdx) => {
    YEAR_LEVELS.forEach((yearLevel, yIdx) => {
      const seqNum = yIdx + 1; // 1..5
      const studentCode = `DMY-${course.code}0${seqNum}`;
      const formNo = `FRM-DMY-${course.code}${seqNum}`;

      const isFemale =
        course.genderMode === "female" ||
        (course.genderMode === "mixed" && (cIdx + yIdx) % 3 === 1);
      const gender = isFemale ? "মেয়ে" : "ছেলে";
      const person = isFemale
        ? FEMALE_NAMES[femaleIdx++ % FEMALE_NAMES.length]
        : MALE_NAMES[maleIdx++ % MALE_NAMES.length];

      const fatherName =
        FATHER_NAMES[(cIdx * 5 + yIdx) % FATHER_NAMES.length];
      const profession =
        PROFESSIONS[(cIdx + yIdx) % PROFESSIONS.length];
      const loc = LOCAL_AREAS[(cIdx * 2 + yIdx) % LOCAL_AREAS.length];
      const schoolPool = SCHOOLS[course.schoolType] || SCHOOLS.school;
      const schoolInfo = schoolPool[(cIdx + yIdx) % schoolPool.length];
      const batchSlot = course.batches[yIdx % course.batches.length];
      const phoneSuffix = String(100 + cIdx * 10 + seqNum).padStart(6, "0");
      const mobile = `01711-${phoneSuffix}`;
      const studentStatus = yIdx === 0 ? "নতুন" : "পুরাতন";
      const academicCondition = ACADEMIC_CONDITIONS[yIdx % ACADEMIC_CONDITIONS.length];
      const birthYear =
        course.schoolType === "hsc"
          ? 2006
          : course.schoolType === "ssc"
            ? 2009
            : course.schoolType === "adult_college" ||
                course.schoolType === "female_mixed"
              ? 2004
              : 2016 - yIdx;
      const dob = `${birthYear}-${String(((cIdx + yIdx) % 12) + 1).padStart(2, "0")}-${String(10 + yIdx * 3).padStart(2, "0")}`;
      const ageNum = Math.max(6, new Date().getFullYear() - birthYear);

      const selectedBatches = {
        afterSchoolMaktab: [],
        afterSchoolHifz: [],
        farzeAin: [],
        masturat: [],
      };
      selectedBatches[course.batchKey] = [batchSlot];

      const baseDoc = {
        isDummy: true,
        seedBatch: SEED_BATCH,
        formSchemaVersion: "darul_arqam_maktab_v1",
        studentId: studentCode,
        admissionNo: studentCode,
        formNo,
        admissionDate: firstOfMonthIso,
        sessionYear: sessionBn,
        academicYear: sessionBn,
        studentStatus,
        admissionType: studentStatus,
        status: "Approved",
        activity: "active",

        // Personal
        studentNameBangla: person.bn,
        fullName: person.bn,
        studentNameEnglish: person.en,
        dateOfBirth: dob,
        age: `${ageNum} বছর`,
        gender,
        studentImage: "",

        // Addresses (Ishwarganj, Mymensingh)
        currentAddress: {
          house: `বাড়ী নং ${10 + cIdx * 3 + seqNum}`,
          road: loc.road,
          area: loc.area,
          village: loc.area,
          thana: "ঈশ্বরগঞ্জ",
          upazila: "ঈশ্বরগঞ্জ",
          district: "ময়মনসিংহ",
        },
        permanentAddress: {
          village: loc.village,
          thana: "ঈশ্বরগঞ্জ",
          upazila: "ঈশ্বরগঞ্জ",
          district: "ময়মনসিংহ",
        },

        // School info
        currentSchool: schoolInfo.name,
        currentSchoolName: schoolInfo.name,
        currentClass: schoolInfo.cls,
        classPosition: `রোল ০${seqNum}`,

        // Classification hierarchy: শিক্ষাবর্ষ -> কোর্স -> বর্ষ -> ব্যাচ
        department: course.name,
        interestedDepartments: [course.name],
        yearLevel,
        batch: batchSlot,
        selectedBatches,

        // Guardian
        fatherNameBangla: fatherName,
        fatherProfession: profession,
        fatherMobile: mobile,
        guardianNameAbsentParents: fatherName,
        guardianRelation: "পিতা",
        guardianProfession: profession,
        guardianMobile: mobile,

        // Pledge & Office Use
        pledgeAccepted: true,
        guardianSignatureDate: firstOfMonthIso,
        officeUse: {
          admissionFee: course.admissionFee,
          monthlyFee: course.monthlyFee,
          academicCondition,
          initialArabicStatus: academicCondition,
          branchInChargeDate: firstOfMonthIso,
          directorDate: firstOfMonthIso,
        },

        createdAt: firstOfMonthDate,
        updatedAt: now,
      };

      students.push({ ...baseDoc });
      admissions.push({ ...baseDoc });

      // 60% Paid (১ম, ২য়, ৩য় বর্ষ = 3/5 per course) | 40% Due (৪র্থ, ৫ম বর্ষ = 2/5 per course)
      const isPaidThisMonth = yIdx < 3;
      if (isPaidThisMonth) {
        const monthlyAmt = Number(course.monthlyFee) || 800;
        const receiptNo = `DMY-INC-${String(receiptSeq++).padStart(3, "0")}`;
        incomes.push({
          isDummy: true,
          seedBatch: SEED_BATCH,
          receiptNo,
          accountNumber: defaultFund.accountNumber,
          fundKey: defaultFund.fundKey || "general_fund",
          fundName: institutionConfig.name?.en || "After School Maktab",
          fundNameBn: defaultFund.nameBn || "জেনারেল ব্যাংক হিসাব-১৫",
          payerType: "student",
          payerName: `${person.bn} / ${studentCode}`,
          donorName: "",
          studentId: studentCode,
          admissionNo: studentCode,
          studentName: person.bn,
          className: course.name,
          department: course.name,
          yearLevel,
          batch: batchSlot,
          discount: 0,
          lateFee: 0,
          paidMonths: [currentMonthKey],
          date: todayStr,
          month: currentMonthKey,
          items: [
            {
              head: "মাসিক বেতন",
              amount: monthlyAmt,
              accountNumber: defaultFund.accountNumber,
            },
          ],
          totalIncome: monthlyAmt,
          paymentMethod: yIdx % 2 === 0 ? "Cash" : "bKash",
          description: `চলতি মাসের বেতন (${course.name} — ${yearLevel}) [ডামি টেস্ট ডাটা]`,
          status: "approved",
          createdAt: now,
          updatedAt: now,
        });
      }
    });
  });

  return { students, admissions, incomes, currentMonthKey, todayStr };
}

async function run() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("❌ MONGODB_URI is missing in amanah-server/.env");
    process.exit(1);
  }

  const isCleanupOnly = process.argv.includes("--cleanup");

  const client = new MongoClient(uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: false,
      deprecationErrors: true,
    },
  });

  try {
    await client.connect();
    const db = client.db(institutionConfig.dbName);
    const studentsCol = db.collection("students");
    const admissionsCol = db.collection("admissions");
    const incomesCol = db.collection("finance_incomes");

    // Always clean ONLY previously inserted dummy records (never touches real data)
    const dummyFilter = { isDummy: true };
    const [delStudents, delAdmissions, delIncomes] = await Promise.all([
      studentsCol.deleteMany(dummyFilter),
      admissionsCol.deleteMany(dummyFilter),
      incomesCol.deleteMany(dummyFilter),
    ]);

    if (isCleanupOnly) {
      console.log("🧹 Dummy data cleanup complete (real records untouched):");
      console.log(`   - students deleted: ${delStudents.deletedCount}`);
      console.log(`   - admissions deleted: ${delAdmissions.deletedCount}`);
      console.log(`   - finance_incomes deleted: ${delIncomes.deletedCount}`);
      return;
    }

    const { students, admissions, incomes, currentMonthKey, todayStr } =
      buildDummyDataset();

    const [insStudents, insAdmissions, insIncomes] = await Promise.all([
      studentsCol.insertMany(students),
      admissionsCol.insertMany(admissions),
      incomesCol.insertMany(incomes),
    ]);

    const realStudentsCount = await studentsCol.countDocuments({
      isDummy: { $ne: true },
    });

    console.log("==========================================================");
    console.log("✅ Dummy Seed Completed Safely (Real records untouched!)");
    console.log(`   Database:          ${institutionConfig.dbName}`);
    console.log(`   Billing Month:     ${currentMonthKey} (Date: ${todayStr})`);
    console.log(`   Existing Real:     ${realStudentsCount} students untouched`);
    console.log(`   Inserted Students: ${insStudents.insertedCount} (8 courses × 5 year levels)`);
    console.log(`   Inserted Admissions: ${insAdmissions.insertedCount}`);
    console.log(`   Inserted Paid Fees:  ${insIncomes.insertedCount} (60% Paid | 16 Due / 40% Unpaid)`);
    console.log("----------------------------------------------------------");
    COURSES_CONFIG.forEach((c) => {
      console.log(`   • ${c.name}: 5 students (১ম–৫ম বর্ষ) — 3 Paid / 2 Due`);
    });
    console.log("----------------------------------------------------------");
    console.log("💡 To remove ONLY dummy data later, run:");
    console.log("   node seedDummyStudents.js --cleanup");
    console.log("==========================================================");
  } finally {
    await client.close();
  }
}

run().catch((err) => {
  console.error("❌ Seed script failed:", err);
  process.exit(1);
});
