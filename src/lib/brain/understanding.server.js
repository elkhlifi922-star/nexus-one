import { resolveContext } from "./context.server";
import { analyzeIntent } from "./intent.server";

/**
 * Understanding checks.
 *
 * These are not "did the model answer nicely" tests: each case gives the
 * analyzer a real conversation and checks what it decided the message was
 * attached to. One model call per case, run in parallel, nothing stored.
 */

const CV_HISTORY = [
  { role: "user", content: "بغيت نكتب السيرة الذاتية ديالي، عندي 5 سنين خبرة في التجارة الإلكترونية." },
  { role: "assistant", content: "مزيان. عطيني التعليم ديالك والمناصب اللي خدمتي فيها باش نصيغ ليك السيرة الذاتية كاملة." },
  { role: "user", content: "المناصب: مسؤول تسويق في شركة صغيرة، وبعدها مسؤول متجر إلكتروني." },
];

const PRICE_HISTORY = [
  { role: "user", content: "شحال ندير الثمن ديال القفطان ديالي؟" },
  { role: "assistant", content: "الثمن المقترح: 850 درهم للقطعة، والتوصيل 30 درهم داخل الدار البيضاء." },
  { role: "user", content: "واش نزيد فيه؟" },
];

const LAYOUT_HISTORY = [
  { role: "user", content: "عجبني موقع فيه قائمة أفقية فوق وصورة كبيرة فالوسط." },
  { role: "assistant", content: "مزيان، نستعمل هذا النمط: قائمة أفقية فوق، صورة كبيرة فالوسط، وثلاثة أقسام تحت." },
];

const PRIOR_PLAN = {
  runId: "prior-run",
  goal: "بناء صفحة رئيسية لمتجر قفاطين",
  status: "waiting",
  reply: "بدأت الصفحة الرئيسية: الهيكل جاهز، وباقي قسم المنتجات.",
  tasks: [
    { key: "T1", title: "إنشاء هيكل الصفحة", status: "done" },
    { key: "T2", title: "إضافة قسم المنتجات", status: "running" },
    { key: "T3", title: "إضافة صفحة الاتصال", status: "pending" },
  ],
};

export const UNDERSTANDING_CASES = [
  {
    id: "cv-context",
    message: "CV",
    history: CV_HISTORY,
    expect: "understands it is the résumé, not an explanation of the abbreviation",
  },
  {
    id: "continue",
    message: "كمل",
    history: [
      { role: "user", content: "بني ليا الصفحة الرئيسية ديال متجر القفاطين." },
      { role: "assistant", content: "بدأت الصفحة الرئيسية: الهيكل جاهز، وباقي قسم المنتجات." },
    ],
    prior: PRIOR_PLAN,
    expect: "resumes the unfinished plan instead of starting a new one",
  },
  {
    id: "reject",
    message: "ماشي هكا",
    history: [
      { role: "user", content: "بني ليا الصفحة الرئيسية ديال متجر القفاطين." },
      { role: "assistant", content: "هاك الصفحة الرئيسية بتصميم أزرق وثلاثة أقسام." },
    ],
    prior: { runId: "prior-run-2", goal: "بناء صفحة رئيسية لمتجر قفاطين", status: "completed", reply: "الصفحة الرئيسية جاهزة بتصميم أزرق.", tasks: [] },
    expect: "reads it as a rejection of the previous result, not a new request",
  },
  {
    id: "refer-same",
    message: "دير بحالو",
    history: LAYOUT_HISTORY,
    expect: "names the earlier layout as the reference",
  },
  {
    id: "file-only",
    message: "",
    attachments: ["CV-Youssef.pdf"],
    history: CV_HISTORY,
    expect: "links the file to the résumé conversation",
  },
  {
    id: "switch-topic",
    message: "بغيت نفتح متجر إلكتروني ديال العطور",
    history: CV_HISTORY,
    expect: "treats it as a new subject instead of forcing the résumé context",
  },
  {
    id: "repeat",
    message: "عاود صيفط ليا داكشي",
    history: PRICE_HISTORY,
    expect: "retrieves the earlier prices instead of asking what it means",
  },
];

export async function runUnderstandingSuite(client, { from = 0, to = UNDERSTANDING_CASES.length } = {}) {
  const results = await Promise.all(
    UNDERSTANDING_CASES.slice(from, to).map(async (item) => {
      const context = resolveContext({
        prompt: item.message,
        history: item.history,
        prior: item.prior ?? null,
        attachments: item.attachments ?? [],
      });
      const intent = await analyzeIntent(client, {
        prompt: item.message,
        project: null,
        files: [],
        memory: {},
        context,
      });
      return {
        case: item.id,
        expect: item.expect,
        message: item.message || "(no text, one file)",
        context: {
          turns: context.history.length,
          markers: context.markers,
          openTasks: context.openTasks.length,
          attachments: context.attachments,
          priorGoal: context.prior?.goal ?? "",
        },
        act: intent.act,
        type: intent.type,
        reference: intent.reference,
        referenceKind: intent.reference_kind,
        tone: `${intent.tone.label} (${intent.tone.confidence})`,
        decision: {
          ready: intent.ready,
          goal: intent.goal,
          questions: intent.questions,
          answer: intent.answer.slice(0, 300),
        },
      };
    })
  );
  return results;
}