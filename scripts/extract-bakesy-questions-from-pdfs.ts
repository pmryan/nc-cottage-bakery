/**
 * Bakesy PDF Question Scraper + Association Tool (for pdf-parse v2)
 *
 * Purpose: Extract custom order questions, options, pricing, and associations
 * from Bakesy-generated order PDFs.
 *
 * Usage:
 *   npx tsx scripts/extract-bakesy-questions-from-pdfs.ts ./bakesy-pdfs
 *
 * The script now uses the modern PDFParse class from pdf-parse v2:
 *   const { PDFParse } = require('pdf-parse');
 *   const parser = new PDFParse({ data: buffer });
 *   const result = await parser.getText();
 */

import fs from 'fs';
import path from 'path';
import { bakeryName } from '../lib/site';

type PdfParser = {
  getText: () => Promise<{ text?: string }>;
  destroy?: () => Promise<void>;
};
type PdfParseCtor = new (opts: { data: Buffer }) => PdfParser;

let pdfParseCtor: PdfParseCtor | null = null;

async function getPDFParseConstructor(): Promise<PdfParseCtor> {
  if (!pdfParseCtor) {
    const mod = (await import('pdf-parse')) as {
      PDFParse?: PdfParseCtor;
      default?: PdfParseCtor | { PDFParse?: PdfParseCtor };
    };
    const fromDefault =
      mod.default && typeof mod.default === 'object' && 'PDFParse' in mod.default
        ? mod.default.PDFParse
        : undefined;
    const ctor = mod.PDFParse || fromDefault || (typeof mod.default === 'function' ? mod.default : undefined);
    if (!ctor) throw new Error('pdf-parse PDFParse export was not found');
    pdfParseCtor = ctor;
  }
  return pdfParseCtor;
}

interface DiscoveredOption {
  label: string;
  priceDelta?: number;
}

interface DiscoveredQuestion {
  label: string;
  options: DiscoveredOption[];
  sampleAnswer?: string;
}

interface DiscoveredItem {
  name: string;
  basePrice?: number;
  questions: DiscoveredQuestion[];
}

const KNOWN_ITEM_KEYWORDS = [
  'custom cake', 'celebration cake', 'sheet cake', 'tiered cake',
  'dipped treats', 'chocolate dipped', 'strawberries', 'pretzels', 'oreos',
  'cupcakes', 'cookie box', 'bar box', 'treat box'
];

function extractPriceDelta(text: string): number | undefined {
  const match = text.match(/\(\s*\+?\s*\$?\s*([\d.]+)\s*\)/i);
  if (match) return parseFloat(match[1]);
  return undefined;
}

function normalizeLabel(label: string): string {
  return label.trim().replace(/[:\s]+$/, '').trim();
}

async function extractTextFromPdf(filePath: string): Promise<string> {
  const dataBuffer = fs.readFileSync(filePath);
  const PDFParse = await getPDFParseConstructor();

  if (typeof PDFParse !== 'function') {
    console.error('DEBUG resolved PDFParse value:', PDFParse);
    console.error('DEBUG typeof:', typeof PDFParse);
    throw new Error('pdf-parse did not export a callable PDFParse constructor. Check package installation.');
  }

  const parser = new PDFParse({ data: dataBuffer });
  const result = await parser.getText();
  // Good practice to clean up
  if (typeof parser.destroy === 'function') {
    await parser.destroy();
  }
  return result?.text || '';
}

