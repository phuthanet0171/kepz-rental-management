"use client";

/**
 * ตัวแก้เนื้อหาสัญญาแบบเห็นภาพ: พิมพ์เหมือนเอกสารทั่วไป ข้อมูลที่ระบบเติมให้เป็น "ป้ายสีเหลือง"
 * ผู้ใช้ไม่ต้องพิมพ์ {ชื่อช่อง} เอง กด "ใส่ข้อมูลอัตโนมัติ" แล้วเลือก
 *
 * เก็บเป็นข้อความแม่แบบรูปแบบเดิม (# ชื่อสัญญา / ## หัวข้อ / **ตัวหนา** / {ช่องข้อมูล}) ทีละบรรทัด
 * แต่ละบรรทัดเป็นกล่องแก้ไขของตัวเอง (contentEditable) Enter = ขึ้นบรรทัดใหม่ · Backspace ต้นบรรทัด = รวมกับบรรทัดบน
 */

import clsx from "clsx";
import { Bold, Heading, Pilcrow, Plus, Type } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Sheet } from "@/components/ui/client";
import { ALL_FIELDS, FIELD_GROUPS } from "@/lib/contract-template";

type Kind = "title" | "heading" | "para";
type Line = { id: string; kind: Kind; text: string; v: number; html?: string };

const FIELD_RE = /\{([^{}\n]{1,40})\}/g;
const ITEM_RE = /^(\(.{1,4}\)|-|\d{1,2}[.)])\s/;
const MARK = '<span data-caret=""></span>';

let seq = 0;
const nid = () => `l${++seq}`;

function parseLines(t: string): Line[] {
  const lines = t
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((raw): Line => {
      const s = raw.trim();
      if (s.startsWith("## ")) return { id: nid(), kind: "heading", text: s.slice(3).trim(), v: 0 };
      if (s.startsWith("# ")) return { id: nid(), kind: "title", text: s.slice(2).trim(), v: 0 };
      return { id: nid(), kind: "para", text: s, v: 0 };
    });
  return lines.length ? lines : [{ id: nid(), kind: "para", text: "", v: 0 }];
}

function toTemplate(lines: Line[]) {
  return lines
    .map((l) => (l.kind === "title" ? `# ${l.text}` : l.kind === "heading" ? `## ${l.text}` : l.text))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function chipHtml(key: string) {
  const bad = !ALL_FIELDS.has(key);
  return `<span class="kz-chip${bad ? " kz-chip-bad" : ""}" contenteditable="false" data-f="${esc(key)}">${esc(key)}</span>`;
}

/** ข้อความแม่แบบ 1 บรรทัด → HTML ในกล่องแก้ไข */
function toHtml(text: string) {
  return text
    .split("**")
    .map((seg, i) => {
      let out = "";
      let last = 0;
      for (const m of seg.matchAll(FIELD_RE)) {
        out += esc(seg.slice(last, m.index)) + chipHtml(m[1].trim());
        last = m.index + m[0].length;
      }
      out += esc(seg.slice(last));
      return i % 2 === 1 && out ? `<b>${out}</b>` : out;
    })
    .join("");
}

/** HTML ในกล่องแก้ไข → ข้อความแม่แบบ */
function serialize(node: Node): string {
  let out = "";
  node.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) {
      out += (n.textContent ?? "").replace(/[​\n\r]/g, "").replace(/ /g, " ");
      return;
    }
    if (!(n instanceof HTMLElement)) return;
    if (n.dataset.f) {
      out += `{${n.dataset.f}}`;
      return;
    }
    if (n.dataset.caret !== undefined || n.tagName === "BR") return;
    const inner = serialize(n);
    const bold = n.tagName === "B" || n.tagName === "STRONG" || Number(n.style.fontWeight) >= 600 || n.style.fontWeight === "bold";
    out += bold && inner.trim() ? `**${inner}**` : inner;
  });
  return out.replace(/\*\*\*\*/g, "");
}

