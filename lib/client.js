window.__ModuleLoader__.load({ id: "dsh-machine-tools", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src-client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// src-client/MachineToolsEntry.tsx
var import_react2 = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// src-client/icons.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function glyph(path, viewBox = "0 0 16 16") {
  return function Glyph({ size = 16 }) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "svg",
      {
        width: size,
        height: size,
        viewBox,
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true",
        focusable: "false",
        children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: path })
      }
    );
  };
}
var IconLedger = glyph("M2.5 3.5h7M2.5 7h5M2.5 10.5h3M11 8.5l2.5 2.5-2 2H9v-2.5z");
var IconChecklist = glyph("M2.5 4l1.5 1.5L6.5 3M2.5 11l1.5 1.5L6.5 10M9 4.5h4.5M9 11.5h4.5");
var IconClose = glyph("M4 4l8 8M12 4l-8 8");
var IconDownload = glyph("M8 2.5v7M5 7l3 3 3-3M3 12.5h10");
var IconEdit = glyph("M11 2.5l2.5 2.5-7 7H4v-2.5z");
var IconPlus = glyph("M8 3.5v9M3.5 8h9");
var IconRefresh = glyph("M13 8a5 5 0 1 1-1.6-3.7M13 2.5V5h-2.5");
var IconSearch = glyph("M7.5 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.8 10.8L13.5 13.5");
var IconTrash = glyph("M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8h5.8l.6-8M6.5 7v3.5M9.5 7v3.5");

