/**
 * Shared Core — النواة المشتركة بين منتجي Program 1.
 * ---------------------------------------------------
 * نقطة الدخول الوحيدة والموثقة لكل ما هو مشترك بين
 * «Al-Amri Orders» و«Smart Merchant Assistant».
 *
 * قاعدة صارمة: أي منطق مشترك يعيش هنا فقط ولا يُكرَّر داخل أي منتج،
 * وأي تواصل بين المنتجين يمر عبر عقود `@/core/contracts` الموثقة.
 *
 *   import { useAuth, PAGES, productsRepo, requirePermission } from "@/core";
 */

// Authentication + RBAC
export * from "./auth";
// Registry (products, modules, pages, permissions, docs)
export * from "./registry";
// Data Access Layer
export * from "./data";
// Security, Audit, Errors
export * from "./security";
// Theme + Utilities
export * from "./ui";
// API Contracts بين المنتجين
export * as contracts from "./contracts";