function fragText(frag: DocumentFragment) {
  const d = document.createElement("div");
  d.appendChild(frag);
  return serialize(d);
}

/** ข้อความก่อน / หลังเคอร์เซอร์ในบรรทัดนี้ (ลบส่วนที่เลือกไว้ทิ้งก่อน) */
function splitAtCaret(el: HTMLElement): [string, string] | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!el.contains(r.startContainer) || !el.contains(r.endContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(el);
  before.setEnd(r.startContainer, r.startOffset);
  const after = document.createRange();
  after.selectNodeContents(el);
  after.setStart(r.endContainer, r.endOffset);
  return [fragText(before.cloneContents()), fragText(after.cloneContents())];
}

function placeCaret(el: HTMLElement, at: "start" | "end" | "mark") {
  el.focus({ preventScroll: true });
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  const mark = at === "mark" ? el.querySelector("[data-caret]") : null;
  if (mark) {
    r.setStartBefore(mark);
    mark.remove();
  } else {
    r.selectNodeContents(el);
    r.collapse(at === "start");
  }
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
  el.scrollIntoView({ block: "nearest" });
}

const EditableLine = memo(function EditableLine({
  line,
  setRef,
  onLayout,
  onInput,
  onKeyDown,
  onPaste,
  onFocus,
}: {
  line: Line;
  setRef: (id: string, el: HTMLDivElement | null) => void;
  onLayout: (id: string, el: HTMLDivElement) => void;
  onInput: (id: string, el: HTMLDivElement) => void;
  onKeyDown: (id: string, e: React.KeyboardEvent<HTMLDivElement>) => void;
  onPaste: (id: string, e: React.ClipboardEvent<HTMLDivElement>) => void;
  onFocus: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  // เขียน HTML เฉพาะตอนเริ่ม และตอนที่ระบบแก้บรรทัดเอง (แยก/รวมบรรทัด วาง) ไม่ใช่ทุกครั้งที่พิมพ์ (เคอร์เซอร์จะกระโดด)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = line.html ?? toHtml(line.text);
    onLayout(line.id, el);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- เขียนใหม่เมื่อเวอร์ชันของบรรทัดเปลี่ยนเท่านั้น
  }, [line.v]);

  const item = line.kind === "para" && ITEM_RE.test(line.text);
  return (
    <div
      ref={(el) => {
        ref.current = el;
        setRef(line.id, el);
      }}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={line.kind === "title" ? "ชื่อสัญญา" : line.kind === "heading" ? "หัวข้อ" : "ข้อความ"}
      data-kind={line.kind}
      data-empty={line.text === "" || undefined}
      onInput={() => ref.current && onInput(line.id, ref.current)}
      onKeyDown={(e) => onKeyDown(line.id, e)}
      onPaste={(e) => onPaste(line.id, e)}
      onFocus={() => onFocus(line.id)}
      className={clsx(
        "kz-line min-h-[1.9em] rounded-md px-2 py-0.5 outline-none focus:bg-brand-soft/40",
        line.kind === "title" && "text-center text-lg font-bold",
        line.kind === "heading" && "mt-2 border-l-4 border-brand bg-canvas font-bold",
        item && "pl-8 -indent-6",
      )}
    />
  );
});

