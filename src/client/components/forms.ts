/**
 * Tonalis Press — Interactive MD3 Form Control Runtime Suite
 * - Multi-Select with removable tag chips, keyboard filtering, and Backspace removal
 * - Live Text Field / Textarea character counter and actionable plain-Chinese validation
 * - Checkbox Group with indeterminate master sync and selected-count readout
 * - Radio Group with Arrow / Home / End keyboard navigation
 * - Accessible Date Picker with full month grid, Arrow/PageUp/PageDown navigation, and Today shortcut
 */
import { renderRuntimeIconSvg as renderIconSvg } from "../../shared/icons/runtime-icons";
import { triggerHaptic } from "../engine/haptics";
import { nextUiId } from "./utils";

/* ==================== 1. Interactive Multi-Select ==================== */

export function mountMultiSelects(root: ParentNode = document): () => void {
  const hosts = Array.from(root.querySelectorAll<HTMLElement>("[data-multi-select]"));
  if (hosts.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const host of hosts) {
    const chipsBox = host.querySelector<HTMLElement>("[data-ms-chips]");
    const input = host.querySelector<HTMLInputElement>("[data-ms-input]");
    const listbox = host.querySelector<HTMLElement>("[data-ms-listbox]");
    const options = Array.from(host.querySelectorAll<HTMLElement>("[data-ms-option]"));
    const countEl = host.querySelector<HTMLElement>("[data-ms-count]");
    const emptyEl = host.querySelector<HTMLElement>("[data-ms-empty]");
    const hiddenInput = host.querySelector<HTMLInputElement>('input[type="hidden"][data-ms-value]');

    if (!chipsBox || !listbox || options.length === 0) continue;

    if (!listbox.id) listbox.id = nextUiId("tp-ms-list");
    listbox.setAttribute("role", "listbox");
    listbox.setAttribute("aria-multiselectable", "true");
    if (input) {
      input.setAttribute("role", "combobox");
      input.setAttribute("aria-controls", listbox.id);
      input.setAttribute("aria-expanded", "false");
      input.setAttribute("aria-autocomplete", "list");
    }

    const optionMap = new Map<string, { value: string; label: string; el: HTMLElement }>();
    const selected: string[] = [];

    options.forEach((opt, idx) => {
      if (!opt.id) opt.id = nextUiId(`tp-ms-opt-${idx}`);
      opt.setAttribute("role", "option");
      const value = opt.dataset.value ?? opt.dataset.msOption ?? opt.textContent?.trim() ?? `opt-${idx}`;
      const label = opt.dataset.label ?? opt.textContent?.trim() ?? value;
      optionMap.set(value, { value, label, el: opt });
      if (opt.getAttribute("aria-selected") === "true" || opt.dataset.selected === "true") {
        if (!selected.includes(value)) selected.push(value);
      }
    });

    let open = false;
    let highlightedIdx = -1;

    const getVisibleOptions = (): HTMLElement[] =>
      options.filter((opt) => !opt.hidden && opt.getAttribute("aria-disabled") !== "true");

    const setOpen = (next: boolean) => {
      if (next === open) return;
      open = next;
      listbox.hidden = !open;
      listbox.dataset.open = String(open);
      input?.setAttribute("aria-expanded", String(open));
      if (!open) {
        highlightedIdx = -1;
        options.forEach((opt) => {
          opt.dataset.highlighted = "false";
        });
        input?.removeAttribute("aria-activedescendant");
      }
    };

    const setHighlight = (index: number) => {
      const visible = getVisibleOptions();
      if (visible.length === 0) {
        highlightedIdx = -1;
        input?.removeAttribute("aria-activedescendant");
        return;
      }
      const safe = ((index % visible.length) + visible.length) % visible.length;
      highlightedIdx = safe;
      const activeOpt = visible[safe];
      options.forEach((opt) => {
        opt.dataset.highlighted = String(opt === activeOpt);
      });
      if (activeOpt) {
        input?.setAttribute("aria-activedescendant", activeOpt.id);
        activeOpt.scrollIntoView({ block: "nearest" });
      }
    };

    const filterOptions = () => {
      const query = (input?.value || "").trim().toLowerCase();
      let shown = 0;
      for (const opt of options) {
        const text = `${opt.dataset.label || ""} ${opt.textContent || ""} ${opt.dataset.value || ""}`.toLowerCase();
        const match = !query || text.includes(query);
        opt.hidden = !match;
        if (match) shown += 1;
      }
      if (emptyEl) {
        emptyEl.hidden = shown > 0;
      }
      if (open) {
        setHighlight(shown > 0 ? 0 : -1);
      }
    };

    const renderSelected = (notify: boolean) => {
      chipsBox.replaceChildren();
      for (const val of selected) {
        const meta = optionMap.get(val);
        if (!meta) continue;
        const pill = document.createElement("span");
        pill.className = "tp-ms-chip";
        pill.dataset.chipValue = val;

        const labelSpan = document.createElement("span");
        labelSpan.textContent = meta.label;

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "tp-ms-chip-remove";
        removeBtn.setAttribute("aria-label", `移除 ${meta.label}`);
        removeBtn.dataset.msRemove = val;
        removeBtn.innerHTML = renderIconSvg("close", 12);

        pill.appendChild(labelSpan);
        pill.appendChild(removeBtn);
        chipsBox.appendChild(pill);
      }

      for (const [val, meta] of optionMap.entries()) {
        const isSel = selected.includes(val);
        meta.el.setAttribute("aria-selected", String(isSel));
        meta.el.dataset.selected = String(isSel);
      }

      if (hiddenInput) {
        hiddenInput.value = selected.join(",");
      }
      host.dataset.selectedValues = selected.join(",");

      if (countEl) {
        countEl.textContent =
          selected.length > 0 ? `已选 ${selected.length} 项` : "未选择任何选项";
      }

      if (notify) {
        host.dispatchEvent(
          new CustomEvent("tp:multiselect-change", {
            bubbles: true,
            detail: { values: [...selected] },
          }),
        );
      }
    };

    const toggleValue = (val: string) => {
      const idx = selected.indexOf(val);
      if (idx >= 0) {
        selected.splice(idx, 1);
      } else if (optionMap.has(val)) {
        selected.push(val);
      }
      triggerHaptic("tap");
      renderSelected(true);
    };

    const onChipsClick = (ev: MouseEvent) => {
      const removeBtn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-ms-remove]");
      if (removeBtn && chipsBox.contains(removeBtn)) {
        ev.stopPropagation();
        const val = removeBtn.dataset.msRemove;
        if (val) {
          toggleValue(val);
          input?.focus();
        }
      }
    };

    const onListboxClick = (ev: MouseEvent) => {
      const opt = (ev.target as HTMLElement | null)?.closest<HTMLElement>("[data-ms-option]");
      if (!opt || !listbox.contains(opt)) return;
      if (opt.getAttribute("aria-disabled") === "true") return;
      const val = opt.dataset.value ?? opt.dataset.msOption ?? opt.textContent?.trim() ?? "";
      if (val) {
        toggleValue(val);
        if (input) {
          input.value = "";
          filterOptions();
          input.focus();
        }
      }
    };

    const onInputFocus = () => {
      setOpen(true);
      filterOptions();
    };

    const onInputChange = () => {
      setOpen(true);
      filterOptions();
    };

    const onInputKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        if (!open) setOpen(true);
        setHighlight(highlightedIdx < 0 ? 0 : highlightedIdx + 1);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        if (!open) setOpen(true);
        const visible = getVisibleOptions();
        setHighlight(highlightedIdx < 0 ? visible.length - 1 : highlightedIdx - 1);
      } else if (ev.key === "Enter") {
        if (!open) return;
        const visible = getVisibleOptions();
        const activeOpt = highlightedIdx >= 0 ? visible[highlightedIdx] : visible[0];
        if (activeOpt) {
          ev.preventDefault();
          const val = activeOpt.dataset.value ?? activeOpt.dataset.msOption ?? activeOpt.textContent?.trim() ?? "";
          if (val) {
            toggleValue(val);
            if (input) {
              input.value = "";
              filterOptions();
            }
          }
        }
      } else if (ev.key === "Backspace" && input && input.value === "" && selected.length > 0) {
        const last = selected[selected.length - 1];
        if (last) toggleValue(last);
      } else if (ev.key === "Escape") {
        if (open) {
          ev.preventDefault();
          setOpen(false);
        }
      }
    };

    const onDocPointerDown = (ev: PointerEvent) => {
      const target = ev.target as Node | null;
      if (!target || host.contains(target)) return;
      setOpen(false);
    };

    listbox.hidden = true;
    listbox.dataset.open = "false";
    renderSelected(false);
    filterOptions();

    chipsBox.addEventListener("click", onChipsClick);
    listbox.addEventListener("click", onListboxClick);
    input?.addEventListener("focus", onInputFocus);
    input?.addEventListener("input", onInputChange);
    input?.addEventListener("keydown", onInputKeyDown);
    document.addEventListener("pointerdown", onDocPointerDown);

    cleanups.push(() => {
      chipsBox.removeEventListener("click", onChipsClick);
      listbox.removeEventListener("click", onListboxClick);
      input?.removeEventListener("focus", onInputFocus);
      input?.removeEventListener("input", onInputChange);
      input?.removeEventListener("keydown", onInputKeyDown);
      document.removeEventListener("pointerdown", onDocPointerDown);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

/* ==================== 2. Live Field Counter & Validation ==================== */

export function mountFieldValidation(root: ParentNode = document): () => void {
  const containers = Array.from(root.querySelectorAll<HTMLElement>("[data-field-validate]"));
  if (containers.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const box of containers) {
    const control = box.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
    if (!control) continue;

    const counterEl = box.querySelector<HTMLElement>("[data-field-counter]");
    const msgEl = box.querySelector<HTMLElement>("[data-field-message]");
    const maxLenAttr = control.maxLength > 0
      ? control.maxLength
      : Number.parseInt(box.dataset.maxLength || control.dataset.maxLength || "", 10);
    const maxLen = Number.isFinite(maxLenAttr) && maxLenAttr > 0 ? maxLenAttr : 0;
    const minLenAttr = control.minLength > 0
      ? control.minLength
      : Number.parseInt(box.dataset.minLength || control.dataset.minLength || "", 10);
    const minLen = Number.isFinite(minLenAttr) && minLenAttr > 0 ? minLenAttr : 0;
    const rule = box.dataset.validateRule || control.dataset.validateRule || "";
    const defaultHelper = msgEl?.textContent || "";

    let touched = false;

    const validate = (forceShow: boolean) => {
      const val = control.value;
      const trimmed = val.trim();
      const len = val.length;

      if (counterEl) {
        counterEl.textContent = maxLen > 0 ? `${len} / ${maxLen} 字` : `已输入 ${len} 字`;
        counterEl.dataset.over = String(maxLen > 0 && len > maxLen);
      }

      if (!forceShow && !touched && trimmed.length === 0) {
        box.dataset.state = "default";
        control.setAttribute("aria-invalid", "false");
        if (msgEl && defaultHelper) msgEl.textContent = defaultHelper;
        return;
      }

      let errorMsg = "";
      if ((control.required || rule === "required") && trimmed.length === 0) {
        errorMsg = "请先填写此项内容。";
      } else if (minLen > 0 && trimmed.length > 0 && trimmed.length < minLen) {
        errorMsg = `请至少输入 ${minLen} 个字符。`;
      } else if (maxLen > 0 && len > maxLen) {
        errorMsg = `内容已超出 ${maxLen} 字限制，请精简后再试。`;
      } else if ((rule === "email" || control.type === "email") && trimmed.length > 0) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
          errorMsg = "邮箱格式不正确，请输入有效的电子邮箱地址。";
        }
      } else if ((rule === "url" || control.type === "url") && trimmed.length > 0) {
        try {
          const parsed = new URL(trimmed);
          if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
            errorMsg = "请填写以 https:// 开头的完整网址。";
          }
        } catch {
          errorMsg = "网址格式不正确，请补充完整地址。";
        }
      } else if (rule === "slug" && trimmed.length > 0) {
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmed)) {
          errorMsg = "仅支持小写字母、数字和连字符，请去除空格或特殊符号。";
        }
      }

      if (errorMsg) {
        box.dataset.state = "error";
        control.setAttribute("aria-invalid", "true");
        if (msgEl) msgEl.textContent = errorMsg;
      } else if (trimmed.length > 0) {
        box.dataset.state = "success";
        control.setAttribute("aria-invalid", "false");
        if (msgEl) msgEl.textContent = box.dataset.successMessage || "填写格式正确。";
      } else {
        box.dataset.state = "default";
        control.setAttribute("aria-invalid", "false");
        if (msgEl) msgEl.textContent = defaultHelper;
      }
    };

    const onInput = () => {
      touched = true;
      validate(false);
    };
    const onBlur = () => {
      touched = true;
      validate(true);
    };

    control.addEventListener("input", onInput);
    control.addEventListener("blur", onBlur);
    validate(false);

    cleanups.push(() => {
      control.removeEventListener("input", onInput);
      control.removeEventListener("blur", onBlur);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

/* ==================== 3. Checkbox Indeterminate Group ==================== */

export function mountCheckboxGroups(root: ParentNode = document): () => void {
  const groups = Array.from(root.querySelectorAll<HTMLElement>("[data-checkbox-group]"));
  if (groups.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const group of groups) {
    const master = group.querySelector<HTMLInputElement>("[data-checkbox-master]");
    const items = Array.from(group.querySelectorAll<HTMLInputElement>("[data-checkbox-item]"));
    const summaryEl = group.querySelector<HTMLElement>("[data-checkbox-summary]");
    if (items.length === 0) continue;

    const syncFromItems = () => {
      const enabledItems = items.filter((item) => !item.disabled);
      const checkedCount = items.filter((item) => item.checked).length;
      const enabledCheckedCount = enabledItems.filter((item) => item.checked).length;

      if (master) {
        if (enabledCheckedCount === 0) {
          master.checked = false;
          master.indeterminate = false;
          master.setAttribute("aria-checked", "false");
        } else if (enabledCheckedCount === enabledItems.length) {
          master.checked = true;
          master.indeterminate = false;
          master.setAttribute("aria-checked", "true");
        } else {
          master.checked = false;
          master.indeterminate = true;
          master.setAttribute("aria-checked", "mixed");
        }
      }

      if (summaryEl) {
        summaryEl.textContent = `已选 ${checkedCount} / ${items.length} 项`;
      }
    };

    const onMasterChange = () => {
      if (!master) return;
      triggerHaptic("switch");
      const targetChecked = master.checked;
      for (const item of items) {
        if (!item.disabled) {
          item.checked = targetChecked;
        }
      }
      syncFromItems();
    };

    const onItemChange = () => {
      triggerHaptic("tap");
      syncFromItems();
    };

    master?.addEventListener("change", onMasterChange);
    for (const item of items) item.addEventListener("change", onItemChange);
    syncFromItems();

    cleanups.push(() => {
      master?.removeEventListener("change", onMasterChange);
      for (const item of items) item.removeEventListener("change", onItemChange);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

/* ==================== 4. Radio Group Keyboard Arrow Nav ==================== */

export function mountRadioGroups(root: ParentNode = document): () => void {
  const groups = Array.from(root.querySelectorAll<HTMLElement>("[data-radio-group]"));
  if (groups.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const group of groups) {
    if (!group.getAttribute("role")) {
      group.setAttribute("role", "radiogroup");
    }
    const statusEl = group.querySelector<HTMLElement>("[data-radio-status]");
    const customRadios = Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]'));
    const nativeRadios = Array.from(group.querySelectorAll<HTMLInputElement>('input[type="radio"]'));

    if (customRadios.length > 0) {
      let selectedIdx = customRadios.findIndex(
        (el) => el.getAttribute("aria-checked") === "true" || el.dataset.selected === "true",
      );
      if (selectedIdx < 0) selectedIdx = 0;

      const selectCustom = (idx: number, focus: boolean, notify: boolean) => {
        const enabled = customRadios.filter(
          (el) => !(el as HTMLButtonElement).disabled && el.getAttribute("aria-disabled") !== "true",
        );
        if (enabled.length === 0) return;
        const target = customRadios[idx];
        if (!target || !enabled.includes(target)) return;
        selectedIdx = idx;

        customRadios.forEach((radio, i) => {
          const active = i === idx;
          radio.setAttribute("aria-checked", String(active));
          radio.dataset.selected = String(active);
          radio.tabIndex = active ? 0 : -1;
        });

        const label = (target.dataset.radioLabel || target.textContent || "").trim();
        if (statusEl && label) {
          statusEl.textContent = `当前已选：${label}`;
        }
        if (focus) target.focus();
        if (notify) {
          group.dispatchEvent(
            new CustomEvent("tp:radio-change", {
              bubbles: true,
              detail: { value: target.dataset.value || label, label },
            }),
          );
        }
      };

      const findNextEnabled = (from: number, step: number): number => {
        const total = customRadios.length;
        for (let i = 1; i <= total; i++) {
          const candidate = ((from + i * step) % total + total) % total;
          const el = customRadios[candidate];
          if (el && !(el as HTMLButtonElement).disabled && el.getAttribute("aria-disabled") !== "true") {
            return candidate;
          }
        }
        return from;
      };

      const onClick = (ev: MouseEvent) => {
        const radio = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[role="radio"]');
        if (!radio || !group.contains(radio)) return;
        const idx = customRadios.indexOf(radio);
        if (idx >= 0) {
          triggerHaptic("tap");
          selectCustom(idx, false, true);
        }
      };

      const onKeyDown = (ev: KeyboardEvent) => {
        const radio = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[role="radio"]');
        if (!radio || !group.contains(radio)) return;
        const current = customRadios.indexOf(radio);
        if (current < 0) return;

        if (ev.key === "ArrowDown" || ev.key === "ArrowRight") {
          ev.preventDefault();
          triggerHaptic("tap");
          selectCustom(findNextEnabled(current, 1), true, true);
        } else if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") {
          ev.preventDefault();
          triggerHaptic("tap");
          selectCustom(findNextEnabled(current, -1), true, true);
        } else if (ev.key === "Home") {
          ev.preventDefault();
          triggerHaptic("tap");
          selectCustom(findNextEnabled(customRadios.length - 1, 1), true, true);
        } else if (ev.key === "End") {
          ev.preventDefault();
          triggerHaptic("tap");
          selectCustom(findNextEnabled(0, -1), true, true);
        } else if (ev.key === " " || ev.key === "Enter") {
          ev.preventDefault();
          triggerHaptic("tap");
          selectCustom(current, true, true);
        }
      };

      group.addEventListener("click", onClick);
      group.addEventListener("keydown", onKeyDown);
      selectCustom(selectedIdx, false, false);

      cleanups.push(() => {
        group.removeEventListener("click", onClick);
        group.removeEventListener("keydown", onKeyDown);
      });
    } else if (nativeRadios.length > 0) {
      const syncNative = () => {
        const checked = nativeRadios.find((r) => r.checked);
        if (statusEl && checked) {
          const label =
            checked.dataset.radioLabel ||
            checked.closest("label")?.textContent?.trim() ||
            checked.value;
          statusEl.textContent = `当前已选：${label}`;
        }
      };
      const onChange = () => {
        triggerHaptic("tap");
        syncNative();
      };
      for (const radio of nativeRadios) {
        radio.addEventListener("change", onChange);
      }
      syncNative();
      cleanups.push(() => {
        for (const radio of nativeRadios) {
          radio.removeEventListener("change", onChange);
        }
      });
    }
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

/* ==================== 5. Accessible Interactive Date Picker ==================== */

const WEEKDAY_HEADERS_ZH = ["一", "二", "三", "四", "五", "六", "日"] as const;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseIsoDate(raw: string): Date | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw.trim());
  if (!m) return null;
  const year = Number.parseInt(m[1]!, 10);
  const month = Number.parseInt(m[2]!, 10);
  const day = Number.parseInt(m[3]!, 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}

function addDays(base: Date, delta: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
}

function addMonths(base: Date, delta: number): Date {
  const targetYear = base.getFullYear();
  const targetMonth = base.getMonth() + delta;
  const lastDayOfTarget = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(base.getDate(), lastDayOfTarget));
}

export function mountDatePickers(root: ParentNode = document): () => void {
  const pickers = Array.from(root.querySelectorAll<HTMLElement>("[data-date-picker]"));
  if (pickers.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const picker of pickers) {
    const input = picker.querySelector<HTMLInputElement>("[data-dp-input], input");
    const toggleBtn = picker.querySelector<HTMLButtonElement>("[data-dp-toggle]");
    const panel = picker.querySelector<HTMLElement>("[data-dp-panel]");
    const statusEl = picker.querySelector<HTMLElement>("[data-dp-status]");
    if (!panel) continue;

    const isInline = picker.dataset.dpInline === "true";
    if (!panel.id) panel.id = nextUiId("tp-datepicker");
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-controls", panel.id);
      toggleBtn.setAttribute("aria-expanded", String(isInline));
    }

    const today = new Date();
    const todayIso = formatIsoDate(today);
    const initialParsed =
      parseIsoDate(input?.value || picker.dataset.initialDate || "") ?? null;

    let selectedDate: Date | null = initialParsed;
    let focusedDate: Date = initialParsed ? new Date(initialParsed) : new Date(today.getFullYear(), today.getMonth(), today.getDate());
    let viewYear = focusedDate.getFullYear();
    let viewMonth = focusedDate.getMonth();
    let open = isInline;

    const updateStatus = () => {
      if (!statusEl) return;
      if (selectedDate) {
        statusEl.textContent = `已选择日期：${formatIsoDate(selectedDate)}`;
      } else {
        statusEl.textContent = "尚未选择日期";
      }
    };

    const renderCalendar = (focusActiveCell = false) => {
      panel.replaceChildren();
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", `${viewYear}年${viewMonth + 1}月日历`);

      const header = document.createElement("div");
      header.className = "tp-dp-header";

      const prevMonthBtn = document.createElement("button");
      prevMonthBtn.type = "button";
      prevMonthBtn.className = "tp-dp-nav-btn";
      prevMonthBtn.setAttribute("aria-label", "上个月");
      prevMonthBtn.innerHTML = renderIconSvg("chevron_left", 16);
      prevMonthBtn.addEventListener("click", () => {
        triggerHaptic("tap");
        focusedDate = addMonths(focusedDate, -1);
        viewYear = focusedDate.getFullYear();
        viewMonth = focusedDate.getMonth();
        renderCalendar(false);
      });

      const titleEl = document.createElement("strong");
      titleEl.className = "tp-dp-title";
      titleEl.textContent = `${viewYear} 年 ${viewMonth + 1} 月`;

      const nextMonthBtn = document.createElement("button");
      nextMonthBtn.type = "button";
      nextMonthBtn.className = "tp-dp-nav-btn";
      nextMonthBtn.setAttribute("aria-label", "下个月");
      nextMonthBtn.innerHTML = renderIconSvg("chevron_right", 16);
      nextMonthBtn.addEventListener("click", () => {
        triggerHaptic("tap");
        focusedDate = addMonths(focusedDate, 1);
        viewYear = focusedDate.getFullYear();
        viewMonth = focusedDate.getMonth();
        renderCalendar(false);
      });

      header.appendChild(prevMonthBtn);
      header.appendChild(titleEl);
      header.appendChild(nextMonthBtn);

      const weekdaysRow = document.createElement("div");
      weekdaysRow.className = "tp-dp-weekdays";
      weekdaysRow.setAttribute("aria-hidden", "true");
      for (const wd of WEEKDAY_HEADERS_ZH) {
        const span = document.createElement("span");
        span.textContent = wd;
        weekdaysRow.appendChild(span);
      }

      const grid = document.createElement("div");
      grid.className = "tp-dp-grid";
      grid.setAttribute("role", "grid");
      grid.setAttribute("aria-label", `${viewYear}年${viewMonth + 1}月日期网格`);

      const firstOfMonth = new Date(viewYear, viewMonth, 1);
      // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
      const leadingDays = (firstOfMonth.getDay() + 6) % 7;
      const gridStart = new Date(viewYear, viewMonth, 1 - leadingDays);
      const selectedIso = selectedDate ? formatIsoDate(selectedDate) : "";
      const focusedIso = formatIsoDate(focusedDate);

      let cellToFocus: HTMLButtonElement | null = null;

      for (let i = 0; i < 42; i++) {
        const cellDate = addDays(gridStart, i);
        const cellIso = formatIsoDate(cellDate);
        const inMonth = cellDate.getMonth() === viewMonth;
        const isSelected = cellIso === selectedIso;
        const isToday = cellIso === todayIso;
        const isFocused = cellIso === focusedIso;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tp-dp-cell";
        btn.textContent = String(cellDate.getDate());
        btn.dataset.date = cellIso;
        btn.dataset.outside = String(!inMonth);
        btn.dataset.selected = String(isSelected);
        btn.dataset.today = String(isToday);
        btn.tabIndex = isFocused ? 0 : -1;
        btn.setAttribute("aria-label", `${cellDate.getFullYear()}年${cellDate.getMonth() + 1}月${cellDate.getDate()}日`);
        btn.setAttribute("aria-selected", String(isSelected));
        if (isToday) btn.setAttribute("aria-current", "date");

        btn.addEventListener("click", () => {
          selectDate(cellDate, !isInline);
        });

        if (isFocused) cellToFocus = btn;
        grid.appendChild(btn);
      }

      grid.addEventListener("keydown", (ev) => {
        let nextDate: Date | null = null;
        if (ev.key === "ArrowLeft") nextDate = addDays(focusedDate, -1);
        else if (ev.key === "ArrowRight") nextDate = addDays(focusedDate, 1);
        else if (ev.key === "ArrowUp") nextDate = addDays(focusedDate, -7);
        else if (ev.key === "ArrowDown") nextDate = addDays(focusedDate, 7);
        else if (ev.key === "Home") {
          const offset = (focusedDate.getDay() + 6) % 7;
          nextDate = addDays(focusedDate, -offset);
        } else if (ev.key === "End") {
          const offset = (focusedDate.getDay() + 6) % 7;
          nextDate = addDays(focusedDate, 6 - offset);
        } else if (ev.key === "PageUp") {
          nextDate = addMonths(focusedDate, -1);
        } else if (ev.key === "PageDown") {
          nextDate = addMonths(focusedDate, 1);
        } else if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          selectDate(focusedDate, !isInline);
          return;
        } else if (ev.key === "Escape" && !isInline) {
          ev.preventDefault();
          setOpen(false, true);
          return;
        }

        if (nextDate) {
          ev.preventDefault();
          focusedDate = nextDate;
          viewYear = focusedDate.getFullYear();
          viewMonth = focusedDate.getMonth();
          renderCalendar(true);
        }
      });

      const footer = document.createElement("div");
      footer.className = "tp-dp-footer";

      const todayBtn = document.createElement("button");
      todayBtn.type = "button";
      todayBtn.className = "tp-btn tp-btn--text tp-btn--sm";
      todayBtn.textContent = "今天";
      todayBtn.addEventListener("click", () => {
        const now = new Date();
        const normalized = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        selectDate(normalized, !isInline);
      });

      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "tp-btn tp-btn--text tp-btn--sm";
      clearBtn.textContent = "清除";
      clearBtn.addEventListener("click", () => {
        triggerHaptic("tap");
        selectedDate = null;
        if (input) input.value = "";
        updateStatus();
        renderCalendar(false);
        picker.dispatchEvent(
          new CustomEvent("tp:date-change", {
            bubbles: true,
            detail: { value: "" },
          }),
        );
      });

      footer.appendChild(todayBtn);
      footer.appendChild(clearBtn);
      panel.appendChild(header);
      panel.appendChild(weekdaysRow);
      panel.appendChild(grid);
      panel.appendChild(footer);

      if (focusActiveCell) {
        cellToFocus?.focus();
      }
    };

    const setOpen = (next: boolean, restoreFocus = false) => {
      if (isInline) return;
      open = next;
      panel.hidden = !open;
      panel.dataset.open = String(open);
      toggleBtn?.setAttribute("aria-expanded", String(open));
      if (open) {
        renderCalendar(true);
      } else if (restoreFocus) {
        (toggleBtn ?? input)?.focus();
      }
    };

    const selectDate = (date: Date, closeAfter: boolean) => {
      triggerHaptic("tap");
      selectedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      focusedDate = new Date(selectedDate);
      viewYear = selectedDate.getFullYear();
      viewMonth = selectedDate.getMonth();
      const iso = formatIsoDate(selectedDate);
      if (input) input.value = iso;
      updateStatus();
      picker.dispatchEvent(
        new CustomEvent("tp:date-change", {
          bubbles: true,
          detail: { value: iso },
        }),
      );
      if (closeAfter) {
        setOpen(false, true);
      } else {
        renderCalendar(true);
      }
    };

    const onToggleClick = (ev: MouseEvent) => {
      ev.stopPropagation();
      triggerHaptic("tap");
      setOpen(!open, false);
    };

    const onInputChange = () => {
      if (!input) return;
      const parsed = parseIsoDate(input.value);
      if (parsed) {
        selectedDate = parsed;
        focusedDate = new Date(parsed);
        viewYear = parsed.getFullYear();
        viewMonth = parsed.getMonth();
        updateStatus();
        if (open) renderCalendar(false);
      }
    };

    const onInputKeyDown = (ev: KeyboardEvent) => {
      if ((ev.key === "ArrowDown" || ev.key === "Enter") && !open && !isInline) {
        ev.preventDefault();
        setOpen(true, false);
      }
    };

    const onDocPointerDown = (ev: PointerEvent) => {
      if (isInline || !open) return;
      const target = ev.target as Node | null;
      if (!target || picker.contains(target)) return;
      setOpen(false, false);
    };

    panel.hidden = !open;
    panel.dataset.open = String(open);
    updateStatus();
    if (open) {
      renderCalendar(false);
    }

    toggleBtn?.addEventListener("click", onToggleClick);
    input?.addEventListener("change", onInputChange);
    input?.addEventListener("keydown", onInputKeyDown);
    document.addEventListener("pointerdown", onDocPointerDown);

    cleanups.push(() => {
      toggleBtn?.removeEventListener("click", onToggleClick);
      input?.removeEventListener("change", onInputChange);
      input?.removeEventListener("keydown", onInputKeyDown);
      document.removeEventListener("pointerdown", onDocPointerDown);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

export function mountFormControls(root: ParentNode = document): () => void {
  const cleanups = [
    mountMultiSelects(root),
    mountFieldValidation(root),
    mountCheckboxGroups(root),
    mountRadioGroups(root),
    mountDatePickers(root),
  ];
  return () => {
    for (const fn of cleanups) fn();
  };
}
