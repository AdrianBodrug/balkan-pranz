"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, Check, ChevronDown, CircleAlert, Plus, Send, Trash2 } from "lucide-react";
import type { AppSettings, OrderEmailCopy } from "@/lib/settings";
import { addDays, formatDate, formatDateTime, formatWeekRange } from "@/lib/dates";
import { MEAL_OPTIONS } from "@/lib/meals";
import type { DictKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";
import { addClosedDay, removeClosedDay, saveDeadline, saveOrderEmail, saveOrderEmailCopy, savePrices, saveWeekOverride, sendOrdersNow, sendTestPush } from "@/app/actions/settings";
import { LANGS, makeT, type Lang } from "@/lib/i18n";
import { OptionDot } from "@/components/meal-visual";
import { btn, Card, inputCls, labelCls } from "@/components/ui";

type Props = {
  settings: AppSettings;
  canEditEmailCopy: boolean;
  overrides: { weekStart: string; deadline: string }[];
  closed: { date: string; label: string }[];
  weeks: string[];
  push: { configured: boolean; people: { id: number; name: string; devices: number }[] };
  mail: { configured: boolean; weeks: string[]; sent: Record<string, string | null>; defaultWeek: string };
};

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <details className="group/settings-section">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-offset-[-3px] sm:px-5 [&::-webkit-details-marker]:hidden">
          {title}
          <ChevronDown className="size-4 shrink-0 text-slate-400 transition-transform group-open/settings-section:rotate-180" aria-hidden="true" />
        </summary>
        <div className="border-t border-slate-100 p-4 sm:p-5">
          {hint && <p className="mb-4 text-sm text-slate-500">{hint}</p>}
          {children}
        </div>
      </details>
    </Card>
  );
}

function SaveButton({ onClick, pending, done }: { onClick: () => void; pending: boolean; done: boolean }) {
  const { t } = useT();
  return (
    <button className={btn("primary", "md")} onClick={onClick} disabled={pending}>
      {done && <Check className="size-4" />}
      {done ? t("set.saved") : t("set.save")}
    </button>
  );
}