function parsePdfText(rawText: string): { itemName?: string; questions: DiscoveredQuestion[] } {
  const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
  let currentItem: string | undefined;

  // Try to find the main product name
  for (const line of lines) {
    const lower = line.toLowerCase();
    if (KNOWN_ITEM_KEYWORDS.some(kw => lower.includes(kw))) {
      // Take a reasonable title
      currentItem = line.replace(/[-–—:].*$/, '').trim();
      if (currentItem.length > 3) break;
    }
  }

  // Look for question-like patterns
  // Common patterns in Bakesy PDFs:
  // "Size: 8-inch (+$22)"
  // "Cake Flavor: Rich Chocolate Fudge"
  // "Filling (between layers): Raspberry Preserves"
  // "Exterior Finish: Swiss Meringue Buttercream (+$8)"
  // Or more freeform in the "Customer notes" or questionnaire section.

  const questionRegex = /^([A-Za-z][A-Za-z\s\-\/()]+?)\s*[:\-–—]\s*(.+)$/i;

  let currentQuestionLabel: string | null = null;
  const questionMap = new Map<string, DiscoveredQuestion>();

  for (const line of lines) {
    const match = line.match(questionRegex);
    if (match) {
      const label = normalizeLabel(match[1]);
      const valuePart = match[2].trim();

      const priceDelta = extractPriceDelta(valuePart);
      const cleanValue = valuePart.replace(/\(\s*\+?\s*\$?\s*[\d.]+\s*\)/i, '').trim();

      if (!questionMap.has(label)) {
        questionMap.set(label, {
          label,
          options: [],
        });
      }

      const q = questionMap.get(label)!;

      // Add option if it looks like a choice
      if (cleanValue.length > 1 && cleanValue.length < 80) {
        const existing = q.options.find(o => o.label.toLowerCase() === cleanValue.toLowerCase());
        if (!existing) {
          q.options.push({
            label: cleanValue,
            priceDelta,
          });
        }
      }

      // Keep a sample answer
      if (!q.sampleAnswer) q.sampleAnswer = cleanValue;

      currentQuestionLabel = label;
    } else if (currentQuestionLabel && line.length > 3 && line.length < 120) {
      // Continuation or free-text answer
      const q = questionMap.get(currentQuestionLabel);
      if (q && !q.sampleAnswer) {
        q.sampleAnswer = line;
      }
    }
  }

  const discoveredQuestions = Array.from(questionMap.values());

  // Fallback: if we saw very few structured questions, try a looser scan
  // for anything that looks like "Question Label" followed by values in the text.
  if (discoveredQuestions.length < 2) {
    const looseMatches = rawText.match(/([A-Z][A-Za-z\s\-\/()]{3,40}?)\s*[:\-–—]\s*([^\n]{5,80})/g);
    if (looseMatches) {
      looseMatches.forEach(m => {
        const parts = m.split(/[:\-–—]/);
        if (parts.length >= 2) {
          const label = normalizeLabel(parts[0]);
          const val = parts.slice(1).join(':').trim();
          if (label.length > 3 && !questionMap.has(label)) {
            questionMap.set(label, {
              label,
              options: [{ label: val.replace(/\(\+?\$?[\d.]+\)/, '').trim() }],
              sampleAnswer: val,
            });
          }
        }
      });
    }
  }

  return {
    itemName: currentItem,
    questions: Array.from(questionMap.values()),
  };
}