export function ContractBlockEditor({
  value,
  version,
  onChange,
  samples,
  groups = FIELD_GROUPS,
}: {
  value: string;
  /** เปลี่ยนค่านี้เมื่อแทนที่เนื้อหาทั้งฉบับจากภายนอก (สลับหมวด คืนค่าเดิม) */
  version: string;
  onChange: (template: string) => void;
  /** ตัวอย่างค่าของแต่ละช่อง แสดงในรายการให้เลือก */
  samples: Record<string, string>;
  /** ช่องข้อมูลที่เลือกใส่ได้ (สัญญารายเดือน / สัญญาเช่ารายวัน) */
  groups?: { title: string; fields: string[] }[];
}) {
  const [lines, setLines] = useState<Line[]>(() => parseLines(value));
  const [focused, setFocused] = useState<string | null>(null);
  const refs = useRef(new Map<string, HTMLDivElement>());
  const pending = useRef<{ id: string; at: "start" | "end" | "mark" } | null>(null);
  const lastRange = useRef<{ id: string; range: Range } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef(lines);
  const [prevVersion, setPrevVersion] = useState(version);

  // แทนที่เนื้อหาทั้งฉบับ (สลับหมวด / คืนค่าแม่แบบเดิม)
  if (prevVersion !== version) {
    setPrevVersion(version);
    setLines(parseLines(value));
  }

  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  const commit = useCallback(
    (next: Line[]) => {
      linesRef.current = next;
      setLines(next);
      onChange(toTemplate(next));
    },
    [onChange],
  );

  const setRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) refs.current.set(id, el);
    else refs.current.delete(id);
  }, []);

  const onLayout = useCallback((id: string, el: HTMLDivElement) => {
    if (pending.current?.id === id) {
      placeCaret(el, pending.current.at);
      pending.current = null;
    }
  }, []);

  /** เขียนบรรทัดใหม่ทั้งชุด แล้วพาเคอร์เซอร์ไปที่ตำแหน่งที่ต้องการ */
  const rewrite = (next: Line[], focus: { id: string; at: "start" | "end" | "mark" }) => {
    pending.current = focus;
    commit(next);
  };

  const onInput = useCallback(
    (id: string, el: HTMLDivElement) => {
      const text = serialize(el);
      commit(linesRef.current.map((l) => (l.id === id ? { ...l, text } : l)));
    },
    [commit],
  );

  // จำตำแหน่งเคอร์เซอร์ล่าสุด เพื่อใส่ข้อมูลอัตโนมัติตรงนั้น (ปุ่มและหน้าต่างเลือกทำให้กล่องแก้ไขหลุดโฟกัส)
  useEffect(() => {
    const onSel = () => {
      const sel = window.getSelection();
      if (!sel?.rangeCount) return;
      const r = sel.getRangeAt(0);
      for (const [id, el] of refs.current) {
        if (el.contains(r.startContainer)) {
          lastRange.current = { id, range: r.cloneRange() };
          return;
        }
      }
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  const onKeyDown = useCallback(
    (id: string, e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.nativeEvent.isComposing) return;
      const cur = linesRef.current;
      const i = cur.findIndex((l) => l.id === id);
      const el = refs.current.get(id);
      if (i < 0 || !el) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        document.execCommand("bold");
        onInput(id, el);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const parts = splitAtCaret(el);
        if (!parts) return;
        const [before, after] = parts;
        const line = cur[i];
        // Enter ท้ายหัวข้อ = บรรทัดถัดไปเป็นข้อความปกติ
        const fresh: Line = { id: nid(), kind: "para", text: after, v: 0 };
        const next = [...cur.slice(0, i), { ...line, text: before, v: line.v + 1, html: undefined }, fresh, ...cur.slice(i + 1)];
        rewrite(next, { id: fresh.id, at: "start" });
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        const sel = window.getSelection();
        if (!sel?.isCollapsed) return;
        const parts = splitAtCaret(el);
        if (!parts) return;
        const [before, after] = parts;
        if (e.key === "Backspace" && before === "") {
          e.preventDefault();
          const line = cur[i];
          // ต้นหัวข้อ: เปลี่ยนเป็นข้อความปกติก่อน
          if (line.kind !== "para") {
            commit(cur.map((l) => (l.id === id ? { ...l, kind: "para" } : l)));
            return;
          }
          if (i === 0) return;
          const prev = cur[i - 1];
          const merged = { ...prev, text: prev.text + line.text, v: prev.v + 1, html: toHtml(prev.text) + MARK + toHtml(line.text) };
          rewrite([...cur.slice(0, i - 1), merged, ...cur.slice(i + 1)], { id: prev.id, at: "mark" });
          return;
        }
        if (e.key === "Delete" && after === "" && i < cur.length - 1) {
          e.preventDefault();
          const line = cur[i];
          const nxt = cur[i + 1];
          const merged = { ...line, text: line.text + nxt.text, v: line.v + 1, html: toHtml(line.text) + MARK + toHtml(nxt.text) };
          rewrite([...cur.slice(0, i), merged, ...cur.slice(i + 2)], { id: line.id, at: "mark" });
        }
        return;
      }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const parts = splitAtCaret(el);
        if (!parts) return;
        const target = e.key === "ArrowUp" && parts[0] === "" ? cur[i - 1] : e.key === "ArrowDown" && parts[1] === "" ? cur[i + 1] : null;
        const tel = target && refs.current.get(target.id);
        if (tel) {
          e.preventDefault();
          placeCaret(tel, e.key === "ArrowUp" ? "end" : "start");
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rewrite ใช้ commit และ ref เท่านั้น
    [commit, onInput],
  );

  const onPaste = useCallback(
    (id: string, e: React.ClipboardEvent<HTMLDivElement>) => {
      e.preventDefault();
      const text = e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
      if (!text) return;
      const cur = linesRef.current;
      const i = cur.findIndex((l) => l.id === id);
      const el = refs.current.get(id);
      if (i < 0 || !el) return;
      const parts = splitAtCaret(el);
      if (!parts) return;
      const [before, after] = parts;
      const pasted = parseLines(text);
      const line = cur[i];
      const first = pasted[0];
      const last = pasted[pasted.length - 1];
      if (pasted.length === 1) {
        const merged = { ...line, text: before + first.text + after, v: line.v + 1, html: toHtml(before + first.text) + MARK + toHtml(after) };
        rewrite([...cur.slice(0, i), merged, ...cur.slice(i + 1)], { id: line.id, at: "mark" });
        return;
      }
      const head = { ...line, text: before + first.text, v: line.v + 1, html: undefined };
      const middle = pasted.slice(1, -1);
      const tail = { ...last, text: last.text + after, html: toHtml(last.text) + MARK + toHtml(after) };
      rewrite([...cur.slice(0, i), head, ...middle, tail, ...cur.slice(i + 1)], { id: tail.id, at: "mark" });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rewrite ใช้ commit และ ref เท่านั้น
    [commit],
  );

  const onFocus = useCallback((id: string) => setFocused(id), []);
  const focusedLine = lines.find((l) => l.id === focused) ?? null;

  function setKind(kind: Kind) {
    const id = focused ?? lastRange.current?.id;
    if (!id) return;
    commit(linesRef.current.map((l) => (l.id === id ? { ...l, kind } : l)));
    requestAnimationFrame(() => {
      const el = refs.current.get(id);
      if (el && document.activeElement !== el) placeCaret(el, "end");
    });
  }

  function bold() {
    const id = focused ?? lastRange.current?.id;
    const el = id ? refs.current.get(id) : null;
    if (!el || !id) return;
    document.execCommand("bold");
    onInput(id, el);
  }

  /** ใส่ป้ายข้อมูลตรงตำแหน่งเคอร์เซอร์ล่าสุด (ไม่มี = ท้ายบรรทัดล่าสุด) */
  function insertField(key: string) {
    const cur = linesRef.current;
    const saved = lastRange.current;
    const id = saved && refs.current.has(saved.id) ? saved.id : (focused ?? cur[cur.length - 1].id);
    const el = refs.current.get(id);
    if (!el) return;
    let range = saved?.id === id ? saved.range : null;
    if (!range || !el.contains(range.startContainer)) {
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
    }
    range.deleteContents();
    const tpl = document.createElement("template");
    tpl.innerHTML = chipHtml(key);
    const chip = tpl.content.firstChild!;
    const after = document.createTextNode("​");
    range.insertNode(after);
    range.insertNode(chip);
    // ใส่เว้นวรรคหน้าป้าย ถ้าติดตัวอักษร
    const prev = chip.previousSibling;
    if (prev?.nodeType === Node.TEXT_NODE && /\S$/.test(prev.textContent ?? "")) prev.textContent += " ";
    el.focus({ preventScroll: true });
    const sel = window.getSelection();
    const r = document.createRange();
    r.setStartAfter(after);
    r.collapse(true);
    sel?.removeAllRanges();
    sel?.addRange(r);
    onInput(id, el);
  }

  const kindBtn = (k: Kind, label: string, Icon: typeof Type) => (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setKind(k)}
      aria-pressed={focusedLine?.kind === k}
      disabled={!focusedLine}
      className={clsx(
        "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium transition disabled:opacity-40",
        focusedLine?.kind === k ? "bg-ink text-white" : "text-ink-2 hover:bg-canvas",
      )}
    >
      <Icon className="size-4" />
      <span className="max-sm:sr-only">{label}</span>
    </button>
  );

  return (
    <div>
      {/* แถบเครื่องมือ: ติดบนสุดตอนเลื่อน */}
      <div className="sticky top-0 z-10 -mx-1 mb-2 flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface/95 p-1 shadow-sm backdrop-blur">
        {kindBtn("para", "ข้อความ", Pilcrow)}
        {kindBtn("heading", "หัวข้อ", Heading)}
        {kindBtn("title", "ชื่อสัญญา", Type)}
        <span className="mx-0.5 h-6 w-px bg-line" />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={bold}
          disabled={!focusedLine}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-bold text-ink-2 hover:bg-canvas disabled:opacity-40"
          aria-label="ตัวหนา"
          title="ตัวหนา (Ctrl+B)"
        >
          <Bold className="size-4" />
        </button>
        <span className="ml-auto">
          <Sheet
            title="ใส่ข้อมูลอัตโนมัติ"
            description="เลือกข้อมูลที่ต้องการ ระบบจะเติมข้อมูลจริงของสัญญาแต่ละฉบับให้ตอนพิมพ์"
            triggerClassName="btn btn-brand btn-sm min-h-10"
            trigger={
              <>
                <Plus className="size-4" /> ใส่ข้อมูลอัตโนมัติ
              </>
            }
          >
            {(close) => (
              <div className="max-h-[60dvh] space-y-4 overflow-y-auto pr-1">
                {groups.map((g) => (
                  <div key={g.title}>
                    <div className="mb-1.5 text-xs font-semibold text-muted">{g.title}</div>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {g.fields.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => {
                            close();
                            requestAnimationFrame(() => insertField(f));
                          }}
                          className="flex min-h-11 flex-col items-start rounded-xl border border-line px-3 py-1.5 text-left transition hover:border-ink/30 hover:bg-canvas"
                        >
                          <span className="kz-chip">{f}</span>
                          <span className="mt-0.5 line-clamp-1 text-xs text-muted">{samples[f] ? `เช่น ${samples[f]}` : "ไม่มีข้อมูลก็เว้นเส้นให้เขียน"}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Sheet>
        </span>
      </div>

      <div ref={rootRef} className="kz-doc rounded-xl border border-line bg-white px-2 py-3 text-[15px] leading-relaxed sm:px-3">
        {lines.map((l) => (
          <EditableLine
            key={l.id}
            line={l}
            setRef={setRef}
            onLayout={onLayout}
            onInput={onInput}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onFocus={onFocus}
          />
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        <span className="kz-chip">ป้ายสีเหลือง</span> = ข้อมูลที่ระบบเติมให้เองตอนพิมพ์สัญญา ลบได้เหมือนตัวอักษร · Enter = ขึ้นบรรทัดใหม่ ·
        ขึ้นต้นบรรทัดด้วย (ก) (ข) หรือ - เพื่อทำเป็นข้อย่อย
      </p>
    </div>
  );
}
