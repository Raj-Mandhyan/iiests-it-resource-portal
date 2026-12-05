import { PrismaClient, ResourceType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PLACEHOLDER_DRIVE_URL =
  'https://drive.google.com/file/d/1example-placeholder-drive-id/view?usp=sharing';

interface SeedResource {
  title: string;
  description: string;
  type: ResourceType;
}

interface SeedSubject {
  name: string;
  code: string;
  resources: SeedResource[];
}

interface SeedTerm {
  semester: number;
  subjects: SeedSubject[];
}

const academicData: SeedTerm[] = [
  // Semester 1
  {
    semester: 1,
    subjects: [
      {
        name: 'Engineering Mathematics I',
        code: 'MA8151',
        resources: [
          { title: 'MA8151 Course Syllabus', description: 'Official syllabus copy for Engineering Mathematics I.', type: ResourceType.SYLLABUS },
          { title: 'Unit 1: Differential Calculus Notes', description: 'Detailed class notes on limits, continuity and derivatives.', type: ResourceType.NOTES },
          { title: 'Model Question Paper 2025', description: 'End-semester model examination question paper.', type: ResourceType.QUESTION_PAPER },
        ],
      },
      {
        name: 'Engineering Physics',
        code: 'PH8151',
        resources: [
          { title: 'PH8151 Course Syllabus', description: 'Official syllabus copy for Engineering Physics.', type: ResourceType.SYLLABUS },
          { title: 'Ultrasonics & Laser Notes', description: 'Lecture notes covering wave optics, ultrasonics and lasers.', type: ResourceType.NOTES },
          { title: 'Physics Laboratory Manual', description: 'Instructions and templates for physics lab experiments.', type: ResourceType.LAB },
        ],
      },
      {
        name: 'Problem Solving and Python Programming',
        code: 'GE8151',
        resources: [
          { title: 'GE8151 Python Syllabus', description: 'Syllabus for Problem Solving and Python Programming.', type: ResourceType.SYLLABUS },
          { title: 'Python Lecture Notes', description: 'Complete class notes on data structures, loops, and OOP in Python.', type: ResourceType.NOTES },
          { title: 'Python Programming Lab Manual', description: 'List of weekly programming exercises and sample code.', type: ResourceType.LAB },
          { title: 'Think Python - Reference Book', description: 'Recommended reference textbook by Allen B. Downey.', type: ResourceType.REFERENCE },
        ],
      },
    ],
  },
  // Semester 2
  {
    semester: 2,
    subjects: [
      {
        name: 'Engineering Mathematics II',
        code: 'MA8251',
        resources: [
          { title: 'MA8251 Course Syllabus', description: 'Official syllabus copy for Engineering Mathematics II.', type: ResourceType.SYLLABUS },
          { title: 'Vector Calculus Notes', description: 'Lecture notes covering vector integration and theorems.', type: ResourceType.NOTES },
        ],
      },
      {
        name: 'Programming in C',
        code: 'CS8251',
        resources: [
          { title: 'CS8251 Syllabus', description: 'Syllabus copy for Programming in C.', type: ResourceType.SYLLABUS },
          { title: 'C Programming Lab Exercises', description: 'Laboratory manual containing C programming tasks.', type: ResourceType.LAB },
          { title: 'C Programming Reference Guide', description: 'Kernighan & Ritchie - The C Programming Language reference.', type: ResourceType.REFERENCE },
        ],
      },
    ],
  },
  // Semester 3
  {
    semester: 3,
    subjects: [
      {
        name: 'Data Structures',
        code: 'CS8391',
        resources: [
          { title: 'CS8391 Data Structures Syllabus', description: 'Syllabus copy for Data Structures.', type: ResourceType.SYLLABUS },
          { title: 'Stack & Queue Notes', description: 'Lecture notes on linear data structures, stacks, queues, and linked lists.', type: ResourceType.NOTES },
          { title: 'Trees & Graphs Handout', description: 'Notes covering non-linear data structures and traversal algorithms.', type: ResourceType.NOTES },
          { title: 'Data Structures Lab Manual', description: 'Lab manual for DS experiments in C++ / Java.', type: ResourceType.LAB },
        ],
      },
      {
        name: 'Database Management Systems',
        code: 'CS8492',
        resources: [
          { title: 'CS8492 DBMS Syllabus', description: 'Syllabus copy for Database Management Systems.', type: ResourceType.SYLLABUS },
          { title: 'SQL & Relational Algebra Notes', description: 'Notes on SQL queries, normalization, and relational calculus.', type: ResourceType.NOTES },
          { title: 'DBMS Lab Manual', description: 'SQL commands sheet and lab manual for oracle/mysql tasks.', type: ResourceType.LAB },
        ],
      },
    ],
  },
  // Semester 4
  {
    semester: 4,
    subjects: [
      {
        name: 'Operating Systems',
        code: 'CS8493',
        resources: [
          { title: 'CS8493 OS Syllabus', description: 'Syllabus copy for Operating Systems.', type: ResourceType.SYLLABUS },
          { title: 'Process Management Notes', description: 'Class notes on CPU scheduling, threads, and synchronization.', type: ResourceType.NOTES },
          { title: 'Operating Systems Lab Manual', description: 'UNIX commands and shell scripting laboratory guide.', type: ResourceType.LAB },
        ],
      },
      {
        name: 'Design and Analysis of Algorithms',
        code: 'CS8451',
        resources: [
          { title: 'CS8451 Algorithms Syllabus', description: 'Syllabus copy for Design and Analysis of Algorithms.', type: ResourceType.SYLLABUS },
          { title: 'Divide and Conquer Notes', description: 'Lecture notes on binary search, merge sort, and quick sort analysis.', type: ResourceType.NOTES },
        ],
      },
    ],
  },
  // Semester 5
  {
    semester: 5,
    subjects: [
      {
        name: 'Computer Networks',
        code: 'CS8591',
        resources: [
          { title: 'CS8591 Networks Syllabus', description: 'Syllabus copy for Computer Networks.', type: ResourceType.SYLLABUS },
          { title: 'IP Routing & Subnetting Notes', description: 'Detailed guide on IPv4/IPv6 addressing and routing protocols.', type: ResourceType.NOTES },
          { title: 'Networks Simulation Lab Manual', description: 'Lab instructions for NS2/Wireshark simulation tasks.', type: ResourceType.LAB },
        ],
      },
      {
        name: 'Web Technology',
        code: 'IT8501',
        resources: [
          { title: 'IT8501 Web Tech Syllabus', description: 'Syllabus copy for Web Technology.', type: ResourceType.SYLLABUS },
          { title: 'HTML5, CSS3, & JS Notes', description: 'Lecture notes on core frontend technologies.', type: ResourceType.NOTES },
          { title: 'Web Technology Lab Manual', description: 'Guide for creating responsive pages and server applications.', type: ResourceType.LAB },
        ],
      },
    ],
  },
  // Semester 6
  {
    semester: 6,
    subjects: [
      {
        name: 'Mobile Computing',
        code: 'CS8601',
        resources: [
          { title: 'CS8601 Mobile Comp Syllabus', description: 'Syllabus copy for Mobile Computing.', type: ResourceType.SYLLABUS },
          { title: 'Wireless MAC and GSM Notes', description: 'Notes on cellular technologies and network layers.', type: ResourceType.NOTES },
        ],
      },
      {
        name: 'Compiler Design',
        code: 'CS8602',
        resources: [
          { title: 'CS8602 Compiler Syllabus', description: 'Syllabus copy for Compiler Design.', type: ResourceType.SYLLABUS },
          { title: 'Lexical Analysis Notes', description: 'Notes on lexical analysis, DFA, and syntax parse trees.', type: ResourceType.NOTES },
          { title: 'Lex & Yacc Lab Manual', description: 'Lab manual for compiler engineering experiments.', type: ResourceType.LAB },
        ],
      },
    ],
  },
  // Semester 7
  {
    semester: 7,
    subjects: [
      {
        name: 'Cryptography and Network Security',
        code: 'CS8792',
        resources: [
          { title: 'CS8792 Cryptography Syllabus', description: 'Syllabus copy for Cryptography and Network Security.', type: ResourceType.SYLLABUS },
          { title: 'Symmetric & Asymmetric Cryptography Notes', description: 'Lecture notes on DES, AES, RSA and Diffie-Hellman algorithms.', type: ResourceType.NOTES },
        ],
      },
      {
        name: 'Cloud Computing',
        code: 'CS8791',
        resources: [
          { title: 'CS8791 Cloud Syllabus', description: 'Syllabus copy for Cloud Computing.', type: ResourceType.SYLLABUS },
          { title: 'Virtualization & Cloud Services Notes', description: 'Notes on AWS, virtualization and cloud storage patterns.', type: ResourceType.NOTES },
        ],
      },
    ],
  },
  // Semester 8
  {
    semester: 8,
    subjects: [
      {
        name: 'Service Oriented Architecture',
        code: 'IT8801',
        resources: [
          { title: 'IT8801 SOA Syllabus', description: 'Syllabus copy for Service Oriented Architecture.', type: ResourceType.SYLLABUS },
          { title: 'XML and SOAP Web Services Notes', description: 'Detailed class notes on XML schema, WSDL, and SOAP protocol.', type: ResourceType.NOTES },
        ],
      },
    ],
  },
];

async function main() {
  const gsuiteEmail = process.env.ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!gsuiteEmail || !password) {
    console.error('CRITICAL: ADMIN_EMAIL and ADMIN_PASSWORD environment variables must be set for seeding.');
    process.exit(1);
  }

  console.log('[Seed] Starting idempotent batched database seed...');

  // 1. Seed primary admin user using current `gsuiteEmail` unique column
  const existingAdmin = await prisma.user.findUnique({
    where: { gsuiteEmail },
    select: { id: true },
  });

  if (!existingAdmin) {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    await prisma.user.create({
      data: {
        name: 'System Administrator',
        gsuiteEmail,
        passwordHash,
        role: 'ADMIN',
      },
    });
    console.log('[Seed] Created primary administrator account.');
  } else {
    console.log('[Seed] Primary administrator account already exists. Skipping.');
  }

  // 2. Flatten subjects list & batch-insert missing subjects inside a single transaction
  const desiredSubjects = academicData.flatMap((term) =>
    term.subjects.map((sub) => ({
      name: sub.name,
      code: sub.code,
      semester: term.semester,
      resources: sub.resources,
    }))
  );

  await prisma.$transaction(
    async (tx) => {
      // Load all existing subjects in 1 query
      const existingSubjects = await tx.subject.findMany({
        select: { id: true, code: true, name: true, semester: true },
      });

      const existingByCode = new Map(
        existingSubjects.filter((s) => s.code).map((s) => [s.code as string, s])
      );

      // Batch-create only missing subjects (no unique constraint on code, so filter explicitly)
      const subjectsToCreate = desiredSubjects
        .filter((s) => !existingByCode.has(s.code))
        .map((s) => ({
          name: s.name,
          code: s.code,
          semester: s.semester,
        }));

      if (subjectsToCreate.length > 0) {
        await tx.subject.createMany({ data: subjectsToCreate });
        console.log(`[Seed] Created ${subjectsToCreate.length} new subjects in 1 batch.`);
      } else {
        console.log('[Seed] All subjects already exist. Skipping subject insert.');
      }

      // Reload subject ID map (1 query)
      const allSubjects = await tx.subject.findMany({
        select: { id: true, code: true },
      });
      const subjectIdByCode = new Map(
        allSubjects.filter((s) => s.code).map((s) => [s.code as string, s.id])
      );

      // Load existing (subjectId, title) pairs in 1 query for idempotent deduplication
      const existingResources = await tx.resource.findMany({
        select: { subjectId: true, title: true },
      });
      const existingResourceKeys = new Set(
        existingResources.map((r) => `${r.subjectId}::${r.title}`)
      );

      const resourcesToCreate: {
        title: string;
        description: string;
        type: ResourceType;
        fileUrl: string;
        subjectId: string;
      }[] = [];

      for (const sub of desiredSubjects) {
        const subjectId = subjectIdByCode.get(sub.code);
        if (!subjectId) continue;

        for (const res of sub.resources) {
          const dedupeKey = `${subjectId}::${res.title}`;
          if (!existingResourceKeys.has(dedupeKey)) {
            resourcesToCreate.push({
              title: res.title,
              description: res.description,
              type: res.type,
              fileUrl: PLACEHOLDER_DRIVE_URL,
              subjectId,
            });
            existingResourceKeys.add(dedupeKey);
          }
        }
      }

      if (resourcesToCreate.length > 0) {
        await tx.resource.createMany({ data: resourcesToCreate });
        console.log(`[Seed] Created ${resourcesToCreate.length} new resources in 1 batch.`);
      } else {
        console.log('[Seed] All seed resources already exist. Skipping resource insert.');
      }
    },
    { maxWait: 10000, timeout: 20000 }
  );

  console.log('[Seed] Completed successfully.');
}

main()
  .catch((e) => {
    console.error('[Seed] Error during database seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