// src-client/LedgerDialog.tsx
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// src-client/api.ts
var PREFIX = "/machine-tools";
function api(path) {
  const relative = `${PREFIX}${path}`.replace(/^\/+/, "");
  if (typeof document === "undefined") return `/${relative}`;
  return new URL(relative, document.baseURI).pathname;
}
var LedgerApiError = class extends Error {
  /**
   * @param message - server-provided message or a transport failure.
   * @param status - HTTP status, absent for network failures.
   */
  constructor(message, status) {
    super(message);
    this.status = status;
    this.name = "LedgerApiError";
  }
};
async function readJson(response) {
  const text = await response.text();
  let body = void 0;
  if (text !== "") {
    try {
      body = JSON.parse(text);
    } catch {
      throw new LedgerApiError(`server returned invalid JSON (${response.status})`, response.status);
    }
  }
  if (!response.ok) {
    const message = typeof body === "object" && body !== null && typeof body.error === "string" ? body.error : `request failed (${response.status})`;
    throw new LedgerApiError(message, response.status);
  }
  return body;
}
function withSession(path, sessionId) {
  return sessionId === void 0 ? path : `${path}?session=${encodeURIComponent(sessionId)}`;
}
async function loadLedger(sessionId) {
  const response = await fetch(withSession(api("/entries"), sessionId), { cache: "no-store" });
  return readJson(response);
}
async function createEntry(body, sessionId) {
  const response = await fetch(withSession(api("/entries"), sessionId), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  return readJson(response);
}
async function updateEntry(id, body, sessionId) {
  const response = await fetch(withSession(api(`/entries/${encodeURIComponent(id)}`), sessionId), {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  return readJson(response);
}
async function deleteEntry(id, sessionId) {
  const response = await fetch(withSession(api(`/entries/${encodeURIComponent(id)}`), sessionId), { method: "DELETE" });
  return readJson(response);
}
async function verifyEntries(sessionId) {
  const response = await fetch(withSession(api("/verify"), sessionId), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}"
  });
  return readJson(response);
}
function exportUrl() {
  return api("/export");
}
function formOf(entry) {
  return {
    name: entry?.name ?? "",
    kind: entry?.kind ?? "cli",
    summary: entry?.summary ?? "",
    install: entry?.install ?? "",
    version: entry?.version ?? "",
    path: entry?.path ?? "",
    tags: entry?.tags.join(", ") ?? "",
    notes: entry?.notes ?? ""
  };
}

// src-client/LedgerDialog.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
var KIND_OPTIONS = ["cli", "library", "service", "config", "other"];
function EntryRow({ entry, t, onEdit, onDelete }) {
  const status = entry.available === void 0 ? t("status.unknown") : entry.available ? t("status.present") : t("status.missing");
  const statusClass = entry.available === false ? "warn" : "";
  const source = entry.source === "ui" ? t("source.ui") : entry.source === "session" ? t("source.session") : t("source.manual");
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "mt-row", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "mt-row-main", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "mt-row-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "mt-name", children: entry.name }),
        entry.version !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "mt-meta", children: [
          "v",
          entry.version
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "mt-meta", children: entry.kind }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: `mt-meta ${statusClass}`, children: status }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "mt-meta", children: source })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-summary", children: entry.summary }),
      entry.install !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-code", children: entry.install }),
      entry.path !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-code", children: entry.path }),
      entry.tags.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-tags", children: entry.tags.map((tag) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "mt-tag", children: tag }, tag)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "mt-actions", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "mt-icon-button", "aria-label": t("edit"), title: t("edit"), onClick: onEdit, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconEdit, { size: 14 }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "mt-icon-button danger", "aria-label": t("delete"), title: t("delete"), onClick: onDelete, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconTrash, { size: 14 }) })
    ] })
  ] });
}
function EntryFormView({ state, t, busy, error, onCancel, onSubmit }) {
  const [form, setForm] = (0, import_react.useState)(state.form);
  const set = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "form",
    {
      className: "mt-form",
      onSubmit: (event) => {
        event.preventDefault();
        onSubmit(form);
      },
      children: [
        error !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-error", children: error }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "mt-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            t("field.name"),
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("b", { className: "required", children: "*" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "mt-input", value: form.name, onChange: (e) => set("name")(e.target.value), placeholder: t("hint.name"), autoFocus: true })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "mt-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("field.kind") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("select", { className: "mt-select", value: form.kind, onChange: (e) => set("kind")(e.target.value), children: KIND_OPTIONS.map((kind) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: kind, children: t(`kind.${kind}`) }, kind)) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "mt-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
            t("field.summary"),
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("b", { className: "required", children: "*" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("textarea", { className: "mt-textarea", value: form.summary, onChange: (e) => set("summary")(e.target.value), placeholder: t("hint.summary") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "mt-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("field.install") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "mt-input", value: form.install, onChange: (e) => set("install")(e.target.value), placeholder: t("hint.install") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "mt-form", style: { flexDirection: "row", gap: 10 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "mt-field", style: { flex: 1 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("field.version") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "mt-input", value: form.version, onChange: (e) => set("version")(e.target.value) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "mt-field", style: { flex: 1 }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("field.tags") }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "mt-input", value: form.tags, onChange: (e) => set("tags")(e.target.value), placeholder: t("hint.tags") })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "mt-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("field.path") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "mt-input", value: form.path, onChange: (e) => set("path")(e.target.value), placeholder: t("hint.path") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "mt-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: t("field.notes") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("textarea", { className: "mt-textarea", value: form.notes, onChange: (e) => set("notes")(e.target.value), placeholder: t("hint.notes") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "mt-form-footer", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", size: "sm", onClick: onCancel, disabled: busy, children: t("cancel") }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Button, { variant: "primary", size: "sm", type: "submit", disabled: busy || form.name.trim() === "" || form.summary.trim() === "", children: t("save") })
        ] })
      ]
    }
  );
}
function LedgerDialog({ open, onClose, t, sessionId }) {
  const [view, setView] = (0, import_react.useState)(void 0);
  const [loading, setLoading] = (0, import_react.useState)(false);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [error, setError] = (0, import_react.useState)(void 0);
  const [query, setQuery] = (0, import_react.useState)("");
  const [kind, setKind] = (0, import_react.useState)("all");
  const [editor, setEditor] = (0, import_react.useState)(void 0);
  const describeError = (0, import_react.useCallback)((caught) => {
    const message = caught instanceof LedgerApiError ? caught.message : caught instanceof Error ? caught.message : String(caught);
    return t("error.load", { message });
  }, [t]);
  const refresh = (0, import_react.useCallback)(async () => {
    setLoading(true);
    setError(void 0);
    try {
      setView(await loadLedger(sessionId));
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setLoading(false);
    }
  }, [describeError, sessionId]);
  (0, import_react.useEffect)(() => {
    if (!open) return;
    void refresh();
  }, [open, refresh]);
  const entries = view?.entries ?? [];
  const filtered = (0, import_react.useMemo)(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (kind !== "all" && entry.kind !== kind) return false;
      if (needle === "") return true;
      return [entry.id, entry.name, entry.summary, entry.install ?? "", entry.path ?? "", entry.tags.join(" ")].join("\n").toLowerCase().includes(needle);
    });
  }, [entries, kind, query]);
  const runMutation = (0, import_react.useCallback)(async (operation) => {
    setBusy(true);
    setError(void 0);
    try {
      setView(await operation());
    } catch (caught) {
      setError(t("error.save", { message: caught instanceof Error ? caught.message : String(caught) }));
    } finally {
      setBusy(false);
    }
  }, [t]);
  const submit = (0, import_react.useCallback)((form) => {
    const body2 = {
      name: form.name,
      kind: form.kind,
      summary: form.summary,
      ...form.install.trim() === "" ? {} : { install: form.install },
      ...form.version.trim() === "" ? {} : { version: form.version },
      ...form.path.trim() === "" ? {} : { path: form.path },
      ...form.notes.trim() === "" ? {} : { notes: form.notes },
      tags: form.tags.split(",").map((tag) => tag.trim()).filter((tag) => tag !== "")
    };
    const target = editor?.entry;
    void runMutation(async () => {
      const next = target === void 0 ? await createEntry(body2, sessionId) : await updateEntry(target.id, body2, sessionId);
      setEditor(void 0);
      return next;
    });
  }, [editor, runMutation, sessionId]);
  const remove = (0, import_react.useCallback)((entry) => {
    if (!window.confirm(t("confirm.delete", { name: entry.name }))) return;
    void runMutation(() => deleteEntry(entry.id, sessionId));
  }, [runMutation, sessionId, t]);
  const verify = (0, import_react.useCallback)(() => {
    void runMutation(() => verifyEntries(sessionId));
  }, [runMutation, sessionId]);
  const body = editor !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    EntryFormView,
    {
      state: editor,
      t,
      busy,
      error,
      onCancel: () => {
        setEditor(void 0);
        setError(void 0);
      },
      onSubmit: submit
    },
    editor.entry?.id ?? "new"
  ) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "mt-toolbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        import_dsh_client_ui_primitives.Input,
        {
          className: "mt-search",
          icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconSearch, { size: 14 }),
          value: query,
          onChange: (event) => {
            setQuery(event.target.value);
          },
          placeholder: t("search"),
          "aria-label": t("search")
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", size: "sm", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconRefresh, { size: 14 }), onClick: () => {
        void refresh();
      }, disabled: loading || busy, children: t("refresh") }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", size: "sm", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconChecklist, { size: 14 }), onClick: verify, disabled: busy || entries.length === 0, children: t("verify") }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Button, { variant: "outline", size: "sm", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconDownload, { size: 14 }), onClick: () => {
        window.open(exportUrl(), "_blank", "noopener");
      }, disabled: entries.length === 0, children: t("export") }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Button, { variant: "primary", size: "sm", icon: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(IconPlus, { size: 14 }), onClick: () => {
        setEditor({ form: formOf(void 0) });
        setError(void 0);
      }, children: t("add") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "mt-toolbar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Pill, { active: kind === "all", onClick: () => {
        setKind("all");
      }, children: t("kind.all") }),
      KIND_OPTIONS.map((option) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives.Pill, { active: kind === option, onClick: () => {
        setKind(option);
      }, children: t(`kind.${option}`) }, option))
    ] }),
    view !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "mt-stats", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
        t("stats.total"),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("b", { children: view.stats.total })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
        t("stats.mine"),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("b", { children: view.stats.mine })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: view.stats.unavailable > 0 ? "warn" : "", children: [
        t("stats.unavailable"),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("b", { children: view.stats.unavailable })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { children: [
        t("stats.unverified"),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("b", { children: view.stats.unverified })
      ] })
    ] }),
    error !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-error", children: error }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-list", children: filtered.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-empty", children: entries.length === 0 ? t("empty") : t("emptyFiltered") }) : filtered.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      EntryRow,
      {
        entry,
        t,
        onEdit: () => {
          setEditor({ entry, form: formOf(entry) });
          setError(void 0);
        },
        onDelete: () => {
          remove(entry);
        }
      },
      entry.id
    )) }),
    view !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-footnote", children: t("file", { file: view.file }) })
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    import_dsh_client_ui_primitives.Modal,
    {
      open,
      onClose,
      title: editor === void 0 ? t("title") : editor.entry === void 0 ? t("form.new") : t("form.edit", { name: editor.entry.name }),
      closeLabel: t("close"),
      className: "mt-modal",
      children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "mt-body", children: body })
    }
  );
}