async function main() {
  const inputPath = process.argv[2] || './bakesy-pdfs';

  let pdfFiles: string[] = [];

  if (fs.existsSync(inputPath) && fs.statSync(inputPath).isDirectory()) {
    pdfFiles = fs.readdirSync(inputPath)
      .filter(f => f.toLowerCase().endsWith('.pdf'))
      .map(f => path.join(inputPath, f));
  } else if (inputPath.toLowerCase().endsWith('.pdf')) {
    pdfFiles = [inputPath];
  } else {
    // Treat remaining args as files
    pdfFiles = process.argv.slice(2).filter(f => f.toLowerCase().endsWith('.pdf'));
  }

  if (pdfFiles.length === 0) {
    console.error('No PDF files found. Usage:');
    console.error('  npx tsx scripts/extract-bakesy-questions-from-pdfs.ts ./folder-with-pdfs');
    console.error('  npx tsx scripts/extract-bakesy-questions-from-pdfs.ts order-123.pdf order-456.pdf');
    process.exit(1);
  }

  console.log(`\nScanning ${pdfFiles.length} Bakesy PDF(s) for questions...\n`);

  const itemsByName = new Map<string, DiscoveredItem>();

  for (const file of pdfFiles) {
    try {
      const text = await extractTextFromPdf(file);
      const { itemName, questions } = parsePdfText(text);

      const key = (itemName || 'Unknown Item').toLowerCase();

      if (!itemsByName.has(key)) {
        itemsByName.set(key, {
          name: itemName || 'Unknown Item',
          questions: [],
        });
      }

      const item = itemsByName.get(key)!;

      // Merge questions (union by label)
      questions.forEach(q => {
        const existing = item.questions.find(x => x.label.toLowerCase() === q.label.toLowerCase());
        if (!existing) {
          item.questions.push(q);
        } else {
          // merge options
          q.options.forEach(opt => {
            if (!existing.options.some(o => o.label.toLowerCase() === opt.label.toLowerCase())) {
              existing.options.push(opt);
            }
          });
        }
      });

    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`  Skipping ${path.basename(file)}: ${message}`);
      if (error instanceof Error && error.stack) {
        console.warn('  Stack:', error.stack.split('\n').slice(0, 3).join('\n'));
      }
    }
  }

  // Output nice summary
  console.log('=== Discovered Items & Questions ===\n');

  const outputItems = Array.from(itemsByName.values());

  outputItems.forEach((item, idx) => {
    console.log(`${idx + 1}. ${item.name}`);
    item.questions.forEach(q => {
      console.log(`   • ${q.label}`);
      if (q.options.length > 0) {
        q.options.forEach(o => {
          const price = o.priceDelta != null ? ` (+$${o.priceDelta})` : '';
          console.log(`      - ${o.label}${price}`);
        });
      }
      if (q.sampleAnswer) {
        console.log(`      (example answer seen: ${q.sampleAnswer})`);
      }
    });
    console.log('');
  });

  // Generate a ready-to-paste JSON structure for our site's menu-config
  const suggestedConfig = {
    bakeryName: `${process.env.NEXT_PUBLIC_BAKERY_NAME || bakeryName()} (imported from Bakesy)`,
    tagline: "Migrated custom questions from Bakesy order PDFs",
    location: "North Carolina",
    contactPhone: "",
    contactEmail: "",
    pickupAddress: "",
    cottageLawNotice: "Operates under North Carolina's cottage food laws...",
    items: outputItems.map((item, i) => ({
      id: `bakesy-import-${i + 1}`,
      name: item.name,
      description: "Migrated from Bakesy. Review and refine pricing/conditions.",
      category: "Imported from Bakesy",
      basePrice: 50, // placeholder - user should adjust
      questions: item.questions.map((q, qi) => ({
        id: `q-${i + 1}-${qi + 1}`,
        label: q.label,
        type: q.options.length > 0 ? (q.options.length > 4 ? "select" : "radio") : "text",
        required: false,
        options: q.options.length > 0 ? q.options.map((opt, oi) => ({
          value: `opt-${oi + 1}`,
          label: opt.label + (opt.priceDelta ? ` (+$${opt.priceDelta})` : ''),
          priceDelta: opt.priceDelta || 0,
        })) : undefined,
        helpText: q.sampleAnswer ? `Example from Bakesy: ${q.sampleAnswer}` : undefined,
      })),
      leadTimeDays: 5,
      notes: "Imported from Bakesy PDFs. Please review all prices, visibleIf conditions, and wording.",
    })),
  };

  console.log('\n=== Ready-to-Import JSON (copy this) ===\n');
  console.log(JSON.stringify(suggestedConfig, null, 2));

  console.log('\nNext steps:');
  console.log('1. Copy the JSON above.');
  console.log('2. Go to /admin on your site.');
  console.log('3. Click "Import JSON" and paste it.');
  console.log('4. Review each item — especially base prices, which questions should be required, and any visibleIf dependencies.');
  console.log('5. Use the live preview in the editor to test the questions.');
  console.log('\nTip: Run the script on as many PDFs as possible for better coverage of your questions.');
}

main().catch(console.error);
