/**
 * Tonalis Press — Admin Productivity, Quality & Workflow UI Suite
 * Barrel export for accessible MD3 modals, notifications, checklists, diffing, auditing & batch actions.
 */

export {
  ConfirmDialog,
  type ConfirmDialogOptions,
  type ConfirmDialogProps,
  type ConfirmDialogTone,
} from "./ConfirmDialog";

export {
  AdminSnackbarHost,
  useSnackbarQueue,
  type AdminSnackbarAction,
  type AdminSnackbarHostProps,
  type AdminSnackbarMessage,
  type AdminSnackbarTone,
  type EnqueueSnackbarInput,
  type UseSnackbarQueueReturn,
} from "./SnackbarQueue";

export {
  OnboardingChecklistCard,
  type OnboardingAdminTab,
  type OnboardingChecklistCardProps,
} from "./OnboardingChecklistCard";

export {
  RevisionDiffModal,
  computeRevisionDiff,
  type RevisionBlockDiffEntry,
  type RevisionBlockDiffKind,
  type RevisionDiffModalProps,
  type RevisionDiffSummary,
} from "./RevisionDiffModal";

export {
  SiteLaunchAuditDrawer,
  extractInternalLinksFromBlock,
  extractInternalLinksFromBlocks,
  findPageImpactReferences,
  getPagePublicPath,
  normalizeInternalPath,
  runSiteLaunchAudit,
  type LaunchAuditAction,
  type LaunchAuditAdminTab,
  type LaunchAuditFinding,
  type LaunchAuditSeverity,
  type SiteLaunchAuditDrawerProps,
  type SiteLaunchAuditReport,
} from "./SiteLaunchAuditDrawer";

export {
  PagesBatchBar,
  type PagesBatchBarProps,
} from "./PagesBatchBar";
