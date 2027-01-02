/**
 * Export a chat as a Word document. Ported from FundsXPAI src/lib/docxExport.ts with the same
 * layout (headings, bullet and numbered lists, markdown and ```json tables, page footer) and
 * Sabrina branding in place of FundsXP. buildChatDocx runs anywhere; downloadChatDocx is the
 * browser part (logo fetch and file download).
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { jsonToTable, repairMarkdownTables } from "@/lib/fundsxp/client/tableUtils";
import { prepareAnswer } from "@/lib/fundsxp/client/prepareAnswer";

export type ExportMessage = { role: "user" | "assistant"; content: string };

type DocxBlock = Paragraph | Table;
const FONT = "Aptos";
const USER_MARKER = "=== USER MESSAGE ===";
const LOGO_URL = "/brand/sabrina-logo-original.jpg"; // 1476 x 1009, green on white

const parseTextRuns = (text: string, forceBold = false, size = 24, color?: string, italics = false): TextRun[] =>
  text
    .split(/(\*\*.*?\*\*)/)
    .filter(Boolean)
    .map((part) => {
      const bold = part.startsWith("**") && part.endsWith("**");
      return new TextRun({ text: bold ? part.slice(2, -2) : part, bold: bold || forceBold, size, color, font: FONT, italics });
    });

const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: "cbd5e1" } as const;

function buildDocxTable(rows: string[][]) {
  // Smaller type for wide tables so headers don't wrap (FundsXP client feedback). Half-points.
  const columns = rows[0]?.length || 0;
  const headerSize = columns > 7 ? 13 : columns > 4 ? 15 : 18;
  const bodySize = columns > 7 ? 15 : columns > 4 ? 17 : 20;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 8, color: "cbd5e1" },
      bottom: { style: BorderStyle.SINGLE, size: 8, color: "cbd5e1" },
      left: { style: BorderStyle.NONE, size: 0, color: "auto" },
      right: { style: BorderStyle.NONE, size: 0, color: "auto" },
    },
    rows: rows.map(
      (cells, rowIndex) =>
        new TableRow({
          children: cells.map(
            (cellText) =>
              new TableCell({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.LEFT,
                    children: [
                      new TextRun({
                        text: cellText.replace(/\*\*/g, ""),
                        bold: rowIndex === 0,
                        size: rowIndex === 0 ? headerSize : bodySize,
                        font: FONT,
                        color: rowIndex === 0 ? "ffffff" : "000000",
                      }),
                    ],
                  }),
                ],
                shading: { fill: rowIndex === 0 ? "1e4d2b" : rowIndex % 2 === 0 ? "f9fafb" : "ffffff" },
                margins: { top: 120, bottom: 120, left: 150, right: 150 },
                verticalAlign: VerticalAlign.CENTER,
                borders: { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder },
              }),
          ),
        }),
    ),
  });
}