// src-client/MachineToolsEntry.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function MachineToolsEntry({ wide, t, useSessions }) {
  const [open, setOpen] = (0, import_react2.useState)(false);
  const sessionId = useSessions((state) => state.current);
  const close = (0, import_react2.useCallback)(() => {
    setOpen(false);
  }, []);
  const label = t("entry");
  const button = /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
    "button",
    {
      type: "button",
      className: wide ? "mt-trigger" : "mt-trigger rail",
      "aria-label": label,
      "aria-expanded": open,
      onClick: () => {
        setOpen(true);
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(IconLedger, { size: wide ? 16 : 18 }),
        wide && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "mt-trigger-label", children: label })
      ]
    }
  );
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    wide ? button : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives2.Tooltip, { label, delayMs: 500, children: button }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(LedgerDialog, { open, onClose: close, t, sessionId })
  ] });
}

// src-client/styles.ts
var TAG_ID = "dsh-machine-tools/dialog.css";
var CSS = `
.mt-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 34px;
  margin: 4px -4px 4px;
  padding: 6px 2px 6px 10px;
  box-sizing: border-box;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 14px;
  line-height: 22px;
  cursor: pointer;
  overflow: hidden;
}
.mt-trigger:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mt-trigger.rail {
  width: 36px;
  height: 36px;
  margin: 8px 0 10px;
  padding: 0;
  justify-content: center;
  border-radius: 50%;
}
.mt-trigger-label { overflow: hidden; white-space: nowrap; }

.mt-modal { width: min(760px, calc(100vw - 48px)); }
.mt-modal .mt-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  max-height: min(560px, calc(100vh - 260px));
  overflow: auto;
}
.mt-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.mt-toolbar .mt-search { flex: 1 1 220px; min-width: 160px; }
.mt-spacer { flex: 1; }

.mt-stats {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.mt-stats b { color: var(--dsw-alias-label-primary); font-weight: 500; }
.mt-stats .warn { color: var(--dsw-alias-state-warn-label); }

.mt-list { display: flex; flex-direction: column; gap: 8px; }
.mt-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.mt-row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.mt-row-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.mt-name { font-size: 14px; line-height: 22px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.mt-meta { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.mt-summary { font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }
.mt-code {
  font-family: var(--dsw-font-mono, ui-monospace, monospace);
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary-dimmed);
  word-break: break-all;
}
.mt-tags { display: flex; gap: 6px; flex-wrap: wrap; }
.mt-tag {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 18px;
}
.mt-actions { display: flex; gap: 2px; flex: none; }
.mt-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.mt-icon-button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mt-icon-button.danger:hover { background: var(--dsw-alias-interactive-bg-hover-danger); color: var(--dsw-alias-state-error-primary); }

.mt-empty {
  padding: 28px 12px;
  text-align: center;
  color: var(--dsw-alias-label-tertiary);
  font-size: 13px;
  line-height: 20px;
}
.mt-error {
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--dsw-alias-state-error-secondary);
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px;
  line-height: 20px;
}
.mt-form { display: flex; flex-direction: column; gap: 10px; }
.mt-field { display: flex; flex-direction: column; gap: 4px; }
.mt-field > span { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.mt-field .required { color: var(--dsw-alias-state-error-primary); }
.mt-input, .mt-textarea, .mt-select {
  width: 100%;
  box-sizing: border-box;
  padding: 7px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
}
.mt-textarea { min-height: 68px; resize: vertical; }
.mt-input:focus, .mt-textarea:focus, .mt-select:focus {
  outline: none;
  border-color: var(--dsw-alias-brand-primary);
}
.mt-form-footer { display: flex; justify-content: flex-end; gap: 8px; }
.mt-footnote { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); word-break: break-all; }
`;
function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.querySelector(`style[data-plugin-css="${TAG_ID}"]`) !== null) return;
  const tag = document.createElement("style");
  tag.dataset.pluginCss = TAG_ID;
  tag.textContent = CSS;
  document.head.appendChild(tag);
}

