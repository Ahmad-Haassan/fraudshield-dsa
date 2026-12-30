import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Account,
  DsaSearchResult,
  DsaSummary,
  InvestigationCase,
  Reversal,
  Transaction,
} from '../src/types';
import { buildFallbackDsaSearch, buildFallbackDsaSummary } from './linkedListDb';

const DSA_BINARY = path.resolve(
  process.cwd(),
  'dsa',
  process.platform === 'win32' ? 'fraudshield_dsa.exe' : 'fraudshield_dsa'
);

function sanitizeField(val: string | number): string {
  return String(val ?? '').replace(/[\t\r\n]/g, ' ').trim();
}

function buildInputPayload(data: {
  accounts: Account[];
  transactions: Transaction[];
  cases: InvestigationCase[];
  reversals: Reversal[];
}): string {
  const lines: string[] = [];
  for (const a of data.accounts) {
    lines.push(
      `ACC\t${sanitizeField(a.accountNumber)}\t${sanitizeField(a.holderName)}\t${Math.round(a.balance)}`
    );
  }
  const orderedTxns = [...data.transactions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  for (const t of orderedTxns) {
    lines.push(
      `TXN\t${sanitizeField(t.id)}\t${sanitizeField(t.sender)}\t${sanitizeField(t.receiver)}\t${Math.round(
        t.amount
      )}\t${sanitizeField(t.status)}\t${Math.round(t.riskScore ?? 0)}`
    );
  }
  for (const c of data.cases.filter((c) => c.status !== 'CLOSED')) {
    lines.push(`CASE\t${sanitizeField(c.id)}\t${sanitizeField(`${c.status} · ${c.assignedTo}`)}`);
  }
  for (const r of data.reversals) {
    lines.push(`REV\t${sanitizeField(r.id)}\t${sanitizeField(`${r.txnId} · ${r.status}`)}`);
  }
  return lines.join('\n') + '\n';
}

function invokeBinary(args: string[], stdinPayload: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      DSA_BINARY,
      args,
      { timeout: 5000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr || err.message));
          return;
        }
        resolve(stdout);
      }
    );
    child.stdin?.write(stdinPayload);
    child.stdin?.end();
  });
}

export async function runDsaSummary(
  data: {
    accounts: Account[];
    transactions: Transaction[];
    cases: InvestigationCase[];
    reversals: Reversal[];
  },
  options?: { sortDb?: boolean }
): Promise<DsaSummary> {
  const sortDb = Boolean(options?.sortDb);
  if (!fs.existsSync(DSA_BINARY)) {
    return buildFallbackDsaSummary(data, sortDb);
  }
  const input = buildInputPayload(data);
  const args = sortDb ? ['summary', 'sort-db'] : ['summary'];
  const out = await invokeBinary(args, input);
  return JSON.parse(out) as DsaSummary;
}

export async function runDsaSearch(
  query: string,
  data: {
    accounts: Account[];
    transactions: Transaction[];
    cases: InvestigationCase[];
    reversals: Reversal[];
  }
): Promise<DsaSearchResult> {
  const cleanQuery = sanitizeField(query);
  if (!fs.existsSync(DSA_BINARY)) {
    return buildFallbackDsaSearch(cleanQuery, data);
  }
  const input = buildInputPayload(data);
  const out = await invokeBinary(['search', cleanQuery], input);
  return JSON.parse(out) as DsaSearchResult;
}
