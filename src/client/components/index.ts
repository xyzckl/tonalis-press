/**
 * Tonalis Press — Interactive MD3 UI Component Controllers Entrypoint
 * Mounts every client-side component controller cleanly and returns a single composite cleanup function.
 */
import { mountPopovers, mountTooltips } from "./overlays";
import { mountContextMenus, mountDropdownMenus } from "./menus";
import { mountDialogs } from "./dialogs";
import { mountSnackbars } from "./snackbar";
import { mountFilterChipGroups, mountPagination, mountTabs } from "./navigation";
import { mountFormControls } from "./forms";
import { mountSortableTables } from "./data-table";
import { mountInteractiveCharts } from "./charts";
import { mountUploadDropzones } from "./upload-demo";
import { mountGroupedFaq, mountMuseumExplorer, mountPricingToggles } from "./blocks-runtime";
import { mountMuseumLiveToolbar } from "./museum-toolbar";

export { mountTooltips, mountPopovers } from "./overlays";
export { mountDropdownMenus, mountContextMenus } from "./menus";
export { mountDialogs, type DialogOutcome } from "./dialogs";
export {
  mountSnackbars,
  enqueueSnackbar,
  dismissActiveSnackbar,
  clearSnackbarQueue,
  type SnackbarOptions,
  type SnackbarTone,
} from "./snackbar";
export { mountTabs, mountPagination, mountFilterChipGroups } from "./navigation";
export {
  mountFormControls,
  mountMultiSelects,
  mountFieldValidation,
  mountCheckboxGroups,
  mountRadioGroups,
  mountDatePickers,
} from "./forms";
export { mountSortableTables } from "./data-table";
export { mountInteractiveCharts } from "./charts";
export { mountUploadDropzones } from "./upload-demo";
export { mountPricingToggles, mountGroupedFaq, mountMuseumExplorer } from "./blocks-runtime";
export { mountMuseumLiveToolbar } from "./museum-toolbar";

export function mountAllUiComponents(root: ParentNode = document): () => void {
  const cleanups: Array<() => void> = [
    mountTooltips(root),
    mountPopovers(root),
    mountDropdownMenus(root),
    mountContextMenus(root),
    mountDialogs(root),
    mountSnackbars(root),
    mountTabs(root),
    mountPagination(root),
    mountFilterChipGroups(root),
    mountFormControls(root),
    mountSortableTables(root),
    mountInteractiveCharts(root),
    mountUploadDropzones(root),
    mountPricingToggles(root),
    mountGroupedFaq(root),
    mountMuseumExplorer(root),
  ];

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}
