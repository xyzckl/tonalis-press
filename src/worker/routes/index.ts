/**
 * Tonalis Press — Modular Worker Admin Routes Barrel
 * Mount inside `src/worker/index.ts` right after `/api/admin/*` auth & CSRF middleware.
 */
import type { Hono } from "hono";
import {
  registerBackupAdminRoutes,
  type BackupRoutesDeps,
} from "./backup-routes";
import {
  handleHardenedMediaUpload,
  registerHardenedMediaRoutes,
  type HardenedMediaRoutesDeps,
  type MediaAssetWithIntegrity,
} from "./media-routes";
import {
  registerSecurityAdminRoutes,
  type SecurityRouteEnv,
  type SecurityRoutesDeps,
} from "./security-routes";

export {
  registerSecurityAdminRoutes,
  type SecurityRouteEnv,
  type SecurityRoutesDeps,
} from "./security-routes";

export {
  registerBackupAdminRoutes,
  type BackupRoutesDeps,
} from "./backup-routes";

export {
  handleHardenedMediaUpload,
  registerHardenedMediaRoutes,
  type HardenedMediaRoutesDeps,
  type MediaAssetWithIntegrity,
} from "./media-routes";

export interface EnterpriseAdminRoutesDeps<TEnv extends SecurityRouteEnv = SecurityRouteEnv>
  extends SecurityRoutesDeps<TEnv>,
    BackupRoutesDeps<TEnv>,
    HardenedMediaRoutesDeps<TEnv> {}

/**
 * Convenience mount helper that registers all security, safe backup, and hardened media
 * admin routes onto a Hono app in a single call.
 */
export function registerAllEnterpriseSecurityRoutes<TEnv extends SecurityRouteEnv>(
  app: Hono<{ Bindings: TEnv }>,
  deps?: EnterpriseAdminRoutesDeps<TEnv>,
): void {
  registerSecurityAdminRoutes(app, deps);
  registerBackupAdminRoutes(app, deps);
  registerHardenedMediaRoutes(app, deps);
}
