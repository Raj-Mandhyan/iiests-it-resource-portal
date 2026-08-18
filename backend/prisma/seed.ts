import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const academicData = [
  // Semester 1
  {
    semester: 1,
    subjects: [
      {
        name: 'Engineering Mathematics I',
        code: 'MA8151',
        resources: [
          { title: 'MA8151 Course Syllabus', description: 'Official syllabus copy for Engineering Mathematics I.', type: 'SYLLABUS' },
          { title: 'Unit 1: Differential Calculus Notes', description: 'Detailed class notes on limits, continuity and derivatives.', type: 'NOTES' },
          { title: 'Model Question Paper 2025', description: 'End-semester model examination question paper.', type: 'QUESTION_PAPER' }
        ]
      },
      {
        name: 'Engineering Physics',
        code: 'PH8151',
        resources: [
          { title: 'PH8151 Course Syllabus', description: 'Official syllabus copy for Engineering Physics.', type: 'SYLLABUS' },
          { title: 'Ultrasonics & Laser Notes', description: 'Lecture notes covering wave optics, ultrasonics and lasers.', type: 'NOTES' },
          { title: 'Physics Laboratory Manual', description: 'Instructions and templates for physics lab experiments.', type: 'LAB' }
        ]
      },
      {
        name: 'Problem Solving and Python Programming',
        code: 'GE8151',
        resources: [
          { title: 'GE8151 Python Syllabus', description: 'Syllabus for Problem Solving and Python Programming.', type: 'SYLLABUS' },
          { title: 'Python Lecture Notes', description: 'Complete class notes on data structures, loops, and OOP in Python.', type: 'NOTES' },
          { title: 'Python Programming Lab Manual', description: 'List of weekly programming exercises and sample code.', type: 'LAB' },
          { title: 'Think Python - Reference Book', description: 'Recommended reference textbook by Allen B. Downey.', type: 'REFERENCE' }
        ]
      }
    ]
  },
  // Semester 2
  {
    semester: 2,
    subjects: [
      {
        name: 'Engineering Mathematics II',
        code: 'MA8251',
        resources: [
          { title: 'MA8251 Course Syllabus', description: 'Official syllabus copy for Engineering Mathematics II.', type: 'SYLLABUS' },
          { title: 'Vector Calculus Notes', description: 'Lecture notes covering vector integration and theorems.', type: 'NOTES' }
        ]
      },
      {
        name: 'Programming in C',
        code: 'CS8251',
        resources: [
          { title: 'CS8251 Syllabus', description: 'Syllabus copy for Programming in C.', type: 'SYLLABUS' },
          { title: 'C Programming Lab Exercises', description: 'Laboratory manual containing C programming tasks.', type: 'LAB' },
          { title: 'C Programming Reference Guide', description: 'Kernighan & Ritchie - The C Programming Language reference.', type: 'REFERENCE' }
        ]
      }
    ]
  },
  // Semester 3
  {
    semester: 3,
    subjects: [
      {
        name: 'Data Structures',
        code: 'CS8391',
        resources: [
          { title: 'CS8391 Data Structures Syllabus', description: 'Syllabus copy for Data Structures.', type: 'SYLLABUS' },
          { title: 'Stack & Queue Notes', description: 'Lecture notes on linear data structures, stacks, queues, and linked lists.', type: 'NOTES' },
          { title: 'Trees & Graphs Handout', description: 'Notes covering non-linear data structures and traversal algorithms.', type: 'NOTES' },
          { title: 'Data Structures Lab Manual', description: 'Lab manual for DS experiments in C++ / Java.', type: 'LAB' }
        ]
      },
      {
        name: 'Database Management Systems',
        code: 'CS8492',
        resources: [
          { title: 'CS8492 DBMS Syllabus', description: 'Syllabus copy for Database Management Systems.', type: 'SYLLABUS' },
          { title: 'SQL & Relational Algebra Notes', description: 'Notes on SQL queries, normalization, and relational calculus.', type: 'NOTES' },
          { title: 'DBMS Lab Manual', description: 'SQL commands sheet and lab manual for oracle/mysql tasks.', type: 'LAB' }
        ]
      }
    ]
  },
  // Semester 4
  {
    semester: 4,
    subjects: [
      {
        name: 'Operating Systems',
        code: 'CS8493',
        resources: [
          { title: 'CS8493 OS Syllabus', description: 'Syllabus copy for Operating Systems.', type: 'SYLLABUS' },
          { title: 'Process Management Notes', description: 'Class notes on CPU scheduling, threads, and synchronization.', type: 'NOTES' },
          { title: 'Operating Systems Lab Manual', description: 'UNIX commands and shell scripting laboratory guide.', type: 'LAB' }
        ]
      },
      {
        name: 'Design and Analysis of Algorithms',
        code: 'CS8451',
        resources: [
          { title: 'CS8451 Algorithms Syllabus', description: 'Syllabus copy for Design and Analysis of Algorithms.', type: 'SYLLABUS' },
          { title: 'Divide and Conquer Notes', description: 'Lecture notes on binary search, merge sort, and quick sort analysis.', type: 'NOTES' }
        ]
      }
    ]
  },
  // Semester 5
  {
    semester: 5,
    subjects: [
      {
        name: 'Computer Networks',
        code: 'CS8591',
        resources: [
          { title: 'CS8591 Networks Syllabus', description: 'Syllabus copy for Computer Networks.', type: 'SYLLABUS' },
          { title: 'IP Routing & Subnetting Notes', description: 'Detailed guide on IPv4/IPv6 addressing and routing protocols.', type: 'NOTES' },
          { title: 'Networks Simulation Lab Manual', description: 'Lab instructions for NS2/Wireshark simulation tasks.', type: 'LAB' }
        ]
      },
      {
        name: 'Web Technology',
        code: 'IT8501',
        resources: [
          { title: 'IT8501 Web Tech Syllabus', description: 'Syllabus copy for Web Technology.', type: 'SYLLABUS' },
          { title: 'HTML5, CSS3, & JS Notes', description: 'Lecture notes on core frontend technologies.', type: 'NOTES' },
          { title: 'Web Technology Lab Manual', description: 'Guide for creating responsive pages and server applications.', type: 'LAB' }
        ]
      }
    ]
  },
  // Semester 6
  {
    semester: 6,
    subjects: [
      {
        name: 'Mobile Computing',
        code: 'CS8601',
        resources: [
          { title: 'CS8601 Mobile Comp Syllabus', description: 'Syllabus copy for Mobile Computing.', type: 'SYLLABUS' },
          { title: 'Wireless MAC and GSM Notes', description: 'Notes on cellular technologies and network layers.', type: 'NOTES' }
        ]
      },
      {
        name: 'Compiler Design',
        code: 'CS8602',
        resources: [
          { title: 'CS8602 Compiler Syllabus', description: 'Syllabus copy for Compiler Design.', type: 'SYLLABUS' },
          { title: 'Lexical Analysis Notes', description: 'Notes on lexical analysis, DFA, and syntax parse trees.', type: 'NOTES' },
          { title: 'Lex & Yacc Lab Manual', description: 'Lab manual for compiler engineering experiments.', type: 'LAB' }
        ]
      }
    ]
  },
  // Semester 7
  {
    semester: 7,
    subjects: [
      {
        name: 'Cryptography and Network Security',
        code: 'CS8792',
        resources: [
          { title: 'CS8792 Cryptography Syllabus', description: 'Syllabus copy for Cryptography and Network Security.', type: 'SYLLABUS' },
          { title: 'Symmetric & Asymmetric Cryptography Notes', description: 'Lecture notes on DES, AES, RSA and Diffie-Hellman algorithms.', type: 'NOTES' }
        ]
      },
      {
        name: 'Cloud Computing',
        code: 'CS8791',
        resources: [
          { title: 'CS8791 Cloud Syllabus', description: 'Syllabus copy for Cloud Computing.', type: 'SYLLABUS' },
          { title: 'Virtualization & Cloud Services Notes', description: 'Notes on AWS, virtualization and cloud storage patterns.', type: 'NOTES' }
        ]
      }
    ]
  },
  // Semester 8
  {
    semester: 8,
    subjects: [
      {
        name: 'Service Oriented Architecture',
        code: 'IT8801',
        resources: [
          { title: 'IT8801 SOA Syllabus', description: 'Syllabus copy for Service Oriented Architecture.', type: 'SYLLABUS' },
          { title: 'XML and SOAP Web Services Notes', description: 'Detailed class notes on XML schema, WSDL, and SOAP protocol.', type: 'NOTES' }
        ]
      }
    ]
  }
];

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error('CRITICAL: ADMIN_EMAIL and ADMIN_PASSWORD environment variables must be set for seeding.');
    process.exit(1);
  }

  console.log(`Seeding database...`);

  // 1. Seed admin user
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (!existingUser) {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: 'ADMIN',
      },
    });
    console.log(`Successfully created admin user: ${email}`);
  } else {
    console.log(`Admin user with email ${email} already exists. Skipping user creation.`);
  }

  // 2. Seed B.Tech IT Academic Data
  console.log('Seeding academic subjects and resources...');

  for (const term of academicData) {
    for (const sub of term.subjects) {
      // Find or create subject
      let dbSubject = await prisma.subject.findFirst({
        where: { code: sub.code },
      });

      if (!dbSubject) {
        dbSubject = await prisma.subject.create({
          data: {
            name: sub.name,
            code: sub.code,
            semester: term.semester,
          },
        });
        console.log(`Created Subject: ${sub.name} (${sub.code})`);
      } else {
        // Update subject name/semester in case they changed
        dbSubject = await prisma.subject.update({
          where: { id: dbSubject.id },
          data: {
            name: sub.name,
            semester: term.semester,
          },
        });
        console.log(`Updated Subject: ${sub.name} (${sub.code})`);
      }

      // Seed resources for this subject
      for (const res of sub.resources) {
        // Check if resource already exists by title under this subject
        const existingResource = await prisma.resource.findFirst({
          where: {
            subjectId: dbSubject.id,
            title: res.title,
          },
        });

        if (!existingResource) {
          await prisma.resource.create({
            data: {
              title: res.title,
              description: res.description,
              type: res.type as any,
              fileUrl: 'https://drive.google.com/file/d/1example-placeholder-drive-id/view?usp=sharing', // Placeholder PDF link
              subjectId: dbSubject.id,
            },
          });
          console.log(`  Added Resource: ${res.title}`);
        }
      }
    }
  }
}

main()
  .catch((e) => {
    console.error('Error during database seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
