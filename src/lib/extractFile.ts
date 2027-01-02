import { extname } from "node:path";
import mammoth from "mammoth";
import * as xlsx from "xlsx";

/** Read a PDF's text. pdf-parse is loaded only here, so a PDF problem never breaks other uploads. */
async function pdfText(buffer: Buffer): Promise<string> {
  // The worker entry brings the canvas factory and the pdf.js worker script that serverless
  // hosts such as Vercel need (pdf-parse's documented Next.js setup).
  const [{ PDFParse }, { CanvasFactory, getData }] = await Promise.all([import("pdf-parse"), import("pdf-parse/worker")]);
  PDFParse.setWorker(getData());
  // pdf-parse v2 API. (FundsXPAI calls it as a v1 function, which throws on v2.)
  const parser = new PDFParse({ data: buffer, CanvasFactory });
  try {
    return (await parser.getText()).text;
  } finally {
    await parser.destroy();
  }
}
// Ported from FundsXPAI server/index.mjs handleParseFile.
import { parsePortfolioExcel, parsePortfolioDocx } from "@/lib/fundsxp/portfolioParser.mjs";
import { estimatePortfolioPricing } from "@/lib/fundsxp/pricingCalculator.mjs";

export const ALLOWED_UPLOAD_EXTENSIONS = new Set([".pdf", ".docx", ".xlsx", ".csv", ".txt", ".md"]);
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type Extracted = {
  text: string;
  /** Priced funds from the FundsXP parser, or null when no fund rows were found. */
  portfolio: Record<string, unknown>[] | null;
  /** Number of fund rows the parser found. */
  fundCount: number;
};

export class UploadError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Check type and size of an uploaded form field. Throws UploadError with a user-facing message. */
export function checkUpload(file: FormDataEntryValue | null | undefined): File {
  if (!file || typeof file === "string") throw new UploadError(400, "No file uploaded.");
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError(413, "This file is larger than the 10 MB limit.");
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(extname(file.name || "").toLowerCase())) {
    throw new UploadError(400, "Unsupported file type. Please upload a PDF, DOCX, XLSX, CSV, TXT or MD file.");
  }
  return file;
}

/** Read the text of a PDF, DOCX, XLSX, CSV, TXT or MD file and price any portfolio in it. */
export async function extractFile(name: string, buffer: Buffer): Promise<Extracted> {
  const ext = extname(name).toLowerCase();
  let text = "";
  let funds: unknown[] | null = null;
  try {
    if (ext === ".pdf") {
      text = await pdfText(buffer);
    } else if (ext === ".docx") {
      const raw = await mammoth.extractRawText({ buffer });
      text = raw.value;
      const html = await mammoth.convertToHtml({ buffer });
      funds = parsePortfolioDocx(html.value, raw.value);
    } else if (ext === ".xlsx" || ext === ".csv") {
      const workbook = xlsx.read(buffer, { type: "buffer" });
      text = xlsx.utils.sheet_to_csv(workbook.Sheets[workbook.SheetNames[0]]);
      funds = parsePortfolioExcel(buffer);
    } else {
      text = buffer.toString("utf8");
    }
  } catch (error) {
    console.error("File parsing error:", error);
    throw new UploadError(422, "This file could not be read. Please check that it is a valid, unprotected file and try again.");
  }
  const fundCount = Array.isArray(funds) ? funds.length : 0;
  return { text, portfolio: fundCount > 0 ? estimatePortfolioPricing(funds) : null, fundCount };
}