export function SettingsClient({ settings, canEditEmailCopy, overrides, closed, weeks, mail, push }: Props) {
  const { t, lang } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const run = (key: string, fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      setDone(key);
      router.refresh();
      setTimeout(() => setDone(null), 1800);
    });

  // deadline
  const [daysBefore, setDaysBefore] = useState(settings.deadlineDaysBefore);
  const [time, setTime] = useState(settings.deadlineTime);
  // Weekday names for "days before Monday": 1 = Sunday … 7 = previous Monday
  const sampleMonday = "2026-11-09";
  // prices
  const [prices, setPrices] = useState(settings.prices);
  // override
  const [ovWeek, setOvWeek] = useState(weeks[1]);
  const [ovDate, setOvDate] = useState(addDays(weeks[1], -1));
  const [ovTime, setOvTime] = useState("20:00");
  // closed days
  const [cDate, setCDate] = useState("");
  const [cLabel, setCLabel] = useState("");
  // orders email
  const [mailTo, setMailTo] = useState(() =>
    (settings.orderEmailTo.length ? settings.orderEmailTo : [""]).map((value, id) => ({ id, value })),
  );
  const nextRecipientId = useRef(mailTo.length);
  const recipientToFocus = useRef<number | null>(null);
  const [mailLang, setMailLang] = useState<Lang>(settings.orderEmailLang);
  const [mailCopyDrafts, setMailCopyDrafts] = useState(settings.orderEmailCopy);
  const mailCopy = mailCopyDrafts[mailLang] ?? { subject: "", intro: "", footer: "" };
  const mailDefaults = makeT(mailLang);
  const [mailCopyStatus, setMailCopyStatus] = useState<"saved" | "error" | null>(null);
  function editMailCopy(field: keyof OrderEmailCopy, value: string) {
    setMailCopyDrafts((drafts) => ({ ...drafts, [mailLang]: { ...mailCopy, ...drafts[mailLang], [field]: value } }));
    setMailCopyStatus(null);
  }
  const [mailErr, setMailErr] = useState(false);
  const [sendWeek, setSendWeek] = useState(mail.defaultWeek);
  const [sendMsg, setSendMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const sentAt = mail.sent[sendWeek];
  // test notification
  const [pushTo, setPushTo] = useState<number | "">(push.people[0]?.id ?? "");
  const [pushMsg, setPushMsg] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <div className="space-y-2">
      <Section title={t("set.deadline")} hint={t("set.deadlineHint")}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-40 flex-1">
            <label className={labelCls}>{t("set.daysBefore")}</label>
            <select className={inputCls} value={daysBefore} onChange={(e) => setDaysBefore(Number(e.target.value))}>
              {[7, 6, 5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {formatDate(addDays(sampleMonday, -n), lang, { weekday: "long" })}
                </option>
              ))}
            </select>
          </div>
          <div className="w-32">
            <label className={labelCls}>{t("set.time")}</label>
            <input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <SaveButton pending={pending} done={done === "deadline"} onClick={() => run("deadline", () => saveDeadline(daysBefore, time))} />
        </div>
      </Section>

      <Section title={t("set.weekOverride")} hint={t("set.weekOverrideHint")}>
        {overrides.length > 0 && (
          <ul className="mb-4 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
            {overrides.map((o) => (
              <li key={o.weekStart} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                <span className="flex-1">
                  <span className="font-medium text-slate-900">{formatWeekRange(o.weekStart, lang)}</span>
                  <span className="text-slate-500"> → {formatDateTime(o.deadline, lang)}</span>
                </span>
                <button className={btn("ghost", "sm")} aria-label={t("set.remove")} onClick={() => run("ov", () => saveWeekOverride(o.weekStart, null))}>
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-52 flex-1">
            <label className={labelCls}>{t("set.week")}</label>
            <select className={inputCls} value={ovWeek} onChange={(e) => { setOvWeek(e.target.value); setOvDate(addDays(e.target.value, -1)); }}>
              {weeks.map((w) => (
                <option key={w} value={w}>{formatWeekRange(w, lang)}</option>
              ))}
            </select>
          </div>
          <div className="w-44">
            <label className={labelCls}>{t("set.newDeadline")}</label>
            <input type="date" className={inputCls} value={ovDate} onChange={(e) => setOvDate(e.target.value)} />
          </div>
          <div className="w-32">
            <label className={labelCls}>{t("set.time")}</label>
            <input type="time" className={inputCls} value={ovTime} onChange={(e) => setOvTime(e.target.value)} />
          </div>
          <SaveButton pending={pending} done={done === "ovs"} onClick={() => run("ovs", () => saveWeekOverride(ovWeek, `${ovDate}T${ovTime}`))} />
        </div>
      </Section>

      <Section title={t("set.closedDays")} hint={t("set.closedDaysHint")}>
        {closed.length > 0 ? (
          <ul className="mb-4 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
            {closed.map((c) => (
              <li key={c.date} className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                <span className="flex-1">
                  <span className="font-medium text-slate-900 first-letter:uppercase">{formatDate(c.date, lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
                  {c.label && <span className="text-slate-500"> · {c.label}</span>}
                </span>
                <button className={btn("ghost", "sm")} aria-label={t("set.remove")} onClick={() => run("cd", () => removeClosedDay(c.date))}>
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-sm text-slate-400">{t("set.none")}</p>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44">
            <label className={labelCls}>{t("set.date")}</label>
            <input type="date" className={inputCls} value={cDate} onChange={(e) => setCDate(e.target.value)} />
          </div>
          <div className="min-w-40 flex-1">
            <label className={labelCls}>{t("set.label")}</label>
            <input className={inputCls} value={cLabel} onChange={(e) => setCLabel(e.target.value)} />
          </div>
          <button
            className={btn("primary", "md")}
            disabled={!cDate || pending}
            onClick={() => run("cda", async () => { await addClosedDay(cDate, cLabel); setCDate(""); setCLabel(""); })}
          >
            {t("set.add")}
          </button>
        </div>
      </Section>

      <Section title={t("mail.title")} hint={t("mail.hint")}>
        {!mail.configured && (
          <p className="mb-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
            <CircleAlert className="mt-0.5 size-4 shrink-0" /> {t("mail.notConfigured")}
          </p>
        )}
        <fieldset className="mb-4 min-w-0 space-y-2">
          <legend className={labelCls}>{t("mail.to")}</legend>
          {mailTo.map(({ id, value }, index) => (
            <div key={id} className="flex items-center gap-2">
              <input
                ref={(input) => {
                  if (input && recipientToFocus.current === id) {
                    input.focus();
                    recipientToFocus.current = null;
                  }
                }}
                className={`${inputCls} min-w-0 flex-1`}
                type="email"
                autoComplete="off"
                aria-label={t("mail.recipient", { n: index + 1 })}
                placeholder="catering@example.md"
                value={value}
                onChange={(e) => {
                  const value = e.target.value;
                  setMailTo((rows) => rows.map((row) => row.id === id ? { ...row, value } : row));
                  setMailErr(false);
                }}
              />
              {mailTo.length > 1 && (
                <button
                  type="button"
                  className={btn("ghost", "md", "size-11 shrink-0 px-0")}
                  aria-label={`${t("set.remove")} · ${t("mail.recipient", { n: index + 1 })}`}
                  onClick={() => {
                    recipientToFocus.current = (mailTo[index + 1] ?? mailTo[index - 1]).id;
                    setMailTo((rows) => rows.filter((row) => row.id !== id));
                    setMailErr(false);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className={btn("secondary", "sm")}
            disabled={mailTo.length >= 10}
            onClick={() => {
              const id = nextRecipientId.current++;
              recipientToFocus.current = id;
              setMailTo((rows) => [...rows, { id, value: "" }]);
            }}
          >
            <Plus className="size-4" aria-hidden="true" /> {t("mail.addRecipient")}
          </button>
        </fieldset>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-32">
            <label className={labelCls}>{t("mail.lang")}</label>
            <select className={inputCls} value={mailLang} onChange={(e) => { setMailLang(e.target.value as Lang); setMailCopyStatus(null); }}>
              {LANGS.map((l) => (
                <option key={l} value={l}>{l.toUpperCase()}</option>
              ))}
            </select>
          </div>
          <SaveButton
            pending={pending}
            done={done === "mail"}
            onClick={() =>
              start(async () => {
                const r = await saveOrderEmail(mailTo.map(({ value }) => value), mailLang);
                if (!r.ok) return setMailErr(true);
                setDone("mail");
                router.refresh();
                setTimeout(() => setDone(null), 1800);
              })
            }
          />
        </div>
        {mailErr && <p role="alert" className="mt-2 text-sm text-red-600">{t("mail.invalid")}</p>}

        {canEditEmailCopy && (
          <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">{t("mail.copyTitle", { lang: mailLang.toUpperCase() })}</h3>
            <p className="text-xs text-slate-500">{t("mail.copyHint")}</p>
            <label className="block">
              <span className={labelCls}>{t("mail.copySubject")}</span>
              <input className={inputCls} maxLength={200} value={mailCopy.subject}
                placeholder={mailDefaults("mail.ordersSubject")} onChange={(e) => editMailCopy("subject", e.target.value)} />
            </label>
            <label className="block">
              <span className={labelCls}>{t("mail.copyIntro")}</span>
              <textarea className={inputCls.replace("h-11", "min-h-24 py-2")} maxLength={2000} value={mailCopy.intro}
                placeholder={mailDefaults("mail.ordersIntro")} onChange={(e) => editMailCopy("intro", e.target.value)} />
            </label>
            <label className="block">
              <span className={labelCls}>{t("mail.copyFooter")}</span>
              <textarea className={inputCls.replace("h-11", "min-h-16 py-2")} maxLength={500} value={mailCopy.footer}
                placeholder={mailDefaults("mail.ordersFooter")} onChange={(e) => editMailCopy("footer", e.target.value)} />
            </label>
            <button type="button" className={btn("secondary", "md")} disabled={pending} onClick={() => start(async () => {
              const result = await saveOrderEmailCopy(mailLang, mailCopy);
              setMailCopyStatus(result.ok ? "saved" : "error");
            })}>
              {t("mail.copySave")}
            </button>
            {mailCopyStatus && <p role="status" className="text-sm">{t(mailCopyStatus === "saved" ? "set.saved" : "error")}</p>}
          </div>
        )}

        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="mb-2 text-sm text-slate-600">{t("mail.sendNowHint")}</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-52 flex-1">
              <label className={labelCls}>{t("set.week")}</label>
              <select className={inputCls} value={sendWeek} onChange={(e) => { setSendWeek(e.target.value); setSendMsg(null); }}>
                {mail.weeks.map((w) => (
                  <option key={w} value={w}>{formatWeekRange(w, lang)}</option>
                ))}
              </select>
            </div>
            <button
              className={btn("secondary", "md")}
              disabled={pending || !mail.configured || settings.orderEmailTo.length === 0}
              onClick={() =>
                start(async () => {
                  const r = await sendOrdersNow(sendWeek);
                  setSendMsg(r.ok ? { ok: true, text: t("mail.sent", { to: r.to.join(", ") }) } : { ok: false, text: t("mail.sendFailed") });
                  router.refresh();
                })
              }
            >
              <Send className="size-4" /> {t("mail.sendNow")}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {sentAt ? t("mail.lastSent", { when: new Date(sentAt).toLocaleString(lang === "en" ? "en-GB" : lang === "ru" ? "ru-RU" : "ro-MD", { timeZone: "Europe/Chisinau", dateStyle: "medium", timeStyle: "short" }) }) : t("mail.neverSent")}
          </p>
          {sendMsg && <p className={`mt-2 text-sm ${sendMsg.ok ? "text-emerald-700" : "text-red-600"}`}>{sendMsg.text}</p>}
        </div>
      </Section>

      <Section title={t("pt.title")} hint={t("pt.hint")}>
        {!push.configured ? (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
            <CircleAlert className="mt-0.5 size-4 shrink-0" /> {t("pt.notConfigured")}
          </p>
        ) : push.people.length === 0 ? (
          <p className="text-sm text-slate-500">{t("pt.none")}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-52 flex-1">
                <label className={labelCls}>{t("pt.person")}</label>
                <select className={inputCls} value={pushTo} onChange={(e) => { setPushTo(Number(e.target.value)); setPushMsg(null); }}>
                  {push.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {t(p.devices === 1 ? "pt.deviceOne" : "pt.devices", { n: p.devices })}
                    </option>
                  ))}
                </select>
              </div>
              <button
                className={btn("secondary", "md")}
                disabled={pending || pushTo === ""}
                onClick={() =>
                  start(async () => {
                    const r = await sendTestPush(Number(pushTo)).catch(() => ({ ok: false, devices: 0, kind: "thanks" as const }));
                    setPushMsg(
                      r.ok
                        ? { ok: true, text: `${t(r.devices === 1 ? "pt.sentOne" : "pt.sent", { n: r.devices })} · ${t(r.kind === "reminder" ? "pt.kindReminder" : "pt.kindThanks")}` }
                        : { ok: false, text: t("pt.failed") },
                    );
                    router.refresh();
                  })
                }
              >
                <BellRing className="size-4" /> {t("pt.send")}
              </button>
            </div>
          </>
        )}
        {pushMsg && <p className={`mt-2 text-sm ${pushMsg.ok ? "text-emerald-700" : "text-red-600"}`}>{pushMsg.text}</p>}
      </Section>

      <Section title={t("set.prices")} hint={t("set.pricesHint")}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {MEAL_OPTIONS.map((o) => (
            <div key={o}>
              <label className={`${labelCls} flex items-center gap-1.5`}><OptionDot option={o} />{t(`opt.${o}` as DictKey)}</label>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                className={inputCls}
                value={prices[o] || ""}
                placeholder="0"
                onChange={(e) => setPrices({ ...prices, [o]: Number(e.target.value) })}
              />
            </div>
          ))}
        </div>
        <div className="mt-3 flex justify-end">
          <SaveButton pending={pending} done={done === "prices"} onClick={() => run("prices", () => savePrices(prices))} />
        </div>
      </Section>
    </div>
  );
}