function markdownToBlocks(content: string, isUser: boolean): DocxBlock[] {
  const lines = repairMarkdownTables(content).split("\n");
  const out: DocxBlock[] = [];
  let tableRows: string[][] = [];
  let afterTable = false; // extra space before the block that follows a table
  let inJson = false;
  let json = "";
  const size = isUser ? 28 : 24;
  const color = isUser ? "1e4d2b" : "000000";
  const gap = (more: number, less: number) => (afterTable ? more : less);
  const flushTable = () => {
    if (tableRows.length) {
      out.push(buildDocxTable(tableRows));
      tableRows = [];
      afterTable = true;
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!inJson && line.startsWith("```json")) {
      flushTable();
      inJson = true;
      json = "";
      continue;
    }
    if (inJson) {
      if (!line.startsWith("```")) {
        json += raw + "\n";
        continue;
      }
      inJson = false;
      let table: ReturnType<typeof jsonToTable> = null;
      try {
        table = jsonToTable(JSON.parse(json));
      } catch {
        /* not JSON: keep as text */
      }
      if (table) {
        out.push(buildDocxTable([table.headers, ...table.rows]));
        afterTable = true;
      } else out.push(new Paragraph({ children: parseTextRuns(json.trim(), false, 20, color) }));
      continue;
    }

    if (line.startsWith("|")) {
      if (line.replace(/[\s|:-]/g, "") === "") continue; // separator row
      const cols = line.split("|").map((c) => c.trim());
      if (cols[0] === "") cols.shift();
      if (cols[cols.length - 1] === "") cols.pop();
      tableRows.push(cols);
      continue;
    }
    flushTable();
    if (line === "") continue;

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const [hSize, before, after] = level === 1 ? [32, 240, 120] : level === 2 ? [28, 200, 100] : [24, 160, 80];
      out.push(new Paragraph({ children: parseTextRuns(heading[2], true, hSize, level <= 2 ? "1e4d2b" : "000000"), spacing: { before: gap(before + 200, before), after } }));
    } else if (/^[-*]\s/.test(line)) {
      out.push(new Paragraph({ children: parseTextRuns(line.slice(2), isUser, size, color), bullet: { level: 0 }, spacing: { before: gap(240, 0), after: 100, line: 276 } }));
    } else if (/^\d+\.\s/.test(line)) {
      const m = line.match(/^(\d+)\.\s(.*)/)!;
      out.push(
        new Paragraph({
          children: [new TextRun({ text: `${m[1]}.  `, bold: true, size, color, font: FONT }), ...parseTextRuns(m[2], isUser, size, color)],
          spacing: { before: gap(240, 0), after: 100, line: 276 },
        }),
      );
    } else if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      out.push(new Paragraph({ children: [], border: { bottom: { color: "cbd5e1", space: 1, style: BorderStyle.SINGLE, size: 6 } }, spacing: { before: gap(400, 160), after: 160 } }));
    } else {
      out.push(new Paragraph({ children: parseTextRuns(line, isUser, size, color, line.startsWith("Our response below assumes")), spacing: { before: gap(240, 0), after: 160, line: 276 } }));
    }
    afterTable = false;
  }
  flushTable();
  return out;
}

/** The text a message shows in the chat: typed text only for uploads, cleaned answers. */
function displayText(m: ExportMessage): string {
  if (m.role === "user") {
    if (!m.content.startsWith("=== ATTACHED FILE CONTENT (")) return m.content.trim();
    const i = m.content.lastIndexOf(USER_MARKER);
    return i === -1 ? "" : m.content.slice(i + USER_MARKER.length).trim();
  }
  return prepareAnswer(m.content).text;
}

export function chatTitle(messages: ExportMessage[]): string {
  const first = messages.find((m) => m.role === "user");
  const title = first ? displayText(first).split("\n")[0].trim() : "";
  return title || "Sabrina Analysis";
}

export function buildChatDocx(messages: ExportMessage[], logo?: ArrayBuffer | null): Document {
  const title = chatTitle(messages);
  const footerRun = { size: 20, color: "999999", font: FONT };
  const blocks = messages.flatMap((m) => {
    const text = displayText(m);
    if (!text) return [];
    const blocks = markdownToBlocks(text, m.role === "user");
    // A rule under each question so the report reads as question, then answer.
    if (m.role === "user") blocks.push(new Paragraph({ children: [], border: { bottom: { color: "e2e8f0", space: 4, style: BorderStyle.SINGLE, size: 4 } }, spacing: { after: 200 } }));
    return blocks;
  });

  return new Document({
    creator: "Sabrina",
    title,
    description: "Sabrina chat report",
    sections: [
      {
        properties: { page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: `© ${new Date().getFullYear()} Sabrina Financial Solutions. Illustrative, not investment advice. | Page `, ...footerRun }),
                  new TextRun({ children: [PageNumber.CURRENT], ...footerRun }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({
            spacing: { after: 480 },
            children: [
              logo
                ? new ImageRun({ type: "jpg", data: new Uint8Array(logo), transformation: { width: 110, height: 75 } })
                : new TextRun({ text: "Sabrina", bold: true, size: 32, color: "1e4d2b", font: FONT }),
            ],
          }),
          ...blocks,
        ],
      },
    ],
  });
}

export function chatFileName(messages: ExportMessage[]): string {
  const safe = chatTitle(messages).replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 50);
  return `${safe || "Sabrina_Report"}.docx`;
}

/** Browser only: build the document and save it. */
export async function downloadChatDocx(messages: ExportMessage[]): Promise<void> {
  let logo: ArrayBuffer | null = null;
  try {
    const r = await fetch(LOGO_URL);
    if (r.ok) logo = await r.arrayBuffer();
  } catch {
    /* text heading instead */
  }
  const blob = await Packer.toBlob(buildChatDocx(messages, logo));
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = chatFileName(messages);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
