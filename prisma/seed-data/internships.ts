/**
 * DEMO SEED DATA — invented records for the demo user (prisma/seed.ts).
 * Dates are written relative to SEED_ANCHOR_DATE and shifted to "today"
 * when the seed runs, so the demo always looks current.
 * Company names are fictional on purpose.
 */
import type { Application, PrepItem } from "@/features/internships/types";

export const sampleApplications: Omit<Application, "url" | "notes" | "rounds">[] = [
  { id: "a1", company: "Lumen Robotics", role: "Software Engineering Intern", location: "Remote", stage: "Wishlist", updatedAt: "2026-11-19", nextStep: "Applications open Dec 1" },
  { id: "a2", company: "Orbit Analytics", role: "Data Engineering Intern", location: "Bengaluru", stage: "Wishlist", updatedAt: "2026-11-17" },
  { id: "a3", company: "Northwind Labs", role: "Frontend Intern", location: "Remote", stage: "Applied", updatedAt: "2026-11-18" },
  { id: "a4", company: "Byteforge", role: "Backend Intern", location: "Hyderabad", stage: "Applied", updatedAt: "2026-11-15" },
  { id: "a5", company: "Helix Health", role: "Full-stack Intern", location: "Pune", stage: "Applied", updatedAt: "2026-11-12" },
  { id: "a6", company: "Stellar Fintech", role: "SDE Intern", location: "Mumbai", stage: "Assessment", updatedAt: "2026-11-20", nextStep: "Online assessment due Nov 24" },
  { id: "a7", company: "Acme Cloud", role: "Platform Intern", location: "Remote", stage: "Interview", updatedAt: "2026-11-19", nextStep: "Technical round Nov 26" },
  { id: "a8", company: "Quantum Retail", role: "SDE Intern", location: "Bengaluru", stage: "Interview", updatedAt: "2026-11-16", nextStep: "Awaiting HR round schedule" },
  { id: "a9", company: "Pixel Studio", role: "Web Developer Intern", location: "Remote", stage: "Offer", updatedAt: "2026-11-14", nextStep: "Reply by Nov 28" },
  { id: "a10", company: "Cobalt Systems", role: "SDE Intern", location: "Chennai", stage: "Rejected", updatedAt: "2026-11-10" },
  { id: "a11", company: "Vertex Mobility", role: "Android Intern", location: "Gurugram", stage: "Rejected", updatedAt: "2026-11-06" },
];

export const samplePrepItems: PrepItem[] = [
  { id: "r1", title: "One-page resume with metrics", area: "Resume & profile", done: true },
  { id: "r2", title: "GitHub profile README", area: "Resume & profile", done: true },
  { id: "r3", title: "LinkedIn headline and projects", area: "Resume & profile", done: false },
  { id: "q1", title: "Arrays, hashing, two pointers", area: "DSA", done: true },
  { id: "q2", title: "Trees and graphs", area: "DSA", done: true },
  { id: "q3", title: "Dynamic programming patterns", area: "DSA", done: false },
  { id: "q4", title: "Timed mock assessment", area: "DSA", done: false },
  { id: "c1", title: "OOP principles", area: "Core CS", done: true },
  { id: "c2", title: "DBMS: indexing and transactions", area: "Core CS", done: false },
  { id: "c3", title: "OS: processes, threads, scheduling", area: "Core CS", done: false },
  { id: "c4", title: "Networking basics: HTTP, DNS, TCP", area: "Core CS", done: false },
  { id: "b1", title: "\"Tell me about yourself\" pitch", area: "Behavioural", done: true },
  { id: "b2", title: "Three STAR stories", area: "Behavioural", done: false },
];