// src-client/locales.ts
var en = {
  entry: "Tool ledger",
  title: "Machine tool ledger",
  close: "Close",
  search: "Search name, command, tag\u2026",
  add: "Declare tool",
  verify: "Check on disk",
  export: "Export",
  refresh: "Refresh",
  edit: "Edit",
  delete: "Delete",
  save: "Save",
  cancel: "Cancel",
  back: "Back to list",
  empty: "No tools declared yet. When a session installs or configures a tool, it records it here so other sessions reuse it.",
  emptyFiltered: "No entry matches this filter.",
  "stats.total": "Total",
  "stats.mine": "This session",
  "stats.unavailable": "Not found",
  "stats.unverified": "Unverified",
  "field.name": "Name",
  "field.kind": "Kind",
  "field.summary": "Summary",
  "field.install": "Install command",
  "field.version": "Version",
  "field.path": "Path",
  "field.tags": "Tags",
  "field.notes": "Notes",
  "hint.name": "Executable or package name, e.g. ripgrep.",
  "hint.summary": "One line another session needs: what it does and when to use it.",
  "hint.install": "The exact command that installs it again.",
  "hint.path": "Absolute executable path, when known.",
  "hint.tags": "Comma-separated search terms.",
  "hint.notes": "Credentials, required flags, or gotchas.",
  required: "Required",
  "kind.all": "All",
  "kind.cli": "CLI",
  "kind.library": "Library",
  "kind.service": "Service",
  "kind.config": "Config",
  "kind.other": "Other",
  "status.missing": "not found on disk",
  "status.present": "present on disk",
  "status.unknown": "not verified",
  "confirm.delete": 'Delete "{name}" from the ledger? Other sessions will stop seeing it.',
  "error.load": "Could not load the ledger: {message}",
  "error.save": "Could not save: {message}",
  saved: "Saved.",
  "form.new": "Declare a tool",
  "form.edit": "Edit {name}",
  "source.ui": "added in the UI",
  "source.session": "declared by a session",
  "source.manual": "manual entry",
  file: "Ledger file: {file}"
};
var zh = {
  entry: "\u5DE5\u5177\u53F0\u8D26",
  title: "\u672C\u673A\u5DE5\u5177\u53F0\u8D26",
  close: "\u5173\u95ED",
  search: "\u641C\u7D22\u540D\u79F0\u3001\u547D\u4EE4\u3001\u6807\u7B7E\u2026",
  add: "\u58F0\u660E\u5DE5\u5177",
  verify: "\u6821\u9A8C\u672C\u673A",
  export: "\u5BFC\u51FA",
  refresh: "\u5237\u65B0",
  edit: "\u7F16\u8F91",
  delete: "\u5220\u9664",
  save: "\u4FDD\u5B58",
  cancel: "\u53D6\u6D88",
  back: "\u8FD4\u56DE\u5217\u8868",
  empty: "\u8FD8\u6CA1\u6709\u58F0\u660E\u4EFB\u4F55\u5DE5\u5177\u3002\u67D0\u4E2A\u4F1A\u8BDD\u5B89\u88C5\u6216\u914D\u7F6E\u5DE5\u5177\u540E\uFF0C\u4F1A\u8BB0\u5F55\u5728\u8FD9\u91CC\uFF0C\u4F9B\u5176\u4ED6\u4F1A\u8BDD\u76F4\u63A5\u590D\u7528\u3002",
  emptyFiltered: "\u6CA1\u6709\u7B26\u5408\u7B5B\u9009\u6761\u4EF6\u7684\u6761\u76EE\u3002",
  "stats.total": "\u603B\u8BA1",
  "stats.mine": "\u672C\u4F1A\u8BDD",
  "stats.unavailable": "\u672C\u673A\u7F3A\u5931",
  "stats.unverified": "\u672A\u6821\u9A8C",
  "field.name": "\u540D\u79F0",
  "field.kind": "\u7C7B\u578B",
  "field.summary": "\u7528\u9014",
  "field.install": "\u5B89\u88C5\u547D\u4EE4",
  "field.version": "\u7248\u672C",
  "field.path": "\u8DEF\u5F84",
  "field.tags": "\u6807\u7B7E",
  "field.notes": "\u5907\u6CE8",
  "hint.name": "\u53EF\u6267\u884C\u6587\u4EF6\u540D\u6216\u5305\u540D\uFF0C\u4F8B\u5982 ripgrep\u3002",
  "hint.summary": "\u4E00\u53E5\u8BDD\u8BF4\u660E\u5B83\u505A\u4EC0\u4E48\u3001\u4EC0\u4E48\u65F6\u5019\u8BE5\u7528\uFF0C\u4F9B\u5176\u4ED6\u4F1A\u8BDD\u5224\u65AD\u3002",
  "hint.install": "\u80FD\u591F\u91CD\u65B0\u5B89\u88C5\u5B83\u7684\u5B8C\u6574\u547D\u4EE4\u3002",
  "hint.path": "\u5DF2\u77E5\u7684\u7EDD\u5BF9\u53EF\u6267\u884C\u8DEF\u5F84\u3002",
  "hint.tags": "\u7528\u9017\u53F7\u5206\u9694\u7684\u641C\u7D22\u8BCD\u3002",
  "hint.notes": "\u51ED\u636E\u3001\u5FC5\u586B\u53C2\u6570\u6216\u5BB9\u6613\u8E29\u7684\u5751\u3002",
  required: "\u5FC5\u586B",
  "kind.all": "\u5168\u90E8",
  "kind.cli": "\u547D\u4EE4\u884C",
  "kind.library": "\u5E93",
  "kind.service": "\u670D\u52A1",
  "kind.config": "\u914D\u7F6E",
  "kind.other": "\u5176\u4ED6",
  "status.missing": "\u672C\u673A\u672A\u627E\u5230",
  "status.present": "\u672C\u673A\u5DF2\u5B58\u5728",
  "status.unknown": "\u672A\u6821\u9A8C",
  "confirm.delete": "\u786E\u5B9A\u4ECE\u53F0\u8D26\u5220\u9664\u300C{name}\u300D\u5417\uFF1F\u5176\u4ED6\u4F1A\u8BDD\u5C06\u4E0D\u518D\u770B\u5230\u5B83\u3002",
  "error.load": "\u52A0\u8F7D\u53F0\u8D26\u5931\u8D25\uFF1A{message}",
  "error.save": "\u4FDD\u5B58\u5931\u8D25\uFF1A{message}",
  saved: "\u5DF2\u4FDD\u5B58\u3002",
  "form.new": "\u58F0\u660E\u5DE5\u5177",
  "form.edit": "\u7F16\u8F91 {name}",
  "source.ui": "\u754C\u9762\u6DFB\u52A0",
  "source.session": "\u4F1A\u8BDD\u58F0\u660E",
  "source.manual": "\u624B\u52A8\u5F55\u5165",
  file: "\u53F0\u8D26\u6587\u4EF6\uFF1A{file}"
};

// src-client/index.tsx
var NS = "machine-tools";
ensureStyles();
var inject = ["slots", "locale"];
function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), "machine-tools: dictionaries");
  ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
    name: "sidebar.footer.action",
    id: NS,
    // Above Settings in the footer stack; the shell owns the ordering of the
    // stack itself, this only orders peers.
    order: 10,
    locale: NS
  }, MachineToolsEntry));
}
return module.exports;
} });
