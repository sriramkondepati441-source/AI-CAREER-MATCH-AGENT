/**
 * Resume text extraction.
 *
 * PDF parsing uses `unpdf` (PDF.js for serverless). DOCX is handled with a tiny
 * ZIP reader so we do not need a native dependency. Anything else is stored
 * without parsing - the student can still attach the file to applications.
 */
import zlib from 'node:zlib';
import { extractSkillsFromText } from '../matching/skills.js';

const MAX_STORED_TEXT = 20000;

function readZipEntry(buffer, entryName) {
  const EOCD_SIGNATURE = 0x06054b50;
  const CENTRAL_SIGNATURE = 0x02014b50;

  let eocd = -1;
  const lowest = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= lowest; i -= 1) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not a valid DOCX archive');

  const entryCount = buffer.readUInt16LE(eocd + 10);
  let pointer = buffer.readUInt32LE(eocd + 16);

  for (let i = 0; i < entryCount; i += 1) {
    if (buffer.readUInt32LE(pointer) !== CENTRAL_SIGNATURE) throw new Error('Corrupt DOCX central directory');
    const compression = buffer.readUInt16LE(pointer + 10);
    const compressedSize = buffer.readUInt32LE(pointer + 20);
    const nameLength = buffer.readUInt16LE(pointer + 28);
    const extraLength = buffer.readUInt16LE(pointer + 30);
    const commentLength = buffer.readUInt16LE(pointer + 32);
    const localOffset = buffer.readUInt32LE(pointer + 42);
    const name = buffer.toString('utf8', pointer + 46, pointer + 46 + nameLength);

    if (name === entryName) {
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const data = buffer.subarray(dataStart, dataStart + compressedSize);
      if (compression === 0) return data.toString('utf8');
      if (compression === 8) return zlib.inflateRawSync(data).toString('utf8');
      throw new Error(`Unsupported DOCX compression method ${compression}`);
    }

    pointer += 46 + nameLength + extraLength + commentLength;
  }

  throw new Error(`DOCX entry ${entryName} not found`);
}

function docxToText(buffer) {
  const xml = readZipEntry(buffer, 'word/document.xml');
  return xml
    .replace(/<w:p[^>]*>/g, '\n')
    .replace(/<w:tab[^>]*>/g, ' ')
    .replace(/<w:br[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sanitizeText(text) {
  const cleaned = String(text ?? '')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  // Guard against binary noise when a parser "succeeds" but returns garbage.
  const printable = cleaned.replace(/[^\x20-\x7E\n]/g, '');
  if (printable.length < Math.min(40, cleaned.length * 0.6)) return '';
  return cleaned.slice(0, MAX_STORED_TEXT);
}

/**
 * @returns {Promise<{text: string, status: 'parsed'|'unsupported'|'failed', message?: string, skills: string[]}>}
 */
export async function parseResume(buffer, { fileName = '', contentType = '' } = {}) {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';

  try {
    let raw = '';
    if (extension === 'txt' || contentType === 'text/plain') {
      raw = buffer.toString('utf8');
    } else if (extension === 'pdf' || contentType === 'application/pdf') {
      const { extractText } = await import('unpdf');
      const result = await extractText(new Uint8Array(buffer), { mergePages: true });
      raw = Array.isArray(result.text) ? result.text.join('\n') : result.text;
    } else if (
      extension === 'docx' ||
      contentType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      raw = docxToText(buffer);
    } else {
      return {
        text: '',
        status: 'unsupported',
        message: 'Stored your file, but automatic text extraction supports PDF, DOCX and TXT. Paste your resume text to extract skills.',
        skills: [],
      };
    }

    const text = sanitizeText(raw);
    if (!text) {
      return {
        text: '',
        status: 'failed',
        message: 'We could not read text from this file. Try a text-based PDF or paste your resume text instead.',
        skills: [],
      };
    }

    return { text, status: 'parsed', skills: extractSkillsFromText(text, 40) };
  } catch (error) {
    console.warn('[resume] parsing failed:', error.message);
    return {
      text: '',
      status: 'failed',
      message: 'We stored your file but could not parse it automatically. Paste your resume text to extract skills.',
      skills: [],
    };
  }
}
