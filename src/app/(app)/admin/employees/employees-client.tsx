"use client";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, Check, Copy, FileKey2, KeyRound, LoaderCircle, Lock, Pencil, Plus, Search, Trash2, TriangleAlert, X } from "lucide-react";
import type { Role } from "@/lib/db/schema";
import type { DictKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { DEPARTMENTS, departmentId, departmentName } from "@/lib/departments";
import { formatDietRestrictions } from "@/lib/diet";
import { makeUsername } from "@/lib/usernames";
import { canManage, isStaff, manageableRoles } from "@/lib/roles";
import { createUser, deleteUnusedUser, resetPassword, setUserArchived, updateUser, type UserInput } from "@/app/actions/users";
import { btn, Card, inputCls, labelCls } from "@/components/ui";

type U = {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  department: string | null;
  dietNote: string | null;
  dietRestrictions: string[] | null;
  role: Role;
  active: boolean;
  archivedAt: string | null;
  unused: boolean;
  ordersMeals: boolean;
  lastLoginAt: string | null;
};

/** Name · Role · Department · Lunch · Actions */
const COLS = "grid-cols-[minmax(0,1fr)_112px_128px_96px_76px] lg:grid-cols-[minmax(0,1fr)_140px_160px_120px_80px] gap-x-3";
const COLS_MD = "md:grid-cols-[minmax(0,1fr)_112px_128px_96px_76px] lg:grid-cols-[minmax(0,1fr)_140px_160px_120px_80px]";
const collator = new Intl.Collator("ro", { sensitivity: "base" });

function departmentFilterValue(department: string | null) {
  return department ? `department:${departmentId(department) ?? department}` : "unassigned";
}

const empty: UserInput = { firstName: "", lastName: "", department: "", dietNote: "", role: "employee", active: true, ordersMeals: true };

const profileActions = {
  archive: { label: "emp.archiveProfile", confirm: "emp.archiveProfileConfirm" },
  restore: { label: "emp.restoreProfile", confirm: "emp.restoreProfileConfirm" },
  delete: { label: "emp.deleteProfile", confirm: "emp.deleteProfileConfirm" },
} as const;

export function EmployeesClient({ users, meId, meRole }: { users: U[]; meId: number; meRole: Role }) {
  const { t } = useT();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"active" | "inactive" | "archived">("active");
  const [profileAction, setProfileAction] = useState<"archive" | "restore" | "delete" | null>(null);
  const visibleUsers = useMemo(() => users.filter((u) =>
    status === "archived" ? !!u.archivedAt : !u.archivedAt && u.active === (status === "active"),
  ), [status, users]);
  const [roleF, setRoleF] = useState<Role | "all">("all");
  const [lunchF, setLunchF] = useState<"all" | "yes" | "no" | "notes">("all");
  const [departmentF, setDepartmentF] = useState("");
  const [loginF, setLoginF] = useState<"all" | "never" | "week" | "month">("all");
  // The moment the page opened, for "last sign-in" filters (kept stable across renders).
  const [now] = useState(() => Date.now());
  const [form, setForm] = useState<{ id: number | null; v: UserInput } | null>(null);
  const editedUser = form?.id ? users.find((user) => user.id === form.id) : undefined;
  const storedDepartment = editedUser?.department;
  const legacyDepartment = storedDepartment && !departmentId(storedDepartment) ? storedDepartment : null;
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState<{ title: string; username: string; password: string } | null>(null);
  const [pending, start] = useTransition();

  const departments = [...new Set<string>([
    ...DEPARTMENTS,
    ...users.flatMap(({ department }) => department ? [departmentId(department) ?? department] : []),
  ])];

  const list = useMemo(() => {
    const n = q.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const days = (iso: string | null) => (iso ? (now - new Date(iso).getTime()) / 86_400_000 : Infinity);
    return visibleUsers
      .filter(
        (u) =>
          (roleF === "all" || u.role === roleF) &&
          (!departmentF || departmentFilterValue(u.department) === departmentF) &&
          (lunchF === "all" ||
            (lunchF === "yes" && u.ordersMeals && u.role !== "caterer") ||
            (lunchF === "no" && (!u.ordersMeals || u.role === "caterer")) ||
            (lunchF === "notes" && !!(u.dietNote || u.dietRestrictions?.length))) &&
          (loginF === "all" ||
            (loginF === "never" && !u.lastLoginAt) ||
            (loginF === "week" && days(u.lastLoginAt) <= 7) ||
            (loginF === "month" && !!u.lastLoginAt && days(u.lastLoginAt) > 30)) &&
          (!n ||
            `${u.lastName} ${u.firstName} ${u.username} ${u.department ? departmentName(u.department, t) : ""} ${formatDietRestrictions(u.dietRestrictions ?? [], u.dietNote, t)}`
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .includes(n)),
      )
      .sort((a, b) => collator.compare(`${a.lastName} ${a.firstName}`.trim(), `${b.lastName} ${b.firstName}`.trim()));
  }, [visibleUsers, q, roleF, lunchF, departmentF, loginF, now, t]);
  const filtering = roleF !== "all" || lunchF !== "all" || loginF !== "all" || !!departmentF || status !== "active" || !!q.trim();

  const name = (u: { firstName: string; lastName: string }) => `${u.lastName} ${u.firstName}`.trim();

  const submit = () =>
    start(async () => {
      if (!form) return;
      setError(null);
      const res = form.id ? await updateUser(form.id, form.v) : await createUser(form.v);
      if (!res.ok) return setError(res.error);
      if (!form.id && res.password) setSecret({ title: t("emp.created", { name: name(form.v) }), username: res.username!, password: res.password });
      setForm(null);
      router.refresh();
    });

  const confirmProfileAction = () => {
    if (!editedUser || !profileAction) return;
    start(async () => {
      const res = profileAction === "delete"
        ? await deleteUnusedUser(editedUser.id)
        : await setUserArchived(editedUser.id, profileAction === "archive");
      setProfileAction(null);
      if (!res.ok) return setError(res.error);
      setForm(null);
      if (profileAction === "restore") setStatus("inactive");
      router.refresh();
    });
  };

  const reset = (u: U) => {
    if (!confirm(t("emp.resetConfirm", { name: name(u) }))) return;
    start(async () => {
      const res = await resetPassword(u.id);
      if (res.ok && res.password) setSecret({ title: t("emp.newPassword", { name: name(u) }), username: res.username!, password: res.password });
    });
  };

  const selectCls = `${inputCls} pr-8 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%2364748b' stroke-width='2'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E")] bg-[right_0.75rem_center] bg-no-repeat`;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
          <input className={`${inputCls} pl-10`} placeholder={t("admin.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className={btn("primary", "md")} onClick={() => { setError(null); setForm({ id: null, v: empty }); }}>
          <Plus className="size-4" /> {t("emp.add")}
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5 lg:items-center">
        <select className={selectCls} value={roleF} onChange={(e) => setRoleF(e.target.value as Role | "all")} aria-label={t("emp.role")}>
          <option value="all">{t("ef.allRoles")}</option>
          {(["employee", "accounting", "admin", "caterer"] as Role[]).map((r) => (
            <option key={r} value={r}>{t(`role.${r}` as DictKey)}</option>
          ))}
        </select>
        <select className={selectCls} value={departmentF} onChange={(e) => setDepartmentF(e.target.value)} aria-label={t("emp.department")}>
          <option value="">{t("dept.all")}</option>
          {departments.map((department) => (
            <option key={department} value={departmentFilterValue(department)}>{departmentName(department, t)}</option>
          ))}
          <option value="unassigned">{t("dept.unassigned")}</option>
        </select>
        <select className={selectCls} value={lunchF} onChange={(e) => setLunchF(e.target.value as typeof lunchF)} aria-label={t("emp.lunch")}>
          <option value="all">{t("ef.lunchAll")}</option>
          <option value="yes">{t("ef.lunchYes")}</option>
          <option value="no">{t("ef.lunchNo")}</option>
          <option value="notes">{t("ef.lunchNotes")}</option>
        </select>
        <select className={selectCls} value={loginF} onChange={(e) => setLoginF(e.target.value as typeof loginF)} aria-label={t("emp.lastLogin")}>
          <option value="all">{t("ef.loginAll")}</option>
          <option value="never">{t("ef.loginNever")}</option>
          <option value="week">{t("ef.loginWeek")}</option>
          <option value="month">{t("ef.loginMonth")}</option>
        </select>
        <select className={selectCls} value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label={t("emp.status")}>
          <option value="active">{t("emp.active")}</option>
          <option value="inactive">{t("emp.inactive")}</option>
          <option value="archived">{t("emp.archived")}</option>
        </select>
      </div>
      <div className="flex items-center justify-between gap-2 px-1 text-xs text-slate-500">
        <span>{t("admin.showing", { n: list.length, total: visibleUsers.length })}</span>
        {filtering && (
          <button
            type="button"
            className="font-medium text-brand hover:underline"
            onClick={() => {
              setQ("");
              setRoleF("all");
              setLunchF("all");
              setDepartmentF("");
              setLoginF("all");
              setStatus("active");
            }}
          >
            {t("ef.clear")}
          </button>
        )}
      </div>

      <Card className="overflow-hidden">
        {/* Column headers (tablet and up) */}
        <div className={`hidden border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-semibold tracking-wide text-slate-500 uppercase md:grid ${COLS}`}>
          <span>{t("admin.name")}</span>
          <span>{t("emp.role")}</span>
          <span>{t("emp.department")}</span>
          <span>{t("emp.lunch")}</span>
          <span className="text-right">{t("emp.actions")}</span>
        </div>
        <ul className="divide-y divide-slate-100">
          {list.map((u) => (
            <li key={u.id} className={`px-4 py-3 ${u.active ? "" : "opacity-50"}`}>
              <div className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 ${COLS_MD}`}>
                <div className="col-start-1 row-start-1 min-w-0">
                  <p className="truncate font-medium text-slate-900">{name(u)}</p>
                  <p className="truncate text-xs text-slate-500">
                    <span className="font-mono">{u.username}</span>
                    {u.department && <span className="md:hidden"> · {departmentName(u.department, t)}</span>}
                  </p>
                  {(u.dietNote || !!u.dietRestrictions?.length) && (
                    <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900 ring-1 ring-amber-200 ring-inset">
                      <TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-600" />
                      <span>
                        <span className="font-semibold">{t("diet.short")}:</span> {formatDietRestrictions(u.dietRestrictions ?? [], u.dietNote, t)}
                      </span>
                    </p>
                  )}
                </div>
                {/* Phones: one wrapped line under the name. Tablet and up: three table cells. */}
                <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-2 md:contents">
                  <span className="text-sm text-slate-600 md:col-start-2 md:row-start-1">
                    {t(`role.${u.role}` as DictKey)}
                  </span>
                  <span className="hidden min-w-0 text-sm text-slate-600 [overflow-wrap:anywhere] md:col-start-3 md:row-start-1 md:block">
                    {departmentName(u.department, t)}
                  </span>
                  <span className="md:col-start-4 md:row-start-1">
                    {u.role === "caterer" || (isStaff(u.role) && !u.ordersMeals) ? (
                      <span className="hidden text-sm text-slate-300 md:inline">—</span>
                    ) : u.ordersMeals ? (
                      <span className="hidden items-center gap-1 text-sm text-slate-600 md:inline-flex">
                        <Check className="size-4 text-emerald-600" />
                        {t("emp.yes")}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-50 px-2 py-0.5 text-xs whitespace-nowrap text-slate-500 ring-1 ring-slate-200">{t("emp.noMeals")}</span>
                    )}
                  </span>
                </div>
                <div className="col-start-2 row-start-1 flex justify-end gap-1 md:col-start-5">
                  {u.id === meId || canManage(meRole, u.role) ? (
                    <>
                    <button
                      className={btn("ghost", "sm", "w-9 px-0")}
                      aria-label={t("emp.edit")}
                      title={t("emp.edit")}
                      onClick={() => {
                        setError(null);
                        setForm({
                          id: u.id,
                          v: {
                            firstName: u.firstName,
                            lastName: u.lastName,
                            department: departmentId(u.department) ?? u.department ?? "",
                            dietNote: u.dietNote ?? "",
                            role: u.role,
                            active: u.active,
                            ordersMeals: u.ordersMeals,
                          },
                        });
                      }}
                    >
                      <Pencil className="size-4" />
                    </button>
                    {!u.archivedAt && <button className={btn("ghost", "sm", "w-9 px-0")} aria-label={t("emp.resetPassword")} title={t("emp.resetPassword")} onClick={() => reset(u)} disabled={pending}>
                      <KeyRound className="size-4" />
                    </button>}
                    </>
                  ) : (
                    <span className="flex h-9 w-[76px] items-center justify-center text-slate-400" title={t("emp.adminOnly")}>
                      <Lock className="size-4" />
                    </span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {list.length === 0 && <p className="px-4 py-10 text-center text-sm text-slate-500">{t("admin.noResults")}</p>}
      </Card>

      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <FileKey2 className="size-8 shrink-0 text-brand" />
        <div className="flex-1">
          <p className="font-semibold text-slate-900">{t("emp.onboarding")}</p>
          <p className="text-sm text-slate-500">{t("emp.onboardingHint")}</p>
        </div>
        <form
          method="post"
          action="/api/export/credentials"
          onSubmit={(e) => {
            if (!confirm(t("emp.onboardingConfirm"))) e.preventDefault();
          }}
        >
          <button className={btn("secondary", "md", "w-full sm:w-auto")}>{t("emp.onboardingButton")}</button>
        </form>
      </Card>

      {form && (
        <Modal onClose={() => setForm(null)} title={form.id ? t("emp.edit") : t("emp.add")}>
          <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className="space-y-5 px-5 pb-4 sm:px-6">
              {/* Identity */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="f-first" className={labelCls}>{t("emp.firstName")}</label>
                    <input id="f-first" className={inputCls} value={form.v.firstName} onChange={(e) => setForm({ ...form, v: { ...form.v, firstName: e.target.value } })} autoFocus />
                  </div>
                  <div>
                    <label htmlFor="f-last" className={labelCls}>{t("emp.lastName")}</label>
                    <input id="f-last" className={inputCls} value={form.v.lastName} onChange={(e) => setForm({ ...form, v: { ...form.v, lastName: e.target.value } })} />
                  </div>
                </div>
                {form.v.firstName.trim() && (
                  <p className="text-xs text-slate-500">
                    {t("emp.usernamePreview")}: <span className="font-mono text-slate-700">{makeUsername(form.v.firstName, form.v.lastName)}</span>
                  </p>
                )}
                <div>
                  <label htmlFor="f-dept" className={labelCls}>{t("emp.department")}</label>
                  <select
                    id="f-dept"
                    className={inputCls}
                    value={form.v.department}
                    aria-describedby="f-dept-hint"
                    onChange={(e) => setForm({ ...form, v: { ...form.v, department: e.target.value } })}
                  >
                    <option value="">{t("dept.unassigned")}</option>
                    {legacyDepartment && <option value={legacyDepartment}>{legacyDepartment}</option>}
                    {DEPARTMENTS.map((id) => <option key={id} value={id}>{t(`dept.${id}`)}</option>)}
                  </select>
                  <p id="f-dept-hint" className="mt-1 text-xs text-slate-500">{t("dept.hint")}</p>
                </div>
                <div>
                  <label htmlFor="f-diet" className={labelCls}>{t("diet.label")}</label>
                  <input
                    id="f-diet"
                    className={inputCls}
                    value={form.v.dietNote}
                    maxLength={160}
                    placeholder={t("diet.placeholder")}
                    onChange={(e) => setForm({ ...form, v: { ...form.v, dietNote: e.target.value } })}
                  />
                  <p className="mt-1 text-xs text-slate-500">{t("diet.visibility")}</p>
                  {!!editedUser?.dietRestrictions?.length && (
                    <p className="mt-1 text-sm text-amber-800">{formatDietRestrictions(editedUser.dietRestrictions, null, t)}</p>
                  )}
                </div>
              </div>

              {/* Access */}
              <div className="space-y-3">
                <div>
                  <label htmlFor="f-role" className={labelCls}>{t("emp.role")}</label>
                  <select
                    id="f-role"
                    className={inputCls}
                    value={form.v.role}
                    disabled={form.id === meId || !!editedUser?.archivedAt}
                    onChange={(e) => setForm({ ...form, v: { ...form.v, role: e.target.value as Role } })}
                  >
                    {(form.id === meId ? [form.v.role] : manageableRoles(meRole)).map((r) => (
                      <option key={r} value={r}>{t(`role.${r}` as DictKey)}</option>
                    ))}
                  </select>
                </div>
                <div className="divide-y divide-slate-200 rounded-xl ring-1 ring-slate-200 ring-inset">
                  <SwitchRow
                    label={t("emp.active")}
                    hint={t(editedUser?.archivedAt ? "emp.restoreHint" : "emp.activeHint")}
                    checked={form.v.active}
                    disabled={form.id === meId || !!editedUser?.archivedAt}
                    onChange={(active) => setForm({ ...form, v: { ...form.v, active } })}
                  />
                  {form.v.role !== "caterer" && (
                    <SwitchRow
                      label={t("emp.ordersMeals")}
                      hint={t("emp.ordersMealsHint")}
                      checked={form.v.ordersMeals}
                      onChange={(ordersMeals) => setForm({ ...form, v: { ...form.v, ordersMeals } })}
                    />
                  )}
                </div>
                {form.id === meId && <p className="text-xs text-slate-500">{t("emp.selfLocked")}</p>}
                {form.id !== meId && meRole !== "admin" && <p className="text-xs text-slate-500">{t("emp.rolesLimited")}</p>}
              </div>

              {editedUser && editedUser.id !== meId && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btn("secondary", "sm")} disabled={pending}
                    onClick={() => setProfileAction(editedUser.archivedAt ? "restore" : "archive")}>
                    <Archive className="size-4" />
                    {t(editedUser.archivedAt ? "emp.restoreProfile" : "emp.archiveProfile")}
                  </button>
                  {editedUser.unused && (
                    <button type="button" className={btn("destructive", "sm")} disabled={pending}
                      onClick={() => setProfileAction("delete")}>
                      <Trash2 className="size-4" />
                      {t("emp.deleteProfile")}
                    </button>
                  )}
                </div>
              )}
              {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{t(error as DictKey)}</p>}
            </div>
            <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-200 bg-card px-5 py-3 sm:px-6">
              <button type="button" className={btn("secondary", "md")} onClick={() => setForm(null)}>{t("emp.cancel")}</button>
              <button type="submit" className={btn("primary", "md", "sm:min-w-28")} disabled={pending}>
                {pending && <LoaderCircle className="size-4 animate-spin" />}
                {t("emp.save")}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {profileAction && editedUser && (
        <Modal
          onClose={() => setProfileAction(null)}
          title={t(profileActions[profileAction].label)}
          busy={pending}
        >
          <div className="space-y-4 px-5 pb-5 sm:px-6">
            <p className="text-sm text-slate-600">
              {t(profileActions[profileAction].confirm, { name: name(editedUser) })}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus className={btn("secondary", "md")} disabled={pending} onClick={() => setProfileAction(null)}>{t("emp.cancel")}</button>
              <button type="button" className={btn(profileAction === "delete" ? "destructive" : "primary", "md")} disabled={pending} onClick={confirmProfileAction}>
                {t(profileActions[profileAction].label)}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {secret && (
        <Modal onClose={() => setSecret(null)} title={secret.title}>
          <div className="px-5 pb-5 sm:px-6">
            <SecretView username={secret.username} password={secret.password} />
            <p className="mt-4 flex gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              {t("emp.newPasswordHint")}
            </p>
            <button className={btn("primary", "md", "mt-5 w-full")} onClick={() => setSecret(null)}>{t("close")}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function SecretView({ username, password }: { username: string; password: string }) {
  const { t } = useT();
  return (
    <div className="space-y-3">
      <SecretField label={t("login.username")} value={username} />
      <SecretField label={t("login.password")} value={password} large />
    </div>
  );
}

function SecretField({ label, value, large = false }: { label: string; value: string; large?: boolean }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
      <div className="flex items-center gap-2 rounded-xl bg-slate-50 py-1.5 pr-1.5 pl-3.5 ring-1 ring-slate-200 ring-inset">
        <span className={`min-w-0 flex-1 truncate font-mono font-semibold text-slate-900 select-all ${large ? "text-lg" : "text-base"}`}>{value}</span>
        <button
          type="button"
          className={btn("secondary", "sm", "shrink-0")}
          onClick={() =>
            navigator.clipboard?.writeText(value).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
          }
        >
          {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
          <span className="hidden sm:inline">{copied ? t("copied") : t("copy")}</span>
        </button>
      </div>
    </div>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-3 px-3.5 py-3 text-left disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
      <span className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-brand" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}

function Modal({ title, onClose, children, busy = false }: { title: string; onClose: () => void; children: React.ReactNode; busy?: boolean }) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-2xl bg-card text-slate-900 shadow-xl ring-1 ring-slate-200 backdrop:bg-ink/50"
      onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      onClick={(e) => { if (!busy && e.target === e.currentTarget) e.currentTarget.close(); }}
    >
      <div className="mb-4 flex items-center justify-between gap-3 px-5 pt-4 sm:px-6">
        <h2 id={titleId} className="text-lg leading-snug font-bold text-slate-900">{title}</h2>
        <button type="button" className="flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" disabled={busy} onClick={() => ref.current?.close()} aria-label={t("close")}>
          <X className="size-5" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
